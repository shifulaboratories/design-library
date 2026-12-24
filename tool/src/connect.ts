/** Puts the library in the agents on this computer. */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Library } from "./store";

export type Agent = { name: string; how: "command" | "file"; text: string; where?: string };

const quoted = (s: string) => (/^[\w@%+=:,./~-]+$/.test(s) ? s : `"${s.replace(/(["$`\\])/g, "\\$1")}"`);

const entry = (tool: string) => ({ command: "node", args: [tool, "mcp"] });

/** How to connect each agent by hand. `tool` is where library.mjs is. */
export function agents(library: Library, tool: string): Agent[] {
  const id = library.settings.slug;
  const file = JSON.stringify({ mcpServers: { [id]: entry(tool) } }, null, 2);
  return [
    { name: "Claude Code", how: "command", text: `claude mcp add --scope user ${id} -- node ${quoted(tool)} mcp` },
    { name: "Codex", how: "command", text: `codex mcp add ${id} -- node ${quoted(tool)} mcp` },
    { name: "Cursor", how: "file", text: file, where: "~/.cursor/mcp.json" },
    { name: "Claude Desktop", how: "file", text: file, where: "Settings, Developer, Edit Config" },
    { name: "VS Code", how: "command", text: `code --add-mcp ${quoted(JSON.stringify({ name: id, ...entry(tool) }))}` },
  ];
}

/** What to send a teammate. Their agent does the rest. */
export function invitation(library: Library): string | null {
  const r = library.git.remote;
  if (!r) return null;
  return `Set up our design library, ${library.settings.name}. Clone https://${r.host}/${r.owner}/${r.repo} to a folder where it can stay, like ~/${r.repo}, then run "node library.mjs connect" in it. After that, use its tools whenever you build an interface for us.`;
}

const run = (command: string, args: string[]) =>
  new Promise<{ ok: boolean; missing: boolean; said: string }>((done) =>
    execFile(command, args, { timeout: 20_000, shell: false }, (e, out, err) => done({ ok: !e, missing: (e as NodeJS.ErrnoException | null)?.code === "ENOENT", said: `${out}${err}`.trim() })),
  );

/** Connects the agents it finds. Says what it did for each, and leaves everything else in their settings alone. */
export async function connect(library: Library, tool: string): Promise<{ name: string; ok: boolean; said: string }[]> {
  const id = library.settings.slug;
  const done: { name: string; ok: boolean; said: string }[] = [];
  for (const [name, command, scope] of [
    ["Claude Code", "claude", ["--scope", "user"]],
    ["Codex", "codex", []],
  ] as [string, string, string[]][]) {
    let got = await run(command, ["mcp", "add", ...scope, id, "--", "node", tool, "mcp"]);
    if (got.missing) continue;
    if (!got.ok && /already exists/i.test(got.said)) {
      await run(command, ["mcp", "remove", ...scope, id]);
      got = await run(command, ["mcp", "add", ...scope, id, "--", "node", tool, "mcp"]);
    }
    done.push({ name, ok: got.ok, said: got.ok ? "Connected. Start a new session to use it." : got.said.split("\n")[0] });
  }
  const cursor = join(homedir(), ".cursor");
  if (existsSync(cursor)) {
    const path = join(cursor, "mcp.json");
    try {
      const now = existsSync(path) ? JSON.parse((await readFile(path, "utf8")) || "{}") : {};
      await mkdir(cursor, { recursive: true });
      await writeFile(path, `${JSON.stringify({ ...now, mcpServers: { ...now.mcpServers, [id]: entry(tool) } }, null, 2)}\n`);
      done.push({ name: "Cursor", ok: true, said: "Connected." });
    } catch {
      done.push({ name: "Cursor", ok: false, said: "Its mcp.json couldn't be read, so it was left as it is." });
    }
  }
  return done;
}
