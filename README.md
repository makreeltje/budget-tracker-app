# Budget Tracker

Persoonlijke financiële administratie: bankexports importeren, categoriseren en
afzetten tegen een maandbudget. Vervangt de handmatige Google Sheets-administratie,
inclusief migratie van de bestaande historie en de daarin toegekende categorieën.

Single-user, draait als één container plus PostgreSQL.

## Wat het doet

| | |
|---|---|
| **Importeren** | KNAB `.xls`, ASN `.csv` (los of als `.zip` met meerdere rekeningen), het ICS-creditcardafschrift (`.pdf`) en een export van het tabblad "Invoer BANK". Het formaat wordt herkend aan de **kolomstructuur** (bij een PDF aan de inhoud), niet aan de bestandsnaam. Een ICS-afschrift wordt gecontroleerd tegen de totalen die erop staan, en de maandelijkse afrekening wordt samen met de bijbehorende bankafschrijving als interne overboeking gemarkeerd. |
| **Normaliseren** | Alle bedragen worden één interne representatie: een signed decimal met uitgaven negatief. Datums worden ISO. Punt- en kommadecimalen, `D`/`C` en `+`/`-` worden allemaal afgehandeld. |
| **Dedupliceren** | Overlappende of herhaalde uploads voegen niets dubbel toe; het aantal overgeslagen duplicaten staat in het importresultaat. Duplicaten worden overgeslagen, nooit overschreven. |
| **Categoriseren** | Eigen regels (keyword/patroon → categorie) draaien bij import. Wat niet matcht komt in een "te categoriseren"-inbox. Handmatige correcties leveren een *voorstel* voor een regel op, dat je zelf bevestigt. Optioneel ook een AI-suggestie per transactie (zie hieronder). Elke categorie krijgt automatisch een eigen, onderscheidbare kleur, of kies er zelf een. |
| **Notities** | Vrij tekstveld per transactie, voor context die geen categorie of regel vastlegt. |
| **Budgetteren** | Begroting per categorie per maand, met werkelijk bedrag, verschil en percentage — de opvolger van het tabblad "Overzicht Financien". |
| **Terugkerende kosten** | Abonnementen en vaste lasten worden herkend aan dezelfde tegenpartij, een vergelijkbaar bedrag en een regelmatig interval. Reeksen lopen dwars door de overstap van KNAB naar ASN heen. |
| **Rapportage** | Uitgaven per categorie, trend over 24 maanden, vergelijking per rekening en per bank, en vermogensverloop over tijd. *Netto* (wat een periode opleverde) en *saldo* (wat er staat) worden overal consequent uit elkaar gehouden — een negatieve maand is niet hetzelfde als rood staan. |
| **Spaarrekeningen** | Markeer een rekening als spaarrekening en alles wat erop binnenkomt telt als *Sparen*, alles wat eraf gaat als minder gespaard die maand. Zulke rekeningen blijven buiten je inkomsten en uitgaven — geld naar je eigen spaarpot is geen uitgave. |
| **Rekeningen** | Actueel saldo per rekening. ASN stuurt een saldo per boeking mee; voor een bank die dat niet doet (KNAB) vul je eenmalig een **beginstand** in en wordt het saldo daaruit opgeteld. Ontbreekt er een periode in de import, dan valt dat op doordat het ASN-saldo niet meer aansluit — die controle draait automatisch mee bij elke import. |
| **Exporteren** | De transactielijst — met het actieve filter, niet de hele database — als CSV met Nederlandse getalnotatie, voor bijvoorbeeld de belastingaangifte. Los van de volledige back-up hieronder. |
| **Weergave** | Licht, donker of systeem, plus vier aanpasbare accentkleuren. Per browser opgeslagen. De app is ook als snelkoppeling op een beginscherm te zetten en opent dan in een eigen venster. |
| **Back-up** | Volledige export/import van al je financiële data als één JSON-bestand — voor een vaste back-up, en om data tussen installaties over te zetten (bijvoorbeeld productie naar een lokale testomgeving). |

## Snel starten

```sh
cp .env.example .env        # vul SECRET_KEY en POSTGRES_PASSWORD
docker compose up -d --build
open http://localhost:8000
```

Bij de eerste start wordt het schema gemigreerd en de categorielijst uit het
Settings-tabblad ingeladen. Dat gebeurt **eenmalig**: een categorie die je daarna
verwijdert komt bij een herstart niet terug.

Is er nog geen gebruiker, dan vraagt het inlogscherm om een gebruikersnaam en
wachtwoord; met `BOOTSTRAP_PASSWORD` gezet wordt dat account meteen aangemaakt.

### Ontwikkelen

```sh
# backend
cd backend
uv sync --python 3.12 --extra dev
docker run -d --name bt-pg-dev -e POSTGRES_USER=budget -e POSTGRES_PASSWORD=budget \
  -e POSTGRES_DB=budget -p 55432:5432 postgres:18-alpine
export DATABASE_URL="postgresql+psycopg://budget:budget@localhost:55432/budget"
export ALLOW_INSECURE_SECRET_KEY=true   # alleen lokaal: start zonder eigen SECRET_KEY
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload

# frontend (proxyt /api naar :8000)
cd frontend && npm install && npm run dev
```

Tests draaien tegen een aparte database `budget_test` op dezelfde server:

```sh
docker exec bt-pg-dev psql -U budget -c "CREATE DATABASE budget_test"
cd backend && .venv/bin/python -m pytest
```

## Back-up en herstel

Bij **Back-up** exporteer je alle rekeningen, categorieën, transacties, regels,
budgetten, terugkerende reeksen en openstaande AI-voorstellen als één JSON-bestand. Importeren **vervangt** alle
data in de doelinstallatie — er wordt niets samengevoegd, en dat is onomkeerbaar zonder
een eerdere back-up. Vandaar de bevestigingstekst die je moet overtypen voordat de knop
actief wordt.

Het bestand draagt een `schema_version`. Versie 2 voegde `ai_suggestions` toe; een
back-up van versie 1 blijft gewoon leesbaar en komt terug met die tabel leeg. Maak na
een upgrade dus een verse back-up als je de openstaande AI-voorstellen wilt meenemen —
een ouder bestand bevat ze niet.

Login-accounts gaan er bewust niet in mee: geen wachtwoorden, geen gekoppelde
Authentik-identiteit. Na het importeren log je in met het lokale account van de
installatie waar je het bestand in zet, niet met dat van de bron.

Dit is losgekoppeld van bankimport (`/api/imports`): die reconcilieert externe
bestanden tegen wat er al staat, dit vervangt de hele database met een momentopname
die de app zelf heeft geproduceerd. Via de API:

```sh
curl -b sessie.txt -o backup.json https://budget.example.com/api/backup/export
curl -b sessie.txt -X POST "http://localhost:8000/api/backup/import?confirm=true" \
  -F "file=@backup.json"
```

## Migratie van de Google Sheets-administratie

1. Exporteer het tabblad **"Invoer BANK"** als CSV of XLSX (de kolomkoppen moeten mee).
2. Upload het bestand op **Importeren**. De kolom `Tag` wordt overgenomen als categorie;
   ontbrekende categorieën worden aangemaakt en in het resultaat genoemd.
3. Ga naar **Regels → Voorstellen afleiden**. Daarmee wordt uit de gemigreerde historie
   per winkel/tegenpartij de meest gebruikte categorie afgeleid en als voorstel getoond.
   Neem over wat klopt; er wordt niets automatisch toegepast.
4. Upload daarna de bankexports. Wat de regels herkennen wordt meteen gecategoriseerd,
   de rest komt in de inbox.

**De volgorde maakt niet uit.** Staan de bankexports er al, dan wordt een Sheet-regel
over dezelfde boeking als duplicaat herkend — maar de categorie eruit wordt alsnog op de
opgeslagen transactie gezet. Anders zou juist datgene verdwijnen waarvoor je migreert.
Het importresultaat meldt hoeveel categorieën zo zijn overgenomen.

Een categorie die je daarna in de app zelf kiest, wordt bij een volgende migratie niet
overschreven; een categorie die een regel had geraden wel, want jouw eigen label weegt
zwaarder dan een automatische gok.

## Configuratie

Alles via environment variables (zie `.env.example`).

| Variabele | Standaard | Betekenis |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL-URL (`postgresql+psycopg://…`). |
| `SECRET_KEY` | — | Ondertekent het sessiecookie. Verplicht, minstens 32 tekens (`openssl rand -hex 32`); anders start de app niet. |
| `ALLOW_INSECURE_SECRET_KEY` | `false` | Alleen voor lokale ontwikkeling: start ook zonder (goede) `SECRET_KEY`. |
| `BASE_URL` | `http://localhost:8000` | Publieke URL; de OIDC-redirect wordt hiervan afgeleid. |
| `COOKIE_SECURE` | `false` | Op `true` zetten achter HTTPS. |
| `CORS_ORIGINS` | `http://localhost:5173` | Alleen nodig als de frontend op een andere origin draait. |
| `LOCAL_AUTH_ENABLED` | `true` | Lokale gebruikersnaam/wachtwoord als terugvaloptie. |
| `BOOTSTRAP_USERNAME` / `BOOTSTRAP_PASSWORD` | `admin` / leeg | Maakt bij een lege database dit account aan. |
| `OIDC_ENABLED` | `false` | Zet OIDC-login aan. |
| `OIDC_ISSUER` | — | Issuer-URL; `/.well-known/openid-configuration` wordt eraan geplakt. |
| `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` | — | Client credentials. |
| `OIDC_ALLOWED_EMAILS` | leeg | Allow-list. Leeg betekent: de eerste die inlogt claimt de app. |
| `RULE_SUGGESTION_MIN_OCCURRENCES` | `3` | Minimum aantal transacties voor een regelvoorstel. |
| `RULE_SUGGESTION_MIN_PURITY` | `0.75` | Minimale eensgezindheid binnen een groep. |
| `RECURRING_MIN_OCCURRENCES` | `3` | Minimum aantal herhalingen voor een terugkerende reeks. |
| `RECURRING_AMOUNT_TOLERANCE` | `0.20` | Toegestane spreiding in het bedrag. |
| `DEMO_MODE` | `false` | Maakt hier een **publieke demo** van: wist en hervult de database bij elke start met verzonnen data, laat bezoekers zonder inloggen binnen, en weigert AI en back-up terugzetten. **Nooit aanzetten op een instantie met echte data.** |
| `DEMO_MONTHS` | `14` | Hoeveel maanden historie de demo verzint. |
| `AI_CATEGORIZATION_ENABLED` | `false` | Zet AI-categorisatie aan (zie hieronder). |
| `GEMINI_API_KEY` | — | API-key voor de Gemini API. Verplicht om de functie te gebruiken. |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Welk Gemini-model de suggesties genereert. |
| `AI_CATEGORIZATION_EXCLUDED_CATEGORIES` | `Random dingen` | Komma-gescheiden categorieën die het model nooit mag kiezen (moet dan "GEEN" zeggen). |

De redirect-URI voor de identity provider is `<BASE_URL>/api/auth/oidc/callback`.
Lokaal inloggen blijft naast OIDC bestaan, zodat je er nog in kunt als de provider
onbereikbaar is.

## AI-categorisatie (experimenteel)

Optioneel, en standaard uit. Met `AI_CATEGORIZATION_ENABLED=true` en een geldige
`GEMINI_API_KEY` verschijnt op de transactiepagina een knop "AI-suggesties genereren".
Die stuurt de nog te categoriseren transacties (omschrijving, tegenpartij, bedrag - geen
rekeningnummers of identiteitsgegevens) samen met een samenvatting van hoe je zelf eerder
categoriseerde naar het geconfigureerde Gemini-model, en vraagt om een voorstel per
transactie uit je eigen categorielijst (nooit een nieuw verzonnen naam). Een
vangnet-categorie zoals "Random dingen" wordt niet aangeboden: die verleidt een
onzeker model om die te kiezen in plaats van eerlijk "GEEN" te zeggen (zie
`AI_CATEGORIZATION_EXCLUDED_CATEGORIES`).

Een voorstel verschijnt als een los badge bij de transactie, precies zoals een
regelvoorstel: een klik neemt het over (categorie + bron `ai`), een klik op het kruisje
wijst het af. Niets wordt automatisch toegepast, en de functie draait nooit vanzelf - alleen
op het moment dat je op de knop drukt. Selecteer je specifieke transacties, dan kan
"AI-suggesties voor selectie" ook alleen die laten beoordelen - inclusief interne
overboekingen, die de knop voor de hele inbox juist overslaat. Staan er meerdere
voorstellen open, dan accepteert "Alles accepteren" ze in één keer - elk met zijn eigen
voorgestelde categorie, na een bevestiging omdat er dan niets meer los bekeken wordt.

Een voorstel geldt als *open* zolang de transactie nog geen categorie heeft. Krijgt ze er
een - met de hand, via een regel, via een latere import - dan valt het voorstel vanzelf uit
de teller en uit de lijst, en komt het terug zodra de categorie weer weg is. Dat wordt bij
het lezen bepaald, niet bij het schrijven: een categorie kan vanuit een stuk of zes plekken
worden gezet, en een regel die je in elk daarvan moet onthouden is een regel die je ergens
vergeet. "Alles accepteren" slaat om dezelfde reden alles over wat al een categorie heeft -
een bulkactie op een lijst die je niet regel voor regel hebt gelezen mag geen keuze van
jezelf kunnen overschrijven. De weergave "Met AI-voorstel (N)" bovenin de filterkaart zet de
transactielijst terug op precies die openstaande voorstellen.

Het model geeft bij elk voorstel ook een confidence (0-100%) mee - hoe zeker het zelf
is van de gekozen categorie. Het badge toont dat percentage, met een waarschuwingskleur
onder de 50%. Via **Instellingen → AI-instellingen → Minimale zekerheid** is een drempel
in te stellen: een voorstel waar het model zelf onzekerder over is dan die drempel wordt
niet getoond, net zoals wanneer het model zelf al "GEEN" had gezegd. Standaard 0%
(niets uitgefilterd) - het is een zelf-gerapporteerd signaal, geen gevalideerde garantie.

Een tijdelijke fout bij Gemini (overbelast, rate limit) wordt één keer automatisch
opnieuw geprobeerd; blijft een groep transacties falen, dan wordt die overgeslagen
zonder de suggesties te verliezen die wel al binnen waren.

Onder de knoppenrij staat hoeveel suggesties er in de **afgelopen 30 dagen** zijn
gegenereerd — een rollend venster, dus geen sprong bij elke maandwisseling zoals een
kalendermaand-teller die zou geven.

Batchgrootte, model en uitgesloten categorieën zijn aan te passen via **Instellingen →
AI-instellingen**, zonder herstart. `AI_CATEGORIZATION_ENABLED` en `GEMINI_API_KEY`
blijven bewust env-only en vereisen wél een herstart — een secret en een feature-gate
horen bij deploy-tijd.

## Demo-instantie

Om de app aan iemand te laten zien zonder je eigen cijfers te tonen. De demo is een
**aparte container met een eigen database**, niet een modus binnen je echte instantie.

Dat onderscheid is de hele beveiliging. Deze app kent geen scheiding tussen gebruikers:
elke query haalt op wat er in de database staat. Een "demo-filter" inbouwen zou betekenen
dat elke query en elke rapportage-aggregatie een extra voorwaarde moet krijgen, waarbij
één vergissing je echte transacties op een publieke URL zet. Een eigen database kent dat
faalpad niet: het demo-proces heeft simpelweg geen inloggegevens voor de echte database.

Met `DEMO_MODE=true`:

- wordt bij **elke start** alles gewist en opnieuw gegenereerd — wat bezoekers ook doen,
  het verdwijnt bij de volgende herstart;
- komt iedere bezoeker binnen als het account `demo`, zonder inlogscherm;
- weigeren `POST /api/ai-suggestions/generate` (kost geld per aanroep) en
  `POST /api/backup/import` (zou de database laten vervangen door een upload);
- staat er een banner boven elke pagina dat de data verzonnen is, met daarin een knop
  **Demo resetten** die hetzelfde doet zonder herstart (duurt ongeveer een seconde).

De data wordt gegenereerd als **ASN-exportbestanden** en door de gewone importpijplijn
gehaald, niet als rijen ingevoegd. Daardoor doorloopt de demo dezelfde parsing,
deduplicatie, regelherkenning, interne-overboekingdetectie en saldoketen als echte
import — een demo van handmatig geplaatste rijen ziet er goed uit tot je iets aanklikt
dat daarvan afhangt.

Lokaal uitproberen, naast je echte instantie:

```sh
docker exec <postgres> psql -U budget -c "CREATE DATABASE budget_demo"
docker run --rm -p 8001:8000 \
  -e DATABASE_URL="postgresql+psycopg://budget:<wachtwoord>@<host>:5432/budget_demo" \
  -e SECRET_KEY="$(openssl rand -hex 32)" -e DEMO_MODE=true ghcr.io/makreeltje/budget-tracker:latest
```

Op de PostgreSQL-server is dit genoeg:

```sql
CREATE ROLE budget_demo WITH LOGIN PASSWORD 'kies-een-sterk-wachtwoord';
CREATE DATABASE budget_demo OWNER budget_demo;
```

Meer is niet nodig: de `DATABASE_URL` bepaalt met welke database het proces verbindt, en
binnen één verbinding kun je in PostgreSQL niet bij een andere database. De demo-app kan
je echte gegevens dus niet lezen, hoe kapot de app ook zou zijn.

**Gebruik wel een eigen rol**, niet de bestaande. Met de echte rol in de demo-config
draagt een publieke container inloggegevens die je echte data *wel* kunnen lezen, en is
één typefout in de databasenaam genoeg.

Optioneel, als je ook het scenario "demo-wachtwoord lekt" wilt afdekken:

```sql
GRANT CONNECT ON DATABASE budget TO budget;     -- eerst, anders sluit je jezelf buiten
REVOKE CONNECT ON DATABASE budget FROM PUBLIC;
```

PostgreSQL geeft standaard aan PUBLIC het recht om met elke database te verbinden. Zonder
deze twee regels kan iemand mét de demo-inloggegevens dus verbinden met de echte database
— maar niet lezen (`permission denied for table transactions`) en niets aanmaken
(`permission denied for schema public`). Het enige wat je hiermee extra afschermt is de
lijst met tabelnamen.

## Deployen

Eén image, één poort (`8000`) en een PostgreSQL-database. `docker-compose.yml` in de
root is een werkend voorbeeld; de instellingen staan onder [Configuratie](#configuratie).
Zet er een reverse proxy met HTTPS voor en geef `COOKIE_SECURE=true` mee.

Migraties draaien bij elke start (`alembic upgrade head`), dus deployen is pullen en
herstarten.

### Versies

Elke push — op elke branch, niet alleen `main` — laat CI (`.github/workflows/ci.yml`)
de tests draaien en een image bouwen en publiceren naar `ghcr.io/<repo>`.
Uitzondering: raakt een push of pull request alleen documentatie (`docs/` en
`*.md`, precies wat `.dockerignore` al buiten het image houdt), dan slaat CI tests,
build en image over. De jobs staan dan als "skipped" in de run. Daardoor krijgt
zo'n commit op `main` ook geen eigen versie-image; `latest` blijft het laatste image
dat wél code bevatte. Het versienummer komt uit de git-geschiedenis, niet uit een
handmatig bijgehouden bestand:

- Op `main` is de versie het aantal commits op `main`: `v1`, `v2`, `v3`, ...
- Op een andere branch wordt eerst het punt gezocht waar die van `main` is afgetakt.
  De versie dáár is de basis; commits erna op de branch tellen als `.1`, `.2`, ... —
  bijvoorbeeld `v12.1`, `v12.2`. Rebase je de branch later op een nieuwere `main`, dan
  verschuift dat automatisch mee.

Naast dat versienummer worden ook gezet:

| Tag | Betekenis |
|---|---|
| `latest` | alleen op `main` — de laatste build van de default branch |
| `sha-a1b2c3d` | exact deze commit, voor als je precies wilt weten wat er draait |
| `<branch-naam>` | op elke niet-`main`-branch, wijst altijd naar de laatste build van die branch |
| `1.2.3` | alleen als je zelf een git-tag `v1.2.3` pusht |

Het versienummer zit in het image gebakken, dus de draaiende container weet zelf welke
versie hij is. Je ziet hem naast de titel in de app, en zonder in te loggen via:

```sh
curl -s https://budget.example.com/api/health
# {"status":"ok","app":"Budget Tracker","version":"v12"}
```

Lokaal gebouwde images (`docker compose build`, zonder CI) melden zich als `dev`.

### Gezondheidscontroles

Beide werken zonder in te loggen:

| Adres | Betekenis | Kubernetes |
|---|---|---|
| `/api/health` | De app draait. Blijft `200` als de database weg is: herstarten repareert geen database. | `livenessProbe` |
| `/api/ready` | `200` als de database antwoordt, anders `503`, meestal binnen 2 seconden. | `readinessProbe`, met `timeoutSeconds: 5` |

### Opschonen

Elke push laat een unieke versie- en sha-tag achter die nooit vanzelf verdwijnt, dus
zonder opschoning groeit de package-lijst op GHCR ongelimiteerd. `.github/workflows/
cleanup-ghcr.yml` draait direct na elke geslaagde CI-run die een image publiceert (dus
niet op een vaste kalender — een stille repo veroorzaakt geen enkele run), en is ook
op aanvraag te starten via "Run workflow". Eerst untagged versions weg, dan alles
ouder dan de nieuwste 30 getagde versions.

Vereist eenmalig een **classic Personal Access Token** met de scopes `read:packages`
en `delete:packages`, als repo-secret `GHCR_DELETE_TOKEN` — `GITHUB_TOKEN` mag voor een
persoonlijk account (geen organisatie) geen package versions verwijderen, hoe ruim de
`permissions:` van de workflow ook staan. Zonder die secret faalt de job met een
duidelijke authenticatiefout in plaats van stil niets te doen.

## Architectuur

```
frontend/  React + TypeScript + Vite + Tailwind, gebouwd tot statische bestanden
backend/   FastAPI + SQLAlchemy 2 + Alembic
           app/parsers/   formaatherkenning en normalisatie per bron
           app/services/  import, deduplicatie, categorisatie, terugkerend, rapportage
           app/api/       HTTP-routers
```

De frontend wordt in het image gebouwd en door dezelfde container geserveerd, dus er
is één poort en geen aparte webserver. Alle state staat in PostgreSQL; de browser
bewaart niets behalve het sessiecookie.

Bedragen gaan als exacte decimale string over de lijn (`"400.00"`), nooit als float.

Details over de exacte kolommappings per bron staan in
[`docs/import-formats.md`](docs/import-formats.md).

## Overboekingen naar je eigen rekeningen

Geld van je ene rekening naar je andere is geen uitgave, dus zulke overboekingen tellen
standaard niet mee. Ze tellen **wel** mee zodra je ze een categorie geeft — dat is de
manier om te zeggen "dit is een budgetbeslissing die ik wil zien".

| Situatie | Wat doen | Waarom |
|---|---|---|
| Aanvullen van de rekening waarvan je vaste lasten betaalt | Laat leeg | De uitgave is de incasso die later van die rekening af gaat; meetellen boekt dezelfde euro's dubbel |
| Geld opzij zetten naar je spaarrekening | Categoriseer de **afschrijving** als Sparen | Sparen is een begrotingsregel, net als in de oude spreadsheet |
| Geld terughalen van je spaarrekening | Categoriseer de **bijschrijving** ook als Sparen | Het is een plus, dus hij gaat eraf: € 500 opzij en € 200 terug is € 300 gespaard |

Voorwaarde bij de laatste twee: zet **meetellen in budget** uit voor je spaarrekeningen.
Van elke overboeking staan beide kanten in de database, en tellen ze allebei mee, dan
heffen ze elkaar precies op en zie je € 0 gespaard. Er is een test die daar expliciet
voor waakt.

De app zelf legt dit ook uit, op de pagina **Uitleg**.

## Terugkerende kosten, twee keuzes

Reeksen worden gegroepeerd op **tegenpartij** (IBAN als die er is, anders de winkelnaam
uit de omschrijving) en niet op je eigen rekening, zodat een vaste last die met je
meeverhuisde van KNAB naar ASN één reeks blijft.

Binnen één tegenpartij wordt daarna nog op **bedrag** gesplitst. Een zorgverzekeraar
incasseert een maandpremie én af en toe een jaarafrekening van een veelvoud daarvan; in
één hoop lijken die bedragen zo onstabiel dat de hele tegenpartij afvalt en je de
premie kwijtraakt. Keerzijde: gaat de prijs van een abonnement omhoog, dan zie je de
oude en de nieuwe prijs als twee reeksen. Dat is zichtbaar en te negeren met de
knop "Negeren", terwijl het alternatief stille gegevensverlies is.

## Tests

De backend-tests (pytest) draaien tegen een echte PostgreSQL-testdatabase, niet tegen
een gemockte database. Het zwaartepunt ligt bij de parsers, deduplicatie, categorisatie
en rapportage — de plekken waar een stille fout je administratie onopgemerkt
scheeftrekt. Externe aanroepen (OIDC-discovery, de Gemini-API) worden altijd gemockt of
geïnjecteerd, nooit echt aangeroepen.

De frontend heeft een Vitest-suite (React Testing Library) met een testbestand per
pagina, plus tests voor de UI-primitieven (`components/ui.test.tsx`), de grafieken, de
navigatieschil, meldingen en bevestigingsdialoog, en `lib/format.ts`. Wat een test in jsdom niet kan zien (layout, kleuren, zijwaarts
scrollen), wordt bij UI-wijzigingen met Playwright op de gebouwde app nagemeten.

Er staan bewust geen aantallen in deze README: die verouderen bij elke wijziging. De
samenvatting van elke CI-run toont het aantal backend-tests; het aantal frontend-tests
staat in de log van de stap `npm run test`.

```sh
cd backend && .venv/bin/python -m pytest -q
cd frontend && npm run test     # Vitest
cd frontend && npm run lint     # tsc --noEmit
```

## Licentie

[MIT](LICENSE)
