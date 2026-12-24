# Internal Design Library

Your company's own design library, in your own GitHub repository. It holds your components, styles, design skills and guides, and your agents build from it.

- **Copy a component from any site, say "add this one".** A link, a shadcn command or pasted code all work. What the component needs comes along.
- **Every agent builds in your style.** Claude Code, Cursor, Codex and others get your colours, your rules and your components before they write a page.
- **Corrections stick.** Tell your agent once what was wrong. It becomes a rule every agent follows, with an automatic check where one is possible.
- **Nothing to host.** No server, no account, no database, no cost. It is files in a repository and one program that runs on your computer.
- **GitHub does the rest.** Who can see it, who can change it, what needs approval and how to undo it are your repository's own settings.

![The gallery, showing live components in the company's style](docs/gallery.webp)

## Set it up

You need [Node.js](https://nodejs.org) 20 or newer, and git.

1. Press **Use this template** at the top of this page. Choose private or public.
2. Clone your copy to a folder where it can stay, and open it:

   ```sh
   git clone https://github.com/your-company/design-library
   cd design-library
   node library.mjs
   ```

3. The gallery opens. Type your company's name, pick a look, and press **Connect the agents on this computer**.

There is nothing to install. `library.mjs` is the whole program.

**Or let your agent do it.** After step 1, say this to it:

> Set up our design library. Clone https://github.com/your-company/design-library to a folder where it can stay, then follow its AGENTS.md.

Teammates do the same with the clone they make. The gallery's Connect page has the exact words to send them.

## Use it

Ask your agent:

- "Build a pricing page in our style."
- "Add this one to our library: https://magicui.design/docs/components/marquee"
- "That card you just made is good. Save it to our library."
- "Check this page against our style."
- "Make a renewal proposal for Harbour Foods." Pages outside a project are built from your `design.css`.
- "We say clients, not users. Remember that."
- "Make the corners rounder everywhere." It changes the style, and the next page follows.

Or open the gallery with `node library.mjs`:

- **Paste** a link or an install command anywhere on the page to add it.
- **Change a colour** in the strip at the top and watch every component follow. Save it when it's right.
- **Try another style** on the whole library before you switch.
- **Drag the edge** of a component to see it at any width.

In a project that uses shadcn, components also install straight from your repository. Private ones work once you're signed in with `gh auth login`:

```sh
npx shadcn@latest add your-company/design-library/button
```

## One file for any agent

Every time something is saved, the library also writes two files:

- **`design.md`** holds how your company designs: the style, the rules, the patterns to avoid and what to build with. Any agent that can read a file can use it, in a chat, in v0 or in a browser.
- **`design.css`** holds your look as about 30 named classes. Agents build pages from the names listed in `design.md` and never have to read the stylesheet, so they stop making up sizes and spacing.

Give an agent both, or a link to the first. They are as private as your repository. If you put the gallery online, they are published with it, at `design.md` and `design.css`.

The idea comes from [how Vercel's agents use design.md](https://vercel.com/blog/how-our-agents-build-on-brand-pages-with-design-md).

## Rules that check themselves

A line in a guide can carry a pattern:

```md
- Say "clients", never "users". <!-- check: /\busers?\b/i -->
```

People and agents read the sentence. The check finds the pattern, for agents through `check_code` and for you with `node library.mjs check page.html`. Your agent writes these for you when you correct it. New libraries start with a list of patterns that make pages look generated, in `guides/patterns-to-avoid.md`. Change it to your taste.

To see what the library changes, ask your agent to "test our style". It makes the same page with and without the library, from a fixed brief, and shows you both without saying which is which. That uses your agent's own plan, so it asks first.

## Who can do what

| You want | Do this on GitHub |
| --- | --- |
| Only the team sees it | Make the repository private and add people to it |
| Some people only look and build | Give them read access |
| Changes are looked at first | Protect the `main` branch, or tick the box on the gallery's Connect page |
| Take something back | Press "Bring back" in its history, or tell your agent to undo it |

When someone may not change the library directly, their agent opens a request on GitHub instead. With the [GitHub command line](https://cli.github.com) installed it is a finished pull request, and without it you get a link that opens one. They need write access to do that.

**In a public library**, everything you add is shared with everyone. Components whose licence is unknown or limited are refused until a person has read the licence and says so in the gallery. Agents can't say it for you.

## What's in the repository

```
library.json              Its name, its usual style
components/button/        The code, an example, and component.json
styles/cobalt/            style.json, and rules.md on how to use it
skills/design-review/     SKILL.md, the format Claude and others use
guides/house-rules.md     Written advice. "always: true" is read before every build
extensions/               Your own additions to the tool, if any
registry.json             Made by the tool, for the shadcn command
design.md, design.css     Made by the tool, for agents without it
library.mjs               The tool
```

Edit any of these by hand if you like. Run `node library.mjs check` afterwards to see if something is off, and `node library.mjs index` to update the files made from the others.

`tool/`, `docs/` and `.github/workflows/check.yml` are how the tool itself is made. You can delete them from your copy.

## Put the gallery online

Only if you want to. It needs a public repository, or GitHub Enterprise for a private one:

1. In your repository, open **Settings, Pages** and set the source to **GitHub Actions**.
2. Save any change. The gallery is published each time the library changes.

To host it somewhere else, `node library.mjs build` writes it to `site/` as plain files.

## Keep it up to date

```sh
node library.mjs update
```

This replaces `library.mjs` with the newest version and touches nothing else. Look it over and commit it.

## Good to know

- Previews load React, Tailwind and npm packages from public addresses, so they need a connection. Your code isn't sent anywhere.
- Components are React with Tailwind and the usual shadcn names for colours. Colours that other sites use and your style lacks are filled in from your own.
- Agents that run in a browser, such as claude.ai, can't reach a program on your computer. Give them `design.md` and `design.css`, or the repository through their GitHub connection.
- Some component sites have no install command for their components. Paste the code to your agent instead.

## Make it yours

Add tools, checks and component sites with a small file in `extensions/`. See [CONTRIBUTING.md](CONTRIBUTING.md), which also covers changing the tool itself.

MIT licence. Made by [Shifu Labs](https://shifulab.com), next to the free component library at [design.shifulab.com](https://design.shifulab.com). Components you add keep their own licences.
