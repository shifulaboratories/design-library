/**
 * design.md and design.css: the library for agents that can't use its tools. One file says how the company
 * designs, the other holds its look as a short list of classes, so pages are built from names and nobody
 * makes up sizes and spacing again.
 */
import type { Remote } from "./git";
import { plain } from "./rules";
import { fontLink, installCommand } from "./serve";
import { block, fontsOf, NEUTRAL } from "./shape";
import type { Item, Settings, StyleData } from "./types";

type Entry = [name: string, what: string, css: string];

/** Everything a page may use. The first text goes in design.md, the second in design.css. */
const PARTS: Record<string, Entry[]> = {
  Layout: [
    ["ds-page", "on `<body>`. Sets colours, type and side margins. Everything inside is up to 70rem wide", `& { margin: 0; padding: 0 max(1.25rem, calc((100% - 70rem) / 2)); background: var(--background); color: var(--foreground); font: 400 1rem/1.6 var(--ds-font); -webkit-font-smoothing: antialiased; overflow-wrap: break-word; }
& *, & *::before { box-sizing: border-box; }
& :where(h1, h2, h3, h4, p, ul, ol, dl, dd, figure, table) { margin: 0; }
& :where(h1, h2, h3, h4) { font-size: 1.125rem; font-weight: 600; line-height: 1.3; text-wrap: balance; }
& :where(ul, ol) { padding-left: 1.25rem; }
& :where(li + li) { margin-top: 0.375rem; }
& :where(img, svg, video) { display: block; max-width: 100%; height: auto; }
& :where(a) { color: inherit; text-underline-offset: 0.2em; }
& :where(code) { font-family: var(--ds-font-mono); font-size: 0.9em; }
& :focus-visible { outline: 2px solid var(--ring, var(--foreground)); outline-offset: 2px; }`],
    ["ds-header", "the top line: who it is from on the left, date or links on the right", `& { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 2rem; padding: 1.5rem 0; font-size: 0.875rem; }`],
    ["ds-opening", "the first section: title, lead and the one thing that matters most", `& { display: grid; gap: 1.5rem; padding: clamp(2.5rem, 7vw, 6rem) 0 clamp(2rem, 4vw, 3.5rem); }`],
    ["ds-section", "every other section. Its children are spaced for you", `& { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.5rem; padding: clamp(2rem, 4vw, 3.5rem) 0; }`],
    ["ds-prose", "running text, kept to a width that is easy to read", `& { max-width: 42rem; }
& > * + * { margin-top: 1rem; }`],
    ["ds-split", "two columns of different things. One column on phones", `& { display: grid; gap: 2rem clamp(2rem, 5vw, 4rem); grid-template-columns: minmax(0, 1fr); align-items: start; }
@media (min-width: 48rem) { & { grid-template-columns: repeat(2, minmax(0, 1fr)); } }`],
    ["ds-grid", "equal things side by side, as many as fit", `& { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); }`],
    ["ds-row", "small things in a line, like buttons", `& { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }`],
    ["ds-footer", "the end: sources, contact, small print", `& { padding: 2rem 0 3rem; border-top: 1px solid var(--border); font-size: 0.875rem; color: var(--muted-foreground); }`],
  ],
  Type: [
    ["ds-display", "one very large line, on a slide or a landing page", `& { font-family: var(--ds-font-display); font-size: clamp(2.75rem, 8vw, 6rem); font-weight: var(--display-weight, 600); letter-spacing: var(--display-tracking, -0.03em); line-height: 1; text-wrap: balance; }`],
    ["ds-title", "the page's title, once", `& { font-family: var(--ds-font-display); font-size: clamp(2rem, 5vw, 3.5rem); font-weight: var(--display-weight, 600); letter-spacing: var(--display-tracking, -0.03em); line-height: 1.08; max-width: 22ch; text-wrap: balance; }`],
    ["ds-heading", "a section's heading", `& { font-family: var(--ds-font-display); font-size: clamp(1.375rem, 2.6vw, 1.875rem); font-weight: var(--display-weight, 600); letter-spacing: calc(var(--display-tracking, -0.03em) / 2); line-height: 1.2; max-width: 32ch; text-wrap: balance; }`],
    ["ds-lead", "the sentence under a title", `& { font-size: clamp(1.0625rem, 1.6vw, 1.25rem); line-height: 1.5; max-width: 40rem; color: var(--muted-foreground); text-wrap: pretty; }`],
    ["ds-small", "captions, sources and notes", `& { font-size: 0.875rem; line-height: 1.5; color: var(--muted-foreground); }`],
  ],
  Parts: [
    ["ds-button", "the main action, on `<a>` or `<button>`. One in each view", `& { display: inline-flex; align-items: center; justify-content: center; min-height: 2.75rem; padding: 0.5rem 1.25rem; border: 1px solid transparent; border-radius: var(--control-radius, var(--radius)); background: var(--primary); color: var(--primary-foreground); font: 500 0.9375rem/1.2 var(--ds-font); text-decoration: none; cursor: pointer; }
&:hover { background: color-mix(in oklab, var(--primary) 88%, var(--background)); }`],
    ["ds-quiet", "with `ds-button`, for every other action", `& { background: transparent; border-color: var(--border); color: var(--foreground); }
&:hover { background: var(--muted); }`],
    ["ds-card", "one thing that stands on its own. Never inside another card", `& { padding: 1.25rem; border: 1px solid var(--border); border-radius: var(--radius); background: var(--card); color: var(--card-foreground); }
& > * + * { margin-top: 0.75rem; }`],
    ["ds-note", "something the reader must not miss", `& { padding: 1rem 1.25rem; border-radius: var(--radius); background: var(--muted); }`],
    ["ds-stats", "on `<dl>`: two to four numbers that belong together, each a `<div>` with `<dt>` and `<dd>`", `& { display: grid; gap: 1.5rem 2rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); }
& dt { font-size: 0.875rem; color: var(--muted-foreground); }
& dd { font-family: var(--ds-font-display); font-size: clamp(1.75rem, 3vw, 2.25rem); font-weight: var(--display-weight, 600); letter-spacing: -0.02em; line-height: 1.2; font-variant-numeric: tabular-nums; }`],
    ["ds-scroll", "around a table or chart that may be wider than a phone. Give it `tabindex=\"0\"` and a label", `& { overflow-x: auto; }
& :is(th, td):not(.ds-number) { min-width: 8.5rem; }`],
    ["ds-table", "on `<table>`. Always the full width", `& { width: 100%; border-collapse: collapse; font-size: 0.9375rem; line-height: 1.45; }
& caption { padding-bottom: 0.75rem; text-align: left; color: var(--muted-foreground); font-size: 0.875rem; }
& :is(th, td) { padding: 0.75rem 1.5rem 0.75rem 0; border-bottom: 1px solid var(--border); text-align: left; vertical-align: baseline; font-weight: 400; }
& :is(th, td):last-child { padding-right: 0; }
& thead th { color: var(--muted-foreground); font-size: 0.875rem; vertical-align: bottom; }
& :is(tbody th, tfoot *) { font-weight: 500; }`],
    ["ds-number", "on every `<th>` and `<td>` in a column of numbers", `& { font-variant-numeric: tabular-nums; }
.ds-table &.ds-number { text-align: right; white-space: nowrap; }`],
    ["ds-bars", "on `<ul>`: a bar chart in rows. Each `<li>` holds a name, `<i style=\"--value: 62\">` (0 to 100, one scale for all) and the figure", `& { display: grid; grid-template-columns: fit-content(40%) minmax(4rem, 1fr) auto; gap: 0.75rem 1rem; padding: 0; list-style: none; font-size: 0.9375rem; }
& li { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; margin: 0; }
& i { height: 1.25rem; width: calc(var(--value) * 1%); background: color-mix(in oklab, var(--foreground) 28%, var(--background)); }
& li > :last-child { text-align: right; font-variant-numeric: tabular-nums; }`],
    ["ds-strong", "on the one bar or table row the page is about", `&:is(li) { font-weight: 600; }
&:is(li) i { background: var(--primary); }
.ds-table &:is(tr) > * { background: var(--muted); font-weight: 600; }
.ds-table:has(&) :is(th, td):first-child { padding-left: 0.75rem; }
.ds-table:has(&) :is(th, td):last-child { padding-right: 0.75rem; }`],
    ["ds-field", "on `<label>`: its words, then an input or select", `& { display: grid; gap: 0.375rem; font-size: 0.875rem; font-weight: 500; }
& :is(input, select, textarea) { width: 100%; min-height: 2.75rem; padding: 0.5rem 0.75rem; border: 1px solid color-mix(in oklab, var(--foreground) 48%, var(--background)); border-radius: min(var(--control-radius, var(--radius)), 0.75rem); background: var(--card); color: var(--card-foreground); font: 400 1rem/1.4 var(--ds-font); }`],
    ["ds-good", "a change for the better. Say it in words or with a sign too", `& { color: var(--success, #15803d); }`],
    ["ds-bad", "a change for the worse", `& { color: var(--destructive); }`],
    ["ds-slide", "one slide of a deck, 16 to 9. Its text grows with it", `& { display: grid; align-content: space-between; gap: 4cqw; container-type: inline-size; aspect-ratio: 16 / 9; margin: 1.25rem 0; padding: 5%; border: 1px solid var(--border); font-size: clamp(0.75rem, 2vw, 1.5rem); break-after: page; }
& :is(.ds-display, .ds-title) { font-size: 7cqw; }
& .ds-lead { font-size: 2.6cqw; max-width: 60cqw; }`],
  ],
};
export const CLASSES = new Set(Object.values(PARTS).flat().map(([name]) => name));

const COLOURS = ["background", "card", "muted", "foreground", "muted-foreground", "border", "primary", "primary-foreground", "success", "warning", "destructive"];
const made = "Made by library.mjs from the rest of the library. Your edits here would be lost: change the style, the guides or the rules instead.";

/** A style with every name the classes need, whichever site it came from. */
function full(style: StyleData | null): { light: Record<string, string>; dark: Record<string, string> | null } {
  const { light = {}, dark, theme = {} } = style?.cssVars ?? {};
  // Without its own two basic colours a style can't be drawn, so the plain ones stand in for all of them.
  const day = light.background && light.foreground ? { ...NEUTRAL.light, ...light } : { ...light, ...NEUTRAL.light };
  const font = (key: string, otherwise: string) => {
    const own = light[key] ?? theme[key];
    return own && own.replace(/\s/g, "") !== `var(--${key})` ? own : otherwise;
  };
  const sans = font("font-sans", "system-ui, sans-serif");
  return { light: { ...day, "ds-font": sans, "ds-font-display": font("font-display", font("font-heading", "var(--ds-font)")), "ds-font-mono": font("font-mono", "ui-monospace, Menlo, Consolas, monospace") }, dark: dark && Object.keys(dark).length ? dark : null };
}

/** Turns "& dt { }" into ".ds-stats dt { }". */
const named = (name: string, css: string) => css.replaceAll(`&.${name}`, `.${name}`).replaceAll("&", `.${name}`);

export function designCss(settings: Settings, style: Item<"style"> | null): string {
  const { light, dark } = full(style?.data ?? null);
  const fonts = style && fontLink(fontsOf(style.data));
  return [
    `/* ${settings.name.replace(/\*\//g, "")}: the look of pages made outside a project. design.md says how to use it. ${made} */`,
    fonts ? `@import url("${fonts}");` : "",
    block(":root", light),
    dark ? block(".dark", dark) : "",
    "@media (prefers-reduced-motion: reduce) { .ds-page * { animation: none !important; transition: none !important; } }",
    "@media print { .ds-page { padding: 0; } .ds-section { break-inside: avoid; } }",
    ...Object.entries(PARTS).map(([title, parts]) => `/* ${title} */\n${parts.map(([name, , css]) => named(name, css)).join("\n")}`),
  ]
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");
}

/** Moves headings down, so a guide sits under its own title. */
function under(text: string, by: number) {
  let code = false;
  return text
    .trim()
    .split("\n")
    .map((l) => (/^\s*```/.test(l) ? ((code = !code), l) : code ? l : l.replace(/^#{1,5}(?=\s)/, (h) => "#".repeat(Math.min(6, h.length + by)))))
    .join("\n");
}

const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Usage in June</title>
    <link rel="stylesheet" href="design.css">
  </head>
  <body class="ds-page">
    <header class="ds-header"><strong>NAME</strong><time datetime="2026-07-01">1 July 2026</time></header>
    <main>
      <section class="ds-opening">
        <h1 class="ds-title">June used 18% less storage than May</h1>
        <p class="ds-lead">Two old backups were removed. Nothing else changed.</p>
      </section>
      <section class="ds-section">
        <h2 class="ds-heading">Backups were the largest part</h2>
        <ul class="ds-bars">
          <li class="ds-strong"><span>Backups</span><i style="--value: 100"></i><span>820 GB</span></li>
          <li><span>Uploads</span><i style="--value: 38"></i><span>310 GB</span></li>
        </ul>
      </section>
    </main>
  </body>
</html>`;

export const pageHelp = (settings: Settings) =>
  [
    "Build it as HTML from the classes below, and add as little CSS of your own as you can. Don't read design.css: everything in it that you can use is listed here.",
    Object.entries(PARTS)
      .map(([title, parts]) => `**${title}**\n${parts.map(([name, what]) => `- \`${name}\`: ${what}.`).join("\n")}`)
      .join("\n\n"),
    `Colours, for the little CSS you do write: ${COLOURS.map((c) => `\`var(--${c})\``).join(", ")}. Never use a \`ds-\` name that isn't in this list, a colour written as a number, or a font size of your own.`,
    `\`\`\`html\n${PAGE.replace("NAME", settings.name.replace(/[<&]/g, ""))}\n\`\`\``,
  ].join("\n\n");

export function designMd(settings: Settings, items: Item[], style: Item<"style"> | null, remote: Remote | null): string {
  const { name } = settings;
  const { light, dark } = full(style?.data ?? null);
  const guides = items.filter((i): i is Item<"guide"> => i.kind === "guide" && !!i.always);
  const components = items.filter((i) => i.kind === "component" && !i.helper);
  const command = components.length ? installCommand(remote, ["name"]) : null;
  const real = (vars: Record<string, string>, v = "", deep = 0): string => (deep > 5 ? v : v.replace(/var\(--([\w-]+)\)/g, (all, k: string) => (vars[k] ? real(vars, vars[k], deep + 1) : all)));
  const night = { ...light, ...dark };
  const rows = COLOURS.filter((c) => light[c]).map((c) => `| ${c} | \`${real(light, light[c])}\` |${dark ? ` \`${real(night, night[c])}\` |` : ""}`);
  const fonts = style ? fontsOf(style.data) : [];
  return `${[
    `---\nname: ${settings.slug}-design\ndescription: ${JSON.stringify(`How ${name} designs. Read it before making or changing any page, screen, report, proposal, deck or graphic for ${name}.`)}\n---`,
    `<!-- ${made} -->`,
    `# Design for ${name}`,
    `This is how ${name} designs, in one file. Follow it over your own habits. What the person asks for comes first, then the facts they gave you, then this. Never change or invent a number, name or quote to make a page look better.`,
    `If you have the tools of the design library called "${settings.slug}", call \`start_building\` and use those. They know more than this file.`,
    style ? `## The style: ${style.title}\n\n${[style.description, style.data.rules && under(plain(style.data.rules), 1)].filter(Boolean).join("\n\n")}` : "",
    ...guides.map((g) => `## ${g.title}\n\n${under(plain(g.data.content), 1)}`),
    `## A page on its own\n\nFor a report, proposal, deck or any page outside an existing project.\n\n\`design.css\` sits next to this file, at the same address or in the same folder. Copy it beside your page or link to it. If the page has to be one file, put all of design.css into a \`<style>\` with a command, still without reading it. If you can't get it, use the values at the end.\n\n${pageHelp(settings)}`,
    components.length
      ? `## In a React project\n\nUse these components before writing your own.${command ? ` Install one with \`${command}\`.` : " Their code is in the library's `components` folder."}\n\n${components.length > 60 ? components.map((c) => c.name).join(", ") : components.map((c) => `- \`${c.name}\`: ${(c.when || c.description || c.title).replace(/\s+/g, " ")}`).join("\n")}\n\nFor Tailwind, these colours are written as CSS variables in \`styles/${style?.name ?? "<name>"}/style.json\`, and the components read colours by name, like \`bg-primary\`.`
      : "",
    `## Values\n\n| Colour | Light |${dark ? " Dark |" : ""}\n| --- | --- |${dark ? " --- |" : ""}\n${rows.join("\n")}\n\n- Corners: \`${real(light, light.radius)}\`\n- Text: \`${real(light, light["ds-font"])}\`\n- Headings: \`${real(light, light["ds-font-display"])}\`${fonts.length ? `\n- Load from Google Fonts: ${fonts.join(", ")}` : ""}${dark ? '\n- For the dark colours, put `class="dark"` on `<html>`.' : ""}`,
    `## Before you hand it over\n\n1. Look at it at 1440 and 390 pixels wide. Nothing is cut off, squeezed or scrolling sideways.\n2. Squint. What stands out first is what the reader came for.\n3. Go through the rules above one by one and fix what breaks them. Rebuild the part instead of hiding the problem.\n4. Compare every number and name with what you were given.`,
  ]
    .filter(Boolean)
    .join("\n\n")}\n`;
}

