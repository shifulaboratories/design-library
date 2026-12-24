/** Adds a few accessibility problems to check_code: ones that can be seen in the code alone. */
import type { Finding } from "../check";
import type { Extension } from "../extend";

export const accessibility: Extension = {
  name: "accessibility",
  check(code) {
    const out: Finding[] = [];
    const lineOf = (at: number) => code.slice(0, at).split("\n").length;
    for (const m of code.matchAll(/<(?:img|Image)\b(?:[^>"'{]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*>/g))
      if (!/\balt=|\{\.\.\./.test(m[0])) out.push({ line: lineOf(m.index), problem: "This picture has no alt text.", fix: `Say what it shows, or use alt="" if it is decoration.` });
    for (const m of code.matchAll(/\b(?:focus:)?outline-none\b/g))
      if (!/focus-visible:|focus:ring|focus-within:/.test(code)) {
        out.push({ line: lineOf(m.index), problem: "The focus outline is removed, so keyboard users can't see where they are.", fix: "Add a focus-visible style in its place." });
        break;
      }
    return out;
  },
};
