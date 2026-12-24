/** Everything check_code looks for, in one go: the style, the company's own rules and what extensions add. */
import { checkCode, type Finding } from "./check";
import { extensions } from "./extensions";
import { rulesOf } from "./rules";
import type { Library } from "./store";

export function review(library: Library, code: string, styleName?: string): Finding[] {
  const style = library.style(styleName);
  const { rules } = rulesOf(library.list(), style);
  return [...checkCode(code, style?.data ?? null, library.list("component"), rules), ...extensions.flatMap((e) => e.check?.(code, style) ?? [])].sort((a, b) => a.line - b.line);
}
export const findings = (found: Finding[], where = "Line ") => found.map((f) => `${where}${f.line}: ${f.problem} ${f.fix}`);
