# Visie en doorlichting

Momentopname van 27 september 2026: hoe de app in elkaar zit, wat er goed aan is, waar
de losse eindjes zitten en welke kant hij op zou kunnen. Aanvulling op
[`roadmap.md`](roadmap.md), geen vervanging: de roadmap blijft de backlog en het geheugen
van wat er gebouwd en gemeten is. Dit document geeft de richting en de volgorde waarin
de losse punten daar (en een paar nieuwe hier) samen iets opleveren.

Bronnen: de code op `main` (commit `5caa968`), `README.md`, `docs/roadmap.md` en
`docs/import-formats.md`. **Niet gedaan bij deze doorlichting:** de app draaien of
meten op echte data. Waar hieronder een getal staat, komt het uit de roadmap of is het
uit de code geteld, en dat staat er dan bij. Volgens `CLAUDE.md` moet een voorstel eerst
op echte data worden nagemeten voordat het gebouwd wordt, en dat geldt voor alles in
dit document.

---

## 1. Hoe de app is opgebouwd

### Stack en draaiwijze

| Laag | Wat | Waar |
|---|---|---|
| Backend | FastAPI, SQLAlchemy 2.0, Alembic, Pydantic 2, Python 3.12 (`uv`) | `backend/app/` |
| Database | PostgreSQL 16; bedragen als `Numeric(14,2)`, ruwe bankregel als JSONB | `models.py` |
| Frontend | React 19, TypeScript, Vite 8, Tailwind v4, TanStack Query, React Router 7 | `frontend/src/` |
| UI-kit | Eigen design system v9 (`ui.tsx`, `design-system.css`, eigen chart-kit, geen recharts meer) | `frontend/src/components/` |
| Auth | Lokaal account (bcrypt) + optioneel OIDC (Authentik), sessiecookie (`SameSite=Lax`) | `security.py`, `api/auth.py` |
| AI | Gemini via `google-genai`, opt-in, alleen op knopdruk | `services/ai_categorization.py` |
| Deploy | Eén image (frontend statisch mee gebouwd), Compose, GHCR, achter een reverse proxy | `Dockerfile` |
| CI | ruff + pytest (tegen Postgres), vitest + build, image-publicatie, GHCR-opschoning | `.github/workflows/` |

Eén container plus Postgres, één poort. De browser bewaart niets behalve het
sessiecookie en weergavevoorkeuren. Er is **geen scheduler of achtergrondtaak**: alles
gebeurt op een verzoek van de gebruiker.

### De importpijplijn (het hart van de app)

```
upload (.xls/.csv/.zip/.pdf)
  → parsers/container.py   uitpakken (zip met meerdere rekeningen)
  → parsers/detect.py      formaat herkennen aan kolomstructuur, niet aan bestandsnaam
  → parsers/{knab,asn,ics,sheets}.py + normalize.py
                           → één interne vorm: signed Decimal (uitgaven negatief), ISO-datum
  → services/dedup.py      sterke + zwakke hash; duplicaat = overslaan, nooit overschrijven
  → services/import_service.py
        interne overboekingen markeren (incl. ICS-afrekening ↔ bankincasso via klantnummer)
        regels toepassen (services/categorization.py)
        saldoketen controleren (services/balances.py, ASN-saldo per boeking)
  → ImportBatch met tellers (geïmporteerd / duplicaat / mislukt / auto-gecategoriseerd)
```

Ondersteunde bronnen: **KNAB** (`.xls`), **ASN** (`.csv`, los of gezipt), **ICS
creditcard** (PDF-afschrift, met controle tegen de totalen op het afschrift zelf) en de
eenmalige **Google Sheets**-migratie ("Invoer BANK").

### Domeinmodel (vereenvoudigd)

- `Account`: IBAN, bank, `include_in_budget`, `is_savings`, `opening_balance` (voor
  banken zonder saldo per boeking, zoals KNAB).
- `Transaction`: bedrag, datums, tegenpartij, omschrijving, `category_id` +
  `category_source` (handmatig / regel / AI / migratie), `is_internal_transfer`,
  `notes`, `dedup_hash`/`dedup_weak`, `raw` (originele regel).
- `Category`: `kind` (expense / income / savings / …), kleur,
  `default_monthly_budget`, archiveerbaar.
- `Budget`: per categorie per maand, afwijking van het standaardbedrag.
- `CategoryRule` + `RuleSuggestion`: regels (veld, matchtype, patroon, richting,
  rekening, bedragrange, prioriteit) en daaruit afgeleide voorstellen.
- `RecurringSeries`: herkende terugkerende reeks (tegenpartij + bedrag + cadans), bevestigd
  of genegeerd.
- `AiSuggestion`: AI-voorstel met confidence; "open" wordt bij het lezen bepaald, niet
  bij het schrijven.
- `ImportBatch`, `User`, `AppState` (instellingen die zonder herstart te wijzigen zijn).

### Pagina's

Overzicht (dashboard), Transacties (met inbox, gegroepeerd per tegenpartij), Budget
(jaarmatrix), Rapportage (categorieën, trend, per rekening/bank, vermogen, vast/variabel),
Terugkerend, Importeren, plus Categorieën, Rekeningen, Regels, AI-instellingen, Back-up,
Weergave, API (interactieve docs) en Uitleg. Op mobiel: een onderbalk met vier vaste
items (Overzicht, Transacties, Budget, Rapportage) plus "Meer" als bottom sheet, en
Transacties als lijst onder datumkoppen in plaats van als tabel.

### Kwaliteit

- 330 backend-testfuncties en 231 frontend-tests (vitest), geteld met `grep` op
  27-09-2026. Door parametrisatie komt pytest uit op meer uitgevoerde tests (352
  volgens de laatste roadmap-entry).
- Tests draaien tegen een echte Postgres, de database wordt niet gemockt, en
  Gemini/OIDC worden geïnjecteerd.
- Elke fix in de roadmap is gedocumenteerd met de meting die ertoe leidde.

---

## 2. Wat goed is en behouden moet blijven

Dit zijn de ontwerpkeuzes die de app betrouwbaar maken. Een nieuwe feature die er
één van breekt, moet dat expliciet verantwoorden.

1. **Eén interne representatie van geld.** Signed Decimal, over de lijn als string,
   nooit als float. De sign-conventie en `directional()` zijn consequent doorgevoerd.
2. **Dedup die nooit overschrijft.** Opnieuw uploaden is altijd veilig. Daardoor kan
   de import "dom" blijven: je gooit er gewoon alles in.
3. **Niets gaat vanzelf.** Regels leveren voorstellen op, AI levert voorstellen op, en
   de gebruiker beslist. Geen achtergrondtaken.
4. **Zelfcontrole in de data.** De ASN-saldoketen (`find_balance_gaps`) en de
   ICS-controletotalen vangen een ontbrekende regel die anders geen spoor achterlaat.
5. **Netto versus saldo** worden overal uit elkaar gehouden, en interne overboekingen
   en spaarrekeningen tellen niet mee als inkomsten of uitgaven.
6. **Demo als aparte database**, niet als filter. Dit is de juiste afweging voor een
   single-user-app.
7. **Meten vóór bouwen.** Voorbeelden zijn de cashflow-prognose die is teruggedraaid
   omdat hij tien keer te gunstig uitkwam, en de 88% vaste lasten die 49% bleek te zijn.

---

## 3. Losse eindjes die bij deze doorlichting opvielen

Klein en concreet. Geen enkele is gemeten in de draaiende app, alleen gelezen.

| # | Wat | Waar gezien | Voorstel |
|---|---|---|---|
| 1 | ~~**README noemt de ICS-import niet.**~~ **Opgelost 27-09:** ICS staat in "Wat het doet". | `README.md` | — |
| 2 | ~~**`import-formats.md` heeft geen ICS-sectie.**~~ **Opgelost 27-09:** ICS-sectie en PDF-stap in de herkenningsvolgorde toegevoegd. | `docs/import-formats.md` | — |
| 3 | ~~**README-testtellingen zijn verouderd.**~~ **Opgelost 27-09:** aantallen weggelaten, beschrijving bijgewerkt. | `README.md` § Tests | — |
| 4 | **Geen rate limiting op `/api/auth/login`.** Ik heb het niet gevonden in `auth.py`/`security.py`. | `backend/app/api/auth.py` | Eerst nagaan of Traefik/Authentik dit al afdekt. Anders een eenvoudige in-memory limiter op de lokale login. |
| 5 | **Back-up is alleen handmatig.** Voor een app die de enige plek van je financiële historie wordt, is dat een risico, maar een automatische taak gaat in tegen principe 3. | `api/backup.py` | Zie §5, punt "Back-up buiten de app om". |
| 6 | **De service worker cacht niets** (bewust, zie roadmap PWA-entry). Zonder netwerk toont de geïnstalleerde app een lege browserfout. | `frontend/public/sw.js` | Zie §5, punt M3. |

---

## 4. Richting: waar de app heen zou moeten

### De kern in één zin

> Van **"administratie die klopt"** naar **"administratie die je in twee minuten per
> week bijhoudt, ook vanaf je telefoon"**.

*Bijgesteld 27-09:* "vanaf je telefoon" gaat over **verwerken**, niet over importeren.
Geen van de drie banken (ASN, KNAB, ICS) laat een export op de iPhone maken; de ASN-app
heeft er geen functie voor. Bestanden komen dus altijd via de laptop binnen, tot S1
(bank-sync) dat overbodig maakt.

De afgelopen weken zijn vooral naar juistheid (saldoketen, dubbeltellingen, ICS) en een
consistent design system gegaan. Dat fundament staat. Wat nu het meest oplevert, is het
**terugkerende onderhoud** goedkoper maken: importeren, de inbox leegmaken en even kijken
hoe de maand gaat. Die drie dingen doe je het vaakst. Importeren blijft op de laptop;
de inbox leegmaken en de maand bekijken doe je het liefst snel en mobiel. Diepere analyses (periodevergelijking, spaardoelen) komen daarna en worden meer
waard naarmate de data bijgehouden blijft.

### Drie sporen, in deze volgorde

1. **Mobiel en gebruiksgemak** (gekozen focus). Categoriseren en overzicht op de
   telefoon; importeren blijft op de laptop.
2. **Minder handwerk bij het binnenhalen.** Bank-sync via Enable Banking als "Nu
   synchroniseren"-knop. De enige route waarmee nieuwe transacties binnenkomen zonder
   laptop, dus sinds 27-09 meer waard dan eerst gedacht.
3. **Inzicht dat vooruit kijkt.** Periodevergelijking, spaardoelen, en een eerlijke
   prognose op basis van historisch netto.

### Blijvende grenzen

Uit `CLAUDE.md` en "Bewust niet doen": single-user, AI alleen op aanvraag, geen
multi-user, geen automatische achtergrondtaken zonder dat principe eerst bewust te
heroverwegen.

---

## 5. Featurevoorstellen

Per spoor, grofweg op volgorde van waarde/moeite. **(R)** betekent dat het al in
`roadmap.md` staat: daar staan de details, hier alleen waarom het in deze volgorde past.
**(nieuw)** is een voorstel uit deze doorlichting.

### Spoor 1: Mobiel en gebruiksgemak

**M1. Importeren vanaf de iPhone: geparkeerd (27-09).** Geen van de drie banken laat
een export op de iPhone maken (ASN-app: geen exportfunctie; KNAB en ICS: alleen via de
laptop, volgens de gebruiker). Er is dus nooit een bestand op de telefoon om te
importeren, en daarmee vervallen beide routes hieronder. Wat van route 1 overbleef en
ook op de laptop nut heeft, is gebouwd: de knop "Naar de inbox" na een import. De tekst
hieronder blijft staan als naslag voor als een bank ooit wél een mobiele export krijgt.
Het doel achter M1 (niet meer afhankelijk zijn van de laptop) loopt nu via S1.

*Oorspronkelijke uitwerking:*
Oorspronkelijk voorgesteld als `share_target` in het manifest, zodat Budget Tracker in
het deelmenu verschijnt. **Dat werkt niet op iPhone**, en de gebruiker heeft een iPhone
(27-09). Safari ondersteunt de Web Share Target API niet (open WebKit-bug
[194593](https://bugs.webkit.org/show_bug.cgi?id=194593); zie ook
[MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target)).
Alleen Chrome/Edge op desktop en Android ondersteunen het. Wat op iOS wél werkt, is de
gewone bestandskiezer, die de Bestanden-app opent, waar downloads uit de ASN-app en
Safari terechtkomen.

Twee routes, in deze volgorde:

1. **De bestaande Import-pagina op de iPhone goed maken.** De kiezer accepteert al
   meerdere bestanden tegelijk (`multiple`, `.xls,.xlsx,.csv,.zip,.pdf`). Eerst op een
   echte iPhone meten hoeveel tikken het kost van "export gedownload" tot "resultaat
   gezien", en wat daarbij in de weg zit: de knop onder de vouw, het resultaat per
   bestand, de terugweg naar de inbox. Pas daarna iets bouwen. Past bij M4: Importeren
   dan in de onderbalk.
2. **Een Apple Opdracht (Shortcut) in het deelmenu (nog uit te zoeken, middel).** Een
   Opdracht kan in principe een gedeeld bestand met een POST naar
   `/api/imports/upload` sturen. Het probleem is inloggen: een Opdracht heeft de
   browsersessie niet, dus dit vraagt een apart, intrekbaar persoonlijk toegangstoken.
   Dat is een nieuwe beveiligingsfunctie met een eigen ontwerp (opslag als hash,
   alleen voor het upload-endpoint, zichtbaar en in te trekken op een
   instellingenpagina). Alleen de moeite waard als route 1 nog te veel tikken blijkt.

**Stand 27-09:** route 1 gemeten op 390px (Chromium, niet Safari) en de link "Naar de
inbox" na een import gebouwd; zie de roadmap-entry van die dag. De meting op de echte
iPhone is vervallen: een export komt bij geen van de drie banken op de telefoon.

Hiermee vervalt ook de afhankelijkheid van M3: die was er alleen omdat een share target
een service worker vraagt die de POST afvangt.

**M2. Snel categoriseren op touch (nieuw, middel).**
Het mobiele alternatief voor het toetsenbordpunt **(R, "Toetsenbordbediening in de
inbox")**. Een "inbox-modus" die één tegenpartijgroep tegelijk toont (de groepering
bestaat al: `/uncategorised-groups`), met daaronder de 4 à 6 meest waarschijnlijke
categorieën als grote knoppen. Die komen uit het regelvoorstel, het AI-voorstel als dat
er is, en anders de meestgebruikte. Eén tik categoriseert, met de bestaande undo-toast,
en de volgende groep verschijnt. Eventueel met swipe voor "overslaan".
Waarom middel: de data en endpoints bestaan, het is vooral een nieuw scherm.
*Te meten vóór bouwen:* hoeveel groepen/transacties er gemiddeld per week in de inbox
komen, want dat bepaalt of dit echt tijd scheelt.

**Stand 27-09:** gebouwd als verbetering van de bestaande gegroepeerde lijst op mobiel,
niet als aparte focusmodus: per groep vier knoppen van 44 px (voorstel plus
meestgebruikte in dezelfde richting) die met één tik toepassen, en de keuzelijst achter
"Andere…". Zie de roadmap-entry van die dag. De meting per week op echte data staat nog
open.

**M3. Offline-bestendige app-shell (nieuw, klein).** Staat sinds de bijstelling van M1
op zichzelf; niets anders leunt er nog op.
Nu cacht de service worker bewust niets. Een minimale shell-cache (de gebouwde
`index.html` + assets, `network-first` voor `/api`) laat de geïnstalleerde app bij
slecht bereik ten minste openen met een nette melding, in plaats van een browserfout.
Geen offline-sync van data, want dat blijft buiten scope.
*Let op:* cache-invalidatie per versie. Het versienummer zit al in het image, dus
gebruik dat als cachenaam, anders blijft een oude frontend hangen na een deploy. Dit
is precies het soort fout dat alleen op `:8000` na een rebuild zichtbaar is.

**Stand 28-09:** gebouwd: app-shell offline, "Geen verbinding"-scherm in plaats van
het inlogscherm, banner als de verbinding wegvalt, geen data in de cache. Het
versieprobleem hierboven is opgelost zonder versienummer: de cache volgt de
bestandsnamen uit de actuele `index.html`. Zie de roadmap-entry van die dag.

**M4. Onderbalk heroverwegen: geschrapt (28-09, op verzoek; geen toegevoegde waarde).**
De onderbalk toont Overzicht, Transacties, Budget en Rapportage. Importeren staat onder
"Meer". Als M1/M2 het mobiele gebruik richting "importeren + categoriseren" verschuiven,
is Importeren waarschijnlijk nuttiger in de balk dan Rapportage.
*Niet gokken:* eerst kijken welke pagina's op mobiel echt bezocht worden. Er is geen
analytics, dus vraag het de gebruiker.

**M5. Bevestigronde voor terugkerende reeksen (R, klein).** *Stand 28-09: gebouwd in
versimpelde vorm, op verzoek: geen aparte ronde, wel een teller naast Terugkerend en
Regels in de zijnavigatie en een stip op mobiel, zoals bij Transacties. Zie de
roadmap-entry van die dag.* M4 (onderbalk) is op dezelfde dag geschrapt: geen
toegevoegde waarde volgens de gebruiker.
37 van 51 reeksen onbevestigd (peiling 15-09). Past goed als mobiele "kaartjes"-flow in
dezelfde stijl als M2: bevestigen / negeren, één per scherm.

**M6. Kleine UI-punten uit de roadmap (R, klein):** `AccountCard` onder `bp-md` in
plaats van een horizontaal scrollende tabel, en `AmountInput` voor de beginstand. Beide
zijn mobiele verbeteringen. *Stand 28-09: gebouwd; zie de roadmap-entry van die dag. Bleek
ernstiger dan gedacht: op een telefoon waren de rekeningnamen 0 px breed.*

**M7. Salarisherkenning en "vergeten abonnementen" op Overzicht (R, klein).**
Puur presentatie op bestaande data, en precies het soort signaal dat je in een snelle
blik op je telefoon wilt zien.

### Spoor 2: Minder handwerk bij het binnenhalen

**S1. Bank-sync via Enable Banking (R, groot).**
Staat uitgebreid uitgezocht in de roadmap (ASN via Enable Banking, 180-dagen-consent,
90 dagen historie). Voorstel voor de open ontwerpvraag: **een "Nu
synchroniseren"-knop**, geen achtergrondtaak. Dat past bij principe 3, vraagt geen
scheduler, en na M1/M2 is "tik op synchroniseren, tik door de inbox" de hele wekelijkse
routine. Levert rijen aan dezelfde dedup/normalisatiepijplijn, dus overlap met CSV-import
is geen probleem.
KNAB en ICS dekt dit niet (ICS blijft PDF). Nagaan welke van jouw rekeningen Enable
Banking echt ondersteunt voordat de keuze valt.

**S2. Importherinnering (nieuw, klein).**
Geen notificatie of taak, alleen op het Overzicht: "Laatste transactie van rekening X is
van 12 dagen geleden". De data staat er al (max `booking_date` per rekening), en het
vangt een vergeten import eerder dan het saldo-gat dat nu pas bij de volgende import
opvalt.

**S3. Back-up buiten de app om (nieuw, klein, geen app-code).**
Omdat de app zelf niets periodiek doet, hoort dit op de homelab: een `pg_dump` via cron
of de bestaande back-upoplossing van de server, of een cron die
`/api/backup/export` ophaalt. Documenteren in de README.
Eventueel in de app alleen een melding "laatste back-upexport: …" als dat nuttig blijkt.

**S4. Meer bankformaten (R, middel per bank):** alleen als er echt een rekening bij
komt.

### Spoor 3: Inzicht dat vooruit kijkt

**I1. Periodevergelijking + stijgers/dalers op Rapportage (R, middel).** Eerste
versie clientside met twee aanroepen van `/api/reports/categories`. Goedkoop en direct
nuttig.

**I2. Spaardoelen (R, middel).** Streefbedrag en optionele datum per savings-categorie,
met een projectie.

**I3. Opvallende-transactiesignalering (R, middel).** Afwijking t.o.v. de eigen
spreiding per categorie. Eerst uitzoeken vanaf hoeveel maanden data dat betrouwbaar is.

**I4. Cashflow-prognose, tweede poging (R, middel).** Lees eerst de mislukte eerste
poging in de roadmap. Voorwaarde: de spaarrekening is geïmporteerd. Dan de eenvoudige
variant: historisch netto per maand met min/max-band, teruggetest op echte maanden
vóórdat hij zichtbaar wordt.

**I5. ICS-export van verwachte kosten (R, klein).** Agenda-feed op
`RecurringSeries.next_expected`. Klein, en wordt beter naarmate M5 meer reeksen
bevestigt.

### Later / alleen als er een concrete aanleiding is

- **Split-transacties (R, groot).** Raakt elke consument van `category_id`. Pas doen als
  de afwijking in de rapportages concreet stoort, en dan elke consument nalopen (zie de
  les over gedeelde filters in `CLAUDE.md`).
- **Tags naast categorieën (R, middel).** Waarde hangt af van een concrete vraag
  (bijv. belastingaangifte). Tot die vraag er is, volstaan notities + CSV-export.
- **Bijlagen/bonnetjes per transactie (nieuw, middel).** Foto van een bon of factuur
  bij een transactie, handig voor garantie en aangifte. Vraagt opslag buiten Postgres
  (volume) en neemt toe in de back-up, dus alleen bij echte behoefte.

---

## 6. Voorgestelde volgorde

| Horizon | Wat | Waarom nu |
|---|---|---|
| **Direct** | §3 punt 4 (login-limiet nagaan), S3 (back-up op homelab); punten 1–3 zijn gedaan | Klein, verkleint risico, geen ontwerpbeslissing nodig |
| **Volgende** | M2, samen met M5 en M7 (en M3 wanneer het uitkomt) | Het verwerken op de telefoon: inbox leegmaken, reeksen bevestigen, de maand zien. M2 levert het meest op |
| **Daarna** | S1 (bank-sync), dan S2, M6, I1, I5 | S1 omhoog sinds 27-09: de enige manier om zonder laptop nieuwe transacties binnen te halen. Pas na M2, zodat gesynchroniseerde data ook snel verwerkt wordt |
| **Later** | I2, I3, I4 | Groter, en meer waard naarmate de data bijgehouden blijft |
| **Geparkeerd** | M1 (importeren vanaf de iPhone), M4 (onderbalk) | M1: geen bank levert een export op de telefoon. M4 leunde op M1 |
| **Op aanleiding** | Split-transacties, tags, bijlagen, meer banken | Alleen bij een concrete behoefte |

---

## 7. Open vragen voor de gebruiker

Beantwoorden vóór het betreffende punt gebouwd wordt:

1. ~~**M1:** gebruik je Android of iPhone?~~ **Beantwoord 27-09: iPhone.** Een share
   target werkt daar niet, dus M1 is bijgesteld (zie §5).
2. **M4:** welke pagina's open je echt op je telefoon?
3. **S1:** bij welke banken lopen je rekeningen nu nog en straks? Is KNAB nog actief?
   (27-09: exporteren kan bij geen van de drie vanaf de iPhone; dat maakt S1 belangrijker,
   maar welke banken Enable Banking moet dekken is nog open.)
4. **§3.4:** staat lokale login in productie aan naast Authentik, en rate-limit Traefik
   of Authentik al?
5. **S3:** hoe wordt de gedeelde Postgres op de homelab nu al geback-upt?
