"""The app must not start with a session key someone else can know or guess."""

import os
import subprocess
import sys

import pytest

from app.config import DEFAULT_SECRET_KEY, MIN_SECRET_KEY_LENGTH, Settings, check_secret_key


def _settings(**values) -> Settings:
    return Settings(_env_file=None, **values)


@pytest.mark.parametrize(
    "key",
    [
        "",
        DEFAULT_SECRET_KEY,
        "change-me-openssl-rand-hex-32",  # what .env.example ships with
        "x" * (MIN_SECRET_KEY_LENGTH - 1),
        " " * MIN_SECRET_KEY_LENGTH,
    ],
)
def test_a_missing_default_or_short_key_is_refused(key):
    with pytest.raises(SystemExit, match="SECRET_KEY"):
        check_secret_key(_settings(secret_key=key))


def test_a_key_of_the_minimum_length_is_accepted():
    check_secret_key(_settings(secret_key="x" * MIN_SECRET_KEY_LENGTH))


def test_the_exception_has_to_be_asked_for_explicitly():
    check_secret_key(_settings(secret_key=DEFAULT_SECRET_KEY, allow_insecure_secret_key=True))


def test_the_app_itself_does_not_start_without_a_key(tmp_path):
    """Through a real process: a check nobody calls would pass every test above."""
    env = {k: v for k, v in os.environ.items() if k not in ("SECRET_KEY", "DATABASE_URL")}
    env["PYTHONPATH"] = os.getcwd()
    # Another working directory, so a developer's own .env cannot supply the key.
    result = subprocess.run(
        [sys.executable, "-c", "import app.main"],
        cwd=tmp_path,
        env=env,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 1
    assert "SECRET_KEY" in result.stderr
    assert "Traceback" not in result.stderr
