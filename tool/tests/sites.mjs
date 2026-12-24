/** Stands in for the internet, inside each copy of the library that a test starts. */
const component = (name, code, more = {}) => JSON.stringify({ name, type: "registry:ui", files: [{ path: `components/ui/${name}.tsx`, type: "registry:ui", content: code }], ...more });
const sites = {
  "https://ui.shadcn.com/r/registries.json": JSON.stringify([{ name: "@odd", url: "https://odd.test/r/{name}.json", homepage: "https://odd.test" }]),
  "https://design.shifulab.com/r/theme-cobalt.json": JSON.stringify({
    name: "theme-cobalt",
    type: "registry:theme",
    title: "Cobalt",
    cssVars: { theme: { "color-muted": "var(--muted)" }, light: { background: "#ffffff", surface: "#fafafa", "surface-2": "#eeeeee", foreground: "#111111", muted: "#666666", primary: "#164cf4", "primary-foreground": "#ffffff" } },
  }),
  "https://design.shifulab.com/r/button.json": component("button", `export const Button = () => <button className="bg-primary text-muted">Go</button>;`, { meta: { example: "export default () => null", useWhen: "Any action." } }),
  "https://design.shifulab.com/r/price-card.json": component("price-card", `import { Button } from "@/components/ui/button";\nexport const PriceCard = () => <Button />;`, {
    registryDependencies: ["https://design.shifulab.com/r/utils.json", "https://design.shifulab.com/r/button.json"],
  }),
  "https://magicui.design/r/marquee.json": component("marquee", `export const Marquee = () => <div />;`),
  // Another site's button, which offers something else, and a component that needs that.
  "https://magicui.design/r/button.json": component("button", `export function ShinyButton() { return <b />; }`),
  "https://magicui.design/r/toolbar.json": component("toolbar", `import { ShinyButton } from "@/registry/magicui/button";\nexport const Toolbar = () => <ShinyButton />;`),
  "https://odd.test/components/fancy-thing": `<code>npx shadcn@latest add <b>https://odd.test/r/fancy.json</b></code>`,
  "https://odd.test/r/fancy.json": component("fancy", `export const Fancy = () => <i className="text-muted-foreground" />;`),
};
if (process.env.TEST_PUBLIC) sites["https://api.github.com/repos/acme/design"] = "{}";

const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  if (!url.startsWith("https://")) return real(input, init);
  return url in sites ? new Response(sites[url]) : new Response("Not found", { status: 404 });
};
