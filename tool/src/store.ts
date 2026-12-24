/** The library as files: a folder for each component, style and skill, and a Markdown file for each guide. */
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { extensions } from "./extensions";
import { Git, MADE, type Changes, type Outcome, type Version } from "./git";
import { designCss, designMd } from "./design";
import { rulesOf } from "./rules";
import { credited, registry } from "./serve";
import { fileNames } from "./shape";
import { KINDS, Refusal, slugify, titled, type Draft, type File, type Item, type Kind, type Meta, type Settings } from "./types";

export const FOLDERS: Record<Kind, string> = { component: "components", style: "styles", skill: "skills", guide: "guides" };
const SETTINGS = "library.json";

const parsed = (text: string, file: string) => {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Refusal(`${file} isn't valid JSON: ${(e as Error).message}`);
  }
};
const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

/* ---------- Items as files ---------- */

const homeOf = (i: Pick<Item, "kind" | "name">) => (i.kind === "guide" ? `guides/${i.name}.md` : `${FOLDERS[i.kind]}/${i.name}`);

/** Facts at the top of a Markdown file, one on each line. */
export function readFacts(text: string): { facts: Record<string, string>; body: string } {
  const m = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?/);
  const facts: Record<string, string> = {};
  if (!m) return { facts, body: text };
  let key = "";
  for (const line of m[1].split("\n")) {
    const pair = line.match(/^([\w-]+):\s*(.*)$/);
    if (pair) facts[(key = pair[1])] = /^[>|][+-]?$/.test(pair[2]) ? "" : pair[2].replace(/^(["'])(.*)\1$/, "$2").replace(/\\"/g, '"');
    else if (key && /^\s+\S/.test(line)) facts[key] = `${facts[key]} ${line.trim()}`.trim();
  }
  return { facts, body: text.replace(/\r\n/g, "\n").slice(m[0].length).replace(/^\n+/, "") };
}
const writeFacts = (facts: Record<string, string | boolean | undefined | null>, body: string) => {
  const lines = Object.entries(facts).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false);
  const value = (v: string | boolean) => (typeof v === "string" && /[:#"'\n]|^[\s>|&*!%@`[{-]/.test(v) ? JSON.stringify(v.replace(/\s*\n\s*/g, " ")) : String(v));
  return `---\n${lines.map(([k, v]) => `${k}: ${value(v!)}`).join("\n")}\n---\n\n${body.trim()}\n`;
};
/** Facts this tool adds to skills and guides. A skill's own facts are kept in its text. */
const terms = (i: Draft) => ({ source: i.source, license: i.license, private: i.source && !i.shareable ? true : undefined });

/** Turns an item into its files. */
export function toFiles(item: Draft): Map<string, string> {
  const home = homeOf(item);
  const base = { title: item.title, description: item.description, tags: item.tags, source: item.source ?? undefined, license: item.license ?? undefined, shareable: item.source ? item.shareable : undefined };
  const out = new Map<string, string>();
  if (item.kind === "component") {
    const { files, example, ...data } = item.data;
    const names = fileNames(files);
    const listed = files.map((f, n) => {
      out.set(`${home}/${names[n]}`, f.content);
      return { file: names[n], path: f.path, type: f.type };
    });
    if (example) out.set(`${home}/example.tsx`, example);
    out.set(`${home}/component.json`, json({ ...base, when: data.when, type: data.type, files: listed, npm: data.npm, uses: data.uses, cssVars: data.cssVars, css: data.css }));
  } else if (item.kind === "style") {
    const { rules, ...data } = item.data;
    out.set(`${home}/style.json`, json({ ...base, ...data }));
    if (rules) out.set(`${home}/rules.md`, `${rules.trim()}\n`);
  } else if (item.kind === "skill") {
    const { facts, body } = readFacts(item.data.content);
    const { title: _, source: __, license: ___, private: ____, tags: _____, ...rest } = facts;
    const when = item.data.when && item.data.when !== item.description ? item.data.when : undefined;
    out.set(`${home}/SKILL.md`, writeFacts({ ...rest, name: item.name, description: item.description || when, when: item.description ? when : undefined, title: item.title, tags: item.tags.join(", "), ...terms(item) }, body));
    for (const f of item.data.files ?? []) if (!f.path.split("/").includes("..") && !f.path.startsWith("/")) out.set(`${home}/${f.path}`, f.content);
  } else out.set(home, writeFacts({ title: item.title, description: item.description, always: item.data.always, tags: item.tags.join(", "), ...terms(item) }, item.data.content));
  return out;
}

const split = (s?: string) => (s ?? "").split(",").map((t) => t.trim()).filter(Boolean);

/** An item's files by path, from the library's folder. */
async function folderFiles(root: string, kind: Kind, name: string): Promise<Map<string, string>> {
  const home = homeOf({ kind, name });
  if (kind === "guide") return new Map([[home, await readFile(join(root, home), "utf8")]]);
  const all = (await readdir(join(root, home), { recursive: kind === "skill", withFileTypes: true })).filter((f) => f.isFile() && !f.name.startsWith(".") && (kind === "skill" || /\.(tsx?|jsx?|css|json|md)$/.test(f.name)));
  return new Map(await Promise.all(all.map(async (f) => [join(f.parentPath, f.name).slice(join(root).length + 1).replaceAll("\\", "/"), await readFile(join(f.parentPath, f.name), "utf8")] as const)));
}

/** Turns files back into an item. Null when there is nothing in them. */
function fromFiles(kind: Kind, name: string, files: Map<string, string>): Item | null {
  const home = homeOf({ kind, name });
  const text = (path: string) => {
    const found = files.get(`${home}/${path}`);
    if (found === undefined) throw new Error(`${path} is missing`);
    return found;
  };
  const here = [...files.keys()].map((p) => p.slice(home.length + 1)).sort();
  const meta = (m: Record<string, any>, shareable = m.shareable === true) => ({
    name,
    title: String(m.title || titled(name)),
    description: String(m.description ?? ""),
    tags: Array.isArray(m.tags) ? m.tags.map(String) : split(m.tags),
    source: m.source ?? null,
    license: m.license ?? null,
    // Something copied is only passed on when its file says that's fine.
    shareable: m.source ? shareable : true,
  });
  if (kind === "component") {
    const m = here.includes("component.json") ? JSON.parse(text("component.json")) : {};
    // A folder with only code in it is a component too.
    const listed: { file: string; path: string; type: string }[] = m.files ?? here.filter((f) => /\.(tsx?|jsx?|css)$/.test(f) && !/^example\./.test(f)).map((f) => ({ file: f, path: `components/ui/${f}`, type: "registry:ui" }));
    if (!listed.length) return null;
    const code: File[] = listed.map((f) => ({ ...f, content: text(f.file) }));
    const example = here.includes("example.tsx") ? text("example.tsx") : undefined;
    const data = { type: m.type ?? "registry:ui", files: code, npm: m.npm ?? [], uses: m.uses ?? [], when: m.when, example, cssVars: m.cssVars, css: m.css };
    return { ...meta(m), kind, when: m.when, helper: /^registry:(lib|hook)$/.test(data.type), data } as Item;
  }
  if (kind === "style") {
    const m = JSON.parse(text("style.json"));
    return { ...meta(m), kind, data: { cssVars: m.cssVars ?? {}, css: m.css, fonts: m.fonts, rules: here.includes("rules.md") ? text("rules.md").trim() : undefined } } as Item;
  }
  if (kind === "skill") {
    const { facts, body } = readFacts(text("SKILL.md"));
    const more = here.filter((f) => f !== "SKILL.md").map((path) => ({ path, content: text(path) }));
    const when = facts.when ?? facts.description;
    return { ...meta(facts, facts.private !== "true"), kind, when, data: { content: body, files: more.length ? more : undefined, when } } as Item;
  }
  const { facts, body } = readFacts(files.get(home) ?? "");
  return { ...meta(facts, facts.private !== "true"), kind, always: facts.always === "true", data: { content: body, always: facts.always === "true" } } as Item;
}

/** The only places a save may write to. The tool itself and its extensions can't be changed this way. */
const allowed = (path: string) => {
  const parts = path.split("/");
  return Object.values(FOLDERS).includes(parts[0]) && parts.length > 1 && !parts.some((p) => !p || p === "." || p === ".." || /[\\\0:]/.test(p) || p.toLowerCase() === ".git");
};

/* ---------- The library ---------- */

export class Library {
  settings: Settings = { name: "Design library", slug: "library", style: null, review: false };
  /** Whether someone has given it a name yet. */
  ready = false;
  readonly git: Git;
  private all = new Map<string, Item>();
  /** Folders that couldn't be read, with why. */
  broken: string[] = [];
  private fresh?: Promise<void>;

  constructor(
    readonly root: string,
    private ask: typeof fetch = fetch,
  ) {
    this.git = new Git(root);
  }

  async open() {
    await this.git.open();
    await this.read();
    return this;
  }

  /** Reads every file again. A library of 300 components takes a few hundredths of a second. */
  async read() {
    const all = new Map<string, Item>();
    const broken: string[] = [];
    if (existsSync(join(this.root, SETTINGS))) {
      const s = parsed(await readFile(join(this.root, SETTINGS), "utf8"), SETTINGS) as Partial<Settings>;
      this.settings = settingsFrom(s);
      this.ready = !!s.name;
    } else this.ready = false;
    for (const kind of KINDS) {
      const folder = join(this.root, FOLDERS[kind]);
      if (!existsSync(folder)) continue;
      const names = (await readdir(folder, { withFileTypes: true }))
        .filter((f) => !/^[._]/.test(f.name) && (kind === "guide" ? f.isFile() && f.name.endsWith(".md") && f.name !== "README.md" : f.isDirectory()))
        .map((f) => f.name.replace(/\.md$/, ""));
      const items = await Promise.all(
        names.map((n) =>
          folderFiles(this.root, kind, n)
            .then((files) => fromFiles(kind, n, files))
            .catch((e: Error) => {
              broken.push(`${FOLDERS[kind]}/${n}: ${e.message}`);
              return null;
            }),
        ),
      );
      for (const i of items) if (i && !all.has(i.name)) all.set(i.name, i);
    }
    this.all = new Map(byTitle([...all.values()]).map((i) => [i.name, i]));
    this.broken = [...broken, ...rulesOf(this.list(), null).broken, ...this.list("style").flatMap((s) => rulesOf([], s as Item<"style">).broken)];
  }

  private seen?: { at: number; is: Promise<boolean> };
  /** Whether anyone can see the repository. Asked without signing in, so GitHub only says yes when they can. */
  isPublic(): Promise<boolean> {
    const r = this.git.remote;
    if (r?.host !== "github.com") return Promise.resolve(false);
    if (!this.seen || Date.now() - this.seen.at > 3_600_000)
      this.seen = { at: Date.now(), is: this.ask(`https://api.github.com/repos/${r.owner}/${r.repo}`, { headers: { "user-agent": "design-library" }, signal: AbortSignal.timeout(6000) }).then((a) => a.ok, () => false) };
    return this.seen.is;
  }

  /** Before answering an agent: read the files again, with what others saved in the last few minutes. */
  refresh(): Promise<void> {
    return (this.fresh ??= (async () => {
      // A slow connection shouldn't hold up an answer.
      await Promise.race([this.git.sync(180_000), new Promise((r) => setTimeout(r, 4000))]);
      await this.read();
    })().finally(() => (this.fresh = undefined)));
  }

  list(kind?: Kind): Item[] {
    return [...this.all.values()].filter((i) => !kind || i.kind === kind);
  }
  getMany(names: string[]): Item[] {
    return names.flatMap((n) => this.all.get(n) ?? []);
  }
  get<K extends Kind>(name: string, kind?: K): Item<K> {
    const item = this.all.get(name);
    if (!item || (kind && item.kind !== kind)) throw new Refusal(`There is no ${kind ?? "item"} called "${name}" in this library.`, 404);
    return item as Item<K>;
  }
  /** The code of the ones that are here, by name. */
  code(names: string[]): Map<string, string> {
    return new Map(this.getMany(names).map((i) => [i.name, i.kind === "component" ? i.data.files.map((f) => f.content).join("\n") : ""]));
  }
  /** Components and everything they are built from, dependencies first. */
  withParts(names: string[]): Item<"component">[] {
    const order: Item<"component">[] = [];
    const seen = new Set<string>();
    const visit = (n: string) => {
      const item = this.all.get(n);
      if (item?.kind !== "component" || seen.has(n)) return;
      seen.add(n);
      item.data.uses.forEach(visit);
      order.push(item as Item<"component">);
    };
    names.forEach(visit);
    return order;
  }
  /** The style agents build in, unless they ask for another. */
  style(name?: string): Item<"style"> | null {
    if (name) return this.get(name, "style");
    return usualStyle(this.list(), this.settings);
  }
  usedBy(name: string): string[] {
    return this.list("component").filter((i) => i.kind === "component" && i.data.uses.includes(name)).map((i) => i.name);
  }
  search(query: string, kind?: Kind): Item[] {
    return rank(this.list(kind).filter((i) => !i.helper), query);
  }

  /* ---------- Changes ---------- */

  async save(drafts: Draft[], note: string): Promise<Outcome> {
    for (const { beforeSave } of extensions) if (beforeSave) drafts = await beforeSave(drafts);
    if (!drafts.length) return { now: "saved" };
    for (const d of drafts) if (d.name !== slugify(d.name) || !d.name) throw new Refusal(`"${d.name}" can't be a name. Use lowercase letters, numbers and dashes.`);
    // Code from elsewhere says so at the top, wherever it is copied to.
    drafts = drafts.map((d) => (d.kind === "component" ? { ...d, data: { ...d.data, files: credited(d) } } : d));
    const closed = drafts.filter((d) => d.source && !d.shareable && !this.all.has(d.name));
    if (closed.length && (await this.isPublic()))
      throw new Refusal(
        `This library is public, so adding something to it shares it with everyone. ${closed.map((d) => `${d.title} (${d.source}): ${d.license ? `its licence is ${d.license}, which limits that` : "its licence isn't known"}`).join(". ")}. A person has to read the licence and add it in the library's gallery.`,
        403,
      );
    return this.change(note, () => {
      const changes: Changes = new Map();
      for (const d of drafts) {
        const old = this.all.get(d.name);
        if (old && old.kind !== d.kind) throw new Refusal(`"${d.name}" is already a ${old.kind}. Choose another name.`, 409);
        if (old) for (const path of toFiles(old).keys()) changes.set(path, null);
        for (const [path, text] of toFiles(d)) changes.set(path, text);
      }
      return changes;
    });
  }

  async remove(name: string, { evenIfUsed = false, note = "" } = {}): Promise<Outcome> {
    const item = this.get(name);
    const users = this.usedBy(name);
    if (users.length && !evenIfUsed) throw new Refusal(`${users.join(", ")} ${users.length > 1 ? "are" : "is"} built with ${name}. Remove ${users.length > 1 ? "those" : "that"} first, or say to remove it anyway.`, 409);
    return this.change(note || `Remove ${item.title}`, () => new Map([...toFiles(item).keys()].map((p) => [p, null])));
  }

  private folderOf(name: string) {
    const item = this.all.get(name);
    return item && homeOf(item);
  }
  async history(name: string): Promise<Version[]> {
    const here = this.folderOf(name);
    return this.git.history(here ?? (await this.removed()).find((r) => r.name === name)?.path ?? `components/${name}`);
  }
  async removed(): Promise<{ name: string; kind: Kind; path: string; id: string }[]> {
    const gone = await this.git.removed(Object.values(FOLDERS));
    return gone.flatMap(({ path, id }) => {
      const kind = KINDS.find((k) => FOLDERS[k] === path.split("/")[0]);
      const name = path.split("/")[1]?.replace(/\.md$/, "");
      return kind && name && !this.all.has(name) && !existsSync(join(this.root, path)) ? [{ name, kind, path, id }] : [];
    });
  }
  /** Puts an item back as it was after a change, or before it when that change removed it. */
  async restore(name: string, id: string): Promise<Outcome> {
    const path = this.folderOf(name) ?? (await this.removed()).find((r) => r.name === name)?.path;
    if (!path) throw new Refusal(`"${name}" has never been in this library.`, 404);
    let files = await this.git.filesAt(id, path);
    if (!files.size) {
      const versions = await this.git.history(path);
      const before = versions[versions.findIndex((v) => v.id === id) + 1];
      if (before) files = await this.git.filesAt(before.id, path);
    }
    if (!files.size) throw new Refusal("There is nothing to bring back from then.", 404);
    return this.change(`Bring back ${name}`, () => {
      const now = this.all.get(name);
      return new Map<string, string | null>([...(now ? [...toFiles(now).keys()].map((p) => [p, null] as const) : []), ...files]);
    });
  }

  async saveSettings(next: Partial<Settings>, note: string): Promise<Outcome> {
    const { slug: _, ...s } = { ...this.settings, ...next };
    if (!slugify(s.name)) throw new Refusal("Give the library a name with at least one letter from a to z.");
    return this.change(note, () => new Map([[SETTINGS, json({ name: s.name.trim().slice(0, 60), style: s.style ?? undefined, review: s.review || undefined })]]), true);
  }

  /** Several changes as one, for setting up. */
  private async change(note: string, make: () => Changes, direct = false): Promise<Outcome> {
    const prepare = async () => {
      await this.read();
      const changes = make();
      for (const path of changes.keys()) if (path !== SETTINGS && !allowed(path)) throw new Refusal(`${path} isn't a place for the library's files.`);
      return { changes, made: await this.madeAfter(changes) };
    };
    let outcome: Outcome = { now: "saved" };
    if (this.git.on) outcome = await this.git.save(note, prepare, this.settings.review && !direct);
    else {
      const { changes, made } = await prepare();
      for (const [path, text] of [...changes, ...made]) {
        const file = join(this.root, path);
        if (text === null) await rm(file, { force: true });
        else {
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, text);
        }
      }
      for (const path of changes.keys()) if (path.includes("/")) await rmEmpty(join(this.root, dirname(path)), this.root);
    }
    await this.read();
    return outcome;
  }

  /** The files made from the others, as they will be after some changes. */
  private async madeAfter(changes: Changes): Promise<Changes> {
    const items = new Map(this.all);
    let settings = this.settings;
    let ready = this.ready;
    const touched = new Set<string>();
    for (const [path, text] of changes) {
      if (path === SETTINGS) (settings = settingsFrom(JSON.parse(text!))), (ready = true);
      else touched.add(path.split("/").slice(0, 2).join("/"));
    }
    for (const home of touched) {
      const kind = KINDS.find((k) => FOLDERS[k] === home.split("/")[0])!;
      const name = home.split("/")[1].replace(/\.md$/, "");
      const files: Map<string, string> = await folderFiles(this.root, kind, name).catch(() => new Map());
      for (const [path, text] of changes) if (path === home || path.startsWith(`${home}/`)) text === null ? files.delete(path) : files.set(path, text);
      const item = files.size ? fromFiles(kind, name, files) : null;
      if (item) items.set(name, item);
      else if (items.get(name)?.kind === kind) items.delete(name);
    }
    return madeFrom([...items.values()], settings, ready, this.git.remote);
  }
  /** The same, for the library as it is now. */
  made(): Changes {
    return madeFrom(this.list(), this.settings, this.ready, this.git.remote);
  }
}

const settingsFrom = (s: Partial<Settings>): Settings => {
  const name = s.name || "Design library";
  return { name, slug: slugify(name) || "library", style: s.style ?? null, review: !!s.review };
};

function madeFrom(all: Item[], settings: Settings, ready: boolean, remote: Library["git"]["remote"]): Changes {
  const items = byTitle(all);
  const style = usualStyle(items, settings);
  return new Map([
    [MADE[0], registry(items, settings, remote)],
    // Before it has a name there is no company to write these for.
    ...(ready ? ([[MADE[1], designMd(settings, items, style, remote)], [MADE[2], designCss(settings, style)]] as const) : []),
  ]);
}

const byTitle = (items: Item[]) => [...items].sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }) || (a.name < b.name ? -1 : 1));

/** The style agents build in, unless they ask for another. */
export function usualStyle(items: Item[], settings: Settings): Item<"style"> | null {
  const styles = items.filter((i): i is Item<"style"> => i.kind === "style");
  return styles.find((s) => s.name === settings.style) ?? styles[0] ?? null;
}

async function rmEmpty(folder: string, root: string) {
  while (folder.length > root.length + 1 && existsSync(folder) && !(await readdir(folder)).length) {
    await rm(folder, { recursive: true });
    folder = dirname(folder);
  }
}

/* ---------- Finding ---------- */

const SMALL = new Set("a an and are as at be build by component components create do find for from i in is it make me my need of on one or our page please section some something that the this to ui use want we with".split(" "));
const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
/** Good enough to match "tables" to "table" and "pricing" to "price". */
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|es|s|e)$/, "") : w);

/** Best matches first. Names count most, then tags, then the rest; the more of the query it covers the better. */
export function rank<T extends Pick<Meta, "name" | "title" | "description" | "tags" | "when">>(items: T[], query: string): T[] {
  const all = words(query);
  const terms = [...new Set((all.some((w) => !SMALL.has(w)) ? all.filter((w) => !SMALL.has(w)) : all).map(stem))];
  if (!terms.length) return items;
  return items
    .map((item) => {
      const name = words(`${item.name} ${item.title}`).map(stem);
      const tags = words(item.tags.join(" ")).map(stem);
      const rest = words(`${item.description} ${item.when ?? ""}`).map(stem);
      let score = 0;
      for (const t of terms) {
        const starts = (w: string) => t.length > 2 && w.startsWith(t);
        score += name.includes(t) ? 10 : name.some(starts) ? 6 : tags.includes(t) ? 5 : tags.some(starts) ? 3 : rest.includes(t) ? 2 : rest.some(starts) ? 1 : 0;
      }
      if (item.name === query.trim().toLowerCase()) score += 50;
      return { item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.item);
}
