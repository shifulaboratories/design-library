import assert from "node:assert/strict";
import { test } from "node:test";
import { extensions } from "../src/extensions";
import { accessibility } from "../src/extensions/accessibility";

const problems = (code: string) => accessibility.check!(code, null).map((f) => f.line);

test("finds pictures without alt text, and leaves the others alone", () => {
  assert.deepEqual(problems(`<div>\n  <img src={a > b ? "x" : "y"} />\n</div>`), [2]);
  assert.deepEqual(problems(`<img src="/a.png" alt="" />\n<Image {...props} />`), []);
});

test("finds a focus outline removed with nothing in its place", () => {
  assert.deepEqual(problems(`<a className="outline-none">x</a>`), [1]);
  assert.deepEqual(problems(`<a className="outline-none focus-visible:ring-2">x</a>`), []);
});

test("extensions don't share names", () => {
  for (const names of [extensions.map((e) => e.name), extensions.flatMap((e) => e.tools ?? []).map((t) => t.name), extensions.flatMap((e) => e.sites ?? []).map((s) => s.name)])
    assert.equal(new Set(names).size, names.length);
  for (const { name, sites = [] } of extensions) for (const s of sites) assert.ok(s.url.includes("{name}") && s.url.startsWith("https://"), `${name}: ${s.name}`);
});
