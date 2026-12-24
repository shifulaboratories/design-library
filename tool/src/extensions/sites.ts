/**
 * Component sites the library knows by name, with licences a person has read. Every other site counts as
 * "not known", whatever its files say about themselves, until someone in the company has read its terms.
 */
import type { Extension } from "../extend";

export const sites: Extension = {
  name: "sites",
  sites: [
    { name: "@shifu", url: "https://design.shifulab.com/r/{name}.json", homepage: "https://design.shifulab.com", license: "MIT", shareable: true },
    { name: "@shadcn", url: "https://ui.shadcn.com/r/styles/new-york-v4/{name}.json", homepage: "https://ui.shadcn.com", license: "MIT", shareable: true },
    { name: "@magicui", url: "https://magicui.design/r/{name}", homepage: "https://magicui.design", license: "MIT", shareable: true },
    { name: "@kokonutui", url: "https://kokonutui.com/r/{name}.json", homepage: "https://kokonutui.com", license: "MIT", shareable: true },
    // Forbids selling the components themselves or offering them as a library.
    { name: "@react-bits", url: "https://reactbits.dev/r/{name}.json", homepage: "https://reactbits.dev", license: "MIT with Commons Clause", shareable: false },
  ],
};
