/** node library.mjs: opens the gallery, serves agents, and a few small jobs. */
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { build } from "./build";
import { connect } from "./connect";
import { loadExtensions } from "./extensions";
import { Fetcher } from "./fetch-remote";
import { Gallery } from "./gallery";
import { mcpServer } from "./mcp";
import { findings, review } from "./review";
import { actions } from "./setup";
import { COMPONENT_SETS, STYLES } from "./starters";
import { Library } from "./store";
import { Refusal } from "./types";

declare const VERSION: string;
const LATEST = "https://raw.githubusercontent.com/shifulaboratories/design-library/main/library.mjs";
const HELP = `Design Library ${VERSION}

  node library.mjs            Open the gallery
  node library.mjs setup      Set up a new library without the gallery. See below
  node library.mjs connect    Add the library to the agents on this computer
  node library.mjs check      Read every file and say what is wrong. Name files to check those against the style
  node library.mjs index      Make registry.json, design.md and design.css again, after editing files by hand
  node library.mjs build      Write the gallery as a website, into site/
  node library.mjs update     Get the newest version of this tool
  node library.mjs mcp        What agents run. Add --read-only to stop them changing the library

Setting up:  node library.mjs setup "Acme" --style cobalt --with basics,website
  Styles:      ${STYLES.map((s) => s.slug).join(", ")}
  Components:  ${COMPONENT_SETS.map((s) => s.slug).join(", ")}
  Optional:    skills
`;

const tool = fileURLToPath(import.meta.url);
const root = process.env.LIBRARY_DIR ? resolve(process.env.LIBRARY_DIR) : dirname(tool);
const [command = "open", ...rest] = process.argv.slice(2);

const saved = new Map<string, string>();
const cache = { get: async (k: string) => saved.get(k) ?? null, put: async (k: string, v: string) => void saved.set(k, v) };
const fetcher = () => new Fetcher(fetch, cache);

async function main() {
  if (["help", "--help", "-h"].includes(command)) return console.log(HELP);
  if (["version", "--version", "-v"].includes(command)) return console.log(VERSION);
  // Agents read what an MCP server prints, so everything else it has to say goes to the error stream.
  if (command === "mcp") console.log = console.error;
  await loadExtensions(root);
  const library = await new Library(root).open();
  const gallery = new Gallery(library, fetcher, tool, Number(process.env.PORT) || undefined);

  if (command === "open") {
    const url = await gallery.open();
    console.log(`\n  ${library.ready ? library.settings.name : "Your design library"} is open at ${url}\n  Press Ctrl+C to stop.\n`);
    if (!process.env.CI && !rest.includes("--quiet")) browse(url);
  } else if (command === "mcp") {
    void library.refresh();
    const server = mcpServer({
      library,
      fetcher,
      mayWrite: !rest.includes("--read-only"),
      gallery: async () => {
        const url = await gallery.open().catch(() => null);
        gallery.aside();
        return url;
      },
    });
    await server.connect(new StdioServerTransport());
    process.stdin.on("close", () => process.exit(0));
  } else if (command === "setup") {
    const option = (name: string) => (rest.includes(name) ? (rest[rest.indexOf(name) + 1] ?? "") : "");
    const [name] = rest;
    if (!name || name.startsWith("-")) throw new Refusal(`Give it a name: node library.mjs setup "Acme"`);
    if (library.ready) throw new Refusal(`This library is already set up, as ${library.settings.name}.`);
    const sets = option("--with").split(",").filter(Boolean);
    const unknown = [...sets.filter((s) => s !== "skills" && !COMPONENT_SETS.some((c) => c.slug === s)), ...(option("--style") && !STYLES.some((s) => s.slug === option("--style")) ? [option("--style")] : [])];
    if (unknown.length) throw new Refusal(`There is no ${unknown.join(" or ")} to start with. Run node library.mjs help to see what there is.`);
    const { outcome, notes, names } = await actions(library, fetcher, tool).setup({ name, style: option("--style") || "soft", sets });
    for (const n of notes ?? []) console.log(n);
    console.log(`${name} is ready, with ${names?.length ?? 0} things in it.${outcome?.now === "kept" ? ` ${outcome.why}` : ""}${outcome?.now === "suggested" ? ` It needs someone's OK: ${outcome.url}` : ""}`);
  } else if (command === "connect") {
    const done = await connect(library, tool);
    if (!done.length) console.log("No agents found here. Run node library.mjs and choose Connect to see how to add it by hand.");
    for (const { name, ok, said } of done) console.log(`${ok ? "✓" : "✗"} ${name}: ${said}`);
  } else if (command === "check") {
    if (rest.length) {
      let count = 0;
      for (const file of rest) {
        const found = review(library, await readFile(file, "utf8").catch(() => Promise.reject(new Refusal(`${file} can't be read.`))));
        count += found.length;
        for (const line of findings(found, `${file}:`)) console.log(line);
      }
      console.log(count ? `${count} to look at.` : "Nothing to fix.");
      process.exitCode = count ? 1 : 0;
      return;
    }
    const wrong = [...library.broken];
    for (const [file, text] of library.made()) if ((await readFile(join(root, file), "utf8").catch(() => null)) !== text) wrong.push(`${file} is out of date. Run node library.mjs index.`);
    console.log(wrong.length ? wrong.join("\n") : `All ${library.list().length} items are fine.`);
    process.exitCode = wrong.length ? 1 : 0;
  } else if (command === "index") {
    const made = [...library.made()];
    for (const [file, text] of made) await writeFile(join(root, file), text!);
    console.log(`Up to date: ${made.map(([file]) => file).join(", ")}.`);
  } else if (command === "build") {
    const { out, count, left } = await build(library, rest.find((r) => !r.startsWith("-")) ?? "site", rest.includes("--everything"));
    console.log(`Wrote ${count} items to ${out}.`);
    if (left.length) console.log(`Left out, because nobody has checked that their licence lets you publish them: ${left.join(", ")}. For a site only your company can open, add --everything.`);
  } else if (command === "update") {
    const got = await fetch(LATEST, { signal: AbortSignal.timeout(30_000) });
    const text = await got.text();
    if (!got.ok || !text.includes("// Design Library.")) throw new Refusal("The newest version couldn't be downloaded. Try again later.");
    if (text === (await readFile(tool, "utf8"))) return console.log(`You have the newest version, ${VERSION}.`);
    await writeFile(tool, text);
    console.log("Updated library.mjs. Look it over with git diff, then commit it so everyone gets it.");
  } else {
    console.log(HELP);
    process.exitCode = 1;
  }
}

function browse(url: string) {
  const [name, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  spawn(name as string, args as string[], { stdio: "ignore", detached: true, cwd: homedir() || tmpdir() })
    .on("error", () => {})
    .unref();
}

main().catch((e) => {
  console.error(e instanceof Refusal ? e.message : e);
  process.exit(1);
});
