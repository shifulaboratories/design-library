/** Runs the real library.mjs the way people and agents do, on real git repositories in a temporary folder. */
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const LIBRARY = join(import.meta.dirname, "../../library.mjs");
const SITES = join(import.meta.dirname, "sites.mjs");
for (const k of Object.keys(process.env)) if (/^GIT_(AUTHOR|COMMITTER)_/.test(k)) delete process.env[k];
let port = 5200 + (process.pid % 300) * 30;

/** Runs git with the settings of the company that the folder belongs to. */
export const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: join(cwd.match(/^.*?company-\w+/)![0], "gitconfig") } }).trim();

export function company() {
  const home = mkdtempSync(join(tmpdir(), "company-"));
  const github = join(home, "github.git");
  const children: ChildProcess[] = [];
  // Git reads this in place of the person's own settings, and sends github.com to a folder.
  const config = join(home, "gitconfig");
  writeFileSync(config, `[user]\n\tname = Olivia\n\temail = olivia@acme.test\n[init]\n\tdefaultBranch = main\n[url "${github}"]\n\tinsteadOf = https://github.com/acme/design\n`);
  git(home, "init", "--quiet", "--bare", github);

  const env = (more = {}) => ({ ...process.env, HOME: home, PATH: `${home}/bin:${process.env.PATH}`, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: "1", NODE_OPTIONS: `--import ${SITES}`, CI: "1", PORT: String((port += 30)), ...more });

  /** Someone's copy of the library. */
  function clone(name: string) {
    const root = join(home, name);
    git(home, "clone", "--quiet", "https://github.com/acme/design", root);
    git(root, "config", "user.name", name);
    return copy(root);
  }
  function copy(root: string, more: Record<string, string> = {}) {
    const tool = join(root, "library.mjs");
    return {
      root,
      read: (path: string) => (existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : null),
      write: (path: string, text: string) => (mkdirSync(join(root, path, ".."), { recursive: true }), writeFileSync(join(root, path), text)),
      run: (...args: string[]) => execFileSync("node", [tool, ...args], { cwd: root, env: env(more), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }),
      as: (vars: Record<string, string>) => copy(root, { ...more, ...vars }),

      async agent(...flags: string[]) {
        const child = spawn("node", [tool, "mcp", ...flags], { cwd: home, env: env(more), stdio: ["pipe", "pipe", "pipe"] });
        children.push(child);
        let err = "";
        child.stderr!.on("data", (d) => (err += d));
        const waiting = new Map<number, (m: any) => void>();
        createInterface({ input: child.stdout! }).on("line", (l) => {
          const m = JSON.parse(l);
          waiting.get(m.id)?.(m);
        });
        child.on("exit", () => waiting.forEach((f) => f({ error: { message: `The library stopped. ${err}` } })));
        let id = 0;
        const rpc = (method: string, params: object = {}) =>
          new Promise<any>((done) => {
            waiting.set(++id, done);
            child.stdin!.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
          });
        const { result, error } = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
        if (!result) throw new Error(error.message);
        child.stdin!.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
        /** Calls a tool and returns what it says. A refusal starts with "REFUSED". */
        const tool_ = async (name: string, args: object = {}): Promise<string> => {
          const { result, error } = await rpc("tools/call", { name, arguments: args });
          if (!result) return `REFUSED ${error.message}`;
          return (result.isError ? "REFUSED " : "") + result.content.map((c: { text: string }) => c.text).join("\n");
        };
        return { rpc, tool: tool_, close: () => child.kill(), errors: () => err };
      },

      async gallery() {
        const child = spawn("node", [tool], { cwd: home, env: env(more), stdio: ["ignore", "pipe", "pipe"] });
        children.push(child);
        const url = await new Promise<string>((done, fail) => {
          let said = "";
          for (const s of [child.stdout!, child.stderr!])
            s.on("data", (d) => {
              const at = (said += d).match(/http:\/\/localhost:\d+/);
              if (at) done(at[0]);
            });
          child.on("exit", () => fail(new Error(said)));
        });
        const post = async (action: string, body: object, headers: Record<string, string> = {}) => {
          const res = await fetch(`${url}/api/${action}`, { method: "POST", headers: { "content-type": "application/json", origin: url, ...headers }, body: JSON.stringify(body) });
          const text = await res.text();
          return { status: res.status, text, data: res.ok ? JSON.parse(text) : null };
        };
        const get = async (path: string) => {
          const res = await fetch(url + path);
          const text = await res.text();
          return { status: res.status, text, headers: res.headers, data: /json/.test(res.headers.get("content-type") ?? "") ? JSON.parse(text) : null };
        };
        return { url, post, get };
      },
    };
  }

  const root = join(home, "olivia");
  mkdirSync(root);
  cpSync(LIBRARY, join(root, "library.mjs"));
  git(root, "init", "--quiet");
  git(root, "add", ".");
  git(root, "commit", "--quiet", "-m", "Copy of the template");
  git(root, "remote", "add", "origin", "https://github.com/acme/design");
  git(root, "push", "--quiet", "-u", "origin", "main");

  return {
    home,
    github,
    clone,
    copy,
    olivia: copy(root),
    /** GitHub refuses changes to main, the way a protected branch does. `also` refuses every other branch too. */
    protect(also = false) {
      const hook = join(github, "hooks", "update");
      writeFileSync(hook, `#!/bin/sh\n${also ? "" : `[ "$1" = refs/heads/main ] || exit 0\n`}echo "GH006: Protected branch update failed" >&2\nexit 1\n`);
      chmodSync(hook, 0o755);
    },
    unprotect: () => rmSync(join(github, "hooks", "update"), { force: true }),
    end() {
      for (const c of children) c.kill();
      rmSync(home, { recursive: true, force: true });
    },
  };
}
