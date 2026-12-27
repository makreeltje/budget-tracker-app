import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ListFrame, Section as PageSection } from "../components/ui";
import { rememberHelp } from "../components/HelpReturn";
import { HELP_TOPICS, type HelpBlock, type HelpTopic, type Hue } from "../content/help";
import { Icon } from "../components/icons";

import SIZES from "../assets/help/sizes.json";

// Every screenshot, keyed by path; Vite hands back each file's hashed URL.
const FILES = import.meta.glob<string>("../assets/help/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

/**
 * Four groups, three hues.
 *
 * The colour is wayfinding, not decoration: a group keeps the same hue in the index and
 * on every heading inside it, so the tint behind an icon tells you which part of the app
 * you are reading about before you have read a word. Deliberately away from the app's
 * semantic red and green, which mean "over budget" and "within budget" everywhere else
 * and would be read that way here too.
 *
 * v9's wayfinding set has three hues, not four, and says why: once red, amber,
 * green and the teal accent are reserved, what is left is too narrow an arc for a
 * fourth hue to stay reliably distinguishable (ΔE 1.6 under deuteranopia). Its own
 * answer is "a fourth category needs a second channel, not another hue" - and this
 * group already has one for free. "Aan de slag" is always first, both in the index
 * and in reading order (it is the one someone opens this page for on day one), so
 * position already marks it out. It renders in plain `ink-muted`/`surface-sunken`
 * instead of a tint; `dagelijks`/`inzicht`/`beheer` - the three ongoing-use groups,
 * where "which one am I in" matters on a return visit - take `way-1`/`way-2`/`way-3`.
 */
const HUES: Record<Hue, { ink: string; ground: string }> = {
  start: { ink: "var(--ink-muted)", ground: "var(--surface-sunken)" },
  dagelijks: { ink: "var(--way-1)", ground: "var(--way-1-subtle)" },
  inzicht: { ink: "var(--way-2)", ground: "var(--way-2-subtle)" },
  beheer: { ink: "var(--way-3)", ground: "var(--way-3-subtle)" },
};

/**
 * Screenshots, kept local to this page rather than in the shared content.
 *
 * The per-page "?" popover (`PageHelp`) reads the same topics but never shows a
 * picture - a reminder while you are looking at the real screen has no use for a photo
 * of it. Keeping the image imports out of `content/help.tsx` keeps that promise
 * enforced by the type system rather than by convention: `PageHelp` has no way to
 * render an image it was never given a reference to.
 */
export const SHOTS: Partial<Record<string, { name: string; alt: string; caption: string }[]>> = {
  importeren: [
    {
      name: "importeren",
      alt: "Het sleepvak op de importpagina",
      caption: "KNAB, ASN, ICS of een export uit Google Sheets: het formaat wordt herkend aan de inhoud, niet aan de bestandsnaam.",
    },
  ],
  categoriseren: [
    {
      name: "transacties-categorie",
      alt: "Een geopende transactie met de keuzelijst voor de categorie",
      caption: "Open een transactie en kies de categorie. Typen zoekt in de lijst.",
    },
  ],
  rekeningen: [
    {
      name: "rekeningen",
      alt: "De rekeningen per bank, met saldo en de schakelaars In budget en Sparen",
      caption: "Per rekening het saldo, tot wanneer dat loopt, en of hij meetelt.",
    },
    {
      name: "rekeningen-beginstand",
      alt: "Het bewerkvenster van een creditcard met een negatieve beginstand",
      caption: "Een creditcard begint met een schuld: de beginstand krijgt een minteken.",
    },
  ],
  overzicht: [
    {
      name: "overzicht-tegels",
      alt: "Vier tegels: uitgaven, inkomsten, netto en budget over",
      caption: "Elke tegel vergelijkt met een normale maand tot dezelfde dag. Het i-icoontje zegt waartegen.",
    },
    {
      name: "overzicht-positie",
      alt: "Buffer in maanden en spaarquote in procenten",
      caption: "Waar je staat hangt niet af van de maand die je bekijkt.",
    },
  ],
  transacties: [
    {
      name: "transacties-weergaven",
      alt: "Drie weergaven: Alles, Te categoriseren en Met AI-voorstel",
      caption: "Met AI-voorstel verschijnt alleen als er voorstellen openstaan.",
    },
    {
      name: "transacties-groep",
      alt: "Een groep transacties bij Koffiehuis met Uit eten als voorstel",
      caption: "Koffiehuis stond eerder vrijwel altijd onder Uit eten, dus dat staat al klaar. Eén keer toepassen geldt voor de hele groep.",
    },
  ],
  ai: [
    {
      name: "ai-badge",
      alt: "Twee transacties met een AI-voorstel en het percentage zekerheid",
      caption: "Het percentage is hoe zeker het model is. Het vinkje neemt het voorstel over, het kruisje wijst het af.",
    },
  ],
  budget: [
    {
      name: "budget-tegels",
      alt: "Vijf tegels: begroot, werkelijk, verschil, sparen en inkomsten",
      caption: "Sparen telt bewust niet mee in je uitgaven. Geld opzijzetten is geen geld uitgeven.",
    },
    {
      name: "budget-kaarten",
      alt: "Budgetkaarten per categorie, met een balk en een invulveld",
      caption: "Per maand: hoeveel er nog over is, of hoeveel je erover bent.",
    },
    {
      name: "budget-jaar",
      alt: "De jaartabel met per maand het werkelijke en het begrote bedrag",
      caption: "Heel jaar: groen binnen budget, rood erover. Het kleine getal is het budget; klik erop om het aan te passen.",
    },
  ],
  rapportage: [
    {
      name: "rapportage-categorie",
      alt: "Ring met de uitgaven per categorie en de bedragen in een kolom ernaast",
      caption: "Uitgaven per categorie over de gekozen periode, grootste eerst.",
    },
    {
      name: "rapportage-vermogen",
      alt: "Een lijngrafiek met het saldo per rekening en het totaal",
      caption: "Vermogen: saldo per rekening en samen. Een rekening zonder beginstand staat er niet in.",
    },
    {
      name: "rapportage-per-rekening",
      alt: "Netto per rekening binnen de periode, naast het huidige saldo",
      caption: "Per rekening binnen de periode, zonder overboekingen tussen je eigen rekeningen.",
    },
  ],
  vastvariabel: [
    {
      name: "rapportage-vastvariabel",
      alt: "Gestapelde staven met een vlakke vaste laag en pieken erbovenop",
      caption: "Een vlakke onderlaag met pieken erbovenop. Alles wat je kunt bijsturen zit in die bovenlaag.",
    },
  ],
  terugkerend: [
    {
      name: "terugkerend-weergaven",
      alt: "Het maandtotaal en de weergaven Actief, Gestopt en Genegeerd",
      caption: "Het maandtotaal telt alleen maandelijkse uitgaven van reeksen die nog lopen.",
    },
    {
      name: "terugkerend-reeks",
      alt: "Een geopende reeks met bedragen, interval en de knoppen Negeren en Bevestigen",
      caption: "Bevestigen houdt een reeks vast als vaste last, Negeren zet hem weg.",
    },
  ],
  categorieen: [
    {
      name: "categorieen",
      alt: "De categorieënlijst met het label Dubbele kleur",
      caption: "De app kiest de kleuren zelf. Dubbele kleur: zelf gekozen, en al in gebruik bij een andere categorie.",
    },
    {
      name: "categorieen-bewerken",
      alt: "Het bewerkvenster van een categorie met soort, kleur en maandbudget",
      caption: "Soort, kleur en het standaard maandbudget.",
    },
  ],
  regels: [
    {
      name: "regels-voorstellen",
      alt: "De stand van de regelset en de lijst met voorstellen",
      caption: "Bovenaan hoe de regelset ervoor staat, daaronder de voorstellen: hoe zuiver ze zijn en hoe vaak ze raken.",
    },
    {
      name: "regels-bekijken",
      alt: "Een voorstel bekijken: past op, wordt gevuld en blijft staan",
      caption: "Voordat je een voorstel overneemt: hoeveel het raakt, hoeveel het invult, en wat zijn categorie houdt.",
    },
    {
      name: "regels-tabel",
      alt: "Regels met de labels Afgeleid, Overlapt en Nooit",
      caption: "\"Afgeleid\" komt van een overgenomen voorstel. \"Overlapt\" en \"Nooit\" zijn een seintje om nog eens te kijken: niet per se fout, wel de moeite waard.",
    },
  ],
  weergave: [
    {
      name: "weergave",
      alt: "Thema en accentkleuren",
      caption: "Thema en accentkleuren gelden per apparaat.",
    },
  ],
  backup: [
    {
      name: "backup",
      alt: "Exporteren en importeren van een back-up",
      caption: "Exporteren maakt één bestand met alles. Importeren vervangt alles in deze installatie.",
    },
  ],
};

// Groups in first-seen order, derived from the topics themselves so the index can
// never drift out of sync with what the sections actually are.
const GROUPS: { title: string; hue: Hue; items: HelpTopic[] }[] = (() => {
  const order: { title: string; hue: Hue; items: HelpTopic[] }[] = [];
  for (const topic of HELP_TOPICS) {
    let group = order.find((g) => g.title === topic.group);
    if (!group) {
      group = { title: topic.group, hue: topic.hue, items: [] };
      order.push(group);
    }
    group.items.push(topic);
  }
  return order;
})();

function Chip({ hue, icon }: { hue: Hue; icon: HelpTopic["icon"] }) {
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm"
      style={{ background: HUES[hue].ground, color: HUES[hue].ink }}
    >
      <Icon name={icon} className="h-4 w-4" />
    </span>
  );
}

/**
 * A screenshot of the app itself, taken from the built-in demo so no real figures are on
 * show - once per device and theme. A phone shows the phone capture, a laptop the laptop
 * one: the two differ in layout (cards against tables), and a laptop capture shrunk to a
 * phone was unreadable. The hidden three are `display: none`, so they never download.
 *
 * `width` and `height` are the file's own pixel size and are not optional: without them
 * a lazily loaded image has no height until it arrives, and a page of those turns
 * reading into a slideshow of jumping text.
 */
function Shot({ name, alt, caption }: { name: string; alt: string; caption: string }) {
  const shared = "h-auto w-full rounded-md border border-border-default";
  return (
    <figure className="mt-4">
      {(["laptop", "telefoon"] as const).map((device) => {
        const { width, height } = SIZES[`${name}-${device}` as keyof typeof SIZES];
        // Never wider than it was captured. Half of `width` because everything is taken
        // at 2x: without the cap a narrow strip is stretched into a blurry banner.
        const style = { maxWidth: width / 2 };
        return (
          <div key={device} className={`shot-${device}`}>
            {(["", "-dark"] as const).map((theme) => (
              <img
                key={theme}
                src={FILES[`../assets/help/${name}-${device}${theme}.webp`]}
                width={width}
                height={height}
                alt={alt}
                loading="lazy"
                style={style}
                className={`${theme ? "shot-dark" : "shot-light"} ${shared}`}
              />
            ))}
          </div>
        );
      })}
      <figcaption className="mt-2 caption text-ink-muted">{caption}</figcaption>
    </figure>
  );
}

/** Detail folded away. Native details/summary, so it works without script and keeps its
 *  state when you print or search the page. */
function Detail({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group mt-3 rounded-lg border border-border-default bg-surface-sunken px-3 py-2">
      <summary className="cursor-pointer list-none subheading text-ink-primary marker:content-none">
        <span className="text-accent group-open:hidden">Meer hierover: </span>
        {title}
      </summary>
      <div className="mt-2 space-y-2 body text-ink-secondary">{children}</div>
    </details>
  );
}

function Blocks({ blocks }: { blocks: HelpBlock[] }) {
  return (
    <>
      {blocks.map((block, index) =>
        block.type === "p" ? (
          <p key={index}>{block.node}</p>
        ) : (
          <Detail key={index} title={block.title}>
            {block.node}
          </Detail>
        ),
      )}
    </>
  );
}

function Section({ topic }: { topic: HelpTopic }) {
  const shots = SHOTS[topic.id];
  return (
    <section
      id={topic.id}
      // No scroll-mt here: index.css sets scroll-padding-top on the document, which keeps
      // every anchor in the app clear of the sticky header. Both together would stack
      // into a gap of nearly two headers.
      className="border-t border-border-default pt-8 first:border-0 first:pt-0"
    >
      <div className="flex items-center gap-3">
        <Chip hue={topic.hue} icon={topic.icon} />
        <h2 className="heading">{topic.title}</h2>
        {topic.open && (
          <Link
            to={topic.open.to}
            onClick={() => rememberHelp({ id: topic.id, label: topic.open!.label })}
            className="bt-btn bt-btn--ghost bt-btn--sm ml-auto shrink-0"
          >
            Openen
          </Link>
        )}
      </div>
      <div className="mt-3 space-y-3 body">
        <p>{topic.lead}</p>
        {shots?.map((shot, index) => <Shot key={index} {...shot} />)}
        <Blocks blocks={topic.body} />
      </div>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent subheading text-on-accent">
        {n}
      </span>
      <span className="pt-0.5">
        <strong className="text-ink-primary">{title}</strong> <span className="text-ink-secondary">{children}</span>
      </span>
    </li>
  );
}

/**
 * Which section you are currently reading.
 *
 * Measured against a band near the top of the viewport rather than the whole screen: on
 * a page this tall several sections are visible at once, and the one you are reading is
 * the one just under the header, not whichever happens to cover the most pixels.
 */
function useActiveSection(ids: string[]): string {
  const [active, setActive] = useState(ids[0]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-56px 0px -70% 0px" },
    );
    for (const id of ids) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [ids]);

  // Keep the address bar in step, so a refresh or a copied link lands where you were
  // reading. replaceState rather than a router navigation: this is not a new place you
  // went, and it should not fill the back button with every section you scrolled past.
  useEffect(() => {
    if (!active || window.scrollY === 0) return;
    if (window.location.hash === `#${active}`) return;
    window.history.replaceState(null, "", `#${active}`);
  }, [active]);

  return active;
}

/** The index, kept in view while you read. Desktop only: below that it would eat the
 *  screen, and there the cards at the top of the page already are the menu. */
function Sidebar({ active }: { active: string }) {
  return (
    <nav aria-label="Secties" className="sticky top-20 hidden max-h-[calc(100vh-6rem)] overflow-y-auto lg:block">
      {GROUPS.map((group) => (
        <div key={group.title} className="mb-4">
          <p className="bt-stat__label px-2">{group.title}</p>
          <ul className="mt-1">
            {group.items.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={active === item.id ? "true" : undefined}
                  className={`flex items-center gap-2 rounded-sm px-2 py-1.5 body-sm transition ${
                    active === item.id
                      ? "bg-accent-subtle font-medium text-accent"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
                  }`}
                >
                  <Icon name={item.icon} className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Appears once scrolling down has hidden the menu at the top. Mobile mostly, where
 *  there is no sidebar to fall back on.
 *
 *  Left corner, not right: right is Toast's corner from `sm:` up (see Toast.tsx), and
 *  this button shows at exactly the widths (640-1024px) where Toast has already moved
 *  back down there too - measured colliding at 700/800/1000/1023px before this fix.
 *  HelpReturn/PageHelp already return null on /uitleg, so the left corner is free here. */
function ToTop() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > 700);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!shown) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0 })}
      // Lifted clear of the bottom bar, the same offset the help stack in `Layout`
      // uses. Measured on this page at 390/600/700/767px: at `bottom-5` the pill
      // overlapped the nav by 36px, which is most of its height.
      className="fixed left-5 z-40 flex items-center gap-2 rounded-full border border-border-default bg-surface-raised px-4 py-2.5 subheading text-ink-primary shadow-lg transition hover:bg-surface-hover lg:hidden"
      style={{ bottom: "calc(var(--size-bottom-nav) + var(--space-4))" }}
    >
      <Icon name="chevron-down" className="h-4 w-4 rotate-180" />
      Naar het menu
    </button>
  );
}

export default function HelpPage() {
  // Arriving at /uitleg#intern from another page does not scroll on its own: the browser
  // resolves the hash before this component has rendered anything to scroll to. The
  // index links inside the page are ordinary same-document anchors and need no help.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  const ids = useMemo(() => HELP_TOPICS.map((topic) => topic.id), []);
  const active = useActiveSection(ids);

  return (
    // `space-8` between whole sections, the widest of the separating steps - this page
    // is long-form reading, so its sections stand further apart than elsewhere.
    <div className="bt-stack" style={{ gap: "var(--space-8)" }}>
      {/* No <h1>: the TopBar already reads "Uitleg". */}
      <p className="max-w-2xl body-lg text-ink-secondary">
        Deze app doet wat je spreadsheet deed, maar dan zonder het overtikken. Je zet er
        bankbestanden in, geeft uitgaven een categorie, en de rest rolt daaruit.
      </p>

      <PageSection title="In drie stappen">
        <ol className="space-y-3 body">
          <Step n={1} title="Importeer je bankbestanden.">
            KNAB of ASN, zo ver terug als je hebt. Dezelfde regel twee keer uploaden kan
            geen kwaad: die wordt herkend en overgeslagen.
          </Step>
          <Step n={2} title="Geef uitgaven een categorie.">
            De eerste keer is werk. Daarna leert de app van je correcties en stelt hij
            regels voor, zodat de volgende import al grotendeels gedaan is.
          </Step>
          <Step n={3} title="Kijk waar je staat.">
            Budget, rapportage en terugkerende kosten vullen zichzelf zodra er
            gecategoriseerde transacties zijn. Je hoeft er niets extra voor in te vullen.
          </Step>
        </ol>
      </PageSection>

      {/* The index doubles as a map of the app: same icons as the navigation bar, so a
          section is recognisable before you read its name. On a wide screen the sidebar
          is the index, so showing both would be the same list twice. */}
      <nav aria-label="Inhoud" className="grid gap-6 sm:grid-cols-2 lg:hidden">
        {GROUPS.map((group) => (
          <PageSection key={group.title} title={group.title}>
            <ListFrame>
              <ul>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <a href={`#${item.id}`} className="bt-txrow">
                      <span className="bt-txrow__mark" style={{ background: "transparent" }}>
                        <Chip hue={group.hue} icon={item.icon} />
                      </span>
                      <span className="bt-txrow__body">
                        <span className="bt-txrow__title">{item.title}</span>
                        <span className="bt-txrow__meta">{item.blurb}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </ListFrame>
          </PageSection>
        ))}
      </nav>

      <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <Sidebar active={active} />

        {/* No card around the topics: each one is already a headed block, and a frame
            around the lot turned every closing block into what read as a stray rule. */}
        <div className="bt-stack min-w-0" style={{ gap: "var(--space-8)" }}>
          {HELP_TOPICS.map((topic) => (
            <Section key={topic.id} topic={topic} />
          ))}
        </div>
      </div>

      <ToTop />
    </div>
  );
}
