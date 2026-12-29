/**
 * The gallery. On a person's computer it can change the library; published as a website it only shows it.
 * Plain JavaScript, drawn in the library's own style.
 */
const h = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") for (const [name, value] of Object.entries(v)) el.style.setProperty(name, value);
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
};
const icon = (d) => {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  return t.content.firstChild;
};
const ICONS = { left: "M11 4 6 9l5 5", right: "m7 4 5 5-5 5", close: "m4.5 4.5 9 9m0-9-9 9", moon: "M15 10.8A6.5 6.5 0 0 1 7.2 3a6.3 6.3 0 1 0 7.8 7.8Z", sun: "M9 5.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6ZM9 1.5v1.2m0 12.6v1.2M1.5 9h1.2m12.6 0h1.2M3.7 3.7l.85.85m8.9 8.9.85.85m0-10.6-.85.85m-8.9 8.9-.85.85", plug: "M6.5 2v3.5m5-3.5v3.5M4.5 5.5h9V8a4.5 4.5 0 0 1-9 0V5.5ZM9 12.5V16" };
const $ = (q, from = document) => from.querySelector(q);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let lib;
let details = new Map();
const keep = {
  get: (k) => {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

/* ---------- Talking to the library ---------- */

async function load() {
  const res = await fetch("data/library.json");
  if (!res.ok) throw new Error(await res.text());
  lib = await res.json();
  details = new Map();
}
const detail = (name) => {
  if (!details.has(name)) details.set(name, fetch(`data/items/${name}.json`).then(async (r) => (r.ok ? r.json() : Promise.reject(new Error(await r.text())))));
  return details.get(name);
};
async function change(action, body = {}) {
  let res;
  try {
    res = await fetch(`api/${action}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("The library isn't running. Start it again with node library.mjs.");
  }
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
/** What happened to a change, in words, or nothing when it was simply saved. */
const told = ({ outcome }) =>
  outcome?.now === "suggested" ? ["This needs someone's OK on GitHub first.", /^https:/.test(outcome.url) ? h("a", { href: outcome.url, target: "_blank", rel: "noreferrer" }, "Open the request") : ""] : outcome?.now === "kept" ? [outcome.why] : null;

/* ---------- The style everything is drawn in ---------- */

const worn = { name: null, dark: false, light: {}, night: {} };
const styleNamed = (name) => lib.styles.find((s) => s.name === name);
const current = () => styleNamed(worn.name) ?? lib.neutral;
const hasDark = () => Object.keys(current().dark ?? {}).length > 0;
const vars = (entries) => Object.entries(entries).map(([k, v]) => `--${k}: ${v};`).join(" ");
function wornCss() {
  const s = current();
  const more = Object.keys(worn.light).length ? `\n:root { ${vars(worn.light)} }` : "";
  const night = Object.keys(worn.night).length ? `\n.dark { ${vars(worn.night)} }` : "";
  return { css: s.css + more + night, fonts: s.fonts ?? null, dark: worn.dark && hasDark() };
}
const paint = document.head.appendChild(h("style"));
const type = document.head.appendChild(h("link", { rel: "stylesheet" }));
const follow = (s, name) => {
  let v = s.theme?.[name] ?? s.light?.[name];
  for (let n = 0; n < 4 && /^var\(--([\w-]+)\)$/.test(v ?? ""); n++) v = s.light?.[v.slice(6, -1)] ?? s.theme?.[v.slice(6, -1)];
  return v;
};
function dress() {
  const { css, fonts, dark } = wornCss();
  const s = current();
  const text = follow(s, "font-sans");
  const display = follow(s, "font-display") ?? follow(s, "font-heading") ?? text;
  paint.textContent = `${css}\n:root { ${text ? `--text: ${text};` : ""} ${display ? `--display: ${display};` : ""} }`;
  if (fonts && type.getAttribute("href") !== fonts) type.href = fonts;
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = shade(getComputedStyle(document.documentElement).backgroundColor) < 0.4 ? "dark" : "light";
  for (const f of frames) f.send({ restyle: wornCss() });
  spectrum();
  fit();
  document.fonts?.ready.then(fit);
}
const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
/** Any CSS colour as red, green and blue. */
function rgb(colour) {
  pen.clearRect(0, 0, 1, 1);
  pen.fillStyle = "#000";
  pen.fillStyle = colour;
  pen.fillRect(0, 0, 1, 1);
  return [...pen.getImageData(0, 0, 1, 1).data];
}
const bare = /^\d[\d.]*(deg)?\s+\d/;
const colour = (v) => (bare.test(v) ? `hsl(${v})` : v);
const hex = (colour) => `#${rgb(colour).slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join("")}`;
const shade = (colour) => rgb(colour).slice(0, 3).reduce((sum, n, i) => sum + (n / 255) ** 2.2 * [0.2126, 0.7152, 0.0722][i], 0);

/** The colours worth showing: each one once, by its own name. */
function hues() {
  const s = current();
  const set = worn.dark && hasDark() ? { ...s.light, ...s.dark, ...worn.light, ...worn.night } : { ...s.light, ...worn.light };
  const seen = new Set();
  return Object.entries(set).filter(([k, v]) => !/^var\(|color-mix/.test(v) && /^(#|rgb|hsl|oklch|oklab|lab|lch|hwb|\d+(\.\d+)?\s+\d)/.test(v) && !/shadow|foreground$|gradient|grid|ring|border|input|line/.test(k) || k === "foreground").map(([k, v]) => [k, colour(v)]).filter(([, v]) => !seen.has(hex(v)) && seen.add(hex(v))).slice(0, 14);
}
function spectrum() {
  const box = $(".spectrum");
  if (!box) return;
  if (box.dataset.for === `${worn.name}${worn.dark}` && tweaked()) {
    // Only recolour what is there, so the colour picker someone has open stays open.
    for (const el of box.children) {
      const value = { ...worn.light, ...worn.night }[el.dataset.hue];
      if (value) hueLook(el, value);
    }
    return;
  }
  box.dataset.for = `${worn.name}${worn.dark}`;
  const list = hues();
  const editable = lib.local && styleNamed(worn.name);
  box.replaceChildren(
    ...list.map(([name, value]) => {
      const el = h(editable ? "label" : "div", { class: "hue", "data-hue": name }, h("span", {}, name.replaceAll("-", " "), h("br"), h("b", {})));
      if (editable) el.prepend(h("input", { type: "color", value: hex(value), "aria-label": `Change ${name}`, oninput: (e) => tweak(name, e.target.value) }));
      hueLook(el, value);
      return el;
    }),
  );
}
function hueLook(el, value) {
  el.style.background = value;
  el.style.color = shade(value) > 0.3 ? "#111" : "#fff";
  $("b", el).textContent = hex(value);
}
let soon;
function tweak(name, value) {
  const night = worn.dark && hasDark();
  const own = night ? { ...current().light, ...current().dark } : current().light;
  // A brand colour often has more than one name. They change together.
  for (const [k, v] of Object.entries(own)) if (!/var\(|color-mix/.test(v) && /^(#|\d|rgb|hsl|ok|lab|lch|hwb)/.test(v) && !/shadow/.test(k) && !/[a-z]+(-[a-z]+)*-font$|radius/.test(k) && hex(colour(v)) === hex(colour(own[name])) && rgb(colour(v))[3] === 255) (night ? worn.night : worn.light)[k] = value;
  cancelAnimationFrame(soon);
  soon = requestAnimationFrame(() => (dress(), dock()));
  offerSave();
}
const tweaked = () => Object.keys(worn.light).length + Object.keys(worn.night).length > 0;
function wear(name) {
  Object.assign(worn, { name, light: {}, night: {} });
  dress();
  dock();
  offerSave();
}
function offerSave() {
  const s = styleNamed(worn.name);
  const back = h("button", { onclick: () => (wear(tweaked() ? worn.name : lib.style), say()) }, "Undo");
  if (tweaked()) return say([`You're changing ${s.title}.`, h("button", { onclick: () => attempt("Saving", async () => {
    const got = await change("style", { name: worn.name, light: worn.light, dark: worn.night });
    await refresh();
    wear(worn.name);
    say(told(got) ?? [`${s.title} is saved. Agents use it from now on.`]);
  }) }, "Save for everyone"), back]);
  if (lib.local && s && worn.name !== lib.style) return say([`Trying ${s.title}.`, h("button", { onclick: () => attempt("Saving", async () => {
    const got = await change("use", { name: worn.name });
    await refresh();
    dock();
    say(told(got) ?? [`Agents now build in ${s.title}.`]);
  }) }, "Use it from now on"), back]);
  say();
}

/* ---------- Live previews ---------- */

const frames = new Set();
/** Puts a component in a frame. `still` ones are only looked at. */
function frame(name, title, done, still = false) {
  const el = h("iframe", { title: `${title}, live`, src: `${lib.frames}${lib.frames ? "/" : ""}frame.html`, sandbox: "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" });
  const f = {
    el,
    send: (m) => f.ready && el.contentWindow?.postMessage(m, "*"),
    stop: () => {
      frames.delete(f);
      el.remove();
    },
    async hear(m) {
      if (m.frame === "ready") {
        f.ready = true;
        try {
          const { preview } = await detail(name);
          f.send({ ...preview, still, style: wornCss() });
        } catch (e) {
          done({ frame: "failed", why: e.message });
        }
      } else if (m.frame === "escape") $("dialog[open]")?.requestClose?.();
      else done(m);
    },
  };
  frames.add(f);
  return f;
}
addEventListener("message", (e) => {
  for (const f of frames) if (e.source === f.el.contentWindow) f.hear(e.data ?? {});
});

/* ---------- The wall ---------- */

const AT_ONCE = 4;
const ALIVE = 28;
let queue = [];
let drawing = 0;
const sizes = keep.get("sizes") ?? {};
const near = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      target.near = isIntersecting;
      if (isIntersecting && !target.live) queue.push(target);
    }
    next();
  },
  { rootMargin: "500px 0px" },
);
function next() {
  queue = queue.filter((t) => t.near && !t.live && t.isConnected);
  while (drawing < AT_ONCE && queue.length) draw(queue.shift());
  // Far away ones make room. They are drawn again when someone comes back.
  const alive = [...document.querySelectorAll(".tile")].filter((t) => t.live);
  if (alive.length <= ALIVE) return;
  const middle = innerHeight / 2;
  const far = (t) => Math.abs(t.getBoundingClientRect().top - middle);
  for (const t of alive.filter((t) => !t.near).sort((a, b) => far(b) - far(a)).slice(0, alive.length - ALIVE)) clear(t);
}
function clear(tile) {
  tile.live?.stop();
  tile.live = null;
  tile.classList.remove("drawn", "waiting");
}
/** Sections are laid out as on a desktop and shrunk, small things are shown as they are. */
function scale(tile) {
  const f = tile.live;
  const box = $(".view", tile);
  if (!f || !box.clientWidth) return;
  const size = sizes[tile.dataset.name];
  const wide = tile.classList.contains("big") ? Math.max(1180, box.clientWidth) : tile.classList.contains("mid") ? Math.max(760, box.clientWidth) : Math.max(box.clientWidth, size?.wide ? Math.min(size.wide + 32, 640) : 0);
  const by = box.clientWidth / wide;
  f.el.style.width = `${wide}px`;
  f.el.style.height = `${box.clientHeight / by}px`;
  f.el.style.transform = `scale(${by})`;
}
function draw(tile) {
  drawing++;
  tile.classList.add("waiting");
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(slow);
    drawing--;
    tile.classList.remove("waiting");
    next();
  };
  const slow = setTimeout(finish, 12000);
  tile.live = frame(tile.dataset.name, tile.dataset.title, (m) => {
    if (m.frame === "failed" && !tile.classList.contains("drawn")) {
      tile.classList.add("failed");
      return finish();
    }
    if (m.frame !== "drawn") return;
    const { name } = tile.dataset;
    if (!sizes[name] || sizes[name].v !== 1) {
      const room = $(".view", tile);
      const as = tile.classList.contains("big") ? "big" : m.tall > room.clientHeight * 2.1 ? "big" : m.tall > room.clientHeight * 1.05 ? "mid" : "";
      sizes[name] = { v: 1, as, wide: as ? 0 : Math.ceil(m.wide) };
      keep.set("sizes", sizes);
      if (as) tile.classList.add(as);
    }
    scale(tile);
    if (tile.classList.contains("new")) reveal(tile);
    tile.classList.add("drawn");
    finish();
  }, true);
  tile.live.el.tabIndex = -1;
  tile.live.el.inert = true;
  const stop = tile.live.stop;
  tile.live.stop = () => (stop(), finish());
  $(".view", tile).append(tile.live.el);
  scale(tile);
}
const resized = new ResizeObserver(() => {
  fit();
  document.querySelectorAll(".tile").forEach((t) => t.live && scale(t));
});

/** "Set in Fraunces and Inter." */
const faces = (s) => {
  const names = [...new Set([faceOf(s), follow(s, "font-sans")].map((f) => f?.split(",")[0].replace(/["']/g, "").trim()).filter((f) => f && !/^(var|inherit|system-ui)/.test(f)))];
  return names.length ? `Set in ${names.join(" and ")}.` : s.title;
};
const faceOf = (s) => follow(s, "font-display") ?? follow(s, "font-sans") ?? "inherit";
function tile(i) {
  const open = h("button", { class: "open", onclick: () => go(i.name) }, h("span", {}, i.title));
  if (i.kind === "component") {
    const known = sizes[i.name]?.as ?? (/block|page/.test(i.type) ? undefined : "");
    const el = h("li", { class: `tile ${known ?? ""}`, "data-name": i.name, "data-title": i.title }, h("div", { class: "ghost", "aria-hidden": "true" }, i.title), h("div", { class: "view" }), open);
    near.observe(el);
    return el;
  }
  if (i.kind === "style") {
    const s = styleNamed(i.name);
    const pick = ["primary", "accent", "secondary", "muted", "foreground"].map((n) => solid(s, n)).filter(Boolean);
    return h("li", { class: "tile look", "data-name": i.name, style: { "--b": solid(s, "background") ?? "#fff", "--f": solid(s, "foreground") ?? "#111", "--face": faceOf(s) } }, h("div", { class: "view", "aria-hidden": "true" }, h("b", {}, "Aa"), h("div", { class: "bars" }, [...new Set(pick)].map((c) => h("i", { style: { background: c } })))), open);
  }
  return h("li", { class: "tile words", "data-name": i.name }, h("div", { class: "view" }, h("h2", {}, i.title), h("p", {}, i.description || i.words)), h("button", { class: "open", "aria-label": `${i.title}. ${i.kind === "skill" ? "Skill" : i.always ? "Guide, read before every build" : "Guide"}`, onclick: () => go(i.name) }, h("span", {}, i.kind === "skill" ? "Skill" : i.always ? "Guide, read before every build" : "Guide")));
}
/** A style's colour with its references worked out. */
function solid(s, name) {
  let v = s.light?.[name];
  for (let n = 0; n < 5 && /^var\(--([\w-]+)\)$/.test(v ?? ""); n++) v = s.light[v.slice(6, -1)];
  return v && !/var\(/.test(v) ? colour(v) : null;
}

const KINDS = [["all", "Everything"], ["component", "Components"], ["style", "Styles"], ["skill", "Skills"], ["guide", "Guides"]];
let kind = "all";
let query = "";
/** "prices" and "pricing" both find "price". */
const stem = (w) => (w.length > 4 ? w.replace(/(ing|es|s|e)$/, "") : w);
const words = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(stem);
function found() {
  const terms = words(query);
  const order = { component: 0, skill: 1, guide: 2, style: 3 };
  const list = lib.items.filter((i) => kind === "all" || i.kind === kind);
  if (!terms.length) return kind === "all" ? mixed(list, order) : list;
  return list
    .map((i) => {
      const name = `${i.name} ${i.title}`.toLowerCase();
      const rest = `${i.tags.join(" ")} ${i.description} ${i.when ?? ""} ${i.kind}`.toLowerCase();
      return [i, terms.reduce((n, t) => n + (name.startsWith(t) ? 12 : name.includes(t) ? 8 : rest.includes(t) ? 2 : -100), 0)];
    })
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([i]) => i);
}
/** Spreads styles, skills and guides between the components, so the wall shows a bit of everything. */
function mixed(list, order) {
  const parts = list.filter((i) => i.kind === "component");
  const rest = list.filter((i) => i.kind !== "component").sort((a, b) => order[a.kind] - order[b.kind]);
  if (!parts.length) return rest;
  const every = Math.max(2, Math.floor(parts.length / (rest.length + 1)));
  const out = [];
  parts.forEach((p, n) => {
    out.push(p);
    if (n % every === every - 1 && rest.length) out.push(rest.shift());
  });
  return [...out, ...rest];
}
function wall(fresh = []) {
  const box = $(".wall");
  const list = found();
  const old = new Map([...box.children].filter((c) => c.dataset.name).map((c) => [c.dataset.name, c]));
  const nodes = list.map((i) => {
    const el = (!fresh.includes(i.name) && old.get(i.name)) || tile(i);
    old.delete(i.name);
    if (fresh.includes(i.name)) el.classList.add("new");
    return el;
  });
  for (const el of old.values()) clear(el), near.unobserve(el);
  if (!nodes.length) nodes.push(nothing());
  // Moving a frame in the page starts it again, so tiles that stay in order are left where they are.
  let at = box.firstChild;
  for (const el of nodes) {
    if (el === at) at = at.nextSibling;
    else {
      if (el.live) clear(el), near.unobserve(el), near.observe(el);
      box.insertBefore(el, at);
    }
  }
  while (at) {
    const gone = at;
    at = at.nextSibling;
    gone.remove();
  }
  $(".count").textContent = query ? `${list.length} found` : "";
  if (fresh.length) reveal(box.querySelector(`[data-name="${fresh.at(-1)}"]`));
}
const reveal = (tile) => tile?.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
const nothing = () =>
  h("li", { class: "none" }, query
    ? [h("h2", {}, `Nothing called “${query}”`), h("p", {}, lib.local ? "Copy one from any component site and paste it here." : "Try another word.")]
    : [h("h2", {}, "Copy a component anywhere. Paste it here."), h("p", {}, lib.local ? "A link, an install command or a name like @shifu/button. Or tell your agent to add it." : "This library is empty for now.")]);

/** The name fills the width of the page, however long it is. */
function fit() {
  const title = $(".top h1");
  if (!title) return;
  const room = title.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(title.parentElement).paddingLeft);
  title.style.setProperty("--big", "100px");
  title.style.maxWidth = "none";
  const wide = title.getBoundingClientRect().width;
  title.style.maxWidth = "";
  title.style.setProperty("--big", `${Math.min((room / wide) * 100 * 0.99, innerHeight * 0.24, 250)}px`);
}

/* ---------- The dock ---------- */

const looksCopied = (s) => /^\s*(https?:\/\/\S+|@[\w-]+\/[\w./-]+)\s*$|\bshadcn(@[\w.-]+)?\s+add\s+\S/m.test(s);
let hush;
function say(parts) {
  const box = $(".say");
  clearTimeout(hush);
  // News goes away by itself. Anything with something to press stays.
  if (parts?.every((p) => typeof p === "string") && !parts[0].endsWith("…")) hush = setTimeout(() => say(), 7000);
  if (box) box.replaceChildren(...(parts ?? []).filter(Boolean).map((p) => (typeof p === "string" ? h("span", {}, p) : p)));
}
async function attempt(doing, work) {
  $(".dock")?.classList.add("busy");
  say([`${doing}…`]);
  try {
    await work();
  } catch (e) {
    say([e.message]);
  } finally {
    $(".dock")?.classList.remove("busy");
  }
}
async function add(from, cleared = false) {
  const input = $(".bar input");
  const site = from.match(/https?:\/\/(?:www\.)?([^/\s]+)|(@[\w-]+)\//);
  await attempt(`Adding from ${site?.[1] ?? site?.[2] ?? "shadcn"}`, async () => {
    const got = await change("add", { from, cleared });
    if (got.ask) return askLicence(from, got.ask);
    input.value = "";
    query = "";
    await refresh();
    controls();
    const here = got.names?.filter((n) => lib.items.some((i) => i.name === n)) ?? [];
    kind = "all";
    kinds();
    wall(here);
    const title = lib.items.find((i) => i.name === here.at(-1))?.title;
    say(told(got) ?? (got.notes?.length ? got.notes.slice(0, 2) : [here.length > 1 ? `${title} is in the library, with ${here.length - 1} it needs.` : `${title ?? "It"} is in the library.`]));
  });
}
function askLicence(from, list) {
  say();
  const ok = h("input", { type: "checkbox", required: true });
  popup(
    h("form", { class: "sheetlike", onsubmit: (e) => (e.preventDefault(), $("dialog").close(), add(from, true)) },
      h("div", {}, h("h2", {}, "Are you allowed to share this?")),
      h("p", {}, "This library is public on GitHub, so everyone can copy what is in it. Nobody has checked that these may be passed on:"),
      h("ul", { class: "rows" }, list.map((i) => h("li", {}, h("a", { href: i.source, target: "_blank", rel: "noreferrer" }, i.title), i.license ? `, ${i.license}` : ", licence not known"))),
      h("label", { class: "check" }, ok, h("span", {}, "I have read the licence, and it lets us publish this.")),
      h("div", { class: "row" }, h("button", { class: "btn go" }, "Add it"), h("button", { class: "btn", type: "button", onclick: () => $("dialog").close() }, "Leave it out")),
    ),
  );
}

function dots(s) {
  return h("span", { class: "dots", "aria-hidden": "true" }, [...new Set(["primary", "background", "foreground"].map((n) => worn.light[n] ?? solid(s, n)).filter(Boolean))].map((c) => h("i", { style: { background: c } })));
}
function dock() {
  const slot = $(".tools");
  if (!slot) return;
  const s = current();
  const dark = worn.dark && hasDark();
  slot.replaceChildren(
    ...[
      lib.styles.length > 0 && h("button", { class: "styles", "aria-expanded": "false", "aria-haspopup": "true", "aria-label": `Style: ${s.title ?? "none"}. Try another`, onclick: menu }, dots(s), h("span", { class: "label" }, s.title ?? "Style")),
      hasDark() && h("button", { "aria-label": dark ? "Light" : "Dark", onclick: () => ((worn.dark = !dark), keep.set("dark", worn.dark), dress(), dock()) }, icon(dark ? ICONS.sun : ICONS.moon)),
      lib.local && h("button", { "aria-label": "Connect an agent", onclick: () => connecting() }, icon(ICONS.plug), h("span", { class: "label" }, "Connect")),
    ].filter(Boolean),
  );
}
function menu() {
  const button = $(".styles");
  const old = $(".menu");
  if (old) return closeMenu();
  const list = h("div", { class: "menu", role: "menu", "aria-label": "Styles" },
    lib.styles.map((s) =>
      h("button", { role: "menuitemradio", "aria-checked": String(s.name === worn.name), onclick: () => (wear(s.name), closeMenu(), $(".styles").focus()) },
        h("span", { class: "chip", "aria-hidden": "true" }, ["background", "primary", "foreground"].map((n) => h("i", { style: { background: solid(s, n) ?? "transparent" } }))),
        h("span", {}, s.title, h("small", {}, s.name === lib.style ? "What agents use" : "Try it"))),
    ),
    lib.styles.length === 1 && lib.local && h("button", { role: "menuitem", onclick: () => (closeMenu(), ($(".bar input").value = "@shifu/theme-porcelain"), $(".bar input").focus(), controls()) }, h("span", {}, "Add another style", h("small", {}, "Paste any shadcn theme"))),
  );
  say();
  $(".dock").append(list);
  button.setAttribute("aria-expanded", "true");
  $("[aria-checked=true], button", list).focus();
  list.addEventListener("keydown", (e) => {
    const all = [...list.querySelectorAll("button")];
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) e.preventDefault(), all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus();
    if (e.key === "Escape" || e.key === "Tab") closeMenu(), $(".styles").focus(), e.preventDefault();
  });
}
const closeMenu = () => ($(".menu")?.remove(), $(".styles")?.setAttribute("aria-expanded", "false"));
addEventListener("pointerdown", (e) => $(".menu") && !e.target.closest?.(".menu, .styles") && closeMenu());

function controls() {
  const input = $(".bar input");
  const adds = lib.local && looksCopied(input.value);
  $(".bar .main").hidden = !adds;
  $(".tools").hidden = adds;
}

/* ---------- One thing, close up ---------- */

const dialog = document.body.appendChild(h("dialog", { "aria-label": "Close up" }));
dialog.addEventListener("close", () => {
  shut?.();
  shut = null;
  dialog.replaceChildren();
  if (location.hash.length > 1) history.pushState(null, "", location.pathname + location.search);
});
let shut;
function popup(...content) {
  shut?.();
  dialog.replaceChildren(h("div", { class: "over" }, h("button", { class: "icon", "aria-label": "Close", onclick: () => dialog.close() }, icon(ICONS.close)), ...content));
  if (!dialog.open) dialog.showModal();
}
const go = (name) => (location.hash = name);
addEventListener("hashchange", () => route());

async function route() {
  const name = decodeURIComponent(location.hash.slice(1));
  if (!name) return dialog.open && leave();
  if (name === "connect" && lib.local) return connecting();
  const tileOf = document.querySelector(`.wall [data-name="${CSS.escape(name)}"]`);
  let item;
  try {
    item = await detail(name);
  } catch (e) {
    history.replaceState(null, "", location.pathname);
    return say([e.message]);
  }
  const show = () => {
    shut?.();
    shut = stage(item);
    if (!dialog.open) dialog.showModal();
    $(".stage h2", dialog).focus();
  };
  if (!document.startViewTransition || calm.matches || dialog.open || !tileOf) return show();
  tileOf.style.viewTransitionName = "stage";
  const t = document.startViewTransition(() => {
    tileOf.style.viewTransitionName = "";
    show();
    const to = $(".floor, .page", dialog);
    if (to) to.style.viewTransitionName = "stage";
  });
  t.finished.finally(() => $(".floor, .page", dialog)?.style.removeProperty("view-transition-name"));
}
function leave() {
  const name = $(".stage")?.dataset.name;
  const to = name && document.querySelector(`.wall [data-name="${CSS.escape(name)}"]`);
  const from = $(".floor, .page", dialog);
  if (!document.startViewTransition || calm.matches || !to || !from) return dialog.close();
  to.scrollIntoView({ block: "nearest" });
  from.style.viewTransitionName = "stage";
  document
    .startViewTransition(() => {
      dialog.close();
      to.style.viewTransitionName = "stage";
    })
    .finished.finally(() => {
      to.style.viewTransitionName = "";
      $(".open", to)?.focus({ preventScroll: true });
    });
}
dialog.addEventListener("cancel", (e) => (e.preventDefault(), leave()));

const copyable = (text, line = false) => {
  const button = h("button", { class: "copy", onclick: () => copy(button, text) }, "Copy");
  return h("div", { class: `code ${line ? "line" : ""}` }, h("pre", { tabindex: "0" }, h("code", {}, text)), button);
};
async function copy(button, text) {
  const label = button.dataset.label ?? (button.dataset.label = button.textContent);
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Couldn't copy";
  }
  setTimeout(() => (button.textContent = label), 1500);
}
const fold = (title, make) => {
  const box = h("div");
  const el = h("details", {}, h("summary", {}, title), box);
  el.addEventListener("toggle", async () => el.open && !box.childElementCount && box.append(...[await make()].flat()));
  return el;
};

function stage(item) {
  const order = found().filter((i) => i.kind === item.kind);
  const at = order.findIndex((i) => i.name === item.name);
  const step = (n) => order.length > 1 && at >= 0 && go(order[(at + n + order.length) % order.length].name);
  const body = item.kind === "component" ? floor(item) : { el: page(item), stop() {} };
  const keys = (e) => {
    if (e.target.closest("input, textarea, pre, [role=slider]")) return;
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  };
  dialog.addEventListener("keydown", keys);
  dialog.replaceChildren(
    h("div", { class: "stage", "data-name": item.name },
      h("div", { class: "head" }, h("h2", { tabindex: "-1" }, item.title), h("button", { class: "icon", "aria-label": "Previous", onclick: () => step(-1) }, icon(ICONS.left)), h("button", { class: "icon", "aria-label": "Next", onclick: () => step(1) }, icon(ICONS.right)), h("button", { class: "icon", "aria-label": "Close", onclick: leave }, icon(ICONS.close))),
      body.el,
      side(item),
    ),
  );
  return () => (body.stop(), dialog.removeEventListener("keydown", keys));
}

function floor(item) {
  const why = h("div", { class: "why", hidden: true });
  const f = frame(item.name, item.title, (m) => {
    if (m.frame !== "failed") return;
    why.hidden = false;
    why.replaceChildren(h("p", {}, "This one can't be drawn here."), h("p", {}, m.why));
  });
  const wide = h("output", { class: "wide" });
  const grip = h("div", { class: "grip", role: "slider", tabindex: "0", "aria-label": "Preview width", "aria-valuemin": "320" });
  const sheet = h("div", { class: "sheet" }, f.el, why, grip, wide);
  const el = h("div", { class: "floor" }, sheet);
  const set = (w) => {
    const room = el.clientWidth;
    const to = Math.round(Math.min(room, Math.max(320, w)));
    sheet.style.width = to >= room - 4 ? "" : `${to}px`;
    sheet.classList.toggle("cut", to < room - 4);
    wide.textContent = `${to}`;
    grip.setAttribute("aria-valuenow", to);
    grip.setAttribute("aria-valuemax", room);
  };
  grip.addEventListener("pointerdown", (e) => {
    grip.setPointerCapture(e.pointerId);
    el.classList.add("dragging");
    const start = sheet.clientWidth;
    // It stays centred, so each side moves by half.
    const move = (m) => set(start + (m.clientX - e.clientX) * 2);
    set(start);
    grip.addEventListener("pointermove", move);
    grip.addEventListener("lostpointercapture", () => (el.classList.remove("dragging"), grip.removeEventListener("pointermove", move)), { once: true });
  });
  grip.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -40, ArrowRight: 40 }[e.key];
    if (by) e.preventDefault(), set(sheet.clientWidth + by);
  });
  requestAnimationFrame(() => set(el.clientWidth));
  return { el, stop: () => f.stop() };
}

function page(item) {
  if (item.kind === "style") {
    const s = styleNamed(item.name);
    const own = Object.entries(s.light).map(([k]) => [k, solid(s, k)]).filter(([k, v]) => v && /^(#|rgb|hsl|ok|lab|lch|hwb)/.test(v) && !/shadow|gradient/.test(k));
    return h("div", { class: "page specimen", tabindex: "0", role: "region", "aria-label": `${item.title}, up close`, style: { "--b": solid(s, "background") ?? "#fff", "--f": solid(s, "foreground") ?? "#111", "--p": solid(s, "primary") ?? "#111", "--o": solid(s, "primary-foreground") ?? "#fff", "--r": s.light.radius ?? "8px", "--face": faceOf(s), "--body": follow(s, "font-sans") ?? "inherit" } },
      s.fonts && h("link", { rel: "stylesheet", href: s.fonts }),
      h("p", { class: "huge", "aria-hidden": "true" }, "Aa"),
      h("p", { class: "line" }, faces(s)),
      h("ul", { class: "swatches" }, own.map(([k, v]) => h("li", {}, h("i", { style: { background: v } }), h("span", {}, k), h("small", {}, v)))),
      h("article", {}, item.rules ? markdown(item.rules) : h("p", {}, "No rules are written down for this style yet. Ask your agent to write some with you, or add a rules.md to its folder.")));
  }
  const read = () => h("article", {}, markdown(item.content));
  const el = h("div", { class: "page", tabindex: "0", role: "region", "aria-label": item.title }, read());
  el.edit = () => {
    const area = h("textarea", { "aria-label": `Text of ${item.title}` });
    area.value = item.content;
    el.replaceChildren(area);
    area.focus();
    return area;
  };
  el.read = () => el.replaceChildren(read());
  return el;
}

/** Enough Markdown for skills and guides. Text only ever goes in as text. */
function markdown(text) {
  const out = [];
  const inline = (s) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean).map((p) => (p.startsWith("**") ? h("strong", {}, p.slice(2, -2)) : p.startsWith("`") && p.length > 1 ? h("code", {}, p.slice(1, -1)) : p));
  let list = null;
  let code = null;
  for (const raw of text.split("\n")) {
    // A rule can carry the pattern that check_code looks for.
    const line = code ? raw : raw.replace(/\s*<!--\s*check:.*?-->/g, " `checked`");
    if (code) {
      if (/^\s*```/.test(line)) code = null;
      else code.textContent += `${line}\n`;
      continue;
    }
    if (/^\s*```/.test(line)) {
      code = h("code");
      out.push(h("pre", { tabindex: "0" }, code));
      list = null;
      continue;
    }
    const head = line.match(/^(#{1,4})\s+(.*)/);
    const item = line.match(/^(\s*)([-*]|\d+[.)])\s+(.*)/);
    if (head) out.push(h(`h${Math.min(head[1].length + 1, 4)}`, {}, inline(head[2]))), (list = null);
    else if (item) {
      const tag = /\d/.test(item[2]) ? "ol" : "ul";
      if (item[1] && list?.lastChild) {
        const last = list.lastChild;
        const inner = last.lastElementChild?.matches("ul, ol") ? last.lastElementChild : last.appendChild(h(tag));
        inner.append(h("li", {}, inline(item[3])));
        continue;
      }
      if (list?.localName !== tag) out.push((list = h(tag)));
      list.append(h("li", {}, inline(item[3])));
    } else if (!line.trim()) continue;
    else if (list && /^\s/.test(line)) list.lastChild.append(" ", ...inline(line.trim()));
    else if (out.at(-1)?.localName === "p" && out.at(-1).open) out.at(-1).append(" ", ...inline(line));
    else out.push(h("p", {}, inline(line))), (list = null);
  }
  return out;
}

function side(item) {
  const note = h("p", { role: "status" });
  const doing = (work) => async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    note.replaceChildren();
    try {
      await work();
    } catch (err) {
      note.replaceChildren(err.message);
    }
    button.disabled = false;
  };
  const done = async (got, words) => {
    await refresh();
    wall();
    leave();
    say(told(got) ?? [words]);
  };
  const ask = `Use the ${item.title} (${item.name}) from our design library, ${lib.name}.`;
  const go_ = [];
  if (item.kind === "component") {
    const button = h("button", { class: "btn go", onclick: () => copy(button, ask) }, "Copy for your agent");
    const code = h("button", { class: "btn", onclick: () => copy(code, item.files[0].content) }, "Copy code");
    go_.push(button, code);
  } else if (item.kind === "style") go_.push(h("button", { class: "btn go", onclick: () => (leave(), scrollTo({ top: 0 }), wear(item.name)) }, "Try it on the wall"));
  else {
    const edit = h("button", { class: "btn go", onclick: () => {
      const p = $(".page", dialog);
      const area = p.edit();
      const save = h("button", { class: "btn go", onclick: doing(async () => done(await change("write", { name: item.name, content: area.value }), `${item.title} is saved.`)) }, "Save");
      const row = edit.parentElement;
      const before = [...row.children];
      row.replaceChildren(save, h("button", { class: "btn", onclick: () => (p.read(), row.replaceChildren(...before)) }, "Cancel"));
    } }, "Edit");
    const text = h("button", { class: `btn ${lib.local ? "" : "go"}`, onclick: () => copy(text, item.content) }, "Copy text");
    go_.push(lib.local && edit, text);
  }
  const facts = [
    item.when && item.when !== item.description && ["Use it when", item.when],
    item.uses?.length && ["Built from", item.uses.flatMap((n, k) => [k ? ", " : "", h("a", { href: `#${n}` }, n)])],
    item.usedBy?.length && ["Used by", item.usedBy.flatMap((n, k) => [k ? ", " : "", h("a", { href: `#${n}` }, n)])],
    item.npm?.length && ["Packages", item.npm.join(", ")],
    item.source && ["Came from", [/^https:/.test(item.source) ? h("a", { href: item.source, target: "_blank", rel: "noreferrer" }, new URL(item.source).host) : item.source, item.license ? `, ${item.license}` : ", licence not known"]],
  ].filter(Boolean);
  return h("aside", { class: "side", "aria-label": "About it" },
    h("p", {}, item.description || item.title),
    h("div", { class: "row" }, go_),
    note,
    item.install && h("div", {}, h("h3", {}, "Install"), copyable(item.install, true)),
    facts.length > 0 && h("dl", {}, facts.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))),
    h("div", { class: "rows" },
      item.kind === "component" && item.files.map((f) => fold(f.path.split("/").at(-1), () => copyable(f.content))),
      item.example && fold("Example", () => copyable(item.example)),
      item.css && fold("CSS", () => copyable(item.css)),
      lib.local && fold("History", async () => {
        const { versions } = await change("history", { name: item.name });
        if (!versions.length) return h("p", {}, "Nothing yet. Changes show up here once they are saved with git.");
        return h("ol", { class: "versions" }, versions.map((v, n) => h("li", {}, h("span", {}, v.note, h("small", {}, `${v.by}, ${new Date(v.at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`)), n > 0 && h("button", { class: "btn", "aria-label": `Bring back: ${v.note}`, onclick: doing(async () => done(await change("restore", { name: item.name, version: v.id }), `${item.title} is back to how it was.`)) }, "Bring back"))));
      }),
      lib.local && fold("Remove", () => [
        h("p", {}, item.usedBy?.length ? `${item.usedBy.join(", ")} ${item.usedBy.length > 1 ? "are" : "is"} built with this.` : "Agents stop using it. It can be brought back from the history."),
        h("button", { class: "btn", onclick: doing(async () => done(await change("remove", { name: item.name, evenIfUsed: true }), `${item.title} is out of the library.`)) }, item.usedBy?.length ? "Remove it anyway" : `Remove ${item.title}`),
      ]),
    ),
  );
}

/* ---------- Connecting agents ---------- */

async function connecting(first = false) {
  const { agents, invitation } = await change("agents");
  const result = h("div", { role: "status" });
  popup(
    h("div", { class: "sheetlike" },
      h("div", {}, h("h2", {}, first ? `${lib.name} is ready. Now give it to your agents.` : "Connect your agents")),
      h("section", {},
        h("p", {}, "Then ask for what you need: “Build a pricing page in our style”, or “Add this one to our library” with a link."),
        h("div", { class: "row" }, h("button", { class: "btn go", onclick: async (e) => {
          const button = e.currentTarget;
          button.disabled = true;
          const { done } = await change("connect").catch((err) => ({ done: [{ name: "It didn't work", said: err.message }] }));
          result.replaceChildren(...(done.length ? done.map((d) => h("p", {}, h("strong", {}, d.name), `: ${d.said}`)) : [h("p", {}, "No agents were found on this computer. Add it by hand below.")]));
          button.disabled = false;
        } }, "Connect the agents on this computer"), first && h("button", { class: "btn", onclick: () => dialog.close() }, "See the library")),
        result),
      h("section", {}, h("div", {}, h("h3", {}, "Any other agent"), h("p", {}, "design.md holds your style and rules in one file. Give it to agents that can’t connect, like ones in a browser. For whole pages, add design.css.")), h("div", { class: "row" }, h("button", { class: "btn", onclick: async (e) => copy(e.currentTarget, await (await fetch("design.md")).text()) }, "Copy design.md"), h("a", { class: "btn", href: "design.md", download: "design.md" }, "Download it"), h("a", { class: "btn", href: "design.css", download: "design.css" }, "Download design.css"))),
      invitation && h("section", {}, h("div", {}, h("h3", {}, "Teammates"), h("p", {}, "Anyone who can open the repository can use the library. Send them this, and they give it to their agent.")), copyable(invitation, true)),
      h("section", {}, h("h3", {}, "By hand"), h("div", { class: "rows" }, agents.map((a) => fold(a.name, () => [h("p", {}, a.how === "command" ? "Run this in a terminal:" : `Add this to its settings: ${a.where}`), copyable(a.text, a.how === "command")])))),
      h("section", {}, h("h3", {}, "Changes"), h("label", { class: "check" }, h("input", { type: "checkbox", checked: lib.review, onchange: async (e) => {
        const box = e.currentTarget;
        try {
          await change("settings", { review: box.checked });
          await refresh();
        } catch (err) {
          box.checked = !box.checked;
          result.replaceChildren(h("p", {}, err.message));
        }
      } }), h("span", {}, "Someone has to accept every change on GitHub before it is in the library."))),
    ),
  );
}

/* ---------- Starting ---------- */

function begin() {
  const { styles, sets } = lib.starters;
  const look = (s) => {
    const [b, f, p, on, , face] = s.look;
    paint.textContent = `:root { --background: ${b}; --foreground: ${f}; --primary: ${p}; --primary-foreground: ${on}; --display: "${face}", system-ui; --text: "${face === "Fraunces" ? "Inter" : face}", system-ui; }`;
    document.documentElement.style.colorScheme = shade(b) < 0.4 ? "dark" : "light";
  };
  type.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Fraunces:wght@400;600&family=Figtree:wght@400;500;600&family=Geist:wght@400;500;600&display=swap";
  look(styles[0]);
  const status = h("p", { role: "status" }, "Everything is saved as files in this repository. You can change all of it later.");
  const button = h("button", { class: "btn go" }, "Make the library");
  const form = h("form", { class: "begin", onsubmit: async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const count = sets.filter((s) => data.getAll("sets").includes(s.slug)).reduce((n, s) => n + s.count, 0);
    button.disabled = true;
    status.textContent = count ? `Copying about ${count} components. This takes a few seconds.` : "Making it.";
    try {
      const got = await change("setup", { name: data.get("name"), style: data.get("style"), sets: data.getAll("sets") });
      await load();
      await start();
      if (got.notes?.length) say([got.notes[0]]);
      connecting(true);
    } catch (err) {
      status.textContent = err.message;
      button.disabled = false;
    }
  } },
    h("div", {}, h("label", { class: "ask", for: "name" }, "What is your company called?"), h("input", { id: "name", name: "name", class: "name", required: true, maxlength: "40", autocomplete: "organization", placeholder: "Acme", autofocus: true })),
    h("fieldset", {}, h("legend", {}, "Start from a look"), h("div", { class: "picks" }, styles.map((s, n) => h("label", { class: "pick", style: { "--b": s.look[0], "--f": s.look[1], "--p": s.look[2], "--r": s.look[4], "--face": s.look[5] } }, h("input", { type: "radio", name: "style", value: s.slug, checked: n === 0, onchange: () => look(s) }), h("span", { class: "card" }, h("span", {}, s.title, h("i")), h("small", {}, s.description)))))),
    h("fieldset", {}, h("legend", {}, "And what to start with"), h("div", { class: "sets" }, sets.map((s, n) => h("label", { class: "pick" }, h("input", { type: "checkbox", name: "sets", value: s.slug, checked: n < 2 }), h("span", { class: "card" }, h("span", {}, s.title), h("small", {}, s.description)))))),
    h("div", { class: "end" }, button, status),
  );
  document.body.prepend(form);
  $("#name").focus();
}

function kinds() {
  const count = (k) => (k === "all" ? lib.items.length : lib.items.filter((i) => i.kind === k).length);
  $(".kinds").replaceChildren(...KINDS.filter(([k]) => count(k)).map(([k, title]) => h("button", { class: "kind", "aria-pressed": String(k === kind), onclick: () => ((kind = k), kinds(), wall()) }, title, h("sup", {}, String(count(k))))));
}
async function refresh() {
  await load();
  kinds();
}
/** Online before it is set up, as when a hosting service made the copy. */
function waiting() {
  document.title = "Your design library";
  const line = (text) => h("div", { class: "code line" }, h("pre", {}, text), h("button", { class: "copy", onclick: (e) => copy(e.currentTarget, text) }, "Copy"));
  const step = (title, ...rest) => h("section", {}, h("h2", {}, title), ...rest);
  document.body.prepend(h("main", { class: "sheetlike" },
    h("div", {}, h("h1", {}, "Your library is online. Now make it yours."), h("p", {}, "This page fills itself in as soon as the library is set up. That happens on your computer, which needs git and Node.js 20 or newer.")),
    step("1. Get your copy", h("p", {}, lib.repo ? "Clone your repository to a folder where it can stay." : "Copy your repository’s address from GitHub, and clone it to a folder where it can stay."), line(`git clone ${lib.repo ?? "https://github.com/your-company/design-library"} design-library`)),
    step("2. Open it", h("p", {}, "Type your company’s name, pick a look, and connect your agents."), line("cd design-library && node library.mjs")),
    step("3. Come back here", h("p", {}, "Setting it up saves to GitHub, and this page is built again from what you saved. Anyone with this address can open it unless you turned on a login where it is hosted.")),
  ));
}
async function start() {
  document.title = lib.name;
  worn.name = lib.style;
  worn.dark = keep.get("dark") ?? false;
  $(".begin")?.remove();
  scrollTo(0, 0);
  const input = h("input", { type: "text", autocomplete: "off", spellcheck: false, "aria-label": lib.local ? "Search, or paste a component to add" : "Search", placeholder: lib.local ? "Search, or paste a link to add" : "Search", oninput: () => {
    controls();
    if (looksCopied(input.value)) return;
    query = input.value.trim();
    wall();
  } });
  const bar = h("form", { class: "bar", role: "search", onsubmit: (e) => (e.preventDefault(), lib.local && looksCopied(input.value) && add(input.value)) }, input, h("span", { class: "tools", style: { display: "contents" } }), h("button", { class: "main", hidden: true }, h("span", { class: "label" }, "Add")));
  const nav = h("nav", { "aria-label": "Kinds" }, h("span", { class: "kinds", style: { display: "contents" } }), h("span", { class: "count", role: "status" }), lib.repo && h("a", { href: lib.repo, target: "_blank", rel: "noreferrer" }, "GitHub"));
  document.body.prepend(
    h("header", { class: "top" }, h("h1", {}, lib.name), nav),
    h("main", {}, h("div", { class: "spectrum", role: "group", "aria-label": "Colours of the style" }), h("ul", { class: "wall", role: "list" })),
    h("div", { class: "dock" }, h("div", { class: "say", role: "status" }), bar),
  );
  kinds();
  dock();
  dress();
  wall();
  resized.observe(document.documentElement);
  if (lib.broken?.length) say([`These can't be read: ${lib.broken[0]}`]);
  if (location.hash.length > 1) route();
}

// Copy a component on any site, come here, paste.
addEventListener("paste", (e) => {
  if (!lib?.ready || !lib.local || e.target.closest?.("input, textarea") || dialog.open) return;
  const text = e.clipboardData.getData("text");
  if (!looksCopied(text)) return say(["That isn't a link or an install command. For code, tell your agent to add it."]);
  $(".bar input").value = text.trim().replace(/\s+/g, " ");
  controls();
  add(text);
});
addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.target.closest?.("input, textarea, [contenteditable]") && !dialog.open) e.preventDefault(), $(".bar input")?.focus();
});

load().then(
  () => (lib.ready ? start() : lib.local ? begin() : waiting()),
  (e) => document.body.prepend(h("main", { class: "sheetlike" }, h("div", {}, h("h2", {}, "The library couldn't be opened.")), h("p", {}, e.message))),
);
