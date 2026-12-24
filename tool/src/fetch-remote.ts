/**
 * Turns what people copy from component sites into drafts for the library: a shadcn command, a link to
 * a component page, a registry file or a file on GitHub. Anything a shadcn registry serves will do.
 */
import type { Site } from "./extend";
import { extensions } from "./extensions";
import { completed, componentDraft, libName, localImports, localParts, offers, redirected, standardNames } from "./shape";
import { Refusal, slugify, titled, type CssVars, type Css, type Draft, type SkillData } from "./types";

type Registry = Pick<Site, "name" | "url" | "homepage">;
type Remote = {
  name?: string;
  type?: string;
  title?: string;
  description?: string;
  author?: string;
  dependencies?: string[];
  registryDependencies?: string[];
  files?: { path?: string; type?: string; target?: string; content?: string }[];
  cssVars?: CssVars;
  css?: Css;
  meta?: { tags?: unknown; useWhen?: unknown; example?: unknown; category?: unknown };
  categories?: string[];
};
export type Get = (url: string, init?: RequestInit) => Promise<Response>;
export type Cache = { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<void> };

export const SHIFU = "https://design.shifulab.com";
const SHADCN = "https://ui.shadcn.com";
/** Ones that extensions name. They work even when shadcn's public list can't be read. */
const known = (): Site[] => extensions.flatMap((e) => e.sites ?? []);

const PERMISSIVE = new Set(["MIT", "MIT-0", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD", "CC0-1.0", "Unlicense"]);

const BYTES_MAX = 2_000_000;
/** Enough for a big page section, and a stop for a registry that points in circles. */
const FETCHES_MAX = 120;

export type Fetched = { drafts: Draft[]; reused: string[]; notes: string[] };

export class Fetcher {
  private left = FETCHES_MAX;
  private registries?: Registry[];
  private items = new Map<string, Promise<Remote>>();

  constructor(
    private get: Get,
    private cache?: Cache,
  ) {}

  /* ---------- Reading other sites ---------- */

  private async text(url: string, accept = "application/json"): Promise<string> {
    if (!/^https:\/\//.test(url)) throw new Refusal(`${url} isn't an https link.`);
    if (this.left-- <= 0) throw new Refusal("That needs too many files at once. Add fewer components at a time.");
    let res: Response;
    try {
      res = await this.get(url, { headers: { accept, "user-agent": "design-library" }, signal: AbortSignal.timeout(12_000) });
    } catch {
      throw new Refusal(`${new URL(url).host} didn't answer. Paste the component's code instead.`);
    }
    if (res.status === 401 || res.status === 402 || res.status === 403)
      throw new Refusal(`${new URL(url).host} only gives that one to signed-in or paying members. If your licence lets you keep it here, paste its code instead.`);
    if (!res.ok) throw new Refusal(`${url} answered ${res.status}, so there is nothing to add.`, 404);
    if (Number(res.headers.get("content-length") ?? 0) > BYTES_MAX) throw new Refusal(`${url} is too big.`);
    const text = await res.text();
    if (text.length > BYTES_MAX) throw new Refusal(`${url} is too big.`);
    return text;
  }

  private json(url: string): Promise<Remote> {
    let item = this.items.get(url);
    if (!item) {
      item = this.text(url).then((text) => {
        try {
          const value = JSON.parse(text);
          if (value && typeof value === "object" && !Array.isArray(value)) return value as Remote;
        } catch {}
        throw new Refusal(`${url} isn't a component file. Paste the component's code instead.`);
      });
      this.items.set(url, item);
    }
    return item;
  }

  /** shadcn's public list of registries: what @magicui and the others stand for. */
  private async directory(): Promise<Registry[]> {
    if (this.registries) return this.registries;
    const key = "registries";
    let list: Registry[] = [];
    try {
      const saved = await this.cache?.get(key);
      if (saved) list = JSON.parse(saved);
      else {
        const all = JSON.parse(await this.text(`${SHADCN}/r/registries.json`)) as Registry[];
        list = all.filter((r) => r.name && r.url && r.homepage).map(({ name, url, homepage }) => ({ name, url, homepage }));
        await this.cache?.put(key, JSON.stringify(list));
      }
    } catch {
      // The ones we know still work.
    }
    return (this.registries = [...known(), ...list.filter((r) => !known().some((k) => k.name === r.name))]);
  }

  private async registry(name: string): Promise<Registry> {
    const found = known().find((r) => r.name === name) ?? (await this.directory()).find((r) => r.name === name);
    if (!found) throw new Refusal(`I don't know a component site called ${name}. Send the link to the component instead.`, 404);
    return found;
  }

  /** The address of the registry file behind a link, a command's argument or a name like @magicui/marquee. */
  async locate(ref: string): Promise<string> {
    const named = ref.match(/^(@[\w-]+)\/([\w./-]+)$/);
    if (named) return (await this.registry(named[1])).url.replace("{name}", named[2]);
    if (!/^https?:\/\//.test(ref)) throw new Refusal(`I can't tell where "${ref}" is from. Send its link, its install command, or a name like @shifu/button.`);
    const url = new URL(ref);
    url.protocol = "https:";
    url.hash = "";
    if (url.pathname.endsWith(".json")) return url.href;
    // A page about a component. Its last part is nearly always the component's name.
    const host = bare(url.host);
    const slug = url.pathname.split("/").filter(Boolean).at(-1);
    const site = known().find((r) => bare(new URL(r.homepage).host) === host) ?? (await this.directory()).find((r) => hostOf(r.homepage) === host || hostOf(r.url) === host);
    if (site && slug) {
      const guess = site.url.replace("{name}", slug);
      try {
        await this.json(guess);
        return guess;
      } catch (e) {
        if (!(e instanceof Refusal)) throw e;
        const found = await this.onPage(url.href, site);
        if (!found) throw e;
        return found;
      }
    }
    const found = await this.onPage(url.href);
    if (!found) throw new Refusal(`I can't find a component file behind ${ref}. Send the install command from that page, or paste the code.`, 404);
    return found;
  }

  /** Reads a component's page for its install command. */
  private async onPage(page: string, site?: Registry): Promise<string | null> {
    let html: string;
    try {
      html = (await this.text(page, "text/html")).replace(/\\u002[fF]|\\\//g, "/").replace(/<[^>]*>/g, "");
    } catch {
      return null;
    }
    const count = new Map<string, number>();
    for (const [ref] of html.matchAll(/https:\/\/[\w.-]+\/(?:[\w.@-]+\/)*(?:r|registry)\/(?:[\w.@-]+\/)*[\w.-]+\.json\b/g)) count.set(ref, (count.get(ref) ?? 0) + 1);
    for (const [, ref] of html.matchAll(/\bshadcn(?:@[\w.-]+)?\s+add\s+(@[\w-]+\/[\w-]+)/g)) count.set(ref, (count.get(ref) ?? 0) + 1);
    if (site) for (const [ref] of html.matchAll(new RegExp(`${site.name}/[\\w-]+`, "g"))) count.set(ref, (count.get(ref) ?? 0) + 1);
    const isDemo = (ref: string) => /-demo(-\d+)?(\.json)?$|\/demo-/.test(ref);
    const likely = [...count].filter(([ref]) => !/\/(registry|index)\.json$/.test(ref)).sort(([a, x], [b, y]) => Number(isDemo(a)) - Number(isDemo(b)) || y - x);
    for (const [ref] of likely.slice(0, 3)) {
      const url = ref.startsWith("@") ? (await this.registry(ref.split("/")[0])).url.replace("{name}", ref.split("/")[1]) : ref;
      try {
        const item = await this.json(url);
        if (!item.files?.length) continue;
        // When a page only names its demo, the component is what the demo is built from.
        const inside = isDemo(ref) && item.registryDependencies?.find((d) => d.startsWith("@") || d.startsWith("https://"));
        return inside ? await this.locate(inside) : url;
      } catch {
        // Try the next one.
      }
    }
    return null;
  }

  /** What a registry offers, for browsing. */
  async browse(name: string): Promise<{ ref: string; title: string; description: string; type: string }[]> {
    const { url } = await this.registry(name);
    const index = (await this.json(url.replace("{name}", "registry").replace(/\/registry$/, "/registry.json"))) as { items?: Remote[] };
    return (index.items ?? [])
      .filter((i): i is Remote & { name: string } => !!i.name && !/^registry:(lib|hook|font|internal|example)/.test(i.type ?? "") && !/-demo(-\d+)?$/.test(i.name))
      .map((i) => ({ ref: `${name}/${i.name}`, title: i.title ?? titled(slugify(i.name)), description: i.description ?? "", type: i.type ?? "" }));
  }

  /* ---------- Turning them into drafts ---------- */

  /**
   * Fetches the components and whatever they are built from. `have` says which names the library already
   * holds, with their code: those are used as they are, never replaced. When two sites use one name for
   * different things, what needs the second gets its own copy, named after its site.
   */
  async components(refs: string[], have: (names: string[]) => Map<string, string>, options: { replace?: boolean; rename?: string } = {}): Promise<Fetched> {
    const out: Fetched = { drafts: [], reused: [], notes: [] };
    const done = new Map<string, string>();
    const wanted = [...new Set(refs)];

    /** The code of a component that is here already, or about to be. */
    const codeOf = async (name: string) => {
      const draft = out.drafts.find((d) => d.name === name);
      return draft ? (draft.kind === "component" ? draft.data.files.map((f) => f.content).join("\n") : "") : have([name]).get(name);
    };

    /** `needs` is what the component that asked for this one takes from it. */
    const add = async (url: string, main: boolean, needs: string[] = []): Promise<string | null> => {
      const before = done.get(url);
      if (before !== undefined) return before || null;
      let instead: string | undefined;
      const guess = slugify(decodeURIComponent(new URL(url).pathname.split("/").at(-1)!.replace(/\.json$/, "")));
      // Every library has its own cn() helper.
      if (guess === "utils" || guess === "index") return done.set(url, ""), null;
      if (!main) {
        const site = (await this.siteOf(url)) || "copy";
        for (const name of [guess, `${guess}-${site}`]) {
          const code = await codeOf(name);
          instead = name;
          if (code === undefined) break;
          if (!offers(code, needs)) continue;
          if (!out.drafts.some((d) => d.name === name)) out.reused.push(name);
          // Not remembered, since the next one to ask may need more from it.
          return name;
        }
      }
      let item = await this.json(url);
      if (url.startsWith(SHIFU)) item = shifu(item);
      const isStyle = /^registry:(theme|style|base)$/.test(item.type ?? "") && !item.files?.some((f) => f.content);
      // React Bits names say which flavour the code is, such as SplitText-TS-TW.
      const own = (slugify(item.name ?? guess) || guess).replace(/-(ts|js)-(tw|css)$/, "");
      const name = main && options.rename ? options.rename : instead && instead !== guess ? instead : isStyle ? own.replace(/^theme-/, "") : own;
      done.set(url, name);
      if (!(main && options.replace) && (await codeOf(name)) !== undefined) {
        out.reused.push(name);
        return name;
      }
      const { host } = new URL(url);
      const read = known().find((k) => hostOf(k.url) === bare(host));
      const terms = { license: read?.license ?? null, shareable: !!read?.license && !!read.shareable };
      const base = {
        name,
        title: str(item.title, 80) || titled(name),
        description: str(item.description, 400),
        tags: [...new Set([...strings(item.meta?.tags), ...strings(item.categories)])].slice(0, 20),
        source: url,
        ...terms,
      };

      if (item.type === "registry:font") throw new Refusal(`${name} is a font. Add it to a style instead.`);
      if (isStyle) {
        out.drafts.push({ ...base, kind: "style", title: base.title.replace(/ theme$/i, ""), data: { cssVars: completed(item.cssVars ?? {}), css: item.css } });
        // Components don't import styles.
        return main ? name : (done.set(url, ""), null);
      }
      let files = (item.files ?? []).filter((f): f is { path: string; type?: string; target?: string; content: string } => typeof f.content === "string" && !!f.path);
      if (!files.length) throw new Refusal(`${url} has no code in it. Paste the component's code instead.`);

      if (name !== own && files.length === 1) files = [{ ...files[0], path: files[0].path.replace(/[^/]+?(\.\w+)$/, `${name}$1`), target: undefined }];

      let example = str(item.meta?.example, 40_000) || undefined;
      if (!example && (main || this.left > FETCHES_MAX / 2)) example = await this.demo(url);
      if (example && name !== own) example = redirected(localImports(example), own, name);

      const parts = localParts(files.map((f) => f.content).join("\n"));
      const wants = new Map((item.registryDependencies ?? []).map((dep) => [slugify(libName(dep.replace(/\.json$/, ""))), dep]));
      // Some registries forget to list what a file imports. It is nearly always next to it.
      const mine = new Set(["utils", own, ...files.map((f) => libName(f.path))]);
      for (const part of parts.keys()) if (!mine.has(part) && !wants.has(part)) wants.set(part, url.replace(/[^/]+$/, `${part}.json`));
      const uses: string[] = [];
      for (const [part, dep] of wants) {
        try {
          const at = await this.locate(/^[\w-]+$/.test(dep) ? `@shadcn/${dep}` : dep);
          const used = await add(at, false, parts.get(part)?.names);
          if (!used || used === name) continue;
          uses.push(used);
          if (used !== part && used.startsWith(`${part}-`)) {
            files = files.map((f) => ({ ...f, content: redirected(localImports(f.content), part, used) }));
            example &&= redirected(localImports(example), part, used);
          }
        } catch (e) {
          if (!(e instanceof Refusal)) throw e;
          out.notes.push(`${name} also needs "${dep}", which couldn't be added: ${e.message}`);
        }
      }
      out.drafts.push(
        componentDraft(base, {
          type: item.type ?? "registry:ui",
          files,
          npm: strings(item.dependencies),
          uses: [...new Set(uses)],
          when: str(item.meta?.useWhen, 400) || undefined,
          example,
          cssVars: item.cssVars,
          css: item.css,
        }),
      );
      return name;
    };

    for (const ref of wanted) {
      try {
        const file = githubFile(ref);
        if (file && !file.raw.endsWith(".json")) out.drafts.push(await this.githubComponent(file, options.rename));
        else await add(file?.raw ?? (await this.locate(ref)), true);
      } catch (e) {
        // One bad link shouldn't hold up the others.
        if (!(e instanceof Refusal) || wanted.length === 1) throw e;
        out.notes.push(`${ref} wasn't added: ${e.message}`);
      }
    }
    out.reused = [...new Set(out.reused)];
    return out;
  }

  /** A short name for the site an address belongs to: "shifu", "magicui". */
  private async siteOf(url: string) {
    const host = bare(new URL(url).host);
    const site = [...known(), ...(this.registries ?? [])].find((r) => hostOf(r.url) === host);
    return slugify(site?.name ?? host.split(".").at(-2) ?? host);
  }

  /** Most registries keep a demo next to each component, named after it. It's a bonus, so failing is fine. */
  private async demo(url: string): Promise<string | undefined> {
    try {
      const item = await this.json(url.replace(/(\.json)?$/, "-demo$1"));
      return item.files?.find((f) => f.content)?.content;
    } catch {
      return undefined;
    }
  }

  private async githubLicense(repo: string) {
    try {
      const info = JSON.parse(await this.text(`https://api.github.com/repos/${repo}`, "application/vnd.github+json")) as { license?: { spdx_id?: string } };
      const id = info.license?.spdx_id;
      if (id && id !== "NOASSERTION") return { license: id, shareable: PERMISSIVE.has(id) };
    } catch {}
    return { license: null, shareable: false };
  }

  private async githubComponent(file: GithubFile, rename?: string): Promise<Draft> {
    const content = await this.text(file.raw, "text/plain");
    const name = rename ?? slugify(file.path.split("/").at(-1)!.replace(/\.\w+$/, ""));
    const base = { name, title: titled(name), description: "", tags: [], source: file.page, ...(await this.githubLicense(file.repo)) };
    return componentDraft(base, { type: "registry:ui", files: [{ path: `components/ui/${name}.tsx`, content }], npm: npmImports(content), uses: [] });
  }

  /** A skill from GitHub: a link to its folder or to its SKILL.md. */
  async skill(link: string): Promise<{ data: SkillData; name: string; description: string; source: string; license: string | null; shareable: boolean }> {
    const file = githubFile(link);
    if (!file) throw new Refusal("Send a link to the skill's folder or its SKILL.md on GitHub, or paste its text.");
    const folder = file.path.replace(/\/?SKILL\.md$/i, "");
    const listing = JSON.parse(
      await this.text(`https://api.github.com/repos/${file.repo}/contents/${folder}?ref=${encodeURIComponent(file.ref)}`, "application/vnd.github+json"),
    ) as { name: string; path: string; type: string; size: number; download_url: string | null }[];
    if (!Array.isArray(listing)) throw new Refusal("That link isn't a skill's folder.");
    const main = listing.find((f) => f.name.toLowerCase() === "skill.md");
    if (!main?.download_url) throw new Refusal(`There is no SKILL.md in ${link}.`, 404);
    const content = await this.text(main.download_url, "text/plain");
    const nested = await Promise.all(
      listing
        .filter((f) => f.type === "dir" && /^(references?|docs|rules|resources)$/i.test(f.name))
        .map(async (d) => JSON.parse(await this.text(`https://api.github.com/repos/${file.repo}/contents/${d.path}?ref=${encodeURIComponent(file.ref)}`, "application/vnd.github+json")) as typeof listing),
    );
    const extra = [...listing, ...nested.flat()].filter((f) => f.type === "file" && f !== main && /\.(md|txt|css|json|ya?ml|tsx?|jsx?)$/i.test(f.name) && f.size < 60_000 && f.download_url).slice(0, 12);
    const files = await Promise.all(extra.map(async (f) => ({ path: folder ? f.path.slice(folder.length + 1) : f.path, content: await this.text(f.download_url!, "text/plain") })));
    const head = frontMatter(content);
    return {
      name: slugify(head.name ?? folder.split("/").at(-1) ?? file.repo.split("/")[1]),
      description: head.description ?? "",
      data: { content, files: files.length ? files : undefined, when: head.description },
      source: link,
      ...(await this.githubLicense(file.repo)),
    };
  }
}

/** Shifu's items, with colours named the way every other site names them. */
function shifu(item: Remote): Remote {
  const named = JSON.parse(JSON.stringify(item), (_, v) => (typeof v === "string" ? standardNames(v) : v)) as Remote;
  for (const vars of [named.cssVars?.light, named.cssVars?.dark, named.cssVars?.theme]) {
    if (!vars) continue;
    for (const key of ["muted", "color-muted"])
      if (key in vars) {
        vars[`${key}-foreground`] = vars[key];
        delete vars[key];
      }
  }
  return named;
}

/** Reads what someone pasted: one or more links, names or install commands. */
export function parseRefs(input: string): string[] {
  const refs: string[] = [];
  for (const line of input.split("\n")) {
    const command = line.match(/\bshadcn(?:@[\w.-]+)?\s+add\s+(.+)$/);
    const parts = (command ? command[1] : line).split(/[\s,]+/).map((p) => p.replace(/^["'`<(]+|["'`>).]+$/g, ""));
    for (const p of parts) {
      if (!p || p.startsWith("-")) continue;
      if (/^https?:\/\//.test(p) || /^@[\w-]+\/[\w./-]+$/.test(p)) refs.push(p);
      else if (command && /^[\w-]+$/.test(p)) refs.push(`@shadcn/${p}`);
    }
  }
  return [...new Set(refs)];
}

type GithubFile = { repo: string; ref: string; path: string; raw: string; page: string };
export function githubFile(link: string): GithubFile | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const parts = decodeURIComponent(url.pathname).split("/").filter(Boolean);
  if (url.host === "raw.githubusercontent.com" && parts.length > 3) {
    const [owner, repo, ref, ...rest] = parts;
    return make(`${owner}/${repo}`, ref, rest.join("/"));
  }
  if (url.host !== "github.com" || parts.length < 2) return null;
  const [owner, repo, kind, ref, ...rest] = parts;
  if (kind === "blob" || kind === "tree") return make(`${owner}/${repo}`, ref, rest.join("/"));
  return parts.length === 2 ? make(`${owner}/${repo}`, "HEAD", "") : null;

  function make(repo: string, ref: string, path: string): GithubFile {
    return { repo, ref, path, raw: `https://raw.githubusercontent.com/${repo}/${ref}/${path}`, page: link };
  }
}

export function frontMatter(text: string): Record<string, string> {
  const block = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const out: Record<string, string> = {};
  let key = "";
  for (const line of block.split(/\r?\n/)) {
    const pair = line.match(/^([\w-]+):\s*(.*)$/);
    if (pair) out[(key = pair[1])] = /^[>|][-+]?$/.test(pair[2]) ? "" : pair[2].replace(/^["']|["']$/g, "");
    else if (key && /^\s+\S/.test(line)) out[key] = `${out[key]} ${line.trim()}`.trim();
  }
  return out;
}

/** Packages a file imports, for code that arrives without a list. */
export function npmImports(code: string): string[] {
  const found = [...code.matchAll(/(?:from\s+|import\s+|import\()["']([^"'\n]+)["']/g)].map((m) => m[1]);
  return [...new Set(found.filter((s) => !/^(\.|\/|@\/|~\/|https?:|node:)/.test(s)).map((s) => s.split("/").slice(0, s.startsWith("@") ? 2 : 1).join("/")))].filter(
    (s) => s !== "react" && s !== "react-dom" && s !== "next",
  );
}

const bare = (host: string) => host.replace(/^www\./, "");
const hostOf = (url: string) => {
  try {
    return bare(new URL(url.replace("{name}", "x")).host);
  } catch {
    return "";
  }
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
