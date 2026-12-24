/** The library's own form for components and styles: tidy file paths, working imports and plain CSS. */
import type { ComponentData, Css, CssVars, Draft, File, StyleData } from "./types";

type Base = Omit<Draft, "kind" | "data">;
type LooseFile = { path: string; type?: string; target?: string; content: string };

const FOLDERS: Record<string, string> = { "registry:ui": "components/ui", "registry:lib": "lib", "registry:hook": "hooks", "registry:component": "components", "registry:block": "components" };

/** Where a file goes in a project, whatever the registry it came from called it. */
function placed(file: LooseFile, itemType: string): File {
  const type = file.type && file.type in FOLDERS ? file.type : itemType in FOLDERS ? itemType : "registry:component";
  const clean = file.path.replace(/\\/g, "/").replace(/^[./]+/, "");
  if (/^(components|lib|hooks)\//.test(clean) && !clean.includes("..")) return { path: clean, type, content: file.content };
  return { path: `${FOLDERS[type]}/${clean.split("/").at(-1)}`, type, content: file.content };
}

/** Registries import from their own folders. Point those imports at where the files end up. */
export function localImports(code: string) {
  return code
    .replace(/(["'])@\/registry\/(?:[\w.-]+\/)*?(ui|lib|hooks)\/([\w./-]+)\1/g, (_, q: string, kind: string, rest: string) => `${q}@/${kind === "ui" ? "components/ui" : kind}/${rest}${q}`)
    .replace(/(["'])@\/registry\/(?:[\w.-]+\/)*?([\w.-]+)\1/g, "$1@/components/ui/$2$1");
}

export function componentDraft(base: Base, d: Omit<ComponentData, "files"> & { files: LooseFile[] }): Draft<"component"> {
  return {
    ...base,
    kind: "component",
    data: {
      ...d,
      files: d.files.map((f) => placed({ ...f, content: localImports(f.content) }, d.type)),
      example: d.example && localImports(d.example),
      cssVars: d.cssVars && Object.values(d.cssVars).some((v) => v && Object.keys(v).length) ? d.cssVars : undefined,
      css: d.css && Object.keys(d.css).length ? d.css : undefined,
    },
  };
}

/** The project files some code imports, by their last part, with the names it takes from each. */
export function localParts(code: string): Map<string, { path: string; names: string[] }> {
  const found = new Map<string, { path: string; names: string[] }>();
  for (const [, taken = "", path] of localImports(code).matchAll(/(?:\bimport\s+(?:type\s+)?([\w\s{},*$]+?)\s+from|\bimport\s*\(?|\bfrom)\s*["']@\/((?:components|lib|hooks)\/[^"'\s]+)["']/g)) {
    const part = found.get(libName(path)) ?? { path, names: [] };
    for (const n of taken.match(/\{([^}]*)\}/)?.[1].split(",") ?? []) {
      const name = n.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0];
      if (name) part.names.push(name);
    }
    found.set(libName(path), part);
  }
  return found;
}
/** Whether some code offers all these names to files that import it. */
export function offers(code: string, names: string[]): boolean {
  if (/\bexport\s+\*/.test(code)) return true;
  const out = new Set([...code.matchAll(/\bexport\s+(?:declare\s+)?(?:async\s+)?(?:abstract\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+([\w$]+)/g)].map((m) => m[1]));
  for (const [, inside] of code.matchAll(/\bexport\s+(?:type\s+)?\{([^}]*)\}/g)) for (const n of inside.split(",")) out.add(n.trim().replace(/^type\s+/, "").split(/\s+as\s+/).at(-1)!);
  return names.every((n) => out.has(n));
}
/** Points imports of one library component at another. */
export const redirected = (code: string, from: string, to: string) => code.replace(/(["'])(@\/(?:components|lib|hooks)\/(?:[\w.-]+\/)*)([\w.-]+)\1/g, (all, q: string, folder: string, name: string) => (libName(name) === from ? `${q}${folder}${to}${q}` : all));

/** The last part of an import or path, without its extension. Files are matched up by it. */
export const libName = (path: string) => path.split("/").at(-1)!.replace(/\.\w+$/, "");

/** A name for each file in its component's folder, with no two the same. */
export function fileNames(files: Pick<File, "path" | "file">[]): string[] {
  const used = new Set(["component.json", "example.tsx"]);
  return files.map((f) => {
    const own = (f.file ?? f.path).split("/").at(-1)!;
    let name = own;
    for (let n = 2; used.has(name); n++) name = own.replace(/(\.\w+)?$/, `-${n}$1`);
    used.add(name);
    return name;
  });
}

/* ---------- CSS ---------- */

const isColour = (v: string) => /^(#|rgb|hsl|hwb|lab|lch|oklab|oklch|color\(|color-mix\()/i.test(v.trim()) || bareHsl(v);
/** Older shadcn themes write hsl colours as "240 10% 4%". */
const bareHsl = (v: string) => /^\d+(\.\d+)?(deg)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%(\s*\/\s*[\d.]+%?)?$/.test(v.trim());

/** A name or value from another site, made unable to close the block it is written into. */
const safe = (s: string) => s.replace(/[{}<>;]/g, "").trim();
const rule = (name: string, value: string) => `  --${safe(name).replace(/^--/, "")}: ${safe(bareHsl(value) ? `hsl(${value})` : value)};`;

function nested(css: Css, indent = ""): string {
  return Object.entries(css)
    .map(([k, v]) => {
      const key = k.replace(/[{}<>;]/g, "");
      if (typeof v === "string") return v ? `${indent}${key}: ${v.replace(/[{}<>;]/g, "")};` : `${indent}${key};`;
      return Object.keys(v).length ? `${indent}${key} {\n${nested(v, `${indent}  `)}\n${indent}}` : `${indent}${key};`;
    })
    .join("\n");
}

/** The names shadcn gave to colours, which nearly every component site uses, and what each one is when a style leaves it out. */
const STANDARD: [name: string, from: string[], otherwise: string][] = [
  ["card", ["surface"], "var(--background)"],
  ["card-foreground", [], "var(--foreground)"],
  ["popover", ["card", "surface"], "var(--background)"],
  ["popover-foreground", [], "var(--foreground)"],
  ["muted", ["surface-2"], "color-mix(in oklab, var(--foreground) 6%, var(--background))"],
  ["muted-foreground", [], "color-mix(in oklab, var(--foreground) 70%, var(--background))"],
  ["secondary", ["surface-2", "muted"], "color-mix(in oklab, var(--foreground) 6%, var(--background))"],
  ["secondary-foreground", [], "var(--foreground)"],
  ["accent", ["muted", "surface-2"], "color-mix(in oklab, var(--foreground) 6%, var(--background))"],
  ["accent-foreground", [], "var(--foreground)"],
  ["border", [], "color-mix(in oklab, var(--foreground) 14%, var(--background))"],
  ["input", ["border"], "color-mix(in oklab, var(--foreground) 14%, var(--background))"],
  ["ring", ["primary"], "var(--foreground)"],
  ["destructive", ["danger"], "oklch(0.55 0.21 27)"],
  ["destructive-foreground", [], "#ffffff"],
];
/**
 * Fills in the standard colour names a style lacks, from the ones it has, so components copied from any site
 * draw in the company's colours. They point at the original, so they follow when it changes.
 */
export function completed(vars: CssVars): CssVars {
  const light = { ...vars.light };
  if (!light.background || !light.foreground) return vars;
  const theme = { ...vars.theme };
  for (const [name, from, otherwise] of STANDARD) {
    if (light[name] || (theme[`color-${name}`] ?? `var(--${name})`) !== `var(--${name})`) continue;
    const base = from.find((f) => light[f]);
    light[name] = base ? `var(--${base})` : otherwise;
    theme[`color-${name}`] = `var(--${name})`;
  }
  return { ...vars, light, theme };
}
/** What components are drawn in while a library has no style. */
export const NEUTRAL: CssVars = completed({ light: { background: "#ffffff", foreground: "#171717", primary: "#171717", "primary-foreground": "#ffffff", radius: "0.625rem" } });

/** Shifu calls its quiet text "muted". Everywhere else that is a background, and "muted-foreground" is the text. */
export const standardNames = (code: string) =>
  code.replace(/(--(?:color-)?|\b(?:text|bg|border|stroke|fill|decoration|outline|ring|divide|from|via|to|caret)-)muted\b(?!-)/g, "$1muted-foreground");

/** A rule that sets CSS variables. */
export function block(open: string, entries: Record<string, string>) {
  // A variable that names itself would be a loop.
  const lines = Object.entries(entries).filter(([k, v]) => v.replace(/\s/g, "") !== `var(--${k})`).map(([k, v]) => rule(k, v));
  return lines.length ? `${open} {\n${lines.join("\n")}\n}` : "";
}

/** Everything a project adds to its global stylesheet, after `@import "tailwindcss"`. */
export function toCss(vars: CssVars = {}, css?: Css): string {
  const light = vars.light ?? {};
  const theme: Record<string, string> = { ...vars.theme };
  // Tailwind only makes bg-primary once --color-primary exists.
  for (const [k, v] of Object.entries({ ...vars.dark, ...light })) if (isColour(v) && !theme[`color-${k}`]) theme[`color-${k}`] = `var(--${k})`;
  if (light.radius && !Object.keys(theme).some((k) => k.startsWith("radius")))
    Object.assign(theme, { "radius-sm": "calc(var(--radius) - 4px)", "radius-md": "calc(var(--radius) - 2px)", "radius-lg": "var(--radius)", "radius-xl": "calc(var(--radius) + 4px)" });
  return [block(":root", light), block(".dark", vars.dark ?? {}), block("@theme inline", theme), css ? nested(css) : ""].filter(Boolean).join("\n\n");
}

/** The colour names a style gives people: background, primary and so on. */
export function colourNames(vars: CssVars): Set<string> {
  const names = Object.keys(vars.theme ?? {}).filter((k) => k.startsWith("color-")).map((k) => k.slice(6));
  for (const [k, v] of Object.entries({ ...vars.dark, ...vars.light })) if (isColour(v)) names.push(k);
  return new Set(names);
}

/** Google Fonts used by a style, for previews and for telling agents what to load. */
export function fontsOf(style: StyleData): string[] {
  if (style.fonts?.length) return style.fonts;
  const all = Object.entries({ ...style.cssVars.theme, ...style.cssVars.light }).filter(([k]) => /font/.test(k) && !/size|weight|track|spacing/.test(k));
  const first = all.map(([, v]) => v.split(",")[0].replace(/["']/g, "").trim());
  return [...new Set(first.filter((f) => /^[A-Z][\w ]+$/.test(f) && !/^(Arial|Helvetica|Georgia|Times|Courier|Menlo|Monaco|Consolas|Segoe|SF|Geist Fallback)/.test(f)))];
}
