/**
 * Rules that check themselves. A line in a guide, or in a style's rules, can carry a pattern:
 *   - Say "clients", never "users". <!-- check: /\busers?\b/i -->
 * People and agents read the sentence. check_code looks for the pattern.
 */
import type { Item } from "./types";

export type Rule = { rule: string; find: RegExp; from: string };

const CHECK = /\s*<!--\s*check:\s*\/(.+?)\/([a-z]*)\s*-->/;
const ITEM = /^\s*(?:[-*]|\d+[.)])\s+/;

/** Reads a pattern. Says why when it can't be used. */
export function pattern(source: string, flags = ""): RegExp | string {
  // A repeat inside a repeat can take minutes on one long line.
  if (/\([^()]*[+*}][^()]*\)\s*[+*{]/.test(source)) return "it repeats something that already repeats, which can take forever";
  try {
    const found = new RegExp(source, [...new Set(flags.replace(/[gy]/g, ""))].join(""));
    return found.test("") ? "it matches everything" : found;
  } catch (e) {
    return (e as Error).message;
  }
}

/** The text without its patterns, the way an agent should read it. */
export const plain = (text: string) => text.replace(new RegExp(CHECK, "g"), "");

export function rulesIn(text: string, from: string): { rules: Rule[]; broken: string[] } {
  const rules: Rule[] = [];
  const broken: string[] = [];
  let item = "";
  for (const line of text.split("\n")) {
    if (ITEM.test(line)) item = line.replace(ITEM, "");
    else if (/^\s+\S/.test(line)) item += ` ${line.trim()}`;
    else item = line;
    const m = line.match(CHECK);
    if (!m) continue;
    const rule = plain(item).replace(/\*\*/g, "").trim();
    const find = pattern(m[1], m[2]);
    if (typeof find === "string") broken.push(`${from}: the check on "${rule}" can't be used: ${find}`);
    else rules.push({ rule, find, from });
  }
  return { rules, broken };
}

/** Every rule that applies: the guides read before each build, and the style's own. */
export function rulesOf(items: Item[], style: Item<"style"> | null) {
  const all = items.filter((i) => i.kind === "guide" && i.always).map((g) => rulesIn((g as Item<"guide">).data.content, g.title));
  if (style?.data.rules) all.push(rulesIn(style.data.rules, style.title));
  return { rules: all.flatMap((a) => a.rules), broken: all.flatMap((a) => a.broken) };
}
