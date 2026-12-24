/** What people do in the gallery: set the library up, add to it, change it. */
import { agents, connect, invitation } from "./connect";
import { type Fetcher, parseRefs } from "./fetch-remote";
import type { Outcome } from "./git";
import { completed } from "./shape";
import { COMPONENT_SETS, GUIDANCE, STYLES } from "./starters";
import type { Library } from "./store";
import { Refusal, type Draft, type Item } from "./types";

const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const said = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", "));

export type Reply = { outcome?: Outcome; notes?: string[]; names?: string[]; [more: string]: unknown };

export function actions(library: Library, fetcher: () => Fetcher, tool: string): Record<string, (a: Record<string, unknown>) => Promise<Reply>> {
  return {
    async setup(a) {
      const name = text(a.name, 60);
      const style = STYLES.find((s) => s.slug === a.style);
      const sets = COMPONENT_SETS.filter((s) => Array.isArray(a.sets) && a.sets.includes(s.slug));
      const skills = Array.isArray(a.sets) && a.sets.includes("skills");
      // The name goes in even when the site with the starters can't be reached.
      let outcome = await library.saveSettings({ name }, `Set up ${name}`);
      const refs = [...(style ? [`@shifu/theme-${style.slug}`] : []), ...new Set(sets.flatMap((s) => s.names.map((n) => `@shifu/${n}`)))];
      const got = refs.length ? await fetcher().components(refs, (n) => library.code(n)) : { drafts: [], notes: [], reused: [] };
      const drafts = [...got.drafts, ...GUIDANCE.filter((g) => (g.kind !== "skill" || skills) && !library.getMany([g.name]).length)];
      if (drafts.length) outcome = await library.save(drafts, "Start with a style, components and rules");
      if (style && library.getMany([style.slug]).length) outcome = await library.saveSettings({ style: style.slug }, `Build in ${style.title}`);
      return { outcome, notes: got.notes, names: drafts.map((d) => d.name) };
    },

    /** Anything copied from a component site. `cleared` means the person has read the licence. */
    async add(a) {
      const refs = parseRefs(text(a.from, 4000));
      if (!refs.length) throw new Refusal("Paste a link to a component, its install command, or a name like @shifu/button.");
      if (refs.length > 10) throw new Refusal("That's more than 10. Add them in smaller groups.");
      const got = await fetcher().components(refs, (n) => library.code(n));
      if (!got.drafts.length) return { names: got.reused, notes: got.reused.length ? [`Already here: ${said(got.reused)}.`, ...got.notes] : got.notes };
      const unsure = got.drafts.filter((d) => d.source && !d.shareable);
      if (unsure.length && !a.cleared && (await library.isPublic()))
        return { ask: unsure.map((d) => ({ name: d.name, title: d.title, source: d.source, license: d.license })) };
      const drafts = got.drafts.map((d) => (a.cleared && !d.shareable ? { ...d, shareable: true, license: d.license ?? "checked by the company" } : d)) as Draft[];
      return { outcome: await library.save(drafts, `Add ${said(drafts.map((d) => d.name))}`), names: drafts.map((d) => d.name), notes: got.notes };
    },

    async remove(a) {
      return { outcome: await library.remove(text(a.name), { evenIfUsed: a.evenIfUsed === true }) };
    },
    async history(a) {
      return { versions: await library.history(text(a.name)) };
    },
    async restore(a) {
      return { outcome: await library.restore(text(a.name), text(a.version, 40)), names: [text(a.name)] };
    },

    /** Colours and corners changed by hand. Everything else about the style stays. */
    async style(a) {
      const item = library.get(text(a.name), "style");
      const only = (v: unknown) => Object.fromEntries(Object.entries((v ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string" && /^[\w-]+$/.test(e[0]) && e[1].length < 200));
      const { cssVars } = item.data;
      const next: Item<"style"> = { ...item, data: { ...item.data, cssVars: completed({ ...cssVars, light: { ...cssVars.light, ...only(a.light) }, dark: cssVars.dark && { ...cssVars.dark, ...only(a.dark) } }) } };
      return { outcome: await library.save([next], `Change ${item.title}`), names: [item.name] };
    },
    async use(a) {
      return { outcome: await library.saveSettings({ style: library.get(text(a.name), "style").name }, `Build in ${text(a.name)}`) };
    },
    async write(a) {
      const item = library.get(text(a.name));
      const content = text(a.content, 200_000);
      if (item.kind !== "skill" && item.kind !== "guide") throw new Refusal("Only skills and guides are written here.");
      if (!content) throw new Refusal("There is nothing in it. To take it out of the library, remove it.");
      return { outcome: await library.save([{ ...item, data: { ...item.data, content } } as Draft], `Change ${item.title}`), names: [item.name] };
    },
    async settings(a) {
      return { outcome: await library.saveSettings({ ...(a.name ? { name: text(a.name, 60) } : {}), review: a.review === true }, "Change settings") };
    },

    async agents() {
      return { agents: agents(library, tool), invitation: invitation(library), suggestions: (await library.git.suggestions()).length };
    },
    async connect() {
      return { done: await connect(library, tool) };
    },
  };
}
export const starters = () => ({ styles: STYLES, sets: [
    ...COMPONENT_SETS.map(({ slug, title, description, names }) => ({ slug, title, description, count: names.length })),
    { slug: "skills", title: "Design skills", description: "Optional. Step-by-step help with reviews, writing and testing your style.", count: 0 },
  ],
});
