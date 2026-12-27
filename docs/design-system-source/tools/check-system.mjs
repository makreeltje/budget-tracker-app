#!/usr/bin/env node
/**
 * Budget Tracker — system self-check.
 *
 *   node tools/check-system.mjs            # from the root of the system
 *   node tools/check-system.mjs --keep     # leave the built pages in .check/
 *
 * Three things go wrong in a design system without anyone noticing, and all
 * three are silent in a screenshot review:
 *
 *   1. A component writes a class the stylesheet does not define. It renders
 *      with no styling at all — a badge with no colour, a selected tab that
 *      looks unselected. This is the check that matters most.
 *   2. A component references a CSS custom property no one declares, so the
 *      value falls back to nothing.
 *   3. A preview throws, and the card quietly renders empty.
 *
 * It compiles tokens.css the same way the design-system page does, builds one
 * page per component per theme, renders them, and asserts all three.
 *
 * Needs playwright (`npm i -D playwright`) and React 18 — from node_modules if
 * present, otherwise from the CDN.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, rmSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const OUT = path.join(ROOT, ".check");
const KEEP = process.argv.includes("--keep");
const p = (...a) => path.join(ROOT, ...a);

/* ---------------------------------------------------------- tokens.css ---- */
/* The page generates this file; it is the full realisation of tokens.json.
   bundle.css deliberately consumes only a subset — layout tokens like space-6
   and the bp-* breakpoints are for application code. */
export function compileTokens(tokens) {
  const themes = tokens.color.themes.map((t) => t.id);
  const first = themes[0];
  const esc = (n) => n.replace(/\./g, "\\.");
  const val = (v, th) => (typeof v === "string" ? v : v[th] ?? v[first]);
  let css = "";
  for (const f of tokens.type.fonts || []) {
    css += `@font-face{font-family:"${f.family}";src:url("${f.file}") format("woff2");` +
      `font-weight:${f.weight};font-style:${f.style || "normal"};font-display:swap}\n`;
  }
  const themed = [...tokens.color.tokens, ...(tokens.shadow ? tokens.shadow.tokens : [])];
  const block = (th) => themed.map((t) => `--${esc(t.name)}:${val(t.value, th)};`).join("\n");
  css += `:root,[data-theme="${first}"]{\n${block(first)}\n}\n`;
  for (const th of themes.slice(1)) css += `[data-theme="${th}"]{\n${block(th)}\n}\n`;
  const plain = [];
  for (const [fam, body] of Object.entries(tokens)) {
    if (["name", "version", "color", "type", "shadow"].includes(fam)) continue;
    if (body && Array.isArray(body.tokens)) for (const t of body.tokens) plain.push(`--${esc(t.name)}:${t.value};`);
  }
  for (const [k, v] of Object.entries(tokens.type.families || {})) plain.push(`--font-${k}:${v};`);
  css += `:root{\n${plain.join("\n")}\n}\n`;
  for (const g of tokens.type.groups || []) {
    for (const s of g.styles) {
      css += `.${esc(s.name)}{font-family:var(--font-${s.family || g.family});font-size:${s.fontSize};` +
        (s.lineHeight ? `line-height:${s.lineHeight};` : "") +
        (s.fontWeight ? `font-weight:${s.fontWeight};` : "") +
        (s.letterSpacing ? `letter-spacing:${s.letterSpacing};` : "") + "}\n";
    }
  }
  return css;
}

if (process.argv[1] && process.argv[1].endsWith("check-system.mjs")) {
  const tokens = JSON.parse(readFileSync(p("tokens.json"), "utf8"));
  const bundleCss = readFileSync(p("components", "bundle.css"), "utf8");
  const tokensCss = compileTokens(tokens);

  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, "tokens.css"), tokensCss);
  copyFileSync(p("components", "bundle.css"), path.join(OUT, "bundle.css"));
  copyFileSync(p("components", "bundle.js"), path.join(OUT, "bundle.js"));
  mkdirSync(path.join(OUT, "fonts"), { recursive: true });
  for (const f of readdirSync(p("fonts"))) copyFileSync(p("fonts", f), path.join(OUT, "fonts", f));

  /* React: local if installed, CDN otherwise */
  let reactTags = "";
  const local = ["react/umd/react.production.min.js", "react-dom/umd/react-dom.production.min.js"];
  const haveLocal = local.every((f) => existsSync(path.join(ROOT, "node_modules", f)));
  if (haveLocal) {
    for (const f of local) {
      const base = path.basename(f);
      copyFileSync(path.join(ROOT, "node_modules", f), path.join(OUT, base));
      reactTags += `<script src="${base}"></script>`;
    }
  } else {
    reactTags =
      '<script src="https://cdn.jsdelivr.net/npm/react@18/umd/react.production.min.js"></script>' +
      '<script src="https://cdn.jsdelivr.net/npm/react-dom@18/umd/react-dom.production.min.js"></script>';
  }

  /* ------------------------------------------------- what the CSS defines --- */
  const defined = new Set();
  for (const m of bundleCss.matchAll(/\.(bt-[A-Za-z0-9_-]+)/g)) defined.add(m[1]);
  const declared = new Set();
  for (const m of (tokensCss + bundleCss).matchAll(/(--[A-Za-z0-9_\\.-]+)\s*:/g)) declared.add(m[1].replace(/\\/g, ""));

  /* ---------------------------------------------------------- build pages --- */
  const comps = readdirSync(p("components"), { withFileTypes: true })
    .filter((d) => d.isDirectory()).map((d) => d.name).sort();
  const pages = [];
  for (const name of comps) {
    const src = readFileSync(p("components", name, "preview.html"), "utf8");
    const nl = src.indexOf("\n");
    const marker = src.slice(0, nl);
    if (!/^\s*<!--\s*@dsCard\b/.test(marker)) console.log(`  marker missing on ${name}/preview.html`);
    const height = Number((/height=(\d+)/.exec(marker) || [])[1]) || 200;
    const body = src.slice(nl + 1);
    for (const theme of ["light", "dark"]) {
      const file = `${name}.${theme}.html`;
      writeFileSync(path.join(OUT, file),
`<!DOCTYPE html><html data-theme="${theme}"><head><meta charset="utf-8">
<link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="bundle.css">
${reactTags}<script src="bundle.js"></script>
<style>html,body{margin:0;min-height:${height}px}</style></head><body>${body}</body></html>`);
      pages.push({ name, theme, file, height });
    }
  }

  const { chromium } = await import("playwright");
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}
  );

  const problems = [];
  const seenClasses = new Set();
  for (const page of pages) {
    const tab = await browser.newPage({ viewport: { width: 960, height: Math.max(page.height, 240) } });
    const msgs = [];
    tab.on("console", (m) => { if (m.type() === "error") msgs.push("console: " + m.text()); });
    tab.on("pageerror", (e) => msgs.push("threw: " + e.message));
    await tab.goto("file://" + path.join(OUT, page.file), { waitUntil: "load" });
    await tab.waitForTimeout(200);

    const found = await tab.evaluate(() => {
      const classes = new Set();
      document.querySelectorAll("*").forEach((el) => {
        /* SVG className is an SVGAnimatedString, so read the attribute */
        const raw = el.getAttribute && el.getAttribute("class");
        if (raw) String(raw).split(/\s+/).forEach((c) => { if (c.startsWith("bt-")) classes.add(c); });
      });
      const root = document.getElementById("root") || document.querySelector("body > div");
      return {
        classes: [...classes],
        nodes: root ? root.querySelectorAll("*").length : 0,
        text: root ? (root.innerText || "").trim().length : 0
      };
    });

    found.classes.forEach((c) => seenClasses.add(c));
    const undef = found.classes.filter((c) => !defined.has(c));
    if (undef.length) problems.push(`${page.name} [${page.theme}] writes undefined class: ${undef.join(", ")}`);
    if (found.nodes < 3) problems.push(`${page.name} [${page.theme}] rendered ${found.nodes} nodes — blank card`);
    if (found.text === 0 && found.nodes < 12) problems.push(`${page.name} [${page.theme}] has no text — blank card`);
    msgs.forEach((m) => problems.push(`${page.name} [${page.theme}] ${m}`));
    await tab.close();
  }
  await browser.close();

  /* --------------------------------------------------- undeclared var()s --- */
  const missingVars = new Set();
  for (const m of bundleCss.matchAll(/var\((--[A-Za-z0-9_-]+)/g)) {
    const v = m[1];
    if (!declared.has(v) && !/^--(control-h|row-h|row-gap|row-pad-x|font-)/.test(v)) missingVars.add(v);
  }
  for (const v of missingVars) problems.push(`bundle.css uses ${v}, which nothing declares`);

  const deadCss = [...defined].filter((c) => !seenClasses.has(c));

  console.log(`\nchecked ${pages.length} pages · ${comps.length} components x 2 themes`);
  console.log(`classes: ${defined.size} defined in bundle.css, ${seenClasses.size} rendered by a preview`);
  if (deadCss.length) console.log(`unexercised by any preview (${deadCss.length}): ${deadCss.join(" ")}`);
  if (!problems.length) console.log("\nno problems");
  else { console.log(`\n${problems.length} problems:`); problems.forEach((x) => console.log("  - " + x)); }

  if (!KEEP) rmSync(OUT, { recursive: true, force: true });
  process.exit(problems.length ? 1 : 0);
}
