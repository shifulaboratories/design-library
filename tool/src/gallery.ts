/**
 * The gallery on this computer. It listens to this computer only, and uses two addresses for one server:
 * the page is on localhost and the previews are on 127.0.0.1, so code in a component can't reach the library.
 */
import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { ASSETS } from "./assets";
import type { Fetcher } from "./fetch-remote";
import { catalogue, detail } from "./serve";
import { actions, starters } from "./setup";
import type { Library } from "./store";
import { Refusal } from "./types";

export const PORT = 4870;
const TYPES: Record<string, string> = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" };
const FRAME = new Set(["frame.html", "frame.js"]);
const idOf = (root: string) => createHash("sha256").update(root).digest("hex").slice(0, 16);

export class Gallery {
  private server?: Server;
  private port?: number;
  private readonly id: string;
  constructor(
    private library: Library,
    private fetcher: () => Fetcher,
    private tool: string,
    private first = PORT,
  ) {
    this.id = idOf(library.root);
  }

  /** Starts it, or finds the one another agent already started for this library. */
  async open(): Promise<string> {
    if (this.server?.listening) return `http://localhost:${this.port}`;
    for (let port = this.first; port < this.first + 20; port++) {
      if (await this.listen(port)) return `http://localhost:${port}`;
      try {
        const other = await fetch(`http://127.0.0.1:${port}/id`, { signal: AbortSignal.timeout(500) });
        if ((await other.text()) === this.id) return `http://localhost:${port}`;
      } catch {}
    }
    throw new Refusal("No free port for the gallery between 4870 and 4889.");
  }
  private listen(port: number): Promise<boolean> {
    return new Promise((done) => {
      const server = createServer((req, res) => void this.answer(req, res));
      server.once("error", () => done(false));
      server.listen(port, "127.0.0.1", () => {
        this.server = server;
        this.port = port;
        done(true);
      });
    });
  }
  /** Lets the program end while the gallery is open. */
  aside() {
    this.server?.unref();
  }
  close() {
    this.server?.closeAllConnections();
    this.server?.close();
  }

  private async answer(req: IncomingMessage, res: ServerResponse) {
    const send = (status: number, body: string, type = "text/plain", more: Record<string, string> = {}) => {
      res.writeHead(status, { "content-type": `${type}; charset=utf-8`, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-cache", ...more });
      res.end(body);
    };
    try {
      const path = new URL(req.url ?? "/", "http://x").pathname;
      const file = path === "/" ? "index.html" : path.slice(1);
      const page = `http://localhost:${this.port}`;
      const frames = `http://127.0.0.1:${this.port}`;
      if (req.headers.host === `127.0.0.1:${this.port}`) {
        if (path === "/id") return send(200, this.id);
        if (FRAME.has(file)) return send(200, ASSETS[file], TYPES[file.split(".")[1]], { "content-security-policy": `frame-ancestors ${page}` });
        return send(302, "", "text/plain", { location: page });
      }
      // Any other name for this computer could be a website's trick to read the library.
      if (req.headers.host !== `localhost:${this.port}`) return send(403, "Open the gallery on localhost.");

      if (req.method === "POST") {
        const run = actions(this.library, this.fetcher, this.tool)[path.replace(/^\/api\//, "")];
        if (!run || !path.startsWith("/api/")) return send(404, "Not found");
        if (req.headers.origin !== page || !/^application\/json/.test(req.headers["content-type"] ?? "")) return send(403, "Only the gallery can change the library.");
        let body = "";
        for await (const part of req) if ((body += part).length > 1_000_000) return send(400, "That's too big.");
        return send(200, JSON.stringify(await run(JSON.parse(body || "{}"))), "application/json");
      }
      if (req.method !== "GET") return send(400, "Not possible");
      if (path === "/data/library.json") {
        await this.library.refresh();
        return send(200, JSON.stringify({ ...catalogue(this.library), local: true, frames, starters: starters(), broken: this.library.broken }), "application/json");
      }
      if (path === "/design.md" || path === "/design.css") {
        await this.library.refresh();
        return send(200, this.library.made().get(file) ?? "", path.endsWith("css") ? TYPES.css : "text/markdown");
      }
      const item = path.match(/^\/data\/items\/([\w-]+)\.json$/);
      if (item) return send(200, JSON.stringify(detail(this.library, item[1])), "application/json");
      if (!(file in ASSETS) || FRAME.has(file)) return send(404, "Not found");
      return send(200, ASSETS[file], TYPES[file.split(".")[1]], {
        "content-security-policy": `default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-src ${frames}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      });
    } catch (e) {
      const known = e instanceof Refusal;
      if (!known) console.error("[library]", e);
      if (!res.headersSent) send(known ? e.status : 500, known ? e.message : "Something went wrong. The window that started the gallery says more.");
    }
  }
}
