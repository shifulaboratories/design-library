import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import type { Extension, Kit } from "../extend";
import { Refusal } from "../types";
import { accessibility } from "./accessibility";
import { sites } from "./sites";

/** Every extension in use: the ones that ship with the library, then the company's own. */
export const extensions: Extension[] = [sites, accessibility];

/** Loads the company's own, from the extensions folder of its library. A broken one is skipped and said out loud. */
export async function loadExtensions(root: string) {
  const folder = join(root, "extensions");
  if (!existsSync(folder)) return;
  for (const file of (await readdir(folder)).filter((f) => /\.m?js$/.test(f)).sort()) {
    try {
      const { default: made } = await import(pathToFileURL(join(folder, file)).href);
      const extension: Extension = typeof made === "function" ? await made({ z, Refusal } satisfies Kit) : made;
      if (!extension?.name) throw new Error("it has no name");
      if (!extensions.some((e) => e.name === extension.name)) extensions.push(extension);
    } catch (e) {
      console.error(`[library] extensions/${file} was left out: ${(e as Error).message}`);
    }
  }
}
