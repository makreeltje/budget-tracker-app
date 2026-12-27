from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET_KEY = "change-me-in-production"
MIN_SECRET_KEY_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- core ---
    app_name: str = "Budget Tracker"
    # Baked into the image by CI; "dev" for anything built locally.
    app_version: str = "dev"
    database_url: str = "postgresql+psycopg://budget:budget@localhost:5432/budget"
    secret_key: str = DEFAULT_SECRET_KEY
    # Lets the app start with a missing or weak secret_key. Local development only: whoever
    # knows the key can sign a session of their own.
    allow_insecure_secret_key: bool = False
    session_cookie: str = "bt_session"
    session_ttl_hours: int = 24 * 14
    cookie_secure: bool = False
    base_url: str = "http://localhost:8000"
    cors_origins: str = "http://localhost:5173"

    # --- demo instance ---
    # A public, throwaway copy of the app filled with invented data. Meant to run as its
    # own container against its own database: the separation that keeps real data safe is
    # that this process holds no credentials for the real one, not any filtering in here.
    # Never switch this on for an instance that points at a real database - the startup
    # hook wipes and reseeds every table it owns.
    demo_mode: bool = False
    # Everything is wiped and regenerated on start, so anything visitors do lasts until
    # the next restart and no further.
    demo_months: int = 14

    # --- local login fallback ---
    # Used to bootstrap the first account when no user exists yet.
    local_auth_enabled: bool = True
    bootstrap_username: str = "admin"
    bootstrap_password: str | None = None
    # Set this to the address your identity provider reports, so signing in with OIDC
    # links to this account instead of being refused as an unknown identity.
    bootstrap_email: str | None = None

    # --- OIDC ---
    oidc_enabled: bool = False
    oidc_issuer: str | None = None
    oidc_client_id: str | None = None
    oidc_client_secret: str | None = None
    oidc_scopes: str = "openid profile email"
    # Only these subjects/emails may sign in via OIDC. Empty => first user wins.
    oidc_allowed_emails: str = ""

    # --- AI categorisation (experimental) ---
    # Transaction descriptions, counterparty names and amounts are sent to this
    # provider when a suggestion is requested. Off by default: nothing leaves the
    # server unless this is explicitly turned on.
    ai_categorization_enabled: bool = False
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.0-flash"
    # How many uncategorised transactions go into one prompt. Keeps a single request
    # a reasonable size instead of scaling unboundedly with inbox size.
    ai_categorization_batch_size: int = 40
    # How many already-categorised merchants to show the model as examples of your
    # own categorisation habits.
    ai_categorization_context_merchants: int = 200
    # Comma-separated category names the model is never offered. A catch-all category
    # ("Random dingen") tempts an uncertain model into picking it instead of honestly
    # saying "GEEN" - excluding it here forces that choice instead.
    ai_categorization_excluded_categories: str = "Random dingen"
    # Minimum self-reported confidence (0-1) a verdict needs to become a suggestion.
    # 0 accepts everything, same as before this existed - raise it to filter out the
    # model's shakier guesses instead of only relying on it saying "GEEN" itself.
    ai_categorization_confidence_threshold: float = 0.0

    # --- domain defaults ---
    default_currency: str = "EUR"
    # Minimum occurrences / purity before a merchant->category mapping is suggested.
    rule_suggestion_min_occurrences: int = 3
    rule_suggestion_min_purity: float = 0.75
    # Recurring-transaction detection.
    recurring_min_occurrences: int = 3
    recurring_amount_tolerance: float = 0.20

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def oidc_allowed_email_list(self) -> list[str]:
        return [e.strip().lower() for e in self.oidc_allowed_emails.split(",") if e.strip()]

    @property
    def ai_categorization_excluded_category_names(self) -> set[str]:
        return {
            name.strip().lower()
            for name in self.ai_categorization_excluded_categories.split(",")
            if name.strip()
        }


def check_secret_key(settings: Settings) -> None:
    key = settings.secret_key.strip()
    if settings.allow_insecure_secret_key:
        return
    if not key or key == DEFAULT_SECRET_KEY:
        problem = "ontbreekt of heeft nog de standaardwaarde"
    elif len(key) < MIN_SECRET_KEY_LENGTH:
        problem = f"is korter dan {MIN_SECRET_KEY_LENGTH} tekens"
    else:
        return
    # SystemExit rather than an exception: this runs on import, for alembic as well as
    # uvicorn, and a traceback would bury the one line that says what to do.
    raise SystemExit(
        f"Budget Tracker start niet: SECRET_KEY {problem}. "
        "Maak er een met: openssl rand -hex 32. "
        "Alleen voor lokale ontwikkeling: ALLOW_INSECURE_SECRET_KEY=true."
    )


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    check_secret_key(settings)
    return settings


settings = get_settings()
