# Vervolgwerk

Lijst van openstaande features en opschoning, gesorteerd op geschatte grootte (klein →
groot) in plaats van MoSCoW-prioriteit. Bedoeld als naslag, niet als planning met
deadlines — pak op wat relevant is wanneer het relevant wordt.

Voor de richting en de voorgestelde volgorde van deze punten, zie
[`visie.md`](visie.md).

## Nog te doen

### Styling-review van 29 september 2026 — nog op te pakken

Alle pagina's doorgelopen op 390 en 1280 px, op de demo en in screenshots van de
gebruiker. Geen enkele pagina scrolt zijwaarts en er zijn geen JavaScript-fouten. De
gebruiker geeft per punt een opmerking; pas daarna oppakken, één voor één. Nummers zo
laten, zodat het gesprek ernaar kan verwijzen. Een afgerond punt verhuist naar
"Afgerond sinds dit document".

**A. Echte bugs** — alle vier afgerond op 29 september, zie "Afgerond sinds dit document".
1. ~~Telefoon, Terugkerend: ingeklapte naamkolom~~ — afgerond.
2. ~~Telefoon, Importeren: ingeklapte kolom "Bestand"~~ — afgerond.
3. ~~Weergave: oude standaardkleuren, kiezers werkten niet of half~~ — afgerond.
4. ~~Vermogen: "€ 0" en "€ −500" over elkaar~~ — afgerond.

**B. Lelijk of verwarrend**
5. ~~Ruwe bankomschrijving als titel, met aanhalingstekens~~ — afgerond (alleen de weergave; zie "Afgerond").
6. ~~Back-up: kale browserknop als bestandsveld, downloadknop volle breedte~~ — afgerond.
7. ~~Categorieën: intro verwijst naar het Settings-tabblad~~ — afgerond.
8. ~~Categorieën: label "Auto" op bijna elke rij~~ — afgerond.
9. ~~Rekeningen, creditcard: saldo rood zonder minteken~~ — gesloten, volgens het design system.
10. ~~Rapportage, "Per rekening": ongelijke kolommen, zijwaarts scrollen op de telefoon~~ — afgerond.
11. ~~Budget, tegels: geen jaartal, vijf onder elkaar op de telefoon~~ — afgerond.
12. ~~Budget: maandnavigatie anders dan de maandkiezer op het Overzicht~~ — afgerond.

**C. Inconsistent tussen pagina's**
13. *Overzicht:* "Binnenkort verwacht" heeft nog kale rijen, naast "Laatste transacties"
    met `TransactionRow`. Nagekeken: het enige verschil is het ronde icoon links
    (categorie, of een pijl bij inkomsten); datum, interval, categorie en bedrag staan
    er al op dezelfde manier. Wacht op een keuze.
14. ~~Overzicht, laptop: "September 2026" twee keer~~ — afgerond.
15. ~~Tegels: ⓘ zweeft los rechts bij een bijschrift over twee regels~~ — afgerond.
16. ~~Telefoon, Regels: knoppen de ene keer naast, de andere keer onder de labels~~ — afgerond.
17. *Terugkerend:* twee keer "Buurtsuper · tweemaandelijks · 3 okt" met verschillende
    bedragen. Uitgezocht op de demo: geen dubbele rij, maar twee reeksen die de detector
    bewust apart houdt, omdat hij één tegenpartij per bedragsgroep splitst
    (`amount_clusters`): 4 aankopen van € 17,77-21,67 en 7 van € 47,41-57,87, elk
    ongeveer twee maanden uit elkaar, gevonden tussen 42 willekeurige
    boodschappen. Beide zijn schijnreeksen. Dat ze dezelfde datum tonen is toeval: de
    kleine had 7 aug verwacht, kwam niet, en schuift met 57 dagen door naar 3 okt
    (`expected_on_or_after`). Wacht op een keuze.

**D. Klein**
18. *Importeren:* het formaatlijstje staat er rauw (`.xls,.xlsx,.csv,.zip,.pdf`), en de
    uitleg noemt het Sheets-tabblad "Invoer BANK".
19. *Regels:* de zoek-placeholder wordt afgekapt ("Zoek op patroon of categor…"), en
    elke regel herhaalt "Tegenpartij + omschrijving bevat".
20. *Telefoon, Transacties:* naast het label "Te categoriseren" wordt de rekeningnaam
    afgekapt ("ASN · Betaal…").
21. *Rekeningen, telefoon:* het icoon van een rekening zijn de eerste twee letters van de
    bank ("AS", "IC").

**Niet beoordeeld:** de API-pagina (Swagger laadt niet in de testomgeving zonder
internettoegang), het inlogscherm (de demo logt automatisch in) en de inhoud van
Uitleg.

### Klein

- **Twee componenten uit het design system liggen nog ongebruikt** (zichtbaar geworden
  bij de audit van 24 september; `Sparkline` is inmiddels aangesloten, zie hieronder).
  Geen van beide is fout, het zijn kansen:
  - `AccountCard` — de rekeningtabel is terecht een tabel (het systeem trekt de grens
    bij zes rekeningen, er zijn er acht), maar ónder `bp-md` scrolt die tabel, en daar
    is dit het patroon dat het systeem aanwijst.
  - `AmountInput` — de beginstand op Rekeningen is een bedrag en zou er een kunnen
    gebruiken; de budgetcellen bewust niet, die zijn te smal voor een valuta-affix.

- **ICS-export van verwachte kosten.** De data is er al: `RecurringSeries.next_expected`
  en `cadence` voeden nu alleen "Binnenkort verwacht" op het dashboard. Een
  `/api/recurring/upcoming.ics`-feed die je in een agenda-app abonneert is een kleine
  toevoeging met verrassend veel nut.

- **Bevestigronde voor terugkerende reeksen.** 37 van de 51 reeksen zijn onbevestigd
  (peiling 2026-09-15), en "Binnenkort verwacht" op het dashboard leunt daarop. Niets
  in de app vraagt ooit om die eenmalige ronde te doen, dus dat lijstje blijft
  onvolledig zonder dat je weet waarom. Een hint op het dashboard of een teller in de
  navigatie is genoeg; het scherm om te bevestigen bestaat al.

- **Toetsenbordbediening in de inbox.** Categoriseren is nu muis-only. Met honderden
  rijen zou `j`/`k` om te bewegen en cijfertoetsen voor je meestgebruikte categorieën
  het tempo flink verhogen. De gegroepeerde weergave (zie "Afgerond sinds dit
  document") vangt het gros van de herhaling al af met één klik per tegenpartij in
  plaats van per transactie; dit is dus vooral nog zinvol voor de Lijst-weergave.

- **"Vergeten abonnementen"-signalering** (geïnspireerd op Dyme's "zombie-abonnementen",
  onderzocht 2026-09-22). Een reeks op Terugkerend die nog `still_open()` is maar
  beduidend langer stil ligt dan zijn eigen cadans rechtvaardigt - een maandelijkse
  reeks die al twee-plus maanden niet is teruggekomen zonder als gestopt gemeld te zijn
  - krijgt een zichtbare "nog nodig?"-indicatie. Geen nieuwe databron: bouwt voort op de
  recurring-detector en de `still_open()`-visuele laag die er al staan.

- **Salarisherkenning op het dashboard** (zelfde onderzoek, 2026-09-22). De
  inkomsten-reeks (`kind=income`) met het hoogste en regelmatigste bedrag - al
  gedetecteerd als terugkerende reeks - laten bevestigen op Overzicht zodra een nieuwe
  matchende transactie binnenkomt: "Salaris ontvangen op [datum], €X". Puur presentatie
  bovenop bestaande data, geen achtergrondtaak - past bij het uitgangspunt dat de app
  nergens automatisch draait.

### Middel

- **Periodevergelijking op Rapportage** (bedacht 2026-09-14). De pagina toont nu één
  momentopname; wat ontbreekt is context. Twee dingen die de meeste waarde toevoegen:
  de gekozen periode náást dezelfde periode een jaar eerder (per categorie, met het
  verschil in euro's en procenten), en daaruit een "grootste stijgers en dalers"-lijst
  zodat je niet zelf twintig regels hoeft te vergelijken. Beide passen op het bestaande
  `/api/reports/categories`-endpoint: dat twee keer aanroepen met een ander datumbereik
  en clientside naast elkaar zetten is al genoeg voor een eerste versie - geen nieuwe
  tabellen, geen migratie.
- **Budget-suggesties op basis van historie.** Bij een nieuw budgetjaar nu alles met de
  hand invullen; een knop "vul in op basis van het gemiddelde van de laatste 3-6
  maanden" per categorie scheelt precies het jaarlijks terugkerende werk waar deze
  roadmap zelf uit is ontstaan.

  *Bijgesteld 2026-09-15, minder urgent dan het leek.* De `Budget`-tabel (per maand) is
  leeg - 0 rijen - maar dat betekent niet dat er geen budget is: 10 van de 21 categorieën
  hebben een `Category.default_monthly_budget`, samen EUR 2.800/maand, en dát is wat het
  dashboard toont. Het per-maand-raster is dus leeg omdat het niet nodig is, niet omdat
  het werk blijft liggen. Wat overblijft is hooguit een suggestie voor de 11 categorieën
  die nog geen standaard hebben, en het per-maand afwijken van dat standaardbedrag.
- **Spaardoelen.** Een streefbedrag (en optioneel een datum) per categorie van het type
  `savings`, met een voortgangsbalk en een projectie ("op dit tempo haal je het in
  maart"). Nieuwe kolommen op `Category` of een kleine nieuwe tabel; `Sparen`/`Beleggen`
  bestaan al als aparte `kind`. Dyme Gold doet exact dit (onderzocht 2026-09-22) - geen
  nieuw idee, wel een bevestiging dat dit ergens waarde heeft.

- **Opvallende-transactiesignalering** (geïnspireerd op Dyme's "grote transactie"-alert,
  onderzocht 2026-09-22, maar bewust anders ingevuld). Dyme gebruikt een vast bedrag als
  drempel; hier zou dat een transactie zijn die significant afwijkt van de eigen
  historische spreiding **binnen die categorie** - dezelfde "meet op de echte data, geen
  vast getal"-discipline die eerder al bij de cashflow-prognose en de vast/variabel-split
  is toegepast. Vraagt een gemiddelde/spreiding per categorie om tegen af te zetten, dus
  iets meer rekenwerk dan een simpele drempel - vandaar Middel in plaats van Klein.
  Nog niet uitgezocht: op hoeveel maanden historie die spreiding betrouwbaar wordt, en of
  een net geïmporteerde categorie met weinig data valse positieven geeft.
- **Cashflow-prognose** (gebouwd en weer teruggedraaid op 2026-09-15 - lees dit eerst).
  De vermogensgrafiek is er de natuurlijke plek voor: zelfde as, zelfde eenheid, de lijn
  vanaf vandaag gestippeld doortrekken. Het rekenwerk is niet het probleem; de
  *databasis* is dat. Wat de eerste poging opleverde:
  - Met alle 51 reeksen kwam er -EUR 6.000 over 90 dagen uit terwijl de eigenaar rond
    break-even zit. Oorzaak: de detector herkent overboekingen naar de eigen
    spaarrekening als vaste last (de eigen naam stond er 8x apart in, plus 2x
    in een andere schrijfwijze, samen duizenden euro's per maand). Dat geld is nooit weg - die spaarrekening is
    alleen niet geïmporteerd.
  - Beperken tot *bevestigde* reeksen haalde dat eruit, maar sloeg door naar de andere
    kant: +EUR 2.000/maand tegenover een werkelijk gemiddelde van +EUR 200 over 11 volle
    maanden. Het salaris was bevestigd, de meeste kosten niet.
  Een lijn die er tien keer naast zit in de *gunstige* richting is schadelijker dan geen
  lijn, dus teruggedraaid. Twee dingen die dit wel haalbaar maken, in deze volgorde:
  de spaarrekening importeren (dan worden die overboekingen intern en vallen ze vanzelf
  af), en pas daarna projecteren. Overweeg dan ook de eenvoudiger variant die geen
  curatie vraagt: doortrekken op het **historisch gemiddelde netto per maand** met een
  bandbreedte (min/max), want dat is gemeten in plaats van afgeleid.
- **Losse tags naast categorieën.** Een orthogonale dimensie dwars door categorieën heen
  (bijv. "zakelijk", "aftrekbaar") - nieuwe many-to-many-tabel, UI om tags op een
  transactie te zetten en erop te filteren. Raakt de bestaande categorisatielogica niet.
- **Meer bankformaten (ING, Rabobank, Revolut/bunq).** Nu alleen KNAB, ASN en de
  eenmalige Sheets-migratie. Per bank een begrensde klus binnen het bestaande
  parser-framework (`backend/app/parsers/`) - alleen de moeite waard als er ook echt
  een rekening bij zo'n bank gebruikt gaat worden.

### Groot

- **Split-transacties.** Eén transactie (bijv. een grote boodschappenbon) over meerdere
  categorieën verdelen in plaats van in zijn geheel aan één categorie hangen. Dit is
  het enige punt waar de rapportages nu structureel van de werkelijkheid afwijken, maar
  het raakt een fundamentele aanname: zowat alles wat nu van `Transaction.category_id`
  uitgaat (budgetten, trends, categorie-overzicht, regels, terugkerende kosten-detectie,
  AI-suggesties, CSV-export) zou met een 1-op-N-relatie moeten leren omgaan. Een nieuwe
  `TransactionSplit`-tabel plus een bewuste doorloop van elke consument daarvan.
- **Automatisch bank-synchroniseren met ASN** (uitgezocht 2026-09-14, nog niet gebouwd).
  Niet rechtstreeks bij ASN mogelijk: hun eigen PSD2 AIS-API (Berlin Group-standaard,
  zie `openbanking.asnbank.nl`) vereist een AISP-registratie bij DNB inclusief
  eIDAS-certificaten - niet haalbaar voor een persoonlijk project.
  Praktische route: **Enable Banking**, een PSD2-aggregator die ASN/de Volksbank als
  aangesloten bank ondersteunt. Voor persoonlijk gebruik op je eigen rekeningen
  ("Restricted Production") is dit gratis - geen contract, geen creditcard, geen
  eIDAS-certificaten van jouw kant nodig. Simpele API-key-achtige flow: account
  aanmaken, een "applicatie" registreren (levert een ID + een in de browser
  gegenereerde privésleutel op), requests ondertekenen met een JWT. Een bestaande
  Home Assistant-integratie (`SurfHost/ha-enablebanking` op GitHub) gebruikt dit al
  specifiek voor ASN, dus in de praktijk beproefd.
  GoCardless/Nordigen (de bekendste gratis PSD2-aggregator) is sinds juli 2025 dicht
  voor nieuwe aanmeldingen - dus geen optie meer, vandaar Enable Banking.
  Hoe de koppeling werkt: redirect naar ASN (inloggen/bevestigen in de ASN-app, QR-code
  als fallback op desktop) - vergelijkbaar met de bestaande OIDC-login. Op de
  achtergrond ophalen mag daarna ~4x per dag (ruim genoeg voor een dagelijkse sync).
  Twee harde beperkingen, niet op te lossen door deze app: de toestemming is niet voor
  altijd (maximaal 180 dagen, vaak korter, per bank verschillend - dus periodiek
  opnieuw bevestigen in de ASN-app blijft nodig), en transactiehistorie ver terug
  ophalen kan na verloop van tijd beperkt worden tot de laatste 90 dagen (relevant
  voor een eenmalige backfill, niet voor lopende sync).
  Implementatie zou een nieuw importpad worden náást de bestaande CSV-upload
  (`backend/app/parsers/`), met dezelfde dedup/normalisatie-pipeline als nu, plus
  opslag van de Enable Banking-sleutel als secret. Open ontwerpvraag: deze app draait
  bewust nergens automatisch op de achtergrond (zie "Won't have:
  Automatisch/periodiek AI-categoriseren" hieronder) - een "Nu synchroniseren"-knop
  past bij die filosofie, een echte achtergrondtaak is nieuwe infrastructuur (er is nu
  geen scheduler in de app). Nog te beslissen voordat dit gebouwd wordt.

## Bewust niet doen (voorlopig)

- **Automatisch/periodiek AI-categoriseren** (bijv. na elke import). Expliciet in
  strijd met het uitgangspunt dat de functie alleen op aanvraag draait - bewust niet
  doen, tenzij dat uitgangspunt zelf heroverwogen wordt.
- **Multi-user ondersteuning.** De app is bewust single-user; niet de moeite waard.
- **Verouderde "Random dingen"-AI-suggesties opruimen.** Geschrapt (2026-09-14): de
  data wordt vaak genoeg opnieuw geüpload dat dit zichzelf oplost.
- **Kostenbewaking op de Gemini-integratie.** Geschrapt (2026-09-14), op verzoek.
- **"Opnieuw beoordelen" per afgewezen AI-suggestie.** Geschrapt (2026-09-14), op
  verzoek - de omweg via selectie is genoeg.
- **Echte undo bij het verwijderen van een categorie.** Geschrapt (2026-09-14), op
  verzoek. Archiveren heeft al undo (zie hieronder), verwijderen bewust niet:
  `DELETE /api/categories/{id}` verwijdert de rij écht en dat cascadeert naar
  `Budget`, `CategoryRule`, `RuleSuggestion` en `AiSuggestion` (allemaal
  `ondelete="CASCADE"` op `category_id`). De categorie terugzetten zou dus alleen de
  naam herstellen, niet de regels of budgetten die eraan hingen - een nep-undo die
  dat verbergt is erger dan geen undo, en een echte undo (soft-delete) was meer dan
  het waard is.
- **Overstappen op boekdatum in plaats van transactiedatum.** Onderzocht 2026-09-15,
  bewust niet gedaan. Beide exports hebben twee datums (KNAB: `Transactiedatum` /
  `Boekdatum`, ASN: `Datum` / `Verwerkingsdatum`); de parsers gebruiken de eerste voor
  `booking_date`. De redenering vóór boekdatum is op zich juist - dát is het moment
  waarop het saldo beweegt. Drie redenen om het toch te laten:
  1. Het lost niets op. De hypothese was dat het de negatieve saldodagen verklaarde,
     maar die drie dagen (aug 2025) komen allemaal uit de Sheets-migratie, niet uit een
     bankexport. In de KNAB-exportperiode is geen enkele dag negatief.
  2. De saldoketen is aantoonbaar heel: `find_balance_gaps` vindt **0** gaten over alle
     ASN-transacties. Zou de volgorde fout zijn, dan zou juist dát opvallen.
  3. `booking_date` zit in de dedup-hash (`dedup.strong_key`). De kolom omwisselen geeft
     elke al geïmporteerde transactie een nieuwe sleutel, waarna opnieuw importeren
     alles dubbel toevoegt. Dat vraagt een migratie die de hashes herberekent - veel
     risico voor een verschil van 1-3 dagen op 20% van de KNAB-rijen en 3% van ASN.
  Er is ook een inhoudelijk argument vóór de huidige keuze: voor budgetteren wil je de
  uitgave zien in de maand waarin je hem deed, niet waarin de bank hem verwerkte.

## Design system v9 — openstaande punten (bijgehouden tijdens fase A-D)

Geen van de bugs die tijdens fase A-D zijn gemeten (Sparkline-breedte, Badge/Banner/
Amount-tone-fallback, tooltip-contrast, `bt-table--stickyfirst`, z-index op de vier
portalled panelen, de dubbele Modal-titel-id) staat nog open - elk is gefixed en met
een meting op `:8000` bevestigd, zie "Afgerond sinds dit document" hieronder. Wat wél
openstaat, voor als dit na fase I wordt teruggelezen:

- **DatePicker verloor zijn maand/jaar-snelmenu** (fase C). De oude versie kon een
  datum twee jaar terug in drie klikken bereiken; v9's `CalendarGrid` stapt alleen
  per maand. Bewust geaccepteerd omdat de app-geschiedenis nu ~21 maanden beslaat
  (dus hooguit 21 klikken) - de moeite waard om terug te halen als de geschiedenis
  fors doorgroeit en dat aantal oploopt. Geen bug, wel een functieverlies.
- **Toast verloor zijn fade-uit-animatie vóór verwijdering** (fase C). De oude
  versie wachtte 180ms zodat een toast wegging in plaats van verdween; v9's eigen
  `Toast` verwijdert direct uit de state. Geaccepteerde vereenvoudiging, geen bug -
  terug te halen door een korte CSS-transitie aan `.bt-toast` toe te voegen als het
  ooit stoort.
- ~~Fase H (Help.tsx: vier hues → drie `way-*`-hues) is nog niet gestart~~ -
  **afgerond**, zie de fase H-entry hieronder. De keuze (alle vier groepen
  blijven, "Aan de slag" krijgt positie als kanaal in plaats van een hue) is
  gemaakt zonder voorafgaande afstemming, op expliciet verzoek om de hele
  integratie af te maken - dit is de plek om terug te komen als die keuze niet
  bevalt.

## Afgerond sinds dit document

Bijgehouden zodat de lijst hierboven een eerlijk beeld blijft geven van wat nog
openstaat. Niet alles hier kwam uit deze roadmap - een deel is later apart gevraagd.

**Bedragen, rekeningnummers en namen in dit document zijn verzonnen.** De metingen zijn
op echte data gedaan, maar op 2026-12-27 zijn de cijfers die iets over de eigenaar zeggen
vervangen door ronde voorbeelden met dezelfde strekking. Zet hier, in tests en in
commentaar geen echte gegevens meer neer.

- **Persoonlijke gegevens uit de bestanden gehaald** (2026-12-27). Rekeningnummers, het
  ICS-klantnummer, namen, tegenpartijen, winkelbezoeken en bedragen in code, tests en
  documentatie zijn vervangen, ook in één zin op de Uitleg-pagina.
  - *De test-IBAN's* hebben een geldig controlegetal, want de tests hebben dat nodig, maar
    falen bewust op de elfproef. Ze kunnen dus niet van iemand anders zijn.

- **Geschikt gemaakt voor Kubernetes** (2026-12-27). Uit een nagelopen lijst van de
  gebruiker; wat de installatie zelf regelt (één replica, `/tmp`, back-up) staat daar.
  - *Geen start zonder goede `SECRET_KEY`.* De app startte gewoon met
    `change-me-in-production`, en wie die waarde kent kan zelf een sessie ondertekenen.
    Nu stopt hij, al vóór de migraties, als de sleutel ontbreekt, de standaard is of
    korter is dan 32 tekens. Ook de waarde uit `.env.example` (29 tekens) wordt geweigerd.
    Lokaal ontwikkelen kan met `ALLOW_INSECURE_SECRET_KEY=true`; de tests hebben die
    uitzondering niet nodig, die gebruiken een lange testsleutel.
  - *`/api/ready` naast `/api/health`.* Health blijft bewust `200` zonder database, want
    herstarten repareert geen database. Ready gebruikt een eigen verbinding zonder pool
    en met time-outs van 2 seconden: via de gewone pool zou een drukke app 30 seconden
    wachten en als "database weg" tellen. Getest met een poort die weigert en met een
    server die verbindt en daarna zwijgt.
  - *Vaste pakketversies.* Het image en de CI installeren uit `uv.lock` in plaats van uit
    de ondergrenzen in `pyproject.toml`. In het image staan ze in `/opt/venv`.
  - *CI.* Tests draaien op Postgres 18, de versie in het cluster. Het image wordt vóór
    publicatie gestart zonder rechten en met een alleen-lezen bestandssysteem, en
    health/ready worden gecontroleerd met en zonder database.
    `docker-compose.yml` staat bewust nog op 16: een datamap van 16 start niet onder 18.
  - *Regressietest bestandslek uitgebreid.* Die stuurt het pad nu letterlijk naar de app,
    want de testclient ruimt `//` en `../` zelf al op.

- **Drie Budget-tests vielen om zodra het geen september meer was** (2026-12-27). De
  maandweergave opent op de huidige maand, terwijl de testdata in september 2026 staat.
  Gemeten: in december 3 van de 21 rood, met de systeemdatum op 29 september alle 21
  groen. Dat hield ook de image tegen, want CI bouwt die pas als de frontendtests
  slagen. De datum staat nu vast in `Budget.test.tsx`; de pagina zelf is niet gewijzigd.
  Dezelfde suite met de datum op 5 januari 2027 liet er nog één zien: "houdt twee
  rekeningen met dezelfde naam uit elkaar" in `Reports.test.tsx`, want de standaardperiode
  is dit jaar. Daar staat de datum vast via `vi.hoisted`, omdat `Reports.tsx` "vandaag"
  al bij het laden van de module bepaalt.
  In de backend idem één (`test_the_per_account_report_carries_...`, gemeten met
  `faketime`); die vraagt nu expliciet de periode 2026 op.

- **Beveiliging: bestanden buiten `static` waren zonder inloggen op te vragen**
  (2026-12-27). Gevonden bij de controle of de repo public kan. De catch-all route die
  de SPA uitlevert plakte het pad uit de URL ongecontroleerd achter `STATIC_DIR`.
  - *Reproductie, lokaal met uvicorn:* `/..%2fsecret.txt`, `/../secret.txt` en
    `//etc/passwd` gaven alle drie de inhoud van het bestand, met status 200 en zonder
    sessie. `/proc/self/environ` (met `SECRET_KEY` en het databasewachtwoord) kwam leeg
    terug.
  - *Authentik dekte dit niet af.* De router gebruikt `chain-no-auth`: de app doet zelf
    OIDC, en deze route hoort zonder sessie te werken, want het inlogscherm komt eruit.
  - *Fix:* alleen uitleveren als het opgeloste pad (`resolve()`) binnen `static` ligt,
    anders `index.html`. De route zit nu in `mount_frontend(app, static_dir)`, omdat hij
    zonder gebouwde frontend niet bestond en dus niet te testen was.
  - *Test:* `tests/test_static_files.py`, drie varianten, alle drie rood op de oude code.

- **Design system v10 in `docs/design-system-source/`** (2026-09-29). De gebruiker liet
  het voorstel hieronder (Sparkline `fill` + afgesneden stip) in Claude Design System
  verwerken; de nieuwe export vervangt de map in zijn geheel, `NOTE.md` blijft.
  Vergeleken met v9 (`diff -rq`): alleen `Sparkline` (README, preview, `bundle.js`,
  `index.d.ts`), een nieuwe regel `.bt-sparkline-fill` in `bundle.css`, de
  StatTile-preview (nu met `fill`), `EXPORT.md` en `design-system.json`
  (lastChange). Verder niets.
  - *De app volgt v10 al inhoudelijk.* Zelfde aanpak (meten en opnieuw tekenen, niet
    uitrekken) en dezelfde marges: 5px rechts, boven en onder, 1px links.
  - *Namen gelijkgetrokken met v10* (op verzoek). De wrapper heet nu
    `.bt-sparkline-fill` (regel letterlijk uit v10's `bundle.css` overgenomen in
    `design-system.css`) in plaats van Tailwinds `w-full`, `className` gaat altijd
    naar de svg en de wrapper krijgt `wrapClassName` (Overzicht: `mt-2`). Zichtbaar
    niets veranderd: opnieuw gemeten op 320 t/m 1440, licht en donker, dezelfde
    breedtes als ervoor (svg = binnenbreedte van de tegel, stip heel, 12px boven de
    lijn). De test controleert nu op `bt-sparkline-fill`.
  - *Bewust niet overgenomen:* v10 zet de breedte ook inline op de svg
    (`style={{ width }}`). In de app houdt `.bt-chart--fixed { align-self:
    flex-start }` (eigen regel, zie het v9-item) dat al vast; beide doen hetzelfde.

- **Sparkline vult de tegel; bewuste afwijking van het design system** (2026-09-29).
  Gemeld door de gebruiker: de lijn in de maandtegels van Overzicht liet rechts lege
  ruimte. Dat was geen bug maar een voorschrift: `Sparkline/README.md` zegt "120×32
  by default … the size is not negotiable", zodat dezelfde reeks op elk scherm
  dezelfde vorm heeft (zie de sparkline-items van 24 september hieronder). De
  gebruiker koos ervoor daarvan af te wijken, op elke breedte.
  - *Gemeten vóór.* Leegte rechts van de 120px-lijn: 19px op 390, 166 op 768, 294 op
    1024, 80 op 1280, 120 op 1440. Op 320 was de tegel van binnen 104px, dus stak de
    lijn er 16px buiten. En op elke breedte was de laatste stip half afgesneden: hij
    stond met zijn middelpunt precies op de rand van de SVG (`cx = width`).
  - *Nu.* `Sparkline` heeft een prop `fill`: meet de breedte van zijn container
    (`useMeasuredWidth`, dezelfde als bij de grote grafieken) en tekent de lijn op die
    breedte opnieuw. Niet uitrekken met `preserveAspectRatio`, want dan worden de lijn
    en de stip mee vervormd. Links begint de lijn 1px binnen de rand (halve
    lijndikte), gelijk met de tekst erboven; rechts en boven/onder blijft 5px vrij
    voor de stip met zijn ring. Gemeten na: de SVG is op alle acht combinaties (320 t/m
    1440, licht/donker) exact de binnenbreedte van de tegel, 0px leeg, stip heel.
    Alleen Overzicht zet `fill`; de standaard blijft 120px zoals het systeem wil.
  - *Waarom dit de regel niet breekt waar het ertoe doet.* "Keep every sparkline in a
    list the same width" blijft waar: de tegels in één rij zijn altijd even breed, dus
    de vormen naast elkaar zijn vergelijkbaar. Wat je opgeeft is dat dezelfde reeks op
    een telefoon en een laptop net iets anders oogt.
  - *Tests.* Dashboard: de sparkline volgt de tegelbreedte (`w-full`-wrapper) en de
    stip valt binnen de SVG; beide faalden eerst. De oude test "houdt elke sparkline
    even breed" (die de vaste breedte bewaakte) is door de eerste vervangen.
  - *Voorstel voor het design system*, om bij de volgende export mee te geven zodat die
    dit niet terugdraait:

    > **Sparkline — add `fill`, and keep the dot inside the box.**
    > In a StatTile the fixed 120px leaves the right part of the tile empty (80px at a
    > 1280 viewport, 294px at 1024, and at 320 the tile is only 104px wide so the line
    > overflows it). Proposal: an optional `fill` prop that measures the container and
    > redraws the path at that width (not stretched, so stroke and dot keep their size).
    > The rule "keep every sparkline in a list the same width" still holds, because
    > tiles in one row share a width. Default stays 120×32.
    > Separately, a bug in the current component: the last point's dot is drawn at
    > `cx = width`, so half of it is clipped by the SVG edge at every size. Inset the
    > drawing by the dot's radius plus its ring (5px) on the right, top and bottom, and
    > by half the stroke (1px) on the left.

- **Styling-review punten 14-16** (2026-09-29). Gemeten op de demo op 320, 390, 1024
  en 1280 px, licht en donker: Overzicht, Regels, Budget en Terugkerend scrollen
  nergens zijwaarts, geen consolefouten.
  - *14, Overzicht-kop.* Op de laptop stond de maand als kop links én in de
    maandkiezer rechts. Nu is de kiezer overal de titel, links, zoals op de telefoon al
    was; de `<h1>` blijft voor schermlezers (`sr-only`). "Naar laatste" staat ernaast
    en verschijnt alleen als je bent teruggestapt. Gemeten: "September 2026" staat op
    elke breedte één keer zichtbaar in beeld. Daarmee verviel de aparte
    laptopvariant van `MonthPicker` (en de onzichtbare plaatshouder-knop die alleen
    daar nodig was).
  - *15, ⓘ in een tegelbijschrift.* Het icoon was een los flex-item naast de tekst.
    Liep "verwacht € 210,40 te kort" over twee regels, dan bleef het 86 px rechts van
    "kort" hangen (390 px); op 320 px geldt hetzelfde voor alle "verwacht"-regels
    (27-37 px), en "22% t.o.v. normaal" werd in een smal kolommetje geperst met het
    icoon op een eigen regel. Nu zit het icoon vast aan het laatste woord
    (`withExplain` in `Dashboard.tsx`) en mag `.bt-stat__foot` afbreken, zodat het
    bijschrift als geheel naar de volgende regel gaat. Gemeten: op alle breedtes
    staat het icoon 4 px achter het laatste woord, op dezelfde regel.
  - *16, Regels op de telefoon.* Labels en knoppen deelden één regel met
    `flex-wrap`; op 390 px stonden de knoppen bij 4 van de 23 regels ernaast en bij
    de rest eronder, en daarbinnen deels links en deels rechts. Nu staan ze altijd op
    een eigen regel, rechts. *Bijvangst, bij het meten gevonden:* de filters van
    "Regels" stonden als actie naast de sectietitel, waren 353 px breed en krompen niet
    (`.bt-section__actions` is `flex: none`). Daardoor was de titel "Regels" op elke
    telefoonbreedte 0 px breed (het zoekveld lag eroverheen) en scrolde de pagina op
    320 en 360 px 61 en 21 px zijwaarts. De filters staan nu in de sectie zelf, zoals
    onder "Voorstellen" op dezelfde pagina; ook op de laptop.
  - *Tests.* Dashboard (kop op laptop en telefoon, "Naar laatste", icoon vast aan het
    laatste woord) en Rules (knoppen op een eigen regel, filters niet in de kop);
    alle faalden eerst op de oude code. Drie bestaande Dashboard-tests zoeken de hele
    zin nu via een `fullText`-matcher, omdat het laatste woord in een eigen span zit.
  - *Uitleg-schermafbeeldingen* opnieuw: overzicht-tegels, regels-voorstellen,
    regels-tabel en regels-bekijken. Die van regels-voorstellen (laptop) liet nog het
    filter over de volle breedte zien, van vóór de fix in 4b94645.

- **Styling-review punt 9: geen minteken op een saldo** (2026-09-29). Gesloten zonder
  codewijziging. Het design system zegt letterlijk "Don't show a sign on the balance.
  Use negative tone for a debt instead."; de gebruiker koos ervoor dat te volgen. Een
  negatief saldo (creditcard) blijft dus rood zonder minteken, op Rekeningen én in
  Rapportage "Per rekening" (tabel en telefoonrij, beide `sign="none"`).

- **Styling-review punten 6-8 en 10-12** (2026-09-29). Gemeten op de demo op 320, 390
  en 1280 px, licht en donker: nergens zijwaarts scrollen, geen consolefouten.
  - *6, Back-up.* Het kale `<input type="file">` ("Choose File") is vervangen door
    dezelfde `FileDropzone` als op Importeren, beperkt tot `.json`. "Back-up
    downloaden" was volle breedte doordat `.bt-section__body` een flexkolom is (items
    rekken dan uit); `self-start` maakt hem 161 px breed in plaats van 672.
  - *7+8, Categorieën.* De intro noemde het Settings-tabblad van de oude Google Sheet;
    nu zegt hij wat categorieën doen en dat de app de kleuren zelf kiest. Het label
    "Auto" stond op bijna elke rij en zei daardoor niets meer; alleen "Dubbele kleur"
    blijft, als uitzondering. Het Uitleg-bijschrift en de schermafbeelding zijn mee
    aangepast.
  - *10, Rapportage "Per rekening".* De twee tabellen (per bank, per rekening) kregen
    elk hun eigen automatische kolombreedtes. Nu hebben de bedragkolommen een vaste
    breedte en neemt de eerste kolom de rest: in beide tabellen staan de kolommen op
    1280 px op exact dezelfde x-posities (273/773/873/973/1075/1167). Op de telefoon
    worden het rijen zoals elders (titel, IBAN, "in · uit · N transacties", rechts netto
    en saldo), zodat niets meer buiten beeld valt. Het saldo in die rij toont net als
    de tabelkolom geen minteken (`sign="none"`); dat hangt af van de keuze bij punt 9.
  - *11, Budget-tegels.* Elk bijschrift noemt het jaar ("uitgaven in 2026", "onder
    budget in 2026"). Op de telefoon twee per rij, zoals op het Overzicht: 173 px breed
    op 390, 138 px op 320. Alleen "onder budget in 2026" loopt op 320 over twee regels.
    Daarbij viel op dat een tegel met een ⓘ 4 px lager stond dan zijn buurman: de
    uitlegknop is 18 px hoog tegen een labelregel van 14 px. `margin-block: -2px` op
    `.bt-stat__label .bt-explain`; gemeten stonden de bedragen daarna op dezelfde hoogte
    (445/445 en 547/547 px). Dat geldt voor elke tegel met een ⓘ in de app.
  - *12, Budget-maandnavigatie.* Hetzelfde kader als de maandkiezer op het Overzicht
    (`rounded-md border border-border-default px-1`). Het jaartal staat er bewust niet in;
    de jaarkiezer staat al in de kop van de pagina.
  - *Uitleg-schermafbeeldingen* opnieuw gemaakt voor de pagina's die door punten 1-12
    veranderd zijn: budget-tegels, categorieen, rapportage-per-rekening,
    rapportage-vermogen, backup en weergave (die van Terugkerend bleken ongewijzigd).
  - *Tests.* `Backup.test.tsx` (nieuw), `Categories.test.tsx`, `Reports.test.tsx` en
    `Budget.test.tsx`; alle nieuwe tests faalden eerst op de oude code. De ⓘ-uitlijning
    is alleen in de browser te meten (jsdom rekent geen CSS door) en is daar gemeten.

- **Styling-review punt 5: bankomschrijving zonder de aanhalingstekens van ASN**
  (2026-09-29). Titels als `'Tankstation Dorpstad>Dorpstad 01.09.2026 … Apple Pay
  betaling BEBELGIE'`.
  - *Afgewogen.* Een winkelnaam uit de terminalregel halen (bijvoorbeeld het stuk
    vóór `>`) is afgewezen door de gebruiker: het formaat verschilt per bank en
    terminal, en een verkeerd geraden naam is erger dan de rauwe tekst. Zelf een
    weergavenaam zetten via regels is genoteerd als mogelijkheid, maar niet gekozen.
  - *Gekozen: alleen de weergave rustiger.* De aanhalingstekens zijn de quoting van
    ASN's CSV rond het veld "Omschrijving" (`parsers/asn.py:181` neemt ze letterlijk
    over). `bankText` in `format.ts` haalt alleen dat buitenste paar weg, overal waar
    een omschrijving getoond wordt: Transacties (rij, tabel, groepen), het
    detailvenster, Overzicht, Terugkerend en Regels.
  - *Bewust niet in de importer.* De opgeslagen omschrijving hoort bij de sleutel die
    een opnieuw geïmporteerde regel als dubbel herkent (`dedup_hash`). Een opgeschoonde
    omschrijving zou bij het opnieuw importeren van een oud bestand dubbele
    transacties opleveren.
  - Titels stonden al op één regel met een ellips (`.bt-txrow__title`, `truncate`); op
    de laptop paste deze toevallig in zijn geheel. Het detailvenster toont de volledige
    tekst.
  - *Tests.* `format.test.ts` (quotes weg, verder niets, "Jan's fietsen" blijft staan)
    en een Dashboard-test met precies dit voorbeeld; die faalde eerst.
  - *Niet in de browser nagemeten.* De demo-data heeft geen omschrijvingen met quotes.

- **Styling-review punten 1-4: ingeklapte tabelkolommen, kleurkiezers, y-as**
  (2026-09-29). Uit de lijst "Styling-review van 29 september" bovenaan.
  - *1 en 2, telefoon: Terugkerend en Importeren.*
    - *Oorzaak.* Beide toonden op de telefoon nog een tabel. De eerste kolom vangt de
      resterende ruimte op (`width: 100%` + `max-w-0`, zodat hij kan afkappen). Onder
      bp-md namen de vaste kolommen (`whitespace-nowrap`) al meer ruimte dan het
      scherm breed was, en die kolom kromp tot zijn opvulling: namen onzichtbaar, bij
      Importeren "Be". Categorieën had precies deze fout eerder en kreeg toen rijen.
    - *Fix, keuze van de gebruiker.* Hetzelfde patroon als bij Categorieën: onder bp-md
      rijen in een `ListFrame`. Terugkerend: naam met labels, daaronder ritme,
      verwachte datum en categorie, rechts het bedrag; tikken opent de reeks.
      Importeren: bestandsnaam (mono), daaronder bron, tijd en aantallen, met
      "Terugdraaien" in de rij.
    - *Nagemeten op 390 px, licht en donker.* Geen tabellen, 0 afgekapte namen, geen
      overflow. De regressietests faalden eerst op de oude code.
  - *3, Weergave.*
    - Drie fouten: de getoonde standaardwaarden waren kleuren van vóór het design
      system (#1f6feb blauw tegenover #0d6259 in de app, en alle vier ook in donker).
      "Hoofdaccent" zette `--color-brand`, wat niets meer leest, dus die kiezer deed
      niets. Positief, Negatief en Waarschuwing zetten `--color-*`, wat alleen
      Tailwind-klassen volgen; de 25 plekken in `design-system.css` die `--positive`
      enzovoort lezen, bleven oud.
    - *Fix, keuze van de gebruiker: repareren.* De kiezers zetten nu de token zelf
      (`--accent`, `--positive`, ...). De afgeleide tinten (hover, active, subtle,
      strong, border) worden met `color-mix` opnieuw opgebouwd tegen `--surface-raised`
      en `--ink-primary` van het actieve thema, zodat één eigen kleur in licht en donker
      werkt.
    - `ACCENT_DEFAULTS` klopt nu met `index.css`, en een test vergelijkt de twee.
      Vitest geeft CSS-imports leeg terug, ook met `?raw`, dus de test leest het bestand
      van schijf, met een kleine typedeclaratie in `src/test/node-fs.d.ts` in plaats
      van `@types/node`.
    - De kleurkiezer van een nieuwe categorie begint op de accentkleur in plaats van
      #1f6feb.
    - *Nagemeten.* Hoofdaccent #aa2266 kleurt de primaire knop, de subtle-badge en het
      actieve navigatie-item mee.
  - *4, y-as.* LineChart en BarChart tekenden altijd `[max, 0, min]`. Een minimum net
    onder nul (−500 bij een maximum van 20.000) kwam 6 px onder "€ 0" terecht. Nieuwe
    helper `spacedTicks`: een label dat binnen 14 px van een eerder label zou vallen,
    vervalt, met voorrang voor het maximum en 0. De lijn loopt gewoon door onder nul.
    Nagemeten op Rapportage: Vermogen toont "€ 20.000" en "€ 0", met minstens 112 px
    tussen de labels van elke grafiek. De regressietest faalde eerst op 6,0 en 6,9 px.

- **Ring op het Overzicht met "Uitgegeven" in het midden, net als Rapportage**
  (2026-09-29). Gemeld door de gebruiker als inconsistentie. Het leek een losse
  parameter, maar de twee ringen telden niet hetzelfde:
  - Rapportage telde `expense` per categorie, over alle categorieën.
  - Het Overzicht telde `total` (netto, uitgaven min terugbetalingen), en de backend
    gaf alleen de top 8 (`top_categories[:8]`).
  - De tegel "Uitgaven" daarboven is de som van `expense`.

  Met alleen `centerValue` had het midden bij een terugbetaling of een negende
  categorie lager uitgevallen dan de tegel. Keuze van de gebruiker: zelfde als
  Rapportage.
  - De backend geeft nu alle uitgavencategorieën mee; `foldTail` vouwt de staart.
  - De ring telt `expense`, grootste eerst, en in het midden staat de som.
  - Regressietests: `test_the_overview_ring_gets_every_spending_category` faalde
    eerst op 8 tegen 9. De Dashboard-test met een terugbetaling (netto 280, uitgaven
    300) faalde eerst omdat "Uitgegeven" ontbrak.

- **Rekeningen overal als "Bank · Naam"** (2026-09-29). Vraag van de gebruiker:
  Transacties toonde in het rekeningfilter "ASN · Spaarrekening", maar Rapportage
  alleen de eigen naam. Daardoor was niet duidelijk hoe je een rekening moet noemen:
  met of zonder bank erin. De gebruiker had de bank juist uit de namen gehaald, en
  dat maakte de dubbele "Betaalrekening" in de Vermogen-grafiek (zie hieronder)
  onleesbaar.
  - *Inventaris vóór de wijziging.*
    - Met bank of IBAN: het rekeningfilter bij Transacties, de pagina Rekeningen
      (gegroepeerd per bank) en de tabel "Per rekening" (met IBAN).
    - Alleen de naam: de Vermogen-legenda en -tooltip, de metaregel bij Transacties,
      het actieve-filterlabel, de kop en de regel "Rekening" in het detailvenster,
      de melding "gedekt door", Laatste transacties op het Overzicht, de kolom
      Terugkerend en de saldowaarschuwing bij Importeren.
  - *Keuze van de gebruiker: altijd bank + naam.* Eén helper `accountLabel(bank, name)`
    in `format.ts`, overal gebruikt. De naam beschrijft waar de rekening voor is, de
    bank komt uit het IBAN. De backend stuurt `bank` nu mee naast `account_name` in
    `_recent`, `balance_history`, `balance_gaps`, `RecurringOut` en
    `CoveredSpending`. Het veld `account_name` zelf is niet veranderd, dus de
    CSV-export blijft gelijk.
  - *Telefoon.* "ASN · Betaalrekening · Boodschappen" kapte in 26 van de 50 rijen op
    390 px de categorie af. Keuze van de gebruiker: op de telefoon staat de categorie
    eerst ("Boodschappen · ASN · Betaalrekening"). Nagemeten: op 390 px wordt de
    categorie in 0 rijen afgekapt, alleen het eind van de rekeningnaam. Op 320 px
    gebeurt het nog in 6 van de 50 rijen. De laptop houdt aparte kolommen. Op de
    telefoon laat het Overzicht de rekening sinds de vorige ronde al weg.
  - *Waarschuwing bij Rekeningen.* Een naam die bij dezelfde bank al bestaat
    (hoofdletters en spaties genegeerd) geeft een waarschuwing onder het naamveld,
    zonder iets tegen te houden. Zonder dubbeling staat daar hoe de naam overal
    getoond wordt ("ASN · Spaarrekening"). De uitleg onderaan de pagina zegt nu: noem
    een rekening naar waar hij voor is, zonder de bank.

- **Vermogen-grafiek: tooltip stapelde regels op, gelijknamige rekeningen
  overschreven elkaar** (2026-09-29). Melding van de gebruiker, met een screenshot:
  vooral rechts in de grafiek kreeg de hover-tooltip steeds meer regels, die pas bij
  opnieuw hoveren verdwenen. Op de screenshot stonden ~20 afwisselende regels "Vaste
  Lasten" en "Betaalrekening". De legenda liet vier namen twee keer zien.
  - *Oorzaak.* Elke lijn gebruikte `account.account_name` als sleutel: voor de
    datakolom in `balanceRows` en voor de React-`key` van de tooltipregels.
    Rekeningnamen zijn niet uniek (alleen de IBAN is dat).
    1. Twee rekeningen met dezelfde naam deelden één kolom, dus het saldo van de ene
       overschreef dat van de andere, en beide lijnen tekenden dezelfde data.
    2. Dubbele keys tussen tooltipregels die verschijnen en verdwijnen (een
       gelijknamig paar dat samen stopt, bij de gebruiker twee gesloten rekeningen) laten
       React oude regels laten staan.
  - *Reproductie.* Op de demo met dezelfde patronen: twee keer "Betaalrekening",
    twee keer "Reserve" (alleen juni-juli), en een "KNAB Creditcard". Een Playwright-sweep
    heen en weer met de muis gaf op de oude code tot **78** tooltipregels, en met de
    fix maximaal 6 (vier rekeningen, de creditcard en het totaal). Alleen dubbele namen,
    of alleen verschuivende regels met unieke namen, gaf nog géén ophoping; het is
    de combinatie.
  - *Fix.* De sleutel is nu `account-{id}` en de naam gaat mee als nieuwe `label` op
    `LineSeries`, die tooltip en legenda tonen. Een rekening die "Totaal" heet, botst
    daardoor ook niet meer met de totaallijn. De andere grafieken gebruiken vaste
    sleutels ("Vast", "Inkomsten", ...) en categorienamen zijn uniek in de database,
    dus die hadden dit probleem niet.
  - *Tests.* Twee regressietests in `Reports.test.tsx`: één op het overschreven saldo
    (faalde eerst: € 120,00 ontbrak) en één op het ophopen (faalde eerst: 10 regels
    waar er hooguit 5 horen).
  - *Nog open.* De legenda en de tooltip tonen twee keer "Betaalrekening" zonder
    onderscheid. Welke rekening welke is, zie je alleen aan de kleur.

- **Ringgrafiek (Overzicht en Rapportage) lijnt uit met de rest van de pagina**
  (2026-09-29). Melding van de gebruiker, met een screenshot van het Overzicht: de
  ring "lijnt niet netjes uit". Gemeten: de ring was vast 168 px en stond met de
  legenda linksboven. Op het Overzicht was de staafgrafiek ernaast 334 px hoog, dus
  de onderste helft bleef leeg, en rechts ook. De bedragen stonden direct achter de
  naam en vormden geen kolom. De gebruiker koos alle vier de voorstellen:
  - *Bedragen in één kolom.* In `ChartLegend` staat bij de verticale variant elk
    bedrag met `margin-left: auto` tegen de rechterrand. Nagemeten: één
    `right`-waarde voor alle bedragen per grafiek. Lange namen worden afgekapt met
    een ellips in plaats van de kolom te verschuiven.
  - *Ring vult zijn vak.* Op het Overzicht is de sectiebody `flex-1` + `justify-center`,
    zodat de ring verticaal gecentreerd staat naast de staafgrafiek. Nagemeten op
    1024, 1100, 1280 en 1440: sectie 334 px, even hoog als de buurman, en het midden
    van de ring valt precies op het midden van de body. Twee valkuilen: `items-center`
    werkt niet, want `.bt-section__body` is al een ongelaagde flex-kolom, en Tailwind
    v4 leest de `_` in `[&>.bt-section__body]` als spatie (gegenereerd:
    `>.bt-section body`). Daarom staat er nu `[&>*:last-child]`. Het Overzicht heeft
    een ring van 184 px. Met 232 px schoof de legenda rond 1024 px onder de ring, en
    dan kreeg de staafgrafiek ernaast 88 px lege ruimte. Rapportage (volle breedte)
    heeft 232 px.
  - *Verdeeld over de breedte.* Ring en legenda staan gecentreerd. De legenda neemt de
    rest van de rij, tot 26rem, zodat de bedragen niet ver van hun naam komen te staan.
  - *Staart als "Overig".* `foldTail` in `charts.tsx` wordt nu door beide pagina's
    gebruikt: vijf bogen plus "Overig (n)", dus maximaal zes, zoals het design system
    zegt. Het Overzicht vouwde niets en toonde er acht; Rapportage vouwde bij zes plus
    Overig. "Te categoriseren" en "Overig" vielen allebei op `chart-other` en waren
    daardoor hetzelfde grijs. Keuze van de gebruiker: Overig krijgt `chart-other`
    gemengd naar `chart-track` (55%). Gemeten in licht rgb(125,118,105) tegenover
    ~rgb(174,169,158), in donker rgb(138,131,118) tegenover ~rgb(93,88,77).
  - De Uitleg-screenshot `rapportage-categorie` is opnieuw gemaakt, en de alt-tekst
    ("met balken") klopt nu met de ring.

- **Overzicht compacter en volgens het design system; bug "€ −38,15 over het budget"**
  (2026-09-28). Vraag: dezelfde styling-ronde als op Transacties. De gebruiker koos
  alle vier voorgestelde pakketten en de bugfix. Gemeten met Playwright op de demo
  (390 en 1280 px), vóór → na:

  | | Telefoon (390) | Laptop (1280) |
  |---|---|---|
  | Hoogte hele pagina | 3974 → 3260 px | 2110 → 2003 px |
  | Eerste tegel begint op | 366 → 308 px | 256 → 256 px |
  | Grafieken beginnen op | 1170 → 806 px | - |
  | Budget deze maand | 900 → 550 px | 508 → 402 px |

  - *Bug.* `ProgressMeter` zette het restant met teken in de zin, dus een overschrijding
    las "€ −38,15 over het budget". Dat trof de Budget-pagina én het Overzicht. De
    regressietest in `ui.test.tsx` faalde eerst precies op die tekst.
  - *Kop.* Op de telefoon stond "September 2026" twee keer (titel en maandkiezer), met
    daaronder ~55 px leeg voor de onzichtbare "Naar laatste maand". Nu is de kiezer de
    titel (de h1 blijft voor schermlezers), links uitgelijnd. "Naar laatste" verschijnt
    pas als je terugstapt en loopt dan onder de kiezer door. Eerst stond die knop ernaast
    en maakte de pagina op 320 px 35 px te breed; nagemeten op 320/360/390, de kiezer
    verspringt niet (x/y voor en na gelijk). De laptop houdt de onzichtbare
    plaatshouder, want daar staat de kiezer rechts uitgelijnd. De historie staat er nu
    als "juli 2025 t/m september 2026" in plaats van "2025-07 tot 2026-09".
  - *Tegels.* Op de telefoon staan ze nu twee per rij, zoals de StatTile-docs
    voorschrijven ("vier op desktop, twee op mobiel"). Het bijschrift "t.o.v. normaal
    t/m dag 27" liep op halve breedte in een smalle kolom naast het percentage. Op de
    telefoon is het daarom "t.o.v. normaal": de regel boven de tegels en de uitleg
    achter de ⓘ zeggen al tot welke dag gemeten wordt.
  - *Budget.* Op het Overzicht staan alleen de budgetten die op of bijna op zijn, met
    een zin "5 van de 9 budgetten zijn op of bijna op" en een link "Alle 9 budgetten".
    Staat alles op schema, dan is het één zin. Categorieën met uitgaven maar zonder
    budget staan niet meer op het Overzicht, alleen op de Budget-pagina. De limiet
    staat nu in de regel onder de balk ("Nog € 36,40 van € 450,00 te besteden").
    BudgetCard heeft daarvoor `showLimit`; de Budget-pagina laat die uit, want daar
    staat de limiet al in het invoerveld. Dit wijkt af van de BudgetCard in
    `docs/design-system-source`, die de limiet ook verbergt, terwijl de README daarvan
    zelf zegt "Don't hide the limit".
  - *Laatste transacties.* Deze rijen zijn nu `TransactionRow`s, dezelfde als op
    Transacties: een icoon per soort, het waarschuwingslabel "Te categoriseren" en een
    tik die het detailvenster opent. Op de telefoon valt de rekeningnaam uit de
    metaregel, want die kapte de categorie af.
  - *Nagekomen bug, gemeld op echte data.* In eerste instantie stond hier dat
    interne overboekingen niet in deze lijst zitten, omdat `_recent`
    `include_internal=False` gebruikt. Dat klopte niet: `_base_filters` laat een
    interne overboeking zonder categorie door als ze op een spaarrekening staat, omdat
    voor de optelsommen de rekening al zegt dat het sparen is. Bij de gebruiker stonden
    daardoor "ASN Betaal - Dagelijks −€ 1.000,00" en "J. Jansen +€ 1.500,25" (beide
    Spaarrekening, "Sparen" aan) in de lijst, nu met het label "Te categoriseren". De
    query was niet veranderd; de rijen stonden er al, maar vielen met alleen grijze
    metatekst minder op. De demo kon het niet laten zien, want daar is de spaarrekening
    geen `is_savings`. De fix zit alleen in `_recent`: interne overboekingen alleen nog
    als ze een categorie hebben (keuze van de gebruiker), zodat een bewuste "Sparen"-post
    zichtbaar blijft. De optelsommen houden hun uitzondering. De teller in de banner
    ("N transacties wachten") liet interne overboekingen al weg en hoefde niet mee. De
    regressietest in `test_reports.py` bootst precies die twee rijen na en faalde eerst.
  - Een categorie kiezen in dat venster kan een regelvoorstel opleveren. Op Transacties
    verschijnt dat als banner; op het Overzicht niet, maar het voorstel staat wel bij
    Regels.
  - De Uitleg kreeg één alinea over de budgetsectie en de aantikbare rijen. De
    screenshots `overzicht-tegels` (telefoon) en `budget-kaarten` zijn opnieuw gemaakt.

- **Transacties-pagina compacter en volgens het design system** (2026-09-28). Vraag:
  een kritische blik op de styling. De gebruiker koos alle vier voorgestelde pakketten.
  Gemeten met Playwright op de demo (zonder demobanner), vóór → na:

  | | Telefoon (390) | Laptop (1280) |
  |---|---|---|
  | Eerste transactie begint op | 364 → 288 px | 417 → 353 px |
  | Eerste groep begint op | 451 → 321 px | - |
  | Hoogte van één groep | 201 → 121 px | 125 → 53 px |
  | Groepen in beeld | 2 → 5 | 3 → 9 |

  - *Kop en filters.* Het aantal/totaal en het export-menu staan niet meer boven de
    tabs, maar als bijschrift direct boven de lijst. Op de telefoon vormen zoeken en
    een filterknop (met het aantal actieve filters) samen één regel. Op de laptop
    kregen de filters een eigen kolomverdeling, zodat de selects niet meer afkappen
    op 1280.
  - *Inbox-groepen.* Telefoon en laptop gebruiken nu dezelfde opzet: kop (naam,
    aantal, bedrag, Bekijken) plus tot vier snelknoppen, met het voorstel met een
    vinkje en de rest achter "Andere…". Op de laptop staat dat op één regel; op de
    telefoon is het een horizontaal scrollbare strip op één rij. De knop "AI-suggesties
    genereren" is `secondary`, omdat de primaire actie van de pagina het categoriseren
    zelf is.
  - *Rijen.* Mijn eerste voorstel waren categoriekleuren als rij-icoon en de categorie
    vooraan in de metaregel. Na het lezen van de `TransactionRow`-docs in
    `docs/design-system-source/` is dat teruggedraaid: het design system schrijft
    een icoon per soort voor en een warning-badge vóór het bedrag voor iets dat
    aandacht vraagt. Het werd dus een badge "Te categoriseren" (telefoon én
    tabel). Een interne overboeking zonder categorie krijgt die badge niet, want dat
    is geen to-do. De datum is kort ("27 sep", met het jaartal alleen buiten dit jaar,
    `shortDate` in `format.ts`).
  - *Detailvenster.* "Nog geen categorie" onder de categoriekeuze is weg: het lege
    veld zegt dat al. De bron staat er alleen nog bij als er een categorie is. Datums
    zijn voluit ("26 september 2026"), ook bij "Toegevoegd op".
  - *Bug onderweg: breedte op een Combobox deed niets.* `className="w-56"` op de
    Combobox in de selectiebalk had geen effect. De oorzaak is dat
    `.bt-combo { width: 100% }` in `design-system.css` buiten een cascade-laag staat
    en na Tailwind wordt geïmporteerd, en daardoor wint van elke Tailwind-utility. De
    fix: de breedte op een wrapper-div zetten. Op Regels hadden beide
    categoriefilters `className="w-44"` met hetzelfde probleem. Gemeten op 1280 waren
    ze 984 en 353 px breed in plaats van 176. Op verzoek meegenomen. Een vaste `w-44`
    op de wrapper gaf op 390 wel 14 px zijwaarts scrollen: het tweede filter kwam dan
    naast het zoekveld te staan. Daarom werd het `w-full sm:w-44`. De telefoon blijft
    zo zoals hij was (vol breed, nu bewust in plaats van per ongeluk). Nagemeten: 176
    px op 640/700/1024/1280, en nergens overflow. De regressietest in `Rules.test.tsx`
    legt vast dat de breedte op de wrapper staat, omdat jsdom de cascade zelf niet
    uitrekent. Die test faalt op de oude code.
  - De Uitleg-screenshots `transacties-groep`, `transacties-weergaven`, `ai-badge` en
    `transacties-categorie` zijn opnieuw gemaakt (alle vier varianten). De help-tekst
    zegt nu "Snelknoppen per groep" in plaats van "Op de telefoon", en noemt de
    nieuwe plek van het export-menu.

- **Nieuwe screenshots voor de Uitleg, per apparaat; vijf bugs onderweg** (2026-09-28).
  Vraag van de gebruiker: de app was sinds de Uitleg-pagina flink veranderd, dus alle
  screenshots opnieuw, kleinere en logischere uitsnedes, en extra plaatjes waar nodig.
  In het venster achter de "?" blijven ze bewust weg; daar kijk je al naar het echte
  scherm. Keuze van de gebruiker: per apparaat een eigen set.

  **Opzet.**
  - **Data:** een wegwerp-demo-instantie (`DEMO_MODE`, eigen database
    `budget_demoshots`). Een klaarzetscript voegt toe wat de demo zelf nooit maakt:
    - een ICS-creditcard (afschrift uit `tests/factories.ics_pdf`) met beginstand
      −214,37;
    - regelvoorstellen: eerdere Koffiehuis- en Tuincentrum-bezoeken handmatig
      ingedeeld, daarna `derive_suggestions`;
    - AI-voorstellen, met een nep-sleutel die in demomodus nooit iets aanroept;
    - twee handmatig gekozen, botsende kleuren (een automatische kleur wijkt uit,
      dus alleen zo verschijnt "Dubbele kleur");
    - een regel die nooit raakt, een overlappende regel en een afgeleide regel,
      met prioriteiten zodat ze bovenaan de tabel staan.
  - **Uitsnedes:** Playwright knipt per plaatje één onderdeel (een kaart, een rij
    tegels, een venster, de eerste vier rijen) in plaats van een strook over de hele
    pagina.
    - Telefoon op 390 breed, laptop op 1024: de oude opnames op 1248 CSS-pixels werden
      in de tekstkolom kleiner geschaald.
    - Alles op 2x, licht en donker, met "minder beweging" aan, zodat vensters niet
      halverwege hun animatie worden gefotografeerd.
    - De vaste kop- en navigatiebalk zijn tijdens het fotograferen verborgen.
  - **WebP:** gemaakt door Chromium's eigen canvas-encoder (er is geen cwebp of
    Pillow in deze omgeving).
  - **Omvang:** 25 plaatjes × 4 varianten = 100 bestanden (2,8 MB; was 28 bestanden,
    1 MB). Een bezoeker laadt er per apparaat en thema maar een kwart van, want de
    verborgen varianten staan op `display: none` en laden dus nooit (`loading="lazy"`).
  - **Uitleg-pagina:** de bestanden komen via `import.meta.glob` in plaats van 28
    losse imports. De pixelmaten staan in `assets/help/sizes.json` (het script schrijft
    die mee). Een `shot-laptop`/`shot-telefoon`-omhulsel wisselt op `bp-md`, net zoals
    `shot-light`/`shot-dark` op het thema wisselt.
  - **`Help.test.tsx`:** eist dat elk genoemd plaatje in alle vier de varianten
    bestaat en maten heeft.
  - **Nieuwe plaatjes:**
    - Transacties: de weergaven, en een groep met voorstel.
    - Categorieën: de lijst, en het bewerkvenster.
    - Rekeningen: het venster met negatieve beginstand.
    - Budget: de kaarten per maand, en de jaartabel tot en met juni.
    - Rapportage: per rekening.
    - Terugkerend: het venster van een reeks.
    - Regels: een voorstel bekijken.
    - Weergave en Back-up.

  **Onderweg gevonden, en met de gebruiker afgesproken om eerst te fixen.** Alle vijf
  hebben een regressietest die rood was op de oude code.
  1. **"Budget over" verloor zijn minteken.** De tegel gaf `sign="none"` door, dus een
     overschrijding van €181,87 stond er als "€ 181,87", alsof het nog over was. Alleen
     de kleine regel eronder zei "over budget". Zichtbaar geworden doordat de
     klaargezette data september over budget bracht. Nu "−€ 181,87".
  2. **Budget, Per maand: "uitgegeven" bij een inkomen-categorie** ("Inkomen €
     2.866,81 uitgegeven · nog geen budget"). Nu "ontvangen", en bij sparen
     "opzijgezet", hetzelfde woord als de Sparen-tegel.
  3. **Categorieën op de telefoon:** de tabel bleef staan en de naamkolom (`width:
     100%`, `max-w-0`) klapte dicht, zodat naam en labels over "Uitgave" vielen. Nu een
     lijst, zoals het design system voorschrijft onder `bp-md`. Tikken opent het
     bewerkvenster, dat op de telefoon ook Archiveren en Verwijderen heeft. Die knoppen
     kregen `type="button"`: zonder dat verstuurde "Archiveren" ook het formulier. De
     test vangt dat met `toHaveBeenCalledTimes(1)`.
  4. **Regels op de telefoon:** "Re Vo" in plaats van de regelnaam en voorwaarde, en de
     knoppen buiten beeld. Nu rijen die de celinhoud van de kolommen hergebruiken, dus
     telefoon en laptop tonen een regel precies hetzelfde.
  5. **AI-voorstellen waren op de telefoon onzichtbaar.** Ze bestonden alleen als
     tabelkolom. Onder "Met AI-voorstel" stond op de telefoon alleen "Te categoriseren",
     zonder manier om een voorstel over te nemen. Nu staat dezelfde keuze (✓ categorie
     (91%) / ✕) onder de rij.

  **Ook de uitleg-teksten klopten niet meer:**
  - Budget beschreef alleen de jaartabel, terwijl "Per maand" (kaarten) de standaard
    is.
  - AI zei "onder de 50% kleurt dat oranje" en "verschijnt als badge"; beide bestaan
    niet meer.

  Nagemeten op /uitleg met Playwright (telefoon licht en donker, laptop licht en donker),
  na helemaal naar beneden scrollen zodat elk lazy plaatje dat ooit zou laden ook laadt:
  - Per stand worden precies 25 plaatjes opgehaald, één per figuur en allemaal van de
    eigen variant.
  - Geen kapotte afbeeldingen, geen consolefouten en geen zijwaarts scrollen.
  - Op de telefoon staan de plaatjes 1:1 (358 px).
  - Op de laptop worden brede uitsnedes (912 px) naar de tekstkolom (728 px) geschaald;
    vensters en kleine uitsnedes staan op ware grootte.

  321/321 frontend (waarvan 26 in `Help.test.tsx`), 354/354 backend, `tsc`, ruff en
  build schoon.

  Onderweg bleek ook waarom Postgres in deze sessie steeds wegviel: de omgeving zet de
  rechten van `/tmp/claude-0` terug op 700, en dan kan Postgres zijn datamap niet meer
  lezen. De wegwerp-database draaide daarom in `/var/tmp`, die na afloop is opgeruimd.

- **Uitleg bij elke pagina, en twee misleidende teksten recht** (2026-09-28). Vraag van
  de gebruiker: waarom opende de "?" op Categorieën de hele Uitleg en op Rekeningen een
  venster? Omdat Categorieën (en API) geen eigen onderwerp hadden. De bedoeling is
  uitleg bij elke pagina, dus de gebruiker vroeg om de ontbrekende te schrijven en de
  bestaande na te lopen tegen wat de pagina's echt tonen (UI-teksten per pagina
  uitgelezen en naast `content/help.tsx` gelegd).
  - **Nieuw:** *Transacties* (weergaven, groeperen per tegenpartij met voorstel,
    snelknoppen op de telefoon, meerdere tegelijk, CSV-export), *Categorieën* (soort,
    kleur, standaardbudget, archiveren tegenover verwijderen) en *API*.
  - **Verouderd, gecorrigeerd:**
    - *Rekeningen* sprak van "aanvinken" en een vinkje, maar het zijn schakelaars
      ("In budget", "Sparen"). Het minteken voor een schuld stond er niet in.
    - *Overzicht* zei "zweef over zo'n regel", wat op een telefoon niet bestaat; het
      zijn i-icoontjes.
    - *Importeren* noemde ICS (.pdf) en ASN-zips niet.
    - *Intern* had dezelfde oude schakelaarnaam.
  - **Aangevuld:** de instellingen op AI-instellingen (aanzetten via
    `AI_CATEGORIZATION_ENABLED`/`GEMINI_API_KEY`, model, batchgrootte, uitgesloten
    categorieën, minimale zekerheid). Zelf een regel maken. De tabbladen en de tegel op
    Terugkerend. Welke periode op Rapportage waar geldt (Trend is altijd 24 maanden,
    `Reports.tsx`).
  - `PageHelp.test.tsx` controleert nu dat alle 13 pagina's een bestaand onderwerp
    hebben; die test faalde op de oude indeling bij `/categorieen`.

  **Bug 1, bij het schrijven gevonden: een categorie verwijderen nam stil de regels
  mee.** De modellen hebben `ondelete="CASCADE"` van categorie naar regels,
  budgetten en voorstellen, maar de bevestiging noemde alleen de transacties.
  Gemeten op de demodata: "Rekeningen" verwijderen haalde 70 transacties terug naar te
  categoriseren **en verwijderde 5 regels**, zonder dat de vraag dat zei. Nu stuurt
  `GET /api/categories` `rule_count` en `budget_count` mee, en de vraag zegt het: "Ook
  5 regels (en de begrote bedragen van N maanden) worden verwijderd. Archiveren
  behoudt alles." Tests: backend (aantallen in de lijst, en dat de regel echt meegaat)
  en frontend (tekst met aantallen, niets extra bij nul, enkelvoud bij één regel). De
  eerste twee waren rood op de oude code.

  **Bug 2: "Overschreven" overschreef niets.** Het voorstel-scherm en "Nieuwe regel →
  Testen" toonden een teller *Overschreven: N hebben al een categorie*, in
  waarschuwingskleur. Maar accepteren en opslaan draaien met `only_uncategorised=True`
  (`rules.py`, al zo beschreven in de roadmap-entry over regelstatistieken). Die N
  houden dus hun categorie. Keuze van de gebruiker: hernoemen naar *Blijft staan*
  ("hebben al een categorie, die houden ze"), zonder waarschuwingskleur. De test die
  "Overschreven" verwachtte is aangepast en was rood op de oude code.

  Ook een verouderd commentaar in `Transactions.tsx` rechtgezet: het beweerde dat de
  "?" linksonder zweeft. Nagemeten met Playwright (mobiel licht en donker, desktop):
  - De "?" opent op Categorieën, API, Transacties, Rekeningen en Regels het venster
    met de nieuwe tekst, zonder zijwaarts scrollen. De Uitleg-pagina toont de drie
    nieuwe onderwerpen.
  - De verwijdervraag bij Rekeningen luidt: "…70 transacties komen terug in 'te
    categoriseren'. Ook 5 regels worden verwijderd. Archiveren behoudt alles."
  - "Nieuwe regel → Testen" toont *Past op 405* en *Blijft staan 198*, zonder
    waarschuwingskleur.
  - De enige consolefouten komen van de API-pagina zelf: Swagger UI laadt van een CDN
    dat in de testomgeving geblokkeerd is. Dat staat los van deze wijziging.

  Backend 354/354, ruff schoon; frontend 288/288, `tsc` en build schoon.

- **Eén vraagteken, in de kopbalk** (2026-09-28). Gemeld door de gebruiker (en
  eerder als bijvangst genoteerd bij M6): de zwevende "?" linksonder (`PageHelp`) lag
  over open vensters heen, zoals het Meer-menu en het bewerkscherm van een rekening.
  Er waren bovendien twee vraagtekens. Die in de kopbalk ging naar de hele
  Uitleg-pagina, de zwevende opende uitleg bij déze pagina. Keuze van de gebruiker:
  samenvoegen. De "?" in de kopbalk opent nu de uitleg bij de pagina in een `Sheet`
  (onderblad op de telefoon, venster op de laptop), met per onderwerp "Volledige
  uitleg, met screenshots" en onderin "Alle uitleg". Op een pagina zonder eigen
  uitleg (Categorieën, /uitleg zelf) blijft het de link naar /uitleg. De hoek
  linksonder houdt alleen de "Terug naar de uitleg"-melding (`HelpReturn`). De eigen
  animatie van het oude paneel (`.sheet-enter` in `index.css`) is weg; `Sheet` heeft
  die zelf.

  **Bij het meten gevonden:** de onderste navigatiebalk lag over "Alle uitleg". De
  oorzaak: de kopbalk zit in een `sticky`-omhulsel met `z-index: var(--z-nav)`, en dat
  vormt een eigen laag. Een venster dat binnen de kopbalk rendert, komt dus nooit
  hoger dan de navigatiebalk, en die komt later in de pagina en wint de gelijke stand.
  `PageHelp` rendert zijn `Sheet` daarom via een portal in `<body>`.

  Tests: drie nieuwe in `Layout.test.tsx`, rood op de oude code: één "?" en die in de
  kopbalk (mobiel en desktop), en het venster staat niet binnen de kopbalk. Eén test
  bewaakt de link op pagina's zonder eigen uitleg. Drie `PageHelp`-tests beschreven
  het gedrag van de zwevende knop en zijn herschreven: link in plaats van niets, en
  sluiten via de scrim in plaats van een klik elders. Eén nieuwe test controleert
  "Alle uitleg".

  Nagemeten met Playwright (mobiel licht en donker, desktop): 0 zwevende
  vraagtekens, de knop zit in de kopbalk, het venster is een `bt-sheet--bottom`
  (desktop `--dialog`) zonder zijwaarts scrollen. "Alle uitleg" is tikbaar, leidt naar
  /uitleg en sluit het venster. Linksonder over een open rekeningvenster ligt nu alleen
  nog het venster zelf (3 van 3 meetpunten). Categorieën heeft de link naar /uitleg.
  Geen consolefouten. 284/284 frontend, `tsc` en build schoon.

- **Een onderblad sluit nu door het naar beneden te slepen** (2026-09-28). Gemeld door
  de gebruiker: het grijze balkje bovenaan elk onderblad (`bt-sheet__grip`) suggereert
  "sleep me weg", maar deed niets. In de code bevestigd: het was een lege `<div>`
  zonder enige afhandeling, ook in de v9-export van het design system (dat de grip
  voorschrijft, maar niets over slepen zegt). Keuze van de gebruiker: slepen laten
  werken, vanaf het balkje en de titelbalk, niet vanuit de inhoud (die moet blijven
  scrollen en bevat zelf velden en keuzelijsten).

  Gebouwd in `Sheet.tsx`, dus voor elk onderblad (rekening, transactie, reeks,
  regel, categorie, Meer): het blad volgt de vinger omlaag (niet omhoog), sluit na
  meer dan 80 px of een kwart van zijn hoogte, of na een snelle veeg (>0,5 px/ms over
  het laatste stukje, minstens 20 px), en veert anders in 200 ms terug. Het
  sluitkruisje blijft een gewone knop. Het sleepgebied heeft `touch-action: none` en
  geen tekstselectie, zodat de browser het gebaar niet zelf als scroll opvat. Het
  gecentreerde venster vanaf `bp-md` sleept niet.

  Acht tests in `Sheet.test.tsx`: vier voor het nieuwe gedrag (sluiten vanaf grip,
  vanaf de titel, meebewegen, snelle veeg) waren rood op de oude code; vier bewaken
  wat al goed ging (terugveren, niet omhoog, het kruisje, geen slepen als venster).
  Nagemeten met echte touch-events (Chromium via CDP, 390×664, licht en donker):
  40 px langzaam → blad op 40 px, daarna terug en open; 250 px vanaf de titel →
  dicht; 60 px in ~50 ms → dicht; 200 px vanuit de inhoud → geen verschuiving, open;
  kruisje → dicht; de Meer-sheet sleept ook dicht; geen consolefouten. Niet op een
  echte iPhone gecontroleerd: Safari ondersteunt pointer events en `touch-action`,
  maar dat is de stap die de gebruiker zelf test. 276/276 frontend, `tsc` en build
  schoon.

  **Nagekomen: in- en uitvliegen, geen kruisje meer.** Vraag van de gebruiker: een
  onderblad vliegt in, en vliegt uit vanaf waar je het losliet, of bij tikken naast
  het venster. Het kruisje mocht weg; gekozen: overal, ook op de laptop, en het
  gecentreerde venster daar animeert subtiel (8 px en infaden) in plaats van van
  onderen te komen.
  - **Invliegen** is CSS (`bt-sheet-up`, 260 ms; `bt-sheet-pop`, 180 ms; de scrim
    fadet in), alleen bij `prefers-reduced-motion: no-preference`.
  - **Uitvliegen** kon niet met een "sluit"-toestand in `Sheet`: elke manier van
    sluiten (slepen, scrim, Esc, Klaar, een ouder die na opslaan stopt met renderen)
    haalt de node in React meteen weg, en de zes aanroepers kunnen niet allemaal op
    een animatie wachten. Daarom kopieert `Sheet` zich bij het verdwijnen: de kopie
    (`bt-sheet-layer--leaving`, `aria-hidden`, `inert`, `pointer-events: none`, één
    laag onder een nieuw venster) houdt de plek en scrollstand van het origineel,
    ook de sleepverschuiving, en schuift in 220 ms naar beneden (op de laptop 150 ms
    uitfaden). Daarna ruimt hij zichzelf op. Met minder beweging komt er geen kopie.
  - **Kruisje weg**: de scrim is zelf al een knop "Sluiten", dus VoiceOver houdt een
    uitweg; Esc werkt nog.
  - Bijwerking in de tests: jsdom draait geen transities, dus de kopie bleef tot na
    de volgende test staan en die vond teksten dubbel (13 tests rood). `test/setup.ts`
    ruimt kopieën op na elke test; één test die binnen zichzelf sluit en opnieuw
    rendert wacht tot de kopie weg is.

  Vier nieuwe tests (geen kruisje, kopie start op de sleepplek en is onzichtbaar voor
  voorlezers, kopie ruimt zichzelf op, geen kopie bij minder beweging); de eerste drie
  rood op de vorige code. Gemeten met Playwright, alle vier de standen zonder
  consolefouten of zijwaarts scrollen:
  - **Mobiel, licht en donker:** het blad start 396 px lager, staat na 60 ms op 89 px
    en na 460 ms op 0. Na 200 px wegslepen start de kopie op 200 px en staat hij na
    80 ms op 226 px, met de scrim op 0,87 en `pointer-events: none`; na 580 ms is hij
    weg.
  - **Desktop:** `bt-sheet-pop` van 8 px en opacity 0 naar 0 en 1.
  - **Minder beweging:** geen animatie en geen kopie.
  - **Sluiten via de scrim of Klaar:** ook uitgevlogen en daarna opgeruimd.

  279/279 frontend, `tsc` en build schoon.

- **M6: rekeningen als kaarten op de telefoon, beginstand als bedragveld met richting**
  (2026-09-28). Keuzes van de gebruiker: de twee schakelaars onder elke kaart (niet in
  het bewerkscherm, zodat de regel "geen schakelaar in een sheet met footer" heel
  blijft), en de beginstand met "− Uit / + In".

  Vóór de bouw gemeten (Playwright, Chromium, iPhone 13-profiel, 390×664) en erger dan
  de roadmap dacht: de naamkolom (`width: 100%`, `max-w-0`) hield **0 px** over, dus op
  een telefoon stonden er geen rekeningnamen, en beide tabellen scrolden zijwaarts (51
  en 43 px). Daarnaast in de code: het beginstandveld had `inputMode="decimal"`, en het
  decimale toetsenbord van iOS heeft geen minteken, dus een negatieve beginstand (zoals
  de −150,25 van een ICS-kaart, zie de ICS-entry) was op een iPhone niet in te typen.
  Niet op een echt toestel gecontroleerd; volgt uit hoe dat toetsenbord is opgebouwd.

  Gebouwd:
  - Onder `bp-md` per bank `AccountCard`s (naam, IBAN, saldo, "berekend/t/m" of
    "beginstand ontbreekt"), met eronder "In budget" en "Sparen" als schakelaars die
    meteen opslaan. `AccountCard.balance` is optioneel geworden, voor een rekening
    zonder saldo. Desktop ongewijzigd.
  - De beginstand is een `AmountInput` met richting: bedrag zonder teken plus
    "− Uit / + In"; wisselen van richting slaat het bestaande bedrag meteen met het
    andere teken op.
  - **Bug in `AmountInput` zelf gevonden:** het gebruikte `Field`, dat alles in één
    `<label>` zet, en een label hoort bij zijn eerste bedieningselement. Met een
    richtingschakelaar was dat de knop "Uit": tikken op "Beginstand" drukte Uit in in
    plaats van het bedragveld te focussen, en de helptekst hing nergens aan.
    `AmountInput` koppelt het label nu met `htmlFor` aan het veld en help/fout met
    `aria-describedby`. Het component werd nog nergens met richting gebruikt.

  Nagemeten op de build: rekeningnaam 0 → 144 px breed; 0 tabellen, geen zijwaarts
  scrollen; het label koppelt aan het `INPUT`; "− Uit" plus "150,25" slaat
  `-150.25` op; licht en donker zonder paginafouten; desktop nog de tabel. De
  schakelaars zijn 40×24 px, maar het hele label ("In budget", 109×24) schakelt mee;
  helemaal naar beneden gescrold ligt de vaste "?"-knop over geen enkele schakelaar.
  Negen nieuwe tests in `Accounts.test.tsx` (vier voor de kaarten, vijf voor de
  beginstand; zeven waren rood op de oude code, twee bewaken bestaand gedrag).
  265/265 frontend, `tsc` en build schoon; backend onaangeroerd.

  Bijvangst, niet aangepast: de vaste "?"-knop ligt óver een open sheet (hier over de
  helptekst van de beginstand, eerder over "Uitleg" in de Meer-sheet). Bestond al.

  **Nagekomen: compact boven vijf rekeningen.** De gebruiker vroeg waarom desktop een
  tabel en mobiel kaarten toont, en koos "volgens het design system". Dat schrijft
  precies deze splitsing voor (`docs/design-system-source/components/AccountCard/README.md`:
  kaart onder `bp-md`, `DataTable` erboven), maar ook een derde stand die ik had
  overgeslagen: boven "about five" rekeningen `AccountCard` met `compact` in een
  `ListFrame`. Nu gebouwd: `AccountCard` kreeg de prop `compact` (de CSS bestond al),
  en bij meer dan vijf rekeningen in totaal staat per bank één `ListFrame flush`.
  De drempel is het totaal, niet per bank, zodat alle banken dezelfde vorm hebben.
  In een `ListFrame` tekent een rij alleen zijn onderrand; de eigen rand, afronding en
  achtergrond van de compacte kaart vallen daar weg (`.bt-listframe
  .bt-account--compact`), anders kreeg elke rij een kader in het kader. De preview van
  het systeem zet de compacte kaart kaal in de lijst en laat dat punt open.

  Gemeten met Playwright op 390 px, met 7 rekeningen (ASN en KNAB) in een
  wegwerpdatabase: 7 compacte kaarten in 2 lijsten, kaartrand 0 px, logo 28 px, geen
  IBAN, rij 89 px hoog (was 112 px plus 16 px tussenruimte), schakelaars recht onder
  het logo (beide x = 28), laatste rij zonder onderrand, geen zijwaarts scrollen, licht
  en donker zonder consolefouten, tikken opent de sheet. Met de 2 demo-rekeningen
  ongewijzigd volle kaarten; desktop in beide gevallen de tabel. Twee nieuwe tests: zes
  rekeningen geven compacte kaarten in één lijst (rood op de oude code), vijf blijven
  volle kaarten. 267/267 frontend, `tsc` en build schoon.

  **Nagekomen: geen "− Uit / + In" meer bij de beginstand.** De gebruiker bij het testen:
  plus en min lazen als "dit bedrag is erbij gekomen / eraf gegaan". Terecht; die
  woorden komen uit het gedeelde `AmountInput` en passen bij een transactie, maar een
  beginstand is een stand, geen beweging. Gekozen uit "Tegoed / Schuld", "Positief /
  Negatief" en zelf typen: **zelf een minteken typen**. Het veld houdt nu het bedrag
  mét teken en heeft `inputMode="text"`, omdat het decimale toetsenbord van iOS geen
  minteken heeft; de keerzijde is het volledige toetsenbord, waar je naar "123"
  wisselt. De helptekst zegt dat een schuld met een minteken ervoor gaat. `AmountInput`
  zelf is onveranderd (de label-koppeling blijft). Tests: de richtingtests vervangen
  door vier nieuwe (minteken zichtbaar en geen knoppen, geen `decimal`-toetsenbord,
  "-300,50" → `-300.50`, minteken weghalen → positief); alle vier rood op de vorige
  code. Nagemeten op de build (390 px, licht en donker): `inputmode="text"`, 0 knoppen,
  "-150,25" slaat `-150.25` op, "150" slaat `150.00` op, geen consolefouten.
  268/268 frontend, `tsc` en build schoon.

- **M5, versimpeld: een teller naast Terugkerend en Regels, een stip op mobiel**
  (2026-09-28). De oorspronkelijke M5 (een aparte bevestigronde) wilde de gebruiker
  niet; wel hetzelfde stille signaal dat Transacties al had: een getal in de
  zijnavigatie, een stip op mobiel. Bij het uitzoeken bleek de aanname in M5 niet te
  kloppen: "Binnenkort verwacht" toont álle niet-genegeerde reeksen (`_upcoming`),
  bevestigd of niet; bevestigen raakt alleen de vast/variabel-split.

  - Backend: `dashboard` levert `recurring_to_review` (niet bevestigd, niet genegeerd,
    niet gestopt, met dezelfde "gestopt"-regel als `api/recurring._out`, zodat het getal
    gelijk is aan wat het tabblad Actief nog open laat) en `pending_rule_suggestions`
    (het tabblad "Openstaand" op Regels). Geen extra request: de navigatie haalt de
    dashboard-query al op voor de inbox-teller.
  - Frontend: de teller staat naast Terugkerend en Regels (ook in de ingeklapte
    zijbalk als stip, via de bestaande `count`). Op mobiel staan beide achter "Meer",
    dus krijgt "Meer" een stip en krijgen ze in de sheet een stip rechts.
  - **Gevonden bij het nameten:** na "Bevestigen"/"Negeren" op Terugkerend en na
    afwijzen, heropenen of afleiden op Regels werd alleen de eigen query ververst,
    niet `["dashboard"]`. De teller bleef dan staan tot de volgende paginalading.
    Beide pagina's verversen nu ook de dashboard-query; twee regressietests (rood op
    de oude code).

  Nagemeten op de build met demodata: API-tellers gelijk aan wat de pagina's tonen
  (Terugkerend 7 = 7, Regels 2 = 2 na twee toegevoegde voorstellen); zijbalk
  "Transacties 33 / Terugkerend 7 / Regels 2"; op 390px stippen op Transacties en Meer
  binnen de balk (617 bij balk-top 608) en in de sheet naast Terugkerend en Regels;
  licht en donker zonder zijwaarts scrollen of paginafouten; na bevestigen 7 → 6 en na
  afwijzen 2 → 1 zonder herladen. Tests: 1 backend (`test_reports.py`), 5 in
  `Layout.test.tsx`, 2 regressietests; 353/353 backend, 256/256 frontend, ruff, `tsc`
  en build schoon.

  Bijvangst, niet aangepast: in de "Meer"-sheet op mobiel valt de vaste "?"-knop over
  het onderste item ("Uitleg"). Bestond al, en is niet gemeld.

- **M3: de app opent zonder verbinding, met een eerlijke melding in plaats van het
  inlogscherm** (2026-09-28). Keuzes van de gebruiker: alleen de app en een melding,
  **geen financiële data op het apparaat**; updates komen vanzelf binnen; werkt in
  Safari en vanaf het beginscherm.

  Vóór de bouw gemeten (Playwright, Chromium, iPhone 13-profiel): de service worker
  cachete niets (cache leeg na een bezoek), en offline herladen gaf de browserfout
  `ERR_INTERNET_DISCONNECTED`. In de code een tweede, verborgen probleem gevonden:
  `App` toonde `<Login />` voor elke `/api/auth/me` zonder gebruiker, dus ook als de
  server onbereikbaar was. Met alleen een gecachete app had je offline "log opnieuw in"
  gekregen.

  Gebouwd:
  - `public/sw.js`: haalt bij installatie en bij elke paginalading met verbinding
    `index.html` eerst van het netwerk (updates komen dus vanzelf), cachet precies de
    JS/CSS die die pagina noemt plus de fonts uit de CSS, en gooit de rest weg. Geen
    versienummer nodig: Vite hasht de bestandsnamen, dus een deploy verandert de lijst
    en de cache volgt. `/api` wordt nooit onderschept of gecachet, de OIDC-redirect
    ook niet. De screenshots van de Uitleg-pagina (het grootste deel van de 1,9 MB in
    `assets/`) gaan bewust niet mee.
  - `components/Offline.tsx`: `isUnreachable` (een fetch die de server niet haalt
    faalt met een `TypeError`, een antwoord van de server - ook een 401 - is een
    `ApiError`), een `OfflineScreen` met "Opnieuw proberen", en een `OfflineBanner`
    op `online`/`offline`-events voor een verbinding die wegvalt terwijl de app open
    staat. `navigator.onLine` weet niets van een server die plat ligt; dat blijft de
    foutbanner per pagina.

  Nagemeten op de build: cache na een bezoek precies 10 items (`/`, 3 JS, 1 CSS,
  5 fonts), geen `/api`; offline herladen en een diepe link naar `/transacties` tonen
  het offline-scherm in de eigen font, zonder inlogveld; weer online plus "Opnieuw
  proberen" laadt de app; verbinding weg in de app toont de banner en terug haalt hem
  weg; na een gesimuleerde deploy (andere build) staan de nieuwe JS/CSS in de cache en
  is de oude `index`-JS weg; licht en donker zonder zijwaarts scrollen, geen
  paginafouten. Zes nieuwe tests in `Offline.test.tsx`. 249/249 frontend, `tsc` en
  build schoon; backend onaangeroerd. Niet in Chromium te bewijzen: het gedrag van de
  service worker in iOS Safari en vanaf het beginscherm, dus dat is de iPhone-test.

- **Drie mobiele gebreken, gemeld op een iPhone: inzoomen, een wegdrijvende
  keuzelijst en een stip die uit de onderbalk steekt** (2026-09-28). Gemeld als
  "random zoom ins als ik selectievelden of tekstvelden selecteer, de dropdown voor
  categorieën reageert vreselijk, de dot op de Transacties-knop springt uit de nav bar",
  en bij doorvragen over de dropdown: "je opent hem, je wilt naar beneden scrollen, de
  pagina scrolt mee, de dropdown scrolt mee op een andere snelheid en verplaatst
  compleet". De gebruiker overwoog mobiel helemaal te laten vallen; eerst gefixt om
  daarna opnieuw te beoordelen.

  Alle drie gereproduceerd met Playwright (Chromium, iPhone 13-profiel met touch,
  390×664) vóór de fix, en met hetzelfde script erna:
  - **Inzoomen.** Elk invoerveld stond op 14px (`.bt-input`, `.bt-select`,
    `.bt-combo__input`); iOS Safari zoomt in op een veld onder 16px. Nu 16px, alleen
    bij `pointer: coarse`, zodat een smal desktopvenster niet verandert. Gemeten:
    zoekveld 14px → 16px op touch, 14px op desktop.
  - **Wegdrijvende keuzelijst.** Drie dingen samen: het zoekveld kreeg bij openen
    meteen focus (toetsenbord en zoom), de lijst had geen `overscroll-behavior`, zodat
    scrollen doorliep naar de pagina zodra de lijst aan zijn eind was, en het paneel
    hangt `position: fixed` en wordt per scroll-event herplaatst, wat achterloopt op
    iOS' momentum-scroll. Gemeten met vingertikken (niet Playwrights eigen tik, die de
    pagina zelf naar het element scrolt en zo een schijnsprong gaf): oud scrolde de
    pagina na het lijsteinde mee van 200 naar 500 px en sprong het paneel van 65 naar
    291 en 141 px; nieuw blijven pagina (200) en paneel (65) staan, en na het kiezen is
    de pagina weer vrij op dezelfde plek. Fix, voor `Combobox` én `Select`: op een
    touchscreen geen automatische focus in het zoekveld, `overflow: hidden` op
    `<html>` zolang de lijst open is (`useTouchPicker`), en `overscroll-behavior:
    contain` op de lijst. Desktop ongewijzigd: daar houdt het zoekveld de focus.
  - **Stip in de onderbalk.** Het icoon staat 8px onder de bovenrand van de balk en de
    stip werd 8px boven het icoon gezet (`translate(10px, -8px)`), dus precies op de
    rand: gemeten stip-top 609 bij balk-top 608. Nu op de rechterbovenhoek van het
    icoon (617). Alleen in de onderbalk: de ingeklapte zijnavigatie gebruikt dezelfde
    klasse zonder gepositioneerde ouder en leunt op de `translate`, dus die houdt de
    gedeelde regel (gemeten: ongewijzigd, 18/6 px binnen het item).

  **Correctie tijdens het onderzoek:** eerst aangenomen dat de iPhone-thuisbalk
  (`env(safe-area-inset-bottom)`) de balk samendrukte. Klopt niet: `index.html` heeft
  geen `viewport-fit=cover`, en zonder dat is die inset op iOS 0. Die wijziging is
  teruggedraaid voordat hij gecommit werd.

  **Vervolgmelding na de iPhone-test** (zelfde dag): "als ik een van die speed buttons
  gebruik, verdwijnt deze uit de lijst, maar de nieuwe nummer 1 regel heeft de
  categorie highlighted die ik bij de vorige heb geselecteerd." Oorzaak: iOS houdt het
  laatste tikpunt als `:hover` vast. Na de tik verdwijnt de groep en schuift de
  volgende op dezelfde plek, met dezelfde snelkeuze (zelfde volgorde) onder dat punt,
  en de ghost-hover (`--accent-subtle`) zag eruit als "geselecteerd". Chromium houdt
  hover na een tik niet vast, dus nagebootst door na de tik de muis op het tikpunt te
  laten staan: oud kleurde de "Boodschappen" van de volgende groep `rgb(220, 238,
  235)`, terwijl het apparaat `hover: none` meldt. Fix: de hover-kleuren van alle vijf
  knopvarianten alleen nog binnen `@media (hover: hover)`. Nagemeten: op de telefoon
  blijft die knop transparant (hij matcht nog `:hover`, maar zonder kleur), op desktop
  werkt hover ongewijzigd (transparant → accent). Niet in vitest te vangen (jsdom kent
  geen media queries of hover); andere hover-stijlen (chips, lijstopties, navigatie)
  kunnen op touch net zo blijven hangen, maar zijn niet gemeld en niet aangepast.

  Vier nieuwe tests in `ui.test.tsx` (Combobox en Select, touch en desktop); de twee
  touch-tests faalden op de oude code, de desktop-tests slaagden al en bewaken dat
  desktop gelijk blijft. 243/243 frontend, `tsc` en build schoon; backend
  onaangeroerd. Niet in Chromium te meten en dus aan de iPhone-test: of `overflow:
  hidden` op `<html>` in Safari het scrollen echt stopzet.

- **M2: snel categoriseren op de telefoon, in de bestaande gegroepeerde inbox**
  (2026-09-27). Eerst gemeten, dan gebouwd, net als M1. Playwright (Chromium, iPhone
  13-profiel, 390×664) tegen een lokale build met demodata, realistisch gemaakt door de
  categorie van de laatste 30 dagen weg te halen: 25 groepen, 58 transacties, 19 groepen
  (76%) met een voorstel uit de historie; de echte inbox had er 81% (entry "Inbox
  groeperen op tegenpartij").
  - De eerste groep begint op 395 px (samenvatting, tabs, zoeken, filters en de
    Gegroepeerd/Lijst-schakelaar staan erboven); er past één groep per scherm (137 px).
  - Groep mét voorstel: 1 tik op Toepassen, maar die knop is 28 px hoog.
  - Groep zonder voorstel: 3 tikken (keuzelijst, optie, Toepassen), en de keuzelijst
    zet de focus in een tekstveld, dus op iOS schuift het toetsenbord over een lijst
    van 21 categorieën.

  Gebouwd, na keuze van de gebruiker uit twee vormen (verbeteren van de bestaande lijst,
  niet een nieuwe focusmodus): **alleen op mobiel** (onder `bp-md`) toont elke groep
  vier knoppen van 44 px die met één tik toepassen, met de bestaande undo-toast als
  vangnet voor een mistik. Eerst het voorstel (met vinkje), aangevuld met de
  meestgebruikte categorieën (`transaction_count`) in dezelfde richting: bij een
  afschrijving uitgaven en sparen, bij een bijschrijving inkomsten en sparen. Sparen
  telt in beide richtingen mee, want geld opzij zetten is een afschrijving en terughalen
  een bijschrijving, en beide worden Sparen (zie README). De keuzelijst staat achter
  **Andere…**, zodat er zonder die keuze nooit een toetsenbord opent. Volgorde van de
  groepen en het niet-aanmaken van regels bewust ongewijzigd, op verzoek. Desktop
  ongewijzigd. Geen backendwijziging: `transaction_count` en `kind` zaten al in
  `/api/categories`.

  Nagemeten op de build: elke knop 44 px; na een tik verdwijnt de groep en schuift de
  volgende op **dezelfde plek** (395 px), drie keer achter elkaar gemeten, zodat je op
  één plek blijft tikken. Een rij is 201 px (was 137): zes knoppen van 44 px, twee per
  regel. Drie per regel past op 390 px niet zonder namen als "Abonnementen" af te
  kappen, en een afgekapte categorienaam is erger dan een hogere rij. Bij de eerste
  opzet viel de vaste "?"-knop linksonder precies op "Andere…" van de eerste groep;
  "Andere…" en "Bekijken" staan daarom rechts uitgelijnd op een eigen regel, en de
  meting vindt geen overlap meer. Licht en donker: geen zijwaarts scrollen, geen
  consolefouten. Vijf nieuwe tests in `Transactions.test.tsx` (voorstel met één tik,
  richting en volgorde van de snelkeuzes, bijschrijving, directe toepassing, keuzelijst
  pas na "Andere…"), alle vijf rood op de oude code. 239/239 frontend, 352/352
  backend, `tsc`, build en ruff schoon.

- **M1 route 1: importstroom op iPhone-breedte gemeten, link "Naar de inbox" na een
  import** (2026-09-27). Eerste stap van M1 uit [`visie.md`](visie.md): eerst meten,
  dan bouwen. Gemeten met Playwright (Chromium, iPhone 13-profiel, 390×664 = Safari met
  werkbalken en 390×800 = vanaf het beginscherm, licht en donker) tegen een lokale
  build met demodata. Realistisch scenario: de laatste 30 dagen uit de database
  gehaald en daarna dezelfde export opnieuw geüpload (28 nieuw, 407 duplicaten).
  - Importeren kost 2 tikken om te bereiken (**Meer** → **Importeren**), het
    uploadvlak staat in beeld (176–334 px), de knop Importeren ook (358 px), en het
    resultaat verschijnt direct in beeld (358 px, zonder scrollen). Geen zijwaarts
    scrollen, geen consolefouten.
  - Het knelpunt: het resultaat noemt "N te categoriseren", maar er was geen weg
    daarheen behalve zelf via de onderbalk naar Transacties en daar de inbox openen.
  - Niet te emuleren en dus nog open: het iOS-menu na het tikken op het uploadvlak en
    de Bestanden-app. De gebruiker importeert nu nog nooit vanaf de iPhone, dus hoe
    een export überhaupt op de telefoon komt is zelf nog de eerste meting.

  Gebouwd, na keuze van de gebruiker uit vier opties (de andere drie, touch-tekst op
  het uploadvlak, Importeren in de onderbalk en de bug hieronder, bewust niet): na een
  **echte** import met te categoriseren regels staat in de kop van het resultaat een
  primaire knop **Naar de inbox** naar `/transacties?inbox=1`, dezelfde link die
  Overzicht al gebruikt. Niet na een proefdraai (er is niets weggeschreven), niet als
  alles al een categorie kreeg. Bewust zonder aantal op de knop: het
  "te categoriseren" van de import telt ook regels die daarna als interne overboeking
  worden herkend, en de inbox bevat ook oudere regels, dus elk getal zou afwijken van
  wat de inbox zelf toont. Drie tests in `Import.test.tsx`; de positieve faalde op de
  oude code. Nagemeten op de build: knop in beeld op 358 px (mobiel licht/donker),
  322 px (desktop), een tik opent Transacties op het tabblad "Te categoriseren".
  234/234 frontend, 352/352 backend, `tsc`, build en ruff schoon.

  **Bijvangst, niet opgelost:** de saldo-gatbanner op Importeren zegt "Mogelijk een
  periode niet geïmporteerd op **64 rekeningen**" terwijl het 64 gaten over 2
  rekeningen waren. De titel telt `balance_gaps.length`, niet het aantal rekeningen.
  Gezien met testdata waarvan de saldi bewust niet aansloten.

- **CI slaat alles over bij een push met alleen documentatie** (2026-09-27), op
  verzoek. Aanleiding: PR #2 (alleen `docs/visie.md`) draaide de volledige
  backend- en frontend-suite plus een image-build, terwijl `.dockerignore` `docs/` en
  `*.md` al buiten het image houdt. Een docs-wijziging kan dus niets veranderen aan
  wat getest of gepubliceerd wordt. Nieuwe job `changes` in `ci.yml` bepaalt met
  `git diff` of er iets anders dan `docs/**` of `*.md` is gewijzigd; `backend` en
  `frontend` draaien alleen dan, en `image` valt vanzelf mee weg omdat hij op die twee
  wacht. Bewust **niet** met `paths-ignore` op workflowniveau: dan draait er helemaal
  niets, en als `main` ooit verplichte checks krijgt, blijft een PR eeuwig wachten op
  een check die nooit komt. Een overgeslagen job telt voor GitHub wel als geslaagd.
  Terugvallen, allemaal naar "alles draaien": een tag-push, een nieuwe branch zonder
  `before` (vergelijkt dan met `main`), een force-push waarvan `before` niet meer
  bestaat, en elke situatie waarin de vergelijking zelf faalt. Lokaal getest met het
  script uit de workflow in een wegwerp-repo, negen scenario's: alleen docs (push, PR,
  nieuwe branch, force-push) → overslaan; code, docs+code, alleen een workflowbestand,
  tag, `main` onbereikbaar → alles draaien.
  Bewuste afweging, gekozen door de gebruiker: ook de tests worden overgeslagen. De
  datumfout hieronder werd juist op een docs-only PR gevonden; zo'n fout komt nu pas
  bij de volgende codewijziging boven. Bijwerking: `cleanup-ghcr.yml` draait na elke
  geslaagde push-run, dus ook na zo'n lege run. Onschadelijk, er is dan niets nieuws
  op te ruimen.

- **Recurring-test faalde op 27 en 28 september 2026, ook op `main`** (2026-09-27).
  Gevonden doordat CI op PR #1 (alleen documentatie) rood werd in de frontend-job.
  Lokaal gereproduceerd: `Recurring.test.tsx` › "toont de datum waarop iets werkelijk
  verwacht wordt" zette `expected_on: "2026-09-27"` en zocht "27 sep", maar
  `dayLabel()` (`lib/format.ts`) maakt van vandaag en gisteren "Vandaag"/"Gisteren".
  Op precies die twee dagen faalde de test dus, onafhankelijk van de code; `main`
  (`5caa968`) was de dag ervoor nog groen. Fix: alleen `Date` nep
  (`vi.useFakeTimers({ toFake: ["Date"] })`, klok op 2026-09-01), zodat `findByText`
  zijn echte timers houdt. Bewijs dat de test zijn doel houdt: met de component
  tijdelijk terug op `next_expected` faalt hij nog steeds. Na de fix 231/231 groen,
  `tsc` en build schoon. Les: een test die een relatief datumlabel raakt, hoort de klok
  vast te zetten; een hard-coded datum wordt vroeg of laat "vandaag".

- **Doorlichting en toekomstvisie vastgelegd in [`visie.md`](visie.md), plus drie
  documentatiegaten gedicht** (2026-09-27). Gevonden door de docs tegen de code te
  leggen, niet door de app te draaien: (1) de README noemde de ICS-import nergens, (2)
  `import-formats.md` had geen ICS-sectie en miste de PDF-stap in de herkenningsvolgorde
  (`detect.py` controleert `%PDF-` vóór de spreadsheetcheck), (3) de README meldde "225
  backend-tests" en een "kleine" frontend-suite, terwijl er 330 testfuncties in
  `backend/tests` staan en elke pagina een eigen testbestand heeft. De ICS-sectie is
  geschreven vanuit `parsers/ics.py` en `refresh_ics_collections`, niet alleen vanuit de
  entry hieronder. De testaantallen zijn uit de README gehaald in plaats van bijgewerkt,
  zodat ze niet opnieuw verouderen. Alleen documentatie, geen codewijziging.

- **ICS-import: de afrekenregel werd overgeslagen, waardoor een creditcard nooit
  meer op nul terugkwam** (2026-09-26). Gemeld na het importeren van 20
  afschriften over twee kaarten: "het saldo is € 3.130,55, volgens mij moet dit
  ook min zijn... creditcard geef je geld uit wat je niet hebt en dat wordt einde
  maand geïncasseerd om weer op 0 uit te komen".

  Nagerekend op de echte data in plaats van op de redenering afgegaan, en het
  klopte tot op de cent. Saldo per kaart: −2.150,40 en −980,15 (samen
  −3.130,55; de app toont het wél als min, het bedrag in de melding was de
  optelling van beide). De som van alle afrekeningen die de afschriften zelf
  noemen: −2.150,40 en −980,15. **Exact hetzelfde getal** - dus de fout was
  precies "elke afrekening ontbreekt", niet een afrondings- of tekenfout.

  Oorzaak: de parser sloeg de regel `GEINCASSEERD VORIG SALDO` over, met als
  redenering "dat is geen aankoop". Klopt - maar het is wél de betaling die het
  saldo van vorige maand afsluit. Zonder die regel boekt de kaart alleen maar
  uitgaven en loopt hij eeuwig verder weg van nul, in plaats van er elke maand
  naar terug te keren. Nu wordt elke regel geïmporteerd; de afrekening komt als
  positieve post op de kaart en wordt samen met de bankafschrijving die hem
  betaalt als interne overboeking gemarkeerd, zodat geen van beide als inkomen
  of uitgave meetelt. Wiskundig sluit dat: over alle afschriften heen telescopeert
  het saldo naar −(openstaand saldo van het laatste afschrift), oftewel precies
  wat je nu nog schuldig bent.

  Drie dingen die bij deze fix zijn meegenomen:
  - **Het afschrift controleert zichzelf.** Boven de regels staan "Totaal
    ontvangen betalingen" en "Totaal nieuwe uitgaven". De parser telt de gelezen
    regels daar nu tegen op en waarschuwt bij verschil. Dat is precies de check
    die deze bug bij het eerste afschrift had gevangen - een ontbrekende regel
    laat verder geen enkel spoor na.
  - **Koppeling op klantnummer in plaats van bedrag-uit-metadata.** De vorige
    ronde matchte op een zin op het afschrift ("Het totale saldo ad ... zal
    omstreeks ... geïncasseerd"), maar twee van de 24 afschriften hebben die zin
    niet (een maand die met iDEAL is voldaan, en een met een teruggave). Nu wordt
    elke bankpost die het klantnummer noemt gekoppeld aan een even grote
    tegenpost op díe kaart binnen ±5 dagen. Dat vangt ook de handmatige
    iDEAL-betalingen, die de oude aanpak helemaal miste. De kaartkant wordt
    bewust op bedrag+datum gezocht en niet op omschrijving: ICS schrijft
    "GEINCASSEERD VORIG SALDO" bij incasso maar "IDEAL BETALING, DANK U" bij een
    handmatige betaling, en er is geen reden aan te nemen dat dat de hele
    woordenlijst is. Een teruggave van een winkel heeft geen tegenpost en blijft
    dus gewoon echt geld - getest.
  - **De testsessie stond niet gelijk aan productie.** `SessionLocal` draait met
    `autoflush=False`, de testfixture met de standaard (aan). Daardoor zag elke
    test rijen die in productie nog niet in de database stonden, en slaagde een
    koppeling in de test die live niets deed. Fixture gelijkgetrokken; de
    regressietest faalt nu zonder de `db.flush()` die eraan is toegevoegd, en
    slaagt ermee.

  Verificatie: 352/352 backend-tests (7 nieuw, waaronder er één die simpelweg
  vaststelt dat een kaart die wordt afgerekend op zijn beginsaldo terugkomt - de
  eigenschap waar dit hele ontwerp om draait, en die geen enkele
  per-regel-assertie dekt), lint/format schoon. Het echte afschrift opnieuw
  geparsed: 7 regels in plaats van 6, nul waarschuwingen, en de optelling komt
  uit op de 88,40 uitgaven en 41,25 ontvangen betalingen die het afschrift zelf
  vermeldt. Beide kanten van de augustus-afrekening staan live als interne
  overboeking.

  **Naslag na het herimporteren van alle 24 afschriften** (zelfde dag). Drie
  afschriften meldden "geen controletotalen gevonden". Oorzaak, afgelezen van de
  echte bestanden in plaats van geraden: **ICS drukt een bedrag van € 0,00 af
  zónder "Af"/"Bij" erachter** - een nul is in geen van beide richtingen
  verschuldigd. Het patroon eiste die achtervoegsels op alle vier de kolommen en
  sloeg het hele blok dus over bij een kaart z'n eerste maand (vorig saldo 0), een
  maand zonder incasso (ontvangen betalingen 0) en een slotafschrift (nieuw saldo
  0). Achtervoegsel optioneel gemaakt en de zoektocht verankerd aan de kopregel
  "Vorig openstaand saldo" in plaats van vrij over de pagina - vier bedragen op
  een rij is geen zeldzame vorm meer zodra het achtervoegsel mag ontbreken.
  Resultaat: **24 van 24 afschriften tellen op tegen hun eigen totalen**, nul
  waarschuwingen. De geïmporteerde regels veranderden hier niet van - alleen de
  controle - dus opnieuw importeren was niet nodig; dat alle 24 nu sluiten is
  juist het bewijs dat wat er al in stond klopte.

  Eindstand op de echte data, beide kaarten exact zoals voorspeld:
  - **De lopende kaart: € −88,40**, precies het openstaande saldo op het
    septemberafschrift. Dat getal valt alleen op z'n plek als élke regel van élk
    afschrift klopt.
  - **De opgeheven kaart: € 0,00** - volledig afgerekend. Vroeg
    wel een beginsaldo van −150,25: het eerste geüploade afschrift (2025-01) rekent
    een schuld af die is opgebouwd op afschriften van vóór december 2024. Dezelfde
    `B₀`-term als bij een bankrekening met een verkeerd beginsaldo; die ene
    afrekenregel is met de hand als interne overboeking gemarkeerd zodat hij niet
    als inkomen telt.

    **Dit is geen openstaand gat.** De geschiedenis begint bewust bij 2025; 2024 en
    eerder wordt niet geïmporteerd (te oud om nog zinnig te categoriseren, besloten
    2026-09-26). Het beginsaldo is precies het mechanisme dat die keuze kloppend
    maakt - niet iets dat op een dag door oudere afschriften vervangen moet worden.
    Komen ze er ooit tóch bij, dan moet het beginsaldo terug naar 0.
  - Wat terecht wél als echt geld blijft staan: enkele teruggaves (van een webwinkel, van de
    kaartbijdrage) - geen daarvan
    heeft een tegenpost op een bankrekening.

- **Categorie wijzigen op Transacties deed helemaal niets meer - regressie uit de
  Combobox-migratie (fase E)** (2026-09-26). Gemeld als "de dropdown werkt
  helemaal niet meer". Gereproduceerd met Playwright op `:8000`: de Combobox
  in het transactiedetail-paneel opende wel (24 opties zichtbaar, correct
  gevuld), maar een klik op een optie deed niets - Playwright's eigen
  klik-retry-log wees de oorzaak meteen aan: de klik werd onderschept door
  `<dd>14-09-2026</dd>` uit het paneel eronder, niet door de optie zelf.
  Met `document.elementFromPoint` op het midden van een optie bevestigd: het
  bovenste element op dat scherm-coördinaat was inderdaad sheet-inhoud, niet
  `.bt-combo__opt`.

  Oorzaak: `Sheet.tsx` zet `zIndex: 50` inline (`--z-toast`-niveau) op
  `.bt-sheet-layer`, in plaats van `--z-overlay` (40) zoals `.bt-modal-layer`
  en `.bt-sheet` zelf gebruiken. `.bt-combo__panel` (elders al gefixed naar
  `--z-overlay`, zie de fase A/B-geschiedenis hierboven) staat dus op 40,
  precies één laag onder een sheet die zichzelf ten onrechte op 50 zette -
  de hele sheet (en alles erin) tekende zich bovenop het paneel, ook al hoort
  het paneel *uit* die sheet zelf te openen en dus zichtbaar boven te liggen.
  Geen kwestie van portal-volgorde (die was al goed, vandaar dat dit **alleen**
  binnen een Sheet fout ging en niet bij de Combobox in de filterbalk of een
  groepsrij, die geen sheet erboven hebben). Eén regel gefixed: `zIndex: 50` →
  `zIndex: "var(--z-overlay)"`, hetzelfde token als `Modal` al gebruikt.

  Verificatie: 231/231 frontend-tests (geen van allen had dit ooit gedekt -
  er bestond nog geen test voor de Combobox binnen een Sheet), Playwright op
  `:8000` in licht, donker én op 390px: optie kiezen verandert nu daadwerkelijk
  de categorie (geverifieerd met een echte transactie, nadien teruggezet naar
  zijn oorspronkelijke categorie), nul consolefouten, geen zijwaartse
  mobielscroll.

- **ICS-creditcardafschrift (PDF) importeren, met automatische onderdrukking van
  dubbeltelling tegen de ASN-incasso** (2026-09-26). ICS levert geen CSV/Excel -
  alleen een PDF-afschrift - dus dit is een nieuw brontype naast KNAB/ASN/Sheets,
  ontworpen en gevalideerd tegen een echt afschrift (nooit gecommit, alleen
  lokaal gebruikt om tegen te meten):

  - **`pdfplumber.extract_text()` zonder `layout=True`.** Met `layout=True`
    interleaven twee overlappende tekstlagen op de afscheurstrook van het
    afschrift (dezelfde incassozin dubbel gedrukt op vrijwel identieke
    coördinaten - bevestigd met `extract_words()`: twee woorden binnen een
    fractie van een punt van elkaar) tot onleesbare karaktersoep. Zonder
    `layout=True` blijft die ene regel corrupt, maar mist simpelweg elke regex
    hieronder en de schone tweede vindplaats verderop in de tekst wordt
    gebruikt - dus geen speciale behandeling nodig, alleen de juiste
    extractiemodus.
  - **Eén regel per aankoop** (`DD mon. DD mon. <omschrijving/plaats/land> <bedrag>
    Af|Bij`) geparst met een regex, gevalideerd tegen alle 7 regels van het echte
    bestand. De omschrijving/plaats/land-run wordt **niet** verder opgesplitst -
    de spatiebreedte tussen die kolommen in de geëxtraheerde tekst is geen
    betrouwbare kolomgrens (hangt af van tekenbreedtes in de bron-PDF, niet van
    een vaste layout).
  - **`GEINCASSEERD VORIG SALDO`** is geen aankoop maar de registratie dat de
    vorige incasso is voldaan - wordt overgeslagen.
  - **Jaartal ontbreekt op een transactieregel** (alleen "25 aug.", geen jaar) -
    afgeleid van de afschriftdatum met jaarovergang-correctie: een afschrift
    gedateerd januari kan december-transacties uit het voorgaande jaar bevatten.
    Los getest (`test_ics_infers_the_year_from_the_statement_date_including_the_rollover`).
  - **Dubbeltelling opgelost, niet alleen genoemd.** Een ICS-aankoop en de
    ASN-incasso die het geld daadwerkelijk van de rekening haalt zouden allebei
    meetellen als ze los geïmporteerd worden. De incassozin op het afschrift zelf
    ("Het totale saldo ad € X zal omstreeks DATUM ... geïncasseerd") geeft het
    exacte bedrag en een bij-benadering-datum; nieuwe `refresh_ics_collections()`
    (naast het bestaande `refresh_internal_transfers()` in `import_service.py`)
    matcht dat tegen een ASN/KNAB-transactie op tegenpartijnaam
    ("international card services"), exact bedrag en een venster van ±5 dagen, en
    zet die op `is_internal_transfer = True` - dezelfde vlag die al overboekingen
    tussen eigen rekeningen uit de rapportages sluit. Draait als volledige
    her-scan na **elke** import (net als `refresh_internal_transfers`), dus de
    volgorde van uploaden (ICS vóór of na ASN) maakt niets uit - beide richtingen
    los getest.
  - **Vreemde-valuta-kolom ongetest.** Het echte afschrift had geen
    buitenlandse aankoop; die tak van de regex is defensief geschreven volgens
    de documentkolom, niet geverifieerd tegen echte data - gemarkeerd als
    zodanig in `app/parsers/ics.py`.

  Technisch: nieuw `SourceType.ics_pdf` (Alembic-migratie
  `ALTER TYPE source_type ADD VALUE`, zelfde patroon als de bestaande
  `category_source`-migratie voor "ai"), `pdfplumber` als nieuwe backend-
  dependency, `reportlab` als dev-dependency om een synthetisch afschrift
  (fictieve bedragen/namen) als testfixture te bouwen in
  `tests/factories.py::ics_pdf()` - geen echte afschriftdata gecommit.
  Pseudo-rekening `ICS<klantnummer>` (geen echte IBAN, wel uniek) net als
  KNAB/ASN hun IBAN als rekeningsleutel gebruiken.

  Verificatie: 346/346 backend-tests (11 nieuw, incl. beide import-volgordes
  voor de dubbeltelling-fix en een test dat een toevallig gelijk bedrag buiten
  het datumvenster níet gevlagd wordt), `ruff check`/`ruff format --check`
  schoon, frontend ongewijzigd qua logica (alleen `.pdf` toegevoegd aan de
  dropzone-`accept` en een ICS-label in twee bronvertalingstabellen) -
  231/231 tests, build schoon. Een dry-run import van het echte PDF via de
  draaiende app (`POST /api/imports/upload?dry_run=true`) bevestigt: 6 van de
  7 regels geïmporteerd (de saldoregel terecht overgeslagen), 0 mislukt, nieuwe
  pseudo-rekening `ICS12345678901` aangemaakt. De echte (niet-dry-run) import
  en de koppeling met de bijbehorende ASN-incasso zijn nog niet door de
  gebruiker zelf getest.

- **Budget-jaarmatrix: hoogte/uitlijning van de invoercel gefixed, € en centen
  terug op verzoek** (2026-09-26) - gemeld na het testen van fase E. Twee
  losstaande dingen, één echte regressie en één heroverwogen eerdere keuze:

  1. **De invoercel was veel te dik en lag niet uitgelijnd met het werkelijke
     bedrag erboven** - een echte bug uit de `AmountInput variant="cell"`-migratie
     (fase E). `.bt-input--cell`'s eigen hoogte is `--row-h` (40-60px, correct
     wanneer de input de hele rij is), maar hier is de input de *tweede* van twee
     regels in één cel - gemeten: 58,5px cel, waarvan het bedrag erboven 18px nam
     en de input 40px, en de twee cijfers stonden 9px uit elkaar omdat de input
     nog `bt-input--amount`'s `space-2`-padding had en het bedrag erboven geen
     padding. Een `.bt-budget-grid`-specifieke override (`height: 18px;
     padding-inline: 0`) lost beide in één keer op - gemeten na de fix: 40px cel,
     beide regels 18px, exact dezelfde linker/rechterrand.
  2. **Euroteken en centen terug** - een eerdere, bewuste keuze (whole euros only,
     "15.000,00 is 63px, dertien kolommen wordt 154px te breed") werd op verzoek
     herzien in plaats van aangehouden. Opnieuw gemeten met de huidige data in
     plaats van de oude aanname vertrouwd: bij 1440px past het zónder scroll
     (1142px beschikbaar, tabel 1142px), maar 11 cellen met een herhaald budget
     als "€ 1.600,00" bleken écht afgekapt (`scrollWidth 71 > clientWidth 66`) -
     zichtbaar noch in de "past het wel"-meting noch met het blote oog, alleen via
     `scrollWidth`/`clientWidth` per cel. De echte breedte-behoefte
     (canvas-gemeten, niet geschat) is 73px voor het breedste geval ("€ 15.000,00"
     in de Totaal-kolom); de kolomvloer ging van 66px naar 84px. Gevolg, eerlijk:
     de tabel scrolt nu ook op 1440px intern binnen zijn eigen wrapper (1244px
     tabel tegen 1142px beschikbaar) - de pagina zelf scrolt niet zijwaarts, en dat
     interne scrollen binnen de tabelwrapper is precies wat het systeem voor deze
     ene brede tabel toestaat.

  Verificatie: 231/231 tests (drie Budget-tests aangepast aan de nieuwe
  weergave, en overgezet van een hardgecodeerde "€ 350,00"-string naar
  `money("350.00")` - Intl zet een non-breaking space (U+00A0) tussen het teken
  en het cijfer, geen gewone spatie, en de hardgecodeerde versie faalde daar
  stil op), `verify_classes`/`verify_focus`/`verify_contrast`/`check_nesting`
  allemaal groen, een gerichte meting bevestigt nul afgekapte cellen (was 11),
  geen zijwaartse paginascroll op 390px, screenshots in licht en donker
  gecontroleerd.

- **Budget-jaarmatrix: 84px teruggedraaid naar 66px, budget-getal zonder centen,
  € consistent links, budget-getal kleiner en gemuted** (2026-09-26) - correctie
  op de vorige entry, na het testen ervan: "je bent verkeerd aan het kijken".
  De 84px-verbreding loste de afkapping op door de kolom te vergroten; het
  echte probleem was dat het budget-getal centen toonde die het niet nodig
  heeft ("€ 1.600,00" i.p.v. "€ 1.600" was precies het geval dat clipte).
  Terugdraaien naar 66px en de centen aan de bron weghalen loste dezelfde
  afkapping op zonder de kolom te vergroten - opnieuw gemeten: 0 afgekapte
  cellen op 1440px, tabel past zonder interne scroll (was met de 84px-fix wél
  nodig).

  Twee andere problemen in dezelfde melding, geen kwestie van breedte:
  - **Het euroteken schoof mee met de lengte van het cijfer.** Eén
    rechts-uitgelijnde string ("€ 1.600" vs "€ 62") zet het teken op een andere
    x-positie per rij. Nieuwe `SplitAmount`-component splitst elk bedrag in een
    apart-aria-hidden "€"-span (vast tegen de linkerrand van de cel) en een
    eigen rechts-uitgelijnd cijfer-span (`flex justify-between`) - voor zowel
    het werkelijke bedrag als het budget-getal, en voor de invoercel (waar het
    teken sowieso al buiten de `<input>` moest staan, want een input-waarde is
    één kale string). Gemeten: het teken staat nu op exact dezelfde x-positie
    (428,92px) voor elke rij in een kolom, ongeacht cijferlengte of lege cel.
  - **Het budget-getal was even groot en even fel gekleurd als het werkelijke
    bedrag erboven**, terwijl het de vergelijkingswaarde is, niet het resultaat.
    De invoercel erfde `bt-input--amount`'s 14px/500/`ink-primary` van de
    `AmountInput variant="cell"`-migratie (fase E) - exact zo groot en fel als
    het werkelijke bedrag. Een `.bt-budget-grid .bt-input--cell`-override zet
    `font-size`/`font-weight`/`color` op `inherit`, zodat de input de
    12px/400/`ink-muted`-stijl overneemt van zijn eigen wrapper-span (dezelfde
    klassen als de bestaande, read-only `CellFigures`-budgetregel). Gemeten:
    budget-invoer 12px `rgb(109,102,89)` tegen werkelijk-bedrag 13px
    `rgb(34,110,60)` (of de andere tonekleur) - zichtbaar kleiner en stiller.

  Verificatie: 231/231 tests (`Budget.test.tsx` aangepast van `money()` naar
  `amountWhole()` voor de rust-waarde van de invoercel - het euroteken zit er
  niet meer in, de centen ook niet), `tsc --noEmit`/build schoon, Playwright op
  `:8000` in licht en donker: 0 afgekapte cellen, geen zijwaartse scroll op
  390px, focusring intact (2px, ongewijzigd), geen consolefouten.

- **Budget-jaarmatrix: de gesplitste €-uitlijning uit de vorige entry weer
  teruggedraaid** (2026-09-26) - na een gevraagde eerlijke visuele beoordeling.
  `SplitAmount` loste het gemelde probleem (het teken schuift mee met de
  cijferlengte) meetbaar op, maar de oplossing zelf zag er in de praktijk
  slechter uit dan het probleem: in smalle kolommen (66px) ontstond een
  soort hekwerk van herhaalde €-tekens over een rij, en een lege cel toonde
  nu een los € zonder bedrag erachter (bv. de "Lening"-rij: `€ — € — € —`) -
  ruis zonder informatie. Teruggezet naar één rechts-uitgelijnde string per
  bedrag (`money()`/`moneyWhole()`, teken vast aan het cijfer), zoals vóór de
  vorige entry - de drie andere correcties uit die entry (geen centen op het
  budget-getal, kleiner en gemuted t.o.v. het werkelijke bedrag) blijven
  ongewijzigd staan, want die problemen waren onafhankelijk van hoe het
  teken zich gedraagt. `SplitAmount` is verwijderd; de invoercel-CSS
  (`.bt-budget-grid .bt-input--cell`) zet `font-size`/`font-weight`/`color`
  nu expliciet naar de `.caption`/`ink-muted`-waarden in plaats van
  `inherit` van een wrapper-span die niet meer bestaat.

  Verificatie: 231/231 tests (`Budget.test.tsx` terug van `amountWhole()` naar
  `moneyWhole()` voor de rust-waarde - het teken zit weer in de invoerwaarde
  zelf), `tsc --noEmit`/build schoon, Playwright op `:8000` in licht en donker:
  0 afgekapte cellen, geen zijwaartse scroll, focusring intact, geen
  consolefouten.

- **Design system v9 geïntegreerd, fase I: motion-tokens (laatste fase)**
  (2026-09-24) - `index.css`'s eigen animaties op `duration-*`/`ease-*` gezet in
  plaats van letterlijke ms-waarden. Kleiner dan gepland, want de fase C-herbouw
  van `Toast` had het grootste deel al onbedoeld opgelost: `Toast.tsx` gebruikt
  sinds fase C v9's eigen `bt-toast`-klasse, die al met
  `animation: bt-toast-in var(--duration-base) var(--ease-out)` op tokens
  stond. Dat maakte de oude `toast-in`/`toast-out`/`toast-in-top`/`toast-out-top`/
  `toast-progress`-keyframes en hun `.toast-enter`/`.toast-leave`/`.toast-progress`-
  klassen in `index.css` dode code - nergens meer aangeroepen. Opgeruimd in
  plaats van omgezet.

  Wat nog wél actief was en nu op tokens staat:
  - **`body`'s thema-overgang** (`background-color`/`color`, licht↔donker):
    `150ms ease` → `duration-fast`/`ease-standard` (120ms) - "iets dat al in
    beeld is en van uiterlijk verandert" is precies een thema-wissel.
  - **`.sheet-enter`** (`components/PageHelp.tsx`'s eigen popover - niet
    `components/Sheet.tsx`, die naam is verwarrend maar de comment in de CSS
    zei het al): `220ms ease-out` → `duration-slow`/`ease-out` (260ms) - reist
    verder dan een toast (begint onder de viewport), dus de trage tier.

  `design-system.css` bleek al één centrale `prefers-reduced-motion`-guard te
  hebben voor alles met een `bt-`-klasse (fase A); `.sheet-enter` valt daarbuiten
  (PageHelp is geen `bt-*`-component) en hield zijn eigen guard.

  Verificatie: 231/231 tests, build groen, en een nieuw `verify_fase_i.mjs` dat
  live meet dat de PageHelp-popover exact `0.26s`/`cubic-bezier(0.2, 0, 0, 1)`
  gebruikt (duration-slow/ease-out), de `body`-transitie exact `0.12s`
  (duration-fast), en een toast animeert via `bt-toast-in` - niet via een van de
  verwijderde klassen. `verify_classes` (435 klassen), `verify_focus`,
  `verify_contrast`, `check_nesting`, `verify_segmented` en `verify_fase1` (56
  combinaties) allemaal "ALL GREEN" na de opruiming.

  **Dit was de laatste van de negen fases.** Zie de sessie-samenvatting voor een
  overzicht van fase A t/m I om te testen.

- **Design system v9 geïntegreerd, fase G: `Section`/`Sections`/`ListFrame`-pariteit**
  (2026-09-24) - lichter dan verwacht qua concept, zwaarder dan verwacht qua
  vondst. `Section` en `ListFrame` bleken helemaal geen `bt-section*`/
  `bt-listframe*`-klassen te gebruiken, ondanks dat die al sinds fase A
  (letterlijke port) in `design-system.css` staan - ze waren met losse
  Tailwind-utilities gebouwd (`bt-stack` + een inline `gap`-style voor Section,
  `overflow-hidden rounded-md border...` voor ListFrame) in een fase vóór deze
  v9-export bestond. Beide herbouwd op de officiële klassen; geen zichtbaar
  verschil voor de meeste secties, maar wel echte nieuwe mogelijkheden:

  - **`Section` kreeg een `explain`-prop.** v9's eigen `Section` rendert
    `props.explain` ín de `<h2>`, direct na de titel - niet in de `caption`
    eronder. Vier secties op Rapportage ("Trend", "Vermogen", "Vast en
    variabel", "Per rekening") duwden hun `Explain` tot nu toe in de kleine
    grijze `note`-tekst, precies waar het systeem het níet wil (Explain hoort
    "beside a figure, a form label or a table heading" - niet weggestopt in
    tekst die een lezer misschien nooit bekijkt). Alle vier gemigreerd; live
    gemeten dat de `(i)` nu daadwerkelijk in `.bt-section__title` zit, niet in
    de caption.
  - **`ListFrame` kreeg `header`/`footer`/`flush`.** Geen van de elf bestaande
    aanroepen gebruikt ze - puur beschikbaar voor de volgende keer, net als
    `RadioGroup` in fase E.
  - **`Sections` (de `space-6`-flexkolom) is toegevoegd als export**, maar
    bestaande pagina's zijn niet omgezet - ze schrijven de gap nu al met
    `bt-stack` + een inline style, functioneel identiek. Puur naamgeving zonder
    zichtbaar verschil is geen aanleiding om dertig bestanden aan te raken.
  - **Bewust niet gelijkgetrokken**: v9 noemt de prop `caption`/`actions`, deze
    app `note`/`action` (enkelvoud). 26 `<Section>`-aanroepen zouden moeten
    mee, voor een zuiver naamsverschil zonder functioneel effect - buiten
    verhouding voor wat een "lichte fase" moet zijn.

  Verificatie: 231/231 tests (geen enkele brak op de klasse-omzetting),
  `verify_classes` 435 klassen "ALL GREEN" (60 nieuwe klassen voor het eerst
  gezien: `bt-section*`, `bt-listframe*`), `check_nesting` geen dubbele box,
  live gemeten dat alle vier Explain-migraties in de titel landden, nul
  console-fouten, screenshot van Rapportage bevestigt het beeld.

- **Design system v9 geïntegreerd, fase F: chart-kit gelijktrekken** (2026-09-24) -
  het lichtste stuk van de hele integratie, omdat het meeste al klopte. `BarChart`
  had zijn gegroepeerde modus (`BarDatum.bars: BarSegment[]`) al in de exacte
  propvorm die v9 nu ook levert - gebouwd in een eerdere fase van de
  oorspronkelijke 11-fase-herbouw, vóórdat deze v9-export bestond, en toevallig
  (of niet toevallig - hetzelfde probleem heeft maar één voor de hand liggende
  oplossing) identiek uitgekomen. `DonutChart` matchte al exact.

  **Eén echte afwijking gevonden**: `LineChart`'s `curve`-optie heette hier
  `"step"`, v9 noemt precies dezelfde stapvorm `"stepAfter"` - het preciezere
  woord, want SVG kent ook een `step-before`-variant en dit is altijd de
  "houdt vast tot het volgende punt, springt dan"-vorm. Hernoemd naar
  `"stepAfter"` op alle plekken (component, twee call sites in `Reports.tsx`, de
  test). Puur een naam; het pad-genererende gedrag was al identiek (`H…V…`
  precies zoals "stepAfter" voorschrijft).

  **Bewust niet gelijkgetrokken**: v9's `LineChart` zet `curve`/`connectNulls` op
  het hele chart, deze app zet ze per serie op `LineSeries`. Dat is geen slordigheid
  maar een echte behoefte - de "Inkomsten en uitgaven"-trend op Rapportage laat
  `Saldo` door gaten heen verbinden terwijl de andere drie series dat niet doen,
  in precies dezelfde grafiek. Eén chart-brede vlag kan dat niet uitdrukken.
  `curve` bleek in de praktijk wél altijd uniform per chart (de "Vermogen"-grafiek
  zet `stepAfter` op elke serie) - dus niets verloren door hem op serie-niveau te
  laten staan, wel iets gewonnen.

  `chart-seq-*` en de `way-*`-hues zijn al beschikbaar sinds fase A/H - geen extra
  werk nodig.

  Verificatie: 231/231 tests, `tsc --noEmit` schoon.

- **Design system v9 geïntegreerd, fase H: Help.tsx van vier hues naar drie**
  (2026-09-24) - de openstaande beslissing uit de "openstaande punten"-lijst
  hierboven, nu gemaakt (zonder ruggespraak, want gevraagd om de hele integratie
  af te maken - zie de eindsamenvatting voor deze sessie voor de motivatie, dit
  is de plek om het terug te draaien als de keuze niet bevalt).

  Alle vier groepen ("Aan de slag", "Dagelijks gebruik", "Inzicht", "Beheer")
  blijven bestaan - samenvoegen zou "onboarding" en "dagelijks gebruik" door
  elkaar halen voor iemand die terugkomt. In plaats daarvan volgt de keuze v9's
  eigen advies: "a fourth category needs a second channel, not another hue".
  "Aan de slag" staat altijd eerst, zowel in de index als in leesvolgorde - dat is
  al een kanaal - en krijgt daarom geen kleur, alleen `ink-muted`/`surface-sunken`.
  De drie overige (waar "in welke sectie zit ik" bij een terugkerend bezoek er
  wél toe doet) krijgen `way-1`/`way-2`/`way-3`. De vier `help-*`-tokens uit
  `index.css` (licht + beide donker-blokken) zijn opgeruimd, nu ze nergens meer
  gebruikt worden.

  Verificatie: `measure_hues.mjs` (4 groepen × 2 thema's = 8 contrast-metingen,
  inclusief de nieuwe neutrale variant) ALL GREEN - "Aan de slag" haalt 4,9:1
  licht / 5,85:1 donker op de neutrale kleuren. Screenshots op 1200px (de
  detail-koppen) en 390px (de mobiele index, de andere plek waar `Chip` rendert)
  bevestigen visueel: grijze chip bij Importeren/Categoriseren/Rekeningen, een
  duidelijk gekleurde chip bij Overzicht. Nul console-fouten, geen zijwaartse
  scroll op 390px.

- **Design system v9 geïntegreerd, fase E: vorm- en datacomponenten** (2026-09-24) -
  `Combobox`, `RadioGroup`, `FileDropzone`, `LoadMore` toegevoegd aan `ui.tsx`,
  `AmountInput` kreeg `variant="cell"`, en `DataTable`'s `foot`-prop is vervangen
  door de officiële `footer: R[]` + per-kolom `Column.footer(row)`-vorm. De
  zwaarste fase tot nu toe qua call sites: negen bestanden geraakt.

  - **`Combobox` verving `Select` op de zeven categorie-pickers** (Rules ×3,
    Transactions ×3, TransactionDetail ×1) - precies de plek waar Select's eigen
    README de grens trekt ("past twelve options, or any list that grows with the
    person's data"), met ~40 categorieën. Elke optie krijgt nu de categorie's
    eigen kleur als stip (`category.effective_color`, al resolved met de
    auto-fallback) - een visuele verbetering die de oude `Select` niet had.
    Elke andere `Select` in de app (rekeningen, periodes, match-type, richting -
    stuk voor stuk kort en vast, geen van alle met toelichting per optie) blijft
    staan; dat is precies wat de plan-tekst al voorschreef, geen bredere
    Select-herbouw.

    **v9's Combobox heeft geen accessible-name-prop.** Geen probleem in een
    `Field` (die labelt via `<label>`-wrapping - geverifieerd live: de accessible
    name van een Field-gewikkelde Combobox is gewoon "Categorie" + de huidige
    waarde), wél een gat bij de vier standalone filters/rijen zonder zichtbaar
    label. `Combobox` kreeg er een `aria-label`-prop bij, dezelfde soort
    verharding als de fallback-plus-`console.warn` op Badge/Button/Banner in fase
    B.

  - **`RadioGroup` gebouwd, maar (nog) nergens ingezet.** Elke bestaande
    exclusieve-keuze-UI in de app gebruikt al terecht `Segmented` (≤4 opties,
    geen toelichting per stuk) of `Select`/`Combobox`. RadioGroup's eigen niche -
    een tweede regel toelichting per optie - komt in deze app nergens voor.
    Zelfde soort situatie als `AccountCard`/`AmountInput` vóór de audit: gebouwd
    naar spec, wacht op een plek.

  - **`FileDropzone` verving de bespoke dropzone op Importeren.** De app's eigen
    `inputRef`-reset-na-upload werd overbodig: `FileDropzone` wist zijn eigen
    verborgen `<input>` al na élke selectie (dry run of niet), dus hetzelfde
    bestand twee keer kiezen werkte al zonder de app's eigen reset.

  - **`LoadMore` verving de handgemaakte "Meer laden (…)"-knop op Transacties.**
    Klein gedragsverschil, bewust: v9's component toont zelf een rustige
    "Alle … geladen"-regel zodra alles binnen is, in plaats van gewoon te
    verdwijnen - de `hasNextPage`-voorwaarde is daarom losgelaten.

  - **`AmountInput variant="cell"`** in Budget.tsx's jaarmatrix - precies het gat
    dat de audit eerder signaleerde. De eerdere afwijzing van `AmountInput` (een
    Field, een label, een valuta-affix, en `bt-input`'s eigen border/font-
    shorthands die elke utility-class versloegen - "eighty bordered boxes met
    afgekapte bedragen") was een afwijzing van de volledige variant, niet van het
    component; `variant="cell"` is precies het antwoord daarop. De bestaande
    state-logica (drie weergavestanden, `parseAmount`, leeg-is-wissen) bleef
    ongemoeid - alleen wát er gerenderd wordt veranderde.

  - **`DataTable`'s footer-migratie.** De twee voetregels ("Totaal uitgaven",
    "Te categoriseren") zijn nu twee echte, synthetische `BudgetCategoryRow`-
    objecten (met een sentinel `category_id` van -1/-2) in plaats van losse
    `<tr>`-markup - "a footer row is a real R, not markup", zoals v9's eigen
    README het stelt. Elke kolom kreeg een `footer(row)`-functie naast zijn
    `render`, die op de sentinel-id schakelt tussen de twee rijstijlen. Reports.tsx
    en Recurring.tsx bleken geen vergelijkbare ruwe voettabel te hebben - geen
    verdere migratie nodig.

  Verificatie: 231/231 tests, `verify_classes` 375 klassen "ALL GREEN", een
  nieuw `verify_fase_e.mjs` dat de Combobox-zoekfunctie en kleurstippen, de
  LoadMore-telling, de FileDropzone en de AmountInput-cell/footer-combinatie op
  Budget live opent en meet - in licht en donker, nul console-fouten.
  `verify_fase1` (56 combinaties), `verify_focus` en `verify_contrast` allemaal
  groen.

- **Design system v9 geïntegreerd, fase D: `Modal` ingezet voor Rules'
  impact-preview** (2026-09-24) - `SuggestionPreview` (het dialoogje dat toont wat
  "Overnemen" gaat raken, vóórdat het gebeurt - zie de "echt"-incident hierboven)
  ging van `Sheet` naar `Modal size="wide"`. Klopt beter met v9's eigen
  vier-oppervlakken-tabel: een `Sheet` is voor iets dat *bewerkt* wordt, een
  `Modal` voor een *beslissing* of de impact ervan - hier is niets te bewerken,
  alleen te beslissen. `RuleForm` (het aanmaken van een nieuwe regel, mét
  formuliervelden) bleef terecht een `Sheet`.

  **Nóg een v9-bug gevonden, ditmaal door de geneste flow te testen**: bij een
  overlappende regel opent de impact-preview een tweede, geneste `ConfirmDialog`
  bovenop zichzelf. Beide `Modal`-instanties kregen dezelfde titel-id
  (`"bt-modal-title"`, v9's eigen vaste fallback wanneer geen `id`-prop is
  meegegeven), dus `aria-labelledby` van de tweede loste op naar de `<h2>` van de
  éérste (`getElementById` geeft altijd de eerste match). De bestaande
  regressietest ("warns about an overlapping existing rule before accepting")
  ving dit direct op toen hij op de nieuwe `Modal` draaide. Opgelost met
  `useId()` voor een gegarandeerd unieke default, ongeacht hoeveel modals er
  tegelijk gemonteerd zijn.

  Verificatie: 231/231 tests, `verify_classes` 359 klassen "ALL GREEN",
  `verify_focus`/`verify_contrast` groen, en een nieuw `verify_rules_modal.mjs`
  dat de echte pagina opent, "Bekijken" klikt en meet dat `size="wide"` echt
  1200px (`size-content-max`) oplevert - in licht en donker, nul console-fouten.

- **Design system v9 geïntegreerd, fase C: overlay-primitieven** (2026-09-24) -
  `Menu`, `Explain`, `Modal`, `ConfirmDialog` en `DatePicker` herbouwd op de
  officiële v9-componenten, met vier gedeelde hooks (`useAnchor`, `useDismissRefs`,
  `useFocusTrap`, `useListKeys` in `ui.tsx`) die elk overlay-component nu deelt -
  precies zoals v9's eigen bundle dat intern ook doet.

  - **`OverflowMenu`/`MenuItem` → `Menu`**: data-gedreven (`items: MenuItemSpec[]`)
    in plaats van function-children, portalled en `position: fixed` zodat een
    `overflow:hidden`-voorouder (tabel, ListFrame) hem niet kan clippen. Eén call
    site (`Transactions.tsx`).
  - **`Explain`**: `children` is nu de inhoud van het paneel, niet meer een
    zichtbaar label ervóór - v9's eigen vorm. Dat raakte alle 16 call sites: 13
    mechanisch (`text="…"` → `<Explain>…</Explain>`), 2 in `Dashboard.tsx` waar de
    zichtbare tekst als sibling vóór `<Explain>` moest, en 1 multi-line
    template-literal in `Budget.tsx`. Hover krijgt nu v9's 120ms hover-intent-vertraging
    (voorheen synchroon) - voorkomt een flits-open bij een muis die er toevallig
    overheen beweegt.
  - **`Modal`**: was al een lokaal component (niet nieuw, zoals eerder abusievelijk
    aangenomen in de planning) maar volledig los van het design system, met bare
    Tailwind-classes. Herbouwd op `bt-modal-layer`/`bt-scrim`/`bt-modal`, met een
    echte focus-trap (`useFocusTrap`) die v9's export heeft en de oude versie niet.
    De backdrop-klik-bescherming van de oude versie (de druk moet ook op de
    backdrop zijn begonnen, anders gooit tekst selecteren en buiten de dialoog
    loslaten hem weg) bestond niet in v9's eigen `Modal` en is er bovenop gezet.
  - **`ConfirmDialog`/`useConfirm`**: `Confirm.tsx` herbouwd op de nieuwe `Modal`,
    met dezelfde `confirm(message, options)`-signatuur als altijd - v9's eigen
    `{title, body, …}`-optiesvorm is expres niet overgenomen, de bestaande
    ergonomische vorm blijft (v9's eigen documentatie nodigt daar ook toe uit).
    Alle 7 call sites ongewijzigd.
  - **`Toast`/`useToast`**: `Toast.tsx` herbouwd op v9's getinte `bt-toast`-klassen
    (achtergrond per tone in plaats van een neutrale kaart met gekleurd icoon) en
    een CSS-animatie-tellerbalk (`bt-toast__timer`) in plaats van een handgemaakte.
    Publieke `notify(message, options)`-vorm ongewijzigd, dus alle ~24 call sites
    in 7 bestanden ongemoeid. `tone: "neutral"`/`"brand"` bestaan niet meer (v9
    kent alleen info/positive/warning/negative) - één call site
    (`Transactions.tsx`) die "neutral" nog gebruikte is naar "info". De
    fade-uit-animatie vóór verwijderen (180ms) is losgelaten - v9's eigen `Toast`
    verwijdert direct; geaccepteerde vereenvoudiging.
  - **`DatePicker`**: herbouwd met v9's `CalendarGrid` en een nieuwe `range`-modus
    (`DateRange = {from, to}`). **Weggevallen**: het maand/jaar-snelmenu van de
    oude versie ("een datum twee jaar terug is dan drie klikken in plaats van
    dertig") - v9's `CalendarGrid` stapt alleen per maand. Bewust geaccepteerd:
    met ~21 maanden geschiedenis is dat hooguit 21 klikken, niet dertig: het
    risico is vooral als de geschiedenis van de app flink doorgroeit. Ook
    weggevallen: de losse wis-knop in single-value-modus (v9 biedt "Wissen" alleen
    in `range`-modus). Beide gebruikssites migreerden naar `range`: `Reports.tsx`
    (twee losse van/tot-velden → één periodeveld; "Wissen" valt terug op de
    standaard "dit jaar" omdat een rapportageperiode nooit leeg mag zijn) en
    `Transactions.tsx` (twee losse velden → één periodeveld, "Wissen" maakt beide
    filters leeg zoals voorheen).

  **Twee bugs in v9 zelf gevonden door te meten, niet door de export te vertrouwen:**
  - Geen van de vier portalled panelen (Menu, Explain, Combobox, DatePicker) heeft
    een `z-index` in de export - `tokens.json` documenteert `z-overlay: 40`
    expliciet voor "sheets, modals, menus **and date pickers**", maar alleen Sheet
    en Modal passen hem toe. Onzichtbaar in een geïsoleerde component-preview; op
    een echte pagina verloor een geopende DatePicker het zonder van de
    sticky-tabelkop (`z-sticky`) op Transacties - een dag aanklikken trof de
    verkeerde knop. Opgelost met één regel die alle vier op `z-overlay` zet.
  - `verify_contrast.mjs` gaf voor het eerst "onder de drempel" op de lege
    DatePicker-tekst ("dd-mm-jjjj – dd-mm-jjjj", 3.76:1 licht / 3.35:1 donker) -
    maar dat is `ink-placeholder`, het door het design system zelf gedocumenteerde
    bewuste uitzondering ("for placeholder and disabled text only"). Geen bug:
    `verify_contrast.mjs` sloeg tot nu toe alleen echte `<input>`-placeholders over,
    niet een span die er via een klasse hetzelfde uitziet. De check is uitgebreid
    om elke tekst in `ink-placeholder` te herkennen (canvaskleur-vergelijking, niet
    een class-naam), niet om de kleur zelf aan te passen.

  Verificatie: 231/231 tests (test-updates voor de nieuwe API's: DatePicker's
  maand/jaar-tests vervangen door range-mode-tests, Explain/Modal/Menu-selectors
  aangepast aan de nieuwe DOM), lint en build groen, `verify_classes` 359 klassen
  "ALL GREEN", een nieuw `verify_overlays.mjs`-script dat elke overlay
  daadwerkelijk opent in licht én donker (Menu, DatePicker-range incl. Wissen,
  Explain incl. hover-intent, ConfirmDialog/Modal-scrim) - ALL GREEN, nul
  console-fouten. `verify_focus`, `verify_fase1` (56 combinaties) en
  `verify_contrast` (na de placeholder-fix) allemaal groen.

- **Design system v9 geïntegreerd, fase A+B: infrastructuur en de vier gemelde
  bugs** (2026-09-24) - het antwoord op `docs/design-system-gaps.md`: een nieuwe
  export (46 componenten, 126 tokens) die alle 28 audit-punten behandelt. Zie
  `~/.claude/plans/optimized-mapping-aurora.md` voor de volledige
  negen-fasen-aanpak.

  **Fase A** - `duration-fast/base/slow/none` en `ease-out/in/standard` toegevoegd
  aan `index.css` (v9 had ze, deze app nog niet). `way-1/2/3` (+ `-subtle`)
  toegevoegd naast de vier bestaande `help-*`-tokens - v9 levert er maar drie en
  zegt expliciet dat een vierde niet kan (ΔE 1.6 onder deuteranopie); Help.tsx's
  migratie van vier hues naar drie is een echte ontwerpbeslissing en staat apart in
  fase H. `components/design-system.css` vervangen door een verbatim port van v9's
  `bundle.css` (1091 regels), met een selector-diff (niet uit het hoofd) om precies
  te bepalen welke app-only-toevoegingen nog nodig waren: `bt-btn--dangerGhost`,
  `bt-btn--sm`, de Segmented-dubbele-aria-key, `bt-table-wrap`'s
  `position: relative`, `bt-txrow--static`, `bt-budget-grid`. Drie dingen bleken nu
  **officieel**: `bt-table--stickyfirst` heet in v9 `bt-table--sticky-first` (met
  een fade-edge en tfoot-styling erbij) - hernoemd in `DataTable.tsx` en
  `Budget.test.tsx`, de eigen CSS voor die klasse geschrapt; `bt-txrow[aria-
  selected="true"]` zit al in v9 zelf; en de multi-serie-tooltip kreeg een eigen
  officiële variant (zie fase B).

  **Fase B - de vier bugs uit de audit, stuk voor stuk:**
  - *Sparkline-breedte*: v9 erkende hem en leverde `.bt-chart--fixed { width: auto;
    flex: none; }`. Gemeten na toepassen: **nog steeds 324/286/414/240px** - v9's
    eigen fix werkt niet binnen een flex-`column`-ouder met de standaard
    `align-items: stretch` (exact `.bt-stat`, zonder eigen `align-items`).
    `flex: none` bevriest alleen de hoofdas (hier: hoogte); de kruisas-stretch die
    de breedte pakt luistert naar `align-self`, wat de exportregel nooit aanraakt.
    Opgelost met een app-specifieke `align-self: flex-start` bovenop v9's klasse.
    Na de fix: 120px op alle vier de gemeten breedtes.
  - *Badge `tone="brand"`*: v9 erkende hem als eigen fout en voegde een
    fallback-plus-`console.warn` toe aan Badge/Button/Banner/Amount in de export.
    Dezelfde bescherming toegevoegd aan de vier gelijknamige componenten in
    `ui.tsx`. Voor Badge/Button/Amount is dit verdediging in de diepte (TypeScript
    blokkeert een foute tone/variant al bij elke aanroep in deze app); bij Banner
    lag er een echte tweede bug onder: `defaultIcon[tone]` zou bij een onbekende
    tone `undefined` zijn geweest en `Icon` heeft geen fallback-icoon.
  - *SegmentedControl "toont nooit welke geselecteerd is"*: v9 bevestigde dat dit
    geen bug in de export is - `TransactionRow`/`DataTable`/`Tabs` gebruiken
    `aria-selected` met bijpassende CSS, `SegmentedControl` zelf is een
    radiogroup en gebruikt uitsluitend `aria-checked`. De drift zat in deze app's
    eigen tablist-gebaseerde `Segmented`. De bestaande regressietest
    (`ui.test.tsx`, "carries its selected state on the attribute") dekt dit al.
  - *Tooltip-contrast*: v9 gaf een dieper antwoord dan gevraagd - swatches kunnen
    niet op `surface-inverse` staan, want donkere-thema-kleuren zijn licht en
    verdwijnen op een lichte inverse ondergrond. Nieuwe `bt-tooltip--rows` op een
    raised surface, met eigen `__heading`/`__swatch`/`__label`-klassen.
    `charts.tsx`'s multi-serie-tooltip (LineChart) omgezet naar deze klassen; de
    twee single-waarde-tooltips (BarChart, DonutChart) blijven op de gewone
    inverse `bt-tooltip`, die nooit een swatch droeg. Gemeten op Rapportage's
    lijngrafiek: **17,68:1 in licht, 15,22:1 in donker** (was 1,75/1,66) - de
    "Saldo"-swatch (wit) die eerder op 1,12 effectief onzichtbaar was, staat er nu
    duidelijk.

  Verificatie: `npm run lint`/`test`/`build` groen (232/232 tests), `verify_classes`
  340 klassen "ALL GREEN", `verify_focus` 279 elementen groen, `verify_contrast` 24
  pagina-weergaven groen, `verify_segmented` 6 strips groen, `measure_spark` 120px
  op 390/768/1024/1440px, tooltip-contrast en -screenshots licht/donker gecontroleerd.

- **Sparkline op de maandtegels van Overzicht** (2026-09-24) - de eerste van de drie
  ongebruikte design-system-componenten die de audit aanwees. Uitgaven, Inkomsten en
  Netto krijgen hun twaalfmaandsverloop onder het cijfer; Budget over niet, die heeft
  geen historiereeks.

  **De lopende maand valt weg.** De tegels rekenen hun delta al tegen "t/m dag 14",
  omdat een maand-tot-nu naast een hele maand een valse vergelijking is - een
  sparkline heeft datzelfde probleem, maar erger, want daar is de *vorm* het hele
  punt: dag 14 van 30 tekent een dip die er niet is. Bij `is_partial` gaat het laatste
  punt er dus af, en het aria-label zegt wat er getoond wordt ("over de laatste 11
  volle maanden"). Onder drie punten wordt er niets getekend; twee punten zijn een
  lijn tussen twee stippen, geen trend.

  **Gemeten, en daardoor een bug gevonden die niet van mij was.** De eerste meting gaf
  breedtes van 324 / 286 / 414 / 240px op 390 / 768 / 1024 / 1440 - dezelfde reeks,
  vier verschillende vormen, terwijl het systeem juist zegt: "keep every sparkline in
  a list the same width, so the shapes are comparable". Oorzaak is een tegenspraak in
  het design system zelf: `Sparkline` documenteert "120x32 by default, the size that
  fits inside a StatTile" en de bundel zet ook `width={120}` - maar rendert met
  `bt-chart`, en die regel is `width: 100%`. Een presentatie-attribuut verliest altijd
  van een klasse. De bedoeling is ondubbelzinnig, dus die is gevolgd met een inline
  `style` (het enige dat een klasse niet kan overrulen); de reden staat in
  `charts.tsx` zodat een latere sessie hem niet "opruimt". Na de fix: 120px op alle
  vier de breedtes.

  Slot 1 op alle drie de tegels, want `chart-1..8` zijn identiteit en horen bij
  chart-series - uitgaven hier rood verven zou een statuskleur lenen die elders "over
  budget" betekent. Op 390px is de vierde tegel lager dan de andere drie (154 vs
  110px); daar staan de tegels onder elkaar, dus er is geen rij die ongelijk kan zijn.

  Vier regressietests, alle vier eerst zien falen: de partial-drop (gaf "12 volle
  maanden" op de oude code), de vaste breedte, de volle-maand-variant en de
  te-korte-historie. `verify_classes` ziet nu 339 klassen in plaats van 335 - de vier
  nieuwe (`bt-chart__line`, `bt-chart__dot`, `bt-s1`, `bt-c1`) waren nog nooit door de
  app gerenderd en dus ook nooit gecontroleerd.

- **`feature/ai-categorization-suggestions` opgeruimd** (2026-09-14) - was volledig in
  `main` opgenomen (fast-forward merge), lokaal en op origin verwijderd.
- **Meldingensysteem (`components/Toast.tsx`) en bevestigingsdialoog
  (`components/Confirm.tsx`)** - vervangen alle `window.alert()`/`window.confirm()`.
  Meldingen hebben een aftelbalk die pauzeert op hover, en per situatie een eigen
  kleur/icoon (zie de tone-tabel die in de sessie is uitgelegd, waard om ooit ook hier
  vast te leggen als iemand anders dit leest).
- **Undo bij transactie categoriseren** vanuit de "Te categoriseren"-lijst - de
  aanleiding was precies het scenario waar deze roadmap voor bedoeld is: een transactie
  die uit een gefilterde lijst valt en lastig terug te vinden is.
- **Undo bij categorie archiveren/herstellen** - volledig omkeerbaar (één
  `PATCH is_archived`), dus een veilige undo.
- **Melding (zonder undo) bij categorie verwijderen.** Bewust geen undo-knop: zie de
  toelichting bij "Echte undo bij het verwijderen van een categorie" onder "Bewust niet
  doen" hierboven voor de reden.
- **Basis testsuite voor de frontend** (2026-09-14) - Vitest + React Testing Library,
  `npm run test`, ook opgenomen in CI. Eerste tests dekken `lib/format.ts` en de twee
  meest complexe stukken client-side logica die deze sessie zijn bijgekomen
  (`components/Toast.tsx`: timers, pauzeren op hover, `components/Confirm.tsx`:
  promise-gebaseerde bevestiging) - precies de plekken waar een handmatige
  Playwright-steekproef een regressie het makkelijkst mist. De rest van de app
  (paginacomponenten, React Query-integratie) heeft nog geen tests; dat kan
  incrementeel bij, er is nu een werkende basis om op te bouwen.
- **Opschoning van gepubliceerde images op GHCR** (2026-09-14) - workflow gebouwd
  (`.github/workflows/cleanup-ghcr.yml`): untagged versions altijd weg, daarna alles
  ouder dan de nieuwste 30 getagde versions. Draait via `workflow_run` direct na een
  geslaagde CI-run die een image publiceert, niet op een vaste kalender — bewust
  aangepast na de eerste versie (die was wekelijks): een stille repo veroorzaakt dan
  geen enkele nutteloze run. Ook handmatig te starten via "Run workflow". Getest: 32
  untagged versions in de eerste live run.
  De handmatige PAT-stap (classic token, `read:packages` + `delete:packages`, als
  repo-secret `GHCR_DELETE_TOKEN`) is al gedaan — `GITHUB_TOKEN` mag geen package
  versions verwijderen voor een persoonlijk account, zie de README sectie
  "Opschonen" voor de reden.
- **Zichtbaarheid van AI-gebruik** (2026-09-14) - `generations_last_30_days` op
  `/api/ai-suggestions/status`, en een regel onder de knoppenrij op Transacties:
  "N AI-generatie(s) in de afgelopen 30 dagen". Eerste versie gebruikte de laatste
  volledige kalendermaand; op verzoek vervangen door een rollend 30-dagen-venster
  (geen sprong bij elke maandwisseling, altijd een recent en vergelijkbaar getal).
  Telt gegenereerde suggesties (`AiSuggestion.created_at`), niet losse
  Gemini-aanroepen - dat laatste zou een nieuwe logtabel vergen; dit blijft bij de
  "simpele" scope die de roadmap zelf vroeg.
- **Instellingen voor AI-categorisatie zonder redeploy** (2026-09-14) - nieuwe pagina
  **Instellingen → AI-instellingen**, echt aanpasbaar (niet alleen zichtbaar):
  batchgrootte, model en uitgesloten categorieën. Opgeslagen als `AppState`-rijen
  (dezelfde tabel als de "seed once"-vlag, geen nieuwe migratie nodig) - een lege
  waarde betekent "gebruik de env-standaard", geen aparte reset-vlag nodig.
  `AI_CATEGORIZATION_ENABLED` en `GEMINI_API_KEY` blijven bewust env-only: een
  secret en een feature-gate horen bij deploy-tijd, niet in een instellingenformulier.
  Getest: wijzigen, blijft staan na een volledige page-reload, "Standaardwaarden
  herstellen" zet exact de echte env-waarden terug (live gecontroleerd, niets
  blijvend veranderd aan de instellingen van de server).
- **Alles-in-één-keer accepteren voor AI-suggesties** (2026-09-14) - knop "Alles
  accepteren (N)" naast "AI-suggesties genereren", met een bevestigingsdialoog omdat
  het in één klik meerdere categorieën tegelijk toepast zonder ze los te bekijken.
  Nieuwe endpoint `POST /api/ai-suggestions/accept-all` doet dit in één commit; elke
  suggestie krijgt zijn eigen voorgestelde categorie, niet één gedeelde. Geen aparte
  undo - de individuele "afwijzen"-knop per suggestie had dat ook al niet, en elke
  transactie is nog los terug te zetten via de bestaande categoriseer-undo.
- **Undo op een bulk-categoriewijziging** (2026-09-14) - een bulkwijziging op een
  selectie (of "hele filter") geeft nu net als het losse categoriseren een
  undo-melding. `POST /api/transactions/bulk-categorise` geeft er per transactie de
  categorie bij terug die die had vóór de wijziging (`previous`); nieuw
  `POST /api/transactions/bulk-restore` zet elke transactie terug naar zijn eigen
  vorige waarde in plaats van één gedeelde - een selectie deelde zelden toch al één
  categorie.
- **Confidence-score van het model laten meesturen** (2026-09-14) - het model geeft nu
  per transactie ook een confidence (0-1) mee naast de categorie en de reden, en een
  drempel (**Instellingen → AI-instellingen → Minimale zekerheid**, 0-100%) filtert
  voorstellen eronder net zo stil weg als een expliciete "GEEN". Zit in dezelfde
  `AppState`-instellingenlaag als batchgrootte/model/uitgesloten categorieën - geen
  aparte migratie nodig voor de instelling zelf, wel één nieuwe nullable kolom
  (`ai_suggestions.confidence`, `Numeric(5,4)`, zelfde precisie als
  `RuleSuggestion.purity`) om de score bij elke suggestie te bewaren. Op de
  transactiepagina toont het badge het percentage, met een waarschuwingskleur onder de
  50%. Standaard 0% (niets uitgefilterd) - het model is niet gevalideerd tegen de
  werkelijke uitkomst, dus behandel de score als signaal, niet als garantie.
- **PWA / toevoegen aan beginscherm** (2026-09-14) - `manifest.json` (naam, kleuren,
  `display: standalone`) plus twee vierkante iconen (192px, 512px) uit het bestaande
  logo-mark gegenereerd, en een `apple-touch-icon.png` voor iOS. Een minimale
  service worker (`public/sw.js`) registreert een lege `fetch`-handler zodat de
  browser de app als installeerbaar herkent, zonder zelf iets te cachen - dat was
  bewust buiten scope (geen offline-sync). Alleen actief in een echte build; in de
  Vite-dev-server registreert hij niet, dat zou alleen HMR in de weg zitten. Getest
  in een echte browser tegen de draaiende container: manifest laadt met de juiste
  content-type, service worker registreert en activeert.
- **Dark mode, met licht/donker/systeem, plus aanpasbare accentkleuren** (2026-09-14) -
  alle kleuren in `index.css` waren al semantische tokens (`--color-ink`, `-muted`,
  `-line`, `-surface`, `-canvas`, `-brand`, `-positive`, `-negative`) op een enkele
  `amber-*`-vlek na, dus dark mode kwam vooral neer op een donkere waarde per token
  onder een `@media (prefers-color-scheme: dark)`- en een `[data-theme="dark"]`-regel
  - geen `dark:`-varianten door de hele app. Die overgeslagen `amber-*`-vlek is meteen
  gepromoveerd tot een vierde token, `--color-warning`, en overal gebruikt waar eerder
  losse amber-classes stonden (banners, badges, de meldingen-toast).
  **Instellingen → Weergave** (nieuwe pagina) heeft twee delen: een 3-weg thema-keuze
  (licht/donker/systeem - "systeem" volgt de OS-instelling en schakelt live mee als
  die verandert) en vier kleurenkiezers (hoofdaccent, positief, negatief,
  waarschuwing) waarmee je elk token naar een eigen kleur kunt zetten. Alleen in
  `localStorage` bewaard, dus per-browser in plaats van gesynchroniseerd - dat leek
  passender dan een nieuwe `AppState`-rij, want "systeem" is toch al per apparaat.
  Een gekozen accentkleur geldt voor licht én donker (inline style op `<html>`, wint
  altijd van beide themavarianten in de stylesheet); de standaardkleur zelf verschilt
  nog wel per thema (feller in donker, voor voldoende contrast). Een klein
  `<script>` vóór de eerste paint in `index.html` zet het thema al vanuit
  `localStorage` neer, dus geen flits van het verkeerde thema bij het laden.
  Bijvangst: de modal-achtergrond gebruikte `bg-ink/40`, wat in donker een lichte
  waas zou zijn geworden in plaats van een donker scherm (`--color-ink` betekent daar
  bijna-wit) - nu een vast `bg-black/40`, onafhankelijk van het thema.
  Recharts-grafieken (Dashboard, Rapportage) hadden hun kleuren hardcoded in JS in
  plaats van via CSS, dus die lezen nu uit een kleine `useChartColors()`-hook in
  plaats van letterlijke hexwaarden. Getest: automatisch (`Theme.test.tsx`, o.a.
  systeem-detectie, een expliciete keuze die de OS-voorkeur overstemt, een
  aangepaste accentkleur die een page reload overleeft) en live in een echte browser
  met de OS-voorkeur zowel op licht als donker gezet.
- **Incident: GHCR-opschoning brak elke net gepubliceerde image** (2026-09-14) -
  `docker compose pull` op de homelab kon `v23` ineens niet meer trekken
  ("content ... not found"). Oorzaak: `docker/build-push-action` publiceert
  standaard een provenance-attestation naast de image zelf - ook bij een
  single-platform build - wat de getagde image in een manifest list wikkelt met een
  eigen, ongetagde attestation-manifest erin. De "untagged versions opruimen"-stap
  in `cleanup-ghcr.yml` (bedoeld voor oude, overschreven branch-tags) zag die
  attestation-manifest aan voor rommel en verwijderde 'm direct na elke push -
  precies het stuk waar de tag van diezelfde build nog naar verwees. Vermoedelijk
  trof dit niet alleen v23 maar de hele historie sinds de opschoonworkflow bestaat
  (eerste live run ruimde meteen 32 "ongetagde" versions op).
  Fix: `provenance: false` en `sbom: false` in `ci.yml` (geen supply-chain-afnemer
  voor een homelab-image, dus niets aan verloren) zodat er geen ongetagde
  manifest-kinderen meer ontstaan, en de "untagged versions"-stap in
  `cleanup-ghcr.yml` helemaal geschrapt - de "keep newest 30 tagged"-stap alleen is
  genoeg en kan dit specifieke probleem niet veroorzaken (een tag en zijn
  attestation-manifest zijn altijd even oud, dus verouderen ze samen uit dat venster
  in plaats van dat de een de ander achterlaat). Herstel: de kapotte tag opnieuw
  gepubliceerd met de gerepareerde pipeline.
- **Bug: "Saldo" op Rapportage → Per rekening en per bank was geen rekeningsaldo**
  (2026-09-14). Die kolom toonde `inkomsten - uitgaven` over de gekozen periode,
  bewust exclusief overboekingen tussen je eigen rekeningen - géén saldo, ook al
  heette de kolom zo. Voor een rekening die vooral via zo'n overboeking gevuld wordt
  (zoals "Vaste Lasten") gaf dat een fors negatief getal terwijl het echte saldo
  stabiel blijft, en een spaarrekening waar bijna alleen rente op binnenkomt leek
  daardoor bijna leeg. `GET /api/reports/accounts` geeft er nu ook `current_balance`
  bij (dezelfde berekening als op de Rekeningen-pagina, alleen ASN levert dit, KNAB
  niet) en de UI toont dat als aparte kolom "Huidig saldo" naast de hernoemde
  "Netto (periode)", met een regel uitleg over het verschil. Live geverifieerd tegen
  de echte data: Betaalrekening en Vaste Lasten toonden voorheen ~€2.500 en ~-€2.400
  ("Saldo"), terwijl het werkelijke saldo €180,00 respectievelijk €310,00 is;
  Spaar - Algemeen toonde €5,00 in plaats van het echte €900,00.
- **Eigen datumkiezer, checkbox en radio in plaats van de kale browser-standaard**
  (2026-09-14) - de native `<input type="date">`, `<input type="checkbox">` en
  `<input type="radio">` zagen er per browser anders uit en negeerden het
  licht/donker-thema volledig: een onaangepaste checkbox of radio is in donkere
  modus een fel wit vlak midden in een verder donkere pagina. Nieuw in
  `components/ui.tsx`: `DatePicker` (een kalender-popover met Nederlandse
  maandnamen, maandag-eerst, vandaag gemarkeerd, wisknop), `Checkbox` (zelfde
  border/brand-tokens als de rest van de app, ondersteunt `indeterminate` via een
  ref zoals de "alles op deze pagina selecteren"-checkbox op Transacties dat al
  deed) en `Radio` (zelfde opzet, ring-met-stip in plaats van een volle vlek zodat
  het visueel onderscheiden blijft van een checkbox). Alle drie werken met dezelfde
  waarden als daarvoor (`"YYYY-MM-DD"` respectievelijk `checked`/`onChange`), dus
  geen van de aanroepende pagina's (Transacties, Rapportage, Budget, Categorieën,
  Rekeningen) moest zijn eigen logica aanpassen. `useDismiss` (klik-buiten/Escape
  sluiten) stond alleen lokaal in `Layout.tsx`; verplaatst naar `ui.tsx` zodat de
  kalender-popover 'm ook kan gebruiken. Getest: `ui.test.tsx` (9 nieuwe tests:
  maandnavigatie, datum kiezen, wisknop, indeterminate-ref, checkbox/radio
  checked-onChange) en live in een echte browser in zowel licht als donker.

- **UX-ronde over vijf pagina's** (2026-09-14) - een lijst losse ergernissen die samen
  neerkwamen op "elk scherm doet het net iets anders". Per pagina:
  - **Overzicht**: maandnaam met hoofdletter (`capitalize()` in `lib/format.ts` - de
    Nederlandse maandnamen zijn kleine letters, prima in een zin, niet in een kop).
    "Naar laatste maand" verschoof de maandkiezer op het moment dat je net op zijn
    pijltjes mikte. Twee oorzaken, allebei nodig: náást de kiezer verbreedde de knop
    de rechts-uitgelijnde groep (horizontaal), en eronder maakte hij de kolom hoger,
    wat de kiezer door `items-end` een regel omhoog tilde (verticaal). Nu staat hij
    eronder én wordt hij altijd gerenderd, alleen `invisible` als je al op de laatste
    maand zit - de ruimte is dus permanent gereserveerd. Datums in "Laatste
    transacties" braken over twee regels (`w-20` paste net niet om "13-09-2026") - nu
    `w-24` + nowrap.
  - **Transacties**: een klik op de regel opent de details (de losse "Details"-knop is
    weg); zodra er iets geselecteerd is, voegt een klik de regel juist aan de selectie
    toe - dan is rijen aanwijzen duidelijk wat je aan het doen bent. De titel blijft
    een echte knop zodat het ook met het toetsenbord kan. Regels waren te hoog doordat
    de pin/incasso-badge en de "handmatig"-bron elk een eigen regel onder hun cel
    kregen; die staan nu op één regel ernaast, wat ~25% rijhoogte scheelt (72 → 54px).
    Kolombreedtes vastgezet (rekening was krap t.o.v. omschrijving), en de
    "ook interne overboekingen"-schakelaar staat niet langer als vierde kolom tussen
    de filtervelden maar op een eigen rij eronder, samen met "Filters wissen".
  - **Budget**: de knoppen rechtsboven waren onder de lange inleiding gevallen en
    daarna één-per-regel links gestapeld; de inleiding is nu begrensd (`max-w-xl`) en
    de groep `shrink-0`. Meer kleur: een bedrag binnen budget is groen, eroverheen
    rood, grijs als er niets te vergelijken valt (bij Inkomen omgekeerd). Ook de
    budgetbalken op het Overzicht kleuren nu mee (groen/amber/rood).
  - **Rapportage**: alle grafiekassen tonen bedragen als bedrag (`moneyWhole()`:
    "€ 4.000" in plaats van "4000"). De vermogensgrafiek volgt nu de datumselector.
    De trendgrafiek doet dat bewust niet (24 maanden is het punt ervan), wat nu ook
    boven de grafiek staat in plaats van dat je het moet raden.
    "Uitgaven per categorie" ging in twee stappen: eerst top 10 + "Overig", maar het
    model van een grafiek *naast* een tabel bleef wringen - de grafiek toonde een
    deelverzameling van wat ernaast al stond, en de kortste van de twee liet een groot
    leeg blok achter. Nu één visuele tabel: elke categorie krijgt een balk in een eigen
    kolom, geschaald tegen de grootste categorie (niet tegen het totaal - met een lange
    staart wordt anders alles behalve de eerste een stompje). Alle categorieën zichtbaar,
    geen dode ruimte, exacte bedragen op dezelfde regel. Eerst achter de tekst geprobeerd
    als data-bar, maar dan sneed een halve balk dwars door de categorienaam.
  - **"Saldo" in de trendgrafiek was misleidend** - dezelfde fout als eerder in de
    kolom "Per rekening en per bank". De lijn is `income - expense` per maand, dus wat
    die maand zelf overhield; "Saldo" leest als rekeningsaldo, waardoor negatieve
    maanden overkomen alsof je rood stond (en alsof er een beginwaarde ontbrak). Nu
    "Netto", met uitleg erboven en een verwijzing naar *Vermogen* voor het echte saldo.
    Ook de KPI op het Overzicht heet nu "Netto deze maand". **Les**: "saldo" is in deze
    app gereserveerd voor een banksaldo - een periodeuitkomst heet netto.
  - **Trendgrafiek begon met verzonnen nulmaanden.** De API vult het venster altijd tot
    24 maanden, dus maanden van vóór het begin van je historie kwamen terug als 0 en
    werden getekend als "niets verdiend, niets uitgegeven". Die aanloop wordt nu
    weggelaten; de grafiek begint waar je data begint.
  - **Terugkerend**: rekening- en omschrijvingkolommen braken over drie regels; nu
    vaste breedtes met truncatie. De drie ghost-knoppen pasten niet naast elkaar -
    "Transacties" is vervangen door een klik op de regel (zelfde gebaar als op
    Transacties), de twee die overblijven hebben een vaste breedte zodat de kolom niet
    verspringt als het label wisselt tussen Bevestigen/Ontbevestigen. Daarna nog drie
    dingen rechtgezet: de tabel was 122px breder dan zijn kaart en kon dus horizontaal
    scrollen (kolommen versmald tot het precies past - gemeten, niet geschat); de
    "Bevestigd"-badge stond direct achter het label en dus op elke rij op een andere
    hoogte-positie (nu tegen de rechterrand van een vast blok, zodat ze een kolom
    vormen); en de uitklap toonde per transactie alleen datum + rekeningnaam, wat voor
    één reeks op dezelfde rekening dus 20× hetzelfde was. Die toont nu waar het bij een
    *herkende reeks* om draait: het interval in dagen sinds de vorige keer en de
    afwijking van het gemiddelde bedrag, plus een samenvattingsregel (aantal,
    gemiddelde, spreiding, mediaan interval, sinds wanneer). In één oogopslag zie je nu
    of het ritme klopt - en bijvoorbeeld dat een reeks halverwege van KNAB naar ASN is
    verhuisd. Een klik op zo'n regel opent de transactiedetails.
  - **Knopconventie** (de onderliggende klacht "elke pagina gebruikt andere knoppen"):
    de regel stond nergens opgeschreven, dus elke pagina koos zelf. Nu vastgelegd in
    een comment op `Button` en overal toegepast - `primary` voor de ene hoofdactie,
    `secondary` in een paginakop, `ghost` binnen een tabelrij, `danger` voor iets
    destructiefs dat het punt van het scherm is. Nieuw: `dangerGhost` voor verwijderen
    *binnen* een rij, zodat rijen overal even rustig ogen en rood alleen betekenis
    draagt in plaats van gewicht. Vuistregel: in een tabelrij is alles ghost, daarbuiten
    niets.
  - **Hoofdletters in badges** waren overal afwezig ("pin", "ideal", "bevestigd",
    "auto"): `paymentKindLabel()` mapt de kinds uit `normalize.py` naar nette namen
    (met "iDEAL" correct gespeld) en valt terug op een gewone kapitalisatie voor een
    kind die de backend later toevoegt.
  - **Modals waren alleen met het kruisje te sluiten** - geen Escape, geen klik naast
    het venster. Beide zitten nu in de gedeelde `Modal` in `ui.tsx`, dus in één klap
    voor transactiedetails, het categorieformulier, het regelformulier en de
    bevestigingsdialoog. De klik-naast-sluiten eist dat de muisknop óók op de
    achtergrond is ingedrukt: anders sluit tekst selecteren binnen het venster en
    loslaten net buiten de rand het venster weg. Modals hebben nu ook
    `role="dialog"`/`aria-modal`.

- **Beginstand per rekening, waarmee KNAB een saldoverloop krijgt** (2026-09-15) -
  ASN stuurt een saldo per boeking mee, KNAB niet, dus KNAB had geen saldo en stond
  niet in de vermogensgrafiek. Nieuw veld `Account.opening_balance` (nullable,
  `Numeric(14,2)`, in te vullen bij **Rekeningen**): het saldo vlak vóór de eerste
  geïmporteerde transactie. Daaruit wordt het saldo opgeteld.
  De volgorde van vertrouwen staat vast in `balances.daily_balances()`: het door de
  bank gerapporteerde saldo wint altijd van een beginstand, want dat corrigeert
  zichzelf (elke rij noemt het saldo apart, dus een ontbrekende periode valt op als
  gat - zie `find_balance_gaps`). Optellen vanaf een beginstand doet dat niet: één
  ontbrekende transactie verschuift alles erna, zonder dat iets dat merkt. Wat de
  module bewust *niet* doet is transacties optellen zónder beginstand en het resultaat
  een saldo noemen - dan liever `None`. De API geeft `balance_is_derived` mee zodat de
  UI eerlijk kan zijn over welke van de twee je ziet.
  Gevalideerd op de echte data: de eigenaar gaf de beginstand uit zijn oude Google
  Sheet (€640,15), en de som van alle 1.271 KNAB-transacties is exact −€640,15, dus de
  rekening komt op €0,00 uit - precies goed voor een opgeheven rekening. De ASN-
  rekeningen zijn de tegenproef: die begonnen op 0, en hun som is gelijk aan het saldo
  dat ASN zelf meestuurt.
  **Let op bij het interpreteren van tussenstanden**: de grafiek gebruikt *eindstanden
  per dag*. Een balans opbouwen transactie-voor-transactie geeft binnen een dag
  onzin-tussenstanden, omdat de vololgorde binnen een dag niet vastligt (de id-volgorde
  is importvolgorde, niet boekingsvolgorde). Op de echte data scheelt dat een factor
  honderd: transactie-voor-transactie leek KNAB tot −€12.000 te zakken, terwijl er van
  de 397 dagen maar 3 een negatieve eindstand hebben, maximaal −€80,00.

- **Saldolijn in de trendgrafiek** (2026-09-15) - volgt logisch uit de beginstand
  hierboven: nu er ook voor KNAB een saldo bestaat, kan de werkelijke stand als vierde
  lijn (zwart, net als "Totaal" in de vermogensgrafiek) naast de maandstromen. Dat maakt
  het onderscheid dat eerder de verwarring veroorzaakte meteen zichtbaar: een negatieve
  **nettomaand** waarbij het **saldo** nauwelijks zakt is uit de buffer betaald, zakt het
  saldo mee dan teerde je in.
  Geen backend-werk nodig: de Rapportage-pagina haalt `balance-history` toch al op voor
  de vermogensgrafiek, dus de eindstand per maand komt daaruit (bewust de *ongefilterde*
  reeks - deze grafiek loopt altijd 24 maanden, los van de periodekiezer). Maanden zonder
  saldo krijgen `null` in plaats van 0, zodat de lijn later begint in plaats van naar de
  bodem te vallen.
  Zelfcontrole op de echte data: vorig saldo + netto van die maand = nieuw saldo, elke
  maand tot op de cent, en het laatste punt is gelijk aan de som van de actuele
  rekeningsaldi. De twee lijnen zijn dus wiskundig gekoppeld - als ze uit elkaar lopen
  klopt er iets niet aan de onderliggende data.

- **Verlopen verwachtingen bij terugkerende reeksen** (2026-09-15).
  `RecurringSeries.next_expected` is een momentopname uit de laatste detectieronde en
  loopt daarna gewoon af. Op de echte data waren **30 van de 51** reeksen al verstreken,
  en omdat het dashboard filtert op `next_expected >= today` verdween juist de grootste
  post - het maandsalaris - stilzwijgend uit "Binnenkort verwacht". Opgelost met
  `recurring.expected_on_or_after()`, dat een verstreken datum doorrolt op het eigen
  interval van de reeks. Bewust een *lees*bewerking: detectie blijft het enige dat de
  opgeslagen waarde verandert.

- **Demo-instantie** (2026-09-15). Om de app te kunnen laten zien zonder eigen cijfers.
  Bewust géén "demo-modus" binnen de echte instantie: deze app kent geen enkele scheiding
  tussen gebruikers (geen tabel heeft een `user_id`, elke query haalt op wat er staat),
  dus filteren zou betekenen dat élke query en élke rapportage-aggregatie een extra
  voorwaarde moet krijgen - waarbij één vergissing de echte data op een publieke URL zet.
  Een aparte container met een eigen database kent dat faalpad niet: het proces heeft geen
  inloggegevens voor de echte database. Dat is het verschil tussen een structurele
  garantie en zorgvuldigheid.
  `DEMO_MODE=true` wist en hervult bij elke start, laat bezoekers zonder login binnen als
  het account `demo`, en weigert de twee gevaarlijke endpoints: AI genereren (kost geld
  per aanroep, op een publieke URL) en back-up terugzetten (zou de database laten
  vervangen door een upload). Exporteren mag wel - dat geeft alleen verzonnen data.
  De data wordt gegenereerd als **ASN-exportbestanden** en door de gewone importpijplijn
  gehaald in plaats van als rijen ingevoegd: zo doorloopt de demo dezelfde parsing,
  deduplicatie, regelherkenning, interne-overboekingdetectie en saldoketen als een echte
  import. Twee dingen die de tests eruit haalden en die dat aantoonden: het saldo werd
  eerst in invoegvolgorde bijgehouden terwijl de dagen door elkaar lopen (de app
  markeerde zijn eigen demo toen als onvolledige import), en de betaalrekening kon rood
  gaan - nu berekent de generator zelf de benodigde beginbuffer in plaats van met
  bedragen te goochelen tot een seed toevallig positief blijft.
  Afgestemd op wat een demo moet laten zien: ~14% blijft ongecategoriseerd zodat de
  inbox niet leeg is, en negen categorieën krijgen een standaardbudget zodat de
  budgetpagina niet in een lege staat opent.
  Een knop **Demo resetten** in de banner doet hetzelfde als een herstart
  (`POST /api/demo/reset`, ~1 seconde), zodat je niet hoeft te redeployen om schoon
  voor de dag te komen. Het endpoint geeft 404 buiten demo-modus - niet 403, want een
  403 bevestigt dat het bestaat.
  Dat bouwen legde een echte bug bloot die alleen bij het live uitproberen opviel: de
  startup-hook hield zijn databasesessie open voor de hele levensduur van de app
  (`yield` stond binnen het `with SessionLocal()`-blok). Die bleef daardoor "idle in
  transaction" hangen, en de ACCESS SHARE-lock daarvan blokkeerde de TRUNCATE van de
  reset - het verzoek liep gewoon vast. De unit-tests misten dit omdat die per test een
  eigen sessie gebruiken. Sessie wordt nu gesloten vóór de `yield`, en `reset()` telt
  vóór de commit zodat het niet zelf een nieuwe leestransactie open laat staan.
  Deploy staat klaar buiten deze repo (compose + router op
  `budget-demo.<domein>`, poort 8091). Nog handmatig te doen: DNS, en een aparte
  database **met een eigen rol** - een rol die bij beide databases kan, gooit de
  garantie weg.

- **Rekening markeren als spaarrekening** (2026-09-15). Nieuwe vlag `Account.is_savings`.
  Alles wat op zo'n rekening binnenkomt telt als *Sparen*, alles wat eraf gaat betekent
  minder gespaard die maand - de rekening zelf zegt wat er gebeurde, ongeacht welke
  categorie de rijen dragen. Dat scheelt het per stuk categoriseren van overboekingen, en
  pakt ook rente en stortingen van buitenaf mee.
  Drie dingen die dit onder water nodig had:
  1. **Het teken draait om.** Op een spaarrekening is geld eráf gaan niet de uitgave maar
     minder sparen, precies omgekeerd aan elke andere rekening. `savings_amount()` keert
     het teken, waarna de bestaande `directional()`-conventie voor "Sparen" er vanzelf het
     goede getal van maakt - geen tweede codepad.
  2. **Spaarrekeningen blijven buiten inkomsten en uitgaven** (`exclude_savings`). Zonder
     dat zou dezelfde euro twee keer verschijnen: als uitgave op de betaalrekening en als
     inkomen op de spaarrekening.
  3. **Interne overboekingen tellen hier juist wél mee.** De standaardfilter gooit
     ongecategoriseerde interne overboekingen weg, en dat zijn precies de overboekingen
     die het sparen *zijn*. Zonder die uitzondering bleef alleen de rente over - de eerste
     live meting gaf EUR 2 per maand in plaats van honderden.
  De vlag staat standaard uit; zonder aanzetten verandert er niets aan bestaande cijfers
  (daar is een test voor). Gemeten op de echte data na aanzetten van ASN Spaar - Algemeen:
  juli +50, augustus +25, september -800 - exact de netto instroom per maand.
  **Let op bij het interpreteren**: de Sparen-regel kan een mengeling tonen zolang er nog
  oudere transacties op *betaal*rekeningen als "Sparen" gecategoriseerd staan. Die tellen
  gewoon door (dat is de oude, nog steeds geldige werkwijze). Wil je puur de
  spaarrekening-meting, haal die categorie dan van die oude rijen af.

- **Vermogensgrafiek met alle rekeningen gekoppeld** (2026-09-15). Twee dingen die pas
  zichtbaar werden toen er acht rekeningen in zaten in plaats van vier:
  1. **Opgeheven rekeningen bleven eeuwig meegetekend.** De reeks per rekening wordt
     vooruit ingevuld (een dag zonder boeking herhaalt het laatste saldo), dus een
     leeggehaalde rekening reed op nul door tot vandaag - vier KNAB-rekeningen sleepten
     elk 120-130 nulpunten mee. Nu wordt de *staart* van nulpunten afgekapt: de lijn
     stopt op de laatste dag dat er werkelijk iets op stond. Bewust alleen de staart,
     want een rekening die tussendoor op nul stond en later weer gebruikt werd, hoort die
     periode te behouden (daar is een test voor). Het totaal verandert niet - nul telt
     toch niet mee.
  2. **Twee rekeningen kregen dezelfde kleur.** Er waren vijf kleuren en `index % length`
     deelde ze rond; bij acht rekeningen was dat geen "lijkt op elkaar" maar letterlijk
     identiek. Nu tien tinten, gelijkmatig over de kleurencirkel verdeeld in plaats van
     op het oog gekozen - op het oog kiezen faalt juist wanneer het nodig is.

- **Drie UX-punten rond selecteren** (2026-09-15).
  1. **De datumkiezer kon alleen maand voor maand.** Een datum van twee jaar terug was
     vierentwintig klikken. Er zitten nu drie niveaus in: dagen, maanden, jaren. De kop
     van het paneel is zelf de weg omhoog, de pijlen stappen wat er op dat moment staat
     (een maand, een jaar, twaalf jaar). Dezelfde datum is nu vier klikken. In het
     jarenraster is de kop géén knop meer - er is geen niveau boven, dus hij hoort er
     ook niet als knop uit te zien.
  2. **De dropdowns waren nog het browser-eigen `<select>`.** Dat neemt zijn menu van
     het besturingssysteem over: het negeert het thema van de app - een lichtgrijs
     systeemmenu dat uit een donkere pagina valt - en het kan geen zoekveld tonen,
     wat de categoriekiezer met dertig opties hard nodig heeft. Vervangen door een
     eigen listbox met toetsenbordbediening (pijlen, Home/End, Enter, Escape), een
     vinkje bij de gekozen waarde en vanaf acht opties een zoekveld. Het paneel rendert
     in een *portal* tegen het scherm in plaats van in de trigger: de helft van deze
     dropdowns staat in een tabelrij, en `Table` scrollt horizontaal - een normaal
     gepositioneerd paneel wordt door die overflow afgeknipt zodra het hoger is dan de
     rij. Onderaan het scherm klapt het paneel omhoog open.
  3. **De jaarselector op Budget was een vast lijstje rond vandaag.** Dat breekt twee
     kanten op: het laat geschiedenis vallen zodra je meer dan vijf jaar hebt, en het
     biedt jaren aan waar niets in staat. De lijst komt nu van de transacties zelf
     (`GET /api/reports/years`). Gaten worden opgevuld - een jaar zonder transacties is
     nog steeds een jaar waarvoor je wilt begroten - en volgend jaar staat er altijd
     bij, zodat je vooruit kunt budgetteren voordat er iets geboekt is.

- **Openstaande AI-voorstellen liepen niet af** (2026-09-15). Gevonden in productie,
  onzichtbaar in dev omdat daar geen enkele suggestie stond. Een `AiSuggestion` bleef
  `pending` tot je hem expliciet accepteerde of afwees - categoriseerde je de transactie
  zelf, dan ging er niets terug om de rij te sluiten. Twee gevolgen:
  1. **"Alles accepteren (N)" verdween nooit meer**, met een N die niets meer voorstelde.
  2. **Erger: de knop overschreef je eigen categorieën.** `accept_all` zette
     `transaction.category_id` onvoorwaardelijk op de gok van het model en zette
     `category_source` op `ai`. Op een lijst die je niet regel voor regel bekijkt.
  Opgelost met één gedeelde definitie, `still_open()`: pending *én* de transactie heeft
  nog geen categorie. Bewust bij het lezen bepaald in plaats van de rij bij het schrijven
  te sluiten - een categorie wordt vanuit een stuk of zes plekken gezet, en zo'n regel
  wordt in één daarvan vergeten. Bijkomend voordeel: haal je de categorie weer weg, dan
  staat het voorstel er vanzelf weer. `accept_all` slaat daarnaast expliciet alles over
  wat al een categorie heeft. Geen migratie nodig; bestaande verouderde rijen vallen
  meteen buiten de definitie.

  Tweede helft van dezelfde melding: de voorstellen waren **niet terug te vinden** tussen
  2218 transacties, want ze zijn badges op losse rijen. Daarvoor is er nu een filter
  (`GET /api/transactions?has_ai_suggestion=true`) met een knop "Met AI-voorstel (N)"
  naast "Alles accepteren".

- **De kop van de transactiepagina was vijf knoppen breed** (2026-09-15). Gemeten:
  op een scherm van 390px liep de pagina **896px** breed, want die rij had geen
  `flex-wrap` en duwde alles opzij. Ook op 768px. Maar de rij was het symptoom; het
  probleem was dat er drie verschillende soorten dingen naast elkaar stonden.
  "Te categoriseren" en "Met AI-voorstel" zijn geen acties maar **weergaven**, en ze
  zijn genest: alles met een openstaand voorstel is per definitie nog niet
  gecategoriseerd (dat is wat `still_open()` afdwingt).

  Nu: een `Segmented` in de filterkaart met Alles / Te categoriseren / Met AI-voorstel,
  en daarnaast alleen de actie die bij de actieve weergave hoort - genereren bij
  *Te categoriseren*, accepteren bij *Met AI-voorstel*. De kop houdt de titel en één
  `OverflowMenu` (⋯) voor Exporteren, zodat hij één vaste breedte houdt hoeveel
  zeldzame acties er ook bij komen. In de code zijn de twee losse booleans vervangen
  door één `view`, wat de uitsluiting afdwingt in plaats van erop te vertrouwen.

  Twee dingen die pas bij het meten bleken:
  - `min-w-0 max-w-full` op de strip is wat `overflow-x-auto` écht laat werken. Met
    `shrink-0` groeide hij gewoon door en bleef de pagina 426px breed op een telefoon.
  - De teller op "Te categoriseren" moet van `dashboard.uncategorised_count` komen, niet
    van `aiStatus.uncategorised_count`: die laatste laat interne overboekingen én alles
    met een bestaand voorstel weg, en stond dus op 86 waar de weergave er 136 toont.
  Resultaat: geen horizontaal scrollen meer op 390px, 768px en 1440px.

- **Afhankelijkheden nagelopen** (2026-09-15), naar aanleiding van een
  deprecation-melding in `tsconfig.json`.
  - De melding was `baseUrl` (TypeScript 7 haalt hem weg). Bleek erger dan verouderd:
    `baseUrl` + `paths` definieerden een `@/*`-alias die **nergens** gebruikt werd en
    **niet** in `vite.config.ts` stond. Aangetoond met een probe-bestand: `tsc` keurt
    `import { api } from "@/lib/api"` goed, waarna de build faalt met
    *Rollup failed to resolve import*. Beide regels weg - dode config die alleen een
    valkuil was.
  - **bcrypt van `>=4.2,<5` naar `>=4.2`.** De pin had geen reden: bcrypt wordt hier
    direct gebruikt, niet via passlib. Wat er wél toe doet is of bestaande hashes nog
    werken - getest met een echte hash uit de draaiende container (bcrypt 4.3.0),
    geverifieerd onder bcrypt 5.0.0: `True`. Formaat `$2b$12$`, ongewijzigd.
  - Patchniveau bijgewerkt: sqlalchemy 2.0.52 → 2.0.53, greenlet, vitest 5.0.0 → 5.0.1.
  - `npm audit`: 0 kwetsbaarheden.

  **Bewust niet gedaan, want dit zijn majors met echte migratiekosten:** React 18 → 19
  (plus `@types/react`), Vite 6 → 8, `@vitejs/plugin-react` 4 → 6, recharts 2 → 3 en
  TypeScript 5.9 → 7. Vooral recharts 3 en React 19 raken de rapportagepagina, die het
  zwaarst op grafiek-API's leunt. Een aparte tak waard, niet iets om ongevraagd tussen
  ander werk door te doen.

- **Frontend-majors in één klap** (2026-09-15): React 18 → 19, Vite 6 → 8,
  `@vitejs/plugin-react` 4 → 6, recharts 2 → 3, TypeScript 5.9 → 7. `npm outdated` is
  nu leeg, `npm audit` schoon. Eerst de peer-ranges nagekeken (vitest 5 accepteert
  vite ^8, plugin-react 6 *eist* vite ^8, recharts 3 en testing-library 16 accepteren
  React 19), daarna in vier stappen met tussentijdse verificatie. Twee dingen braken
  echt:

  1. **De bouwketen.** Vite 8 bundelt met rolldown, en dat accepteert `manualChunks`
     alleen als *functie*, niet als objectmap. De objectvorm matchte hele
     dependency-bomen op entry-naam, dus de nieuwe patronen moeten recharts' eigen
     afhankelijkheden (`d3-*`, `victory-vendor`, …) expliciet noemen - laat je die weg,
     dan landen ze in de app-chunk, precies wat deze splitsing moet voorkomen. Groottes
     na afloop vergeleken om te bevestigen dat er niets is weggelekt.
  2. **Tooltips in recharts 3.** Vijf typefouten, allemaal dezelfde: recharts typeert
     een tooltipwaarde nu als `ValueType | undefined` en een label als `ReactNode`.
     `(value: number) => money(value)` type-checkte onder recharts 2 alleen doordat de
     types losser waren; de waarden waren altijd al zo breed. Opgelost met
     `moneyTooltip` / `dateTooltipLabel` in `format.ts`, die formatteren wat geen getal
     is als niets in plaats van als "€ NaN".

  Geverifieerd in de browser, niet alleen op types: alle 13 pagina's zonder console- of
  pagefouten, dezelfde grafiekelementen als vóór de upgrade (surfaces/paths/bars/lines
  één op één gelijk), de portal-dropdown en de modal werken nog, en per rekening
  gecontroleerd dat de legendakleur nog bij de juiste rekening hoort. Recharts 3 sorteert
  de legenda nu alfabetisch in plaats van op declaratievolgorde - puur cosmetisch, de
  kleurtoewijzing is ongewijzigd. Ook aangetoond dat `tsc` 7 daadwerkelijk typecheckt
  (bewust een fout geïntroduceerd; die werd gevangen).

- **Zijwaarts scrollen op Overzicht en Budget** (2026-09-15). Zelfde klasse fout als
  eerder op Transacties, maar twee verschillende oorzaken - gevonden door de
  voorouderketen uit te lezen in plaats van te gokken:
  - **Overzicht (486px in een 390px-scherm).** Een `<section>` als grid-item krijgt
    `min-width: auto` en weigert dus onder zijn eigen min-content te krimpen; de
    budgetkaart bleef 470px. `min-w-0` op `Card` zelf gezet, niet op die ene plek -
    elke kaart in een grid heeft dit.
  - **Budget (469px).** De knoppengroep in de kop stond op `shrink-0` en hield daarmee
    zijn volle 453px vast. Nu `flex-wrap` zonder `shrink-0`.
  Alle 13 pagina's opnieuw gemeten op 390px: geen enkele scrollt nog zijwaarts. Tabellen
  scrollen nog wel binnen hun eigen `overflow-x-auto`, wat de bedoeling is.

- **Twee bugs rond AI-voorstellen, allebei in productie gevonden** (2026-09-15).
  Symptoom: "0 te categoriseren", badge "Met AI-voorstel (4)", en het filter gaf geen
  enkel resultaat. Daarna een live back-up in dev teruggezet, waarna de voorstellen
  helemaal weg waren.

  1. **Er waren drie verschillende definities van "ongecategoriseerd".**
     - `dashboard.uncategorised_count`: `category_id IS NULL AND is_internal_transfer
       IS FALSE` → telde er 0.
     - `still_open()`: `pending AND category_id IS NULL`, zónder die tweede voorwaarde
       → telde er 4.
     - De transactielijst verbergt ongecategoriseerde interne overboekingen standaard
       → toonde er 0.

     De vier voorstellen stonden namelijk op **interne overboekingen**. Dat mag: de
     knop "AI-suggesties voor selectie" accepteert die bewust (de ongerichte knop slaat
     ze juist over). `still_open()` aanpassen zou werk weggooien waar expliciet om is
     gevraagd, dus de andere kant op opgelost: `has_ai_suggestion=true` toont nu ook
     interne overboekingen. Een filter dat een getal meldt en vervolgens niets teruggeeft
     is erger dan geen filter. De uitzondering is precies tot dit filter beperkt - zonder
     het filter blijven die overboekingen verborgen (daar is een test voor).

  2. **De back-up bevatte `ai_suggestions` helemaal niet**, en omdat
     `ai_suggestions.transaction_id` `ON DELETE CASCADE` is, veegde de TRUNCATE van
     `transactions` bij het terugzetten de tabel leeg zonder dat er iets terugkwam. Een
     back-up terugzetten gooide dus stilletjes elk openstaand AI-voorstel weg - precies
     wat hierboven gebeurde. `SCHEMA_VERSION` naar **2**; versie 1 blijft leesbaar via
     `OPTIONAL_TABLES`, want zo'n bestand is ouder, niet beschadigd, en hoort met een
     lege tabel terug te komen. De bestaande round-trip-test dekte dit niet omdat
     `_build_dataset` de tabel niet vulde - dat is nu wel zo, plus twee gerichte tests.

  Nagespeeld op de echte dataset: teller 4, filter 4, en na een volledige
  export/restore-ronde nog steeds 4.

- **Grafiek-tooltips: eigen body in plaats van die van recharts** (2026-09-15).
  Vervolg op het punt hieronder, en het haalt die oplossing weer weg. Het thema was
  daarmee gefixt, maar er kwamen twee dingen uit die één oorzaak deelden: `itemStyle`
  geldt voor *alle* rijen, dus elke reeks kreeg dezelfde inktkleur en je kon de lijnen
  niet meer uit elkaar houden. En recharts zet elke rij inline neer als "naam : waarde",
  waardoor elk bedrag begint waar zijn eigen label toevallig ophoudt - de getallen
  stonden niet onder elkaar.

  Allebei niet op te lossen door aan de inline stijlen te blijven trekken, dus nu een
  eigen `ChartTooltip` via `content={<ChartTooltip />}`. Die kleurt de naam per reeks
  met `entry.color`, zet naam en bedrag in twee kolommen met `tabular-nums`, en laat
  reeksen zonder waarde weg (de saldolijn begint pas later). Bijkomend voordeel: het
  paneel pakt zijn kleuren nu gewoon uit dezelfde CSS-variabelen als de kaarten, dus
  `CHART_BASE` hoefde `surface`/`line` niet meer te kennen en `moneyTooltip` kon weg.

  Twee dingen die in de component zelf staan uitgelegd omdat ze niet vanzelf spreken:
  `<Tooltip>` moet een directe child van de grafiek blijven (recharts herkent hem op
  elementtype, dus *hem* inpakken breekt het - de `content` eronder inpakken niet), en
  de props zijn structureel getypeerd in plaats van met recharts' eigen types, zodat
  deze component recharts niet de app-chunk in trekt. Na de build gecontroleerd: de
  string `recharts` zit nog steeds alleen in `charts-*.js`.

  Tegelijk `Saldo (einde maand)` hernoemd naar **`Saldo`** - dat is de dataKey en
  daarmee ook het legendalabel, en vier items op één regel werd te lang. De kaarttekst
  legt het verschil met Netto al uit.

- **Grafiek-tooltips volgden het thema niet** (2026-09-15). In donkere modus kwam er
  bij het hoveren over de Vermogen-grafiek een wit paneel tevoorschijn met een
  onleesbare datum erop. Oorzaak: recharts tekent zijn tooltip met **hardgecodeerde
  inline stijlen** - een witte achtergrond en een lichtgrijs label. Inline stijlen
  winnen van elke class die we erop zouden kunnen zetten, dus de enige weg is de
  kleuren teruggeven via `contentStyle` / `labelStyle` / `itemStyle`.

  Eén bron: `useChartColors().tooltip`, te spreiden over elke `<Tooltip>`. Bewust géén
  eigen wrapper-component eromheen: recharts herkent Tooltip door het type van de
  children van de grafiek te inspecteren, dus in een eigen component gewikkeld wordt hij
  helemaal niet meer gevonden. `CHART_BASE` kreeg daarvoor `surface` en `line` erbij,
  zodat de tooltip dezelfde tokens gebruikt als de kaarten eromheen.

  **Bewust geen `cursor` meegegeven.** Recharts tekent een ander cursortype per
  grafieksoort (een lijn bij lijngrafieken, een gevulde rechthoek bij staven); één set
  props past niet op beide, en een `stroke`-override zou de staafgrafiek zijn vulling
  afnemen. De standaard leest op beide thema's prima, en dat was ook niet wat er gemeld
  werd.

  *Verificatienotitie:* recharts' hover bleek niet te triggeren met synthetische
  muis-events in Playwright (de tooltip-DOM bestaat wel, maar blijft `visibility:
  hidden`). Daarom geverifieerd op de inline stijlen van alle vier de tooltips in beide
  thema's in plaats van op een schermafdruk, plus een unittest op `useChartColors`.

- **Punt 1 van 5: eerlijke vergelijking op het Overzicht** (2026-09-15). Uit de
  doorloop met een financiele bril; de tegels wezen niet alleen vaag maar de *verkeerde
  kant op*. Op dag 14 van september:

  ```
  uitgaven sep t/m dag 14:   EUR 1.400,00
  uitgaven aug, hele maand:  EUR 3.500,00   -> toonde: -60%  ("je geeft minder uit")
  uitgaven aug t/m dag 14:   EUR   700,00   -> klopt: +100%  (je geeft dubbel uit)
  ```

  Twee dingen veranderd, allebei nodig:
  1. **Like-for-like.** `_cutoff_day()` bepaalt tot welke dag deze maand gevuld is - niet
     uit de kalender maar uit de nieuwste transactie, want de import loopt achter. Alle
     vergelijkingsmaanden worden op diezelfde dag afgekapt (`_totals_by_month`, een
     query voor alle maanden samen).
  2. **Mediaan van zes maanden in plaats van "vorige maand".** Een enkele maand is een
     slechte meetlat: een vakantie of een aanslag en elke tegel wordt tegen een
     uitschieter gemeten. Onder drie maanden historie komt er geen vergelijking - dan
     zegt de mediaan meer over de gaten in de data dan over een gewoonte.

  UI: de periode wordt **een keer** uitgesproken onder de maandtitel ("Dag 14 van 30"),
  met een balkje dat tot dezelfde fractie gevuld is. Bewust niet per tegel herhaald: dat
  is een feit over de periode, vier kopieen zou decoratie zijn. Waar er precies tegen
  gemeten wordt staat in de tooltip, zodat de tegel een korte regel blijft.

  Eén ding dat bij het nalezen op het scherm pas opviel: een percentage tegen een
  *negatieve* basis is dubbelzinnig - netto van -700 naar -1468 las als "110% minder".
  Percentages nu alleen bij een positieve basis boven 50; daarbuiten het verschil in
  euro's, wat nooit dubbelzinnig is.

  Nieuw in de dashboard-payload: `period` en `typical`. Vier tests, waaronder een die
  vastlegt dat een uitschietermaand de meetlat niet verzet.

- **Punt 2 van 5: buffer en spaarquote** (2026-09-15). De twee cijfers die een
  adviseur als eerste vraagt en die de app niet kon tonen. Op de echte data:

  ```
  saldo over 8 rekeningen:        EUR  1.890,75   (geen enkele zonder bekend saldo)
  mediane uitgaven per maand:     EUR  3.500,00   (12 volle maanden)
  -> buffer: 16 dagen
  -> spaarquote: 10%
  ```

  **Een eigen endpoint (`GET /api/reports/position`), niet in `/dashboard`.** Geen van
  beide hangt van de maand op het scherm af, dus meeliften zou betekenen dat ze bij elke
  maandwissel opnieuw berekend en opgehaald worden.

  **Plaatsing, in drie stappen en pas de derde was goed.** Eerst onder de maandtegels:
  fout, want een blok dat niet meebeweegt terwijl alles eromheen dat wel doet leest als
  kapot. Toen bovenaan met een `border-t` als grens tussen "staand" en "deze maand":
  logischer, maar de eigenaar vond het nog steeds niet kloppen. De derde poging is de
  juiste en kwam van hem: **tussen de kaarten, met styling die zegt dat het niet
  meebeweegt.** Twee signalen die hetzelfde zeggen:
  - Een **gestippelde rand** plus `bg-canvas` in plaats van `bg-surface`, via een nieuwe
    `tone="recessed"` op `Card`.

    Twee fouten hierin gemaakt, allebei door te kijken in plaats van te meten:
    1. Eerst `className="bg-canvas"` meegegeven. Dat deed **niets**: `bg-surface` staat
       ook op het element, beide zijn even specifiek, dus de volgorde in de gegenereerde
       stylesheet beslist - en die won. Ik beweerde dat de kaart verzonken leesde terwijl
       hij gemeten `rgb(22,27,38)` was, identiek aan alle andere. Vandaar nu een `tone`
       die de vulling *vervangt* in plaats van er een tweede overheen te leggen, met een
       test die precies dat afvangt.
    2. Daarna klopte de kleur wel, maar in het lichte thema is canvas (#f7f8fa) drie
       procent van surface (#ffffff) verwijderd - onzichtbaar. Kleur alleen kan dit niet
       dragen. De gestippelde rand is een verschil in *vorm* en overleeft beide thema's.
  - Een badge "Los van de gekozen maand" in de kop, die in woorden zegt wat de verzinking
    laat zien. (`Badge` kreeg daarvoor een `className`: zijn neutrale tint *is* bg-canvas,
    dus op deze kaart verdween hij anders in de achtergrond.)

  Les hieruit: bij een blok dat zich anders gedraagt dan zijn buren is plaatsing alleen
  niet genoeg - het moet ook aan zichzelf te zien zijn.

  Ontwerpkeuzes die het overwegen waard waren:
  - **Alleen volle maanden** voor de noemer. De maand die nog loopt zou de kosten van
    levensonderhoud omlaag trekken en daarmee de buffer te rooskleurig maken.
  - **Dagen onder een maand.** "0,4 maand" vraagt hoofdrekenen voordat het iets zegt;
    "12 dagen" niet. Dat zit in `duration()` in `format.ts`, met tests.
  - **Rekeningen zonder bekend saldo worden gemeld, niet als nul meegeteld.** Een buffer
    die stilletjes een rekening weglaat is erger dan een die zegt dat hij onvolledig is.
  - **De vuistregel van 3 maanden wordt getoond, niet afgedwongen.** Het balkje meet
    ertegen af en de kleur verspringt onder 1 en onder 3 maanden, maar de app velt geen
    oordeel over wat jouw buffer zou moeten zijn.

  Bij het nalezen op het scherm kwamen er twee formatteringsfouten uit die de tests niet
  vingen: "0,40 maanden" en "4,00%" - beide gebruikten de geldformatter met twee
  decimalen. Daarvoor nu `duration()` en `ratio()`, allebei met eigen tests.

  Zes backend-tests, waaronder een die vastlegt dat een uitschietermaand geen van beide
  cijfers verzet.

- **Punt 3 van 5: projectie naar het eind van de maand** (2026-09-15). De roadmap
  waarschuwde hier ("cashflow-prognose, gebouwd en weer teruggedraaid - lees dit eerst"),
  dus dit keer eerst **gebacktest en pas daarna gebouwd**. Dat was de hele les.

  De voor de hand liggende opzet - uitgegeven tot nu toe plus de terugkerende posten die
  nog komen - tegen elf echte maanden gehouden, telkens vanaf dag 14:

  ```
  gemiddelde absolute fout: 40%   en in ALLE elf maanden te laag (-9% tot -58%)
  ```

  Oorzaak: terugkerende reeksen zijn je vaste lasten, en het meeste uitgeven is niet
  vast. Boodschappen, tanken en etentjes zitten er simpelweg niet in. Dat is dezelfde
  soort fout als de vorige poging maakte, alleen andersom.

  Wat wel werkt: de rest van de maand **meten in plaats van modelleren** - de mediaan van
  wat diezelfde resterende dagen in eerdere maanden kostten. Zelfde elf maanden:

  ```
  gemiddelde absolute fout: 8%   mediaan 8%   afwijkingen naar beide kanten
  ```

  Geen curatie van reeksen nodig, en het hergebruikt `_totals_by_month` en `_median` uit
  punt 1. Op de echte data voor september: uitgaven EUR 1.400 nu -> EUR 3.900 verwacht,
  netto -EUR 1.400 nu -> -EUR 400 verwacht.

  UI: een derde regel per tegel, "verwacht EUR 3.900". Eén woord, geen zin - het herhaalt
  op vier tegels, dus het moet als kolomlabel lezen en niet als vier keer dezelfde
  uitleg; de methode zit in een tooltip.

  **Die tooltip was eerst het `title`-attribuut, en de eigenaar kon hem niet vinden.**
  Terecht: `title` geeft geen enkel teken dat hij bestaat, wacht anderhalve seconde,
  bestaat niet op een touchscreen, en negeert - zoals alle browser-chrome - het thema van
  de app. Precies dezelfde klasse fout als de grafiek-tooltip eerder. Vervangen door een
  eigen `Explain`, die opent op hover *en* op toetsenbordfocus, sluit met Escape, en in
  een portal met vaste positionering staat zodat hij op de meest rechtse tegel niet van
  het scherm loopt.

  **De trigger was eerst een stippellijn onder de tekst; op verzoek een klein (i)
  geworden**, en dat bleek de betere keuze om een reden die vooraf niet duidelijk was:
  een onderstreping verstoort de regel waar hij bij hoort en werkt daarom alleen bij
  lopende tekst. Een icoon staat *ernaast* en leest daardoor overal hetzelfde - naast een
  getal, naast een formulierlabel, naast een kolomkop. Dat maakte het pas app-breed
  bruikbaar.

  Meteen doorgevoerd waar uitleg op een **label of een getal** zat: het spaarrekening-
  vinkje en de kolomkop Beginstand (Rekeningen), het interne-overboekingenfilter
  (Transacties), en de ontbrekende-saldo-streep (Rapportage). Bewust *niet* op knoppen en
  menu-items: die zijn zelf al interactief en hebben een zichtbaar label, en een (i)
  ín een knop is een tweede klikdoel dat niets doet - daar blijft `title` prima.

  De uitleg bij Beginstand stond op elke rij opnieuw; die is naar de kolomkop verhuisd.
  Bij Spaarrekening bleef hij wel per rij staan, want dat is een besturingselement per
  rekening en daar hoort de uitleg naast te staan, niet erboven.

  **Uitlijning, na de melding dat de ene i te laag stond en de andere te hoog.** Gemeten
  in plaats van bijgeschat, en het bleken twee losse fouten:
  - *Verticaal.* `align-middle` zet het vak op de basislijn plus een halve x-hoogte,
    waardoor het icoon tegen 12px-tekst 1,3px te laag hing maar tegen 14px-tekst precies
    goed stond - vandaar het verschil per plek. Eerst geprobeerd het icoon in `em` te
    schalen; dat veranderde niets, want de oorzaak zit in `vertical-align`, niet in de
    maat. Zes waarden doorgemeten in de browser: `-0.15em` centreert exact, en omdat het
    een em is houdt dat bij elke tekstgrootte. In een flex-ouder wordt `vertical-align`
    genegeerd en centreert `items-center` het al, dus beide soorten context komen nu op
    hetzelfde punt uit. Nagemeten: 0px op alle tien de plekken.
  - *Horizontaal.* De marge hing aan `children`, dus de kale `<Explain text=… />` kreeg
    er geen - en die staat juist in kolomkoppen en naast vinkjes, waar hij tegen de tekst
    aan plakte (0px tegenover 4px elders). Marge nu onvoorwaardelijk. De twee
    vinkje-labels moesten daarvoor hun tekst en icoon in één element zetten, anders telde
    de flex-`gap` er nog eens bovenop.

  Zeven tests, waaronder een op toetsenbordfocus en een op de losse icoonvariant. Alleen *Budget over* kleurt op, en zegt dan
  "EUR 1.100 te kort" in plaats van een negatief getal achter het woord "over". Dat is de
  enige regel waar een schatting tot handelen zou moeten leiden, dus de enige die kleur
  verdient.

  Vier tests, waaronder een die vastlegt dat een uitschietermaand de projectie niet
  meesleept.

- **Punt 4 van 5: vast versus variabel** (2026-09-15). Ook hier eerst gemeten, en dat
  corrigeerde meteen een cijfer dat ik zelf eerder had genoemd.

  Mijn schatting van "88% vast" kwam uit extrapolatie per reeks
  (`average_amount x 30 / median_interval_days`) en telde fors dubbel. De eerlijke maat is
  **per transactie toewijzen**: hoort deze transactie bij een herkende reeks, gematcht
  zoals `recurring.transactions_for` matcht (eigen `match_key` plus bedragbereik), dan is
  hij vast. Uitkomst over de laatste twaalf maanden: **49%**, niet 88%.

  Wat het overtuigend maakt is niet het percentage maar de *spreiding*:

  ```
  vast:      EUR 1.500 - 1.900 per maand   (mediaan 1.700)
  variabel:  EUR 1.200 - 6.000 per maand   (mediaan 1.800)
  ```

  Je vaste lasten bewegen nauwelijks, je variabele uitgaven schieten alle kanten op. Dat
  is precies waarom het onderscheid nut heeft, en waarom de grafiek **gestapeld** is en
  niet naast elkaar: het punt is dat de vaste laag een vloer is waar de variabele laag
  bovenop zit, en dat die vloer vlak blijft terwijl de top piekt. Twee losse staven zouden
  juist dat verbergen.

  **Eerlijk over wat dit niet kan.** Een vaste last die de detector niet herkent telt als
  variabel, dus het vaste deel is een *ondergrens* - de goede richting om fout te zitten,
  want het beweert nooit dat je meer vastzit dan je doet. De kaart zegt er daarom bij
  hoeveel reeksen nog onbevestigd zijn (35 van de 49) en linkt naar Terugkerend. Dat
  koppelt dit punt aan het backlogitem over die bevestigronde: die maakt dit scherper.

  `GET /api/reports/fixed-variable`, volgt de datumkiezers van de pagina zoals de andere
  kaarten daar. Vijf tests, waaronder een die vastlegt dat een bedrag buiten het bereik
  van de reeks variabel is - zodat deze kaart en de Terugkerend-pagina niet uit elkaar
  kunnen lopen.

- **Terugkerende kosten kloppend gemaakt: vier fouten in dezelfde detector**
  (2026-09-15). Allemaal gevonden doordat de eigenaar twee vragen stelde - wat gebeurt
  er met een bevestigde reeks die niet meer actueel is, en wat met een bedrag dat elke
  maand afwijkt - en het antwoord in de code bleek slechter dan verwacht.

  1. **Een bevestiging bleef achter op een verouderde rij.** `series_key` bevat
     `int(mediaan van de bedragen)`. Schuift die mediaan door nieuwe data, dan ontstaat
     een nieuwe sleutel en dus een nieuwe rij - en omdat bevestigde rijen nooit worden
     opgeruimd, bleef de oude ernaast staan mét jouw vinkje, terwijl de actuele reeks
     onbevestigd was. In deze database twee keer: een zorgverzekeraar (bevestigd 6x naast
     een actuele 21x) en een telefoonprovider (5x naast 14x). Identiteit is nu tegenpartij + richting +
     overlappend bedragbereik in plaats van een sleutel die meeschuift; een verschoven
     rij wordt geadopteerd, en bestaande wezen worden bij de eerstvolgende detectie
     samengevoegd met hun levende helft.
  2. **Bij- en afschrijvingen zaten in dezelfde reeks.** Er werd gegroepeerd op
     tegenpartij en daarna geclusterd op de *absolute* waarde, dus een betaling van -130
     en een teruggave van +130 belandden in één reeks. Bij een energieleverancier telde een
     teruggave mee als vierde voorkomen van een maandlast van ongeveer hetzelfde bedrag - en
     drie is precies de ondergrens om te bestaan. Nu eerst splitsen op richting. De
     richting zit alleen in de sleutel van *credit*-reeksen, zodat bestaande debit-rijen
     hun sleutel en hun vinkje houden.
  3. **Een gestopte reeks werd eeuwig voorspeld.** `expected_on_or_after` rolt een
     verouderde datum vooruit op het eigen interval - terecht, anders verdwijnt het
     salaris uit "wat komt eraan" - maar zonder bovengrens. Een abonnement dat 598 dagen
     stillag kreeg gewoon een datum volgende week. Nu stopt het rollen na
     `MISSED_BEFORE_STOPPED = 3` gemiste beurten.
  4. **Een bevestigde reeks werd alsnog op het bedrag beoordeeld.** In de vast/variabel-
     kaart telt een bevestigde reeks nu op tegenpartij, ongeacht het bedrag. Anders valt
     een dynamisch energiecontract of een maand extra databundel uit zijn eigen reeks
     zodra de rekening beweegt. Onbevestigde reeksen worden nog wél op het bereik
     gematcht, want daar is dat bereik het enige bewijs dat die betalingen bij elkaar
     horen.

  Gemeten op de echte data, voor en na een detectieronde:

  ```
  reeksen              49 -> 47      (twee dubbelingen samengevoegd)
  bevestigd            14 -> 14      (geen enkele verloren, nu op de levende rij)
  overlappende dubbels  2 -> 0
  credit-reeksen        0 -> 3       (teruggaves staan nu apart)
  "Binnenkort verwacht" 5 van 7 dood -> 0 van 7
  ```

  Zeven tests. Twee ervan faalden eerst op mijn eigen rekenfouten (een mediaan die niet
  verschoof en een datum die ik verkeerd uitrekende), wat precies is waarom ze er staan.

  **Zichtbaar gemaakt, na de terechte opmerking dat je van dit alles niets zag.** Alle
  vier de fixes zaten in de backend; de Terugkerend-pagina zag er precies hetzelfde uit
  en gaf je geen enkel houvast over wat verouderd was.
  - De pagina toonde de *opgeslagen* `next_expected` terwijl het dashboard de
    doorgerolde gebruikte, dus die twee spraken elkaar tegen over een gestopte reeks.
    `RecurringOut` geeft nu `expected_on`, `is_stopped` en `days_silent` mee - berekend,
    want ze hangen alle drie van vandaag af en een opgeslagen waarde is de ochtend na de
    detectie al fout.
  - Een `Segmented` bovenaan met **Actief / Gestopt / Genegeerd**, hetzelfde patroon als
    op Transacties. Dat beantwoordt de vraag "wat moet er eventueel weg" met een tel:
    29 / 18 / 0.
  - Per rij: een rode badge *Gestopt*, "470 dagen stil" onder de laatste datum, en
    "niet meer" in de kolom Verwacht in plaats van een datum die nooit komt. Plus een
    badge *Inkomsten* voor de credit-reeksen uit fix 2, zodat teruggaves zich niet meer
    voordoen als kosten.
  - En een fout die hierdoor pas opviel: **"Maandelijks terugkerend" telde gestopte
    reeksen gewoon mee.** Dat stond EUR 800 te hoog (EUR 2.300 in plaats van
    EUR 1.500).

- **Punt 5 van 5: mediaan in plaats van gemiddelde** (2026-09-15). Uitgezocht, en het
  antwoord is dat er **niets meer te doen viel** - het waardevolle deel zat al in de
  punten 1 tot en met 4, en het overgebleven deel houdt geen stand bij meten.

  Het bewijs waarmee ik dit punt voorstelde ging over *maandcijfers*: gemiddeld netto
  over 20 maanden -EUR 200 tegenover een mediaan van +EUR 250, waarbij twee uitschieters
  (elk rond -EUR 10.000) het gemiddelde ruim EUR 400 omlaag
  trekken en het teken omdraaien. Dat is inmiddels overal met `_median` opgelost: de
  vergelijkingsbasis en de projectie op het Overzicht, de buffer en de spaarquote, en de
  vast/variabel-verdeling.

  Wat overbleef was `RecurringSeries.average_amount` - het bedrag per reeks, dat het
  maandtotaal op Terugkerend en "Binnenkort verwacht" voedt. Daar eerst gemeten wat een
  mediaan zou veranderen, over alle 47 reeksen:

  ```
  mediaan van het verschil gemiddelde-vs-mediaan:  0,9%
  90e percentiel:                                  3,3%
  maximum:                                         4,1%
  reeksen met meer dan 5% verschil:                0
  ```

  Dat is geen toeval maar een gevolg van het ontwerp: `amount_clusters` houdt de
  spreiding binnen een reeks onder 20% en `analyse` verwerpt alles boven 40%, dus
  gemiddelde en mediaan *kunnen* daar niet ver uit elkaar lopen. Een migratie, een extra
  kolom, aanpassingen in de back-up, de API en drie schermen - voor maximaal 4% op een
  bedrag dat toch al een schatting is.

  De overige delingen in de codebase zijn nagelopen en zijn verhoudingen, geen
  gemiddelden van bedragen: `purity` in de categorisatie en `regularity` in de detector.

  Bewust niet gedaan dus, met de meting erbij zodat het niet opnieuw wordt voorgesteld.

- **Budget-pagina telde spaaroverboekingen dubbel** (2026-09-15). Melding: "er staat
  bijna 9.000 bij Te categoriseren terwijl alles een categorie heeft". Klopte, en het
  was geen verwarrend label maar een dubbeltelling - tot op de cent:

  ```
  "Te categoriseren"           inkomsten EUR  8.000,00   uitgaven EUR  8.750,00
  transfers op spaarrekeningen inkomsten EUR  8.000,00   uitgaven EUR  8.750,00
  werkelijk ongecategoriseerd  0 transacties
  ```

  Dezelfde 49 rijen stonden óók onder Sparen (-EUR 750,00 over 2026, wat exact het saldo
  van die twee is).

  Oorzaak was een regel die ik eerder deze sessie zelf toevoegde. Voor de
  spaarrekening-markering maakte `_base_filters` een uitzondering: een interne
  overboeking op een spaarrekening wordt niet weggefilterd omdat hij geen categorie
  heeft, want de rekening zegt al wat hij betekent - en `spend_matrix` wijst die rijen
  aan Sparen toe. Maar `_uncategorised_by_month` kijkt kaal naar `category_id IS NULL` en
  paste die toewijzing niet toe, dus kwamen ze er langs beide wegen door.

  Opgelost met `exclude_savings=True` op dat ene filter. Twee tests: een
  spaaroverboeking hoort alleen onder Sparen, en een écht ongecategoriseerde transactie
  op een gewone rekening moet nog steeds gewoon verschijnen - de uitzondering is bewust
  beperkt tot spaarrekeningen en geen algemeen stilzwijgen.

  Les die hier tweemaal opgaat: een uitzondering in een gedeeld filter moet nagelopen
  worden bij *elke* consument van dat filter, niet alleen bij degene waarvoor hij bedacht
  is.

- **Sparen zat verstopt in de uitgaven op de Budget-pagina** (2026-09-15). Kwam boven
  water door de vraag "wat berekent Verschil nu precies". Antwoord: begroot min
  werkelijk - maar "werkelijk" was *alles wat geen inkomen is*, en dat vouwde sparen,
  beleggen en lenen mee in het uitgavencijfer, met omgekeerd teken (`directional` telt
  geld naar een pot positief en eruit negatief).

  Het effect was niet klein:

  ```
                       was           nu
  2026  begroot        32.000,00     30.000,00   (EUR 2.000 stond begroot op Beleggen)
        werkelijk      30.500,00     31.000,00
        verschil       +1.500,00     -1.000,00   van "onder budget" naar "over budget"
  2025  sparen apart           -    -10.000,00
  ```

  Twee dingen waren fout tegelijk. Het cijfer *bevatte* sparen, en het werd vergeleken
  met een budget dat alleen op uitgavecategorieën stond - dus de twee kanten waren nooit
  dezelfde soort getal.

  `_year_totals` splitst nu per soort: uitgaven, sparen en inkomen elk apart, met een
  eigen begroot en werkelijk. `net` behoudt exact zijn oude waarde (inkomen min alles wat
  geen inkomen is), nu opgebouwd uit de twee helften. De voetregel in de tabel, die
  "Totaal uitgaven" heet, telde ook spaarrijen mee en doet dat niet meer.

  UI: vijf tegels in plaats van vier, waarvan de eerste drie één verhaal vormen (begroot,
  werkelijk, verschil) en Sparen en Inkomsten ernaast staan als context. Elke tegel kreeg
  een regel eronder die zegt waarover hij gaat, en Sparen een uitleg-icoon met waarom het
  niet als uitgave telt.

  Drie tests, waaronder een die vastlegt dat `net` niet van betekenis verandert.

  **Uitleg-iconen erbij, selectief.** Vier op de hele pagina, alleen waar het gedrag niet
  uit het scherm valt af te lezen - de rest is al verklaard of spreekt voor zich:
  - *Begroot*: dat een cel voorrang heeft op het standaard maandbudget van de categorie,
    en dat een lege cel "geen budget" betekent terwijl een 0 "hier mag niets heen"
    betekent. Dat onderscheid staat al jaren in een codecomment maar nergens op het
    scherm.
  - *Kopieer <jaar>*: dat `overwrite` op False staat, dus dat wat je al had ingevuld
    blijft staan en alleen lege maanden worden aangevuld - je kunt het veilig nog eens
    doen.
  - *Sparen*: waarom het niet als uitgave telt.
  - De rij *Te categoriseren*: wat er wel en niet in valt, inclusief dat
    spaarrekeningen er sinds de dubbeltellingsfix buiten blijven.

  Bewust géén icoon bij de kleuren in de tabel: daar staat al een legenda onder, en twee
  uitleggen van hetzelfde is erger dan één.

- **Uitleg-pagina herbouwd** (2026-09-16). Aanleiding: te veel tekst, vlakke navigatie,
  geen beeld, en 46 em-dashes die de pagina lieten klinken alsof een machine hem had
  geschreven.

  ```
  zichtbare woorden   3.766 -> 1.517
  em-dashes              46 -> 0
  screenshots             0 -> 12
  inklapbare details      0 -> 17
  ```

  De tekst is niet weggegooid maar **opgevouwen**: elke sectie heeft nu een korte lead en
  bergt de diepte in `<details>`-blokken. Native details/summary, dus het werkt zonder
  script en blijft doorzoekbaar.

  **Navigatie**: vier groepen (Aan de slag, Dagelijks, Inzicht, Beheer) met dezelfde
  iconen als de navigatiebalk, zodat je een sectie herkent voordat je de naam leest. Elke
  groep heeft een eigen tint die terugkomt op de koppen binnen die groep - dat is
  wegwijzing, geen versiering: de kleur achter een icoon zegt waar je bent. Bewust weg van
  het rood en groen van de app, want die betekenen overal elders "over budget" en "binnen
  budget".

  **Screenshots uit de eigen demo.** Een wegwerp-instantie met `DEMO_MODE=true` op een
  eigen database (`budget_demoshots`), zodat er geen echte bedragen op de plaatjes staan.
  Daarna container en database weer weg. Twee sets, licht en donker, gewisseld met
  dezelfde drie-staten-CSS als de thematokens; omdat een `display: none` beeld nooit in
  beeld komt, haalt `loading="lazy"` de verborgen set ook nooit op - gemeten: 0 donkere
  bestanden in licht thema en omgekeerd.

  Drie dingen die pas bij het nakijken bleken, en alle drie op de schermafdruk zichtbaar:
  - Twee screenshots waren **afgekapt** omdat de kaart onder de vouw lag; `page.screenshot`
    met een clip knipt buiten de viewport weg. `locator.screenshot()` scrollt zelf.
  - Zonder `width`/`height` op een lazy beeld verspringt de pagina bij elk beeld dat
    binnenkomt. Nu staan de echte pixelmaten erop.
  - `w-full` blies een strookje van 228px op tot de volle kolombreedte. Nu een
    `maxWidth` op de eigen breedte, zodat niets meer wordt opgeschaald.

  En een die alleen met echte data zichtbaar werd: het AI-screenshot toonde twee tabs in
  plaats van drie, omdat de demo geen API-sleutel had en de functie zichzelf dan verbergt.
  Opgelost met een placeholder-sleutel op de wegwerp-instantie; het generate-endpoint
  geeft in demomodus sowieso 403, dus er kan niets gekost worden.

  Ook nog: `/uitleg#intern` scrollde niet. De hash is al verwerkt voordat deze pagina
  iets heeft gerenderd om naartoe te scrollen, dus dat gebeurt nu in een effect.

- **Navigeren binnen de Uitleg-pagina** (2026-09-16). Vraag was "een knop terug naar het
  menu"; een lijstje *naar boven* is voor een pagina van 6.500px de zwakke oplossing,
  want dan moet je elke keer heen en terug. Een index die gewoon blijft staan lost het
  op zonder dat je hem hoeft te halen.

  - **Plakkende zijbalk vanaf `lg`**, met de sectie waar je bent gemarkeerd. Dat "waar
    ben ik" is op deze lengte net zo waardevol als het springen zelf.
  - **De kaart-index aan de kop is nu `lg:hidden`.** Op een breed scherm zou je anders
    twee keer dezelfde lijst zien; op een smal scherm is er geen ruimte voor een zijbalk
    en zijn die kaarten juist het menu.
  - **Zwevende knop "Naar het menu"** alleen op smal, en pas na 700px scrollen: daar is
    geen zijbalk om op terug te vallen.

  De actieve sectie komt van een `IntersectionObserver` met `rootMargin:
  "-80px 0px -70% 0px"`. Bewust een band vlak onder de header in plaats van het hele
  scherm: op deze lengte staan er meerdere secties tegelijk in beeld, en wat je *leest*
  is wat net onder de balk staat, niet wat de meeste pixels vult.

  Nagemeten: markering volgt bij drie verschillende secties, zijbalk blijft `sticky` op
  y = 80, en bij een viewport van 620px scrollt de zijbalk zelf zodat het laatste item
  bereikbaar blijft.

- **Themaschakelaar in de balk en vloeiend scrollen** (2026-09-16).

  De schakelaar is één knop die systeem, licht en donker rondgaat, niet een menu:
  van thema wisselen doe je op een opwelling omdat de kamer donkerder wordt, en twee
  klikken is dan beter dan iets openklappen. Het icoon toont de modus waar je *in* zit,
  zodat "systeem" een zichtbare stand is in plaats van verstopt achter het licht of
  donker waar het toevallig op uitkomt. De keuze staat al in localStorage via de
  bestaande Theme-context, dus hij overleeft herladen.

  Vloeiend scrollen zit in `index.css` in plaats van in de aanroepen, zodat zowel een
  ankerklik als `element.scrollIntoView()` het oppakt zonder dat de code zich herhaalt.
  Achter `prefers-reduced-motion: no-preference`: voor wie beweging heeft uitgezet is een
  glijdende pagina precies wat ze hebben uitgezet.

  Daarbij één ding rechtgezet dat ik zelf introduceerde: `scroll-padding-top` op het
  document *plus* `scroll-mt-24` op elke sectie stapelt tot een gat van bijna twee
  headers. De klasse op de secties is weg; de padding op het document geldt nu app-breed.
  Gemeten na afloop van de animatie: koppen landen op y = 80, precies de 56px balk plus
  wat lucht. De laatste sectie landt lager, maar dat is de pagina die ophoudt: gemeten
  scrollpositie 6579 van maximaal 6579.

- **Drie fouten in de nieuwe Uitleg-pagina** (2026-09-16), alle drie gemeld na het
  gebruiken en alle drie van mijzelf.

  1. **Een streep onder elk laatste "Meer hierover"-blok.** Gemeten: de afstand van dat
     blok tot de streep van de volgende sectie was **0px**, dus de onderrand van het blok
     en de sectiestreep plakten op elkaar. Oorzaak: ik zette `space-y-8` op `Card`, maar
     `Card` geeft zijn `className` aan de buitenste `<section>` terwijl de kinderen in een
     eigen gevulde `div` zitten. Die space-y scheidde dus de kaartkop van de kaartinhoud
     en verder niets. Nu een eigen `div` om de secties: 32px overal.
  2. **De hash liep niet mee met het scrollen**, dus verversen bracht je terug naar de
     sectie waar je ooit naartoe was gesprongen. `useActiveSection` schrijft hem nu bij,
     met `replaceState`: dit is geen nieuwe plek waar je naartoe ging en het hoort de
     terugknop niet te vullen met elke sectie waar je langs scrolde. Nagemeten: historie
     blijft op 2 items staan terwijl de hash meeloopt.
  3. **Na het springen bleef een reepje van de vorige sectie in beeld.**
     `scroll-padding-top` stond op 5rem terwijl de balk 3.5rem is; die 24px verschil vulde
     zich met de staart van waar je vandaan kwam. Op een pagina waar elke sectie met een
     streep begint leest dat als verkeerd geland. Nu exact de hoogte van de balk, en de
     lucht komt uit de eigen `pt-8` van de sectie. Gemeten: sectiestreep op y=56, balk
     eindigt op y=57.

- **Van uitleg naar het scherm en weer terug** (2026-09-16). Elke sectie kreeg een knop
  **Openen** naar het onderdeel dat hij beschrijft (13 stuks), en wie zo'n knop gebruikt
  krijgt linksonder een balkje dat de weg terugwijst naar precies die sectie.

  **Bewust niet via het bestaande toast-systeem**, hoewel dat `duration: 0` kent. Toasts
  leven in React-state en zijn bedoeld om gelezen en vergeten te worden; dit moet een
  verversing overleven en blijven staan tot je hem volgt of wegklikt. Dat is een ander
  soort ding: een weg terug, geen melding. Vandaar `sessionStorage`, dat precies zo lang
  meegaat als het tabblad. Het toast-systeem biedt bovendien geen manier om van buitenaf
  een melding te sluiten, wat hier juist nodig is: aankomen op de uitleg ruimt hem op.

  Het balkje staat **linksonder** en toasts komen rechtsonder op, zodat ze elkaar niet
  overlappen. Een schrijfactie in hetzelfde tabblad geeft geen `storage`-event, dus er
  gaat een eigen event overheen om het balkje bij te werken.

  De hele route nagelopen: klikken opent het scherm en toont het balkje, het overleeft
  navigeren binnen de app én een harde verversing, terugklikken landt op `/uitleg#budget`
  met de sectie op y=56, en daarna is het balkje weg. Het kruisje ruimt het ook op, ook
  na verversen.

- **Elke pagina opende waar de vorige ophield** (2026-09-16). Gemeld als "de link naar
  Rapportage opent helemaal onderaan", maar bij het meten bleek het niet aan die link te
  liggen: een single-page app houdt de scrollpositie vast over een routewissel heen, en
  dat gebeurde overal. Vanaf een lange transactielijst op y=1500 naar Rapportage klikken
  in de **navigatiebalk** landde net zo goed op y=1050.

  Het viel alleen op bij de nieuwe Openen-knoppen omdat je daar van een pagina van 6.500px
  vertrekt. Waar je uitkwam hing af van hoe snel de nieuwe pagina hoog genoeg werd: bij
  Budget klemde de browser naar 0 omdat de tabel nog laadde, bij Rapportage bleef je op
  het maximum van 2.330 hangen.

  Opgelost in `Layout` in plaats van bij de links, want daar hoort het: één
  `ScrollToTop` op routewissel. Met `behavior: "instant"`, want de stylesheet vraagt om
  vloeiend scrollen en dat is goed binnen een pagina maar fout hier - een nieuwe pagina
  hoort al bovenaan te staan, niet ernaartoe te glijden. Een hash wordt met rust gelaten:
  dat is iemand die op een sectie mikt.

  Nagemeten: vier Openen-knoppen en de navigatiebalk landen alle op y=0, en
  `/uitleg#intern` plus de zijbalklinks doen het onveranderd.

- **Een "?"-knop per pagina, in plaats van heen-en-weer naar de Uitleg-pagina**
  (2026-09-17). De vorige ronde loste de terugweg op (`HelpReturn`); dit lost de héénweg
  op - voor een snel "hoe zat dit ook alweer" is zelfs een vlotte navigatie nog twee
  paginawissels voor één zin geheugensteun.

  **De grote ingreep zat in de architectuur, niet in de knop.** De 14 secties van de
  Uitleg-pagina stonden als JSX rechtstreeks in `pages/Help.tsx`. Om de tekst niet
  tweemaal te moeten onderhouden is die inhoud verhuisd naar `content/help.tsx`: een
  `HELP_TOPICS`-lijst met per onderwerp `lead` + `body` (paragrafen en "Meer
  hierover"-blokken als getypeerde `HelpBlock[]`), losgekoppeld van hoe hij getoond
  wordt. Zowel de volledige pagina als het nieuwe paneel lezen nu uit exact dezelfde
  bron - een wijziging in de tekst kan niet meer op één plek belanden en de andere
  vergeten.

  **Screenshots bleven bewust lokaal in `pages/Help.tsx`**, niet in de gedeelde
  inhoud: een paneel bedoeld voor een snelle blik terwijl je al naar het echte scherm
  kijkt heeft niets aan een foto ervan. `PageHelp.tsx` heeft domweg geen `<img>`-tag,
  dus er wordt nooit een screenshot opgehaald door het paneel te openen - geverifieerd
  door de netwerkrequests te tellen (0 `.webp`-requests na openen). Eerste versie van
  die redenering in de code was onjuist ("het module-graph van de popover bevat ze
  niet") - de app splitst helemaal geen code per pagina, alle paginas zitten al in één
  bundel. De echte, geverifieerde reden staat er nu: geen `<img>`, dus geen fetch,
  ongeacht bundling.

  **Dertien pagina's kregen de knop**, met per pagina de onderwerpen die er wonen -
  Transacties bijvoorbeeld bestrijkt categoriseren, interne overboekingen én
  AI-suggesties in één paneel, want een paginakop is niet de plek voor drie bijna
  identieke vraagtekens. Elk paneel eindigt met "Volledige uitleg, met screenshots →",
  die dezelfde `rememberHelp` gebruikt als de bestaande terugkeer-balk - twee sessies
  werk die naadloos op elkaar aansluiten zonder dat er iets nieuws voor gebouwd hoefde
  te worden.

  Positionering en sluitgedrag volgen het bestaande `Select`-patroon (eigen
  trigger/panel-refs in plaats van `useDismiss`, want die laatste kijkt niet in een
  portal): Escape, klik buiten het paneel, en een routewissel sluiten het allemaal.
  Nagemeten op alle tien pagina's: knop aanwezig, juiste tekst, paneel altijd binnen het
  scherm - ook op 390px. Zeven nieuwe tests op `PageHelp`, waaronder een die vastlegt
  dat een niet-bestaand onderwerp-id niets rendert in plaats van een lege knop te tonen.

- **De "?"-knop verhuisd: van inline naast elke titel naar één vaste knop rechtsonder**
  (2026-09-17). Vervolg op het vorige punt, op verzoek van de eigenaar - een vaste plek
  is voorspelbaarder dan een knop die op elke pagina ergens anders naast een titel
  zweeft (Dashboard's titel is dynamisch, Budget en Transacties hebben er een
  toolbar naast, Rapportage niet).

  Dit vereenvoudigde de component meer dan verwacht. De vorige versie berekende zijn
  positie met `getBoundingClientRect()` op de trigger-knop plus scroll-/resize-listeners,
  omdat die knop overal anders stond. Nu de knop zelf `position: fixed` is en dus nooit
  beweegt, kan het paneel er statisch relatief aan gepositioneerd worden - geen
  meetlogica meer nodig. De onderwerp-toewijzing verhuisde van een `topics`-prop op tien
  losse pagina's naar één `ROUTE_TOPICS`-tabel op pad, gelezen door één `<PageHelp />`
  die net als `HelpReturn` en `ThemeToggle` eenmalig in `Layout` hangt.

  **De botsing met toasts, die ik van tevoren had genoemd, bleek bij het eerste keer
  meten meteen te kloppen.** Mijn eerste plaatsing (`bottom-20`, 80px) overlapte een
  losse toast met 4px - te krap geschat. Verhoogd naar `bottom-24` (96px): een enkele
  toast (gemeten bereik ~16-84px vanaf de vloer) past er nu onder. Een **tweede**
  gestapelde toast klimt er alsnog doorheen, gemeten en bevestigd, niet opgelost - dat
  is precies het brede coördinatievraagstuk (waar staat wat, wie wint bij een botsing)
  dat de eigenaar voor een apart overleg heeft aangehouden.

  Op alle tien pagina's met een onderwerp nagemeten: de knop staat exact op dezelfde
  x/y, elke keer. Op `/regels`, `/categorieen` en `/uitleg` verschijnt hij niet - de
  eerste twee hebben nog geen sectie, en `/uitleg` is al de volledige uitleg zelf.
  Zeven tests aangepast van een `topics`-prop naar `MemoryRouter`-paden.

- **De "?"-knop terug de echte hoek in, en de volledige botsingskaart gemeten**
  (2026-09-17). "Een stuk naar boven" oogde raar, terecht - terug naar `bottom-4
  right-4`, exact de hoek van Toast.tsx. Daarmee ligt de botsing weer open, dus eerst
  gemeten in plaats van er nogmaals een slag naar te slaan:

  ```
  DESKTOP (>=640px)
    Toast        bottom-4 right-4   z-100   stapelt omhoog
    HelpReturn   bottom-4 left-4    z-90    -- geen botsing, tegenoverliggende hoek
    PageHelp     bottom-4 right-4   z-40    -- BOTST met Toast, zelfde hoek

  MOBIEL (<640px)
    Toast        inset-x-0 bottom-4         -- volle breedte
    HelpReturn   inset-x-0 bottom-4         -- ook volle breedte op mobiel
    PageHelp     bottom-4 right-4

    Gemeten met alle drie tegelijk actief: Toast x HelpReturn botst, Toast x PageHelp
    botst. HelpReturn x PageHelp botst *niet*, maar bij toeval (243px brede banner op
    73px, knop begint bij 330px op een 390px scherm) - geen ontwerp, gewoon net genoeg
    ruimte over.
  ```

  De hoofdoorzaak op mobiel is één regel: Toast gaat daar `inset-x-0` (volle breedte),
  dus wat er verder ook aan de onderkant staat, het ligt eronder of erboven. Op desktop
  is het simpeler: PageHelp deelt gewoonweg dezelfde hoek als Toast.

  Voorstel aan de eigenaar (nog niet gebouwd, staat open voor het volgende overleg):
  rechts wordt de hoek voor **tijdelijke** meldingen (alleen Toast), links voor
  **blijvende** chrome (HelpReturn + de PageHelp-knop, gestapeld zoals Toast dat nu al
  met zichzelf doet). Op mobiel stopt Toast met volle breedte innemen en krijgt
  hetzelfde rechts-verankerde gedrag als op desktop - dat is de wijziging die de
  meeste van de gemeten botsingen in één keer wegneemt.

- **De hoeksplitsing gebouwd: rechts tijdelijk, links blijvend** (2026-09-17). Zoals
  voorgesteld: `Toast.tsx` verankert nu op elke breedte rechts (geen `inset-x-0`/
  gecentreerd meer op mobiel), en `HelpReturn` + `PageHelp` delen één gedeelde,
  `flex-col-reverse` stapel linksonder in `Layout.tsx` in plaats van elk hun eigen
  `fixed`-rechthoek te claimen. Eerste DOM-kind zit het dichtst bij de echte hoek; wat
  er later bij komt (de knop, dan het paneel erboven als het openstaat) stapelt
  omhoog - dezelfde garantie die Toast.tsx al voor zijn eigen stapel gebruikt.

  Op desktop volledig opgelost, nagemeten: de knop staat weer links, geen overlap meer
  met een toast na een echte actie.

  **Op telefoonbreedte klopt mijn eigen voorspelling van hiervoor niet.** Ik zei dat
  "rechts verankeren op elke breedte" de meeste botsingen zou wegnemen. Nagemeten op
  vijf breedtes:

  ```
  390px  toast x 16-374   knop x 16-60    BOTST
  430px  toast x 30-414   knop x 16-60    BOTST
  600px  toast x 200-584  knop x 16-60    vrij
  700px  toast x 300-684  knop x 16-60    vrij
  768px  toast x 368-752  knop x 16-60    vrij
  ```

  Oorzaak: de breedte van een toast is begrensd op `min(24rem, 100vw - 2rem)`. Onder
  ongeveer 416px (24rem + 2rem) wint die tweede term, en dan is de toast - rechts
  verankerd of niet - nog steeds vrijwel schermbreed met 16px marge aan beide kanten.
  Op een gewoon telefoonscherm (360-430px, de meerderheid van mobiel gebruik) is
  "rechts verankeren" dus wiskundig identiek aan het oude "gecentreerd, volle
  breedte" - dezelfde rechthoek, alleen anders beargumenteerd. Erger nog: de
  HelpReturn-banner (243px breed) en een toast (358px op dit formaat) samen zijn
  601px - dat past linksom of rechtsom niet naast elkaar op een scherm van 390px, hoe
  je ook verankert.

  Dus: rechts-verankering was nodig maar niet voldoende. Voorstel voor de volgende
  stap, nog niet gebouwd: onder de `sm`-grens (640px, dezelfde grens die de rest van de
  app al voor mobiel/desktop gebruikt) verschijnt een toast **bovenaan** het scherm in
  plaats van onderaan - een bestaand, vertrouwd patroon op mobiel - zodat hij de
  onderrand daar niet meer met wat dan ook hoeft te delen. Boven de grens blijft hij
  rechtsonder, waar nu bewezen geen botsing meer is.

- **Toast bovenaan op mobiel gebouwd** (2026-09-17) - de hierboven voorgestelde stap
  uitgevoerd. `index.css`: nieuwe `toast-in-top`/`toast-out-top` keyframes (spiegel van
  `toast-in`/`toast-out`, maar vanaf/naar boven i.p.v. onder) en een
  `@media (max-width: 639px)` blok dat `.toast-enter`/`.toast-leave` daarnaar
  omschakelt. Onderweg een eigen fout gevonden en gecorrigeerd: dat media-blok stond
  eerst *vóór* de basisregels `.toast-enter`/`.toast-leave` in het bestand - bij gelijke
  specificiteit wint de latere regel in broncode-volgorde, dus de override deed niets,
  ongeacht schermbreedte. Pas na het verplaatsen van het blok naar ná de basisregels
  werkte de override echt.

  `Toast.tsx`: de container is nu een responsieve knip op dezelfde `sm`-grens (640px)
  als de rest van de app - `top-16` (net onder de sticky header), gecentreerd, volle
  breedte met marge onder de grens; `right-4 bottom-4`, vaste `24rem`-breedte erboven.
  Item-breedte van de vaste `min(24rem, 100vw-2rem)`-berekening naar `w-full sm:w-96` -
  de breedte volgt nu de container in plaats van zelf nog een keer de viewport te
  meten.

  Geverifieerd met Playwright (systeem-Chrome, echte sessie-cookie, een echte melding
  getriggerd door "Opslaan" op AI-instellingen te klikken met ongewijzigde velden - een
  no-op PATCH die niets aan de instellingen verandert):

  ```
  MOBIEL 390x800, HelpReturn-banner + PageHelp-knop beide actief (worst case)
    header    y 0-57
    toast     x 16-374   y 64-116   (direct onder de header, geen overlap)
    knop      x 16-60    y 674-718
    banner    x 73-205   y 738-755
    -> geen enkele overlap tussen toast en de linksonder-stapel

  DESKTOP 1280x800, zelfde worst case
    toast     rechterrand/onderrand op 16px van de viewportrand (ongewijzigd)
    knop + banner nog steeds linksonder, geen overlap

  prefers-reduced-motion: reduce (mobiel)
    computed animation-name op de melding: "none"
  ```

  Alle drie de scenario's (mobiel top-anchored zonder botsing, desktop ongewijzigd
  rechtsonder, reduced-motion nog steeds uitgeschakeld) kloppen. Hiermee is de hele
  hoek-herindeling uit deze sessie afgerond: rechtsonder is nu uitsluitend voor
  tijdelijke meldingen (Toast), linksonder uitsluitend voor blijvende chrome
  (HelpReturn + PageHelp), en op telefoonbreedte - waar die twee sowieso niet naast
  elkaar pasten - deelt Toast de onderrand niet meer, want hij staat er niet meer.

- **Nóg één botsing gevonden bij het navragen "is er nog een pagina die we onder ogen
  moeten nemen"** (2026-09-17) - de Uitleg-pagina zelf. Die heeft een eigen zwevende
  "Naar het menu"-knop (`ToTop` in `Help.tsx`, `bottom-5 right-5`, `lg:hidden` - dus
  zichtbaar tot 1024px breed), die niet in de eerdere botsingsinventaris zat omdat die
  alleen Toast tegen HelpReturn/PageHelp mat. Tussen 640px (waar Toast weer rechtsonder
  gaat staan) en 1024px (waar deze knop verdwijnt) delen ze dezelfde hoek. Gemeten met
  een echte toast (Opslaan op AI-instellingen, ongewijzigd, dus een onschadelijke no-op)
  die via een SPA-navigatie - niet een page reload, anders verdwijnt de React-state
  eronder - meeverhuist naar /uitleg:
  ```
  700px   toast x 300-684   knop x 525-680   BOTSTE
  800px   toast x 400-784   knop x 625-780   BOTSTE
  1000px  toast x 600-984   knop x 825-980   BOTSTE
  1023px  toast x 623-1007  knop x 848-1003  BOTSTE
  ```
  Fix: de knop naar `bottom-5 left-5`. HelpReturn en PageHelp geven op `/uitleg` toch al
  `return null`, dus die hoek is daar sowieso vrij - geen nieuwe botsing erbij, alleen de
  oude weg. Zelfde vier breedtes opnieuw gemeten na de wijziging: geen overlap meer.

- **Nieuwe pagina "API"** (2026-09-17), op verzoek: dynamische, testbare
  API-documentatie in de app zelf. FastAPI genereert al een volledige Swagger UI op
  `/docs`, direct uit dezelfde route-definities die de app ook echt draait - niets
  hiervan is een tweede, los bijgehouden overzicht dat kan gaan afwijken. Nieuw is
  alleen de inbedding: `pages/ApiDocs.tsx` toont `/docs` in een iframe binnen de
  vertrouwde paginachrome, bereikbaar via **Instellingen → API** (icoon toegevoegd,
  `IconCode`).

  Omdat het iframe same-origin is (`/docs` op hetzelfde `:8000`), gaat de bestaande
  `bt_session`-cookie automatisch mee - "Try it out" werkt dus meteen met je eigen
  sessie, geen aparte API-sleutel of tweede login nodig. Geverifieerd met Playwright:
  op `/api` daadwerkelijk `GET /api/auth/me` uitgevoerd via de "Try it out"-knop in de
  ingebedde Swagger UI, en het echte, live antwoord gelezen (niet het statische
  schema-voorbeeld eronder, dat toont altijd placeholder-waarden) -
  `{"id": 1, "username": "admin", ...}`, status 200. Dat bevestigt dat er geen aparte
  auth-laag nodig was: de sessie werkt hier hetzelfde als overal elders in de app.

  Bewuste keuze: geen `Card` voor de omlijsting, want die legt zijn padding op een
  binnenste `<div>` waar `className` niet bij kan (zie de eerdere `bg-canvas`-noot in
  `ui.tsx`) - dat had een lelijke 16px rand rond het iframe gelaten. In plaats daarvan
  een losse `border`/`rounded-xl`-wrapper zodat het iframe de kaart volledig vult.
  Mobiel (390px) gecontroleerd: geen zijwaarts scrollen, geen consolefouten.

- **Regels-pagina ombouw: echte oorzaak van de ruis gefixt, niet alleen de UI**
  (2026-09-22). Aanleiding: "de Regels-pagina is niet overzichtelijk, UX is vreselijk."
  Onderzoek wees uit dat het probleem dieper zat dan styling - het al gedocumenteerde
  "213 voorstellen, 0 actieve regels"-issue (zie boven, nu opgelost) kwam voort uit een
  rekenfout in `backend/app/services/categorization.py`: `occurrences`/`purity` werden
  berekend op de *merchant-groep* (`merchant_group_key`) die een patroon opleverde, niet
  op wat dat patroon écht matcht als `RuleEngine`-predicaat. Voor een grove
  `description`-`startswith`-fallback (zoals `echt`, een plaatsnaam-fragment uit
  ASN-pin-omschrijvingen) kan dat sterk uiteenlopen - `/api/rules/preview` berekende het
  al wel goed voor het handmatige "Nieuwe regel"-formulier, maar dat mechanisme werd
  nooit voor voorstellen gebruikt.

  Gemeten op de echte, live database (nadat de dev-containers - die al dagen gepauzeerd
  bleken - weer aanstonden):
  ```
  vóór:  250 openstaande voorstellen, 0 actieve regels
  na:    25 openstaande voorstellen (225 automatisch afgewezen op de gecorrigeerde,
         echte match-drempel: <3 treffers of <75% zuiverheid)
  geen duplicate (veld, patroon, categorie)-triples meer over
  ```
  Zeven varianten van hetzelfde `echt`-voorstel stonden open, met een échte zuiverheid
  tussen 1% en 27% (110 treffers, waarvan er 100+ een andere categorie hadden) - allemaal
  correct verworpen door de nieuwe drempel.

  Root cause van de duplicaten: de twee code paths die voorstellen aanmaken
  (`derive_suggestions`/`suggestion_from_correction`) hadden elk hun eigen, niet
  identieke dedup-check - de eerste vergeleek `pattern.lower()`, de tweede `pattern`
  hoofdlettergevoelig. Beide vergelijken nu hetzelfde `(match_field, pattern.lower(),
  category_id)`. `suggestion_from_correction` hardcodeerde bovendien altijd `purity=1`
  (nooit herberekend) en kreeg dezelfde drempel als `derive_suggestions`: een op zichzelf
  staande correctie zonder verdere steun levert nu terecht geen voorstel meer op - dat
  bleek zelf een grote bron van de 71% "matcht precies één transactie"-ruis.

  Frontend (`frontend/src/pages/Rules.tsx`): "Overnemen" is geen kale `primary`-knop
  meer in een tabelrij (schond de knopvariant-conventie in `ui.tsx`) maar een
  `ghost`-knop "Bekijken" die een impact-preview-dialoog opent - dezelfde
  `/api/rules/preview`-aanroep die het handmatige regelformulier al gebruikte, nu ook
  hier, met een duidelijke waarschuwing als een deel van de treffers al een andere
  categorie heeft. Na accepteren: een undo-toast (hergebruikt
  `POST /api/transactions/bulk-restore`, dezelfde `previous`-aanpak als bulk-categorise
  op Transacties). Filter/zoek toegevoegd op de Regels-kaart. De pagina gebruikte
  voorheen als enige van de drie onderzochte pagina's geen `useToast` - nu consistent:
  recategorise-resultaat, fouten bij accepteren/afwijzen/aan-uitzetten zijn niet langer
  stil.

  Bewust buiten scope gehouden (bevestigd met de gebruiker): geen multi-select
  bulk-accepteren - na de fix worden voorstellen schaars genoeg dat één-voor-één met een
  preview de juiste maat is. "Inbox groeperen op tegenpartij" (het gerelateerde
  Middel-item hierboven) blijft een apart vervolgstuk op de Transacties-pagina.

  Nieuwe regressietest (`test_a_pattern_broader_than_its_own_group_is_rejected`)
  reproduceert het exacte `echt`-scenario: een groep van 3 met 100% groep-zuiverheid
  waarvan het afgeleide patroon in werkelijkheid 8 transacties raakt met 37,5%
  zuiverheid - zou onder de oude logica zijn goedgekeurd, wordt nu terecht geweigerd.
  Volledige backend-suite (324/324), frontend-suite (111/111, incl. nieuwe
  `Rules.test.tsx`), lint/format en een Playwright-controle op `:8000` (licht/donker/
  mobiel, echte voorstel-data, geen consolefouten) staan allemaal groen.

- **Regels-pagina: visueel ontwerp + Uitleg-sectie** (2026-09-22, vervolg op
  bovenstaande). Aanleiding: "het design van de pagina zelf mag wel een heel stuk
  beter, de UX is niet geweldig." De vorige ronde loste de betrouwbaarheid van de data
  op maar liet de weergave zelf een platte tabel - inmiddels met **71** echte
  voorstellen (de gebruiker had zelf al een aantal geaccepteerd sinds de vorige ronde,
  goed teken dat de accept-flow werkt) een scherm van >5500px hoog met volledige
  zinnen per rij ("X van Y transacties die aan dit patroon voldoen staan op deze
  categorie (Z% zeker)").

  Voor/na-screenshot gemaakt op `:8000` vóór het herontwerp om het probleem concreet te
  maken (frontend-design skill geladen voor de aanpak). Belangrijkste herindeling: dit
  is een **review-wachtrij**, geen spreadsheet - de herkenbare informatie is niet de
  kolomstructuur maar impact (hoeveel transacties) en betrouwbaarheid (zuiverheid).

  - Voorstellen: van `<table>` met volledige onderbouwingszin naar een dichte
    enkele-regel-lijst per voorstel: kleurstip op de categorie (hergebruikt
    `effective_color`, dezelfde stip als Categorieën al gebruikt - functioneel, geen
    decoratie, laat je verticaal scannen op categorie), patroon + categorie, aantal
    treffers vet (`N×`), en een zuiverheids-badge **die alleen verschijnt onder de
    100%** - bij 71 voorstellen is 100% de verwachte uitkomst; alleen de uitzondering
    een badge geven scheelt zichtbare "inkt" over de hele lijst. Zoek/categoriefilter
    toegevoegd (ontbrak volledig); "Toon meer" toont eerst 20, de rest op aanvraag.
  - Regels-tabel: zelfde kleurstip, "Voorwaarde"-cel van doorlopende inline-zin naar
    twee regels (veld/type erboven, patroon-code eronder), een "Nooit"-badge op
    `times_applied === 0` voor een actieve regel (een regel die nooit vuurt is
    mogelijk kapot of overbodig - een echt signaal, geen versiering). Lange patronen/
    namen (sommige regelnamen zijn hele SEPA-incasso-referenties) begrensd op
    ~200-220px met `truncate` + `title`-tooltip, anders trokken enkele rijen het hele
    raster scheef.
  - Mobiel (390px): patroon + categorie op één regel laten staan zoals op desktop kon
    niet - de categorie viel dan volledig weg buiten de `truncate`. Onder de
    `sm`-grens (zelfde breakpoint als de rest van de app) daarom twee regels
    (patroon, dan categorie eronder), erboven één regel zoals op desktop. Zonder deze
    aanpassing gemeten: categorienaam nergens zichtbaar op een telefoonscherm.
  - Nieuwe sectie **Regels** toegevoegd aan `content/help.tsx` (groep "Beheer",
    naast Weergave/Back-up), met de "?"-knop erbij gekoppeld op `/regels` in
    `PageHelp.tsx`'s route-topic-kaart. Legt uit waarom niet elk verwacht patroon
    verschijnt (de drempel uit de vorige ronde) en hoe prioriteit werkt bij
    overlappende regels.

  Geverifieerd: `PageHelp.test.tsx` bijgewerkt (de aanname "Regels heeft nog geen
  Uitleg-sectie" klopte niet meer, plus een nieuwe test die bevestigt dat de sectie
  op `/regels` verschijnt), volledige frontend-suite (112/112), en een Playwright-pass
  op `:8000` tegen de echte 71 voorstellen: patroon-`<code>` daadwerkelijk begrensd op
  220px, zoekfilter werkt, "Toon meer" onthult de rest, de "?"-knop toont de nieuwe
  sectie, de Uitleg-pagina's "Openen"-link wijst terug naar `/regels`, en op 390px
  geen zijwaarts scrollen of consolefouten.

- **Zoek/filter-header "absurd groot"** (2026-09-22, meteen na bovenstaande gemeld).
  Het zoekveld en het categoriefilter naast "Voorstellen"/"Regels" stonden onder
  elkaar in plaats van naast elkaar, wat de kaart-header twee keer zo hoog maakte.
  Gemeten (`getComputedStyle` op de live pagina, niet aangenomen): het zoekveld
  rendere op 364px breed terwijl `className="w-48"` (192px) was meegegeven - `Input`
  heeft zelf al `w-full` in zijn eigen template staan, en bij twee breedteklassen op
  hetzelfde element wint de klasse die later in Tailwinds gegenereerde stylesheet
  staat, niet de klasse die later in de `class`-attribuutstring staat. Exact dezelfde
  footgun als de al gedocumenteerde `Card`/`tone`-noot in `ui.tsx`, nu op `Input` in
  plaats van op achtergrondkleur. `Select` raakte dit probleem niet: die legt de
  meegegeven `className` al op een eigen buitenste `<div>` in plaats van op het
  element dat zelf `w-full` heeft.

  Fix: de breedte op een omhullende `<div>` zetten en `Input` daarbinnen laten vullen
  (zelfde patroon dat `Select` al gebruikt), in plaats van de breedteklasse op
  `Input` zelf mee te geven. Toegepast op beide zoekvelden op Regels. Bij het zoeken
  naar andere consumenten van dit patroon bleek `Accounts.tsx` (het openingssaldo-
  veld) exact dezelfde bug te hebben - `className="w-28 text-right"` rendere op
  174px in plaats van 112px. Ook daar gefixt, zelfde patroon. Na de fix gemeten:
  zoekveld 192px, categoriefilter 176px, openingssaldo-veld 112px - allemaal exact de
  bedoelde breedte, headers weer normale hoogte.

- **Regels: dubbele/overlappende regels en zichtbaarheid van afgewezen/geaccepteerde
  voorstellen** (2026-09-22, vervolgvraag: "ben ik nu dubbelen aan het toevoegen, en
  waar zie ik afgewezen voorstellen"). Drie losse gaten gevonden en alle drie gedicht:

  1. **`CategoryRule` had geen dedup, alleen `RuleSuggestion`.** `accept_suggestion`
     maakte altijd een nieuwe rij aan, ook als er al een (bijna) identieke regel
     bestond. Gemeten op de echte 42 actieve regels: 3 overlappende paren (`rente` /
     `rente over positief saldo tot`; `Kantine Noord` / `Catering - Kantine Noord`;
     `Voorbeeldbank GmbH` / `Voorbeeldbank` - toevallig alle drie naar dezelfde
     categorie). Bij een botsing wint puur prioriteit dan `id` (oudste eerst); de
     nieuwere regel wordt dan stille dode last - staat aan, telt mee, vuurt nooit
     meer. Nieuwe `find_overlapping_rules()` in `categorization.py`: actieve regels
     van hetzelfde veld waarvan het patroon een substring is van - of juist bevat -
     het kandidaatpatroon. Gebruikt op twee plekken:
     - In `derive_suggestions`/`suggestion_from_correction`, naast de bestaande
       (één-transactie-steekproef) check, zodat een nieuwe groep voor dezelfde
       tegenpartij onder een net iets andere formulering niet alsnog een overlappend
       voorstel oplevert.
     - In `/api/rules/preview` (dus ook zichtbaar in het bestaande "Nieuwe
       regel"-formulier): retourneert nu ook `conflicting_rules`. De
       impact-preview-dialoog toont die als waarschuwing en vraagt via `useConfirm`
       een expliciete bevestiging vóórdat je 'm alsnog aanmaakt - geen harde blokkade
       (twee regels naar dezelfde categorie zijn onschadelijk, alleen overbodig),
       wel een bewuste keuze in plaats van een stille verrassing.
     Eenmalige opschoning van de 3 gevonden paren: de overschaduwde regel (id 9, 20,
     32 - stuk voor stuk al 0 keer toegepast sinds ze zijn gemaakt) op inactief gezet.
     Omkeerbaar via "Aanzetten", verandert niets aan de daadwerkelijke categorisatie
     (ze vuurden toch al nooit).
  2. **Afgewezen en geaccepteerde voorstellen waren nergens te zien.** De backend
     ondersteunde `?status=` al, maar de pagina vroeg altijd alleen `pending` op. Nu
     een `Segmented`-tabblad (Openstaand/Afgewezen/Geaccepteerd, elk met een teller)
     boven de voorstellenlijst - drie aparte queries onder `["suggestions", status]`,
     zodat de bestaande `invalidateQueries({queryKey: ["suggestions"]})`-aanroepen
     alle drie blijven verversen zonder wijziging. Afgewezen voorstellen krijgen een
     "Heroverwegen"-knop (nieuw endpoint `POST .../reconsider`, zet status terug naar
     `pending`); geaccepteerde staan read-only als geschiedenis.

  Nieuwe regressietests: het exacte "Kantine Noord"-scenario (een actieve regel dekt de
  merchant al, onder een andere bewoording dan wat een nieuwe groep zou afleiden),
  de `find_overlapping_rules`-helper in beide richtingen, en de accept→reconsider
  round-trip via de API. Backend 329/329, frontend 114/114. Live geverifieerd op
  `:8000`: het conflict-mechanisme meldt correct de nog-actieve `rente`-regel bij een
  overlappend patroon, de Afgewezen-tab toonde de echte 246 rijen (225 uit de eerdere
  opschoning + 21 zelf afgewezen), heroverwegen + opnieuw afwijzen liet de live data
  ongewijzigd achter na de test.

- **Samenhang: "Geaccepteerd" weg, statusbalk erbij** (2026-09-22, vervolgvraag: "de
  pagina heeft niet echt goede samenhang, geaccepteerde regels staan raar onderaan,
  misschien iets met statistieken"). De kern van het probleem: een geaccepteerd
  voorstel en de regel die eruit ontstond zijn hetzelfde besluit, maar stonden op twee
  plekken in twee vormen - een read-only voorstel-rij in een tabblad, en de echte,
  bewerkbare regel (met "Afgeleid"-label) in de Regels-tabel eronder. Geen aparte
  informatie, een overbodige tweede weergave.

  - **"Geaccepteerd" als tabblad geschrapt.** Alleen "Openstaand"/"Afgewezen" over -
    een afwijzing heeft geen elders-zichtbaar equivalent, een acceptatie wel (de
    Regels-tabel).
  - **Nieuwe smalle statusbalk** onder de paginatitel, bewust geen KPI-tegels zoals
    Overzicht (dit is een reviewpagina, geen dashboard - dat onderscheid stond al
    vast van de vorige ontwerpronde). Vier getallen die de twee kaarten aan elkaar
    knopen: actieve regels, automatisch gecategoriseerd (%), openstaande voorstellen,
    en mogelijke overlap (alleen zichtbaar bij >0, zelfde "afwezigheid = geen
    probleem"-principe als de zuiverheidsbadges). Nieuw endpoint
    `GET /api/rules/stats`; nieuwe `find_overlapping_active_rule_ids()` in
    `categorization.py` rekent de hele actieve regelset pairwise door - een
    doorlopende controle in plaats van alleen op het moment dat je een voorstel
    accepteert, wat ook de eerdere "ben ik dubbelen aan het toevoegen"-vraag
    structureel beantwoordt. Betrokken regels krijgen een "Overlapt"-badge in de
    Regels-tabel, naast "Afgeleid", zodat het getal ook echt ergens naartoe leidt.

  Het "automatisch gecategoriseerd"-percentage gaf op de echte data een verrassende
  0% (2 van 1566 gecategoriseerde transacties hebben `category_source == "rule"` -
  nagerekend, geen bug: het gros komt uit de Sheets-migratie en handmatige correcties
  van vóór er veel regels bestonden, en geaccepteerde regels raken bestaande
  transacties standaard niet aan (`only_uncategorised=True`)). Eerlijk, niet
  gecorrigeerd naar een geruststellender getal.

  Getest: backend 330/330 (nieuwe test dekt de stats-berekening inclusief een
  overlap die pas ontstaat na een tweede `POST /api/rules`), frontend 116/116
  (inclusief dat de statusbalk en de "Overlapt"-badge renderen, én dat ze wegblijven
  bij 0 overlap). Live op `:8000`: 39 actieve regels, 36 openstaande voorstellen, 247
  afgewezen, 0 overlap-badges - consistent met de eerdere opschoning van de 3 bekende
  overlappende paren. Mobiel + donker: statusbalk wrapt netjes, geen zijwaarts
  scrollen, geen consolefouten.

- **Bug: regels categoriseerden ook interne overboekingen** (2026-09-22, gemeld door
  de gebruiker). Root cause: `CompiledRule.matches()` in `categorization.py` checkte
  `is_internal_transfer` helemaal niet, terwijl `ai_categorization.py` dat al wél
  deed voor AI-suggesties - de regelmotor was nooit bijgetrokken. Live gereproduceerd
  vóór de fix: beide helften van dezelfde overboeking tussen KNAB Betaal en KNAB Reserve
  ("Rente terugboeken", een klein bedrag heen en terug) kregen allebei categorie *Inkomen* via
  regel "rente", puur omdat de omschrijving toevallig met "Rente" begint - de regel
  kan het verschil niet zien tussen een overboeking en een echte betaling.

  Fix op de bron: `CompiledRule.matches()` retourneert nu altijd `False` voor een
  transactie met `is_internal_transfer=True`, ongeacht welke regel het is. Omdat elke
  consument van de regelmotor (import-tijd auto-categoriseren, `apply_rule_to_existing`,
  `/api/rules/preview`, `/api/rules/recategorise`) via dezelfde `RuleEngine.match()`
  loopt, is dit één fix in plaats van losse uitzonderingen op vier plekken.
  Daarnaast, voor consistentie: `derive_suggestions` gebruikt interne overboekingen
  niet meer als leerdata (een handmatig gecategoriseerde overboeking, bijv. naar
  spaargeld, is een bewuste eenmalige keuze, geen patroon om te veralgemeniseren), en
  `suggestion_from_correction` stelt geen regel meer voor op basis van een
  overboeking - zo'n regel zou toch nooit meer vuren en werd dus alleen een dode
  "Nooit toegepast"-rij zodra je 'm accepteerde.

  Manuele categorisatie van een overboeking blijft mogelijk en soms terecht (zie de
  docstring van `_base_filters` in `reports.py`: geld dat definitief het budget
  verlaat, richting spaargeld) - dat blijft een bewuste, eenmalige menselijke keuze,
  alleen niet meer iets wat een regel blind overneemt.

  Nieuwe regressietests (4): `RuleEngine` matcht een interne overboeking nooit, ook
  niet als het patroon verder klopt; `apply_rule_to_existing` slaat 'm over;
  `derive_suggestions` leert er niets van; `suggestion_from_correction` geeft `None`
  terug. Backend 334/334, ruff schoon. Op de live database stonden precies de twee
  hierboven genoemde transacties fout - teruggezet naar ongecategoriseerd op
  uitdrukkelijk verzoek van de gebruiker (`category_id`/`category_source`/
  `applied_rule_id` gereset). Na de fix: 0 interne overboekingen meer met
  `category_source == "rule"` op de hele database.

- **Help-sectie Regels: screenshots erbij** (2026-09-22, vervolgvraag: "heb je de
  help pagina goed bijgewerkt, met screenshots zoals andere secties"). Antwoord was
  nee - de tekst van de sectie stond er, maar Regels was als enige van de negen
  pagina-specifieke secties zonder screenshots blijven staan, en de tekst zelf was
  ook nooit bijgewerkt met de latere toevoegingen (statusbalk, Afgewezen/
  Heroverwegen, overlap-detectie).

  Wegwerp-instantie (`bt-demoshots`, eigen database `budget_demoshots`, na afloop
  weer verwijderd) gevuld met een handgekozen scenario in plaats van de kale
  standaard-demodata, om de nieuwe onderdelen ook echt te kunnen tonen: een paar
  ongecategoriseerde demotransacties (Tuincentrum, Koffiehuis, Museumkaart,
  Dierentuin, Woonwinkel) gecategoriseerd, `Voorstellen afleiden` gedraaid, twee
  voorstellen geaccepteerd, één afgewezen, en twee regels met opzet zo gekozen dat ze
  de badges laten zien die in het echt pas ontstaan na een tijdje gebruik: een tweede
  regel met een overlappend patroon (`Tuincentrum Noord`, label "Overlapt") en een
  regel voor een niet-bestaande tegenpartij (`Kringloopwinkel`, label "Nooit").

  Twee screenshot-paren (licht/donker): de statusbalk met de tabbladen en twee
  openstaande voorstellen, en vier regels die "Afgeleid", "Overlapt" en "Nooit" samen
  laten zien. Zelfde workflow als de eerdere Help-screenshots: `cwebp -q 82`,
  echte pixelmaten erop tegen layout-shift, licht/donker via dezelfde
  drie-staten-CSS als de rest van de app.

  Tekst van de sectie aangevuld met twee nieuwe "Meer hierover"-blokken (afgewezen
  voorstellen heroverwegen, wat de statusbalk-getallen betekenen) die de eerdere,
  kortere versie nog niet had.

  Geverifieerd op `:8000` (na het herbouwen van de echte container, los van de
  wegwerp-instantie): beide screenshotparen laden, de donkere variant blijft
  ongeladen tot je omschakelt (`naturalWidth: 0` vooraf, zoals bij alle eerdere
  Help-screenshots), geen consolefouten, geen zijwaarts scrollen op 390px.
  Wegwerp-container en -database achteraf verwijderd.

- **Inbox groeperen op tegenpartij** (2026-09-15/22, was het "Middel"-punt hierboven
  onder Nog te doen). De aanleiding was de meting van 136 te categoriseren
  transacties die maar 18 unieke tegenpartijen bleken te zijn, waarvan 81% eerder al
  eens getagd - "18 beslissingen, vermomd als 136". Bij het bouwen bleek de *echte*
  live inbox intussen 0: een eerdere ruwe databasequery in dit gesprek ("654 te
  categoriseren") had de uitsluiting van interne overboekingen gemist die de app zelf
  via `/api/transactions?uncategorised=true` al toepast. Dat is toen gecorrigeerd
  vóór er iets op gebouwd werd; de verificatie hieronder leunde daarom op tests plus
  een klein, volledig omkeerbaar handmatig setje in plaats van een live demonstratie
  op een gevulde inbox.

  Nieuw endpoint `GET /api/transactions/uncategorised-groups`
  (`backend/app/api/transactions.py`) hergebruikt de bestaande `_query()`-helper
  (geforceerd `uncategorised=True`, dezelfde filters als de rest van de pagina) en
  groepeert met `merchant_group_key()` uit `parsers/normalize.py` - dezelfde sleutel
  als regelvoorstellen. Per groep (nieuw schema `UncategorisedGroup`): label
  (meest voorkomende tegenpartijnaam, anders omschrijving), aantal, totaalbedrag,
  alle transactie-ids, een steekproef van 3. Suggestie: meest voorkomende categorie
  van eerder gecategoriseerde transacties met dezelfde sleutel, alleen ingevuld bij
  >= 75% zuiverheid (`settings.rule_suggestion_min_purity`, hergebruikt, geen nieuw
  getal). Geen nieuwe write-endpoint - "Toepassen" op een groep roept gewoon de
  bestaande `POST /api/transactions/bulk-categorise` aan met de transactie-ids van
  die groep, dus dezelfde undo-via-`previous`-toast als de rest van de pagina.

  Frontend (`Transactions.tsx`): binnen de "Te categoriseren"-tab een
  `Segmented`-schakelaar "Gegroepeerd" (default) / "Lijst", zelfde patroon als de
  tabbladen op Regels. Elke groepsrij toont label, `N×`, totaalbedrag, een
  voorgeselecteerde categorie-`Select` bij een zekere suggestie, en "Bekijken"
  (zet de zoekfilter op het label, schakelt naar Lijst - geen nieuwe detail-UI) /
  "Toepassen" (ghost-knoppen, binnen een rij - zelfde knopvariant-conventie als
  elders). 3 nieuwe backendtests (suggestie bij zuivere historie, geen suggestie bij
  gemengde historie, rekeningfilter werkt door) en 5 nieuwe frontendtests
  (`Transactions.test.tsx`, eerste testdekking voor deze pagina): default gegroepeerd
  gesorteerd op impact, voorinvullen + echte bulk-categorise-aanroep + toast,
  "Toepassen" uitgeschakeld zonder categorie, "Bekijken" wisselt naar Lijst met
  filter, lege staat zonder groepen.

  Live op `:8000`: 2 echte transacties (één groep) tijdelijk teruggezet naar
  ongecategoriseerd, "Bekijken" en "Toepassen" via de echte UI doorlopen, daarna
  via diezelfde "Toepassen"-actie weer teruggezet naar hun oorspronkelijke categorie
  - dus de restauratie zelf was ook een echte test van dat pad. Achteraf bevestigd
  met een directe query dat de staat weer exact gelijk was aan vóór de test.

  Mobiel + donker (390px) gaf hierbij eerst een echte bug: `scrollWidth: 403` tegen
  `clientWidth: 390`, 13px zijwaarts scrollen. Oorzaak gevonden door element-`rect`s
  te meten in plaats van op het oog te kijken: de knoppenrij met de nieuwe
  Gegroepeerd/Lijst-schakelaar en "AI-suggesties genereren" (`flex items-center
  gap-3`, zonder `flex-wrap`) kon niet naar een nieuwe regel breken op smalle
  schermen. Fix: `flex-wrap` toegevoegd aan die rij. Na de fix: `scrollWidth === 390
  === clientWidth` in zowel licht als donker, geen consolefouten. Backend 337/337,
  ruff schoon, frontend 121/121 (9 bestanden), `tsc --noEmit` schoon, build schoon.

- **Design system: Fase 1 (tokens, typografie, iconen)** (2026-09-22). De gebruiker
  liet op claude.ai een volledig design system voor deze app bouwen (kleuren,
  typografie, spacing, 31 React-componenten, een iconenset, contentregels) en
  exporteerde het als zip. Plan vastgelegd in overleg met de gebruiker: vier fasen
  (tokens/typografie/iconen → primitieven in `ui.tsx` → domeincomponenten +
  pagina-adoptie → content/voice-audit), elk zelfstandig verifieerbaar. Dit is
  Fase 1.

  **Tokens** (`frontend/src/index.css`): het oude 9-tokens `@theme`-blok
  (`--color-ink`, `-muted`, `-line`, `-surface`, `-canvas`, `-brand`, plus
  `positive`/`negative`/`warning`) vervangen door het volledige nieuwe stelsel -
  surfaces (base/raised/sunken/hover/selected/inverse/scrim), ink
  (primary/secondary/muted/placeholder/inverse), borders (subtle/default/strong),
  accent + vier statuskleuren (elk met `-subtle`/`-strong`/`-border`/`on-*`), 8
  chart-sloten + een 5-staps magnitude-ramp, schaduwen - via `@theme inline` zodat
  Tailwind-utilities de CSS-variabele blijven volgen (niet de hex-waarde), precies
  zoals de design-systeem-README zelf aanraadt. Radii apart overgenomen als directe
  waarden onder `@theme`, omdat Tailwind's eigen radius-schaal (`rounded-lg`=8px)
  niet overeenkomt met deze (`radius-lg`=12px) - bestaande `rounded-*`-classes
  pikken de juiste maat op zonder dat er iets hoefde te veranderen op de plek waar ze
  gebruikt worden. Spacing bewust *niet* aangeraakt: het nieuwe 4px-grid
  (`space-4`=16px) is numeriek identiek aan Tailwind's eigen standaardschaal
  (`p-4`=1rem=16px), dus elke bestaande `gap-`/`p-`/`px-`-utility klopt al.

  **Typografie**: IBM Plex Sans (400/500/600) en IBM Plex Mono (400/500) als
  woff2 naar `frontend/src/assets/fonts/`, `@font-face` in `index.css`. De
  type-schaal (`display-lg/md/sm`, `heading`, `subheading`, `body(-lg/-sm)`,
  `caption`, `label`, `overline`, `amount-hero/lg/(sm)`, `mono(-sm)`) als platte
  CSS-klassen overgenomen uit het design system.

  **Iconen** (`frontend/src/components/icons.tsx`, volledig herschreven): een
  naam-gebaseerde `<Icon name="…" />` i.p.v. 28 losse `IconX`-componenten. De 30
  glyphs uit het design system 1:1 overgenomen; 12 bestaande paginaspecifieke
  iconen zonder equivalent (Overzicht, Transacties, Regels, Help, AI-sparkle,
  thema sun/moon/monitor, Notitie, Weergave-palette, kebab-dots, API-code) op
  dezelfde 24px/1.5px/ronde-caps-specificatie behouden. Semantisch mooiere
  1-op-1-vervangingen gevonden voor de rest: Rekeningen→`bank`, Importeren→
  `download`, Back-up→`upload`, Rapportage→`bars`, Terugkerend→`refresh`,
  Budget→`wallet`, Categorieën→`tag`, en de vier "cirkel-status"-iconen
  (CheckCircle/AlertTriangle/XCircle/InfoCircle) werden platte
  `check`/`alert`/`close`/`info` - de cirkel was alleen dit apps eigen manier om
  een status een gekleurde achtergrond te geven, wat Badge/Banner-styling nu al
  doet. Acht bestanden die iconen als component-*waarde* doorgaven (niet alleen als
  JSX) moesten daarvoor van `icon: IconX` naar `icon: "naam"` (`Layout.tsx`'s
  navigatie-items, `Toast.tsx`'s toon-record, `content/help.tsx`'s topic-lijst,
  `Appearance.tsx`'s thema-opties) - een tikje meer werk dan een kale
  find-and-replace, maar wel `tsc --noEmit`-gedekt: elke gemiste plek gaf een
  directe typefout.

  **Twee echte bugs onderweg gevonden en opgelost, niet pas bij het testen**: (1)
  een reeks blinde sed-vervangingen liet `bg-canvas` → `bg-surface-hover` →
  (dubbel geraakt door de volgende, bredere regel) → `bg-surface-raised-hover`
  worden - `\b` matcht ook vóór een koppelteken, dus een latere regel greep
  per ongeluk een eerdere vervanging opnieuw beet. Gevonden door na de
  geautomatiseerde pass te grep'en op herhaalde suffixen
  (`surface-raised-hover`, `ink-primary-primary`, …) in plaats van te vertrouwen
  op "de sed-opdracht liep zonder fouten". (2) een CSS-commentaar met de tekst
  "gap-\*/p-\*/" sloot zichzelf voortijdig af (`*/` is ook geldige
  commentaar-afsluiting middenin een zin) - `vite build` gaf een Lightning-CSS-
  waarschuwing die de kapotte comment letterlijk citeerde, niet stilzwijgend
  verkeerd gegenereerde CSS.

  **Geverifieerd**: backend 337/337 (ongewijzigd, geen backend-bestand
  aangeraakt), frontend 121/121, `tsc --noEmit` schoon, `vite build` schoon (geen
  waarschuwingen meer na de comment-fix). Live op `:8000`: alle 14 pagina's ×
  licht/donker × desktop/mobiel (390px) via Playwright - 56 combinaties, nul
  consolefouten, nul zijwaarts-scroll-gevallen. Visueel gecontroleerd met
  screenshots (Overzicht, Transacties, Budget, Regels, Uitleg, mobiel) in beide
  thema's: IBM Plex Sans/Mono laadt, de nieuwe iconen renderen overal correct,
  geen kapotte kleuren.

  **Nog niet gedaan** bij het afsluiten van Fase 1: de 31 kant-en-klare React-
  componenten uit het design system (Button, TransactionRow, DataTable, BarChart,
  Sheet, enz.) waren nog niet overgezet. Zie hieronder voor Fase 2.

- **Design system: Fase 2 (primitieven in `ui.tsx`)** (2026-09-23). Vervolg op
  Fase 1, zelfde plan. `components/design-system.css` toegevoegd: het design
  design system zelf (`bundle.css`) (615 regels, `.bt-*`-klassen) vrijwel ongewijzigd
  overgenomen - elke waarde daarin was al een token, dus de hele stylesheet was
  letterlijk herbruikbaar zonder herschrijven. Geïmporteerd vanuit `index.css` ná
  de tokens/typografie.

  `ui.tsx` herbouwd op die klassen, met dezelfde export-namen en props-API als
  voorheen (geen enkele call site elders in de app hoefde te veranderen):
  `Button` (nu ook `icon`/`iconEnd`-props), `Input`, `Select` (de eigen zoekbare
  listbox blijft, alleen de trigger kreeg `bt-input`-styling - `.bt-select` zelf
  gaat uit van een échte `<select>` met een overlay-chevron die hier niet past),
  `Segmented`, `Field`, `Badge`, `Table`, `Modal`, `Checkbox` (de handgetekende
  SVG-vinkjes konden weg - `.bt-check__box`'s CSS tekent het vinkje/streepje zelf
  via `::after` op `:checked`/`:indeterminate`), `Radio` (blijft custom, het
  design system kent geen radio-component), `DatePicker`. Nieuw toegevoegd:
  `IconButton`, `Banner`, `ProgressMeter`, `meterState`, `CategoryChip`,
  `Switch`, `AmountInput`, `Skeleton` - nog nergens gebruikt, klaarstaand voor
  Fase 3.

  Twee correcties onderweg die de eerdere token-namen alleen omdoopten zonder de
  onderliggende waarde te checken: `Card`/`Modal` gebruikten `rounded-xl`
  (16px), maar het design system wil `radius-md` (8px) voor kaarten en
  `radius-lg` (12px) voor modals/sheets - nu gecorrigeerd. Input/select/checkbox-
  randen stonden op `border-default`; de README is daar expliciet over
  ("input, select en checkbox outlines" horen `border-strong` te zijn, omdat een
  control nooit alleen op `border-subtle` mag rusten) - nu ook gecorrigeerd,
  wat vanzelf meekwam met de `bt-input`/`bt-check__box`-klassen.

  **`Amount` (het component in `ui.tsx`, niet de `money()`/`amount()`-helpers in
  `lib/format.ts`, die ongewijzigd blijven) tekent het minteken nu zelf** als een
  losse `−` (U+2212, echte minus) in plaats van te vertrouwen op wat
  `Intl.NumberFormat` toevallig teruggeeft - exact de reden die de design-
  systeem-README zelf geeft voor dezelfde keuze in zijn eigen `formatMoney`.
  Zichtbaar bevestigd op `:8000`: bedragen in de transactielijst tonen nu een
  duidelijk langere "−" dan een gewoon koppelteken.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 121/121 (geen enkele
  bestaande test brak op de interne herbouw), `vite build` schoon. Live op
  `:8000`: dezelfde 56-combinatie Playwright-ronde (14 pagina's × licht/donker ×
  desktop/mobiel) - nul consolefouten, nul zijwaarts-scroll. Screenshots
  (Transacties, Categorieën) bevestigen visueel: het echte minteken, de
  `bt-check__box`-checkbox, de `bt-badge`-badges, de gecorrigeerde radii.

- **Design system: Fase 3 (domeincomponenten + eerste pagina-adoptie)**
  (2026-09-23). Vervolg op Fase 1/2, zelfde plan, "in één keer alle fases"
  op uitdrukkelijk verzoek van de gebruiker.

  Nieuwe componentbestanden, elk een letterlijke TSX-vertaling van de
  bijbehorende functie in `bundle.js` (props/gedrag 1:1, alleen `h(...)` naar
  JSX): `TransactionRow.tsx` (+ `DayDivider`), `cards.tsx` (`BudgetCard`,
  `AccountCard`, `StatTile`), `DataTable.tsx`, `charts.tsx` (`BarChart`,
  `DonutChart`, `Sparkline`, `ChartLegend`), `Sheet.tsx`, `nav.tsx` (`TopBar`,
  `BottomNav`, `SideNav`, `Tabs`). `Amount` in `ui.tsx` kreeg er `size`/`tone`-
  props bij (het design system zelf) zodat `TransactionRow`/
  `DayDivider`/`cards.tsx` een kleinere, gedempte bedragvariant konden vragen
  zonder losse CSS-klassen te stapelen.

  **Een echte bug gevonden vóór hij zichtbaar werd** (of eigenlijk: die al
  sinds Fase 1/2 onzichtbaar aanwezig was): `index.css` had bewust gééén
  `--space-N`-tokens gedefinieerd, met als redenering "Tailwind's eigen
  spacing-schaal is toch numeriek identiek". Die redenering klopt voor
  Tailwind-*classes* (`gap-3`, `p-4`) in de eigen pagina's, maar
  `design-system.css` (de letterlijk overgenomen `bundle.css`) gebruikt
  `var(--space-N)` als kale CSS-custom-property, los van Tailwind - zonder de
  variabele zelf is die `var()` ongeldig en valt de eigenschap terug op zijn
  initiële waarde. Gevonden door een gerenderde `ChartLegend` waarvan het
  label en het bedrag tegen elkaar aan stonden; bevestigd door `getComputedStyle`
  op te vragen (`gap: "normal"` in plaats van een pixelwaarde) in plaats van op
  het oog te concluderen "het component werkt niet". Dit trof in stilte elke
  al bestaande `bt-*`-klasse met een `var(--space-N)` in zijn opmaak: `bt-card`,
  `bt-chip`, `bt-badge`(indirect via icon-gap), `bt-empty`, `bt-banner`,
  `bt-tooltip`, `bt-legend`, `bt-field` - sinds Fase 2, zonder dat het toen is
  gezien omdat geen van de toen gescreenshotte pagina's die klassen met
  zichtbare inhoud toonde. Alle twaalf `--space-N`-tokens alsnog toegevoegd
  aan `index.css`; na de fix gaf `getComputedStyle` op dezelfde legend
  `gap: "8px"`, en is opnieuw met screenshots gecontroleerd dat er nu wél
  witruimte staat.

  **Pagina-adoptie, met opzet niet overal geforceerd:**
  - `Dashboard.tsx`: de taartgrafiek "Grootste uitgaven deze maand" werd
    `DonutChart`, de budget-voortgangsbalken per categorie werden
    `ProgressMeter` (met een handmatige neutrale balk voor categorieën zonder
    budget - `meterState` kent geen "geen budget"-status, dus die ene state
    bleef bewust custom in plaats van een vierde status in het design system
    te verzinnen).
  - `Reports.tsx`: de gestapelde "Vast/Variabel per maand"-staafgrafiek werd
    de nieuwe `BarChart` met `segments`.
  - `Categories.tsx`: het nieuwe/bewerk-categorieformulier werd van `Modal`
    naar `Sheet` overgezet - bottom sheet onder `bp-md` (768px), gecentreerde
    dialoog erboven, gekozen via een nieuwe `useIsMobile()`-hook
    (`matchMedia("(max-width: 767px)")`, reactief op resize) in plaats van
    een vaste keuze, want dat is precies het punt van dit component.

  **`BarChart`/`DonutChart` kregen een bewuste toevoeging op de eigen spec**:
  een optionele `color`-override per datapunt/segment, náást `slot`. Het
  design system gaat overal uit van de acht vaste `chart-1`…`chart-8`-sloten
  (per-chart toegewezen op volgorde, nooit hergebruikt), maar categorieën in
  deze app hebben al een eigen, door de gebruiker gekozen kleur die overal
  consistent is (categorielijst, badges, chips) - die kleuren zomaar
  vervangen door een slottoewijzing per grafiek zou de kleur die iemand voor
  een categorie koos in de ene grafiek anders laten zien dan in de andere.
  `color` valt terug op `slot`/de volgende beschikbare sloot als hij ontbreekt,
  dus een grafiek zonder eigen kleuren (bijv. de Vast/Variabel-staven, die
  `var(--accent)`/`var(--warning)` doorgeven) werkt nog steeds zoals de spec
  bedoelt.

  **Bewust niet geforceerd, met reden:**
  - **`TransactionRow`** niet toegepast op de platte lijst in `Transactions.tsx`:
    dat component heeft geen ingebouwde checkbox voor bulk-selectie en geen
    inline categorie-dropdown, en de bestaande pagina leunt zwaar op beide.
    Overzetten zou die functionaliteit moeten heruitvinden bovenop een
    component dat er niet voor ontworpen is - een echte regressie, geen
    restyling.
  - **`AccountCard`** niet toegepast op `Accounts.tsx`: die pagina is een
    dichte, inline-bewerkbare tabel (beginstand-invoerveld, checkboxes voor
    budget/sparen per rij) - precies de vorm die de design-systeem-README zelf
    aan `DataTable` toewijst vanaf `bp-md`, met `AccountCard` gereserveerd voor
    de mobiele kaartweergave eronder. Een responsieve mobiel/desktop-wissel
    bouwen die de bewerkbare velden op beide vormen laat werken is meer dan
    een porting-klus en is niet stilzwijgend meegenomen.
  - **`CategoryChip`** niet toegepast op de kleurstip+naam-combinaties in
    `Budget.tsx`/`Categories.tsx`/`Rules.tsx`: die zijn met opzet een kale stip
    zonder pil-achtergrond, wat in een dichte tabelrij lichter oogt dan
    `bt-chip`'s eigen gevulde/omrande pil. `CategoryChip` is voor een
    losstaand label of filterpil, niet voor een inline stip in een rij.
  - **`SideNav`/`BottomNav`** niet toegepast op `Layout.tsx`: dat zou de
    horizontale topnav-met-instellingenmenu die de app nu heeft vervangen door
    een heel ander navigatiepatroon (zijbalk op desktop, tabbalk onderin op
    mobiel) - een navigatie-herontwerp, niet een restyling, en een verandering
    die iedereen bij elke paginabezoek zou zien. Dat is een keuze voor de
    gebruiker, niet iets om stilzwijgend mee te nemen in een design-system-port.
  - **Recharts blijft** voor elke lijngrafiek (`Trend over de laatste 24
    maanden`, `Saldo per rekening`, het inkomsten/uitgaven-staafpaar naast
    elkaar op Overzicht): het design system heeft geen lijngrafiek-component,
    en de "Inkomsten/Uitgaven naast elkaar per maand"-staven zijn gegroepeerd
    (twee balken per maand), een vorm die `BarChart` niet ondersteunt (die
    kent alleen één balk of gestapelde `segments`, geen naast-elkaar-groepen).

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 121/121, `vite build`
  schoon. Live op `:8000`: dezelfde 56-combinatie Playwright-ronde - nul
  consolefouten, nul zijwaarts-scroll, óók ná de `--space-N`-fix opnieuw
  gedraaid. Screenshots van Overzicht (donut + budgetbalken, licht + donker),
  Rapportage (gestapelde staafgrafiek) en het categorieformulier (Sheet,
  desktop-dialoog én mobiele bottom sheet, licht + donker) bevestigen het
  visueel.

  **Nog open voor een volgende sessie**: Fase 4 (content/voice-audit -
  sentence case, geen uitroeptekens, bedragnotatie in de rest van de app) is
  nog niet gedaan. De hierboven genoemde bewust-niet-geforceerde punten
  (Transacties/Rekeningen als responsieve kaart+tabel, en of de navigatie
  echt naar zijbalk/tabbalk moet) zijn open vragen voor de gebruiker, geen
  onafgemaakt werk.

- **Design system: Fase 4 (content/voice-audit)** (2026-09-23). Laatste van
  de vier fases. In plaats van blind te herschrijven eerst gemeten wat er
  echt mis was, tegen de contentregels uit de design-systeem-README.

  **Uitroeptekens/emoji**: `grep` op uitroeptekens in JSX-tekst en
  `notify()`/toast-berichten gaf nul treffers - de app was hier al
  gedisciplineerd, niets te doen. Twee losse `✕`-tekens (in plaats van een
  echt icoon) vervangen door `<Icon name="close">`/`IconButton`:
  `components/HelpReturn.tsx` (het "sluiten"-kruisje op de terug-naar-uitleg-
  balk) en `ui.tsx`'s `DatePicker` (het "datum wissen"-kruisje).

  **"OK"/"Submit"/generieke foutmeldingen**: geen treffers - de app gebruikt
  al overal actie-werkwoorden ("Opslaan", "Verwijderen") en specifieke
  foutmeldingen, niet "Er ging iets mis".

  **Sentence case**: `Budget.tsx`'s eigen tabelkop (niet de gedeelde `Table`,
  die al goed stond) had `uppercase tracking-wide` op de kolomkoppen staan -
  verwijderd, de kolomkoppen ("Categorie", de maandnamen) tonen nu hun eigen
  geschreven hoofdlettergebruik, consistent met de rest van de app.

  **Bedragnotatie - de echte vondst van deze fase**: direct gemeten wat
  `Intl.NumberFormat('nl-NL', {style:'currency',currency:'EUR'}).format(-36.50)`
  in deze Node-versie teruggeeft, in plaats van aan te nemen dat het wel snor
  zat: `"€ -36,50"` - een **gewoon koppelteken (U+002D)**, geen echte minus.
  Fase 2 had dat al gecorrigeerd vóór de `Amount`-component, maar
  `money()`/`amount()`/`moneyWhole()` in `lib/format.ts` - de basis voor
  *elke* plek die geen `Amount` gebruikt: grafiek-tooltips, grafiek-assen,
  Budget's eigen tabel - gaven dus tot nu toe overal een koppelteken, niet de
  in de README gespecificeerde `−` (U+2212). Één `trueMinus()`-helper in
  `lib/format.ts` toegevoegd die alle drie formatters nu delen, dus is dit in
  één keer overal gerepareerd in plaats van per aanroepplek. Een bestaande
  test verwachtte nog letterlijk een koppelteken (`toContain("-")`) en moest
  mee - dat is het gedrag dat de fix juist wegneemt, dus de test is
  bijgewerkt om `−` te verwachten en een kaal koppelteken juist uit te sluiten.

  **Geverifieerd**: frontend 121/121 (na het bijwerken van de ene test die op
  het oude, verkeerde gedrag mikte), `tsc --noEmit` schoon, `vite build`
  schoon, backend 337/337 (ongewijzigd). Live op `:8000`, script tegen de
  echte Budget-pagina: `document.body.innerText` bevat de `−`
  (U+2212) en geen enkel "€ -" of "- €"-patroon meer. Dezelfde
  56-combinatie Playwright-ronde (14 pagina's × licht/donker ×
  desktop/mobiel) nog een keer gedraaid na deze fase - nul consolefouten, nul
  zijwaarts-scroll.

  Daarmee zijn alle vier de geplande fases van de design-systeem-invoering
  afgerond. Openstaand voor een latere sessie, als bewuste keuze van de
  gebruiker (geen onafgemaakt werk): de drie "bewust niet geforceerd"-punten
  uit Fase 3 hierboven (Transacties/Rekeningen responsief maken,
  CategoryChip in dichte rijen, en het navigatie-herontwerp naar zijbalk/
  tabbalk).

- **Transacties vanaf de grond herbouwd op het design system** (2026-09-23).
  Op verzoek van de gebruiker: "er zijn te veel aanpassingen in geweest om op
  de huidige pagina goed te kunnen bouwen". De vorige rondes herstyleden een
  pagina die organisch gegroeid was; deze gooit hem weg en begint bij wat het
  design system voor déze pagina voorschrijft - de component-README's zijn
  opvallend specifiek over transactielijsten, tot en met welke kolommen op
  welke breedte wegvallen.

  **Twee keuzes vooraf aan de gebruiker voorgelegd**, omdat ze het dagelijks
  werk raken en niet uit de code volgen. Gekozen: (1) *"overal chip, DS puur"* -
  de categorie is overal een `CategoryChip` (een label, geen besturing), en
  categoriseren loopt via de gegroepeerde inbox, de selectiebalk of het
  detailscherm; (2) het detailscherm wordt een `Sheet`.

  **Wat de pagina nu is:**
  - `Tabs` in plaats van `Segmented` voor Alles / Te categoriseren / Met
    AI-voorstel. Het design system is hier expliciet: "Don't use
    [SegmentedControl] as a tab bar. Tabs switch a panel of content." Ook
    overgenomen: "Don't change the tab set based on the data" - het AI-tabblad
    stond er alleen bij `pending_count > 0` en verscheen/verdween dus; nu staat
    het er zodra de functie geconfigureerd is, desnoods met 0.
  - **Drie layouts uit één datastroom.** Onder `bp-md` een lijst van
    `TransactionRow` onder `DayDivider`-dagkoppen; daarboven een echte
    `DataTable` met sorteerbare kolommen. Gekozen op gemeten vensterbreedte via
    een nieuwe `useMediaQuery`-hook, niet op user agent en niet met
    `display:none` (een verborgen `DataTable` bouwt nog steeds elke rij).
  - **Geen paginering meer.** Het design system: "don't paginate a transaction
    list if you can help it - people scan by date, and page boundaries cut days
    in half." Vervangen door `useInfiniteQuery` + "Meer laden", zodat pagina's
    stapelen en een dagkop nooit halverwege afbreekt.
  - **Sorteren werkt nu echt**: de API ondersteunde `sort=date_desc|date_asc|
    amount_desc|amount_asc` al sinds jaar en dag, maar de frontend gebruikte
    het niet. Datum en Bedrag zijn nu sorteerbaar - precies de shortlist die de
    `DataTable`-README noemt (tegenpartij heeft geen index en is dus niet
    aangeboden).
  - **Dagtotalen alleen waar ze kloppen.** De `DayDivider`-README waarschuwt:
    "omit `total` on a filtered list where a partial sum would mislead". Een
    dagtotaal verschijnt daarom alleen zonder versmallend filter, én nooit op
    de laatste dag zolang er nog een pagina te laden is - die dag is
    aantoonbaar incompleet.
  - `Skeleton`-rijen tijdens het laden in plaats van een lege staat ("an empty
    state that turns into a list flashes a lie"), en drie verschillende lege
    staten: niets geïmporteerd, niets in deze weergave, of een filter dat alles
    wegfiltert - die laatste noemt de actieve filters bij naam.
  - Detailscherm: `Sheet` (bottom sheet onder `bp-md`, dialoog erboven), met
    het bedrag als `amount-hero` en - noodzakelijk gevolg van de chip-keuze -
    een categorie-`Select` bovenin. Dit is nu de manier om één transactie te
    categoriseren. Terugkerend gebruikt hetzelfde component en profiteert mee.

  **Drie bewuste afwijkingen van het design system, elk gemeten:**
  1. *Categorie blijft zichtbaar tussen `bp-md` en `bp-lg`.* Het design system
     laat daar zowel categorie als rekening vallen, maar die richtlijn gaat uit
     van een `SideNav` die 248px opeet; deze app heeft een topbalk en dus die
     ruimte niet nodig. Gemeten op 900px past de chip ruim. Alleen de
     rekeningkolom valt weg onder `bp-lg`. Op een pagina die over categoriseren
     gáát is een band van 256px zonder categorie de verkeerde besparing.
  2. *AI-voorstellen accepteren/afwijzen staat in een kolom op het AI-tabblad*,
     alleen op desktop. Dat is geen categorie-picker maar een bevestiging van
     een voorstel (zoals "Overnemen" op Regels). Op mobiel opent de rij het
     detailscherm.
  3. *Selectie met checkboxes is desktop-only.* `TransactionRow` heeft geen
     plek voor een checkbox en een `<button>` in een `<button>` is ongeldig;
     de gegroepeerde inbox is op mobiel de bulkweg.

  **Twee echte bugs gevonden door te meten in plaats van te kijken:**
  - `Amount` kreeg het volledige `sign`-contract van het design system
    (`auto`/`always`/`none`), inclusief de verborgen `.bt-sr`-tekst ("min ")
    die het design system zelf ook rendert. Daarna liepen **Rapportage en
    Terugkerend** horizontaal over op 390px - pagina's die niet waren
    aangeraakt. Diagnose door de committed staat terug te zetten, te
    herbouwen en opnieuw te meten (die was groen), en daarna elk element te
    vergelijken: `overflow-x: auto` klipt een `position: absolute`-nakomeling
    níét als de scroll-container zelf niet gepositioneerd is, dus die
    verborgen spans werden tegen het *initial containing block* gelegd en
    rekten het document tot exact 541px - precies de gemeten `scrollWidth`.
    Fix: `position: relative` op `.bt-table-wrap` (de enige toevoeging aan die
    geporte regel, met die uitleg erbij).
  - De bedragkolom viel op 900px net buiten beeld doordat de
    tegenpartij-kolom een vaste `max-w-[28rem]` had. Opgelost met
    `width:100% + max-width:0` op die cel - de enige combinatie die een
    tabelcel de rest laat opnemen én onder zijn eigen inhoud laat krimpen.
    Daarvoor kreeg `Column` een `className`-veld. Nagemeten op 780/900/1024/
    1440px: tabelbreedte is nu exact de containerbreedte, geen interne scroll,
    en de rekeningkolom verschijnt op precies 1024px.

  **jsdom heeft geen `matchMedia`**, en de pagina leest nu breekpunten tijdens
  het renderen. Een polyfill staat in `src/test/setup.ts` (alles rapporteert
  "matcht niet", dus tests landen op de desktoplayout); `Transactions.test.tsx`
  overschrijft hem per test om alle drie de layouts te dekken.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 134/134 (was 121 - de vijf
  bestaande gegroepeerde-inbox-tests bleven ongewijzigd slagen, wat aantoont
  dat die functionaliteit de herbouw heeft overleefd), `vite build` schoon,
  backend 337/337 en ruff schoon (geen backend-bestand aangeraakt). Live op
  `:8000`: de 56-combinatie Playwright-ronde groen, plus screenshots van alle
  drie de layouts in licht én donker, het detailscherm als dialoog én als
  bottom sheet, en de selectiebalk.

  **Niet live gezien**: de gegroepeerde inbox met echte data - de inbox is
  momenteel leeg en het tijdelijk ongecategoriseerd maken van een paar echte
  transacties werd geblokkeerd. Die weergave is wel door vijf tests gedekt en
  haar logica is inhoudelijk ongewijzigd gebleven.

- **Alle pagina's herbouwen — Fase 1: de navigatieschil** (2026-09-23). Start van
  een traject van elf fases om ook de overige dertien pagina's vanaf de grond op
  het design system te bouwen (plan besproken en goedgekeurd; volgorde "dagelijks
  gebruik eerst"). De schil gaat eerst, omdat elke pagina daarna in zijn
  definitieve frame wordt gebouwd: de beschikbare breedte verandert met 248px.

  `components/nav.tsx` (`TopBar`, `SideNav`, `BottomNav`) bestond sinds fase 3
  van de vorige ronde maar werd nergens gebruikt. Nu wel:
  - **Desktop** (`bp-md` en hoger): `SideNav` van 248px, `sticky top-0 h-screen`
    zodat de kolom zijn eigen overflow scrollt zonder dat de inhoudskolom een
    handmatig bijgehouden marge nodig heeft. Drie groepen, die de bestaande
    `PRIMARY`/`SETTINGS`-splitsing volgen. Het instellingen-dropdownmenu is
    daarmee verdwenen: alles staat gewoon in de kolom.
  - **Mobiel**: `BottomNav` met vier bestemmingen plus "Meer", dat een `Sheet`
    opent met de resterende tien. Vier-plus-meer is wat op een telefoon past
    zonder dat labels afkortingen worden.
  - `TopBar` op beide breedtes, met de paginanaam en rechts thema, uitleg en het
    gebruikersmenu.
  - Het versienummer staat onder "Budget Tracker" in de zijbalk, niet naast de
    paginatitel: daar las het als "Transacties dev", alsof het bij de pagina
    hoorde in plaats van bij de build. Op mobiel, waar geen zijbalk is, staat
    het onderaan de "Meer"-sheet.

  **`NavItem` kreeg een `to`** zodat `SideNav`/`BottomNav` echte router-links
  renderen in plaats van knoppen — navigatie wil middelklik, "openen in nieuw
  tabblad" en een href in de statusbalk. Dat is dezelfde uitbreiding die het
  design system zelf al op `Button` heeft (`href` → `<a>`). Meevaller:
  `NavLink` zet zelf `aria-current="page"`, en precies daarop haakt de
  actieve-staat-CSS van beide componenten al in, dus dat hoefde niet bedraad.
  `SideNav` kreeg daarnaast een `header`-slot voor het logo; het design system
  heeft er geen, maar het scherm dat deze kolom toont moet ook zeggen bij welke
  app hij hoort, en de balk ernaast is bezig de pagina te benoemen.

  **De topbalk is nu de `<h1>` van de pagina** en Transacties heeft zijn eigen
  `<h1>` laten vallen — "Transacties" stond anders twee keer binnen 60px. Wat
  overblijft is de regel die alleen die pagina kan schrijven (hoeveel er in het
  huidige filter zit). Let op voor de volgende fases: de andere twaalf pagina's
  hebben hun `<h1>` nog. Bij een deel is dat terecht omdat hij méér zegt dan het
  navigatielabel (Overzicht toont de gekozen maand, Budget het jaar, Regels
  "Categorisatieregels"); bij de rest is het dubbelop en verdwijnt hij tijdens de
  herbouw van die pagina. Tot die tijd staat er op die pagina's bewust een
  dubbeling.

  **Eén valstrik vermeden door te meten in plaats van te stapelen**: op de
  `SideNav` stond eerst `hidden md:flex`, maar `.bt-sidenav` zet zelf
  `display:flex` en Tailwind's `hidden` is even specifiek — welke wint hangt dan
  af van de volgorde in de gegenereerde stylesheet. Vervangen door de
  `!mobile`-guard die er toch al was, zodat één ding de beslissing neemt.

  **De botsing die het plan voorspelde, gemeten in plaats van aangenomen**: het
  zwevende blok linksonder (`HelpReturn` + `PageHelp`) claimde dezelfde hoek als
  de nieuwe `BottomNav`. Opgelost door de stapel op mobiel te laten beginnen op
  `calc(var(--size-bottom-nav) + var(--space-4))`, en `main` daar evenveel
  onderruimte te geven. Nagemeten op 390/600/700/767/768/800/1023/1024px: nul
  overlap op elke breedte, precies 16px lucht onder de stapel, en de wissel
  tussen tabbalk en zijbalk gebeurt exact op 768px.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 142/142 (was 134 — nieuw:
  `components/Layout.test.tsx`, 8 gevallen over beide schillen, de "Meer"-sheet,
  het paginatitel-gedrag, de inbox-teller en de demo-banner), `vite build`
  schoon, backend 337/337 ongewijzigd. Live op `:8000`: de 56-combinatie
  Playwright-ronde groen, plus screenshots van beide schillen in licht én donker
  en van de "Meer"-sheet.

- **Herbouw fase 2 — één grafiekenkit, `recharts` eruit (23 september 2026).**
  De app tekende grafieken op twee manieren: `recharts` op Overzicht en
  Rapportage, en de eigen `components/charts.tsx` (uit het design system) overal
  elders. Twee visuele talen, twee tooltip-stijlen, en `recharts` kent geen
  CSS-variabelen, dus het thema werd er met een JS-palet (`useChartColors`)
  langs de zijkant in gepraat.

  **Wat de meting liet zien.** `recharts` rendert in een vaste `viewBox` die CSS
  vervolgens uitrekt, en dat schaalt de tekst mee. Live gemeten op Rapportage:
  `viewBox="0 0 560 256"` werd 1110px breed getoond — factor 1,98, waardoor de
  11px astekst als 22px op het scherm stond (`tickRenderedHeightPx: 28`). Geen
  enkele kleurcorrectie had dat opgelost; het is een structureel gevolg van de
  vaste viewBox. De eigen kit tekent nu één SVG-eenheid per pixel op de gemeten
  containerbreedte (`useMeasuredWidth`, `ResizeObserver`): na de omzetting
  `scale: 1`, tickhoogte 14px — de maat die de typeschaal opgeeft.

  **Wat erbij kwam in `charts.tsx`:**
  - `BarChart` kreeg een **gegroepeerde modus** (`BarDatum.bars`). Het design
    system kent enkel, gestapeld en polariteit — maar inkomsten náást uitgaven is
    geen stapel (het zijn geen delen van één geheel) en geen polariteit (die
    toont één nettostaaf en verbergt beide bedragen). Kleur volgt de serie, nooit
    de rang binnen de groep.
  - Een nieuwe **`LineChart`**. Het design system heeft er geen, dus hij volgt de
    chart-regels in plaats van een componentbeschrijving: `chart-grid` erachter,
    `chart-axis` voor de ticks, bedragen zonder centen, één tooltip op
    `surface-inverse` die elke serie op het gehoverde punt benoemt, en een
    legenda zodra er meer dan één serie is.
  - `curve: "step"` voor de vermogenslijnen: een banksaldo beweegt pas als er een
    transactie binnenkomt, dus een schuine lijn tussen twee punten zou beweren
    dat het er tussenin gedreven heeft.
  - Eén pad **per ononderbroken reeks**, zodat een gat in de data een gat in de
    lijn is. `connectNulls` zet dat uit waar het klopt (de saldolijn begint pas
    als er een saldo bekend is).

  **Twee labelbotsingen, allebei gevonden door te meten in plaats van te kijken.**
  Na de omzetting overprintten de x-labels elkaar. De stride die bepaalt hoeveel
  labels je overslaat ging uit van een vaste 46px, maar de vermogensgrafiek zet
  er `01-01-2026` neer: op 1440px liepen de eerste twee labels 11px over elkaar
  heen. De stride komt nu uit het breedste label dat die grafiek daadwerkelijk
  tekent (6,2px per glyph bij de 11px tickfont, plus 18px lucht).

  Een tweede poging maakte het erger en dat is leerzaam: de randlabels naar
  binnen schuiven leek veilig ("een duw is hoogstens een half label"), maar de
  stride reserveert precies één labelbreedte tussen twee buren, dus een duw van
  een half label eet daar recht doorheen — gemeten −20px in plaats van −11px.
  De werkende oplossing reserveert de ruimte vóóraf: het plot stopt een half
  label vóór de rechterrand, zodat het laatste label gecentreerd binnen de kaart
  past. Bij `BarChart` gebeurt dat alleen wanneer de stride ook echt op de
  laatste band landt — anders zou er op elke andere breedte een zichtbaar lege
  marge overblijven. Nagemeten op 390/768/1024/1440px × Overzicht en Rapportage
  (4 grafieken): nul overlappingen, nul labels buiten de tekenrand, kleinste gat
  19px.

  **Wat eruit ging:** `recharts` (dependency), `components/ChartTooltip.tsx`
  (+ zijn test), `useChartColors` en `CHART_BASE` uit `Theme.tsx`,
  `dateTooltipLabel` uit `format.ts`, en de `charts`-chunk uit `vite.config.ts`
  — die bestond alleen om `recharts` en zijn `d3-*`/`victory-vendor`-boom apart
  te houden. Bundel: de `charts`-chunk was 399.102 bytes en is helemaal weg;
  totale JS van ~892K naar 516.923 bytes ruw (157.898 gzip). Het thema loopt nu
  overal via CSS-variabelen, zoals de rest van de app.

  **De tooltip was onleesbaar, en het meten wees twee losse oorzaken aan.**
  Gemeld na oplevering: "de tekst als je over de chart hovered is bijna niet
  leesbaar". Gemeten contrast tussen de tekst en de tooltipachtergrond: 1,75 in
  licht en 1,66 in donker, waar AA 4,5 vraagt — terwijl de datumkop in dezelfde
  tooltip op 14,36 zat. Oorzaak: de regels hergebruikten `.bt-legend__item` voor
  de swatch-en-label-opmaak, en die klasse zet `color: var(--ink-secondary)` —
  een grijs voor een *lichte* achtergrond. Dat is een kleurregel op het element
  zelf en wint dus van de `--ink-inverse` die `.bt-tooltip` doorgeeft. Vervangen
  door een eigen `.bt-tooltip__row` die de kleur erft: 14,36 en 15,39.

  Bij het nameten viel het tweede geval op, dat met het blote oog al was
  overgeslagen: de kleurstippen zelf zaten tussen 1,02 en 2,53 tegen de
  tooltipachtergrond (AA vraagt 3,0 voor een niet-tekstueel element), en de
  saldolijn — `--ink-primary`, dus zwart in licht en wit in donker — was op 1,12
  respectievelijk 1,02 letterlijk onzichtbaar. Die kleuren zijn gekozen om tegen
  de pagina te lezen, niet tegen een omgekeerd vlak. Opgelost met een ring van
  de tooltip-inkt om de stip (`color-mix(... currentColor 60% ...)`), zodat de
  vorm terugkomt zonder dat de stip een andere kleur gaat melden dan de lijn.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 144/144 (nieuw:
  `components/charts.test.tsx`, 10 gevallen — dat een gat de lijn breekt en
  `connectNulls` hem sluit, dat `curve: "step"` `H`/`V` tekent en de standaard
  `L`, dat de legenda pas bij twee series verschijnt, en dat een groep één staaf
  per serie krijgt in de kleur van die serie, en dat de tooltiprijen niet de
  legendaklasse dragen — die laatste faalt op de oude code met "expected 2, got
  0"), `vite build` schoon, backend
  337/337 ongewijzigd. Live op `:8000`: de 56-combinatie Playwright-ronde groen,
  de labelmeting hierboven, en beide tooltips getest met echte muisbewegingen —
  die werken nu wél synthetisch, omdat het onze eigen SVG is en niet die van
  `recharts`.


- **Herbouw fase 3 — Overzicht op het design system (23 september 2026).**
  De laatste pagina van de dagelijks-gebruik-groep. De grafiek was in fase 2 al
  omgezet; dit ging over de rest.

  **Belangrijk voor wie hierna verder bouwt**: de eerste versie van deze fase
  *gebruikte* de componenten van het design system maar volgde zijn regels niet, en
  dat is bij de review terecht teruggekomen. De component-README's in de export
  (`components/<Naam>/README.md`) staan vol "Do"- en "Don't"-regels die nergens in
  de code zichtbaar zijn. Onderdeel van een fase is ze lézen, niet alleen de
  component importeren. Wat er mis was:

  1. **StatTile.** Het design system heeft een expliciet kanaal voor verandering —
     pijl plus getal, gekleurd via `deltaGoodWhen` — met als reden: "direction and
     judgement are separate channels, so the tile never colours a 12% drop in
     spending red". De eerste versie negeerde dat en zette de hele vergelijking als
     gekleurde zin in de caption, met een zelfverzonnen `captionTone` en een
     zelfverzonnen tweede voetregel `note`. Nu rijdt de vergelijking op `delta` +
     `deltaGoodWhen` (`"down"` op de uitgaventegel) en is de caption weer wat het
     README voorschrijft: waar tegen vergeleken wordt.
  2. **`sign`.** Het design system: `sign="always"` op een netto dat beide kanten op
     kan, `"none"` op totalen en saldi. De oude `Kpi` gaf nooit een teken mee — en
     daardoor stond een negatief maandresultaat er al die tijd als **"€ 1.400,00"**
     in plaats van **"− € 1.400,00"**. Dat is geen opmaakdetail: de tegel beweerde
     dat je maand positief was terwijl hij ruim duizend euro negatief is.
     Gevonden door de regel te volgen, niet door ernaar te kijken.
  3. **Banners stapelden.** "Don't stack banners. Two problems at once means one
     banner naming both." De pagina rende twee losse banners onder elkaar. Nu is er
     één `Attention`-component dat er hoogstens één toont, met een `title` en een
     actie — want "a problem you cannot act on is a `caption`, not a banner".
  4. **De budgetmeters lieten kleur het werk doen.** Met `showLegend={false}` en
     `caption={false}` bleef alleen de vulkleur over om te zeggen of een categorie
     over budget was, terwijl het systeem zegt: "Always keep either the badge or the
     caption. The colour of the fill is the third channel, never the first."
     `ProgressMeter` tekent nu zijn eigen bedragen en zijn eigen statusbadge, en de
     handgemaakte regel eromheen is weg. De "geen budget"-rij tekende bovendien een
     nepmeter met een hard ingetypte kleur; die is vervangen door de tekst, want elke
     staat die `ProgressMeter` kent veronderstelt dat er een limiet ís.
  5. **ISO-datums in lijsten.** "`d MMM` in lists, relative only for today and
     yesterday. Never a bare ISO date in the UI." Er stond "14-09-2026". `dayLabel()`
     bestond al in `format.ts` en werd hier niet gebruikt; nu wel ("Vandaag", "14 sep").
     Beide lijsten bevatten inkomsten én uitgaven, dus ze krijgen ook `sign="always"`.
  6. **EmptyState zonder glyph.** De bundel tekent de mark altijd, met `list` als
     terugval; onze versie liet hem weg als je geen `icon` meegaf, en dat was op vier
     van de vijf plekken het geval. `icon` heeft nu diezelfde default — dat repareert
     het in één keer op elke pagina die er een toont.

  **Wat er verder veranderde.** `Kpi` is weg; de rekenregel eromheen is ongewijzigd
  overgezet naar `comparison()`, inclusief de `reference < 50`-drempel die het
  verschil als bedrag toont in plaats van als percentage — die staat er omdat het gat
  tussen twee bankexports ooit "+79584%" opleverde. Dat bedrag rijdt nu mee in
  hetzelfde deltakanaal (zelfde pijl, zelfde kleurlogica) via één toevoeging aan
  `StatTile`: `deltaLabel`, dat alleen de eenheid vervangt. De tweede toevoeging is
  `display`, voor de budgettegel die "—" leest tot er een budget is — `Amount` zou
  daar een stellig "€ 0,00" van maken. Dat zijn de enige twee afwijkingen van de
  props die het design system zelf beschrijft, en ze staan als zodanig in de code.

  De twee lijsten draaien op `bt-txrow`, met één stylesheet-toevoeging
  (`bt-txrow--static`) omdat de rij van het design system altijd een knop is en deze
  twee lijsten niet klikbaar zijn. Ze krijgen `-m-4` om de padding van de `Card`
  heen: een rij die vóór de kaartrand stopt is precies het blok-in-blok waar deze
  herbouw vanaf moet. Verder: kleurstippen → `CategoryChip`, maandpijlen →
  `IconButton` met de chevron-glyphs, losse tekstklassen naar de typeschaal, en de
  `Spinner` vervangen door een skeleton in de vorm van de pagina.

  **Twee dingen gemeten in plaats van bekeken.** De captionregel wrapte op precies
  één van de vier tegels, waardoor de "verwacht"-regel daar 16px lager stond dan bij
  de buren — zichtbaar als een scheve rij, en pas verklaard door de foot-hoogtes uit
  te lezen (16/16/32/16 op 1440px). Opgelost door het bedrag naar het deltakanaal te
  verhuizen, zodat de caption op elke tegel dezelfde korte zin is. En de tegelrij
  ging van `lg:grid-cols-4` naar `xl:grid-cols-4`: op 1024px zijn vier tegels ~190px
  breed en wrapte élke caption. Nagemeten op 390/768/1024/1440px: tegels binnen een
  rij overal exact even hoog.

  Ook nagemeten, omdat een screenshot het tegendeel leek te zeggen: de deltakleuren.
  Uitgaven +97% is `negative`, inkomsten +€ 30,00 is `positive`, netto −€ 700,00 is
  `negative` — precies wat `deltaGoodWhen` hoort te doen.

  **Wat bewust is blijven staan**, met de reden die al in de code stond: de
  mediaan-tot-dezelfde-dag als vergelijkingsbasis (een halve maand tegen hele maanden
  las ooit als "62% minder uitgegeven" terwijl het gelijk-om-gelijk 95% *meer* was),
  `PeriodProgress` één keer voor de hele pagina, de `tone="recessed"` van de
  Positie-kaart, en de altijd gerenderde maar `invisible` "Naar laatste maand"-knop.
  In die Positie-kaart staan de twee cijfers op `bt-stat__label` + `amount-lg` maar
  *zonder* de `bt-stat`-box: een omrande tegel in een omrande kaart is nesting.

  **`Card` gelijkgetrokken, en dat raakte alle veertien pagina's tegelijk.** Het
  design system zegt: "One `display-lg` per screen, at most. Card titles are
  `display-sm`, section headings inside a card are `heading`." Onze kaarttitels
  stonden op 14px — een stap *onder* de koppen ín de kaart. De regel stond al correct
  in `design-system.css` (`.bt-card__title`, 20px); het component gebruikte hem alleen
  niet en schreef eigen Tailwind-klassen.

  Bij het omzetten bleek de titel niet het enige: de `Card` bouwde een eigen
  `<header>` met eigen padding en een `border-b` bóven een apart gepadde body, terwijl
  de bundel één `bt-card` met één padding en een `bt-card__head` zonder scheidingslijn
  kent. Dat is letterlijk een doos in een doos — en het is exact de klacht die eerder
  als "bijna elke pagina lijkt wel blokken in blokken te hebben" is gemeld. De
  `Card` volgt nu het model van de bundel; `tone="recessed"` blijft als app-uitbreiding
  bestaan, met dezelfde reden als altijd (gestippelde rand, want in het lichte thema
  liggen canvas en surface drie procent uit elkaar en is kleur alleen niet zichtbaar).

  Eén gevolg om te onthouden: de dashboardlijsten trokken zich met `-m-4` uit de
  padding van de kaart. Nu de kop binnen diezelfde padding valt, moest dat `-mx-4
  -mb-4` worden — anders staat de eerste rij tegen de kaarttitel aan.

  Nagelopen op alle elf pagina's met kaarten (screenshot + gemeten `fontSize`): overal
  20px, nergens zijwaarts scrollen. **Wat nu zichtbaar overblijft en per pagina moet
  worden opgelost**: een `DataTable` in een `Card` tekent nog steeds twee randen om
  dezelfde inhoud (`bt-table-wrap` binnen `bt-card`). Dat was er al, maar het valt nu
  meer op. Regels, Rapportage en Importeren hebben er last van; het hoort thuis in de
  fase die die pagina herbouwt.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 158/158 (nieuw:
  `pages/Dashboard.test.tsx`, 14 gevallen — deze pagina had er geen). Vier ervan zijn
  als regressietest tegengehouden door de regel die ze bewaken tijdelijk te slopen:
  zonder de `< 50`-drempel valt het bedrag om (1 test), zonder `display` het streepje
  (1), en zonder `deltaGoodWhen` vallen er drie tegelijk om — waaronder "kleurt een
  daling in uitgaven niet rood", precies het geval waar het design system die prop
  voor heeft. `vite build` schoon,
  backend 337/337 ongewijzigd. Live op `:8000`: de 56-combinatie Playwright-ronde
  groen, plus screenshots in licht, donker en op 390px.

  **Eén valkuil voor de volgende fase**: `beforeEach(() => vi.mocked(api.get).mockReset())`
  geeft de mock terug, en vitest behandelt de returnwaarde van een `beforeEach` als
  opruimfunctie — hij riep dus `api.get()` aan zonder argumenten, en alle elf tests
  vielen om op `path.includes is not a function`. Accolades eromheen.

- **Herbouw fase 4 — Budget op het design system (23 september 2026).**
  Begon als "de jaarmatrix op `DataTable` zetten" en eindigde als een herontwerp,
  omdat een meting op de echte data liet zien dat die matrix het verkeerde scherm was.

  **De meting die het gesprek veranderde.** Van de 27 categorieën dragen er **10** een
  standaard maandbudget (`default_monthly_budget` op de categorie zelf: Boodschappen
  € 400, Rekeningen € 1.500, …), de overige 17 hebben er geen. En in heel 2026 wijkt
  **precies één cel** van dat standaardbedrag af: Boodschappen september, € 350 in
  plaats van € 400. De matrix van 288 invoervelden bestond dus om een uitzondering te
  huisvesten die ongeveer één keer per jaar voorkomt. Het werkelijke model is: *een
  categorie heeft een maandbudget, en soms wijkt één maand af.*

  **Wat het geworden is: twee weergaven achter een `Segmented`.**

  - **Per maand** (de standaard) — een maandkiezer en daaronder een `BudgetCard` per
    categorie, in het raster dat het design system daarvoor opgeeft: één kolom op
    mobiel, twee vanaf `bp-lg`, drie op een breed scherm. De kaart toont wat er *over*
    is, niet wat er uitgegeven is ("€ 267,60 over beats € 182,40 besteed for every
    decision a person is about to make"), met de meter eronder die dezelfde staat in
    woorden herhaalt. Gesorteerd op hoe dicht een budget bij zijn limiet zit, zodat
    bovenaan staat wat aandacht vraagt. Het maandbedrag is direct in de kaart te
    bewerken.
  - **Heel jaar** — de matrix, ongewijzigd in wat hij doet, maar nu op `DataTable`.

  **Een categorie zonder budget is geen budget van nul.** `ProgressMeter` kent alleen
  `ontrack`, `near` en `over`, en die veronderstellen alle drie dat er een limiet is:
  een categorie zonder budget meldde "€ 640,50 over het budget" en liet datzelfde
  bedrag tegelijk zien alsof het nog beschikbaar was. Zulke kaarten tonen nu het
  uitgegeven bedrag in `muted` met "nog geen budget", en geen meter. Dezelfde fout was
  in fase 3 op het Overzicht al opgelost; hij kwam via een ander component terug.

  **`DataTable` kreeg er twee dingen bij** die Rapportage en Terugkerend ook nodig
  hebben: `stickyFirst` (de rijkop blijft staan terwijl de rest zijwaarts scrolt) en
  `foot` als rauwe `<tr>`-elementen — bewust niet als getypeerde vorm, want een
  voetregel is geen tweede `R`.

  **Geen `Card` meer om de tabel.** `bt-table-wrap` ís al het oppervlak, de rand en de
  radius; hem in een kaart zetten tekende twee randen om hetzelfde. Dat is meteen het
  antwoord voor Rapportage en Importeren, waar dezelfde dubbeling staat.

  **Vijf tegels naast elkaar, een bewuste afwijking.** Het design system begrenst een
  tegelrij op vier. Twee tussenstappen zijn geprobeerd en allebei afgekeurd bij de
  review: twee losse rasters van 3 en 2 (elk raster verdeelt zijn eigen breedte, dus de
  onderste tegels werden bréder dan de bovenste), en daarna één raster van drie
  kolommen dat naar 3 + 2 wikkelde. Gemeten voordat het werd besloten: het breedste
  bedrag is 118px, een tegel heeft er met padding 150px nodig, vijf plus de
  tussenruimtes 814px — tegen 1142px beschikbaar. Onder `bp-xl` wikkelen ze alsnog.

  **De invoercellen: drie keer bijgestuurd, elke keer door te meten.**
  1. Eerst `bt-input--amount`, omdat dat de typografie is die het systeem voor geld
     voorschrijft. Dat werkte niet: `bt-input` zet de `border`- en `font`-shorthands,
     en een shorthand overrulet elke utility ernaast — tachtig omrande vakjes met hun
     bedragen afgeknipt tot "350.". Nu alleen de `amount-sm`-typografie.
  2. Daarna knipten 27 van de 276 cellen nog steeds af: de cel was 78px, maar na de
     leespadding hield de input er 48 over waar "1.600,00" er 62 nodig heeft.
  3. En de velden toonden de ruwe API-waarde ("1600.00"), de enige notatie die deze app
     nergens schrijft. Het veld heeft nu drie toestanden: terwijl je typt letterlijk
     wat je typte (een half afgemaakte "12," moet blijven staan), met focus het exacte
     bedrag zonder duizendtalpunten (dat is wat je typt, en het scheelt 14px), en in
     rust hele euro's. `parseAmount` accepteert beide conventies terug, zoals het
     systeem vraagt: de laatste scheiding is de decimaal, alles daarvoor groepeert —
     behalve bij precies drie cijfers erachter, want "1.600" is zestienhonderd.

  **Hele euro's in de matrix, en waarom.** De matrix was 1296px breed waar 1142px
  beschikbaar is. De meting wees aan waar die 154px zaten: de langste figuur is
  "15.000,00" op 63px, dezelfde figuur zonder centen is 43px, en dertien kolommen maal
  dat verschil ís de overflow. Met hele euro's past het jaar vanaf **1280px** in beeld,
  met de categorienaam volledig en zonder één afgeknipte cel. Daaronder scrolt de
  tabel in zijn eigen wrapper — wat het systeem voor tabellen expliciet toestaat — en
  daar is nu de maandweergave voor, die op elke breedte past.

  **`Segmented` liet niet zien wat geselecteerd was — een echte bug, en de derde keer
  dat dezelfde valkuil toesloeg.** De stylesheet styleert
  `.bt-seg__item[aria-checked="true"]`, want de `SegmentedControl` van het design
  system is een radiogroup. Dit component rendert een tablist met `aria-selected` —
  op zichzelf een even geldig patroon — en zette de actieve stijl daarnaast met
  utility-klassen. Die verliezen: `.bt-seg__item` zet `background`, `color` én de
  `font`-shorthand, Tailwind's `bg-surface-raised`/`text-ink-primary`/`font-medium`
  zijn even specifiek, en `design-system.css` wordt ná Tailwind geïmporteerd. Gemeten
  op de draaiende app: de geselecteerde en niet-geselecteerde knop hadden **identieke**
  achtergrond, kleur en gewicht, en verschilden alleen in een schaduw op een
  transparante ondergrond.

  Dezelfde botsing had eerder al `Card`'s `bg-surface-raised` stil laten verdampen en
  de budgetcellen in omrande vakjes veranderd. De regel die eruit volgt: **laat de
  stylesheet de staat dragen, plak er geen utility naast.** De CSS keyt nu op beide
  spellingen, zodat de ARIA-keuze en de opmaak niet meer uit elkaar kunnen lopen.

  Dit was in jsdom onzichtbaar — daar wordt geen CSS geladen, dus een component
  waarvan de actieve opmaak niets doet slaagt gewoon voor zijn tests. De unit-test legt
  daarom vast wat in de markup te zien is (de staat hangt aan het attribuut, en geen
  utility claimt hetzelfde werk); het andere deel wordt gemeten op de draaiende app
  door `verify_segmented.mjs`, dat van elke `Segmented` de computed achtergrond, kleur
  en gewicht van beide knoppen vergelijkt. Dat script is tegen de kapotte CSS gedraaid
  en faalt daar zoals het hoort.

  **Verder**: het onboardingblok → `Banner tone="info"` mét de actie die eruit leidt
  ("Neem 2025 over"), kleurstip → `CategoryChip` met `chart-other`, `Spinner` →
  skeleton in de vorm van de pagina, `StatTile`'s `label` neemt een node zodat de
  `Explain` náást het label staat in plaats van op een eigen regel eronder, en de
  eigen `<h1>` ("Budget 2026") is weg omdat de topbalk al "Budget" zegt en het jaar in
  de jaarkiezer staat.

  **Wat bewust is blijven staan**: leeg ≠ nul (leeg wist het budget, 0 betekent "hier
  mag niets heen" en telt wél mee), opslaan-op-blur, de terugrol bij onleesbare
  invoer, `Totaal uitgaven` telt alleen uitgaven, jaar `+1` altijd aanbieden, en
  kopiëren vult alleen lege maanden.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 178/178 (nieuw:
  `pages/Budget.test.tsx`, 17 gevallen — deze pagina had er geen). Zeven regels zijn
  als regressietest tegengehouden door ze tijdelijk te slopen: de Nederlandse weergave
  (3 tests), de duizendtalregel, het onderscheid leeg/nul, de uitgaven-filter in de
  voet, de "geen budget"-kaart, de sortering op urgentie, en de maandweergave als
  standaard (5 tests). `vite build` schoon, backend 337/337 ongewijzigd. Live op
  `:8000`: de 56-combinatie Playwright-ronde groen, plus gemeten dat de matrix vanaf
  1280px nul overflow heeft en nul afgeknipte chips, en dat de maandweergave op 390px
  en 1440px zonder zijwaarts scrollen past.


- **Herbouw fase 5 — Rapportage vanaf de grond (23 september 2026).**

  **Twee keer verkeerd gedaan, en allebei het vermelden waard.**

  De eerste poging *verbouwde* de bestaande pagina: tabellen omgezet, kleuren
  vervangen, een banner ingezet — maar de structuur bleef staan. Vijf kaarten met elk
  een prose-blok van vijf à zes regels erboven, een zelfverzonnen tabel-met-balkkolom
  waar het systeem een ring voorschrijft, en de kerngetallen verstopt tussen de uitleg.

  De tweede poging herbouwde de inhoud, maar liet **alles in `Card`s staan** — en dat
  was de tweede terechte opmerking. Bij het nakijken bleek waarom: **het design system
  heeft helemaal geen generieke `Card`.** De 31 componenten bevatten `BudgetCard` en
  `AccountCard`, en `bt-card` komt in de hele bundel exact één keer voor: ín
  `BudgetCard`. Een kaart is daar één *ding* (een budget, een rekening) dat in een
  raster ligt — geen omhulsel om een paginasectie. Onze `Card` is volledig zelfbedacht.

  Wat het systeem wél doet, letterlijk in zijn eigen previews:

  ```js
  block(title, note, node) →
    stack(gap: space-2): heading(16px) + caption + het ding
  // en tussen blokken: stack(gap: space-6)
  ```

  Dus een sectie is een kop, een regel context en de inhoud, en secties worden
  gescheiden door **ruimte** (`space-6`), niet door een doos. Dat staat ook in de
  README: "`space-6` and above separate whole sections." De dingen die wél een eigen
  oppervlak hebben brengen het zelf mee — `bt-stat`, `bt-table-wrap`, `bt-card` in een
  `BudgetCard`.

  **Dit verklaart de "blok in blok"-klachten met terugwerkende kracht.** Een
  `DataTable` heeft zijn eigen rand, achtergrond en radius; die in een omrande `Card`
  zetten tekent twee dozen om dezelfde inhoud. Elke ronde waarin dat symptoom werd
  weggepoetst behandelde het gevolg, niet de oorzaak.

  Er is nu een `Section` in `ui.tsx` die dat blok-patroon is. Rapportage gebruikt hem;
  `Card` staat er nog voor de twaalf pagina's die hem nog gebruiken, en verdwijnt daar
  per fase. **Dat is werk dat nog open staat, app-breed.**

  **Wat de pagina nu is**, van boven naar beneden:

  - Een **periodebalk** (geen kaart — hij werkt op alles eronder in plaats van er een
    van te zijn): `Segmented` met Dit jaar / Dit kwartaal / Deze maand / Aangepast,
    plus de twee datumvelden. Zelf een datum kiezen zet de strip op Aangepast.
  - **Vier `StatTile`s**: Uitgegeven, Ontvangen, Netto en Vaste lasten. "The number is
    the interface" — die cijfers stonden eerder pas halverwege de pagina, in
    handgemaakte `<p>`-paren binnen een kaart.
  - **Waar het geld heen ging**: een `Section` met een `DonutChart` met zes bogen en een "Overig"-staart,
    met de legenda ernaast die de bedragen draagt. Dat is precies wat het systeem
    voorschrijft — "the legend is not optional and not decorative: it is where the
    amounts live" — en waarom de ring op zes stopt: "a ring of twelve slivers is a
    colour-matching exercise". Daarnaast een **"Toon als tabel"**, want het systeem
    vraagt van elke grafiek een tabelweergave, en dat is meteen de plek waar de hele
    staart wél leesbaar is. De oude pagina had de ring ooit vervangen door een tabel
    met balken omdat "de grafiek maar een handvol categorieën kon tonen" — het systeem
    had daar al een antwoord op.
  - **Vast en variabel**: dezelfde gestapelde staafgrafiek, maar de twee medianen zitten
    nu in de legenda in plaats van in losse `<p>`-paren erboven. "Put the figures in
    the legend whenever the chart's marks cannot be labelled directly."
  - **Trend** en **Vermogen**: de twee lijngrafieken, met hun uitleg achter een
    `Explain` in de kaartkop in plaats van als alinea erboven.
  - **Per rekening**: één kaart met beide `DataTable`s, zonder `Card`-rand eromheen.

  **Alle prose-blokken zijn verdwenen.** Vijf alinea's van vijf tot zeven regels zijn
  `Explain`-tekst geworden. De pagina las als documentatie met grafieken ertussen; het
  systeem vraagt het omgekeerde.

  **`BALANCE_COLORS` waren tien handgekozen hexwaarden, gedeclareerd binnen de
  component** — een nieuwe array bij elke render, en geen van de tien volgde het thema.
  Nu de acht slots van het systeem in volgorde, met `chart-other` voor een negende
  rekening. Die slots zijn getoetst op lichtheid, chroma, CVD-scheiding en contrast in
  beide thema's *in deze volgorde*, wat precies de garantie is die acht lijnen op één
  grafiek nodig hebben.

  **Eén gemeten bug erbij.** De ring en zijn legenda stonden op `flex-wrap: nowrap`;
  op 390px is dat samen 2px breder dan de pagina, en die 2px trok het hele document mee
  (`scrollWidth` 392 tegen `clientWidth` 390). De legenda wikkelt nu onder de ring.

  **Verder**: de `<h1>` is weg (de topbalk zegt al "Rapportage"), kleurstippen →
  `CategoryChip`, `#94a3b8` → `var(--chart-other)`, vier `Spinner`s → skeletons,
  EmptyStates met een glyph en een actie, de IBAN in de mono-letter, en de as van de
  vermogensgrafiek toont "1 sep" in plaats van "01-09-2026".

  **Wat bewust is blijven staan**, met de reden die al in de code stond: de trend is
  altijd 24 maanden los van het datumfilter, de voorloop van lege maanden wordt
  afgekapt, `Saldo` is `null` en niet `0` bij ontbrekende data, `Netto` ≠ `Saldo`, en
  de uitgaven worden gesorteerd op het getóónde bedrag in plaats van op netto — die
  twee lopen uiteen zodra er geld terugkomt.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 188/188 (nieuw:
  `pages/Reports.test.tsx`, 10 gevallen — deze pagina had er geen). Vijf regels zijn
  als regressietest tegengehouden door ze tijdelijk te slopen: de staart-vouwing van de
  ring, de 15%-drempel, het teken op de nettokolom, de slotkleuren, en `localIso` (die
  vervangen door `toISOString` zet de snelkeuze "Deze maand" 's avonds op de verkeerde
  dag). `verify_segmented.mjs` dekt nu ook Rapportage. `vite build` schoon, backend
  337/337 ongewijzigd. Live op `:8000`: de 56-combinatie ronde groen, beide tabellen op
  1440px zonder overflow, en de pagina op 390px zonder zijwaartse scroll.


- **`Card` teruggedraaid op Overzicht en Budget (23 september 2026).**
  Na de ontdekking in fase 5 dat het design system geen generieke `Card` kent — en dat
  `bt-card` in de hele bundel één keer voorkomt, ín `BudgetCard` — zijn de twee pagina's
  die in fase 3 en 4 al "af" waren teruggehaald en op hetzelfde patroon gezet.

  **Wat het systeem in zijn eigen previews doet**, en wat nu de regel is:

  | Wat | Hoe |
  |---|---|
  | Een paginasectie | `Section`: een 16px kop, een regel context, de inhoud. Geen doos. |
  | Tussen secties | `space-6` ruimte |
  | Een stapel rijen | `ListFrame` — de rand die de preview van `TransactionRow` eromheen zet |
  | Een lijst van budgetten | Een raster van `BudgetCard`s, één kolom op mobiel |
  | Een tabel | `DataTable`, die zijn eigen oppervlak al meebrengt |

  **Overzicht**: zes `Card`s weg. De twee grafieken staan nu direct op de pagina, de
  budgetlijst is een raster van `BudgetCard`s (met dezelfde "geen budget is geen budget
  van nul"-uitzondering als op de Budget-pagina), en de twee rijenlijsten zitten in een
  `ListFrame` in plaats van in een kaart met negatieve marges. De Positie-sectie was
  een `tone="recessed"`-kaart om te zeggen dat hij niet met de maandkiezer meebeweegt;
  dat zei de badge ernaast al in woorden, wat het enige kanaal is dat altijd draagt.

  **Budget** bleek al goed: die gebruikt alleen `BudgetCard`, en dat is precies waar
  een kaart voor is.

  **`ListFrame` is van `Transactions.tsx` naar `ui.tsx` verhuisd**, want het is de
  frame die het systeem om elke rijenlijst zet — niet iets van één pagina.

  **Gemeten in plaats van aangenomen.** Er is nu een `check_nesting.mjs` dat over alle
  dertien pagina's loopt en elk element met een eigen oppervlak (`bt-table-wrap`,
  `bt-stat`, `bt-card`, `bt-account`) opzoekt dat binnen een ánder omrand oppervlak
  staat. Uitkomst: Overzicht, Transacties, Budget en Rapportage zijn schoon; er staan
  nog **zes** geneste dozen, allemaal een `DataTable` binnen een `Card`, op Terugkerend,
  Importeren, Regels, Categorieën en Rekeningen. Dat zijn exact de fases 6 tot en met 9,
  en dat getal hoort daar naar nul te gaan.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 188/188 ongewijzigd, `vite build`
  schoon. Live op `:8000`: de 56-combinatie ronde groen, `verify_segmented.mjs` groen,
  en screenshots van Overzicht in licht, donker en op 390px.


- **Herbouw fase 6 — Terugkerend vanaf de grond (23 september 2026).**
  Deze keer meteen goed begonnen: eerst gelezen wat het design system voor zo'n scherm
  zegt, daarna gebouwd. Dat leverde twee structurele wijzigingen op die uit dat lezen
  volgden, niet uit het opknappen van wat er stond.

  **`Segmented` → `Tabs`.** Actief / Gestopt / Genegeerd zijn drie *weergaven van
  hetzelfde onderwerp*, elk met een aantal — dat is precies waar `Tabs` voor is
  ("put a `count` on tabs where the size of the set is the reason to switch"). Het
  systeem is er ook expliciet over waar `Segmented` juist *niet* voor is: "don't use
  tabs for a parameter the whole screen depends on, like the period. That is
  `SegmentedControl`." Hier is het omgekeerde het geval.

  **Uitklaprij → `Sheet`.** Een reeks openen gaf een tweede `<tr>` met een tabel erin.
  Het systeem heeft daar één antwoord voor: "use it for a single focused task". En dat
  is wat het openen van een reeks is — beoordelen of de detector gelijk heeft. Dat
  vraagt de spreiding en de intervallen náást elkaar, wat nooit in een tabelrij paste.
  De sheet toont nu drie `StatTile`s (gemiddeld, spreiding, interval), de badges, en
  elke transactie met het aantal dagen sinds de vorige. Bevestigen en negeren zitten in
  de footer, waardoor de tabel zijn hele knoppenkolom kwijt is — en daarmee ook de twee
  `w-[6.5rem]`-hacks die bestonden om te voorkomen dat die kolom sprong.

  **Een echte regelovertreding gevonden: `opacity-60` op gestopte rijen.** Het systeem
  is daar stellig over: "Disabled means `ink-placeholder` text, `border-subtle`, no
  `surface-hover`, and `cursor: not-allowed` — **never opacity on a whole subtree,
  which drags amounts below the contrast floor**." Die dimming is weg; de staat wordt
  gedragen door de "Gestopt"-badge en het woord "niet meer" in de Verwacht-kolom, wat
  twee kanalen zijn die allebei zonder kleur werken.

  **Categoriechips kregen hun eigen kleur.** `RecurringSeries` levert geen kleur mee,
  dus alle chips waren grijs — en het systeem zegt: "A category's colour is usually its
  chart slot, so the same category is the same colour in the list and in the breakdown
  — that consistency is the whole point of the dot." De pagina haalt nu de categorieën
  op en zoekt de kleur op. Een rij identieke grijze stippen is slechter dan geen stippen.

  **Verder**: geen `Card` meer (de `DataTable` is zijn eigen oppervlak), geen `<h1>`
  (de topbalk zegt al "Terugkerend"), `Spinner` → `Skeleton`, het maandtotaal →
  `StatTile`, de losse uitleg-alinea bij Gestopt → `Banner tone="info"`, `formatDate` →
  `dayLabel` ("27 sep"), en onder `bp-lg` vallen de rekening- en categoriekolom weg —
  wat het systeem van een tabel vraagt die een smal scherm moet overleven (gemeten: 7
  kolommen op 1440px, 5 op 390px).

  **Wat bewust is blijven staan**: `expected_on` en niet `next_expected` (dat laatste is
  de momentopname van de laatste detectieronde, en die hier tonen was precies wat deze
  pagina en het dashboard over een gestopte reeks liet verschillen), de badge-voorrang
  Gestopt > Onzeker, en het maandtotaal dat alleen maandelijkse, niet-gestopte,
  niet-genegeerde uitgaven telt.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 198/198 (nieuw:
  `pages/Recurring.test.tsx`, 10 gevallen — deze pagina had er geen). Vier regels zijn
  als regressietest tegengehouden door ze te slopen: `expected_on`, de badge-voorrang,
  het maandtotaal, en de opacity — die laatste toetst de hele rij-subtree, want de
  eerste versie van de test keek alleen naar de `<tr>` en liet een gedimde cel er
  gewoon doorheen. `check_nesting.mjs`: van 6 naar **5** geneste dozen. `vite build`
  schoon, backend 337/337 ongewijzigd. Live op `:8000`: de 56-combinatie ronde groen,
  `verify_segmented.mjs` groen, nul opacity op gestopte rijen, en screenshots van de
  lijst en de sheet in licht en donker.


- **Herbouw fase 7 — Regels vanaf de grond (24 september 2026).**
  De grootste pagina van de app (764 regels) en de enige die al tests had.

  **De voorstellenlijst was handgemaakte `<div>`-rijen** met een eigen breakpoint-truc:
  onder `sm` werden patroon en categorie op twee regels gezet omdat ze samen niet
  pasten. Dat is nu een `DataTable`.

  **Bij de eerste poging ging dat mis, en de review ving het:** "alles zit nu in een
  kolom gepropt". Klopte. In de voorstellentabel stonden patroon, categoriechip én de
  zuiverheidsbadge onder elkaar in één cel; in de regeltabel stonden naam, badges,
  zoekveld, vergelijkingstype én patroon samen in de kolom "Regel" — vijf dingen op twee
  regels. De oude pagina had daar niet voor niets aparte kolommen voor. Een tabel maken
  van een lijst betekent niet de lijstrij in één cel overzetten; het betekent elk feit
  zijn eigen kolom geven. Nu: Patroon | Categorie | Zuiver | Raakt, en Regel |
  Voorwaarde | Categorie | Prioriteit | Toegepast — met de twee tekstkolommen die de
  vrije breedte delen (40/60) en truncaten. Gemeten op 1440px: 702px voor het patroon,
  259 + 384 voor naam en voorwaarde, nul overflow.

  In die voorwaarde-kolom staat het zoekveld bóven het patroon, niet eronder: van boven
  naar beneden gelezen is het één zin ("Omschrijving begint met" → `aldi abc012`).
  Andersom kwam het patroon aan vóór waar het op slaat.

  **Beide `Modal`s zijn `Sheet`s geworden**, dus onderop een telefoon en een gecentreerde
  dialoog vanaf `bp-md`. De impact-cijfers in het voorstel-voorbeeld staan nu in drie
  `StatTile`s (Past op / Wordt gevuld / Overschreven) in plaats van in drie zinnen. Dat
  is dezelfde informatie, maar "het getal is de interface" — en dit is precies het
  scherm waar dat het meest telt: het bestaat door een echt incident (159 matches, 110
  fout) en is er om te laten zien wat accepteren zou doen vóórdat je accepteert.

  **`Segmented` → `Tabs`** voor Openstaand/Afgewezen, om dezelfde reden als bij
  Terugkerend: weergaven van hetzelfde onderwerp, met een aantal.

  **Twee regelovertredingen weg.**
  1. `opacity-50` op uitgezette regels — het systeem: "never opacity on a whole
     subtree, which drags amounts below the contrast floor". Die staat wordt nu
     gedragen door een `Uit`-badge, in woorden.
  2. Het patroon stond in een `<code>` met een eigen achtergrondje. Het plan zei
     "→ `Badge tone=neutral`", maar dat klopt niet bij wat een badge ís ("carries a
     state with an icon and a word"). Een matchpatroon is een string die je teken voor
     teken vergelijkt met wat je bank schrijft — precies waar het systeem de mono-face
     voor reserveert, net als een IBAN of een importbestandsnaam. Het staat nu in
     `mono-sm`.

  **Verder**: geen `Card` meer om de twee lijsten, geen `<h1>` (de topbalk zegt al
  "Regels"), kleurstippen → `CategoryChip` met de echte categoriekleur, `#94a3b8` →
  `var(--chart-other)`, `Spinner` → `Skeleton`, EmptyStates met een glyph en een actie,
  `formatDate` → `dayLabel`, en de prioriteitskolom valt weg onder `bp-lg`.

  **Wat bewust is blijven staan**: de smalle statusregel in plaats van KPI-tegels
  (deze pagina is een reviewwachtrij, geen dashboard), de `SuggestionPreview` vóór
  accepteren, de extra `confirm()` bij een overlappende regel, de undo-toast met
  `bulk-restore`, de "Nooit"-badge op een regel die nog nooit vuurde, en de aparte
  queries voor openstaand en afgewezen.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 201/201. De tien bestaande tests
  in `Rules.test.tsx` slagen nog; drie ervan zochten naar zinnen die nu tegels en een
  banner zijn en wijzen daar nu naar — de regel die ze bewaken (wat accepteren zou
  doen, vóór accepteren) is ongewijzigd. Drie tests erbij, en drie regels als
  regressietest tegengehouden door ze te slopen: de opacity, de mono-letter, en de
  preview-cijfers zelf. `check_nesting.mjs`: van 5 naar **4** geneste dozen. `vite
  build` schoon, backend 337/337 ongewijzigd. Live op `:8000`: de 56-combinatie ronde
  groen, nul gedimde elementen in de tabellen, en screenshots van de lijst en de sheet.


- **Herbouw fase 8 — Categorieën en Rekeningen vanaf de grond (24 september 2026).**
  Twee kleinere pagina's, samen goed voor drie van de vier resterende geneste dozen.

  **Rekeningen had hetzelfde probleem als de regeltabel, maar erger.** De hele pagina
  was één bewerkbare tabel: een naam-input, een beginstand-input en twee checkboxes
  mét hun eigen uitleg, allemaal in tabelcellen — de laatste kolom droeg vijf
  besturingselementen.

  **Eerst te ver doorgeslagen, en de review ving dat:** "moet er echt per se een modal
  zijn?" Nee. Ik had álles naar de sheet verplaatst, ook de twee instellingen, en dat
  is precies wat het systeem *niet* wil. `Switch` is er voor "a setting that takes
  effect the moment it is flipped", met als voorwaarde "use it only where there is no
  Save button" — en omgekeerd, letterlijk: "**don't use a switch inside a `Sheet` that
  has a footer** — the two disagree about when the change happened." De sheet had een
  "Klaar"-knop, dus de schakelaars hoorden daar niet.

  De verdeling is nu: **schakelaars in de rij, tekstvelden in de sheet.** In budget en
  Sparen staan als `Switch` in hun eigen kolom en slaan direct op, zonder de rij te
  openen; naam en beginstand — de twee dingen die typen vragen en uitleg nodig hebben —
  zitten in de sheet. Wat nooit in een tabelcel hoorde was een tekstveld met een
  helpregel, niet een schakelaar.

  Het saldo draagt daarbij geen teken meer: "a balance is a position, not a movement".
  Een negatief saldo krijgt `negative` tone, wat het systeem er expliciet voor aanwijst
  ("the colour plus the account type is clearer than a minus in front of a credit card
  balance").

  **Categorieën** kreeg de `DataTable`, de kleurstip werd een `CategoryChip`, het
  handgemaakte dubbele-kleur-blok werd een `Banner`, en er is nu een lege staat — die
  er eerder helemaal niet was.

  **`Field` kreeg `help` en `error`, en dat legde een echte a11y-fout bloot.** Het
  design system zet die op elk veld (`FieldBase`) met `aria-describedby`; onze versie
  had alleen een label. Bij de eerste poging zette ik de help-tekst binnen de
  `<label>` — en toen werd hij deel van de *naam* van het veld in plaats van de
  beschrijving. Meetbaar: het beginstand-veld kondigde zichzelf aan als "Beginstand
  Saldo vlak vóór de eerste geïmporteerde transactie…" en `getByLabelText("Beginstand")`
  vond het niet meer. De help staat nu buiten het label en bereikt het veld via
  `aria-describedby` op een gekloond kind. Een fout vervángt de help-regel, zodat een
  veld nooit twee dingen tegelijk zegt.

  **Wat bewust is blijven staan**: de beginstand wordt alleen aangeboden bij een bank
  die zelf geen saldo meestuurt (bij ASN zou hij genegeerd worden), de NaN-terugrol bij
  onleesbare invoer, de waarschuwing dat transacties terugkomen in "te categoriseren"
  bij het verwijderen van een categorie, en de dubbele-kleur-melding die alleen op
  handgekozen kleuren slaat — automatische kleuren zijn per constructie uniek, dus een
  waarschuwing daarover zou ruis zijn.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 214/214 (nieuw:
  `pages/Accounts.test.tsx` met 8 en `pages/Categories.test.tsx` met 5 gevallen — geen
  van beide pagina's had tests). Vier regels zijn als regressietest tegengehouden door
  ze te slopen: de beginstand-voorwaarde, de NaN-terugrol, het ontbrekende teken op een
  saldo, en de kleurbotsing-drempel. Twee tests leggen de verdeling vast: de rij draagt
  twee schakelaars en geen tekstvelden, en een schakelaar opent de sheet niet. `check_nesting.mjs`: van 4 naar **1** geneste doos
  — de laatste staat op Importeren, fase 9. `vite build` schoon, backend 337/337
  ongewijzigd. Live op `:8000`: de 56-combinatie ronde groen, `verify_segmented.mjs`
  groen, en nul overflow op beide pagina's op 1440px.


- **Herbouw fase 9 — Importeren vanaf de grond (24 september 2026).**
  De laatste pagina met een `Card` om een tabel, en daarmee het einde van de nesting.

  **De dropzone is nu zijn eigen oppervlak** in plaats van een gestippelde doos binnen
  een kaart. Het design system kent geen dropzone, dus dit blijft eigen werk — maar
  volledig op tokens, en zonder tweede rand eromheen.

  **Bestandsnamen staan in de mono-letter.** Het systeem noemt ze letterlijk naast
  IBANs en betaalkenmerken: "strings a person compares character by character — IBANs,
  payment references, **import filenames**". Dat geldt zowel in de wachtrij als in de
  geschiedenis.

  **De saldo-gat-waarschuwing is één `Banner` die elk gat noemt**, niet één per
  rekening — banners stapelen niet. De kop telt de rekeningen zodra het er meer dan
  één is.

  **Verder**: drie `Card`s → `Section`, geschiedenis → `DataTable` (met de
  Mislukt-kolom die wegvalt onder `bp-lg`), de bestandswachtrij → `ListFrame` met
  `bt-txrow`, `Spinner` → `Skeleton`, geen `<h1>` meer, en de lege staat kreeg een
  glyph en een zin die zegt wat je kunt doen. Het resultaat per bestand blijft een
  `bt-card` — dat is één *ding*, precies waar een kaart voor is.

  **Wat bewust is blijven staan**: proefdraaien behoudt de bestandslijst en invalideert
  niets (er is niets weggeschreven, en je wilt de echte import vaak meteen daarna),
  een echte import wist de lijst en invalideert globaal, en slepen vóégt toe in plaats
  van te vervangen.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 221/221 (nieuw:
  `pages/Import.test.tsx`, 7 gevallen — deze pagina had er geen). Drie regels zijn als
  regressietest tegengehouden door ze te slopen: het toevoegen bij slepen, het behoud
  van de lijst na een proefdraai, en de ene banner voor alle gaten. `vite build`
  schoon, backend 337/337 ongewijzigd.

  **`check_nesting.mjs` staat nu op nul.** Over alle dertien pagina's is er geen enkel
  element met een eigen oppervlak (`bt-table-wrap`, `bt-stat`, `bt-card`, `bt-account`)
  meer dat binnen een ánder omrand oppervlak staat. Dat getal begon op zes toen het
  script werd geschreven, en het is precies de klacht die deze hele herbouw in gang
  heeft gezet: "bijna elke pagina lijkt wel blokken in blokken te hebben".


- **Herbouw fase 10 — AI-instellingen, Back-up, Weergave, API en Login (24 september 2026).**
  De lichtste fase op papier, maar hij legde twee stille bugs bloot die alle vijf de
  pagina's overstijgen.

  **`TextField` bestond niet in deze app, terwijl het design system het wel heeft.**
  Gevolg: AI-instellingen droeg vier hulpteksten als losse `<p>` ónder de velden,
  nergens aan gekoppeld, en de knop legde met een `title`-attribuut uit waarom hij
  uitgeschakeld was — een tooltip zonder zichtbare aanwijzing, met 1,5 seconde
  vertraging, die op touch niet bestaat. Nu zijn het `help`-regels op het veld zelf en
  `error`-regels die de help vervangen zodra de invoer niet klopt.

  **Stille bug 1: `aria-describedby` kwam nooit aan.** In fase 8 kloonde `Field` het
  kind dat het kreeg om de beschrijving eraan te hangen. Dat werkt alleen als dat kind
  *de control is* — en `TextField` geeft een affix-span door, dus de koppeling landde
  op de span en de input had niets. Gemeten op de draaiende app: **0 van de 4** velden
  had een `aria-describedby`. `Field` accepteert nu een functie als `children` en geeft
  de attributen door aan wie de input werkelijk bezit. Na de fix: 4 van de 4.

  **Stille bug 2: `Badge tone="brand"` had geen kleur.** De stylesheet noemt die tint
  `accent`; het component schreef `bt-badge--brand`, een klasse die niet bestaat. Er
  gebeurt dan niets zichtbaars fout — de badge houdt zijn rand en padding en verliest
  alleen zijn tint. Gemeten: transparante achtergrond waar de drie buren hun tint
  droegen. Drie plekken in de app gebruikten hem (Importeren, Terugkerend, Weergave).

  **Daar is nu een vaste controle voor: `verify_classes.mjs`.** Het verzamelt elke
  `bt-*--variant`-klasse die de app op het scherm zet, leest álle selectors uit de
  geladen stylesheets, en meldt elke modifier die nergens gedefinieerd is. Juist een
  modifier is het gevaarlijke geval: de basisklasse styleert het element nog steeds,
  dus het ziet er bijna goed uit. Dit is de derde keer dat component en stylesheet uit
  elkaar liepen (`bt-badge--brand`, `bt-seg__item[aria-checked]` tegenover
  `aria-selected`, en `Card`'s utility-klassen die van een even specifieke regel
  verloren), en de eerste keer dat het meetbaar is. Uitkomst over dertien pagina's:
  **315 klassen gezien, nul wezen** — en tegen de kapotte versie gedraaid meldt het
  `bt-badge--brand — /weergave`.

  **Verder per pagina**: Weergave's drie handgebouwde themaknoppen → `Segmented` (dat
  al bestond, en `self-start` omdat een stack een inline-flex control anders uitrekt);
  Back-up's twee handgemaakte blokken → `Banner` (`negative` en niet sluitbaar — een
  onopgelost gevolg hoort niet weg te klikken) en het bevestigveld → `TextField mono`;
  API hield zijn bewuste keuze om géén padding om de iframe te zetten; Login's
  handgeschilderde accentblok werd `bt-btn--primary bt-btn--full`, zodat SSO eruitziet
  als elke andere hoofdactie. Overal: geen `Card`, geen `<h1>`, `Spinner` → `Skeleton`.

  **Nog een meetscript erbij: `verify_field_names.mjs`.** Het leest de werkelijke
  toegankelijke naam van elk gelabeld veld in Chrome — inclusief het negeren van
  `aria-hidden`, wat jsdom niet doet. Dat is hoe de affix-fout zichtbaar werd: met de
  "%" in de naam kondigde het veld zich aan als "Minimale zekerheid %". Affixen dragen
  nu `aria-hidden`; wat de eenheid betekent staat in de `help`.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 225/225 (vier tests erbij op
  `Field`/`TextField`/`Badge`). `vite build` schoon, backend 337/337 ongewijzigd. Live
  op `:8000`: 56-combinatie ronde groen, `verify_classes` groen (315 klassen),
  `verify_segmented` groen (6 stroken), `verify_field_names` groen (5 velden),
  `check_nesting` nul.


- **De zijnavigatie is inklapbaar geworden (24 september 2026).**
  Gemeld bij de review: "in het design system was ook iets met de navigatie, dat die
  inklapbaar is". Klopte — `SideNav` heeft een `collapsed`-variant (64px in plaats van
  248px, labels als `title` en visueel verborgen tekst), en ons component ondersteunde
  hem al volledig. Hij werd alleen nergens aangestuurd.

  **De twee regels die het systeem erbij geeft, zijn allebei geïmplementeerd:**
  "persist the collapsed state per person" (een keuze gaat naar `localStorage` en wint
  altijd van de automatiek) en "keep it collapsed on narrow desktop widths where the
  table needs the room" — zonder opgeslagen keuze bepaalt de breedte het, met `bp-xl`
  als grens.

  **Waarom die tweede regel bestaat, gemeten op de budgetmatrix:**

  | breedte | nav uit | ingeklapt |
  |---|---|---|
  | 1024px | 284px overflow | 100px |
  | 1100px | 208px | 24px |
  | 1280px | 28px | **0** |
  | 1440px | 0 | 0 |

  De rail geeft 184px terug, en dat is precies het verschil tussen een jaar dat je moet
  scrollen en een jaar dat in beeld staat.

  **Eén ding moest opgelost worden dat het systeem niet benoemt: de teller.** In 64px
  is er geen achterrand om een getal op te zetten, maar hem laten vallen kost het
  signaal waarvoor hij bestaat — er wacht iets in de inbox. De rail toont nu een stip
  (`bt-bottomnav__badge`, hetzelfde idioom dat `BottomNav` al gebruikt waar een cijfer
  niet past) en houdt het getal leesbaar voor een schermlezer en in de `title`
  ("Transacties (18)"). Dat kwam aan het licht doordat een bestaande test omviel — de
  count verdween — en dat was een terecht alarm, geen testprobleem.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 227/227 (twee tests erbij: de rail
  met zijn stip en titel, en dat een opgeslagen keuze de breedteregel overstemt). Live
  op `:8000`: 248px → 64px gemeten, automatisch ingeklapt op 1100px, en de vijf
  verificatierondes (56-combinatie, klassen, nesting, segmented, veldnamen) groen.


- **Herbouw fase 11 — Uitleg vanaf de grond (24 september 2026). Laatste fase.**

  **De vier wegwijskleuren waren acht hardcoded hexwaarden**, met `dark:`-varianten
  door de klassen heen — precies wat deze app nergens anders doet en wat het systeem
  verbiedt ("never hard-code a colour, size or radius"). De voor de hand liggende
  vervanging kon niet: `chart-1..8` zijn "identity, they belong to chart series and
  nothing else". Het systeem geeft zelf het antwoord voor dit geval — "if a value you
  need is not a token, the answer is a new token, not a literal" — dus er zijn vier
  paren app-tokens bijgekomen (`--help-start`, `--help-daily`, `--help-insight`,
  `--help-manage`, elk met een `-subtle` grond), in beide thema's gedefinieerd. Ze
  blijven bewust weg van rood en groen, die overal elders "over budget" en "binnen
  budget" betekenen.

  **Bijna misgegaan, en alleen gevonden door te meten.** De donkere waarden landden
  eerst in maar één van de twee donkere blokken — deze app heeft er twee, de
  media-query én `:root[data-theme="dark"]`. Een screenshot leek goed (de pagina
  eromheen was donker), maar de gemeten kleuren waren in beide thema's identiek:
  `ink=rgb(79, 70, 229)` in donker, de lichte waarde. Na de fix: licht 4,65–6,34,
  donker 8,03–10,22, allemaal ruim boven de 3:1 die het systeem voor een niet-tekstuele
  markering eist. Dat staat nu in `measure_hues.mjs`.

  **De `ToTop`-botsing die in het plan stond, bestond echt.** "`ToTop` linksonder — dat
  is opnieuw te meten zodra er een `BottomNav` staat." Gemeten op 390/600/700/767px:
  de pil overlapte de bottomnav met **36px**, ruim de helft van zijn hoogte. Hij staat
  nu op dezelfde offset als de hulpstapel in `Layout`
  (`calc(var(--size-bottom-nav) + var(--space-4))`): 16px lucht op alle vier de
  breedtes, en vanaf bp-md verdwijnt de nav en is er niets om tegenaan te lopen.
  `measure_totop.mjs` bewaakt het.

  **Verder**: vier `Card`s weg (de drie-stappen-kaart, de vier indexkaarten en de doos
  om álle onderwerpen heen), geen `<h1>`, de index werd een `ListFrame` met `bt-txrow`,
  de "Openen"-knoppen werden echte ghost-buttons, en alle losse `text-sm`/`text-xs`
  gingen naar de typeschaal. De `Section` van deze pagina heette al zo, dus de gedeelde
  komt binnen als `PageSection` — welke welke is, is dan te zien zonder terug te
  scrollen.

  **Wat bewust is blijven staan**: het kleursysteem als wegwijzer (nu op tokens, maar
  met dezelfde bedoeling), de verplichte `width`/`height` op elke screenshot tegen
  springende tekst, `maxWidth: width/2` omdat alles op 2x is vastgelegd, de native
  `<details>`, de IntersectionObserver-band vlak onder de header, en
  `history.replaceState` in plaats van router-navigatie.

  **Geverifieerd**: `tsc --noEmit` schoon, frontend 228/228, `vite build` schoon,
  backend 337/337 ongewijzigd. Live op `:8000` alle zeven metingen groen: de
  56-combinatie ronde, `verify_classes` (322 klassen), `check_nesting` (nul),
  `verify_segmented` (6 stroken), `verify_field_names` (5 velden), `measure_totop`
  (16px lucht) en `measure_hues` (8 paren boven de drempel).

  **Daarmee is het elf-fasen-programma af.** Alle dertien pagina's staan op het design
  system, elk met een testbestand dat er aan het begin van dit programma niet was, en
  de klacht waarmee het begon — "bijna elke pagina lijkt wel blokken in blokken te
  hebben" — is van een indruk een getal geworden dat op nul staat en blijft.


- **Audit na afloop van het herbouwprogramma (24 september 2026).**
  Een ronde langs de hele app op de design-system-regels die nog niet door een script
  werden bewaakt. Drie echte bevindingen, en twee nieuwe meetscripts.

  **1. Elf budgetcellen hadden geen focusring.** Het systeem noemt die "the one 2px
  stroke in the system" en zegt: "never remove it; never replace it with a colour
  change". Mijn invoercel deed precies dat — `focus:outline-none` met een accentrand
  als vervanging. Gevonden door de pagina's met de toetsenbordvolgorde af te lopen en
  bij elk gefocust element de werkelijke outline te meten; in rust zegt `outline: none`
  namelijk niets, want de ring hoort pas bij `:focus-visible`. Dat staat nu in
  `verify_focus.mjs`: 279 elementen over acht pagina's.

  **2. `text-ink-primary/80` op drie plekken.** Een opacity-variant op een inkt-token,
  waar het systeem er een token voor heeft: "body copy is `ink-primary`; the second
  line of a row is `ink-secondary`". Vervangen door `text-ink-secondary`.

  **3. `Icon` zette de `bt-icon`-klasse niet.** Die regel geeft `flex: none` (zodat een
  glyph nooit krimpt in een flex-rij) en `vertical-align: -0.2em` (zodat hij op de
  basislijn zit). Zonder die klasse moest elke aanroeper zelf aan `shrink-0` denken.

  **Eén vals alarm, en dat is het noteren waard.** De contrastmeting meldde drie regels
  op Uitleg met een ratio van 1,13 in donker. Dat bleek mijn eigen script: het las
  `oklab(0.95 …)` alsof het een rgb-triplet was en concludeerde bijna-zwart voor lichte
  tekst. `verify_contrast.mjs` laat de kleur nu door de browser uitrekenen op een canvas
  — dat werkt voor elke notatie, inclusief alpha over de echte achtergrond. Daarna: 24
  pagina-weergaven groen.

  **Wat schoon bleek**: geen bedrag zonder `tabular-nums` (de belangrijkste manier
  waarop dit soort apps kapot oogt), nooit meer dan één `display-lg` per scherm, geen
  grafiek met twee of meer reeksen zonder legenda, geen knop zonder toegankelijke naam,
  en nergens leesbare tekst in `ink-placeholder`.

  **Componenten-inventaris.** Van de 31 in de export: 27 in gebruik, 2 ontbreken
  (`Cover` is het voorblad van het systeem zelf; `SegmentedControl` bestaat hier als
  `Segmented`), en 3 bestaan maar worden nergens gebruikt: `AccountCard`, `AmountInput`
  en `Sparkline`. Dat zijn geen fouten, maar wel drie openstaande kansen — zie
  "Nog te doen".


## Context: AI-categorisatie in het kort

Voor wie hier later op terugkomt zonder de sessie erbij te hebben: de AI-suggestiefunctie
(Gemini, opt-in via `AI_CATEGORIZATION_ENABLED`) stuurt nog te categoriseren transacties
naar het model en toont een voorstel als los badge - nooit automatisch toegepast. Tijdens
de bouw zijn drie echte productiebugs gevonden en opgelost: een garbage-collection-bug
waardoor de SDK-client voortijdig sloot, een 65%-bias richting de vangnet-categorie
"Random dingen" (nu uitgesloten van wat het model mag kiezen), en het ontbreken van
retry-gedrag bij een tijdelijke 503 van Gemini (nu één retry, batch-voor-batch falen
zonder de rest te verliezen). Zie `backend/app/services/ai_categorization.py` en
`docs/import-formats.md`-stijl voor vergelijkbare achtergronddocumentatie per onderdeel.
