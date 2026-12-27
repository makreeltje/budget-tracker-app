# Importformaten

De parser herkent een bestand aan zijn **kolomstructuur** (bij een PDF: aan de
inhoud), nooit aan de bestandsnaam: de banken zetten IBAN en datumbereik in de naam en
kunnen dat patroon wijzigen.

Herkenning werkt in deze volgorde:

1. Is het een `.zip` (en geen `.xlsx`)? Dan wordt het archief uitgepakt en wordt elk
   bestand afzonderlijk verwerkt — zo komt de ASN-download met vier rekeningen in één
   keer binnen.
2. Is het een PDF? Dan moet het een ICS-creditcardafschrift zijn (de tekst bevat
   "International Card Services" en "ICS-klantnummer"); een andere PDF wordt geweigerd.
3. Is het een spreadsheet (OLE2, xlsx of een HTML-tabel met `.xls`-extensie)? Dan wordt
   de kolomkoprij gescoord tegen KNAB en tegen "Invoer BANK".
4. Anders wordt het als tekst gelezen, met automatische scheidingsteken-detectie.
5. Levert dat geen match op, dan wordt gekeken of het een ASN-export *zonder* koprij is.
6. Lukt ook dat niet, dan volgt een foutmelding die de gevonden kolommen toont.

---

## KNAB — 16 kolommen, in twee verpakkingen

KNAB levert dezelfde 16 kolommen in twee vormen, die allebei worden gelezen:

* **`.xls`** — werkblad "Transacties". Bedragen met een **punt** als decimaalteken.
* **`.csv`** — puntkomma-gescheiden, UTF-8 met BOM. Begint met een bannerregel
  `KNAB EXPORT;;;…` boven de koprij, elke regel eindigt op een puntkomma (een datarij
  heeft dus één veld méér dan de koprij), en bedragen gebruiken een **komma** als
  decimaalteken met afgekapte nullen (`1,5` betekent € 1,50).

Beide varianten van dezelfde export leveren exact dezelfde transacties en totalen op;
daar is een test voor.

**Spaarrekeningen.** Een KNAB-spaarrekening heeft geen IBAN maar een kaal
rekeningnummer (`12345678`). Dat wordt als rekeningnummer overgenomen; de bank blijft
KNAB, omdat die uit de parser komt en niet uit het IBAN wordt afgeleid.


| # | Kolom | Gaat naar | Opmerking |
|---|---|---|---|
| 1 | Rekeningnummer | `account.iban` | Rekening wordt aangemaakt als die nog niet bestaat |
| 2 | Transactiedatum | `booking_date` | DD-MM-JJJJ |
| 3 | Valutacode | `currency` | |
| 4 | CreditDebet | teken van `amount` | `D` → negatief, `C` → positief |
| 5 | Bedrag | `amount` | Altijd positief in de bron; het teken komt uit kolom 4 |
| 6 | Tegenrekeningnummer | `counterparty_iban` | Leeg bij pin- en automaattransacties |
| 7 | Tegenrekeninghouder | `counterparty_name` | Kan leeg zijn |
| 8 | Valutadatum | `value_date` | |
| 9 | Betaalwijze | `payment_method` + `payment_kind` | Vrij tekstveld; zie "onbekende waarden" |
| 10 | Omschrijving | `description` | |
| 11 | Type betaling | `source_code` | Vaak leeg |
| 12 | Machtigingsnummer | `mandate_id` | |
| 13 | Incassant ID | `creditor_id` | |
| 14 | Adres | alleen in `raw` | |
| 15 | Referentie | `reference` | |
| 16 | Boekdatum | alleen in `raw` | Zie hieronder |

**Transactiedatum versus Boekdatum.** Kolom 2 wordt de `booking_date` waarop alle
rapportage draait, omdat die overeenkomt met de `Date`-kolom uit de Sheets-historie —
zo vallen gemigreerde en geïmporteerde transacties in dezelfde maand. De Boekdatum
blijft bewaard in `raw`.

**`CreditDebet` niet leesbaar.** Staat er iets anders dan `D`/`C` (of `Debet`/`Credit`,
`Af`/`Bij`, `-`/`+`) én is het bedrag ongetekend, dan wordt de regel overgeslagen en
gerapporteerd. De richting raden zou stilzwijgend het teken van een transactie kunnen
omdraaien.

**HTML-varianten.** Banken leveren soms een HTML-tabel met een `.xls`-extensie. De
lezer probeert achtereenvolgens HTML, BIFF (`xlrd`) en xlsx (`openpyxl`).

---

## ASN (.csv, puntkomma-gescheiden, 19 kolommen)

| # | Kolom | Gaat naar | Opmerking |
|---|---|---|---|
| 1 | Datum | `booking_date` | DD-MM-JJJJ |
| 2 | Je rekening | `account.iban` | |
| 3 | Van / naar | `counterparty_iban` | Leeg bij pin |
| 4 | Naam | `counterparty_name` | Leeg bij pin |
| 5–7 | Adres, Postcode, Woonplaats | alleen in `raw` | Vrijwel altijd leeg |
| 8 | Valuta saldo | alleen in `raw` | |
| 9 | Saldo voor boeking | `balance_before` | Saldo *vóór* de boeking |
| 10 | Valuta | `currency` | |
| 11 | Bedrag bij / af | `amount` | Komma als decimaalteken, teken al aanwezig |
| 12 | Verwerkingsdatum | alleen in `raw` | |
| 13 | Valutadatum | `value_date` | |
| 14 | Code | alleen in `raw` | Interne ASN-code |
| 15 | Type | `source_code` + `payment_method` | Zie codetabel |
| 16 | Volgnummer | alleen in `raw` | |
| 17 | Betalingskenmerk | `reference` | |
| 18 | Omschrijving | `description` | |
| 19 | Afschriftnummer | `statement_number` | |

**Decimaalteken.** ASN is hier niet consistent in: de exports in de praktijk gebruiken
een komma (`-95,15`), terwijl ASN's eigen bestandsbeschrijving een punt documenteert
(`238.45`). Eén van beide hard opleggen maakt van de andere een factor-100-fout, dus
het scheidingsteken wordt per bedrag afgeleid. Dat is eenduidig zolang bedragen
hooguit twee decimalen hebben: staat er een enkel scheidingsteken met precies drie
cijfers erachter, dan is het een duizendtalscheiding.

**Koprij.** De echte ASN-download bevat geen kolomkoppen. Beide vormen worden
ondersteund: bevat de eerste regel herkenbare kolomnamen, dan wordt die als koprij
gebruikt; anders wordt op positie gelezen.

**Typecodes.** Bekend:

| Code | Betekenis | Code | Betekenis |
|---|---|---|---|
| `BEA` | pinbetaling | `POV` | periodieke overboeking |
| `GEA` | geldopname | `IDE` | iDEAL |
| `OVS` | online betaling | `BVZ` | betaalverzoek |
| `RTI` | ontvangen betaling | `IOI` | directe overboeking |
| `EIC` | Europese incasso | `IOS` | directe overboeking |
| `NGI` | interne overboeking | `BIJ` | rente bijschrijving |

Een onbekende code is geen fout: de code wordt letterlijk bewaard, `payment_kind`
wordt `overig`, en het importresultaat noemt welke codes nieuw waren.

**Kolom "Categorie".** ASN's bestandsbeschrijving noemt een 20e kolom `Categorie` met
de door ASN toegekende categorie. In de exports hier zit die kolom niet. Omdat de
parser op kolomnamen werkt en niet op posities, breekt een extra kolom niets; wil je
die categorie later gebruiken, dan is dat een kleine uitbreiding.

**Interne overboekingen.** `NGI`, en elke transactie waarvan de tegenrekening een van
je eigen rekeningen is, krijgt `is_internal_transfer`. Die vallen standaard buiten de
budgetrapportage — geld naar je eigen spaarrekening is geen uitgave.

Dit kan niet tijdens het lezen van één bestand worden beslist: importeer je KNAB vóór
ASN, dan bestaan de ASN-rekeningen nog niet en lijkt een overboeking daarheen extern.
Na elke import wordt de markering daarom opnieuw over de hele database bepaald, zodat
de uitkomst niet van de uploadvolgorde afhangt. Het importresultaat meldt hoeveel
transacties er alsnog als intern zijn aangemerkt.

---

## Google Sheets "Invoer BANK" (11 kolommen, CSV of XLSX)

| Kolom | Gaat naar |
|---|---|
| Account | `account.iban` |
| Date | `booking_date` |
| Currency Code | `currency` |
| Debit/credit | teken van `amount` |
| Amount (EUR) | `amount` |
| Counterparty account number | `counterparty_iban` |
| Counterparty name | `counterparty_name` |
| Value date | `value_date` |
| Transaction type | `payment_method` |
| Description | `description` |
| **Tag** | **categorie** (`category_source = migrated`) |

De bank wordt afgeleid uit de bankcode in het IBAN, omdat deze export geen bankkolom
heeft. Een `Tag` die nog geen categorie is, wordt aangemaakt en in het importresultaat
genoemd.

---

## ICS-creditcard (PDF-afschrift)

ICS biedt geen CSV- of Excel-export, alleen een maandafschrift als PDF. De tekst is
uitleesbaar (geen scan) en wordt met `pdfplumber` gelezen, bewust **zonder**
`layout=True`: op een echt afschrift vlocht die optie twee bijna overlappende kopieën
van een zin uit de afscheurstrook teken voor teken door elkaar. Zonder die optie valt
alleen de kapotte kopie weg en wordt de schone kopie verderop gewoon gelezen.

**Rekening.** Uit de kopregel ("Datum ICS-klantnummer Volgnummer Bladnummer") komen de
afschriftdatum en het klantnummer. Het klantnummer wordt de rekening, als
`ICS<klantnummer>`, zodat elke kaart een eigen rekening krijgt.

**Regels.** Eén transactie per regel:

```
25 aug. 26 aug. TESTWINKEL.NL INTERNET NL 13,99 Af
```

| Deel | Gaat naar | Opmerking |
|---|---|---|
| Datum transactie | `booking_date` | Zelfde conventie als KNAB/ASN: de eerste, "wanneer gebeurde het"-datum |
| Datum boeking | `value_date` | |
| Omschrijving + plaats + land | `description` én `counterparty_name` | Eén string: de witruimte tussen die kolommen is in de PDF-tekst geen betrouwbare kolomgrens |
| Bedrag | `amount` | Kommadecimaal |
| `Af` / `Bij` | teken van `amount` | `Af` → negatief, `Bij` → positief |
| Bedrag in vreemde valuta | alleen in `raw` | **Niet getest**: geen echt afschrift met een buitenlandse aankoop beschikbaar |

`payment_method` is altijd `Creditcard`.

**Jaar.** Een regel heeft alleen dag en maand. Het jaar komt van de afschriftdatum; is
de maand van de regel later dan die van het afschrift (december op een
januari-afschrift), dan hoort de regel bij het jaar ervoor.

**Elke regel telt, ook de afrekening.** `GEINCASSEERD VORIG SALDO` is de betaling die
het saldo van vorige maand afsluit. Geen inkomen, maar ook niet niets: zonder die regel
boekt de kaart alleen uitgaven en keert hij nooit terug naar nul. Een eerdere versie
sloeg hem over; op twee echte kaarten over 24 afschriften was de fout daarna tot op de
cent de som van alle gemiste afrekeningen.

**Controletotalen.** Onder de kopregel "Vorig openstaand saldo" drukt het afschrift vier
bedragen af: vorig saldo, totaal ontvangen betalingen, totaal nieuwe uitgaven en nieuw
saldo. De som van de gelezen bij- en afschrijvingen wordt tegen de middelste twee
gelegd, en bij een verschil verschijnt er een waarschuwing in het importresultaat. Dat
is de enige manier om een gemiste regel te zien, want die laat verder geen spoor na.
Een bedrag van € 0,00 staat er **zonder** `Af`/`Bij` achter (niets is in welke richting
dan ook verschuldigd). Het patroon accepteert dat, anders zouden een eerste maand, een
maand zonder incasso en een slotafschrift de controle overslaan.

**Afrekening koppelen aan de bankafschrijving.** Het geld verlaat de betaalrekening één
keer, als betaling aan ICS. Die betaling en de afrekening op de kaart zijn samen één
overboeking tussen je eigen rekeningen, dus worden allebei als interne overboeking
gemarkeerd (`refresh_ics_collections` in `services/import_service.py`):

1. De bankkant wordt gezocht op het **klantnummer** in omschrijving, tegenpartij of
   machtigingsnummer, niet op de naam. KNAB, ASN en de Sheets-migratie schrijven
   "International Card Services" elk anders, maar het klantnummer staat er altijd in,
   ook bij een handmatige iDEAL-betaling.
2. De kaartkant wordt gezocht op **even groot, tegengesteld bedrag** op die kaart,
   binnen ±5 dagen. Het dichtstbijzijnde bedrag wint, en elke afrekening kan maar één
   betaling beantwoorden. Niet op omschrijving: ICS schrijft "GEINCASSEERD VORIG SALDO"
   bij een incasso en "IDEAL BETALING, DANK U" bij een handmatige betaling, en er is
   geen reden aan te nemen dat dat de hele woordenlijst is.

Dit draait bij elke import opnieuw over alles, zodat de volgorde van uploaden (eerst het
afschrift of eerst de bankexport) de uitkomst niet verandert. Een teruggave van een
winkel heeft geen tegenpost op een bankrekening en blijft dus gewoon echt geld.

**Beginsaldo.** Rekent het eerste geïmporteerde afschrift een schuld af van vóór de
geïmporteerde periode, vul dan op Rekeningen een beginsaldo in (negatief). Zie de
ICS-entry van 26 september in `roadmap.md` voor het uitgewerkte voorbeeld.

---

## Omschrijvingen van pinbetalingen

ASN schrijft kaart- en online betalingen als:

```
Tankstation Dorpstad>DORPSTAD 1.06.2026 10U15 KV001 C1234 MCC:5541
```

Voor het groeperen van transacties per winkel (waar regelvoorstellen en het herkennen
van terugkerende kosten op leunen) wordt hier alleen de winkelnaam uit gehaald: alles
vanaf de `>` is plaats en terminaldetail, en de datum, tijd (`10U15`), het
terminalnummer (`KV001`) en de branchecode (`MCC:5541`) vallen weg. Verwerkers zetten
hun eigen tag ervoor (`BCK*Shell Nederland`, `CCV*Kaas & Zo`, `PAY.nl*…`); die tag
zegt wie de betaling afhandelde, niet waar je was, en wordt dus ook verwijderd.

Op de echte historie brengt dat 166 pin- en online transacties terug tot 51 winkels,
waarvan er 16 vaak genoeg voorkomen om een regel voor voor te stellen.

## Onbekende waarden

Geen van beide bronnen garandeert een gesloten set waarden voor `Betaalwijze` of
`Type`. Onbekende waarden worden daarom altijd letterlijk bewaard en in de emmer
`overig` geplaatst; ze veroorzaken nooit een fout. Nieuwe waarden komen als
waarschuwing terug in het importresultaat, zodat je ze kunt zien aankomen.

---

## Deduplicatie

Per transactie worden twee sleutels berekend.

**Sterke sleutel** — rekening + datum + bedrag + tegenpartij + genormaliseerde
omschrijving + een volgnummer. Dat volgnummer telt identieke regels *binnen hetzelfde
bestand*: twee keer dezelfde koffie op dezelfde dag blijven twee transacties, maar
hetzelfde bestand nog eens uploaden voegt niets toe. Bij een overlappende periode
vallen de al opgeslagen regels weg en komen alleen de nieuwe erbij.

**Zwakke sleutel** — dezelfde velden zonder de omschrijving. Die wordt alleen
vergeleken met transacties uit een *andere* bron, voor het geval dat één boeking zowel
in de Sheets-historie als in een bankexport zit met een andere formulering. Elke
bestaande transactie kan zo maar één keer als tegenhanger dienen.

Een gevonden duplicaat wordt overgeslagen en geteld, nooit overschreven.
