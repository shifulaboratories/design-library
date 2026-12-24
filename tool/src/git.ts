/**
 * Saving through git. A change is made as a commit first and only then put in the folder, so the folder
 * always holds what the company has accepted, and work someone has open in it is never touched.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Refusal } from "./types";

/** Files to write, or to delete when null. Paths are from the top of the library. */
export type Changes = Map<string, string | null>;
/** Files the library makes from the others, each time something is saved. */
export const MADE = ["registry.json", "design.md", "design.css"];
export type Outcome =
  /** Shared with everyone. */
  | { now: "saved" }
  /** Saved on this computer. It is shared the next time GitHub can be reached. */
  | { now: "kept"; why: string }
  /** On a branch, waiting for someone to accept it. */
  | { now: "suggested"; url: string };
export type Version = { id: string; at: string; by: string; note: string };
export type Remote = { host: string; owner: string; repo: string };

type Run = { ok: boolean; out: string; err: string };

export function parseRemote(url: string): Remote | null {
  const m = url.trim().match(/^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/(?:[^@/]+@)?|(?:[^@/]+@))([^/:]+)(?::\d+)?[/:]([^/]+)\/([^/]+?)(?:\.git)?\/?$/);
  return m ? { host: m[1], owner: m[2], repo: m[3] } : null;
}

export class Git {
  remote: Remote | null = null;
  branch = "main";
  /** False for a folder that was downloaded rather than cloned. Everything still works, without history. */
  on = false;
  private shared = false;
  private last = 0;
  private syncing?: Promise<void>;
  private line: Promise<unknown> = Promise.resolve();

  constructor(readonly root: string) {}

  private run(args: string[], options: { input?: string; env?: Record<string, string>; timeout?: number } = {}): Promise<Run> {
    return new Promise((done) => {
      const child = execFile(
        "git",
        ["-c", "core.quotepath=off", ...args],
        { cwd: this.root, maxBuffer: 1 << 28, timeout: options.timeout ?? 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? "ssh -o BatchMode=yes", LC_ALL: "C", ...options.env } },
        (e, out, err) => done({ ok: !e, out: String(out), err: String(err) || e?.message || "" }),
      );
      child.stdin?.on("error", () => {});
      child.stdin?.end(options.input ?? "");
    });
  }
  private async must(args: string[], options?: Parameters<Git["run"]>[1]): Promise<string> {
    const { ok, out, err } = await this.run(args, options);
    if (!ok) throw new Refusal(`git couldn't do that: ${err.trim().split("\n").slice(-2).join(" ")}`);
    return out;
  }

  async open() {
    const top = await this.run(["rev-parse", "--show-prefix"]);
    // Inside a bigger repository the library would commit to something that isn't its own.
    this.on = top.ok && top.out.trim() === "";
    if (!this.on) return;
    this.branch = (await this.run(["symbolic-ref", "--short", "HEAD"])).out.trim() || "main";
    const url = await this.run(["config", "--get", "remote.origin.url"]);
    this.shared = url.ok;
    this.remote = url.ok ? parseRemote(url.out) : null;
  }

  private get upstream() {
    return `refs/remotes/origin/${this.branch}`;
  }
  private async has(ref: string) {
    return (await this.run(["rev-parse", "--verify", "--quiet", ref])).ok;
  }

  /** Brings in what others have saved. Quick to call often: it only asks GitHub when the last answer is old. */
  sync(age = 0): Promise<void> {
    if (!this.on || !this.shared || Date.now() - this.last < age) return Promise.resolve();
    return (this.syncing ??= this.inLine(async () => {
      await this.fetch();
      await this.catchUp();
    })
      .catch((e) => {
        if (!(e instanceof Refusal)) throw e;
        console.error(`[library] ${e.message}`);
      })
      .finally(() => (this.syncing = undefined)));
  }
  private async fetch(): Promise<boolean> {
    const got = await this.run(["fetch", "--quiet", "--prune", "origin"], { timeout: 20_000 });
    if (got.ok) this.last = Date.now();
    return got.ok;
  }
  private async catchUp() {
    if (!(await this.has(this.upstream))) return;
    const [ahead, behind] = (await this.must(["rev-list", "--left-right", "--count", `HEAD...${this.upstream}`])).trim().split(/\s+/).map(Number);
    if (!behind) return;
    const done = ahead ? await this.run(["rebase", "--quiet", "--autostash", this.upstream]) : await this.run(["merge", "--quiet", "--ff-only", this.upstream]);
    if (done.ok) return;
    if (ahead) await this.run(["rebase", "--abort"]);
    throw new Refusal("This copy of the library has edits that clash with what others saved. Commit or undo them in its folder, then run git pull.");
  }

  /** One change at a time, also between programs that share the folder. */
  private inLine<T>(work: () => Promise<T>): Promise<T> {
    const next = this.line.then(async () => {
      const lock = join(this.root, ".git", "library.lock");
      const until = Date.now() + 30_000;
      for (;;) {
        try {
          await mkdir(lock);
          break;
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== "EEXIST") break;
          let old = true;
          try {
            old = Date.now() - statSync(lock).mtimeMs > 120_000;
          } catch {}
          if (old) await rm(lock, { recursive: true, force: true });
          else if (Date.now() > until) throw new Refusal("Something else is saving to the library. Try again in a moment.");
          else await new Promise((r) => setTimeout(r, 100));
        }
      }
      try {
        return await work();
      } finally {
        await rm(lock, { recursive: true, force: true });
      }
    });
    this.line = next.catch(() => {});
    return next;
  }

  private async commit(base: string | null, changes: Changes, note: string): Promise<string | null> {
    const scratch = mkdtempSync(join(tmpdir(), "library-"));
    const env = { GIT_INDEX_FILE: join(scratch, "index"), ...(await this.author()) };
    try {
      await this.must(["read-tree", base ?? "--empty"], { env });
      const rows: string[] = [];
      for (const [path, text] of changes) {
        if (text === null) rows.push(`0 ${"0".repeat(40)}\t${path}`);
        else rows.push(`100644 ${(await this.must(["hash-object", "-w", "--stdin"], { input: text })).trim()}\t${path}`);
      }
      await this.must(["update-index", "--index-info"], { env, input: `${rows.join("\n")}\n` });
      const tree = (await this.must(["write-tree"], { env })).trim();
      if (base && tree === (await this.must(["rev-parse", `${base}^{tree}`])).trim()) return null;
      return (await this.must(["commit-tree", tree, ...(base ? ["-p", base] : []), "-F", "-"], { env, input: note })).trim();
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
  private async author(): Promise<Record<string, string>> {
    if ((await this.run(["config", "user.email"])).out.trim()) return {};
    const who = { NAME: process.env.USER || process.env.USERNAME || "Someone", EMAIL: "library@localhost" };
    return Object.fromEntries(["AUTHOR", "COMMITTER"].flatMap((r) => Object.entries(who).map(([k, v]) => [`GIT_${r}_${k}`, v])));
  }

  /**
   * Saves for everyone, or suggests when this person may not, or when the company wants every change looked at.
   * `prepare` is called once the folder is up to date, and says what to change.
   */
  save(note: string, prepare: () => Promise<{ changes: Changes; made: Changes }>, review: boolean): Promise<Outcome> {
    return this.inLine(async () => {
      for (let attempt = 0; ; attempt++) {
        const reached = this.shared && (await this.fetch());
        if (reached) await this.catchUp();
        // These are made from the other files, so nobody's work is lost by making them again.
        for (const file of MADE)
          if (await this.has(`HEAD:${file}`)) await this.run(["checkout", "--quiet", "HEAD", "--", file]);
          else if (existsSync(join(this.root, file)) && /Made by library\.mjs|"registryDependencies"|"items": \[\]/.test(await readFile(join(this.root, file), "utf8"))) await rm(join(this.root, file));
        const { changes, made } = await prepare();
        const [dirty] = (await this.must(["status", "--porcelain", "--", ...changes.keys()])).split("\n");
        if (dirty) throw new Refusal(`Someone is editing this in the library's folder: ${dirty.slice(3)}. Commit or undo that first.`);
        const base = (await this.has("HEAD")) ? (await this.must(["rev-parse", "HEAD"])).trim() : null;
        // Suggestions leave those files out, so two of them never clash over them. They are remade when one is accepted.
        if (review && this.shared && !reached) throw new Refusal("GitHub couldn't be reached, and changes to this library need someone's OK there. Try again when you're online.");
        if (review && this.shared) return this.suggest(base!, changes, note);
        const commit = await this.commit(base, new Map([...changes, ...made]), note);
        if (!commit) return { now: "saved" };
        const land = () => (base ? this.must(["merge", "--quiet", "--ff-only", commit]) : this.must(["reset", "--quiet", "--hard", commit]));
        if (!this.shared) return await land(), { now: "saved" };
        if (!reached) return await land(), { now: "kept", why: "GitHub couldn't be reached. It will be shared with the next change once it can." };
        const push = await this.run(["push", "--quiet", "origin", `${commit}:refs/heads/${this.branch}`]);
        if (push.ok) return await land(), { now: "saved" };
        if (/non-fast-forward|fetch first|cannot lock ref|stale info/i.test(push.err) && attempt < 4) continue;
        if (/protected|GH00\d|GH013|denied|permission to|write access|not allowed|declined|403|read.only/i.test(push.err)) return this.suggest(base!, changes, note);
        throw new Refusal(`GitHub didn't take the change: ${push.err.trim().split("\n")[0]}`);
      }
    });
  }

  private async suggest(base: string, changes: Changes, note: string): Promise<Outcome> {
    const from = (await this.has(this.upstream)) ? this.upstream : base;
    const commit = await this.commit(from, changes, note);
    if (!commit) return { now: "saved" };
    const name = `suggest/${[...changes.keys()][0].split("/")[1]?.replace(/\.\w+$/, "") ?? "change"}-${commit.slice(0, 6)}`;
    const push = await this.run(["push", "--quiet", "origin", `${commit}:refs/heads/${name}`]);
    if (!push.ok) throw new Refusal("You can read this library but not change it. Ask someone who runs it on GitHub to give you write access.");
    const [title, ...body] = note.split("\n");
    const made = await new Promise<string>((done) =>
      execFile("gh", ["pr", "create", "--head", name, "--base", this.branch, "--title", title, "--body", body.join("\n").trim() || title], { cwd: this.root, timeout: 20_000 }, (e, out) => done(e ? "" : String(out).trim().split("\n").at(-1)!)),
    );
    if (/^https:/.test(made)) return { now: "suggested", url: made };
    const r = this.remote;
    return { now: "suggested", url: r ? `https://${r.host}/${r.owner}/${r.repo}/compare/${this.branch}...${encodeURIComponent(name)}?expand=1` : name };
  }

  /** Changes waiting for someone to accept them. */
  async suggestions(): Promise<{ branch: string; note: string; by: string; at: string }[]> {
    if (!this.on) return [];
    const { out } = await this.run(["for-each-ref", "--no-merged", "HEAD", "--sort=-committerdate", "--format=%(refname:lstrip=3)%09%(contents:subject)%09%(authorname)%09%(committerdate:short)", "refs/remotes/origin/suggest/"]);
    return out.split("\n").filter(Boolean).map((l) => {
      const [branch, note, by, at] = l.split("\t");
      return { branch, note, by, at };
    });
  }

  async history(folder: string): Promise<Version[]> {
    if (!this.on) return [];
    const { out } = await this.run(["log", "--max-count=50", "--format=%h%x1f%aI%x1f%an%x1f%s", "--", folder]);
    return out.split("\n").filter(Boolean).map((l) => {
      const [id, at, by, note] = l.split("\x1f");
      return { id, at, by, note };
    });
  }
  /** A folder's files as they were after a change. Empty when that change removed them. */
  async filesAt(id: string, folder: string): Promise<Map<string, string>> {
    if (!/^[0-9a-f]{4,40}$/.test(id)) throw new Refusal("That isn't one of its versions.", 404);
    const names = (await this.must(["ls-tree", "-r", "--name-only", id, "--", folder])).split("\n").filter(Boolean);
    return new Map(await Promise.all(names.map(async (n) => [n, await this.must(["show", `${id}:${n}`])] as const)));
  }
  /** Folders that were here once and aren't now, with the change that removed them. */
  async removed(folders: string[]): Promise<{ path: string; id: string }[]> {
    if (!this.on) return [];
    const { out } = await this.run(["log", "--max-count=300", "--diff-filter=D", "--name-only", "--format=%x1e%h", "--", ...folders]);
    const found = new Map<string, string>();
    for (const part of out.split("\x1e").slice(1)) {
      const [id, ...paths] = part.split("\n").filter(Boolean);
      for (const p of paths) {
        const path = p.split("/").slice(0, 2).join("/");
        if (!found.has(path)) found.set(path, id);
      }
    }
    return [...found].map(([path, id]) => ({ path, id }));
  }
}
