import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { AuthOptions, Dashboard, User } from "../lib/types";
import logoMark from "../assets/logo-mark.png";
import { Banner, Button, IconButton, useDismiss, useIsMobile, useMediaQuery } from "./ui";
import { OfflineBanner } from "./Offline";
import { BottomNav, SideNav, TopBar, type NavItem } from "./nav";
import { Sheet } from "./Sheet";
import { useConfirm } from "./Confirm";
import HelpReturn from "./HelpReturn";
import PageHelp from "./PageHelp";
import { useToast } from "./Toast";
import { useTheme, type ThemeMode } from "./Theme";
import { Icon, type IconName } from "./icons";

const NAV_COLLAPSED_KEY = "bt-nav-collapsed";

/**
 * Whether the side nav is collapsed to its 64px rail.
 *
 * Two rules, both from the design system: "persist the collapsed state per person,
 * and keep it collapsed on narrow desktop widths where the table needs the room."
 *
 * So a stored choice always wins, and without one the width decides. `bp-xl` is where
 * that line sits, measured rather than picked: the budget matrix needs 1280px to fit a
 * whole year, and collapsing the nav hands back 184px - enough to make that work from
 * roughly 1100px up.
 */
function useNavCollapsed(): [boolean, (next: boolean) => void] {
  const wide = useMediaQuery("(min-width: 1280px)");
  const [stored, setStored] = useState<boolean | null>(() => {
    const raw = localStorage.getItem(NAV_COLLAPSED_KEY);
    return raw === null ? null : raw === "1";
  });

  const set = (next: boolean) => {
    setStored(next);
    localStorage.setItem(NAV_COLLAPSED_KEY, next ? "1" : "0");
  };

  return [stored ?? !wide, set];
}

// The pages you touch day to day.
const PRIMARY: NavItem[] = [
  { value: "/", to: "/", end: true, label: "Overzicht", icon: "overview" },
  { value: "/transacties", to: "/transacties", label: "Transacties", icon: "transactions" },
  { value: "/budget", to: "/budget", label: "Budget", icon: "wallet" },
  { value: "/rapportage", to: "/rapportage", label: "Rapportage", icon: "bars" },
  { value: "/terugkerend", to: "/terugkerend", label: "Terugkerend", icon: "refresh" },
  { value: "/importeren", to: "/importeren", label: "Importeren", icon: "download" },
];

// Things you set up once and rarely revisit.
const SETTINGS: NavItem[] = [
  { value: "/regels", to: "/regels", label: "Regels", icon: "rules" },
  { value: "/categorieen", to: "/categorieen", label: "Categorieën", icon: "tag" },
  { value: "/rekeningen", to: "/rekeningen", label: "Rekeningen", icon: "bank" },
  { value: "/backup", to: "/backup", label: "Back-up", icon: "upload" },
  { value: "/ai-instellingen", to: "/ai-instellingen", label: "AI-instellingen", icon: "sparkle" },
  { value: "/weergave", to: "/weergave", label: "Weergave", icon: "palette" },
  { value: "/api", to: "/api", label: "API", icon: "code" },
];

const HELP: NavItem = { value: "/uitleg", to: "/uitleg", label: "Uitleg", icon: "help" };

/**
 * What the top bar calls the page you are on.
 *
 * Derived from the same lists the navigation is built from, so a route can never
 * be in the nav under one name and titled another - and a page added to the nav
 * gets its title for free.
 */
const TITLES = new Map(
  [...PRIMARY, ...SETTINGS, HELP].map((item) => [item.to as string, item.label]),
);

function titleFor(pathname: string): string {
  if (pathname === "/") return "Overzicht";
  const match = [...TITLES.keys()]
    .filter((path) => path !== "/" && pathname.startsWith(path))
    .sort((a, b) => b.length - a.length)[0];
  return match ? (TITLES.get(match) as string) : "Budget Tracker";
}

/**
 * Cycles system, light, dark and back.
 *
 * One button rather than a menu: switching theme is something you do on a whim, usually
 * because the room got darker, and two clicks at most beats opening something. The icon
 * shows the mode you are *in*, so "system" is visible as a state of its own instead of
 * being hidden behind whichever of light or dark it currently resolves to.
 */
function ThemeToggle() {
  const { mode, setMode } = useTheme();
  const next: Record<ThemeMode, ThemeMode> = { system: "light", light: "dark", dark: "system" };
  const labels: Record<ThemeMode, string> = {
    system: "Systeem",
    light: "Licht",
    dark: "Donker",
  };
  const icons: Record<ThemeMode, IconName> = {
    system: "monitor",
    light: "sun",
    dark: "moon",
  };

  return (
    <IconButton
      icon={icons[mode]}
      label={`Thema: ${labels[mode]}. Klik voor ${labels[next[mode]].toLowerCase()}.`}
      onClick={() => setMode(next[mode])}
    />
  );
}

function UserMenu({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const container = useDismiss(open, () => setOpen(false));
  const name = user.display_name || user.username;

  return (
    <div className="relative" ref={container}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={name}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-subtle text-sm font-semibold text-accent transition hover:bg-accent-subtle"
      >
        {name.slice(0, 1).toUpperCase()}
        <span className="sr-only">Account van {name}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1 w-52 overflow-hidden rounded-md border border-border-default bg-surface-raised py-1 shadow-lg"
        >
          <p className="truncate px-3 py-2 body-sm">
            <span className="font-medium">{name}</span>
            {user.email && <span className="block truncate caption text-ink-muted">{user.email}</span>}
          </p>
          <div className="my-1 border-t border-border-subtle" />
          <button
            type="button"
            role="menuitem"
            onClick={onLogout}
            className="w-full px-3 py-2 text-left body-sm text-ink-primary hover:bg-surface-hover"
          >
            Uitloggen
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Start a new page at the top.
 *
 * A single-page app keeps the scroll position across a route change, so stepping from
 * a long transaction list to Rapportage dropped you halfway down a page you had never
 * seen. Not specific to any one link: it happened on every navigation, including the
 * navigation bar itself.
 *
 * `behavior: "instant"` on purpose: the stylesheet asks for smooth scrolling, which is
 * right for a jump within a page and wrong here - a new page should already be at the
 * top, not glide there. A hash is left alone: that is someone aiming at a section, and
 * the page handles it itself.
 */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, hash]);
  return null;
}

/** Everything the five-slot bottom bar could not take. */
function MoreSheet({
  onClose,
  version,
  waiting,
}: {
  onClose: () => void;
  version?: string;
  waiting: Record<string, number>;
}) {
  const rest = [...PRIMARY.slice(4), ...SETTINGS, HELP];
  return (
    <Sheet variant="bottom" title="Alles" onClose={onClose}>
      <nav aria-label="Overige pagina's" className="-mx-4 -mt-2">
        {rest.map((item) => (
          <NavLink
            key={item.value}
            to={item.to as string}
            onClick={onClose}
            className="flex items-center gap-3 px-4 py-3 body-lg text-ink-primary hover:bg-surface-hover"
          >
            <Icon name={item.icon} size={20} className="text-ink-muted" />
            {item.label}
            {(waiting[item.value] ?? 0) > 0 && (
              <>
                <span
                  data-waiting
                  aria-hidden
                  className="ml-auto h-2 w-2 rounded-full"
                  style={{ background: "var(--negative)" }}
                />
                <span className="bt-sr">({waiting[item.value]} te doen)</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {/* There is no side nav on a phone to carry the build number, so it lands
          here - still findable when you need it after a deploy, out of the way
          when you do not. */}
      {version && (
        <p className="mt-4 border-t border-border-subtle pt-3 caption text-ink-muted">
          Budget Tracker {version}
        </p>
      )}
    </Sheet>
  );
}

export default function Layout({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const { notify } = useToast();
  const location = useLocation();
  const mobile = useIsMobile();
  const [navCollapsed, setNavCollapsed] = useNavCollapsed();
  const [moreOpen, setMoreOpen] = useState(false);

  // Leaving the page is what closes the sheet - it has done its job.
  useEffect(() => setMoreOpen(false), [location.pathname]);

  // The counts next to Transacties, Terugkerend and Regels.
  const { data } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<Dashboard>("/api/reports/dashboard"),
  });

  // Which build is serving this page; handy right after a deploy.
  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: () => api.get<{ version: string }>("/api/health"),
    staleTime: Infinity,
  });

  const { data: authOptions } = useQuery({
    queryKey: ["auth-options"],
    queryFn: () => api.get<AuthOptions>("/api/auth/options"),
    staleTime: Infinity,
  });

  // Rebuilds the demo's data from scratch. Every cached query is stale afterwards, so
  // the whole cache is dropped rather than picking invalidations one by one.
  const resetDemo = useMutation({
    mutationFn: () => api.post<{ transactions: number }>("/api/demo/reset", {}),
    onSuccess: (result) => {
      queryClient.clear();
      notify(`Demo teruggezet — ${result.transactions} transacties opnieuw aangemaakt.`, {
        tone: "positive",
      });
    },
    onError: () => notify("Resetten is niet gelukt.", { tone: "negative" }),
  });

  const logout = async () => {
    await api.post("/api/auth/logout");
    queryClient.clear();
    window.location.assign("/");
  };

  // What is still waiting on each page. Deliberately quiet - a number in the side
  // nav, a dot on a phone - rather than a banner: a reminder, not an interruption.
  const waiting: Record<string, number> = {
    "/transacties": data?.uncategorised_count ?? 0,
    "/terugkerend": data?.recurring_to_review ?? 0,
    "/regels": data?.pending_rule_suggestions ?? 0,
  };
  const inbox = waiting["/transacties"];
  const withCount = (items: NavItem[]) =>
    items.map((item) =>
      (waiting[item.value] ?? 0) > 0 ? { ...item, count: waiting[item.value] } : item,
    );
  // Terugkerend and Regels live behind "Meer" on a phone, so that is where their dot goes.
  const behindMore = [...PRIMARY.slice(4), ...SETTINGS].some((item) => (waiting[item.value] ?? 0) > 0);

  // Four destinations plus "Meer": five is what fits a phone without the labels
  // turning into abbreviations.
  const bottomItems: NavItem[] = [
    ...withCount(PRIMARY.slice(0, 4)).map((item) =>
      item.value === "/transacties" ? { ...item, dot: inbox > 0, count: undefined } : item,
    ),
    { value: "more", label: "Meer", icon: "list", dot: behindMore },
  ];

  const actions = (
    <span className="flex shrink-0 items-center gap-1">
      <ThemeToggle />
      <PageHelp />
      <UserMenu user={user} onLogout={logout} />
    </span>
  );

  return (
    <div className="flex min-h-full">
      {/* `sticky` rather than `fixed`: the column then simply is as tall as the
          viewport and scrolls its own overflow, without the content column needing
          a matching left margin that has to be kept in sync by hand. */}
      {!mobile && (
        <SideNav
          // No `hidden md:flex` here: `.bt-sidenav` sets `display:flex` itself and
          // Tailwind's `hidden` is equally specific, so which one wins would come
          // down to stylesheet order. The `!mobile` guard decides it instead.
          className="sticky top-0 h-screen shrink-0 overflow-y-auto"
          value={location.pathname}
          collapsed={navCollapsed}
          header={
            <div
              className={`mb-2 flex gap-1 ${
                // 64px has no room for the mark and the toggle side by side, so the
                // rail stacks them.
                navCollapsed ? "flex-col items-center" : "items-center"
              }`}
            >
              <Link
                to="/"
                className={`flex min-w-0 items-center gap-2 px-2 py-1 ${
                  navCollapsed ? "justify-center" : "flex-1"
                }`}
                title={navCollapsed ? "Budget Tracker" : undefined}
              >
                <img src={logoMark} alt="" className="h-7 w-7 shrink-0 object-contain" />
                {!navCollapsed && (
                  <span className="min-w-0">
                    <span className="heading block truncate">Budget Tracker</span>
                    {/* The running build belongs to the app, not to the page you
                        happen to be on - beside the title it read as
                        "Transacties dev". */}
                    {health?.version && (
                      <span
                        className="caption block truncate text-ink-muted"
                        title="Draaiende versie"
                      >
                        {health.version}
                      </span>
                    )}
                  </span>
                )}
              </Link>
              <IconButton
                icon={navCollapsed ? "chevron-right" : "chevron-left"}
                label={navCollapsed ? "Navigatie uitklappen" : "Navigatie inklappen"}
                onClick={() => setNavCollapsed(!navCollapsed)}
              />
            </div>
          }
          groups={[
            { items: withCount(PRIMARY) },
            { label: "Beheer", items: withCount(SETTINGS) },
            { label: "Meer", items: [HELP] },
          ]}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-[var(--z-nav)]">
          {/* The bar names the page on every width. On a phone that is the more
              useful of the two things it could say - you know which app you
              opened; what you need is where you are. The mark lives in the side
              nav, which is the column that is missing there anyway. */}
          <TopBar title={titleFor(location.pathname)} actions={actions} />

          <OfflineBanner />
          {/* A demo instance is a separate deployment against its own database; nobody
              should have to guess whether the numbers on screen are somebody's real ones. */}
          {authOptions?.demo_mode && (
            <Banner
              tone="warning"
              className="rounded-none border-x-0 border-t-0"
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={resetDemo.isPending}
                  onClick={async () => {
                    const ok = await confirm(
                      "Alles terugzetten naar de begintoestand? Elke wijziging die sinds de " +
                        "vorige reset is gemaakt verdwijnt.",
                      { title: "Demo resetten", confirmLabel: "Resetten", danger: false },
                    );
                    if (ok) resetDemo.mutate();
                  }}
                >
                  {resetDemo.isPending ? "Bezig…" : "Demo resetten"}
                </Button>
              }
            >
              <strong>Demo</strong> — alle bedragen en rekeningen hier zijn verzonnen. Klik gerust
              rond; niets hiervan is echt.
            </Banner>
          )}
        </div>

        <ScrollToTop />

        {/* The bottom bar is fixed, so the last rows of a page would sit underneath it
            without room made for them here. */}
        <main
          className="mx-auto w-full max-w-[var(--size-content-max)] flex-1 px-4 py-6 sm:px-6"
          style={mobile ? { paddingBottom: "calc(var(--size-bottom-nav) + var(--space-6))" } : undefined}
        >
          <Outlet />
        </main>
      </div>

      {mobile && (
        <>
          <BottomNav
            className="fixed inset-x-0 bottom-0 z-[var(--z-nav)]"
            value={location.pathname}
            items={bottomItems}
            onChange={(next) => next === "more" && setMoreOpen(true)}
          />
          {moreOpen && (
            <MoreSheet
              onClose={() => setMoreOpen(false)}
              version={health?.version}
              waiting={waiting}
            />
          )}
        </>
      )}

      {/*
        Bottom-left, away from the toasts (bottom-right, Toast.tsx): only HelpReturn's
        "way back" lives here now. PageHelp's "?" used to float here too, on top of
        open sheets; it moved into the top bar. On a phone the bottom bar owns the
        true corner, so this starts above it.
      */}
      <div
        className="pointer-events-none fixed left-4 z-[var(--z-overlay)] flex flex-col-reverse items-start gap-2"
        style={{
          bottom: mobile
            ? "calc(var(--size-bottom-nav) + var(--space-4))"
            : "var(--space-4)",
        }}
      >
        <HelpReturn />
      </div>
    </div>
  );
}
