/** Writes the gallery as plain files, for GitHub Pages or any other static host. Nothing can be changed there. */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { ASSETS } from "./assets";
import { designCss, designMd } from "./design";
import { catalogue, detail } from "./serve";
import { usualStyle, type Library } from "./store";
import { Refusal } from "./types";

export async function build(library: Library, to: string, everything: boolean) {
  const out = resolve(library.root, to);
  if (out === resolve(library.root) || library.root.startsWith(out)) throw new Refusal("Choose an empty folder to build into.");
  const all = catalogue(library, !everything);
  await rm(join(out, "data"), { recursive: true, force: true });
  await mkdir(join(out, "data", "items"), { recursive: true });
  for (const [file, text] of Object.entries(ASSETS)) await writeFile(join(out, file), text);
  await writeFile(join(out, "data", "library.json"), JSON.stringify({ ...all, local: false, frames: "" }));
  for (const i of all.items) await writeFile(join(out, "data", "items", `${i.name}.json`), JSON.stringify(detail(library, i.name)));
  // The one address to give to agents that can't use the library's tools.
  const { settings } = library;
  const items = library.list().filter((i) => everything || i.shareable);
  const style = usualStyle(items, settings);
  await writeFile(join(out, "design.md"), designMd(settings, items, style, library.git.remote));
  await writeFile(join(out, "design.css"), designCss(settings, style));
  // Stops GitHub Pages from running the files through Jekyll.
  await writeFile(join(out, ".nojekyll"), "");
  const left = library.list().filter((i) => !everything && !i.shareable && !i.helper).map((i) => i.name);
  return { out, count: all.items.length, left };
}
