/** How the library hands things out: the shadcn index, stylesheets, and what the gallery and its previews need. */
import type { Remote } from "./git";
import { plain } from "./rules";
import { fileNames, fontsOf, NEUTRAL, toCss } from "./shape";
import type { Library } from "./store";
import type { Draft, File, Item, Settings } from "./types";

export const CN = `import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`;

/** Code that came from somewhere else says so at the top. */
export function credited(item: Draft<"component">): File[] {
  if (!item.source) return item.data.files;
  const line = `// From ${item.source.replace(/\s+/g, " ")}${item.license ? ` (${item.license.replace(/\s+/g, " ")})` : " (licence not checked)"}\n`;
  return item.data.files.map((f) => (/\.(tsx?|jsx?)$/.test(f.path) ? { ...f, content: line + f.content.replace(/^\/\/ From \S+ \([^\n]*\)\n/, "") } : f));
}

/** The shadcn command reads components straight from GitHub, private repositories included. */
export const installCommand = (remote: Remote | null, names: string[]) =>
  remote?.host === "github.com" ? `npx shadcn@latest add ${names.map((n) => `${remote.owner}/${remote.repo}/${n}`).join(" ")}` : null;

const needsCn = (files: File[]) => files.some((f) => /["']@\/lib\/utils["']/.test(f.content));

/** registry.json, which tells the shadcn command what is here and where. */
export function registry(items: Item[], s: Settings, remote: Remote | null): string {
  const ref = (n: string) => (remote ? `${remote.owner}/${remote.repo}/${n}` : n);
  const list = [...items]
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((i): object[] => {
      const base = { name: i.name, title: i.title, description: i.description || undefined };
      if (i.kind === "style") return [{ ...base, type: "registry:theme", cssVars: i.data.cssVars, css: i.data.css }];
      if (i.kind !== "component") return [];
      const { data } = i;
      const names = fileNames(data.files);
      return [
        {
          ...base,
          type: data.type,
          dependencies: data.npm.length ? data.npm : undefined,
          registryDependencies: [...(needsCn(data.files) ? ["utils"] : []), ...data.uses.map(ref)],
          files: data.files.map((f, n) => ({ path: `components/${i.name}/${names[n]}`, type: f.type, target: f.path })),
          cssVars: data.cssVars,
          css: data.css,
        },
      ];
    });
  return `${JSON.stringify({ $schema: "https://ui.shadcn.com/schema/registry.json", name: s.slug, homepage: remote ? `https://${remote.host}/${remote.owner}/${remote.repo}` : "https://github.com", items: list }, null, 2)}\n`;
}

export const fontLink = (fonts: string[]) =>
  fonts.length ? `https://fonts.googleapis.com/css2?${fonts.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&")}&display=swap` : null;

export function styleText(style: Item<"style">): string {
  const fonts = fontsOf(style.data);
  return [
    `# Style: ${style.title} (${style.name})`,
    style.description,
    fonts.length ? `Fonts: ${fonts.join(", ")}. Load them with next/font/google, or with <link rel="stylesheet" href="${fontLink(fonts)}">.` : "",
    style.data.rules ? `\n## How to use it\n${plain(style.data.rules)}` : "",
    `\n## Add to the global stylesheet, after @import "tailwindcss";\n\`\`\`css\n${toCss(style.data.cssVars, style.data.css)}\n\`\`\``,
  ]
    .filter(Boolean)
    .join("\n");
}

/* ---------- For the gallery ---------- */

const styleOf = (s: Item<"style">) => ({
  name: s.name,
  title: s.title,
  description: s.description,
  light: s.data.cssVars.light ?? {},
  dark: s.data.cssVars.dark ?? {},
  theme: s.data.cssVars.theme ?? {},
  css: toCss(s.data.cssVars, s.data.css),
  fonts: fontLink(fontsOf(s.data)),
});

/** Everything the gallery shows before anything is opened. `publicly` leaves out what may not be passed on. */
export function catalogue(library: Library, publicly = false) {
  const { settings, git } = library;
  const shown = library.list().filter((i) => !i.helper && (!publicly || i.shareable));
  const page = git.remote && `https://${git.remote.host}/${git.remote.owner}/${git.remote.repo}`;
  return {
    name: settings.name,
    ready: library.ready,
    style: library.style()?.name ?? null,
    review: settings.review,
    repo: page,
    neutral: { css: toCss(NEUTRAL), light: NEUTRAL.light ?? {}, dark: NEUTRAL.dark ?? {}, theme: NEUTRAL.theme ?? {} },
    styles: library.list("style").filter((i) => !publicly || i.shareable).map((s) => styleOf(s as Item<"style">)),
    items: shown.map((i) => ({
      name: i.name,
      kind: i.kind,
      title: i.title,
      description: i.description,
      tags: i.tags,
      when: i.when,
      always: i.always,
      type: i.kind === "component" ? i.data.type : undefined,
      words: i.kind === "skill" || i.kind === "guide" ? plain(i.data.content).replace(/^#.*$/gm, "").replace(/[*_`#>]|^\s*[-\d]+[.)]?\s/gm, "").trim().slice(0, 260) : undefined,
    })),
  };
}

/** One item in full, with all a preview needs apart from the style. */
export function detail(library: Library, name: string) {
  const item = library.get(name);
  const base = { name, kind: item.kind, title: item.title, description: item.description, tags: item.tags, when: item.when, source: item.source, license: item.license, shareable: item.shareable, usedBy: library.usedBy(name) };
  if (item.kind === "style") return { ...base, rules: item.data.rules ?? "", css: toCss(item.data.cssVars, item.data.css) };
  if (item.kind !== "component") return { ...base, always: item.always, content: item.data.content, files: "files" in item.data ? (item.data.files ?? []) : [] };
  const parts = library.withParts([name]);
  // An example may use parts of the library that the component itself doesn't.
  const shown = (item.data.example?.match(/@\/components\/ui\/([\w-]+)/g) ?? []).map((m) => m.split("/").at(-1)!).filter((n) => !parts.some((p) => p.name === n));
  const extra = shown.length ? library.withParts(shown).filter((e) => !parts.includes(e)) : [];
  return {
    ...base,
    uses: item.data.uses,
    npm: [...new Set(parts.flatMap((p) => p.data.npm))],
    install: installCommand(library.git.remote, [name]),
    files: item.data.files.map(({ path, content }) => ({ path, content })),
    example: item.data.example ?? null,
    preview: {
      files: [...extra, ...parts].flatMap((p) => p.data.files.map(({ path, content }) => ({ path, content }))),
      entry: item.data.files[0]?.path,
      example: item.data.example ?? null,
      css: parts.map((p) => toCss(p.data.cssVars, p.data.css)).filter(Boolean).join("\n\n"),
    },
  };
}
