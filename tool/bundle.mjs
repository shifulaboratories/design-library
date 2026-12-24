/** Makes library.mjs: the whole tool in one file, so nobody has to install anything to use it. */
import { readFile } from "node:fs/promises";
import { build } from "esbuild";

const { version } = JSON.parse(await readFile(new URL("package.json", import.meta.url), "utf8"));
const path = (p) => new URL(p, import.meta.url).pathname;
await build({
  entryPoints: [path("src/main.ts")],
  outfile: process.argv[2] ?? path("../library.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  legalComments: "eof",
  define: { VERSION: JSON.stringify(version) },
  plugins: [{ name: "gallery", setup: (b) => b.onLoad({ filter: /\/gallery\/[^/]+$/ }, async ({ path }) => ({ contents: await readFile(path, "utf8"), loader: "text" })) }],
  banner: { js: '#!/usr/bin/env node\n// Internal Design Library. MIT licence. Made from the files in tool/: https://github.com/shifulaboratories/design-library\nimport { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});
