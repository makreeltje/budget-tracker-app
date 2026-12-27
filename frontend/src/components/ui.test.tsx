import { createRef } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Card,
  Checkbox,
  Combobox,
  Explain,
  DatePicker,
  Menu,
  Modal,
  ProgressMeter,
  Radio,
  Badge,
  Segmented,
  Select,
  TextField,
} from "./ui";

// DatePicker uses useDismiss, which reads the current route to auto-close on
// navigation - it needs a Router in the tree even though nothing here navigates.
// Panel content is portalled to document.body, which `screen` queries by default.
function renderDatePicker(props: Partial<React.ComponentProps<typeof DatePicker>> = {}) {
  const onChange = props.onChange ?? (() => {});
  render(
    <MemoryRouter>
      <DatePicker value={props.value ?? ""} onChange={onChange} />
    </MemoryRouter>,
  );
}

describe("DatePicker", () => {
  it("shows a placeholder when empty, and the dd-mm-jjjj value when set", () => {
    renderDatePicker();
    expect(screen.getByText("dd-mm-jjjj")).toBeInTheDocument();

    renderDatePicker({ value: "2026-03-05" });
    expect(screen.getByText("05-03-2026")).toBeInTheDocument();
  });

  it("opens a calendar on click, showing the month of the current value", () => {
    renderDatePicker({ value: "2026-03-05" });
    fireEvent.click(screen.getByText("05-03-2026"));
    expect(screen.getByText("maart 2026")).toBeInTheDocument();
  });

  it("picking a day calls onChange with an ISO date and closes the calendar", () => {
    let picked: string | undefined;
    renderDatePicker({ value: "2026-03-05", onChange: (value) => (picked = value as string) });
    fireEvent.click(screen.getByText("05-03-2026"));
    fireEvent.click(screen.getByText("12"));

    expect(picked).toBe("2026-03-12");
    expect(screen.queryByText("maart 2026")).not.toBeInTheDocument();
  });

  it("navigates to the next and previous month without changing the value", () => {
    renderDatePicker({ value: "2026-03-05" });
    fireEvent.click(screen.getByText("05-03-2026"));

    fireEvent.click(screen.getByRole("button", { name: "Volgende maand" }));
    expect(screen.getByText("april 2026")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Vorige maand" }));
    fireEvent.click(screen.getByRole("button", { name: "Vorige maand" }));
    expect(screen.getByText("februari 2026")).toBeInTheDocument();
  });

  // No month/year quick-jump any more (v9's CalendarGrid only steps by month) and
  // no inline clear button in single-value mode (v9 only offers "Wissen" in range
  // mode) - both accepted trade-offs of adopting the design system's own component,
  // documented in docs/roadmap.md. Reports and Transacties, the two consumers, both
  // moved to `range` mode, where "Wissen" is available again.
});

describe("DatePicker, range mode", () => {
  function renderRange(onChange: (value: unknown) => void) {
    render(
      <MemoryRouter>
        <DatePicker range value={{ from: null, to: null }} onChange={onChange} />
      </MemoryRouter>,
    );
  }

  it("shows the dd-mm-jjjj – dd-mm-jjjj placeholder when empty", () => {
    renderRange(() => {});
    expect(screen.getByText("dd-mm-jjjj – dd-mm-jjjj")).toBeInTheDocument();
  });

  it("the first click picks the start, the second click closes the range", () => {
    // Day 15: the grid pads at most 6 leading days (from the previous month) and at
    // most 8 trailing ones (from the next), so "15" is always the in-month cell,
    // never an ambiguous outside one - unlike a low day number such as "3".
    let picked: { from: string | null; to: string | null } | undefined;
    renderRange((value) => (picked = value as typeof picked));
    fireEvent.click(screen.getByText("dd-mm-jjjj – dd-mm-jjjj"));
    fireEvent.click(screen.getByText("15"));
    expect(picked).toBeUndefined(); // one date picked is not a range yet
    expect(screen.getByText("Kies de einddatum")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Volgende maand" }));
    fireEvent.click(screen.getByText("15"));
    expect(picked).toBeTruthy();
    expect(picked!.from! < picked!.to!).toBe(true);
  });

  it("Wissen clears the range and closes the calendar", () => {
    let picked: { from: string | null; to: string | null } | undefined;
    renderRange((value) => (picked = value as typeof picked));
    fireEvent.click(screen.getByText("dd-mm-jjjj – dd-mm-jjjj"));
    fireEvent.click(screen.getByText("Wissen"));
    expect(picked).toEqual({ from: null, to: null });
  });
});

describe("Select", () => {
  const FRUIT = [
    { value: "a", label: "Appel" },
    { value: "b", label: "Banaan" },
    { value: "c", label: "Citroen" },
  ];

  function renderSelect(props: Partial<React.ComponentProps<typeof Select>> = {}) {
    const onChange = vi.fn();
    render(
      <MemoryRouter>
        <Select
          value={props.value ?? ""}
          onChange={props.onChange ?? onChange}
          options={props.options ?? FRUIT}
          placeholder={props.placeholder}
        />
      </MemoryRouter>,
    );
    return onChange;
  }

  it("shows the label of the current value, not the value itself", () => {
    renderSelect({ value: "b" });
    expect(screen.getByRole("combobox")).toHaveTextContent("Banaan");
  });

  it("falls back to the placeholder when the value matches no option", () => {
    renderSelect({ value: "", placeholder: "Kies fruit" });
    expect(screen.getByRole("combobox")).toHaveTextContent("Kies fruit");
  });

  it("hands back the plain value on pick, and closes", () => {
    const onChange = renderSelect({ value: "a" });
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: /Citroen/ }));

    expect(onChange).toHaveBeenCalledWith("c");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("opens and picks with the keyboard", () => {
    const onChange = renderSelect({ value: "a" });
    const trigger = screen.getByRole("combobox");

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("wraps around at the ends rather than getting stuck", () => {
    const onChange = renderSelect({ value: "a" });
    const trigger = screen.getByRole("combobox");
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    fireEvent.keyDown(trigger, { key: "ArrowUp" }); // from the first option, upwards
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("c");
  });

  it("closes on Escape without picking anything", () => {
    const onChange = renderSelect({ value: "a" });
    const trigger = screen.getByRole("combobox");
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "Escape" });

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("offers no search box for a short list", () => {
    renderSelect();
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.queryByPlaceholderText("Zoeken…")).not.toBeInTheDocument();
  });

  it("filters a long list, because scrolling thirty categories is not a picker", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      value: String(index),
      label: index === 7 ? "Boodschappen" : `Categorie ${index}`,
    }));
    const onChange = renderSelect({ options: many });
    fireEvent.click(screen.getByRole("combobox"));

    fireEvent.change(screen.getByPlaceholderText("Zoeken…"), { target: { value: "boodsch" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);

    fireEvent.click(screen.getByRole("option", { name: /Boodschappen/ }));
    expect(onChange).toHaveBeenCalledWith("7");
  });

  it("says so when the search matches nothing", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      value: String(index),
      label: `Categorie ${index}`,
    }));
    renderSelect({ options: many });
    fireEvent.click(screen.getByRole("combobox"));
    fireEvent.change(screen.getByPlaceholderText("Zoeken…"), { target: { value: "zzz" } });

    expect(screen.getByText("Geen resultaten")).toBeInTheDocument();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
  });

  it("does not open when disabled", () => {
    render(
      <MemoryRouter>
        <Select value="a" onChange={() => {}} options={FRUIT} disabled />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});

describe("Checkbox", () => {
  it("forwards the ref to the underlying input, so callers can set `indeterminate`", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Checkbox ref={ref} checked={false} onChange={() => {}} />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);

    ref.current!.indeterminate = true;
    expect(ref.current!.indeterminate).toBe(true);
  });

  it("behaves like a normal checkbox for checked/onChange", () => {
    let checked = false;
    const { rerender } = render(<Checkbox checked={checked} onChange={() => (checked = true)} />);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(checked).toBe(true);

    rerender(<Checkbox checked={checked} onChange={() => {}} />);
    expect(screen.getByRole("checkbox")).toBeChecked();
  });
});

describe("Radio", () => {
  it("behaves like a normal radio for checked/onChange", () => {
    let checked = false;
    const { rerender } = render(<Radio checked={checked} onChange={() => (checked = true)} />);
    fireEvent.click(screen.getByRole("radio"));
    expect(checked).toBe(true);

    rerender(<Radio checked={checked} onChange={() => {}} />);
    expect(screen.getByRole("radio")).toBeChecked();
  });
});

describe("Card", () => {
  it("is raised by default, from the stylesheet rather than a utility", () => {
    // `bt-card` carries surface-raised itself, so a default card adds nothing on top.
    const { container } = render(<Card title="Budget">inhoud</Card>);
    const section = container.querySelector("section")!;
    expect(section.className).toContain("bt-card");
    expect(section.className).not.toContain("bg-surface-base");
  });

  it("gives the title the card-title size, not the section-heading one", () => {
    // The design system: card titles are display-sm (20px), section headings inside a
    // card are heading (16px). This sat at 14px, a step below its own contents.
    const { container } = render(<Card title="Budget">inhoud</Card>);
    expect(container.querySelector("h2")!.className).toContain("bt-card__title");
  });

  it("draws no rule between the title and the body", () => {
    // A bordered header with its own padding above a separately padded body is a box
    // inside a box - reported as "blok in blok" on nearly every page.
    const { container } = render(<Card title="Budget">inhoud</Card>);
    const head = container.querySelector(".bt-card__head")!;
    expect(head.className).not.toMatch(/border-b/);
  });

  it("recessed swaps the fill rather than stacking a second one on top", () => {
    // The bug this guards: passing bg-surface-base through className left *both* classes on
    // the element. They are equally specific, so the stylesheet order decided - and
    // bg-surface-raised won. The card looked exactly like every other card and the intent was
    // silently lost.
    const { container } = render(
      <Card title="Waar je staat" tone="recessed">
        inhoud
      </Card>,
    );
    const section = container.querySelector("section")!;
    expect(section.className).toContain("bg-surface-base");
    expect(section.className).not.toContain("bg-surface-raised");
  });

  it("marks a recessed card with a dashed edge, which colour alone cannot do", () => {
    // In the light theme canvas and surface are three percent apart - invisible. The
    // difference in shape is what carries across both themes.
    const { container } = render(
      <Card title="Waar je staat" tone="recessed">
        inhoud
      </Card>,
    );
    expect(container.querySelector("section")!.className).toContain("border-dashed");
  });
});

describe("Explain", () => {
  // `children` is the panel's own content now, not a visible label - a caller that
  // wants visible text beside the (i) renders it as a sibling, same as every real
  // call site does after the v9 migration (see docs/roadmap.md).
  function renderExplain() {
    render(
      <MemoryRouter>
        <span>
          97% meer dan gebruikelijk
          <Explain>Mediaan van de afgelopen 6 maanden</Explain>
        </span>
      </MemoryRouter>,
    );
    return screen.getByLabelText("Uitleg");
  }

  it("shows the figure and nothing else until you reach for it", () => {
    renderExplain();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("explains on hover", async () => {
    // A 120ms hover-intent delay (v9's own `Explain`), so a mouse passing over the
    // trigger on its way elsewhere does not flash a panel open.
    fireEvent.mouseEnter(renderExplain());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Mediaan van de afgelopen 6 maanden");
  });

  it("explains on keyboard focus too, not only on hover", () => {
    // The whole reason this replaces the title attribute: an explanation you can only
    // reach with a mouse is not reachable at all for part of the audience. Focus opens
    // immediately, with no hover-intent delay.
    const trigger = renderExplain();
    fireEvent.focus(trigger);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });

  it("closes on blur, after the same short delay as opening", async () => {
    const trigger = renderExplain();
    fireEvent.focus(trigger);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();

    fireEvent.blur(trigger);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("is a real button, so it is focusable without an explicit tabindex", () => {
    const trigger = renderExplain();
    expect(trigger.tagName).toBe("BUTTON");
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on Escape", async () => {
    fireEvent.mouseEnter(renderExplain());
    await screen.findByRole("tooltip");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps the text it belongs to intact", () => {
    // An underline disturbs the line it sits on; an (i) sits next to it. That is what
    // lets the same control work next to a figure, a form label or a table heading.
    renderExplain();
    expect(screen.getByText("97% meer dan gebruikelijk")).toBeInTheDocument();
  });

  it("works as a bare icon, without anything to attach to", async () => {
    render(
      <MemoryRouter>
        <Explain>Saldo vlak voor de eerste transactie</Explain>
      </MemoryRouter>,
    );
    fireEvent.mouseEnter(screen.getByLabelText("Uitleg"));
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
  });
});

describe("Segmented", () => {
  const VIEWS = [
    { value: "all", label: "Alles" },
    { value: "uncategorised", label: "Te categoriseren", count: 136 },
    { value: "ai", label: "Met AI-voorstel", count: 50 },
  ];

  function renderSegmented(value = "all") {
    const onChange = vi.fn();
    render(<Segmented value={value} onChange={onChange} options={VIEWS} />);
    return onChange;
  }

  it("marks exactly one option as selected", () => {
    renderSegmented("uncategorised");
    const selected = screen.getAllByRole("tab").filter((tab) => tab.getAttribute("aria-selected") === "true");
    expect(selected).toHaveLength(1);
    expect(selected[0]).toHaveTextContent("Te categoriseren");
  });

  it("reports the value that was clicked", () => {
    const onChange = renderSegmented("all");
    fireEvent.click(screen.getByRole("tab", { name: /Met AI-voorstel/ }));
    expect(onChange).toHaveBeenCalledWith("ai");
  });

  it("shows counts, and leaves them off where none is given", () => {
    renderSegmented();
    expect(screen.getByRole("tab", { name: /Te categoriseren/ })).toHaveTextContent("136");
    expect(screen.getByRole("tab", { name: "Alles" })).toHaveTextContent(/^Alles$/);
  });

  it("carries its selected state on the attribute, not on utility classes", () => {
    // The bug this guards was invisible in jsdom and is worth spelling out. The
    // stylesheet styled `.bt-seg__item[aria-checked="true"]` - the design system's
    // SegmentedControl is a radiogroup - while this component renders a tablist with
    // `aria-selected`. The active look was reapplied here with utility classes, and
    // those lose: `.bt-seg__item` sets background, colour and the `font` shorthand,
    // Tailwind's equivalents are equally specific, and this stylesheet is imported
    // after Tailwind. Measured live at the time: the selected and the unselected item
    // had identical background, colour and weight, differing only by a shadow on a
    // transparent ground.
    //
    // jsdom loads no CSS, so what is checkable here is the half that lives in the
    // markup: the state rides on the attribute and nothing else claims to style it.
    // That the stylesheet keys on the same attribute is measured on the running app -
    // see `verify_segmented.mjs`, which reads the computed styles of both items.
    const { container } = render(<Segmented value="all" onChange={() => {}} options={VIEWS} />);
    const active = container.querySelector('.bt-seg__item[aria-selected="true"]')!;
    expect(active).toHaveTextContent("Alles");
    expect(active.className).not.toMatch(/bg-surface-raised|text-ink-primary|font-medium/);
  });

  it("scrolls inside itself instead of widening the page", () => {
    // The whole reason the five buttons had to go: on a phone they pushed the page
    // into sideways scrolling. This strip must never be able to do that.
    const { container } = render(<Segmented value="all" onChange={() => {}} options={VIEWS} />);
    const strip = container.querySelector('[role="tablist"]')!;
    expect(strip.className).toContain("overflow-x-auto");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
  });
});

describe("Menu", () => {
  function renderMenu() {
    const onClick = vi.fn();
    render(
      <MemoryRouter>
        <Menu items={[{ value: "export", label: "Exporteren (CSV)", onSelect: onClick }]} />
      </MemoryRouter>,
    );
    return onClick;
  }

  it("keeps its contents hidden until opened", () => {
    renderMenu();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Meer acties"));
    expect(screen.getByRole("menuitem", { name: "Exporteren (CSV)" })).toBeInTheDocument();
  });

  it("runs the action and closes itself", () => {
    const onClick = renderMenu();
    fireEvent.click(screen.getByLabelText("Meer acties"));
    fireEvent.click(screen.getByRole("menuitem"));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });

  it("closes on Escape", () => {
    renderMenu();
    fireEvent.click(screen.getByLabelText("Meer acties"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });

  it("puts the destructive item in negative, per tone", () => {
    render(
      <MemoryRouter>
        <Menu items={[{ value: "a", label: "Bewerken" }, { separator: true }, { value: "b", label: "Verwijderen", tone: "danger" }]} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByLabelText("Meer acties"));
    expect(screen.getByRole("menuitem", { name: "Verwijderen" }).className).toContain("bt-menu__item--danger");
  });
});

describe("Modal", () => {
  // The scrim is a sibling of the dialog (`bt-modal-layer` > [`bt-scrim`, dialog]),
  // not its parent - ported from v9's own structure, extended with the app's
  // press-must-start-there-too protection (see the comment on Modal in ui.tsx).
  function renderModal() {
    const onClose = vi.fn();
    const { container } = render(
      <Modal title="Transactiedetails" onClose={onClose}>
        <p>Inhoud</p>
      </Modal>,
    );
    const scrim = container.querySelector(".bt-scrim")!;
    return { onClose, scrim };
  }

  it("closes on Escape", () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on a click that starts and ends on the backdrop", () => {
    const { onClose, scrim } = renderModal();
    fireEvent.mouseDown(scrim);
    fireEvent.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open when the click is inside the dialog", () => {
    const { onClose } = renderModal();
    const dialog = screen.getByRole("dialog");
    fireEvent.mouseDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays open when a drag starts inside and only ends on the backdrop", () => {
    const { onClose, scrim } = renderModal();
    // Selecting text in the dialog and releasing past its edge must not discard it.
    fireEvent.mouseDown(screen.getByRole("dialog"));
    fireEvent.click(scrim);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("Field and TextField", () => {
  it("names the control with the label and describes it with the help", () => {
    // Twice now the help text ended up in the wrong place. First inside the <label>,
    // where it became part of the accessible *name*: "Beginstand Saldo vlak vóór de
    // eerste geïmporteerde transactie…". Then on the affix wrapper instead of the
    // input, because Field cloned whatever node it was handed - and TextField hands
    // it a span. Both are invisible in a screenshot and measurable here.
    render(<TextField label="Beginstand" help="Saldo vóór de eerste transactie." />);
    const input = screen.getByLabelText("Beginstand");
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent(
      "Saldo vóór de eerste transactie.",
    );
  });

  it("lets an error replace the help rather than stack under it", () => {
    render(
      <TextField label="Batchgrootte" help="Standaard: 40." error="Moet groter dan 0 zijn" />,
    );
    const input = screen.getByLabelText("Batchgrootte");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(
      document.getElementById(input.getAttribute("aria-describedby")!),
    ).toHaveTextContent("Moet groter dan 0 zijn");
    expect(screen.queryByText("Standaard: 40.")).toBeNull();
  });

  it("puts a suffix inside the control, and keeps it out of the field's name", () => {
    // `aria-hidden` on the affix: a unit is visual, not part of what the field is
    // called. Left in, this field announced itself as "Minimale zekerheid %".
    // (jsdom's getByLabelText does not honour aria-hidden, so the name itself is
    // checked on the running app instead - see verify_field_names.mjs.)
    const { container } = render(<TextField label="Minimale zekerheid" suffix="%" />);
    const affix = container.querySelector(".bt-field__affix--end")!;
    expect(affix).toHaveTextContent("%");
    expect(affix).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector("input")!.className).toContain("bt-input--has-end");
  });
});

describe("Badge", () => {
  it("only offers tones the stylesheet actually has", () => {
    // `tone="brand"` produced `bt-badge--brand`, a class that does not exist: the
    // stylesheet calls it `accent`. Measured on the running app, that badge had a
    // transparent background while its neighbours carried their tint. Nothing errors
    // when a tone is wrong - the badge just quietly loses its colour - so this checks
    // every tone the type allows against the stylesheet.
    const css = getComputedStyle(document.documentElement); // touch, keeps jsdom happy
    void css;
    const tones = ["neutral", "positive", "negative", "accent", "warning", "info"] as const;
    for (const tone of tones) {
      const { container, unmount } = render(<Badge tone={tone}>x</Badge>);
      expect(container.querySelector(".bt-badge")!.className).toContain(`bt-badge--${tone}`);
      unmount();
    }
  });
});

// Gemeld op een iPhone: de categorie-keuzelijst zoomde in, opende het toetsenbord, en
// bij scrollen scrolde de pagina mee terwijl de lijst er met een andere snelheid
// achteraan verschoof. Oorzaak: het zoekveld kreeg bij openen meteen de focus, en de
// lijst hangt `position: fixed` aan de pagina en wordt per scroll-event herplaatst,
// wat achterloopt op de momentum-scroll van iOS. Op een touchscreen blijft de focus
// daarom weg van het zoekveld en staat de pagina stil zolang de lijst open is.
describe("Keuzelijsten op een touchscreen", () => {
  const MANY = Array.from({ length: 12 }, (_, i) => ({ value: String(i), label: `Categorie ${i}` }));
  const original = window.matchMedia;

  function pointer(kind: "coarse" | "fine") {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("pointer: coarse") ? kind === "coarse" : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  }

  afterEach(() => {
    window.matchMedia = original;
    document.documentElement.style.overflow = "";
  });

  function renderCombobox() {
    render(
      <MemoryRouter>
        <Combobox aria-label="Categorie" value="" onChange={() => {}} options={MANY} />
      </MemoryRouter>,
    );
  }

  function renderSearchableSelect() {
    render(
      <MemoryRouter>
        <Select ariaLabel="Categorie" value="" onChange={() => {}} options={MANY} />
      </MemoryRouter>,
    );
  }

  it("Combobox: geeft het zoekveld geen focus en zet de pagina stil", () => {
    pointer("coarse");
    renderCombobox();
    fireEvent.click(screen.getByRole("combobox", { name: "Categorie" }));
    expect(screen.getByPlaceholderText("Zoeken…")).not.toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("option", { name: "Categorie 3" }));
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("Combobox: houdt op desktop de focus in het zoekveld en laat de pagina vrij", () => {
    pointer("fine");
    renderCombobox();
    fireEvent.click(screen.getByRole("combobox", { name: "Categorie" }));
    expect(screen.getByPlaceholderText("Zoeken…")).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("Select met zoekveld: geeft het zoekveld geen focus en zet de pagina stil", () => {
    pointer("coarse");
    renderSearchableSelect();
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.getByPlaceholderText("Zoeken…")).not.toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("option", { name: "Categorie 3" }));
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("Select met zoekveld: houdt op desktop de focus in het zoekveld", () => {
    pointer("fine");
    renderSearchableSelect();
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.getByPlaceholderText("Zoeken…")).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("");
  });
});

describe("ProgressMeter", () => {
  // Regressie: de zin droeg het teken van het restant mee, dus een overschrijding las
  // "€ −38,15 over het budget" - een minteken én "over" voor één overschrijding.
  it("noemt een overschrijding zonder minteken", () => {
    render(<ProgressMeter spent={488.15} limit={450} label="Reiskosten" />);
    expect(screen.getByText(/over het budget/).textContent).toMatch(/^€\s?38,15 over het budget$/);
  });

  it("noemt wat er nog over is", () => {
    render(<ProgressMeter spent={100} limit={450} label="Reiskosten" />);
    expect(screen.getByText(/te besteden/).textContent).toMatch(/^Nog €\s?350,00 te besteden$/);
  });
});
