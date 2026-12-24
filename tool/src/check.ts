/** Reads code an agent wrote and points out where it leaves the company's style. Plain rules, no model. */
import { CLASSES } from "./design";
import type { Rule } from "./rules";
import { colourNames, libName, localImports } from "./shape";
import type { Meta, StyleData } from "./types";

export type Finding = { line: number; problem: string; fix: string };

const PALETTE = /\b(?:bg|text|border|ring|fill|stroke|from|via|to|outline|divide|decoration|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const SIZES = /\b(?:text|rounded|font)-\[[^\]]+\]/g;
/** Colour names that only mean something once a style defines them. */
const NAMED =
  "background foreground card card-foreground popover popover-foreground primary primary-foreground secondary secondary-foreground muted muted-foreground accent accent-foreground destructive destructive-foreground border input ring surface surface-2 success warning danger".split(" ");
const USED = new RegExp(`\\b(?:bg|text|border|ring|fill|stroke|from|via|to|outline|divide|decoration|caret|accent)-(${[...NAMED].sort((a, b) => b.length - a.length).join("|")})(?![\\w-])`, "g");
/** Plain elements that a library usually has its own version of. */
const ELEMENTS: Record<string, string[]> = { button: ["button"], input: ["input", "text-field"], select: ["select"], textarea: ["textarea"], dialog: ["dialog"], table: ["table", "data-grid"] };

/** Colour names the code uses that the style doesn't have, so they would draw as nothing. */
export function missingColours(code: string, style: StyleData): string[] {
  const has = colourNames(style.cssVars);
  if (!has.size) return [];
  return [...new Set([...code.matchAll(USED)].map((m) => m[1]))].filter((n) => !has.has(n)).sort();
}

export function checkCode(code: string, style: StyleData | null, items: Pick<Meta, "name" | "kind">[], rules: Rule[] = []): Finding[] {
  const out: Finding[] = [];
  const names = new Set(items.filter((i) => i.kind === "component").map((i) => i.name));
  const has = style ? colourNames(style.cssVars) : new Set<string>();
  const add = (line: number, problem: string, fix: string) => out.push({ line, problem, fix });

  /** A page made with design.css, which has no components to use. */
  const page = /\bds-page\b/.test(code);

  code.split("\n").forEach((text, i) => {
    const line = i + 1;
    if (/^\s*(\/\/|\*[\s/]|\/\*|<!--)/.test(text)) return;
    for (const r of rules) if (r.find.test(text.slice(0, 2000))) add(line, `This breaks a rule in "${r.from}": ${r.rule}`, "Rewrite it so the rule holds.");
    for (const m of new Set(text.match(PALETTE))) add(line, `${m} is a Tailwind colour, not one of the company's.`, "Use a colour from the style, like bg-primary.");
    if (!/href=|url\(#|xlinkHref/.test(text)) for (const m of new Set(text.match(HEX))) add(line, `${m} is written straight into the code.`, "Use a colour from the style, so it follows when the brand changes.");
    for (const m of new Set(text.match(SIZES))) add(line, `${m} is a one-off value.`, "Use a size, corner or font from the style.");
    if (has.size) for (const n of new Set([...text.matchAll(USED)].map((m) => m[1]))) if (!has.has(n)) add(line, `"${n}" isn't a colour in this style, so it draws as nothing.`, `The style has ${[...has].slice(0, 12).join(", ")}.`);
    if (page) {
      for (const [, value] of text.matchAll(/\bclass="([^"]*)"/g)) for (const n of value.split(/\s+/)) if (n.startsWith("ds-") && !CLASSES.has(n)) add(line, `${n} isn't in design.css, so it does nothing.`, "Use one of the classes in the list.");
      if (/\bfont-(size|family)\s*:/.test(text)) add(line, "This page sets its own type.", "Use ds-title, ds-heading, ds-lead or ds-small.");
    }
    if (!page) for (const [, tag] of text.matchAll(/<(button|input|select|textarea|dialog|table)\b/g)) {
      const own = ELEMENTS[tag].find((n) => names.has(n));
      if (own) add(line, `A plain <${tag}>, though the library has "${own}".`, `Get it with get_item and use that.`);
    }
    for (const [, path] of localImports(text).matchAll(/from\s+["']@\/components\/ui\/([^"']+)["']/g))
      if (!names.has(libName(path))) add(line, `${path} isn't in the library.`, "Use find to look for one that is, or add it with add_component.");
  });
  return out;
}
