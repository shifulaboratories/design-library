export type Kind = "component" | "style" | "skill" | "guide";
export const KINDS: Kind[] = ["component", "style", "skill", "guide"];

export type File = {
  /** Where it goes in a project. */
  path: string;
  type: string;
  content: string;
  /** Its name in the component's folder. Worked out from its path when left out. */
  file?: string;
};

export type ComponentData = {
  type: string;
  files: File[];
  /** npm packages. */
  npm: string[];
  /** Other components in the library that this one imports. */
  uses: string[];
  /** When an agent should pick it. */
  when?: string;
  /** A file that shows it in use. Also what the preview draws. */
  example?: string;
  cssVars?: CssVars;
  css?: Css;
};
export type CssVars = { theme?: Record<string, string>; light?: Record<string, string>; dark?: Record<string, string> };
export type Css = { [rule: string]: string | Css };
export type StyleData = { cssVars: CssVars; css?: Css; fonts?: string[]; rules?: string };
export type SkillData = { content: string; files?: { path: string; content: string }[]; when?: string };
/** `always` guides are read before every build. */
export type GuideData = { content: string; always?: boolean };
export type Data = { component: ComponentData; style: StyleData; skill: SkillData; guide: GuideData };

export type Meta<K extends Kind = Kind> = {
  name: string;
  kind: K;
  title: string;
  description: string;
  tags: string[];
  source: string | null;
  license: string | null;
  /** False when its licence limits passing it on, or nobody has read it. */
  shareable: boolean;
  when?: string;
  always?: boolean;
  /** Code that components share, like a hook. Kept out of the way: it has nothing to show. */
  helper?: boolean;
};
export type Item<K extends Kind = Kind> = K extends Kind ? Meta<K> & { data: Data[K] } : never;
/** What a caller hands over to be saved. */
export type Draft<K extends Kind = Kind> = K extends Kind
  ? { name: string; kind: K; title: string; description: string; tags: string[]; data: Data[K]; source: string | null; license: string | null; shareable: boolean }
  : never;

export type Settings = {
  name: string;
  /** The library's name in agents' lists of tools. Made from its name. */
  slug: string;
  /** The style agents use unless they are told otherwise. */
  style: string | null;
  /** Every change goes to a pull request first. */
  review: boolean;
};

/** An error whose message is meant for the person or agent who asked. */
export class Refusal extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
export const titled = (slug: string) => slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
