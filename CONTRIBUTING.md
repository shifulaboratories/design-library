# Building on it

## Extensions

A file in `extensions/` adds to your own library. It is plain JavaScript, needs no build step, and stays when you update the tool. Save this as `extensions/ours.mjs`:

```js
export default ({ z, Refusal }) => ({
  name: "ours",

  // Component sites you use, with a licence somebody has read. Any shadcn registry works without this too.
  sites: [{ name: "@ours", url: "https://ui.example.com/r/{name}.json", homepage: "https://ui.example.com", license: "MIT", shareable: true }],

  // Tools your agents get.
  tools: [
    {
      name: "brand_photos",
      title: "Find brand photos",
      description: "Finds approved photos by subject. Use it instead of stock photos.",
      access: "read",
      input: z.object({ subject: z.string() }),
      run: async ({ subject }, { library }) => `Photos of ${subject} for ${library.settings.name}: https://photos.example.com/?q=${encodeURIComponent(subject)}`,
    },
  ],

  // Things check_code should point out.
  check: (code) => code.split("\n").flatMap((text, i) => (/lorem ipsum/i.test(text) ? [{ line: i + 1, problem: "Placeholder text.", fix: "Write the real words." }] : [])),

  // Looks at everything before it is saved. Change it, or refuse it.
  beforeSave: (drafts) => {
    for (const d of drafts) if (!d.description) throw new Refusal(`Say in one sentence what ${d.name} is.`);
    return drafts;
  },
});
```

Start a new agent session to use it. Every part is optional. The types are in [`tool/src/extend.ts`](tool/src/extend.ts).

An extension runs on the computer of everyone who uses the library, so look at changes to `extensions/` and `library.mjs` the way you look at any other code. The library's own tools can't write to either.

## The tool itself

```sh
cd tool
npm install
npm test          # makes library.mjs and runs it the way agents and people do
npm run typecheck
npm run build     # only makes library.mjs. Commit it with your change
```

| File in `tool/` | What it does |
| --- | --- |
| `src/main.ts` | The commands |
| `src/store.ts` | The library as files: reading, saving, finding |
| `src/git.ts` | Saving, suggesting, history. Makes the commit first and touches the folder last |
| `src/mcp.ts` | The tools agents get |
| `src/fetch-remote.ts` | Reading other component sites |
| `src/shape.ts` | One form for components and colours from anywhere |
| `src/check.ts` | What `check_code` looks for |
| `src/rules.ts`, `src/review.ts` | Rules in guides that carry a check, and running every check at once |
| `src/design.ts` | `design.md` and `design.css`. Add a class to its list and both get it |
| `src/serve.ts` | `registry.json`, and what the gallery shows |
| `src/gallery.ts`, `src/setup.ts` | The gallery's server and what can be done in it |
| `src/build.ts` | The gallery as a website |
| `src/extensions/` | Extensions that ship with the tool |
| `gallery/` | The gallery's page, and the frame that draws one component |

The tests start real copies of the library on real git repositories in a temporary folder, with other websites replaced by the ones in `tests/sites.mjs`.

Pull requests are welcome. Small ones with a test go in fastest. New component sites need a link to their licence.

## Ideas we'd like help with

- A server version for agents that run in a browser.
- Other frameworks: Vue, Svelte and plain HTML.
- Reading colours and type from a Figma file.
- Comparing a finished page with the style from a screenshot.
- A page that shows two test results side by side, without saying which is which.
- Checks on pull requests, with a comment that says what to change.
