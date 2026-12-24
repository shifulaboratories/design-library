/** What an extension can add to the library. See CONTRIBUTING.md, and tool/src/extensions for ones that ship with it. */
import type { z } from "zod";
import type { Finding } from "./check";
import type { McpContext } from "./mcp";
import type { Draft, Item, Refusal } from "./types";

/** A component site. Any site with a shadcn registry works without this; it adds a short name and a licence. */
export type Site = {
  /** What people type before the slash: "@magicui". */
  name: string;
  /** Where its component files are, with {name} in place of the component's. */
  url: string;
  homepage: string;
  /** Only when a person has read the licence. */
  license?: string;
  /** Whether that licence lets a public library pass its components on. */
  shareable?: boolean;
};

export type Tool<S extends z.ZodObject = z.ZodObject> = {
  /** Lowercase with underscores. Must not be one the library already has. */
  name: string;
  title: string;
  /** Tells the agent when to call it and what it gets back. */
  description: string;
  input: S;
  /** "write" tools are left out for agents that were connected as read-only. */
  access: "read" | "write";
  /** Answers in text. Throw a Refusal to tell the agent why it can't. */
  run: (input: z.infer<S>, ctx: McpContext) => string | Promise<string>;
};

export type Extension = {
  name: string;
  sites?: Site[];
  tools?: Tool[];
  /** Looks at code for check_code. `line` counts from 1. */
  check?: (code: string, style: Item<"style"> | null) => Finding[];
  /** Changes or refuses what is about to be saved, whoever is saving it. */
  beforeSave?: (drafts: Draft[]) => Draft[] | Promise<Draft[]>;
};

/** What a file in extensions/ exports: an extension, or a function that makes one from these. */
export type Kit = { z: typeof z; Refusal: typeof Refusal };
