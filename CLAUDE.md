# Budget Tracker — instructies voor Claude

Persoonlijke, single-user financiële app. FastAPI/SQLAlchemy 2.0/PostgreSQL backend,
React/TypeScript/Vite/Tailwind v4 frontend, Docker Compose. Zie `README.md` voor wat de
app doet en `docs/roadmap.md` voor de geschiedenis van features en fixes — dat laatste
bestand is het geheugen van het project, lees het bij twijfel over "waarom staat dit
hier zo". `docs/visie.md` beschrijft de opbouw van de app, de gekozen richting en de
volgorde waarin de openstaande punten het meest opleveren — lees dat vóór je een nieuwe
feature kiest. Bij twijfel over wat het design system zelf voorschrijft (props, do/don't
per component, tokens): `docs/design-system-source/` is de ongewijzigde v10-export uit
Claude Design System, niet wat de app draait — zie `docs/design-system-source/NOTE.md`
voor hoe dat zich verhoudt tot `frontend/src/components/ui.tsx`/`design-system.css`.

## De omgeving — lees dit eerst, dit is de meest gemaakte fout

**Er is geen bind-mount.** De app-container draait een gebouwde image. Een
code-wijziging is pas zichtbaar op `:8000` na:

```sh
docker compose up -d --build app
```

Vite (`:5173`, via `npm run dev`) is een **aparte** server voor snelle iteratie. Iets
daar zien werken bewijst niets over wat de gebruiker op `:8000` ziet. Verifieer UI-werk
altijd op `:8000` na een rebuild, niet (alleen) op `:5173`. Dit is meermaals fout gegaan
in deze sessie — ga er niet van uit dat "het staat live" waar is zonder het te meten
(zie hieronder).

**Nooit committen of pushen zonder expliciete toestemming.** Dit is een harde regel,
herhaaldelijk bevestigd. Werk is klaar als het klaar is om getest te worden door de
gebruiker, niet als het gecommit is.

## Testbeleid

**Backend.** `cd backend && uv run pytest -q` tegen een echte Postgres-testdatabase
(via `docker compose`, zie `tests/conftest.py` — start docker als de fixture skipt).
Daarna altijd `uv run ruff check app tests` en `uv run ruff format --check app tests`.
Tests bouwen data op met directe modelconstructie of `tests/factories.py`, nooit met
mocks van de database. AI-tests injecteren een fake Gemini-client (`generate_suggestions(...,
client=...)`) — nooit de echte SDK, nooit het netwerk.

**Frontend.** `npm run lint` (= `tsc --noEmit`), `npm run test -- --run` (vitest +
testing-library), `npm run build`. Component-tests renderen echt met
`@testing-library/react`; voor iets met een portal (dropdowns, tooltips) render je het
losse component rechtstreeks in plaats van de hele pagina te draaien.

**Elke bugfix krijgt een regressietest die het exacte scenario reproduceert** — niet een
generieke test die "iets" controleert. Als de test niet eerst faalt op de oude code, is
het geen regressietest. Twee keer deze sessie faalde een net-geschreven test op een
rekenfout ín de test zelf (verkeerd uitgerekende datum, een mediaan die niet verschoof
door te weinig data) — dat is precies waarom je de test moet zien falen vóór de fix en
slagen erna, niet alleen "groen" checken.

**Wat pytest/vitest niet kunnen zien, verifieer je met Playwright** (system Chrome via
`channel: "chrome"`) tegen `:8000`, met een sessietoken:

```sh
docker compose exec -T app python -c "
from app.db import SessionLocal
from app.security import create_session_token
from app.models import User
with SessionLocal() as db:
    user = db.query(User).first()
    print(create_session_token(user))
"
```
als `bt_session`-cookie. Meet computed styles/posities met `page.evaluate`, vertrouw
niet alleen op het oog bij een screenshot — kleurbugs, uitlijning en dubbele
scroll-offsets zijn in deze sessie herhaaldelijk pas gevonden door daadwerkelijk te
meten (`getBoundingClientRect`, `getComputedStyle`) in plaats van een plaatje te
bekijken. Playwright kan recharts' hover niet triggeren via synthetische events — daar
verifieer je op de inline stijlen/DOM in plaats van op een zichtbare tooltip.

`docker exec` zonder `-i` slikt stdin stil in. Playwright role-selectors die meerdere
elementen raken hebben `exact: true` nodig.

## Hoe je onderzoekt

**Meet op de echte data vóór je bouwt, niet erna.** Een cashflow-projectie werd eerst
teruggetest tegen 11 echte maanden (40% gemiddelde fout, altijd te laag) vóórdat een
betere aanpak (8% fout, beide kanten op) werd gebouwd. Een claim als "88% van de
uitgaven is vast" bleek bij navragen dubbeltelling door verkeerde extrapolatie — de
juiste maat (per transactie toewijzen) gaf 49%. Als een getal verrassend is, wantrouw
het en reken het op twee manieren na voordat je het aan de gebruiker geeft.

Gebruik de draaiende dev-container om hypotheses te toetsen met echte cijfers:
```sh
docker compose exec -T app python -c "
from app.db import SessionLocal
from app.models import ...
with SessionLocal() as db:
    ...
"
```
Dat is sneller en betrouwbaarder dan de code lezen en raden wat de uitkomst zou zijn.

**Lees de code voordat je beweert wat hij doet.** Meerdere keren deze sessie moest een
eerdere bewering worden teruggenomen omdat ze op aanname berustte in plaats van op
gelezen code (bijv. "de tooltip is nu gestyled" terwijl `className="bg-canvas"` door
een specificiteitsbotsing nooit iets deed). Bij een correctie: kort en feitelijk
rechtzetten, niet uitgebreid verontschuldigen.

**Bij een gemelde bug: reproduceer hem eerst, begrijp de oorzaak, schrijf dan de fix.**
Niet symptomen wegwerken. Een teruggerolde `next_expected` die nooit stopt, een
`series_key` die verschuift en een bevestiging achterlaat, een gedeeld filter met een
uitzondering die niet bij alle consumenten is doorgevoerd — dat soort oorzaken vind je
alleen door door te vragen ("wat gebeurt er dan mét X") in plaats van de eerste
plausibele verklaring te accepteren.

## Hoe je implementeert

- **Geen ongevraagde abstracties, geen backwards-compat shims, geen speculatieve
  validatie.** Drie gelijkende regels is beter dan een premature helper.
- **Comments alleen voor het niet-voor-de-hand-liggende WHY** (een verborgen
  aanname, een workaround, waarom iets *niet* de voor de hand liggende aanpak is) —
  nooit voor het WAT. Geen multi-paragraaf docstrings.
- **Sign-conventie:** bedragen zijn signed decimals, uitgaven negatief.
  `directional(kind, total)` keert dit om zodat een rapport "positief = zoals verwacht"
  leest. Een savings-categorie keert het teken nogmaals om (geld erin = positief/uitgave,
  eruit = negatief).
- **Knopvarianten** staan gedocumenteerd op `Button` in `ui.tsx`: `primary` = de ene
  hoofdactie, `secondary` = paginakop, `ghost` = binnen een tabelrij, `dangerGhost` =
  destructief binnen een rij, `danger` = destructief en het doel van het scherm.
- **Uitleg-icoontjes (`Explain`)** in plaats van het `title`-attribuut voor
  toelichting die niet altijd zichtbaar hoeft te zijn — `title` heeft geen zichtbare
  aanwijzing, wacht 1,5s, bestaat niet op touch en negeert het thema.
- **Gedeelde filters/uitzonderingen** (bijv. `_base_filters`, `exclude_savings`)
  narekenen bij *elke* consument ervan, niet alleen bij degene waarvoor de uitzondering
  bedacht is — een dubbeltelling op de Budget-pagina ontstond precies zo.
- **Thema** loopt via CSS-variabelen op `:root`/`[data-theme]`, geen `dark:`-varianten
  door de app heen. Een lichte/donkere variant van iets (bijv. screenshots) volgt
  dezelfde drie-staten-logica (`system` / expliciet `light` / expliciet `dark`).
- **Na elke wijziging:** volledige testsuite (backend + frontend), lint, build, en een
  korte Playwright-check op `:8000` in licht + donker + mobiel (390px) breedte —
  zijwaarts scrollen en consolefouten zijn de twee dingen die het vaakst misgingen.
- **Documenteer de wijziging in `docs/roadmap.md`** onder "Afgerond sinds dit
  document", met de meting/reproductie die tot de fix leidde — niet alleen wat er
  veranderd is, maar waarom en met welk bewijs. Dat bestand is geschreven om een latere
  sessie (of gebruiker) de context te geven zonder de hele geschiedenis te hoeven
  herlezen.

## Veiligheid en scope

- **Demo-modus** (`DEMO_MODE=true`) draait op een eigen database/container en wist bij
  elke start alle tabellen. Nooit op een instance met echte data. Voor
  screenshot-doeleinden: eigen wegwerp-database, na afloop weer opruimen
  (`docker rm -f`, `DROP DATABASE`).
- **AI-categorisatie is opt-in, nooit automatisch.** Draait alleen op expliciet verzoek
  van de gebruiker, nooit op een schema of na een import.
- **Single-user, bewust.** Geen multi-user-ondersteuning toevoegen.
- Bij twijfel of iets **destructief/onomkeerbaar** is (force-push, `git reset --hard`,
  een database-tabel legen, een migratie die data omzet) — eerst expliciet
  bevestigen, ook als een vergelijkbare actie eerder is goedgekeurd.
