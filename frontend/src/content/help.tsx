import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { IconName } from "../components/icons";

/**
 * The single source of the app's explanatory text.
 *
 * Both the full Uitleg page and the per-page "?" popover read from this list, so the
 * two can never say different things about the same feature. What is deliberately
 * *not* here: screenshots. Those stay local to the Uitleg page - a popover meant for a
 * quick reminder while you are already looking at the real screen has no use for a
 * picture of it, and importing eleven image pairs into a module every page loads would
 * bloat every page for a panel that never shows them.
 */

export type Hue = "start" | "dagelijks" | "inzicht" | "beheer";
export type HelpIcon = IconName;

export type HelpBlock =
  | { type: "p"; node: ReactNode }
  | { type: "detail"; title: string; node: ReactNode };

export interface HelpTopic {
  id: string;
  group: string;
  hue: Hue;
  icon: HelpIcon;
  title: string;
  /** One line for the index cards and the sidebar. */
  blurb: string;
  /** The first thing read, in the popover and at the top of the full section alike. */
  lead: ReactNode;
  body: HelpBlock[];
  /** The screen this explains, so a reader can go straight there. */
  open?: { to: string; label: string };
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: "importeren",
    group: "Aan de slag",
    hue: "start",
    icon: "download",
    title: "Importeren",
    blurb: "Bankbestanden erin, dubbele regels eruit",
    lead: "Sleep de exports van je bank op de importpagina: KNAB (.xls), ASN (.csv, of een .zip met meerdere rekeningen) en ICS-creditcardafschriften (.pdf). Meerdere bestanden tegelijk mag.",
    open: { to: "/importeren", label: "importeren" },
    body: [
      {
        type: "p",
        node: (
          <>
            Elke regel krijgt een vingerafdruk van datum, bedrag, tegenpartij en
            omschrijving. Staat die er al, dan wordt hij overgeslagen. Je kunt dus
            gerust een bestand nog eens uploaden of periodes laten overlappen.
          </>
        ),
      },
      {
        type: "detail",
        title: "Wat als een import toch fout ging?",
        node: (
          <p>
            Elke import is een batch die je in zijn geheel kunt terugdraaien. Op{" "}
            <Link className="text-accent" to="/importeren">
              Importeren
            </Link>{" "}
            staat de geschiedenis met per batch hoeveel regels erin zaten en een knop
            om hem weg te halen.
          </p>
        ),
      },
    ],
  },
  {
    id: "categoriseren",
    group: "Aan de slag",
    hue: "start",
    icon: "tag",
    title: "Categoriseren",
    blurb: "Eén keer taggen, daarna vanzelf",
    lead: "Kies op de transactiepagina een categorie in de lijst bij een regel. Dat is alles.",
    open: { to: "/transacties", label: "categoriseren" },
    body: [
      {
        type: "p",
        node: (
          <>
            Corrigeer je iets, dan kijkt de app of daar een regel in zit. Zo ja, dan
            komt er een voorstel bij{" "}
            <Link className="text-accent" to="/regels">
              Regels
            </Link>
            : bijvoorbeeld{" "}
            <em>alles met ALDI in de omschrijving wordt Boodschappen</em>. Neem je dat
            over, dan gebeurt het bij de volgende import vanzelf.
          </>
        ),
      },
      {
        type: "detail",
        title: "Hoe een categorie wordt gekozen bij het importeren",
        node: (
          <>
            <p>
              Regels worden toegepast van hoogste naar laagste prioriteit; de eerste
              die past wint. Staat er geen regel, dan blijft de transactie leeg en komt
              hij onder <em>Te categoriseren</em> te staan. Er wordt nooit iets
              geraden.
            </p>
            <p>
              Bij elke transactie staat waar de categorie vandaan komt: handmatig, via
              een regel, of uit een AI-suggestie die je hebt overgenomen. Handmatig
              wint altijd; een latere import overschrijft dat niet.
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: "rekeningen",
    group: "Aan de slag",
    hue: "start",
    icon: "bank",
    title: "Rekeningen",
    blurb: "Beginstand, spaarrekening, wat meetelt",
    lead: "Rekeningen ontstaan vanzelf bij de eerste import. Je hoeft er alleen een paar keuzes bij te maken.",
    open: { to: "/rekeningen", label: "rekeningen" },
    body: [
      {
        type: "p",
        node: (
          <>
            <strong>Beginstand</strong> heb je alleen nodig bij een bank die geen
            saldo meestuurt. ASN stuurt bij elke transactie het saldo mee; open je zo&apos;n
            rekening, dan staat er dat het niet nodig is. KNAB en ICS doen dat niet:
            vul daar het saldo in van vlak vóór je eerste geïmporteerde transactie, dan
            rekent de app de rest uit. Een schuld, zoals op een creditcard, typ je met
            een minteken ervoor.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            De schakelaar <strong>Sparen</strong> aanzetten betekent: alles wat hier
            binnenkomt is sparen, alles wat eraf gaat betekent dat je die maand minder
            hebt gespaard. Zo&apos;n rekening telt niet mee in je inkomsten en
            uitgaven.
          </>
        ),
      },
      {
        type: "detail",
        title: "Waarom een rekening uitzetten voor budget en rapportage",
        node: (
          <p>
            Een oude rekening die je niet meer gebruikt, of een rekening van iemand
            anders die je alleen beheert, vertekent je cijfers. Zet de schakelaar{" "}
            <em>In budget</em> uit: de transacties blijven gewoon staan en
            doorzoekbaar, ze tellen alleen niet meer mee in budget en rapportage.
          </p>
        ),
      },
    ],
  },
  {
    id: "overzicht",
    group: "Dagelijks gebruik",
    hue: "dagelijks",
    icon: "overview",
    title: "Overzicht",
    blurb: "Hoe je maand ervoor staat",
    lead: "De vier getallen bovenaan gaan over de maand die je hebt gekozen. Loopt die nog, dan staat eronder tot welke dag de cijfers reiken.",
    open: { to: "/", label: "het overzicht" },
    body: [
      {
        type: "p",
        node: (
          <>
            Er wordt vergeleken met{" "}
            <strong>een gebruikelijke maand op ditzelfde punt</strong>: de mediaan van
            de afgelopen zes maanden, gemeten tot dezelfde dag. Sta je op dag 14, dan
            gaat het over veertien dagen, niet over eenendertig. Tik of klik op het
            i-icoontje bij zo&apos;n regel om te zien waartegen precies gemeten wordt.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            De regel <strong>verwacht</strong> zegt waar de maand op uitkomt als de
            rest gaat zoals de rest van andere maanden. Bij <em>Budget over</em> kleurt
            die regel op zodra je op dit tempo over je budget heen gaat.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            <strong>Buffer</strong> is alles op je rekeningen gedeeld door wat een
            normale maand kost, uitgedrukt in maanden of dagen.{" "}
            <strong>Spaarquote</strong> is hoeveel van je inkomen er overblijft.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            Onder <strong>Budget deze maand</strong> staan alleen de budgetten die op
            of bijna op zijn; de rest vind je bij Budget. Een transactie onder{" "}
            <em>Laatste transacties</em> tik je aan om hem meteen een categorie te
            geven.
          </>
        ),
      },
      {
        type: "detail",
        title: "Waarom de mediaan en niet het gemiddelde",
        node: (
          <>
            <p>
              Eén vakantie of één belastingaanslag verpest een gemiddelde voor
              maanden. Twee uitschieters zijn genoeg om het gemiddelde netto op min 200
              euro te zetten terwijl de mediaan op plus 250 staat: dezelfde data,
              tegengesteld teken.
            </p>
            <p>
              Met minder dan drie maanden historie laat de app de vergelijking
              helemaal weg. Een meetlat uit twee maanden zegt meer over de gaten in je
              data dan over je gewoontes.
            </p>
          </>
        ),
      },
      {
        type: "detail",
        title: "Waarom er soms een bedrag staat in plaats van een percentage",
        node: (
          <p>
            Een percentage zegt alleen iets tegen een positieve basis. Tegen een bijna
            lege basis knalt het omhoog, en bij een negatief netto is het
            dubbelzinnig: van min 500 naar min 1.000 is niet &quot;100% minder&quot; op
            een manier waar je iets mee kunt. In die gevallen staat er het verschil in
            euro&apos;s.
          </p>
        ),
      },
    ],
  },
  {
    id: "transacties",
    group: "Dagelijks gebruik",
    hue: "dagelijks",
    icon: "transactions",
    title: "Transacties",
    blurb: "Weergaven, groepen, meerdere tegelijk",
    lead: "Bovenaan kies je Alles, Te categoriseren, of - alleen als die er zijn - Met AI-voorstel.",
    open: { to: "/transacties", label: "transacties" },
    body: [
      {
        type: "p",
        node: (
          <>
            Onder <em>Te categoriseren</em> staan transacties standaard gegroepeerd per
            tegenpartij: tien keer dezelfde supermarkt is één beslissing. Heb je die
            tegenpartij eerder vrijwel altijd in dezelfde categorie gezet, dan staat die
            al klaar als voorstel. Liever elke transactie los? Kies <em>Lijst</em>.
          </>
        ),
      },
      {
        type: "detail",
        title: "Snelknoppen per groep",
        node: (
          <p>
            Bij elke groep staan tot vier knoppen: het voorstel, met een vinkje, en je
            meestgebruikte categorieën van dezelfde soort. Eén klik geeft de hele groep
            die categorie; de melding onderin maakt het ongedaan. De volledige lijst zit
            achter <em>Andere…</em>.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Meerdere tegelijk, en exporteren",
        node: (
          <p>
            Vink transacties aan om ze in één keer een categorie te geven, of om voor
            precies die selectie AI-suggesties op te halen. Via het menu naast het aantal
            transacties, boven de lijst, exporteer je wat de filters nu tonen als CSV.
          </p>
        ),
      },
    ],
  },
  {
    id: "ai",
    group: "Dagelijks gebruik",
    hue: "dagelijks",
    icon: "sparkle",
    title: "AI-suggesties",
    blurb: "Alleen als je erom vraagt",
    lead: "Optioneel, en alleen als je erop drukt. Er draait niets op de achtergrond en er wordt nooit iets automatisch toegepast.",
    open: { to: "/ai-instellingen", label: "AI-suggesties" },
    body: [
      {
        type: "p",
        node: (
          <>
            Onder <em>Met AI-voorstel</em> staat bij elke transactie het voorstel. Tik of
            klik erop om het over te nemen; het kruisje wijst het af. Staan er meerdere
            open, dan neemt{" "}
            <em>Alles accepteren</em> ze in één keer over. Categorieën die je zelf al
            had toegekend blijven daarbij staan: een voorstel vult een gat, het
            overschrijft nooit een keuze van jou.
          </>
        ),
      },
      {
        type: "detail",
        title: "Wat er precies naar het model gaat",
        node: (
          <>
            <p>
              Omschrijving, tegenpartij en bedrag. Geen rekeningnummers, geen
              IBAN&apos;s, geen naam van jou. Dat is nog steeds data die je eigen
              server verlaat, en daarom moet de functie apart aangezet worden met een
              API-sleutel.
            </p>
            <p>
              Het model geeft er ook bij hoe zeker het is, als percentage achter de
              categorie. Bij{" "}
              <Link className="text-accent" to="/ai-instellingen">
                AI-instellingen
              </Link>{" "}
              stel je een ondergrens in.
            </p>
          </>
        ),
      },
      {
        type: "detail",
        title: "Een voorstel telt alleen zolang er iets te beslissen valt",
        node: (
          <p>
            Categoriseer je de transactie zelf, dan verdwijnt het voorstel uit de
            teller. Haal je die categorie later weer weg, dan staat het er gewoon
            weer. Dat wordt bij het lezen bepaald, niet bij het schrijven, zodat het
            niet uit de pas kan lopen.
          </p>
        ),
      },
      {
        type: "detail",
        title: "De instellingen",
        node: (
          <>
            <p>
              Aanzetten gebeurt op de server, niet in de app:{" "}
              <code>AI_CATEGORIZATION_ENABLED</code> en <code>GEMINI_API_KEY</code> staan
              in de omgeving van de server en vragen een herstart. De rest kun je
              vooraf al klaarzetten.
            </p>
            <p>
              <em>Model</em> is het Gemini-model dat de voorstellen doet.{" "}
              <em>Batchgrootte</em> is hoeveel transacties er per aanvraag meegaan.{" "}
              <em>Uitgesloten categorieën</em> mag het model nooit kiezen; het moet dan
              zeggen dat het het niet weet in plaats van te gokken.{" "}
              <em>Minimale zekerheid</em> verbergt voorstellen waar het model zelf
              minder zeker over is; op 0% wordt niets weggefilterd.
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: "intern",
    group: "Dagelijks gebruik",
    hue: "dagelijks",
    icon: "transactions",
    title: "Geld naar je eigen rekeningen",
    blurb: "Waarom dat geen uitgave is",
    lead: "Geld van je betaalrekening naar je spaarrekening is geen uitgave. Het staat nog steeds op jouw naam, alleen op een andere plek.",
    open: { to: "/transacties", label: "overboekingen naar jezelf" },
    body: [
      {
        type: "p",
        node: (
          <>
            De app herkent zulke overboekingen aan het tegenrekeningnummer en houdt ze
            standaard buiten je cijfers. Ze staan er wel: zet op de transactiepagina{" "}
            <em>Ook interne overboekingen zonder categorie tonen</em> aan.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            Geef je zo&apos;n overboeking tóch een categorie, dan is dat een
            uitspraak: dit is wel een budgetbeslissing. Dan telt hij mee. Handig voor
            geld dat echt je budget verlaat, bijvoorbeeld naar een spaarpot die je
            niet meer aanraakt.
          </>
        ),
      },
      {
        type: "detail",
        title: "Pas op voor dubbeltellen",
        node: (
          <p>
            Staan beide rekeningen in je budget, dan wordt de uitgave straks nog een
            keer geboekt als de rekening van die andere rekening afgaat. De app
            waarschuwt daarvoor. De oplossing: zet bij Rekeningen <em>In budget</em> uit
            op de ontvangende rekening, of zet daar <em>Sparen</em> aan.
          </p>
        ),
      },
    ],
  },
  {
    id: "budget",
    group: "Inzicht",
    hue: "inzicht",
    icon: "wallet",
    title: "Budget",
    blurb: "Begroot tegenover werkelijk",
    lead: "Vijf getallen bovenaan, in drie groepen. Begroot, werkelijk en verschil gaan alleen over uitgaven. Sparen en inkomsten staan ernaast als context.",
    open: { to: "/budget", label: "budget" },
    body: [
      {
        type: "p",
        node: (
          <>
            <em>Per maand</em> is de standaard: één kaart per categorie, met wat er
            deze maand nog over is. Het bedrag vul je in bij <em>Budget deze maand</em>.{" "}
            <em>Heel jaar</em> zet alle maanden naast elkaar: groot het werkelijke
            bedrag, klein eronder het begrote; klik op dat kleine getal om het aan te
            passen. Leeg betekent geen budget en telt niet mee; 0 betekent dat er niets
            heen mag en telt wel mee.
          </>
        ),
      },
      {
        type: "detail",
        title: "Waar een begroot bedrag vandaan komt",
        node: (
          <>
            <p>
              Per maand telt het bedrag in de cel. Staat die leeg, dan geldt het
              standaard maandbudget van de categorie, dat je bij{" "}
              <Link className="text-accent" to="/categorieen">
                Categorieën
              </Link>{" "}
              instelt. Zo vult een vast bedrag zichzelf voor het hele jaar.
            </p>
            <p>
              <em>Kopieer vorig jaar</em> neemt de budgetten van het jaar ervoor over.
              Wat je al had ingevuld blijft staan; alleen lege maanden worden
              aangevuld.
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: "rapportage",
    group: "Inzicht",
    hue: "inzicht",
    icon: "bars",
    title: "Rapportage",
    blurb: "Categorieën, trend, vermogen",
    lead: "Waar je geld heen ging, hoe dat over de tijd liep, wat er op je rekeningen stond, en hoe elke rekening het deed.",
    open: { to: "/rapportage", label: "rapportage" },
    body: [
      {
        type: "p",
        node: (
          <>
            Voor ASN komt het saldo uit de bank zelf. Voor een bank die dat niet
            meestuurt wordt het berekend uit de beginstand die je invult plus alle
            transacties daarna. Een rekening zonder beginstand staat er dus niet in.
          </>
        ),
      },
      {
        type: "detail",
        title: "Netto is niet hetzelfde als saldo",
        node: (
          <p>
            <strong>Netto</strong> is wat een maand zelf overhield: inkomsten min
            uitgaven. <strong>Saldo</strong> is wat er aan het eind van die maand
            daadwerkelijk op je rekeningen stond. Een negatieve nettomaand die het
            saldo nauwelijks raakt heb je uit je buffer betaald. Zakt het saldo mee,
            dan teerde je echt in.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Welke periode geldt waar",
        node: (
          <p>
            Bovenaan kies je dit jaar, dit kwartaal, deze maand of een eigen begin en
            eind. Die periode geldt voor <em>Waar het geld heen ging</em>,{" "}
            <em>Vast en variabel</em> en <em>Per rekening</em>. <em>Trend</em> kijkt
            altijd naar de laatste 24 maanden: een trend over één maand zegt niets.{" "}
            <em>Per rekening</em> toont netto per rekening zonder overboekingen tussen je
            eigen rekeningen, dus geen saldo; het huidige saldo staat ernaast.
          </p>
        ),
      },
    ],
  },
  {
    id: "vastvariabel",
    group: "Inzicht",
    hue: "inzicht",
    icon: "bars",
    title: "Vast en variabel",
    blurb: "Wat je kunt bijsturen",
    lead: "Vast is alles wat bij een herkende terugkerende reeks hoort: hypotheek, verzekering, abonnement. De rest is variabel: boodschappen, tanken, uit eten.",
    open: { to: "/rapportage", label: "vast en variabel" },
    body: [
      {
        type: "p",
        node: (
          <>
            Dat is het verschil tussen <em>ik geef te veel uit</em> en{" "}
            <em>ik zit vast aan te veel</em>. Je vaste lasten bewegen nauwelijks, je
            variabele uitgaven wel.
          </>
        ),
      },
      {
        type: "detail",
        title: "Het vaste deel is een ondergrens",
        node: (
          <p>
            Een vaste last die de app nog niet als reeks herkent telt hier als
            variabel. De app beweert dus nooit dat je meer vastzit dan je doet.
            Bevestig je reeksen bij{" "}
            <Link className="text-accent" to="/terugkerend">
              Terugkerend
            </Link>
            , dan wordt de verdeling scherper. De kaart zegt erbij hoeveel er nog
            openstaan.
          </p>
        ),
      },
    ],
  },
  {
    id: "terugkerend",
    group: "Inzicht",
    hue: "inzicht",
    icon: "refresh",
    title: "Terugkerende kosten",
    blurb: "Abonnementen en vaste lasten",
    lead: "Een reeks is een groep transacties met dezelfde tegenpartij, vergelijkbare bedragen en een regelmatig ritme.",
    open: { to: "/terugkerend", label: "terugkerende kosten" },
    body: [
      {
        type: "p",
        node: (
          <>
            <strong>Wisselende bedragen splitsen een tegenpartij op.</strong> Blijft
            de spreiding binnen ongeveer 20%, dan is het één reeks; een salaris dat
            licht varieert dus gewoon. Springt het bedrag verder, dan ontstaat een
            tweede reeks. Dat is met opzet: een zorgverzekeraar incasseert een
            maandpremie én soms een jaarafrekening van een veelvoud.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            Bij een dynamisch energiecontract raakt je contract daardoor over
            meerdere reeksen verdeeld. <strong>Bevestig</strong> zo&apos;n reeks:
            vanaf dan telt alles van die tegenpartij als vaste last, ongeacht het
            bedrag.
          </>
        ),
      },
      {
        type: "detail",
        title: "Geld dat terugkomt, en reeksen die stoppen",
        node: (
          <>
            <p>
              Een welkomsbonus of jaarafrekening van je energieleverancier is geen
              voorkomen van de kosten die je daar maakt. Bij- en afschrijvingen komen
              daarom nooit in dezelfde reeks.
            </p>
            <p>
              Stopt een reeks, dan verdwijnt hij vanzelf uit{" "}
              <em>Binnenkort verwacht</em> zodra hij drie keer op rij niet is
              langsgekomen. Je hoeft er niets voor te doen. Wil je hem ook uit de
              lijst hebben, gebruik dan <em>Negeren</em> en niet <em>Bevestigen</em>:
              bevestigen betekent juist dat de reeks blijft bestaan.
            </p>
          </>
        ),
      },
      {
        type: "detail",
        title: "Actief, Gestopt, Genegeerd",
        node: (
          <p>
            <em>Actief</em> zijn de reeksen die nog lopen. <em>Gestopt</em> zijn reeksen
            die niet meer langskomen; die tellen nergens meer mee. <em>Genegeerd</em> is
            wat je zelf hebt weggezet. De tegel <em>Maandelijks terugkerend</em> telt
            alleen maandelijkse uitgaven van actieve reeksen: geen gestopte, genegeerde
            of jaarlijkse, en geen inkomsten.
          </p>
        ),
      },
    ],
  },
  {
    id: "weergave",
    group: "Beheer",
    hue: "beheer",
    icon: "palette",
    title: "Weergave",
    blurb: "Thema en accentkleuren",
    lead: "Licht, donker of meebewegen met je systeem. De keuze staat lokaal in je browser, dus per apparaat.",
    open: { to: "/weergave", label: "weergave" },
    body: [
      {
        type: "p",
        node: (
          <>
            Daaronder stel je de accentkleuren in: de kleur van knoppen en links, en
            die van positieve en negatieve bedragen. Grafieken en badges pakken die
            kleuren vanzelf op.
          </>
        ),
      },
    ],
  },
  {
    id: "categorieen",
    group: "Beheer",
    hue: "beheer",
    icon: "tag",
    title: "Categorieën",
    blurb: "Soort, kleur, standaardbudget",
    lead: "De lijst waaruit je kiest bij het categoriseren. De standaardlijst wordt bij je eerste import ingeladen en is vrij aan te passen.",
    open: { to: "/categorieen", label: "categorieën" },
    body: [
      {
        type: "p",
        node: (
          <>
            De <strong>soort</strong> bepaalt waar een categorie meetelt.{" "}
            <em>Uitgave</em> telt mee in begroot, werkelijk en verschil op Budget.{" "}
            <em>Inkomen</em> staat daar apart. <em>Sparen/beleggen</em> is geen
            uitgave: geld dat erheen gaat is gespaard, geld dat eruit komt is minder
            gespaard.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            <strong>Kleur</strong> staat standaard op <em>Automatisch</em>: altijd anders
            dan je andere categorieën, zodat grafieken leesbaar blijven. Kies je zelf een
            kleur die een andere categorie al heeft, dan waarschuwt de pagina. Het{" "}
            <strong>standaard maandbudget</strong> geldt voor elke maand waarin je op{" "}
            <Link className="text-accent" to="/budget">
              Budget
            </Link>{" "}
            geen eigen bedrag invult.
          </>
        ),
      },
      {
        type: "detail",
        title: "Archiveren of verwijderen",
        node: (
          <>
            <p>
              <strong>Archiveren</strong> haalt een categorie uit de keuzelijsten en van
              de budgetpagina. Transacties houden hem en tellen gewoon mee in de
              rapportage. Terughalen kan altijd: zet <em>Gearchiveerde tonen</em> aan en
              kies <em>Herstellen</em>.
            </p>
            <p>
              <strong>Verwijderen</strong> is definitief. De transacties komen terug
              onder <em>Te categoriseren</em>, en de regels en begrote bedragen van die
              categorie verdwijnen mee. De vraag vooraf zegt hoeveel.
            </p>
          </>
        ),
      },
    ],
  },
  {
    id: "regels",
    group: "Beheer",
    hue: "beheer",
    icon: "rules",
    title: "Regels",
    blurb: "Voorstellen bekijken vóór je ze aanneemt",
    lead: "Regels categoriseren automatisch bij import. Een voorstel wordt pas een regel zodra jij hem bekijkt en overneemt - er wordt nooit iets vanzelf toegepast.",
    open: { to: "/regels", label: "regels" },
    body: [
      {
        type: "p",
        node: (
          <>
            Een voorstel toont het patroon, de categorie, en hoeveel transacties het
            écht raakt. Klik op <em>Bekijken</em> voor de volledige lijst. Pas na{" "}
            <em>Regel aanmaken en toepassen</em> ontstaat de regel, en die vult alleen
            transacties zonder categorie: wat al een categorie heeft, telt mee onder{" "}
            <em>Blijft staan</em> en houdt die.
          </>
        ),
      },
      {
        type: "detail",
        title: "Waarom zie ik niet elk patroon dat ik verwacht?",
        node: (
          <p>
            Een voorstel verschijnt pas bij genoeg treffers en een hoge zuiverheid -
            het patroon moet vrijwel altijd naar dezelfde categorie wijzen. Te
            weinig of te wisselend, en het blijft weg: liever geen voorstel dan een
            verkeerd voorstel.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Welke regel wint als er meerdere passen?",
        node: (
          <p>
            Regels worden toegepast van hoogste naar laagste prioriteit; de eerste
            die past wint. Wil je dat een eigen regel voorrang krijgt op een
            afgeleide, zet de prioriteit dan bewust hoger.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Ik heb een voorstel afgewezen. Kan ik dat terugdraaien?",
        node: (
          <p>
            Ja - onder het tabblad <em>Afgewezen</em> staat elk voorstel dat je ooit
            hebt weggeklikt, met een knop <em>Heroverwegen</em> die het terugzet bij{" "}
            <em>Openstaand</em>. Er gaat dus niets verloren; niets wordt hier
            automatisch opgeruimd.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Wat betekenen de getallen bovenaan de pagina?",
        node: (
          <p>
            Actieve regels, hoeveel procent van je transacties écht via een regel
            gecategoriseerd is, openstaande voorstellen, en - alleen als dat er zijn -
            regels die mogelijk overlappen. Twee regels die allebei op (een deel van)
            dezelfde tekst matchen, kunnen dezelfde transacties raken; alleen de
            hoogste prioriteit vuurt dan echt, de andere doet stilzwijgend niets meer.
            Zulke regels krijgen het label <em>Overlapt</em> in de tabel. Een regel
            met het label <em>Nooit</em> heeft nog geen enkele transactie geraakt -
            soms omdat hij net is aangemaakt, soms omdat een andere regel 'm altijd
            voor is.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Zelf een regel maken",
        node: (
          <p>
            Met <em>Nieuwe regel</em> kies je waar gezocht wordt (<em>Zoek in</em>), hoe
            (bevat, begint met, is gelijk aan, of een regex), het patroon, de categorie,
            en eventueel alleen uitgaven of alleen inkomsten. <em>Testen</em> laat vooraf
            zien op hoeveel transacties hij past. <em>Opslaan en toepassen</em> geeft
            daarna alleen transacties zónder categorie de nieuwe categorie; wat al een
            categorie heeft blijft staan.
          </p>
        ),
      },
    ],
  },
  {
    id: "backup",
    group: "Beheer",
    hue: "beheer",
    icon: "upload",
    title: "Back-up",
    blurb: "Alles in één bestand",
    lead: "Eén JSON-bestand met alles: rekeningen, categorieën, transacties, regels, budgetten, terugkerende reeksen en openstaande AI-voorstellen.",
    open: { to: "/backup", label: "back-up" },
    body: [
      {
        type: "p",
        node: (
          <>
            Importeren <strong>vervangt</strong> alles in de doelinstallatie. Er
            wordt niets samengevoegd, en dat is onomkeerbaar zonder een eerdere
            back-up. Vandaar de bevestigingstekst die je moet overtypen.
          </>
        ),
      },
      {
        type: "p",
        node: (
          <>
            Login-accounts gaan er bewust niet in mee. Na het importeren log je in
            met het account van de installatie waar je het bestand in zet.
          </>
        ),
      },
    ],
  },
  {
    id: "migratie",
    group: "Beheer",
    hue: "beheer",
    icon: "download",
    title: "Uit Google Sheets",
    blurb: "Je oude administratie",
    lead: "Je oude administratie komt in één keer mee.",
    open: { to: "/importeren", label: "migratie uit Google Sheets" },
    body: [
      {
        type: "p",
        node: (
          <>
            Exporteer het tabblad <strong>Invoer BANK</strong> als CSV of XLSX, met
            de kolomkoppen erbij, en upload dat op de importpagina. De kolom{" "}
            <em>Tag</em> wordt overgenomen als categorie, dus je jaren aan handwerk
            gaan niet verloren.
          </>
        ),
      },
    ],
  },
  {
    id: "api",
    group: "Beheer",
    hue: "beheer",
    icon: "code",
    title: "API",
    blurb: "Alle endpoints, live",
    lead: "Alles wat de app doet, gaat via dezelfde API. Deze pagina toont de volledige documentatie, live gegenereerd uit de server.",
    open: { to: "/api", label: "de API" },
    body: [
      {
        type: "p",
        node: (
          <>
            <em>Try it out</em> gebruikt je huidige sessie. Een aanroep hier doet dus
            echt iets met je gegevens, net als in de app zelf. Met{" "}
            <em>Open in nieuw tabblad</em> krijg je dezelfde documentatie op een eigen
            pagina.
          </>
        ),
      },
    ],
  },
  {
    id: "faq",
    group: "Beheer",
    hue: "beheer",
    icon: "help",
    title: "Vragen die vaker langskomen",
    blurb: "Wat mensen vaak vragen",
    lead: "Dingen waar mensen over struikelen, met het korte antwoord.",
    body: [
      {
        type: "detail",
        title: "Ik heb dezelfde export twee keer geüpload. Erg?",
        node: (
          <p>
            Nee. Elke regel heeft een vingerafdruk; dubbele regels worden
            overgeslagen. Het resultaat na de import zegt hoeveel er zijn genegeerd.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Waarom staat er een bedrag bij Te categoriseren in mijn budget?",
        node: (
          <p>
            Dat zijn transacties op een budgetrekening zonder categorie. Interne
            overboekingen tellen daar niet mee, en alles op een rekening die je als
            spaarrekening hebt gemarkeerd ook niet: dat staat al onder Sparen.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Waarom staat er twee keer hetzelfde abonnement bij Terugkerend?",
        node: (
          <p>
            Meestal omdat het bedrag in twee duidelijk verschillende hoogtes
            voorkomt, en dat wordt als twee reeksen gezien. Bevestig ze allebei, of
            negeer degene die je niet wilt zien.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Kan ik een categorie verwijderen?",
        node: (
          <p>
            Ja, maar verwijderen is echt weg: de regels, budgetten en voorstellen die
            eraan hingen verdwijnen mee. Wil je hem alleen uit beeld, gebruik dan
            archiveren. Dat kun je terugdraaien.
          </p>
        ),
      },
      {
        type: "detail",
        title: "Er klopt iets niet in mijn cijfers. Waar begin ik?",
        node: (
          <p>
            Kijk eerst bij{" "}
            <Link className="text-accent" to="/rekeningen">
              Rekeningen
            </Link>{" "}
            of alles meetelt wat mee moet tellen, en of je spaarrekeningen als
            zodanig gemarkeerd staan. Daarna bij{" "}
            <Link className="text-accent" to="/transacties?inbox=1">
              Te categoriseren
            </Link>{" "}
            of er nog iets open staat. Die twee verklaren de meeste verrassingen.
          </p>
        ),
      },
    ],
  },
];

export function helpTopic(id: string): HelpTopic | undefined {
  return HELP_TOPICS.find((topic) => topic.id === id);
}
