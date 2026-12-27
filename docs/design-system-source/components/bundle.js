/* @ds-bundle: {"format":4,"namespace":"BudgetTracker","components":[{"name":"Icon"},{"name":"Button"},{"name":"IconButton"},{"name":"SegmentedControl"},{"name":"TextField"},{"name":"AmountInput"},{"name":"Select"},{"name":"Checkbox"},{"name":"Switch"},{"name":"Amount"},{"name":"CategoryChip"},{"name":"Badge"},{"name":"ProgressMeter"},{"name":"TransactionRow"},{"name":"DayDivider"},{"name":"BudgetCard"},{"name":"AccountCard"},{"name":"StatTile"},{"name":"DataTable"},{"name":"BarChart"},{"name":"DonutChart"},{"name":"Sparkline"},{"name":"ChartLegend"},{"name":"Banner"},{"name":"EmptyState"},{"name":"Skeleton"},{"name":"TopBar"},{"name":"BottomNav"},{"name":"SideNav"},{"name":"Tabs"},{"name":"Sheet"},{"name":"Menu"},{"name":"Toast"},{"name":"Explain"},{"name":"Modal"},{"name":"ConfirmDialog"},{"name":"DatePicker"},{"name":"Combobox"},{"name":"RadioGroup"},{"name":"Field"},{"name":"FileDropzone"},{"name":"LoadMore"},{"name":"Section"},{"name":"ListFrame"},{"name":"LineChart"}]} */
(function (global) {
  "use strict";

  var React = global.React;
  var h = React.createElement;
  var useState = React.useState;
  var useRef = React.useRef;
  var useId = React.useId || function () { return undefined; };

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(" ");
  }
  function omit(obj, keys) {
    var out = {}, k;
    for (k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) out[k] = obj[k];
    return out;
  }

  /* Guards every enum prop that becomes a class name. An unrecognised value used
     to produce a class the stylesheet does not define, which renders as nothing
     at all — silent, and invisible in review. Now it falls back and says so. */
  var warned = {};
  function pick(value, allowed, fallback, component, prop) {
    if (value === undefined || value === null) return fallback;
    if (allowed.indexOf(value) >= 0) return value;
    var key = component + "." + prop + "=" + value;
    if (!warned[key] && typeof console !== "undefined" && console.warn) {
      warned[key] = 1;
      console.warn("[BudgetTracker] " + component + ": unknown " + prop + ' "' + value +
        '". Using "' + fallback + '". Allowed: ' + allowed.join(", ") + ".");
    }
    return fallback;
  }

  /* ------------------------------------------------------------ formatting */

  var DEFAULT_LOCALE = "nl-NL";
  var DEFAULT_CURRENCY = "EUR";
  var MINUS = "−";      /* U+2212 true minus */
  var NBSP = " ";

  function formatMoney(value, opts) {
    opts = opts || {};
    var locale = opts.locale || DEFAULT_LOCALE;
    var currency = opts.currency || DEFAULT_CURRENCY;
    var abs = Math.abs(Number(value) || 0);
    var digits = opts.decimals === false ? 0 : 2;
    try {
      return new Intl.NumberFormat(locale, {
        style: "currency", currency: currency,
        minimumFractionDigits: digits, maximumFractionDigits: digits
      }).format(abs);
    } catch (e) {
      return "€" + NBSP + abs.toFixed(digits).replace(".", ",");
    }
  }

  function formatNumber(value, opts) {
    opts = opts || {};
    try { return new Intl.NumberFormat(opts.locale || DEFAULT_LOCALE, opts).format(value); }
    catch (e) { return String(value); }
  }

  /** Slot 0 is the Other bucket; 1..8 are the categorical slots. */
  function slotVar(slot) {
    return "var(--chart-" + (slot === 0 || slot === "0" ? "other" : (slot === undefined ? 1 : slot)) + ")";
  }

  /** A bar rounded on its data end only, square where it meets the baseline. */
  function barPath(x, y, w, hgt, r, down) {
    if (!(hgt > 0)) return "";
    r = Math.min(r, w / 2, hgt);
    if (!(r > 0)) return "M" + x + " " + y + "h" + w + "v" + hgt + "h" + (-w) + "Z";
    if (down) {
      return "M" + x + " " + y + "h" + w + "V" + (y + hgt - r) +
        "a" + r + " " + r + " 0 0 1 " + (-r) + " " + r +
        "h" + (-(w - 2 * r)) + "a" + r + " " + r + " 0 0 1 " + (-r) + " " + (-r) + "Z";
    }
    return "M" + x + " " + (y + hgt) + "V" + (y + r) +
      "a" + r + " " + r + " 0 0 1 " + r + " " + (-r) +
      "h" + (w - 2 * r) + "a" + r + " " + r + " 0 0 1 " + r + " " + r + "V" + (y + hgt) + "Z";
  }

  /** Keeps only the ticks that are far enough apart to read. A series whose
      minimum sits just below zero used to label both 0 and the minimum within a
      couple of pixels of each other, and they overprinted. */
  function spacedTicks(candidates, posFn, minGap) {
    var out = [];
    for (var i = 0; i < candidates.length; i++) {
      var v = candidates[i], ok = true;
      for (var j = 0; j < out.length; j++) {
        if (Math.abs(posFn(out[j]) - posFn(v)) < (minGap || 16)) { ok = false; break; }
      }
      if (ok) out.push(v);
    }
    return out;
  }

  /** Rounds a bound up to the next 1/2/5 x 10^n step, so ticks land on readable numbers. */
  function niceBound(v) {
    if (!v) return 0;
    var sign = v < 0 ? -1 : 1, a = Math.abs(v);
    var mag = Math.pow(10, Math.floor(Math.log(a) / Math.LN10));
    var n = a / mag;
    var step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return sign * step * mag;
  }

  function formatPercent(fraction, locale) {
    try {
      return new Intl.NumberFormat(locale || DEFAULT_LOCALE, {
        style: "percent", maximumFractionDigits: 0
      }).format(fraction);
    } catch (e) { return Math.round(fraction * 100) + "%"; }
  }

  /* ------------------------------------------------------------------ Icon */

  var GLYPHS = {
    home: ["M3 11 12 4l9 7", "M5.5 9.7V20h13V9.7"],
    list: ["M8 6h13M8 12h13M8 18h13", "M3.6 6h.01M3.6 12h.01M3.6 18h.01"],
    bars: ["M5 20v-6M11 20V8M17 20v-10", "M3 20h18"],
    donut: ["M12 4a8 8 0 1 0 8 8h-8Z", "M12 4a8 8 0 0 1 8 8"],
    wallet: ["M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5Z", "M15.5 12.5h3"],
    target: ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"],
    bank: ["M3 10 12 4.5 21 10", "M5.5 10v9M12 10v9M18.5 10v9", "M3 20h18"],
    plus: ["M12 5v14M5 12h14"],
    minus: ["M5 12h14"],
    search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z", "M16.2 16.2 21 21"],
    filter: ["M3.5 5.5h17L14 13.5V19l-4-2v-3.5Z"],
    calendar: ["M4.5 6.5h15v13h-15Z", "M8 4v4M16 4v4M4.5 11h15"],
    check: ["m5 12.5 4.2 4.3L19 6.8"],
    close: ["M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8"],
    alert: ["M12 4 2.8 20h18.4Z", "M12 10v4.2M12 17h.01"],
    info: ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z", "M12 11v5.2M12 8h.01"],
    settings: ["M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", "M12 2.5v2.6M12 18.9v2.6M4.9 6.6l1.9 1.9M17.2 15.5l1.9 1.9M2.5 12h2.6M18.9 12h2.6M4.9 17.4l1.9-1.9M17.2 8.5l1.9-1.9"],
    tag: ["M4 12.2V5.2A1.2 1.2 0 0 1 5.2 4h7L20 11.8 12 19.8Z", "M8 8h.01"],
    "arrow-up": ["M12 19V5.4", "M6.4 11 12 5.4 17.6 11"],
    "arrow-down": ["M12 5v13.6", "M6.4 13 12 18.6 17.6 13"],
    "chevron-up": ["m6.5 14.5 5.5-5.5 5.5 5.5"],
    "chevron-down": ["m6.5 9.5 5.5 5.5 5.5-5.5"],
    "chevron-left": ["m14.5 6.5-5.5 5.5 5.5 5.5"],
    "chevron-right": ["m9.5 6.5 5.5 5.5-5.5 5.5"],
    refresh: ["M20 12a8 8 0 1 1-2.6-5.9", "M20.5 4.5v4h-4"],
    upload: ["M4 20h16", "M12 16V4.4", "M7 9.4 12 4.4l5 5"],
    download: ["M4 20h16", "M12 4v11.6", "M7 10.6l5 5 5-5"],
    trash: ["M4 7h16", "M9.5 7V4.5h5V7", "M6.2 7 7.3 20h9.4L17.8 7"],
    pencil: ["M4 20h4.2L20.2 8 16 3.8 4 15.8Z"],
    more: ["M5.4 12h.01M12 12h.01M18.6 12h.01"],
    split: ["M4 7h4.5l7 10H20", "M4 17h4.5l7-10H20", "M17.5 4.5 20 7l-2.5 2.5", "M17.5 14.5 20 17l-2.5 2.5"]
  };

  function Icon(props) {
    var name = props.name;
    var size = props.size || 20;
    var paths = GLYPHS[name];
    var rest = omit(props, ["name", "size", "className", "title"]);
    if (!paths) paths = GLYPHS.info;
    return h("svg", Object.assign({
      className: cx("bt-icon", props.className),
      width: size, height: size, viewBox: "0 0 24 24",
      fill: "none", stroke: "currentColor", strokeWidth: 1.5,
      strokeLinecap: "round", strokeLinejoin: "round",
      "aria-hidden": props.title ? undefined : "true",
      role: props.title ? "img" : undefined,
      focusable: "false"
    }, rest), props.title ? h("title", null, props.title) : null,
      paths.map(function (d, i) { return h("path", { key: i, d: d }); }));
  }
  Icon.glyphs = Object.keys(GLYPHS);
  Icon.paths = GLYPHS;

  /* ---------------------------------------------------------------- Button */

  function Button(props) {
    var variant = pick(props.variant, ["primary", "secondary", "ghost", "danger"], "secondary", "Button", "variant");
    var rest = omit(props, ["variant", "className", "icon", "iconEnd", "children", "fullWidth", "as", "href"]);
    var Tag = props.href ? "a" : (props.as || "button");
    if (Tag === "button" && rest.type === undefined) rest.type = "button";
    if (props.href) rest.href = props.href;
    return h(Tag, Object.assign({
      className: cx("bt-btn", "bt-btn--" + variant, props.fullWidth && "bt-btn--full", props.className)
    }, rest),
      props.icon ? h(Icon, { name: props.icon, size: 16 }) : null,
      props.children,
      props.iconEnd ? h(Icon, { name: props.iconEnd, size: 16 }) : null);
  }

  function IconButton(props) {
    var rest = omit(props, ["icon", "label", "className", "bordered", "size"]);
    return h("button", Object.assign({
      type: "button",
      className: cx("bt-iconbtn", props.bordered && "bt-iconbtn--bordered", props.className),
      "aria-label": props.label, title: props.label
    }, rest), h(Icon, { name: props.icon, size: props.size || 20 }));
  }

  /* ------------------------------------------------------ SegmentedControl */

  function SegmentedControl(props) {
    var options = props.options || [];
    var value = props.value;
    return h("div", {
      className: cx("bt-seg", props.className), role: "radiogroup", "aria-label": props.label
    }, options.map(function (opt) {
      var v = opt.value === undefined ? opt : opt.value;
      var lbl = opt.label === undefined ? String(v) : opt.label;
      return h("button", {
        key: v, type: "button", role: "radio",
        className: "bt-seg__item",
        "aria-checked": value === v ? "true" : "false",
        disabled: opt.disabled,
        onClick: function () { if (props.onChange) props.onChange(v); }
      }, lbl);
    }));
  }

  /* ----------------------------------------------------------------- Field */

  function fieldShell(props, control, id) {
    return h("div", { className: cx("bt-field", props.className), style: props.style },
      props.label ? h("label", { className: "bt-field__label", htmlFor: id }, props.label) : null,
      control,
      props.error
        ? h("span", { className: "bt-field__error", id: id + "-msg" },
            h(Icon, { name: "alert", size: 14 }), props.error)
        : (props.help ? h("span", { className: "bt-field__help", id: id + "-msg" }, props.help) : null));
  }

  function TextField(props) {
    var auto = useId();
    var id = props.id || auto || "bt-field";
    var rest = omit(props, ["label", "help", "error", "className", "style", "prefix", "suffix", "id", "mono", "invalid"]);
    var invalid = !!(props.error || props.invalid);
    var input = h("span", { className: "bt-field__wrap" },
      props.prefix ? h("span", { className: "bt-field__affix bt-field__affix--start" }, props.prefix) : null,
      h("input", Object.assign({
        id: id,
        className: cx("bt-input", props.prefix && "bt-input--has-start", props.suffix && "bt-input--has-end",
          invalid && "bt-input--invalid", props.mono && "bt-mono"),
        "aria-invalid": invalid ? "true" : undefined,
        "aria-describedby": (props.error || props.help) ? id + "-msg" : undefined
      }, rest)),
      props.suffix ? h("span", { className: "bt-field__affix bt-field__affix--end" }, props.suffix) : null);
    return fieldShell(props, input, id);
  }

  function AmountInput(props) {
    var auto = useId();
    var id = props.id || auto || "bt-amount-input";
    var rest = omit(props, ["label", "help", "error", "className", "style", "currencySymbol", "id", "invalid", "direction", "onDirectionChange", "variant"]);
    var cell = props.variant === "cell";
    var invalid = !!(props.error || props.invalid);
    var symbol = props.currencySymbol || "€";
    if (cell) {
      /* No affix, no border, no direction switch: it has to fit a table cell and
         line up with the Amounts in the column above and below it. */
      return h("input", Object.assign({
        id: id, inputMode: "decimal", type: "text",
        className: cx("bt-input", "bt-input--amount", "bt-input--cell", invalid && "bt-input--invalid", props.className),
        "aria-label": props.label,
        "aria-invalid": invalid ? "true" : undefined
      }, rest));
    }
    var control = h("span", { className: "bt-row", style: { gap: "var(--space-2)", flexWrap: "nowrap" } },
      props.direction
        ? h(SegmentedControl, {
            label: "Richting",
            value: props.direction,
            options: [{ value: "out", label: MINUS + " Uit" }, { value: "in", label: "+ In" }],
            onChange: props.onDirectionChange
          })
        : null,
      h("span", { className: "bt-field__wrap", style: { flex: "1 1 auto" } },
        h("span", { className: "bt-field__affix bt-field__affix--start" }, symbol),
        h("input", Object.assign({
          id: id, inputMode: "decimal", type: "text",
          className: cx("bt-input", "bt-input--amount", "bt-input--has-start", invalid && "bt-input--invalid"),
          "aria-invalid": invalid ? "true" : undefined,
          "aria-describedby": (props.error || props.help) ? id + "-msg" : undefined
        }, rest))));
    return fieldShell(props, control, id);
  }

  function Select(props) {
    var auto = useId();
    var id = props.id || auto || "bt-select";
    var options = props.options || [];
    var rest = omit(props, ["label", "help", "error", "className", "style", "options", "id", "invalid", "placeholder"]);
    var invalid = !!(props.error || props.invalid);
    var control = h("span", { className: "bt-field__wrap" },
      h("select", Object.assign({
        id: id,
        className: cx("bt-select", invalid && "bt-select--invalid"),
        "aria-invalid": invalid ? "true" : undefined,
        "aria-describedby": (props.error || props.help) ? id + "-msg" : undefined
      }, rest),
        props.placeholder ? h("option", { value: "" }, props.placeholder) : null,
        options.map(function (o) {
          var v = o.value === undefined ? o : o.value;
          return h("option", { key: v, value: v, disabled: o.disabled }, o.label === undefined ? String(v) : o.label);
        })),
      h("span", { className: "bt-select__chev" }, h(Icon, { name: "chevron-down", size: 16 })));
    return fieldShell(props, control, id);
  }

  function Checkbox(props) {
    var auto = useId();
    var id = props.id || auto || "bt-check";
    var rest = omit(props, ["label", "className", "id", "indeterminate"]);
    var ref = useRef(null);
    React.useEffect(function () {
      if (ref.current) ref.current.indeterminate = !!props.indeterminate;
    }, [props.indeterminate]);
    return h("label", {
      className: cx("bt-check", props.disabled && "bt-check--disabled", props.className), htmlFor: id
    },
      h("input", Object.assign({ ref: ref, id: id, type: "checkbox", className: "bt-check__box" }, rest)),
      props.label ? h("span", { className: "bt-check__label" }, props.label) : null);
  }

  function Switch(props) {
    var auto = useId();
    var id = props.id || auto || "bt-switch";
    var rest = omit(props, ["label", "className", "id"]);
    return h("label", {
      className: cx("bt-check", props.disabled && "bt-check--disabled", props.className), htmlFor: id
    },
      h("input", Object.assign({ id: id, type: "checkbox", role: "switch", className: "bt-switch" }, rest)),
      props.label ? h("span", { className: "bt-check__label" }, props.label) : null);
  }

  /* ---------------------------------------------------------------- Amount */

  function Amount(props) {
    var value = Number(props.value) || 0;
    var size = pick(props.size, ["hero", "lg", "md", "sm"], "md", "Amount", "size");
    var signMode = pick(props.sign, ["auto", "always", "none"], "auto", "Amount", "sign");          /* auto | always | none */
    var tone = props.tone;                         /* undefined | positive | negative | muted | plain */
    var body = formatMoney(value, props);
    var negative = value < 0;
    var sign = "";
    if (signMode !== "none") {
      if (negative) sign = MINUS;
      else if (signMode === "always" && value > 0) sign = "+";
    }
    var resolved = tone;
    if (resolved === undefined) resolved = negative ? "negative" : (signMode === "always" ? "positive" : "plain");
    var toneClass = (resolved === "plain" || !resolved) ? null : "bt-amount--" + resolved;
    return h("span", {
      className: cx("bt-amount", "bt-amount--" + size, toneClass, props.className),
      style: props.style,
      title: props.title
    },
      sign ? h("span", { className: "bt-amount__sign", "aria-hidden": "true" }, sign) : null,
      sign ? h("span", { className: "bt-sr" }, negative ? "min " : "plus ") : null,
      body);
  }
  Amount.format = formatMoney;

  /* ---------------------------------------------------- CategoryChip, Badge */

  function CategoryChip(props) {
    var dotColor = props.color || "var(--chart-1)";
    var interactive = !!props.onClick;
    var rest = omit(props, ["label", "color", "className", "pressed", "children", "icon"]);
    return h(interactive ? "button" : "span", Object.assign({
      className: cx("bt-chip", interactive && "bt-chip--button", props.className),
      type: interactive ? "button" : undefined,
      "aria-pressed": props.pressed === undefined ? undefined : (props.pressed ? "true" : "false")
    }, rest),
      props.icon
        ? h(Icon, { name: props.icon, size: 14 })
        : h("span", { className: "bt-chip__dot", style: { background: dotColor } }),
      props.label || props.children);
  }

  function Badge(props) {
    var tone = pick(props.tone, ["neutral", "accent", "positive", "negative", "warning", "info"], "neutral", "Badge", "tone");
    var rest = omit(props, ["tone", "icon", "className", "children"]);
    return h("span", Object.assign({ className: cx("bt-badge", "bt-badge--" + tone, props.className) }, rest),
      props.icon ? h(Icon, { name: props.icon, size: 12 }) : null,
      props.children);
  }

  /* --------------------------------------------------------- ProgressMeter */

  function meterState(spent, limit, nearAt) {
    var frac = limit > 0 ? spent / limit : 0;
    if (frac > 1) return "over";
    if (frac >= (nearAt === undefined ? 0.85 : nearAt)) return "near";
    return "ontrack";
  }

  function ProgressMeter(props) {
    var spent = Number(props.spent) || 0;
    var limit = Number(props.limit) || 0;
    var state = props.state || meterState(spent, limit, props.nearAt);
    var frac = limit > 0 ? Math.min(spent / limit, 1) : 0;
    var remaining = limit - spent;
    var words = { ontrack: "Op schema", near: "Bijna op", over: "Over budget" };
    var icons = { ontrack: "check", near: "alert", over: "alert" };
    return h("div", { className: cx("bt-meter", props.className), style: props.style },
      props.showLegend === false ? null : h("div", { className: "bt-meter__legend" },
        h(Amount, { value: spent, size: "sm", sign: "none", tone: "plain" }),
        h("span", { className: "bt-meter__caption" }, "van " + formatMoney(limit)),
        h("span", { className: "bt-spacer" }),
        h(Badge, { tone: state === "ontrack" ? "positive" : (state === "near" ? "warning" : "negative"), icon: icons[state] },
          words[state])),
      h("div", {
        className: "bt-meter__track",
        role: "progressbar",
        "aria-valuenow": Math.round((limit > 0 ? spent / limit : 0) * 100),
        "aria-valuemin": 0, "aria-valuemax": 100,
        "aria-label": (props.label || "Budget") + ": " + words[state]
      },
        h("div", { className: cx("bt-meter__fill", "bt-meter__fill--" + state), style: { width: (frac * 100) + "%" } }),
        props.marker !== undefined && limit > 0
          ? h("div", { className: "bt-meter__marker", style: { left: Math.min(props.marker / limit, 1) * 100 + "%" } })
          : null),
      props.caption === false ? null : h("span", { className: "bt-meter__caption" },
        remaining >= 0
          ? "Nog " + formatMoney(remaining) + " te besteden"
          : formatMoney(remaining) + " over het budget"));
  }

  /* ------------------------------------------- TransactionRow, DayDivider */

  function TransactionRow(props) {
    var rest = omit(props, ["title", "meta", "amount", "icon", "color", "selected", "className", "balance", "badge", "sign"]);
    return h("button", Object.assign({
      type: "button",
      className: cx("bt-txrow", props.className),
      "aria-selected": props.selected === undefined ? undefined : (props.selected ? "true" : "false")
    }, rest),
      h("span", {
        className: "bt-txrow__mark",
        style: props.color ? { background: "var(--accent-subtle)", color: "var(--accent-strong)" } : undefined
      }, h(Icon, { name: props.icon || "tag", size: 16 })),
      h("span", { className: "bt-txrow__body" },
        h("span", { className: "bt-txrow__title" }, props.title),
        props.meta ? h("span", { className: "bt-txrow__meta" }, props.meta) : null),
      props.badge || null,
      h("span", { className: "bt-txrow__end" },
        h(Amount, { value: props.amount, size: "md", sign: props.sign || "auto" }),
        props.balance == null
          ? null
          : h(Amount, { value: props.balance, size: "sm", tone: "muted", sign: "auto" })));
  }

  function DayDivider(props) {
    return h("div", { className: cx("bt-daydivider", props.className) },
      h("span", null, props.label),
      props.total == null
        ? null
        : h(Amount, { value: props.total, size: "sm", tone: "muted", sign: "always" }));
  }

  /* --------------------------------------------- BudgetCard, AccountCard */

  function BudgetCard(props) {
    var state = meterState(props.spent, props.limit, props.nearAt);
    return h("div", { className: cx("bt-card", props.className), style: { padding: "var(--space-3) var(--space-4)" } },
      h("div", { className: "bt-card__head", style: { alignItems: "center", marginBottom: "var(--space-2)" } },
        h(CategoryChip, { label: props.category, color: props.color }),
        h(Amount, { value: props.limit - props.spent, size: "lg", sign: "none", tone: state === "over" ? "negative" : "plain" })),
      h(ProgressMeter, { spent: props.spent, limit: props.limit, label: props.category, nearAt: props.nearAt, showLegend: false }));
  }

  function AccountCard(props) {
    var interactive = !!props.onClick;
    var rest = omit(props, ["name", "iban", "balance", "initials", "className", "badge", "icon", "compact"]);
    return h(interactive ? "button" : "div", Object.assign({
      className: cx("bt-account", props.compact && "bt-account--compact", props.className),
      type: interactive ? "button" : undefined
    }, rest),
      h("span", { className: "bt-account__mark" },
        props.icon ? h(Icon, { name: props.icon, size: 20 }) : (props.initials || "??")),
      h("span", { style: { flex: "1 1 auto", minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" } },
        h("span", { className: "bt-account__name" }, props.name),
        props.iban ? h("span", { className: "bt-account__iban" }, props.iban) : null),
      h("span", { style: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "var(--space-1)" } },
        h(Amount, { value: props.balance, size: "lg", sign: "none", tone: props.balance < 0 ? "negative" : "plain" }),
        props.badge || null));
  }

  /* -------------------------------------------------------------- StatTile */

  function StatTile(props) {
    /* A net figure that can land either side of zero defaults to hiding its
       minus if the caller forgets. It is required here; the runtime fallback is
       "auto" rather than "none" so a forgotten prop can never hide a loss. */
    var sign = props.sign;
    if (sign === undefined) {
      sign = "auto";
      if (!warned["StatTile.sign"] && typeof console !== "undefined" && console.warn) {
        warned["StatTile.sign"] = 1;
        console.warn('[BudgetTracker] StatTile: "sign" is required — pass "always" for a net figure, ' +
          '"none" for a balance or total, "auto" for a cost. Falling back to "auto".');
      }
    }
    var deltaTone = props.deltaTone;
    if (deltaTone === undefined && props.delta !== undefined) {
      deltaTone = props.deltaGoodWhen === "down"
        ? (props.delta <= 0 ? "positive" : "negative")
        : (props.delta >= 0 ? "positive" : "negative");
    }
    return h("div", { className: cx("bt-stat", props.className), style: props.style },
      h("span", { className: "bt-stat__label" },
        props.label,
        props.explain ? props.explain : null),
      h(Amount, { value: props.value, size: props.size || "lg", sign: sign, tone: props.tone }),
      (props.delta !== undefined || props.caption)
        ? h("span", { className: "bt-stat__foot" },
            props.delta !== undefined
              ? h(React.Fragment, null,
                  h(Icon, { name: props.delta >= 0 ? "arrow-up" : "arrow-down", size: 14 }),
                  h("span", { style: { color: "var(--" + (deltaTone || "ink-secondary") + ")", fontVariantNumeric: "tabular-nums" } },
                    formatPercent(Math.abs(props.delta))))
              : null,
            props.caption ? h("span", null, props.caption) : null)
        : null,
      props.projection !== undefined
        ? h("span", { className: "bt-stat__projection" },
            h("span", { className: "bt-stat__projection-label" }, props.projectionLabel || "verwacht"),
            h(Amount, { value: props.projection, size: "sm", sign: sign === "always" ? "always" : "none", tone: "muted" }))
        : null,
      props.children || null);
  }

  /* ------------------------------------------------------------- DataTable */

  function DataTable(props) {
    var columns = props.columns || [];
    var rows = props.rows || [];
    var sort = props.sort || {};
    return h("div", { className: cx("bt-table-wrap", props.className), style: props.style },
      h("table", { className: cx("bt-table", props.stickyFirst && "bt-table--sticky-first") },
        h("caption", { className: "bt-sr" }, props.caption || "Tabel"),
        h("thead", null, h("tr", null, columns.map(function (c) {
          var aria = sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none";
          return h("th", {
            key: c.key,
            className: c.numeric ? "bt-num" : undefined,
            style: c.width ? { width: c.width } : undefined,
            scope: "col",
            "aria-sort": c.sortable ? aria : undefined
          }, c.sortable
            ? h("button", {
                className: "bt-table__sort", type: "button",
                onClick: function () { if (props.onSort) props.onSort(c.key); }
              }, c.header, h(Icon, {
                name: sort.key === c.key ? (sort.dir === "asc" ? "chevron-up" : "chevron-down") : "chevron-down",
                size: 12,
                style: sort.key === c.key ? undefined : { opacity: 0.35 }
              }))
            : c.header);
        }))),
        h("tbody", null, rows.map(function (r, i) {
          return h("tr", {
            key: r.id === undefined ? i : r.id,
            "aria-selected": props.selectedId !== undefined && props.selectedId === r.id ? "true" : undefined,
            onClick: props.onRowClick ? function () { props.onRowClick(r); } : undefined,
            style: props.onRowClick ? { cursor: "pointer" } : undefined
          }, columns.map(function (c) {
            return h("td", { key: c.key, className: c.numeric ? "bt-num" : undefined },
              c.render ? c.render(r) : r[c.key]);
          }));
        })),
        props.footer && props.footer.length
          ? h("tfoot", null, props.footer.map(function (f, fi) {
              return h("tr", { key: fi }, columns.map(function (c, ci) {
                return h(ci === 0 ? "th" : "td", {
                  key: c.key, scope: ci === 0 ? "row" : undefined,
                  className: c.numeric ? "bt-num" : undefined
                }, c.footer ? c.footer(f) : (c.render && f[c.key] !== undefined && ci > 0 ? c.render(f) : f[c.key]));
              }));
            }))
          : null));
  }

  /* ---------------------------------------------------------------- charts */

  function useTooltip() {
    var t = useState(null);
    return { tip: t[0], show: t[1] };
  }

  function TooltipLayer(props) {
    if (!props.tip) return null;
    var x = props.tip.x, y = props.tip.y;
    return h("div", {
      className: "bt-tooltip",
      style: { left: x + "px", top: y + "px", transform: "translate(-50%, -115%)" }
    }, props.tip.content);
  }

  function BarChart(props) {
    var data = props.data || [];                 /* [{label, value} | {label, segments:[{key,value,slot}]}] */
    var height = props.height || 180;
    var width = props.width || 560;
    var padL = props.padLeft === undefined ? 48 : props.padLeft;
    var padB = 24, padT = 8;
    var tt = useTooltip();
    var wrap = useRef(null);

    var totals = data.map(function (d) {
      if (d.segments) return d.segments.reduce(function (a, s) { return a + Math.max(0, s.value); }, 0);
      if (d.bars) return Math.max.apply(null, d.bars.map(function (b) { return Math.max(0, b.value); }).concat([0]));
      return Math.max(0, d.value);
    });
    var mins = data.map(function (d) { return Math.min(0, d.segments ? 0 : d.value); });
    var max = niceBound(Math.max.apply(null, totals.concat([0])));
    var min = niceBound(Math.min.apply(null, mins.concat([0])));
    var span = (max - min) || 1;
    var plotH = height - padB - padT;
    var y0 = padT + (max / span) * plotH;
    var bandW = (width - padL) / Math.max(data.length, 1);
    var barW = Math.max(6, bandW * 0.62);
    var ticks = spacedTicks(props.ticks || (min < 0 ? [max, (max + min) / 2, 0, min] : [max, max / 2, 0]), pos);

    function pos(v) { return padT + ((max - v) / span) * plotH; }

    function enter(e, content) {
      var box = wrap.current ? wrap.current.getBoundingClientRect() : { left: 0, top: 0, width: width, height: height };
      var sx = box.width / width, sy = box.height / height;
      tt.show({ x: e.px * sx, y: e.py * sy, content: content });
    }

    return h("div", { className: "bt-stack", style: { gap: "var(--space-2)" } },
      h("div", { ref: wrap, style: { position: "relative" } },
        h("svg", {
          className: "bt-chart", viewBox: "0 0 " + width + " " + height,
          role: "img", "aria-label": props.ariaLabel || props.title || "Staafdiagram",
          onMouseLeave: function () { tt.show(null); }
        },
          ticks.map(function (v, i) {
            return h("g", { key: "t" + i },
              h("line", { className: "bt-chart__grid", x1: padL, x2: width, y1: pos(v), y2: pos(v) }),
              h("text", { className: "bt-chart__tick", x: padL - 8, y: pos(v) + 4, textAnchor: "end" },
                formatMoney(v, { decimals: false })));
          }),
          min < 0 ? h("line", { className: "bt-chart__baseline", x1: padL, x2: width, y1: y0, y2: y0 }) : null,
          data.map(function (d, i) {
            var cx0 = padL + bandW * i + bandW / 2;
            var x = cx0 - barW / 2;
            if (d.bars) {
              var k = d.bars.length || 1;
              var slotW = barW / k;
              var gw = Math.max(2, slotW - 2);
              return h("g", { key: i }, d.bars.map(function (b, j) {
                var bv = Math.max(0, b.value);
                var byTop = pos(bv);
                var bx = x + j * slotW;
                return h("path", {
                  key: j, className: "bt-chart__bar",
                  fill: slotVar(b.slot === undefined ? j + 1 : b.slot),
                  d: barPath(bx, byTop, gw, Math.max(1, y0 - byTop), 3, false),
                  onMouseMove: function () {
                    enter({ px: bx + gw / 2, py: byTop }, h("span", null, d.label + " \u00b7 " + b.key + " ",
                      h("span", { className: "bt-tooltip__amount" }, formatMoney(b.value))));
                  }
                });
              }));
            }
            if (d.segments) {
              var acc = 0;
              return h("g", { key: i }, d.segments.map(function (s, j) {
                var v = Math.max(0, s.value);
                var yTop = pos(acc + v), yBot = pos(acc);
                acc += v;
                var hgt = Math.max(0, yBot - yTop - (j > 0 ? 2 : 0));
                var isTop = j === d.segments.length - 1;
                return h("path", {
                  key: j, className: "bt-chart__bar",
                  fill: slotVar(s.slot === undefined ? (j % 8) + 1 : s.slot),
                  d: barPath(x, yTop, barW, hgt, isTop ? 3 : 0, false),
                  onMouseMove: function (ev) {
                    enter({ px: cx0, py: yTop }, h("span", null, d.label + " · " + s.key + " ",
                      h("span", { className: "bt-tooltip__amount" }, formatMoney(s.value))));
                  }
                });
              }));
            }
            var v2 = d.value;
            var top = v2 >= 0 ? pos(v2) : y0;
            var hh = Math.abs(pos(v2) - y0);
            return h("path", {
              key: i,
              className: "bt-chart__bar",
              fill: props.tone === "polarity"
                ? (v2 >= 0 ? "var(--positive)" : "var(--negative)")
                : slotVar(d.slot === undefined ? 1 : d.slot),
              d: barPath(x, top, barW, Math.max(1, hh), 3, v2 < 0),
              onMouseMove: function () {
                enter({ px: cx0, py: top }, h("span", null, d.label + " ",
                  h("span", { className: "bt-tooltip__amount" }, formatMoney(v2))));
              }
            });
          }),
          data.map(function (d, i) {
            return h("text", {
              key: "l" + i, className: "bt-chart__tick",
              x: padL + bandW * i + bandW / 2, y: height - 8, textAnchor: "middle"
            }, d.label);
          })),
        h(TooltipLayer, { tip: tt.tip })),
      props.legend || null);
  }

  function DonutChart(props) {
    var data = props.data || [];
    var size = props.size || 168;
    var thickness = props.thickness || 22;
    var r = (size - thickness) / 2;
    var c = size / 2;
    var total = data.reduce(function (a, d) { return a + d.value; }, 0) || 1;
    var tt = useTooltip();
    var wrap = useRef(null);
    var angle = -Math.PI / 2;
    var gap = 0.012;

    function arc(a0, a1) {
      var x0 = c + r * Math.cos(a0), y0 = c + r * Math.sin(a0);
      var x1 = c + r * Math.cos(a1), y1 = c + r * Math.sin(a1);
      var large = (a1 - a0) > Math.PI ? 1 : 0;
      return "M" + x0 + " " + y0 + " A" + r + " " + r + " 0 " + large + " 1 " + x1 + " " + y1;
    }

    var arcs = data.map(function (d, i) {
      var frac = d.value / total;
      var a0 = angle + gap / 2, a1 = angle + frac * Math.PI * 2 - gap / 2;
      angle += frac * Math.PI * 2;
      return { d: d, path: arc(a0, Math.max(a0 + 0.001, a1)), slot: d.slot === undefined ? (i % 8) + 1 : d.slot, mid: (a0 + a1) / 2, frac: frac };
    });

    return h("div", { className: "bt-row", style: { gap: "var(--space-5)", alignItems: "center", flexWrap: "nowrap" } },
      h("div", { ref: wrap, style: { position: "relative", flex: "none", width: size, height: size } },
        h("svg", {
          viewBox: "0 0 " + size + " " + size, width: size, height: size,
          role: "img", "aria-label": props.ariaLabel || "Ringdiagram",
          onMouseLeave: function () { tt.show(null); }
        },
          h("circle", { cx: c, cy: c, r: r, fill: "none", stroke: "var(--chart-track)", strokeWidth: thickness }),
          arcs.map(function (a, i) {
            return h("path", {
              key: i, d: a.path, fill: "none",
              stroke: slotVar(a.slot), strokeWidth: thickness, strokeLinecap: "butt",
              onMouseMove: function () {
                tt.show({
                  x: c + (r * 0.9) * Math.cos(a.mid), y: c + (r * 0.9) * Math.sin(a.mid),
                  content: h("span", null, a.d.label + " ",
                    h("span", { className: "bt-tooltip__amount" }, formatMoney(a.d.value)),
                    " · " + formatPercent(a.frac))
                });
              }
            });
          }),
          props.centerLabel
            ? h("text", {
                x: c, y: c - 4, textAnchor: "middle",
                style: { fill: "var(--ink-muted)", font: "600 11px var(--font-sans)", letterSpacing: "0.06em" }
              }, props.centerLabel)
            : null,
          props.centerValue !== undefined
            ? h("text", {
                x: c, y: c + 16, textAnchor: "middle",
                style: { fill: "var(--ink-primary)", font: "600 18px var(--font-sans)", fontVariantNumeric: "tabular-nums" }
              }, formatMoney(props.centerValue, { decimals: false }))
            : null),
        h(TooltipLayer, { tip: tt.tip })),
      h(ChartLegend, {
        items: data.map(function (d, i) {
          return { label: d.label, slot: d.slot === undefined ? (i % 8) + 1 : d.slot, value: formatMoney(d.value) };
        }),
        vertical: true
      }));
  }

  /* The ring is centred on the circle, so the dot's true outer edge is
     DOT_R + DOT_RING / 2 = 4px. Inset by DOT_R + DOT_RING instead, which leaves a
     pixel of slack and stays correct if the ring ever gets thicker. The left edge
     only has to clear half the line stroke. */
  var SPARK_DOT_R = 3;
  var SPARK_DOT_RING = 2;
  var SPARK_PAD = SPARK_DOT_R + SPARK_DOT_RING;
  var SPARK_PAD_LEFT = 1;

  function Sparkline(props) {
    var values = props.values || [];
    var hh = props.height || 32;
    var base = props.width || 120;
    var fill = !!props.fill;
    var wrapRef = useRef(null);
    var mst = useState(0), measured = mst[0], setMeasured = mst[1];
    var layout = React.useLayoutEffect || React.useEffect;

    /* fill measures the container and REDRAWS at that width — it does not stretch,
       so the stroke and the dot keep their size at every width. The svg's width
       never feeds back into the wrapper's, so this cannot oscillate. */
    layout(function () {
      if (!fill || typeof window === "undefined") return;
      var node = wrapRef.current;
      if (!node) return;
      function measure() {
        var box = node.getBoundingClientRect();
        var w = Math.round(box.width || node.clientWidth || 0);
        if (w > 0) setMeasured(function (prev) { return prev === w ? prev : w; });
      }
      measure();
      var ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
      if (ro) ro.observe(node); else window.addEventListener("resize", measure);
      return function () {
        if (ro) ro.disconnect(); else window.removeEventListener("resize", measure);
      };
    }, [fill]);

    var w = fill && measured ? measured : base;
    var max = values.length ? Math.max.apply(null, values) : 0;
    var min = values.length ? Math.min.apply(null, values) : 0;
    var span = (max - min) || 1;
    var x0 = SPARK_PAD_LEFT, x1 = Math.max(x0 + 1, w - SPARK_PAD);
    var y0 = SPARK_PAD, y1 = Math.max(y0 + 1, hh - SPARK_PAD);
    var stepX = values.length > 1 ? (x1 - x0) / (values.length - 1) : 0;
    function px(i) { return x0 + i * stepX; }
    function py(v) { return y1 - ((v - min) / span) * (y1 - y0); }

    var d = values.map(function (v, i) {
      return (i ? "L" : "M") + px(i).toFixed(1) + " " + py(v).toFixed(1);
    }).join(" ");
    var lastI = values.length - 1;
    var last = values.length ? values[lastI] : 0;

    var svg = h("svg", {
      className: cx("bt-chart", "bt-chart--fixed", props.className),
      viewBox: "0 0 " + w + " " + hh,
      width: w, height: hh, style: { width: w + "px", height: hh + "px" },
      role: "img",
      "aria-label": props.ariaLabel || "Trend, laatste waarde " + formatMoney(last)
    },
      values.length > 1
        ? h("path", { className: cx("bt-chart__line", "bt-s" + (props.slot || 1)), d: d })
        : null,
      values.length
        ? h("circle", {
            className: cx("bt-chart__dot", "bt-c" + (props.slot || 1)),
            cx: px(lastI).toFixed(1), cy: py(last).toFixed(1), r: SPARK_DOT_R
          })
        : null);

    if (!fill) return svg;
    return h("span", { ref: wrapRef, className: cx("bt-sparkline-fill", props.wrapClassName) }, svg);
  }

  function ChartLegend(props) {
    var items = props.items || [];
    return h("div", {
      className: cx("bt-legend", props.className),
      style: props.vertical ? { flexDirection: "column", gap: "var(--space-2)" } : undefined
    }, items.map(function (it, i) {
      return h("span", { className: "bt-legend__item", key: i },
        h("span", {
          className: "bt-legend__swatch",
          style: { background: it.color || slotVar(it.slot === undefined ? i + 1 : it.slot) }
        }),
        h("span", null, it.label),
        it.value !== undefined ? h("span", { className: "bt-legend__value" }, it.value) : null);
    }));
  }

  /* -------------------------------------------------------------- feedback */

  function Banner(props) {
    var tone = pick(props.tone, ["info", "positive", "warning", "negative"], "info", "Banner", "tone");
    var icons = { info: "info", positive: "check", warning: "alert", negative: "alert" };
    return h("div", {
      className: cx("bt-banner", "bt-banner--" + tone, props.className),
      role: tone === "negative" ? "alert" : "status"
    },
      h(Icon, { name: props.icon || icons[tone], size: 20 }),
      h("div", { className: "bt-banner__body" },
        props.title ? h("span", { className: "bt-banner__title" }, props.title) : null,
        props.children ? h("span", null, props.children) : null,
        props.action || null),
      props.onDismiss
        ? h(IconButton, { icon: "close", label: "Sluiten", onClick: props.onDismiss })
        : null);
  }

  function EmptyState(props) {
    return h("div", { className: cx("bt-empty", props.className) },
      h("span", { className: "bt-empty__mark" }, h(Icon, { name: props.icon || "list", size: 32 })),
      h("span", { className: "bt-empty__title" }, props.title),
      props.children ? h("span", { className: "bt-empty__body" }, props.children) : null,
      props.action || null);
  }

  function Skeleton(props) {
    return h("span", {
      className: cx("bt-skel", props.circle && "bt-skel--circle", props.className),
      style: Object.assign({ display: "block", width: props.width || "100%", height: props.height || 14 }, props.style),
      "aria-hidden": "true"
    });
  }

  /* ------------------------------------------------------------ navigation */

  function TopBar(props) {
    return h("div", { className: cx("bt-topbar", props.scrolled && "bt-topbar--scrolled", props.className) },
      props.onBack ? h(IconButton, { icon: "chevron-left", label: "Terug", onClick: props.onBack }) : null,
      h("span", { className: "bt-topbar__title" }, props.title),
      props.actions || null);
  }

  function BottomNav(props) {
    var items = props.items || [];
    return h("nav", { className: cx("bt-bottomnav", props.className), "aria-label": props.label || "Hoofdnavigatie" },
      items.map(function (it) {
        var current = it.value === props.value;
        return h("button", {
          key: it.value, type: "button", className: "bt-bottomnav__item",
          "aria-current": current ? "page" : undefined,
          onClick: function () { if (props.onChange) props.onChange(it.value); }
        },
          h("span", { style: { position: "relative", display: "flex" } },
            h(Icon, { name: it.icon, size: 24 }),
            it.dot ? h("span", { className: "bt-bottomnav__badge" }) : null),
          h("span", null, it.label));
      }));
  }

  function SideNav(props) {
    var groups = props.groups || [];
    return h("nav", {
      className: cx("bt-sidenav", props.collapsed && "bt-sidenav--collapsed", props.className),
      "aria-label": props.label || "Hoofdnavigatie"
    }, groups.map(function (g, gi) {
      return h(React.Fragment, { key: gi },
        g.label && !props.collapsed ? h("div", { className: "bt-sidenav__group" }, g.label) : null,
        g.items.map(function (it) {
          var current = it.value === props.value;
          return h("button", {
            key: it.value, type: "button", className: "bt-sidenav__item",
            "aria-current": current ? "page" : undefined,
            title: props.collapsed ? it.label : undefined,
            onClick: function () { if (props.onChange) props.onChange(it.value); }
          },
            h(Icon, { name: it.icon, size: 20 }),
            props.collapsed ? h("span", { className: "bt-sr" }, it.label) : h("span", null, it.label),
            !props.collapsed && it.count !== undefined
              ? h("span", { className: "bt-sidenav__count" }, formatNumber(it.count))
              : null);
        }));
    }));
  }

  function Tabs(props) {
    var items = props.items || [];
    return h("div", { className: cx("bt-tabs", props.className), role: "tablist", "aria-label": props.label },
      items.map(function (it) {
        var selected = it.value === props.value;
        return h("button", {
          key: it.value, type: "button", role: "tab", className: "bt-tabs__tab",
          "aria-selected": selected ? "true" : "false",
          onClick: function () { if (props.onChange) props.onChange(it.value); }
        }, it.label,
          it.count !== undefined ? h("span", { className: "bt-tabs__count" }, formatNumber(it.count)) : null);
      }));
  }

  /* ----------------------------------------------------------------- Sheet */

  function Sheet(props) {
    var variant = props.variant || "bottom";     /* bottom | dialog */
    return h("div", { className: cx("bt-sheet-layer", props.className), style: props.style },
      h("button", { className: "bt-scrim", "aria-label": "Sluiten", onClick: props.onClose }),
      h("div", {
        className: cx("bt-sheet", "bt-sheet--" + variant),
        role: "dialog", "aria-modal": "true", "aria-label": props.title
      },
        variant === "bottom" ? h("div", { className: "bt-sheet__grip" }) : null,
        h("div", { className: "bt-sheet__head" },
          h("h2", { className: "bt-sheet__title" }, props.title),
          h(IconButton, { icon: "close", label: "Sluiten", onClick: props.onClose })),
        h("div", { className: "bt-sheet__body" }, props.children),
        props.footer ? h("div", { className: "bt-sheet__foot" }, props.footer) : null));
  }

  /* ------------------------------------------------------ overlay plumbing */
  /* Everything that leaves the document flow goes through these four helpers,
     so placement, dismissal and focus behave identically in Menu, Explain,
     Combobox, DatePicker, Modal and Toast. */

  var VIEWPORT_PAD = 8;
  var FOCUSABLE = [
    "a[href]", "button:not([disabled])", "input:not([disabled])",
    "select:not([disabled])", "textarea:not([disabled])", '[tabindex]:not([tabindex="-1"])'
  ].join(",");

  function Portal(props) {
    var RD = global.ReactDOM;
    if (!RD || !RD.createPortal || typeof document === "undefined") return props.children;
    return RD.createPortal(props.children, props.container || document.body);
  }

  /* Fixes a panel to the viewport beside an anchor, flipping above when there is
     no room below and clamping into the viewport horizontally. Fixed positioning
     is what stops an overflow:hidden ancestor clipping the panel. */
  function useAnchor(anchorRef, open, opts) {
    opts = opts || {};
    var panelRef = useRef(null);
    var st = useState(null), pos = st[0], setPos = st[1];
    var align = opts.align || "start";
    var gap = opts.gap === undefined ? 6 : opts.gap;
    var layout = React.useLayoutEffect || React.useEffect;

    layout(function () {
      if (!open) { setPos(null); return; }
      function place() {
        var a = anchorRef && anchorRef.current, p = panelRef.current;
        if (!a || !p || typeof window === "undefined") return;
        var r = a.getBoundingClientRect();
        var pw = p.offsetWidth, ph = p.offsetHeight;
        var room_below = window.innerHeight - r.bottom - gap - VIEWPORT_PAD;
        var room_above = r.top - gap - VIEWPORT_PAD;
        var flip = ph > room_below && room_above > room_below;
        var top = flip ? r.top - gap - ph : r.bottom + gap;
        top = Math.max(VIEWPORT_PAD, Math.min(top, window.innerHeight - ph - VIEWPORT_PAD));
        var left = align === "end" ? r.right - pw
          : align === "center" ? r.left + r.width / 2 - pw / 2
          : r.left;
        left = Math.max(VIEWPORT_PAD, Math.min(left, window.innerWidth - pw - VIEWPORT_PAD));
        setPos({
          top: Math.round(top), left: Math.round(left),
          width: opts.matchWidth ? Math.round(r.width) : undefined,
          placement: flip ? "top" : "bottom"
        });
      }
      place();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
      return function () {
        window.removeEventListener("resize", place);
        window.removeEventListener("scroll", place, true);
      };
    }, [open, align, gap]);

    var style = {
      position: "fixed",
      top: (pos ? pos.top : 0) + "px",
      left: (pos ? pos.left : 0) + "px",
      minWidth: pos && pos.width ? pos.width + "px" : undefined,
      visibility: pos ? "visible" : "hidden",
      zIndex: "var(--z-overlay)"
    };
    return { panelRef: panelRef, style: style, placement: pos ? pos.placement : "bottom" };
  }

  /* Escape, and a pointer press outside every ref passed in. */
  function useDismiss(refs, active, onClose) {
    React.useEffect(function () {
      if (!active || typeof document === "undefined") return;
      function inside(target) {
        for (var i = 0; i < refs.length; i++) {
          var n = refs[i] && refs[i].current;
          if (n && n.contains(target)) return true;
        }
        return false;
      }
      function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }
      function onDown(e) { if (!inside(e.target)) onClose(); }
      document.addEventListener("keydown", onKey, true);
      document.addEventListener("mousedown", onDown, true);
      document.addEventListener("touchstart", onDown, true);
      return function () {
        document.removeEventListener("keydown", onKey, true);
        document.removeEventListener("mousedown", onDown, true);
        document.removeEventListener("touchstart", onDown, true);
      };
    }, [active, onClose]);
  }

  /* Moves focus in, keeps Tab inside, and puts focus back where it came from. */
  function useFocusTrap(ref, active) {
    React.useEffect(function () {
      if (!active || typeof document === "undefined") return;
      var prev = document.activeElement;
      var node = ref.current;
      if (node) {
        var first = node.querySelector(FOCUSABLE);
        if (first && first.focus) first.focus();
        else if (node.focus) node.focus();
      }
      function onKey(e) {
        if (e.key !== "Tab" || !ref.current) return;
        var items = Array.prototype.slice.call(ref.current.querySelectorAll(FOCUSABLE));
        if (!items.length) return;
        var a = items[0], z = items[items.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
      document.addEventListener("keydown", onKey, true);
      return function () {
        document.removeEventListener("keydown", onKey, true);
        if (prev && prev.focus) prev.focus();
      };
    }, [active]);
  }

  /* Roving active index for a list of options. Returns handlers for the input or
     button that owns the keyboard, not for the list itself. */
  function useListKeys(count, active, setActive, onPick, onClose) {
    return function (e) {
      if (!count) { if (e.key === "Escape" && onClose) onClose(); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((active + 1) % count); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive((active - 1 + count) % count); }
      else if (e.key === "Home") { e.preventDefault(); setActive(0); }
      else if (e.key === "End") { e.preventDefault(); setActive(count - 1); }
      else if (e.key === "Enter" || (e.key === " " && onPick)) {
        if (active >= 0) { e.preventDefault(); onPick(active); }
      } else if (e.key === "Escape" && onClose) { e.preventDefault(); onClose(); }
    };
  }

  /* ------------------------------------------------------------------ Menu */

  function Menu(props) {
    var items = props.items || [];
    var st = useState(!!props.defaultOpen), open = st[0], setOpen = st[1];
    var ast = useState(-1), active = ast[0], setActive = ast[1];
    var anchorRef = useRef(null);
    var anchor = useAnchor(anchorRef, open, { align: props.align || "end" });
    useDismiss([anchorRef, anchor.panelRef], open, function () { setOpen(false); });

    var enabled = items.filter(function (i) { return !i.disabled && !i.separator; });
    function pick(idx) {
      var it = enabled[idx];
      if (!it) return;
      setOpen(false);
      if (props.onSelect) props.onSelect(it.value, it);
      if (it.onSelect) it.onSelect();
    }
    var onKey = useListKeys(enabled.length, active, setActive, pick, function () { setOpen(false); });

    React.useEffect(function () { if (!open) setActive(-1); }, [open]);

    var trigger = props.trigger
      ? React.cloneElement(props.trigger, {
          ref: anchorRef, onClick: function () { setOpen(!open); },
          "aria-haspopup": "menu", "aria-expanded": open ? "true" : "false"
        })
      : h("button", {
          ref: anchorRef, type: "button",
          className: cx("bt-iconbtn", props.bordered && "bt-iconbtn--bordered"),
          "aria-haspopup": "menu", "aria-expanded": open ? "true" : "false",
          "aria-label": props.label || "Meer acties",
          title: props.label || "Meer acties",
          onClick: function () { setOpen(!open); },
          onKeyDown: function (e) { if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive(0); } }
        }, h(Icon, { name: props.icon || "more", size: 20 }));

    var idx = -1;
    return h("span", { className: cx("bt-menu", props.className) },
      trigger,
      open ? h(Portal, null,
        h("div", {
          ref: anchor.panelRef, style: anchor.style,
          className: cx("bt-menu__panel", "bt-menu__panel--" + anchor.placement),
          role: "menu", tabIndex: -1, onKeyDown: onKey,
          "aria-label": props.label || "Meer acties"
        }, items.map(function (it, i) {
          if (it.separator) return h("span", { key: "s" + i, className: "bt-menu__sep", role: "separator" });
          if (!it.disabled) idx++;
          var myIdx = idx;
          return h("button", {
            key: it.value === undefined ? i : it.value,
            type: "button", role: "menuitem",
            className: cx("bt-menu__item", it.tone === "danger" && "bt-menu__item--danger",
              !it.disabled && myIdx === active && "bt-menu__item--active"),
            disabled: it.disabled,
            onMouseEnter: function () { if (!it.disabled) setActive(myIdx); },
            onClick: function () { pick(myIdx); }
          },
            it.icon ? h(Icon, { name: it.icon, size: 16 }) : h("span", { className: "bt-menu__gutter" }),
            h("span", { className: "bt-menu__label" }, it.label),
            it.hint ? h("span", { className: "bt-menu__hint" }, it.hint) : null);
        }))) : null);
  }

  /* ----------------------------------------------------------------- Modal */

  function Modal(props) {
    var ref = useRef(null);
    useFocusTrap(ref, true);
    React.useEffect(function () {
      if (typeof document === "undefined") return;
      function onKey(e) {
        if (e.key === "Escape" && props.dismissible !== false && props.onClose) {
          e.stopPropagation(); props.onClose();
        }
      }
      document.addEventListener("keydown", onKey, true);
      return function () { document.removeEventListener("keydown", onKey, true); };
    }, [props.dismissible, props.onClose]);

    var titleId = (props.id || "bt-modal") + "-title";
    return h("div", { className: cx("bt-modal-layer", props.className), style: props.style },
      h("div", {
        className: "bt-scrim",
        onClick: props.dismissible !== false && props.onClose ? props.onClose : undefined
      }),
      h("div", {
        ref: ref, className: cx("bt-modal", props.size === "wide" && "bt-modal--wide"),
        role: "dialog", "aria-modal": "true", "aria-labelledby": titleId, tabIndex: -1
      },
        h("div", { className: "bt-modal__head" },
          props.tone ? h(Icon, {
            name: props.tone === "danger" ? "alert" : "info", size: 20,
            className: "bt-modal__mark bt-modal__mark--" + props.tone
          }) : null,
          h("h2", { className: "bt-modal__title", id: titleId }, props.title),
          props.dismissible !== false && props.onClose
            ? h(IconButton, { icon: "close", label: "Sluiten", onClick: props.onClose })
            : null),
        h("div", { className: "bt-modal__body" }, props.children),
        props.footer ? h("div", { className: "bt-modal__foot" }, props.footer) : null));
  }

  /* --------------------------------------------------------- ConfirmDialog */

  function ConfirmDialog(props) {
    if (!props.open) return null;
    var danger = props.tone === "danger";
    return h(Modal, {
      title: props.title,
      tone: props.tone,
      dismissible: props.dismissible,
      onClose: props.onCancel,
      footer: h(React.Fragment, null,
        h(Button, { variant: "secondary", onClick: props.onCancel }, props.cancelLabel || "Annuleren"),
        h(Button, { variant: danger ? "danger" : "primary", onClick: props.onConfirm },
          props.confirmLabel || "Doorgaan"))
    }, props.children);
  }

  /* A promise-returning confirm. Render `dialog`; await `confirm({...})`. */
  function useConfirm() {
    var st = useState(null), req = st[0], setReq = st[1];
    var confirm = React.useCallback(function (opts) {
      return new Promise(function (resolve) {
        setReq(Object.assign({}, opts, { resolve: resolve }));
      });
    }, []);
    function finish(value) {
      if (req && req.resolve) req.resolve(value);
      setReq(null);
    }
    var dialog = req ? h(ConfirmDialog, Object.assign({}, req, {
      open: true,
      onConfirm: function () { finish(true); },
      onCancel: function () { finish(false); }
    }), req.body || req.children) : null;
    return { confirm: confirm, dialog: dialog, pending: !!req };
  }

  /* ----------------------------------------------------------------- Toast */

  var TOAST_ICONS = { info: "info", positive: "check", warning: "alert", negative: "alert" };

  function Toast(props) {
    var tone = pick(props.tone, ["info", "positive", "warning", "negative"], "info", "Toast", "tone");
    var duration = props.duration === undefined ? 5000 : props.duration;
    var st = useState(false), paused = st[0], setPaused = st[1];
    var left = useRef(duration);
    var since = useRef(0);
    var onDismiss = props.onDismiss;

    React.useEffect(function () {
      if (!duration || paused) return;
      since.current = Date.now();
      var t = setTimeout(function () { if (onDismiss) onDismiss(); }, left.current);
      return function () {
        clearTimeout(t);
        left.current = Math.max(0, left.current - (Date.now() - since.current));
      };
    }, [paused, duration, onDismiss]);

    return h("div", {
      className: cx("bt-toast", "bt-toast--" + tone, props.className),
      role: tone === "negative" ? "alert" : "status",
      "aria-live": tone === "negative" ? "assertive" : "polite",
      onMouseEnter: function () { setPaused(true); },
      onMouseLeave: function () { setPaused(false); },
      onFocus: function () { setPaused(true); },
      onBlur: function () { setPaused(false); }
    },
      h(Icon, { name: props.icon || TOAST_ICONS[tone], size: 20, className: "bt-toast__mark" }),
      h("div", { className: "bt-toast__body" },
        props.title ? h("span", { className: "bt-toast__title" }, props.title) : null,
        props.children ? h("span", null, props.children) : null),
      props.actionLabel
        ? h("button", {
            type: "button", className: "bt-toast__action",
            onClick: function () { if (props.onAction) props.onAction(); if (onDismiss) onDismiss(); }
          }, props.actionLabel)
        : null,
      h("button", {
        type: "button", className: "bt-toast__close",
        "aria-label": "Sluiten", onClick: function () { if (onDismiss) onDismiss(); }
      }, h(Icon, { name: "close", size: 16 })),
      duration
        ? h("span", {
            className: "bt-toast__timer",
            style: { animationDuration: duration + "ms", animationPlayState: paused ? "paused" : "running" }
          })
        : null);
  }

  function ToastHost(props) {
    var toasts = props.toasts || [];
    if (!toasts.length) return null;
    return h(Portal, null,
      h("div", {
        className: cx("bt-toast-host", "bt-toast-host--" + (props.placement || "bottom"), props.className),
        role: "region", "aria-label": props.label || "Meldingen"
      }, toasts.map(function (t) {
        return h(Toast, Object.assign({ key: t.id }, t, {
          onDismiss: function () { if (props.onDismiss) props.onDismiss(t.id); }
        }), t.body);
      })));
  }

  /* Queue with a stack limit. The oldest falls off when the limit is reached. */
  function useToasts(opts) {
    opts = opts || {};
    var limit = opts.limit || 3;
    var duration = opts.duration === undefined ? 5000 : opts.duration;
    var st = useState([]), toasts = st[0], set = st[1];
    var seq = useRef(0);
    var push = React.useCallback(function (t) {
      var id = (t && t.id) || ("bt-toast-" + (++seq.current));
      set(function (prev) {
        return prev.concat([Object.assign({ duration: duration }, t, { id: id })]).slice(-limit);
      });
      return id;
    }, [limit, duration]);
    var dismiss = React.useCallback(function (id) {
      set(function (prev) { return prev.filter(function (x) { return x.id !== id; }); });
    }, []);
    var clear = React.useCallback(function () { set([]); }, []);
    return { toasts: toasts, push: push, dismiss: dismiss, clear: clear };
  }

  /* --------------------------------------------------------------- Explain */

  function Explain(props) {
    var st = useState(!!props.defaultOpen), open = st[0], setOpen = st[1];
    var anchorRef = useRef(null);
    var anchor = useAnchor(anchorRef, open, { align: props.align || "center" });
    useDismiss([anchorRef, anchor.panelRef], open, function () { setOpen(false); });
    var auto = useId();
    var id = (props.id || auto || "bt-explain") + "-panel";
    var hoverTimer = useRef(null);

    function openSoon() {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = setTimeout(function () { setOpen(true); }, 120);
    }
    function closeSoon() {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = setTimeout(function () { setOpen(false); }, 120);
    }
    React.useEffect(function () { return function () { clearTimeout(hoverTimer.current); }; }, []);

    return h("span", { className: cx("bt-explain", props.className) },
      h("button", {
        ref: anchorRef, type: "button", className: "bt-explain__trigger",
        "aria-label": props.label || "Uitleg",
        "aria-expanded": open ? "true" : "false",
        "aria-describedby": open ? id : undefined,
        onClick: function () { clearTimeout(hoverTimer.current); setOpen(!open); },
        onMouseEnter: openSoon, onMouseLeave: closeSoon,
        onFocus: function () { setOpen(true); }, onBlur: closeSoon
      }, h(Icon, { name: props.icon || "info", size: props.size || 14 })),
      open ? h(Portal, null,
        h("div", {
          ref: anchor.panelRef, id: id, role: "tooltip",
          style: anchor.style,
          className: cx("bt-explain__panel", "bt-explain__panel--" + anchor.placement),
          onMouseEnter: function () { clearTimeout(hoverTimer.current); },
          onMouseLeave: closeSoon
        },
          props.title ? h("span", { className: "bt-explain__title" }, props.title) : null,
          h("span", null, props.children))) : null);
  }

  /* ----------------------------------------------------------------- Field */
  /* Wraps a control the system does not own. Children are a FUNCTION, because
     cloning an element to attach aria-describedby silently does nothing when the
     child is a wrapper rather than the input — the id has to reach the input
     itself, and only the caller knows where that is. */

  function Field(props) {
    var auto = useId();
    var id = props.id || auto || "bt-field";
    var msgId = id + "-msg";
    var invalid = !!(props.error || props.invalid);
    var describedBy = (props.error || props.help) ? msgId : undefined;
    var control = typeof props.children === "function"
      ? props.children({ id: id, describedBy: describedBy, invalid: invalid, "aria-describedby": describedBy })
      : props.children;
    return h("div", { className: cx("bt-field", props.className), style: props.style },
      props.label
        ? h("label", { className: "bt-field__label", htmlFor: id },
            props.label,
            props.explain ? props.explain : null)
        : null,
      control,
      props.error
        ? h("span", { className: "bt-field__error", id: msgId },
            h(Icon, { name: "alert", size: 14 }), props.error)
        : (props.help ? h("span", { className: "bt-field__help", id: msgId }, props.help) : null));
  }

  /* ------------------------------------------------------------ RadioGroup */

  function RadioGroup(props) {
    var auto = useId();
    var name = props.name || auto || "bt-radio";
    var options = props.options || [];
    return h("div", {
      className: cx("bt-radiogroup", props.horizontal && "bt-radiogroup--horizontal", props.className),
      role: "radiogroup", "aria-label": props.label
    }, options.map(function (o) {
      var v = o.value === undefined ? o : o.value;
      var id = name + "-" + String(v).replace(/[^A-Za-z0-9_-]/g, "");
      return h("label", {
        key: v, htmlFor: id,
        className: cx("bt-radio", o.disabled && "bt-radio--disabled",
          props.value === v && "bt-radio--checked")
      },
        h("input", {
          id: id, type: "radio", name: name, value: v,
          className: "bt-radio__dot",
          checked: props.value === v, disabled: o.disabled,
          onChange: function () { if (props.onChange) props.onChange(v); }
        }),
        h("span", { className: "bt-radio__text" },
          h("span", { className: "bt-radio__label" }, o.label === undefined ? String(v) : o.label),
          o.help ? h("span", { className: "bt-radio__help" }, o.help) : null),
        o.trailing ? h("span", { className: "bt-radio__trailing" }, o.trailing) : null);
    }));
  }

  /* -------------------------------------------------------------- Combobox */

  function Combobox(props) {
    var options = props.options || [];
    var st = useState(!!props.defaultOpen), open = st[0], setOpen = st[1];
    var qst = useState(""), query = qst[0], setQuery = qst[1];
    var ast = useState(0), active = ast[0], setActive = ast[1];
    var anchorRef = useRef(null);
    var inputRef = useRef(null);
    var anchor = useAnchor(anchorRef, open, { matchWidth: true });
    useDismiss([anchorRef, anchor.panelRef], open, function () { setOpen(false); setQuery(""); });
    var auto = useId();
    var listId = (props.id || auto || "bt-combo") + "-list";

    var q = query.trim().toLowerCase();
    /* matches anywhere in the label, which is the whole point of replacing a
       native select: its type-ahead only matches from the start */
    var shown = q
      ? options.filter(function (o) { return String(o.label || o.value).toLowerCase().indexOf(q) >= 0; })
      : options;
    var selected = options.filter(function (o) { return o.value === props.value; })[0];

    function choose(i) {
      var o = shown[i];
      if (!o || o.disabled) return;
      if (props.onChange) props.onChange(o.value, o);
      setOpen(false); setQuery("");
      if (anchorRef.current && anchorRef.current.focus) anchorRef.current.focus();
    }
    var onKey = useListKeys(shown.length, active, setActive, choose, function () { setOpen(false); setQuery(""); });

    React.useEffect(function () { setActive(0); }, [query, open]);
    React.useEffect(function () {
      if (open && inputRef.current) inputRef.current.focus();
    }, [open]);

    return h("span", { className: cx("bt-combo", props.className) },
      h("button", {
        ref: anchorRef, type: "button",
        id: props.id,
        className: cx("bt-combo__trigger", props.invalid && "bt-combo__trigger--invalid"),
        role: "combobox", "aria-expanded": open ? "true" : "false",
        "aria-controls": open ? listId : undefined,
        "aria-haspopup": "listbox",
        "aria-describedby": props["aria-describedby"],
        disabled: props.disabled,
        onClick: function () { setOpen(!open); },
        onKeyDown: function (e) {
          if (e.key === "ArrowDown" || e.key === "Enter") { e.preventDefault(); setOpen(true); }
        }
      },
        selected && selected.color
          ? h("span", { className: "bt-chip__dot", style: { background: selected.color } })
          : null,
        h("span", { className: cx("bt-combo__value", !selected && "bt-combo__value--empty") },
          selected ? (selected.label || selected.value) : (props.placeholder || "Kies…")),
        h(Icon, { name: "chevron-down", size: 16, className: "bt-combo__chev" })),

      open ? h(Portal, null,
        h("div", { ref: anchor.panelRef, style: anchor.style, className: "bt-combo__panel" },
          h("div", { className: "bt-combo__search" },
            h(Icon, { name: "search", size: 16 }),
            h("input", {
              ref: inputRef, className: "bt-combo__input", type: "text",
              value: query, placeholder: props.searchPlaceholder || "Zoeken…",
              "aria-label": props.searchPlaceholder || "Zoeken",
              "aria-controls": listId, "aria-autocomplete": "list",
              onChange: function (e) { setQuery(e.target.value); },
              onKeyDown: onKey
            })),
          h("div", { className: "bt-combo__list", id: listId, role: "listbox" },
            shown.length
              ? shown.map(function (o, i) {
                  return h("button", {
                    key: o.value, type: "button", role: "option",
                    "aria-selected": o.value === props.value ? "true" : "false",
                    className: cx("bt-combo__opt", i === active && "bt-combo__opt--active"),
                    disabled: o.disabled,
                    onMouseEnter: function () { setActive(i); },
                    onClick: function () { choose(i); }
                  },
                    o.color ? h("span", { className: "bt-chip__dot", style: { background: o.color } }) : null,
                    h("span", { className: "bt-combo__opt-label" }, o.label === undefined ? String(o.value) : o.label),
                    o.hint ? h("span", { className: "bt-combo__opt-hint" }, o.hint) : null,
                    o.value === props.value ? h(Icon, { name: "check", size: 16 }) : null);
                })
              : h("span", { className: "bt-combo__empty" }, props.emptyLabel || "Geen resultaten")))) : null);
  }

  /* ------------------------------------------------------------ DatePicker */

  function parseISODate(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return isNaN(d.getTime()) ? null : d;
  }
  function toISODate(d) {
    if (!d) return "";
    var m = String(d.getMonth() + 1), day = String(d.getDate());
    return d.getFullYear() + "-" + (m.length < 2 ? "0" + m : m) + "-" + (day.length < 2 ? "0" + day : day);
  }
  /* dd-mm-yyyy, always — not whatever order the OS locale picked */
  function formatDateNL(iso) {
    var d = parseISODate(iso);
    if (!d) return "";
    var m = String(d.getMonth() + 1), day = String(d.getDate());
    return (day.length < 2 ? "0" + day : day) + "-" + (m.length < 2 ? "0" + m : m) + "-" + d.getFullYear();
  }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function monthLabel(d, locale) {
    try { return new Intl.DateTimeFormat(locale || DEFAULT_LOCALE, { month: "long", year: "numeric" }).format(d); }
    catch (e) { return d.getFullYear() + "-" + (d.getMonth() + 1); }
  }
  function weekdayLabels(locale) {
    var out = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(2024, 0, 1 + i); /* 1 Jan 2024 was a Monday */
      try { out.push(new Intl.DateTimeFormat(locale || DEFAULT_LOCALE, { weekday: "short" }).format(d).slice(0, 2)); }
      catch (e) { out.push(["ma", "di", "wo", "do", "vr", "za", "zo"][i]); }
    }
    return out;
  }

  function CalendarGrid(props) {
    var view = props.view;
    var first = startOfMonth(view);
    var lead = (first.getDay() + 6) % 7;            /* Monday-first */
    var start = addDays(first, -lead);
    var days = [];
    for (var i = 0; i < 42; i++) days.push(addDays(start, i));
    var todayISO = toISODate(new Date());
    var labels = weekdayLabels(props.locale);

    return h("div", { className: "bt-cal__grid", role: "grid" },
      labels.map(function (w, i) {
        return h("span", { key: "w" + i, className: "bt-cal__wd", role: "columnheader", "aria-label": w }, w);
      }),
      days.map(function (d) {
        var iso = toISODate(d);
        var outside = d.getMonth() !== view.getMonth();
        var disabled = (props.min && iso < props.min) || (props.max && iso > props.max);
        var inRange = props.range && props.from && props.to && iso > props.from && iso < props.to;
        var edge = props.range && (iso === props.from || iso === props.to);
        var selected = props.range ? edge : iso === props.value;
        return h("button", {
          key: iso, type: "button", role: "gridcell", disabled: disabled,
          tabIndex: iso === props.focusISO ? 0 : -1,
          "aria-selected": selected ? "true" : "false",
          "aria-current": iso === todayISO ? "date" : undefined,
          className: cx("bt-cal__day",
            outside && "bt-cal__day--outside",
            selected && "bt-cal__day--selected",
            inRange && "bt-cal__day--inrange",
            iso === todayISO && "bt-cal__day--today"),
          onClick: function () { props.onPick(iso); }
        }, d.getDate());
      }));
  }

  function DatePicker(props) {
    var range = !!props.range;
    var st = useState(!!props.defaultOpen), open = st[0], setOpen = st[1];
    var value = props.value;
    var from = range && value ? value.from : null;
    var to = range && value ? value.to : null;
    var seed = parseISODate(range ? from : value) || new Date();
    var vst = useState(startOfMonth(seed)), view = vst[0], setView = vst[1];
    var pst = useState(null), pending = pst[0], setPending = pst[1];
    var anchorRef = useRef(null);
    var anchor = useAnchor(anchorRef, open, { align: props.align || "start" });
    useDismiss([anchorRef, anchor.panelRef], open, function () { setOpen(false); setPending(null); });

    function commit(iso) {
      if (!range) {
        if (props.onChange) props.onChange(iso);
        setOpen(false);
        return;
      }
      if (!pending) { setPending(iso); return; }
      var a = pending < iso ? pending : iso;
      var b = pending < iso ? iso : pending;
      setPending(null);
      if (props.onChange) props.onChange({ from: a, to: b });
      setOpen(false);
    }

    var display = range
      ? (from || to ? (formatDateNL(from) + " – " + formatDateNL(to)) : "")
      : formatDateNL(value);

    return h("span", { className: cx("bt-datepicker", props.className) },
      h("button", {
        ref: anchorRef, type: "button", id: props.id,
        className: cx("bt-datepicker__trigger", props.invalid && "bt-datepicker__trigger--invalid"),
        "aria-haspopup": "dialog", "aria-expanded": open ? "true" : "false",
        "aria-describedby": props["aria-describedby"],
        disabled: props.disabled,
        onClick: function () { setOpen(!open); }
      },
        h(Icon, { name: "calendar", size: 16 }),
        h("span", { className: cx("bt-datepicker__value", !display && "bt-datepicker__value--empty") },
          display || props.placeholder || (range ? "dd-mm-jjjj – dd-mm-jjjj" : "dd-mm-jjjj"))),

      open ? h(Portal, null,
        h("div", {
          ref: anchor.panelRef, style: anchor.style, className: "bt-cal",
          role: "dialog", "aria-label": props.label || "Datum kiezen"
        },
          h("div", { className: "bt-cal__head" },
            h(IconButton, {
              icon: "chevron-left", label: "Vorige maand",
              onClick: function () { setView(new Date(view.getFullYear(), view.getMonth() - 1, 1)); }
            }),
            h("span", { className: "bt-cal__month", "aria-live": "polite" }, monthLabel(view, props.locale)),
            h(IconButton, {
              icon: "chevron-right", label: "Volgende maand",
              onClick: function () { setView(new Date(view.getFullYear(), view.getMonth() + 1, 1)); }
            })),
          h(CalendarGrid, {
            view: view, value: value, range: range,
            from: pending || from, to: pending ? pending : to,
            min: props.min, max: props.max, locale: props.locale,
            onPick: commit
          }),
          range
            ? h("div", { className: "bt-cal__foot" },
                h("span", { className: "bt-cal__hint" },
                  pending ? "Kies de einddatum" : "Kies de begindatum"),
                h(Button, {
                  variant: "ghost",
                  onClick: function () { setPending(null); if (props.onChange) props.onChange({ from: null, to: null }); setOpen(false); }
                }, "Wissen"))
            : null)) : null);
  }

  /* ---------------------------------------------------------- FileDropzone */

  function formatBytes(n) {
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " kB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  }

  function FileDropzone(props) {
    var st = useState(false), over = st[0], setOver = st[1];
    var inputRef = useRef(null);
    var files = props.files || [];

    function take(list) {
      var arr = Array.prototype.slice.call(list || []);
      if (!arr.length) return;
      if (props.onFiles) props.onFiles(props.multiple ? arr : arr.slice(0, 1));
    }

    return h("div", { className: cx("bt-drop-wrap", props.className) },
      h("button", {
        type: "button",
        className: cx("bt-drop", over && "bt-drop--over", props.invalid && "bt-drop--invalid"),
        onClick: function () { if (inputRef.current) inputRef.current.click(); },
        onDragOver: function (e) { e.preventDefault(); setOver(true); },
        onDragEnter: function (e) { e.preventDefault(); setOver(true); },
        onDragLeave: function () { setOver(false); },
        onDrop: function (e) {
          e.preventDefault(); setOver(false);
          take(e.dataTransfer && e.dataTransfer.files);
        },
        "aria-describedby": props["aria-describedby"]
      },
        h(Icon, { name: "upload", size: 24, className: "bt-drop__mark" }),
        h("span", { className: "bt-drop__title" }, props.title || "Sleep je bankexport hierheen"),
        h("span", { className: "bt-drop__hint" },
          props.hint || "of klik om een bestand te kiezen"),
        props.accept ? h("span", { className: "bt-drop__accept" }, props.accept) : null),
      h("input", {
        ref: inputRef, type: "file", className: "bt-sr",
        accept: props.accept, multiple: props.multiple, tabIndex: -1,
        onChange: function (e) { take(e.target.files); e.target.value = ""; }
      }),
      files.length
        ? h("ul", { className: "bt-drop__files" }, files.map(function (f, i) {
            return h("li", { key: f.name + i, className: "bt-drop__file" },
              h(Icon, { name: f.error ? "alert" : "check", size: 16,
                className: f.error ? "bt-drop__file-mark--error" : "bt-drop__file-mark--ok" }),
              h("span", { className: "bt-drop__file-name" }, f.name),
              h("span", { className: "bt-drop__file-size" },
                f.error ? f.error : formatBytes(f.size || 0)),
              h(IconButton, {
                icon: "close", label: "Verwijder " + f.name,
                onClick: function () { if (props.onRemove) props.onRemove(f, i); }
              }));
          }))
        : null);
  }

  /* -------------------------------------------------------------- LoadMore */

  function LoadMore(props) {
    var loaded = Number(props.loaded) || 0;
    var total = Number(props.total) || 0;
    var done = total > 0 && loaded >= total;
    return h("div", { className: cx("bt-loadmore", props.className) },
      done
        ? h("span", { className: "bt-loadmore__done" },
            props.doneLabel || ("Alle " + formatNumber(total) + " " + (props.noun || "transacties") + " geladen"))
        : h(React.Fragment, null,
            h(Button, {
              variant: "secondary", onClick: props.onLoad, disabled: props.loading,
              "aria-describedby": props.id ? props.id + "-count" : undefined
            }, props.loading ? (props.loadingLabel || "Laden…") : (props.label || "Meer laden")),
            h("span", {
              className: "bt-loadmore__count",
              id: props.id ? props.id + "-count" : undefined,
              "aria-live": "polite"
            }, formatNumber(loaded) + " van " + formatNumber(total))));
  }

  /* --------------------------------------------------------------- Section */
  /* The system has no Card. A screen is a stack of Sections separated by
     space-6; a Section is a heading, an optional caption, and its content.
     The box around a group of rows is ListFrame, and it is a different thing. */

  function Section(props) {
    var auto = useId();
    var id = (props.id || auto || "bt-section") + "-title";
    return h("section", {
      className: cx("bt-section", props.className), style: props.style, "aria-labelledby": id
    },
      h("div", { className: "bt-section__head" },
        h("div", { className: "bt-section__heading" },
          h("h2", { className: "bt-section__title", id: id },
            props.title,
            props.explain ? props.explain : null),
          props.caption ? h("p", { className: "bt-section__caption" }, props.caption) : null),
        props.actions ? h("div", { className: "bt-section__actions" }, props.actions) : null),
      h("div", { className: "bt-section__body" }, props.children));
  }

  function Sections(props) {
    return h("div", { className: cx("bt-sections", props.className), style: props.style }, props.children);
  }

  /* ------------------------------------------------------------- ListFrame */
  /* The border + radius + overflow:hidden frame around a stack of rows. Rows
     draw their own bottom hairline; the frame clips the last one. */

  function ListFrame(props) {
    return h("div", {
      className: cx("bt-listframe", props.flush && "bt-listframe--flush", props.className),
      style: props.style
    },
      props.header ? h("div", { className: "bt-listframe__head" }, props.header) : null,
      props.children,
      props.footer ? h("div", { className: "bt-listframe__foot" }, props.footer) : null);
  }

  /* ------------------------------------------------------------- LineChart */

  function LineChart(props) {
    var labels = props.labels || [];
    var series = props.series || [];
    var width = props.width || 560;
    var height = props.height || 200;
    var padL = props.padLeft === undefined ? 56 : props.padLeft;
    var padB = 26, padT = 10;
    var step = props.curve === "stepAfter";
    var hst = useState(-1), hover = hst[0], setHover = hst[1];
    var wrapRef = useRef(null);

    var all = [];
    series.forEach(function (s) {
      (s.values || []).forEach(function (v) { if (v !== null && v !== undefined && !isNaN(v)) all.push(v); });
    });
    var rawMax = all.length ? Math.max.apply(null, all) : 0;
    var rawMin = all.length ? Math.min.apply(null, all) : 0;
    var max = niceBound(rawMax > 0 ? rawMax : 0);
    var min = rawMin < 0 ? niceBound(rawMin) : 0;
    if (max === min) max = min + 1;
    var span = max - min;
    var plotW = width - padL;
    var plotH = height - padB - padT;
    var n = Math.max(labels.length, 1);
    var dx = n > 1 ? plotW / (n - 1) : plotW;

    function px(i) { return padL + i * dx; }
    function py(v) { return padT + ((max - v) / span) * plotH; }

    /* Splits a series at its gaps unless connectNulls says otherwise, so a month
       with no data leaves a hole rather than a straight line through it. */
    function segments(values) {
      var out = [], cur = [];
      for (var i = 0; i < n; i++) {
        var v = values[i];
        if (v === null || v === undefined || isNaN(v)) {
          if (!props.connectNulls) { if (cur.length) out.push(cur); cur = []; }
          continue;
        }
        cur.push({ i: i, v: v });
      }
      if (cur.length) out.push(cur);
      return out;
    }
    function toPath(pts) {
      if (!pts.length) return "";
      var d = "M" + px(pts[0].i).toFixed(1) + " " + py(pts[0].v).toFixed(1);
      for (var k = 1; k < pts.length; k++) {
        if (step) d += " H" + px(pts[k].i).toFixed(1) + " V" + py(pts[k].v).toFixed(1);
        else d += " L" + px(pts[k].i).toFixed(1) + " " + py(pts[k].v).toFixed(1);
      }
      return d;
    }

    var ticks = spacedTicks(props.ticks || (min < 0 ? [max, (max + min) / 2, 0, min] : [max, min + span / 2, min]), py);
    var skip = Math.ceil(n / 8);

    function onMove(e) {
      var box = wrapRef.current && wrapRef.current.getBoundingClientRect();
      if (!box) return;
      var x = (e.clientX - box.left) * (width / box.width);
      var i = Math.round((x - padL) / dx);
      setHover(i < 0 ? 0 : i > n - 1 ? n - 1 : i);
    }

    return h("div", { className: "bt-stack", style: { gap: "var(--space-2)" } },
      h("div", { ref: wrapRef, style: { position: "relative" } },
        h("svg", {
          className: "bt-chart", viewBox: "0 0 " + width + " " + height,
          role: "img", "aria-label": props.ariaLabel || props.title || "Lijndiagram",
          onMouseMove: onMove, onMouseLeave: function () { setHover(-1); }
        },
          ticks.map(function (v, i) {
            return h("g", { key: "t" + i },
              h("line", { className: "bt-chart__grid", x1: padL, x2: width, y1: py(v), y2: py(v) }),
              h("text", { className: "bt-chart__tick", x: padL - 8, y: py(v) + 4, textAnchor: "end" },
                formatMoney(v, { decimals: false })));
          }),
          min < 0 ? h("line", { className: "bt-chart__baseline", x1: padL, x2: width, y1: py(0), y2: py(0) }) : null,

          hover >= 0
            ? h("line", { className: "bt-chart__crosshair", x1: px(hover), x2: px(hover), y1: padT, y2: padT + plotH })
            : null,

          series.map(function (s, si) {
            var slot = s.slot === undefined ? si + 1 : s.slot;
            return h("g", { key: s.key || si },
              segments(s.values || []).map(function (seg, gi) {
                return seg.length === 1
                  ? h("circle", {
                      key: "p" + gi, className: "bt-chart__dot", fill: slotVar(slot),
                      cx: px(seg[0].i), cy: py(seg[0].v), r: 3
                    })
                  : h("path", {
                      key: "g" + gi, className: "bt-chart__line",
                      stroke: slotVar(slot), d: toPath(seg)
                    });
              }));
          }),

          hover >= 0
            ? series.map(function (s, si) {
                var v = (s.values || [])[hover];
                if (v === null || v === undefined || isNaN(v)) return null;
                return h("circle", {
                  key: "h" + si, className: "bt-chart__dot",
                  fill: slotVar(s.slot === undefined ? si + 1 : s.slot),
                  cx: px(hover), cy: py(v), r: 4
                });
              })
            : null,

          labels.map(function (l, i) {
            if (i % skip !== 0 && i !== n - 1) return null;
            return h("text", {
              key: "l" + i, className: "bt-chart__tick",
              x: px(i), y: height - 8,
              textAnchor: i === 0 ? "start" : i === n - 1 ? "end" : "middle"
            }, l);
          })),

        hover >= 0
          ? h("div", {
              className: "bt-tooltip bt-tooltip--rows",
              style: {
                left: (px(hover) / width * 100) + "%", top: "0px",
                transform: "translate(-50%, -105%)"
              }
            },
              h("span", { className: "bt-tooltip__heading" }, labels[hover]),
              series.map(function (s, si) {
                var v = (s.values || [])[hover];
                return h("span", { key: si, className: "bt-tooltip__row" },
                  h("span", {
                    className: "bt-tooltip__swatch",
                    style: { background: slotVar(s.slot === undefined ? si + 1 : s.slot) }
                  }),
                  h("span", { className: "bt-tooltip__label" }, s.key),
                  h("span", { className: "bt-tooltip__amount" },
                    v === null || v === undefined || isNaN(v) ? "—" : formatMoney(v)));
              }))
          : null),
      props.legend || null);
  }

  /* ---------------------------------------------------------------- export */

  global.BudgetTracker = {
    Icon: Icon,
    Menu: Menu,
    Modal: Modal,
    ConfirmDialog: ConfirmDialog,
    useConfirm: useConfirm,
    Toast: Toast,
    ToastHost: ToastHost,
    useToasts: useToasts,
    Explain: Explain,
    Field: Field,
    RadioGroup: RadioGroup,
    Combobox: Combobox,
    DatePicker: DatePicker,
    FileDropzone: FileDropzone,
    LoadMore: LoadMore,
    Section: Section,
    Sections: Sections,
    ListFrame: ListFrame,
    LineChart: LineChart,
    Portal: Portal,
    formatDate: formatDateNL,
    toISODate: toISODate,
    parseISODate: parseISODate,
    Button: Button,
    IconButton: IconButton,
    SegmentedControl: SegmentedControl,
    TextField: TextField,
    AmountInput: AmountInput,
    Select: Select,
    Checkbox: Checkbox,
    Switch: Switch,
    Amount: Amount,
    CategoryChip: CategoryChip,
    Badge: Badge,
    ProgressMeter: ProgressMeter,
    TransactionRow: TransactionRow,
    DayDivider: DayDivider,
    BudgetCard: BudgetCard,
    AccountCard: AccountCard,
    StatTile: StatTile,
    DataTable: DataTable,
    BarChart: BarChart,
    DonutChart: DonutChart,
    Sparkline: Sparkline,
    ChartLegend: ChartLegend,
    Banner: Banner,
    EmptyState: EmptyState,
    Skeleton: Skeleton,
    TopBar: TopBar,
    BottomNav: BottomNav,
    SideNav: SideNav,
    Tabs: Tabs,
    Sheet: Sheet,
    formatMoney: formatMoney,
    formatPercent: formatPercent,
    meterState: meterState
  };
})(typeof window !== "undefined" ? window : this);
