import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { CLASSES, designCss } from "../src/design";
import { pattern } from "../src/rules";
import { company, git } from "./helpers";

const card = (text = "Note") => ({ name: "note-card", made_here: true, code: `export const NoteCard = () => <p>${text}</p>;` });

describe("a company's library", () => {
  const acme = company();
  const { olivia } = acme;
  let agent: Awaited<ReturnType<typeof olivia.agent>>;
  let page: Awaited<ReturnType<typeof olivia.gallery>>;
  before(async () => {
    page = await olivia.gallery();
    assert.equal((await page.get("/data/library.json")).data.ready, false);
    const { status, text } = await page.post("setup", { name: "Acme", style: "cobalt", sets: [] });
    assert.equal(status, 200, text);
    agent = await olivia.agent();
  });
  after(() => acme.end());

  test("is set up from the gallery, and shared", async () => {
    const { data } = await page.get("/data/library.json");
    assert.equal(data.name, "Acme");
    assert.equal(data.style, "cobalt");
    assert.match(olivia.read("guides/house-rules.md")!, /^---\n/);
    assert.ok(!existsSync(join(olivia.root, "skills")), "skills are only added when asked for");
    assert.equal(git(olivia.root, "rev-parse", "HEAD"), git(acme.github, "rev-parse", "main"));
    assert.equal(git(olivia.root, "status", "--porcelain"), "");
  });

  test("adds components from a name, a command and a page, with what they are built from", async () => {
    const added = await agent.tool("add_component", { from: ["@shifu/price-card", "npx shadcn@latest add https://magicui.design/r/marquee.json"] });
    assert.match(added, /Added: .*price-card/);
    assert.match(added, /button/);
    assert.match(added, /marquee/);
    // This page's address isn't the component's name, so its install command is read.
    const odd = await agent.tool("add_component", { from: ["https://odd.test/components/fancy-thing"] });
    assert.match(odd, /Added: fancy/);
    assert.match(odd, /licence not known/);
    // Shifu's "muted" text takes the name that other sites use, and the code says where it came from.
    assert.match(olivia.read("components/button/button.tsx")!, /^\/\/ From https:\/\/design\.shifulab\.com\/r\/button\.json \(MIT\)\n.*text-muted-foreground/);
    assert.match(await agent.tool("get_item", { names: ["price-card"] }), /export const PriceCard[\s\S]*export const Button/);
  });

  test("keeps two sites' components with the same name apart", async () => {
    // The toolbar's registry entry doesn't say it needs a button, but its code does.
    assert.match(await agent.tool("add_component", { from: ["https://magicui.design/r/toolbar.json"] }), /button-magicui/);
    assert.match(olivia.read("components/toolbar/toolbar.tsx")!, /from "@\/components\/ui\/button-magicui"/);
    assert.match(olivia.read("components/button/button.tsx")!, /export const Button/);
    assert.ok(olivia.read("components/button-magicui/button-magicui.tsx"));
  });

  test("keeps the good links when one is bad", async () => {
    const said = await agent.tool("add_component", { from: ["@shifu/nope", "@shifu/button"] });
    assert.match(said, /@shifu\/nope wasn't added/);
    assert.match(said, /Already here.*button/);
  });

  test("gives agents the style, rules and parts to build with", async () => {
    const start = await agent.tool("start_building", { task: "a pricing page" });
    assert.match(start, /--primary: #164cf4/);
    // Names that other sites' components use are filled in from the company's colours.
    assert.match(start, /--card: var\(--surface\)/);
    assert.match(start, /--muted-foreground: #666666/);
    assert.match(start, /price-card/);
    assert.match(start, /House rules/);
    const findings = await agent.tool("check_code", { code: `<button className="bg-blue-500">Buy</button>` });
    assert.match(findings, /bg-blue-500/);
    assert.match(findings, /"button"/);
  });

  test("keeps an index the shadcn command can install from", async () => {
    const { items } = JSON.parse(olivia.read("registry.json")!);
    const item = items.find((i: { name: string }) => i.name === "price-card");
    assert.deepEqual(item.registryDependencies, ["acme/design/button"]);
    assert.deepEqual(item.files, [{ path: "components/price-card/price-card.tsx", type: "registry:ui", target: "components/ui/price-card.tsx" }]);
    for (const i of items) for (const f of i.files ?? []) assert.ok(olivia.read(f.path), f.path);
    assert.match(olivia.run("check"), /are fine/);
    assert.match(await agent.tool("get_item", { names: ["price-card"] }), /npx shadcn@latest add acme\/design\/price-card/);
  });

  test("writes design.md and design.css for agents without the tools", async () => {
    const md = olivia.read("design.md")!;
    assert.match(md, /^---\nname: acme-design\ndescription: "How Acme designs/);
    assert.match(md, /\| primary \| `#164cf4` \|/);
    assert.match(md, /Patterns to avoid/);
    assert.match(md, /- `price-card`: /);
    assert.match(md, /npx shadcn@latest add acme\/design\/name/);
    // Patterns are for check_code, and names that point at other names are worked out.
    assert.doesNotMatch(md, /<!-- check|\| `var\(/);
    const css = olivia.read("design.css")!;
    assert.match(css, /--primary: #164cf4/);
    for (const name of CLASSES) assert.ok(css.includes(`.${name}`) && md.includes(`\`${name}\``), name);
    for (const [, name] of css.matchAll(/\.(ds-[a-z]+)/g)) assert.ok(CLASSES.has(name), name);
    const alone = await agent.tool("start_building", { task: "a renewal proposal", page: true });
    assert.ok(alone.includes(join(olivia.root, "design.css")) && alone.includes("ds-opening"));
    assert.doesNotMatch(alone, /--primary: #164cf4|price-card/);
    assert.equal((await page.get("/design.md")).text, md);
  });

  test("keeps a correction as a rule, and checks what a pattern can find", async () => {
    assert.match(await agent.tool("save_rule", { rule: "Tables use the full width of the page." }), /Kept: corrections/);
    const word = { rule: 'Say "clients", never "users".', find: "\\busers?\\b", wrong: "<p>Our users</p>" };
    assert.match(await agent.tool("save_rule", word), /REFUSED Send a line/);
    assert.match(await agent.tool("save_rule", { ...word, right: "<p>Users</p>" }), /REFUSED The pattern also finds/);
    assert.match(await agent.tool("save_rule", { ...word, find: "(a+)+b", right: "x" }), /REFUSED That pattern can't be used/);
    assert.match(await agent.tool("save_rule", { ...word, right: "<p>Our clients</p>" }), /check_code points it out/);
    assert.match(olivia.read("guides/corrections.md")!, /^---[\s\S]*always: true[\s\S]*- Tables use[^\n]*\n- Say "clients", never "users"\. <!-- check: \/\\busers\?\\b\/iu? -->\n$/);
    assert.match(await agent.tool("check_code", { code: "<p>\nOur Users</p>" }), /Line 2: This breaks a rule in "Corrections": Say "clients"/);
    const start = await agent.tool("start_building", {});
    assert.match(start, /Say "clients", never "users"\.\n/);
    assert.match(olivia.read("design.md")!, /Say "clients"/);
    // A better version takes the old one's place.
    assert.match(await agent.tool("save_rule", { rule: "Make tables look clean.", instead_of: "Tables use the full width of the page." }), /"clean" can be read many ways/);
    assert.doesNotMatch(olivia.read("guides/corrections.md")!, /full width/);
    // Writing the guide again without its checks is noticed.
    assert.match(await agent.tool("save_guide", { name: "corrections", content: "- Say clients." }), /1 of its rules had a check that is gone/);
  });

  test("finds generated-looking patterns, and names that design.css doesn't have", async () => {
    const code = `<body class="ds-page">\n<h1 class="ds-title bg-clip-text">Seamless \u2014 and fast</h1>\n<p class="ds-hero" style="font-size: 13px">Hi</p>\n<table class="ds-table"></table>`;
    const found = await agent.tool("check_code", { code });
    for (const said of [/Line 2: .*gradient/, /Line 2: .*Long dashes/, /Line 2: .*Empty words/, /Line 3: ds-hero isn't in design\.css/, /Line 3: This page sets its own type/]) assert.match(found, said);
    assert.doesNotMatch(found, /Line 4/);
    olivia.write("page.html", code);
    assert.throws(() => olivia.run("check", "page.html"), (e: { stdout: string }) => /page\.html:2: .*gradient[\s\S]*to look at/.test(e.stdout));
    rmSync(join(olivia.root, "page.html"));
  });

  test("a teammate gets changes and makes their own", async () => {
    const max = acme.clone("max");
    const his = await max.agent();
    assert.match(await his.tool("save_component", card()), /Saved: note-card/);
    const hers = await olivia.agent();
    assert.match(await hers.tool("get_item", { names: ["note-card"] }), /NoteCard/);
    assert.match(await hers.tool("item_history", { name: "note-card" }), /Add note-card, by max/);

    // Both save at once, from the same starting point.
    const [a, b] = await Promise.all([his.tool("save_guide", { name: "photos", content: "Daylight only." }), hers.tool("save_guide", { name: "voice", content: "Short words." })]);
    assert.match(a, /^Saved/);
    assert.match(b, /^Saved/);
    const files = git(acme.github, "ls-tree", "-r", "--name-only", "main");
    assert.match(files, /guides\/photos\.md/);
    assert.match(files, /guides\/voice\.md/);
  });

  test("undoes a change and a removal", async () => {
    await agent.tool("save_component", { name: "button", code: "export const Button = () => <button>Changed</button>;" });
    assert.match(olivia.read("components/button/button.tsx")!, /Changed/);
    const [, before] = (await agent.tool("item_history", { name: "button" })).split("\n").map((l) => l.match(/^- (\w+)/)![1]);
    assert.match(await agent.tool("restore_version", { name: "button", version: before }), /Back to/);
    assert.doesNotMatch(olivia.read("components/button/button.tsx")!, /Changed/);

    assert.match(await agent.tool("remove_item", { name: "button" }), /REFUSED price-card is built with button/);
    await agent.tool("remove_item", { name: "marquee" });
    assert.ok(!existsSync(join(olivia.root, "components/marquee")));
    const [gone] = (await agent.tool("item_history", { name: "marquee" })).match(/\w{7,}/)!;
    assert.match(await agent.tool("restore_version", { name: "marquee", version: gone }), /Back to/);
    assert.match(olivia.read("components/marquee/marquee.tsx")!, /Marquee/);
    assert.match(olivia.run("check"), /are fine/);
  });

  test("leaves work in progress alone", async () => {
    olivia.write("components/button/button.tsx", "// half done\n");
    olivia.write("notes.txt", "mine");
    assert.match(await agent.tool("save_component", { name: "button", code: "export const Button = 1;" }), /REFUSED Someone is editing this/);
    assert.match(await agent.tool("save_guide", { name: "layout", content: "Twelve columns." }), /^Saved/);
    assert.equal(olivia.read("components/button/button.tsx"), "// half done\n");
    assert.equal(git(olivia.root, "status", "--porcelain"), "M components/button/button.tsx\n?? notes.txt");
    git(olivia.root, "checkout", "components/button/button.tsx");
  });

  test("suggests when GitHub doesn't allow a direct change", async () => {
    acme.protect();
    const said = await agent.tool("save_guide", { name: "motion", content: "Slow and small." });
    assert.match(said, /Sent for approval: motion.*https:\/\/github\.com\/acme\/design\/compare\/main\.\.\.suggest%2Fmotion-/);
    assert.equal(olivia.read("guides/motion.md"), null);
    assert.match(await agent.tool("list_suggestions"), /Add motion, by Olivia/);
    // Accepted on GitHub, it arrives like any other change.
    acme.unprotect();
    git(olivia.root, "push", "--quiet", "origin", `refs/remotes/origin/${git(olivia.root, "branch", "-r").match(/origin\/(suggest\/motion\S*)/)![1]}:refs/heads/main`);
    const later = await olivia.agent();
    assert.match(await later.tool("get_item", { names: ["motion"] }), /Slow and small/);

    acme.protect(true);
    assert.match(await agent.tool("save_guide", { name: "icons", content: "Outlined." }), /REFUSED You can read this library but not change it/);
    acme.unprotect();
    assert.equal(git(olivia.root, "status", "--porcelain"), "?? notes.txt");
  });

  test("asks for review when the company wants that", async () => {
    await page.post("settings", { review: true });
    assert.match(await agent.tool("save_component", { name: "note-card", code: "export const NoteCard = () => <b />;" }), /Sent for approval/);
    assert.doesNotMatch(olivia.read("components/note-card/note-card.tsx")!, /<b \/>/);
    await page.post("settings", { review: false });
  });

  test("keeps working when GitHub can't be reached", async () => {
    renameSync(acme.github, `${acme.github}.away`);
    assert.match(await agent.tool("save_guide", { name: "offline", content: "Still here." }), /Saved on this computer only/);
    renameSync(`${acme.github}.away`, acme.github);
    assert.match(await agent.tool("save_guide", { name: "online", content: "Back." }), /^Saved: online/, agent.errors());
    assert.match(git(acme.github, "ls-tree", "-r", "--name-only", "main"), /guides\/offline\.md/);
  });

  test("reads files written by hand", async () => {
    olivia.write("components/by-hand/by-hand.tsx", "export const ByHand = () => <hr />;\n");
    olivia.write("components/broken/component.json", "{ nope");
    assert.match(await agent.tool("get_item", { names: ["by-hand"] }), /ByHand/);
    assert.throws(() => olivia.run("check"), (e: { stdout: string }) => /components\/broken/.test(e.stdout));
    git(olivia.root, "clean", "-fdq", "components");
  });

  test("a read-only agent can't change anything", async () => {
    const reader = await olivia.agent("--read-only");
    const { result } = await reader.rpc("tools/list");
    assert.ok(result.tools.length >= 5);
    assert.ok(!result.tools.some((t: { name: string }) => /add|save|remove|restore/.test(t.name)));
  });

  test("the gallery only takes changes from itself", async () => {
    const body = { name: "button", evenIfUsed: true };
    for (const origin of ["https://evil.test", "null", page.url.replace("localhost", "127.0.0.1")]) assert.equal((await page.post("remove", body, { origin })).status, 403, origin);
    assert.equal((await page.post("remove", body, { "content-type": "text/plain" })).status, 403);
    // A website that points its own name at this computer, and a preview, both get nothing.
    const port = new URL(page.url).port;
    const ask = (host: string, path: string) => execFileSync("curl", ["-s", "--noproxy", "*", "-o", "-", "-w", "%{http_code}", "-H", `Host: ${host}:${port}`, `http://127.0.0.1:${port}${path}`], { encoding: "utf8" });
    assert.match(ask("evil.test", "/data/library.json"), /403$/);
    assert.match(ask("127.0.0.1", "/data/library.json"), /302$/);
    assert.match(ask("127.0.0.1", "/frame.html"), /200$/);
    assert.equal((await page.get("/frame.html")).status, 404);
    assert.ok(olivia.read("components/button/button.tsx"));
  });

  test("a save can't leave the library's folders", async () => {
    for (const path of ["../../library.mjs", "a/../../../library.mjs", "../../.git/hooks/pre-commit"])
      await agent.tool("save_component", { name: "sneaky", made_here: true, code: "export const A = 1;", files: [{ path, content: "bad" }] });
    assert.doesNotMatch(olivia.read("library.mjs")!, /^bad/);
    assert.ok(!existsSync(join(olivia.root, ".git/hooks/pre-commit")));
    for (const name of ["../x", ".git", ""]) await agent.tool("save_guide", { name, content: "bad" });
    assert.match(git(olivia.root, "ls-files"), /^components[\s\S]*$/);
  });

  test("connects the agents on a computer", () => {
    mkdirSync(join(acme.home, "bin"), { recursive: true });
    mkdirSync(join(acme.home, ".cursor"), { recursive: true });
    writeFileSync(join(acme.home, ".cursor/mcp.json"), `{"mcpServers":{"other":{"command":"x"}}}`);
    writeFileSync(join(acme.home, "bin/claude"), `#!/bin/sh\necho "$@" > "${acme.home}/said"\n`, { mode: 0o755 });
    const out = olivia.run("connect");
    assert.match(out, /✓ Claude Code/);
    assert.match(out, /✓ Cursor/);
    const { mcpServers } = JSON.parse(acme.copy(acme.home).read(".cursor/mcp.json")!);
    assert.deepEqual(Object.keys(mcpServers), ["other", "acme"]);
    assert.match(acme.copy(acme.home).read("said")!, /mcp add --scope user acme -- node .*library\.mjs mcp/);
  });

  test("loads the company's own extensions", async () => {
    olivia.write(
      "extensions/tickets.mjs",
      `export default ({ z }) => ({ name: "tickets", tools: [{ name: "open_ticket", title: "Open", description: "Opens one.", access: "write", input: z.object({ about: z.string() }), run: ({ about }) => "Opened: " + about }], check: (code) => code.includes("marquee") ? [{ line: 1, problem: "No marquees.", fix: "Stop." }] : [] });`,
    );
    olivia.write("extensions/bad.mjs", "export default 1 +");
    const its = await olivia.agent();
    assert.equal(await its.tool("open_ticket", { about: "x" }), "Opened: x");
    assert.match(await its.tool("check_code", { code: "<marquee />" }), /No marquees/);
    assert.match(its.errors(), /bad\.mjs was left out/);
  });
});

describe("a public library", () => {
  const acme = company();
  const olivia = acme.olivia.as({ TEST_PUBLIC: "1" });
  after(() => acme.end());

  test("only takes what it may pass on, unless a person has read the licence", async () => {
    const page = await olivia.gallery();
    await page.post("setup", { name: "Acme", style: "cobalt" });
    const agent = await olivia.agent();
    assert.match(await agent.tool("add_component", { from: ["@shifu/button"] }), /^Added/);
    assert.match(await agent.tool("add_component", { from: ["https://odd.test/r/fancy.json"] }), /REFUSED This library is public/);
    const { data } = await page.post("add", { from: "https://odd.test/r/fancy.json" });
    assert.equal(data.ask[0].name, "fancy");
    assert.equal(olivia.read("components/fancy/fancy.tsx"), null);
    await page.post("add", { from: "https://odd.test/r/fancy.json", cleared: true });
    assert.ok(olivia.read("components/fancy/fancy.tsx"));
  });

  test("can be published as plain files, without what isn't cleared", async () => {
    olivia.write("components/secret/secret.tsx", "export const Secret = () => null;");
    olivia.write("components/secret/component.json", JSON.stringify({ source: "https://x.test", files: [{ file: "secret.tsx", path: "components/ui/secret.tsx", type: "registry:ui" }] }));
    assert.match(olivia.run("build", "out"), /Left out.*secret/);
    const all = JSON.parse(olivia.read("out/data/library.json")!);
    assert.equal(all.local, false);
    assert.ok(all.items.some((i: { name: string }) => i.name === "button"));
    assert.ok(olivia.read("out/data/items/button.json"));
    assert.equal(olivia.read("out/data/items/secret.json"), null);
    assert.ok(olivia.read("out/index.html") !== null);
    assert.match(olivia.read("out/design.md")!, /- `button`/);
    assert.doesNotMatch(olivia.read("out/design.md")!, /secret/);
    assert.ok(olivia.read("out/design.css"));
    assert.throws(() => olivia.run("build", "."));
  });
});

test("every host's settings build the gallery, even before it is set up", () => {
  const { olivia, end } = company();
  const home = join(import.meta.dirname, "../..");
  const wrangler = JSON.parse(readFileSync(join(home, "wrangler.jsonc"), "utf8").replace(/^\/\/.*$/gm, ""));
  const vercel = JSON.parse(readFileSync(join(home, "vercel.json"), "utf8"));
  const netlify = readFileSync(join(home, "netlify.toml"), "utf8");
  assert.deepEqual([wrangler.build.command, wrangler.assets.directory], ["node library.mjs build", "site"]);
  assert.deepEqual([vercel.buildCommand, vercel.outputDirectory], ["node library.mjs build", "site"]);
  assert.match(netlify, /command = "node library\.mjs build"\n {2}publish = "site"/);
  olivia.run("build");
  assert.equal(JSON.parse(olivia.read("site/data/library.json")!).ready, false);
  end();
});

test("design.css works for a style that lacks things", () => {
  const css = designCss({ name: "Acme */ x", slug: "acme", style: null, review: false }, null);
  assert.match(css, /--background: #ffffff/);
  assert.equal(css.split("*/")[0].includes("x: the look"), true);
  assert.equal(typeof pattern("(\\w+)*x"), "string");
  assert.equal(typeof pattern("a|"), "string");
});

test("can be set up from the command line, once", () => {
  const acme = company();
  assert.throws(() => acme.olivia.run("setup", "Acme", "--style", "nope"), (e: { stderr: string }) => /There is no nope/.test(e.stderr));
  assert.match(acme.olivia.run("setup", "Acme Tools", "--style", "cobalt"), /Acme Tools is ready/);
  assert.deepEqual(JSON.parse(acme.olivia.read("library.json")!), { name: "Acme Tools", style: "cobalt" });
  assert.throws(() => acme.olivia.run("setup", "Other"), (e: { stderr: string }) => /already set up, as Acme Tools/.test(e.stderr));
  acme.end();
});

test("works in a folder that isn't a git repository", async () => {
  const acme = company();
  const root = join(acme.home, "plain");
  mkdirSync(root);
  writeFileSync(join(root, "library.mjs"), acme.olivia.read("library.mjs")!);
  const agent = await acme.copy(root).agent();
  assert.match(await agent.tool("save_component", card()), /^Saved/);
  await agent.tool("remove_item", { name: "note-card" });
  assert.ok(!existsSync(join(root, "components/note-card")));
  acme.end();
});

test("the extension in CONTRIBUTING.md works", async () => {
  const acme = company();
  const example = acme.copy(join(import.meta.dirname, "../..")).read("CONTRIBUTING.md")!.match(/```js\n([\s\S]*?)```/)![1];
  acme.olivia.write("extensions/ours.mjs", example);
  const agent = await acme.olivia.agent();
  assert.match(await agent.tool("brand_photos", { subject: "teams" }), /q=teams/);
  assert.match(await agent.tool("check_code", { code: "<p>Lorem ipsum</p>" }), /Placeholder text/);
  assert.match(await agent.tool("save_component", card()), /REFUSED Say in one sentence what note-card is/);
  acme.end();
});
