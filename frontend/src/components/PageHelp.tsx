import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation } from "react-router-dom";
import { helpTopic, type HelpBlock } from "../content/help";
import { rememberHelp } from "./HelpReturn";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";
import { IconButton, useIsMobile } from "./ui";

/**
 * Which topics belong to which screen. Keyed on the router pathname rather than passed
 * in per page: the button lives in one spot in the chrome (see below), so there is
 * exactly one place that needs to know the mapping.
 *
 * Every page has one (PageHelp.test.tsx checks). A path with no entry - /uitleg
 * itself - gets the plain link to the full Uitleg page instead.
 */
export const ROUTE_TOPICS: Record<string, string[]> = {
  "/": ["overzicht"],
  "/transacties": ["transacties", "categoriseren", "intern", "ai"],
  "/budget": ["budget"],
  "/rapportage": ["rapportage", "vastvariabel"],
  "/terugkerend": ["terugkerend"],
  "/importeren": ["importeren", "migratie"],
  "/rekeningen": ["rekeningen"],
  "/regels": ["regels"],
  "/ai-instellingen": ["ai"],
  "/weergave": ["weergave"],
  "/backup": ["backup"],
  "/categorieen": ["categorieen"],
  "/api": ["api"],
};

/**
 * The "?" in the top bar, for whichever screen you are on.
 *
 * It used to be a second "?" floating in the bottom-left corner, next to a top-bar
 * "?" that went to the full Uitleg page. Floating meant it sat on top of everything,
 * open sheets included, and two question marks meant guessing which one did what. Now
 * there is one: it opens this page's explanation in a `Sheet`, which links onward to
 * the full version; on a page without its own explanation it goes straight there.
 */
export default function PageHelp() {
  const { pathname } = useLocation();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);

  // A different page under your feet is a different explanation, or none at all -
  // never leave the old one hanging open over a screen it no longer describes.
  useEffect(() => setOpen(false), [pathname]);

  const entries = (ROUTE_TOPICS[pathname] ?? [])
    .map(helpTopic)
    .filter((topic): topic is NonNullable<typeof topic> => Boolean(topic));

  if (entries.length === 0) {
    return (
      <NavLink to="/uitleg" title="Uitleg" className="bt-iconbtn">
        <Icon name="help" size={20} />
        <span className="sr-only">Uitleg</span>
      </NavLink>
    );
  }

  return (
    <>
      <IconButton
        icon="help"
        label="Uitleg bij deze pagina"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      />
      {/* Portalled: the top bar sits in a sticky wrapper at `--z-nav`, which caps anything
          inside it at that level - the bottom nav, later in the page, then covered the
          sheet's footer. */}
      {open &&
        createPortal(
          <Sheet
            variant={mobile ? "bottom" : "dialog"}
            title="Uitleg"
            onClose={() => setOpen(false)}
            footer={
              <Link
                className="bt-btn bt-btn--secondary"
                to="/uitleg"
                onClick={() => setOpen(false)}
              >
                Alle uitleg
              </Link>
            }
          >
            <div className="space-y-5">
              {entries.map((topic, index) => (
                <div
                  key={topic.id}
                  className={
                    index > 0
                      ? "border-t border-border-default pt-4"
                      : undefined
                  }
                >
                  <p className="text-sm font-semibold text-ink-primary">
                    {topic.title}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    {topic.lead}
                  </p>
                  <PanelBlocks blocks={topic.body} />
                  {topic.open && (
                    <Link
                      to={`/uitleg#${topic.id}`}
                      onClick={() => {
                        rememberHelp({
                          id: topic.id,
                          label: topic.open!.label,
                        });
                        setOpen(false);
                      }}
                      className="mt-2 inline-block text-xs font-medium text-accent hover:underline"
                    >
                      Volledige uitleg, met screenshots →
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </Sheet>,
          document.body,
        )}
    </>
  );
}

/**
 * The same blocks the Uitleg page renders, minus the screenshots - see
 * `content/help.tsx`. A "detail" block stays a small heading plus its text rather than
 * a second, nested fold: the sheet itself is already the "tell me more" a reader
 * reached for, so folding its contents again would just be an extra click to undo.
 *
 * No `<img>` anywhere in this file, so opening the sheet never fetches a screenshot -
 * regardless of how the app happens to be bundled.
 */
function PanelBlocks({ blocks }: { blocks: HelpBlock[] }) {
  return (
    <div className="mt-2 space-y-2.5 text-sm leading-relaxed text-ink-secondary">
      {blocks.map((block, index) =>
        block.type === "p" ? (
          <p key={index}>{block.node}</p>
        ) : (
          <div key={index}>
            <p className="text-xs font-medium text-ink-primary">
              {block.title}
            </p>
            <div className="mt-0.5">{block.node}</div>
          </div>
        ),
      )}
    </div>
  );
}
