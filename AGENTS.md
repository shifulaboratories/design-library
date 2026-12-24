# For agents

This repository is a company's design library. `library.mjs` is a program that serves it to agents over MCP. It needs Node.js 20 or newer and nothing else. Don't install anything.

## Asked to set it up

1. Make sure this folder is a clone that can stay where it is, not a temporary one.
2. If there is no `library.json`, the library is new. Ask the person what the company is called, which look to start from (soft, cobalt, editorial, field or console) and which components (basics, website, app). Design skills are optional: add `skills` to the list only if they want them. Then run `node library.mjs setup "Acme" --style cobalt --with basics,website` with their answers. If they would rather see the looks first, run `node library.mjs`, which opens a page with the same questions.
3. Run `node library.mjs connect`. It adds the library to Claude Code, Codex and Cursor when they are on this computer. For any other agent, add an MCP server that runs `node` with two arguments: the full path of `library.mjs`, and `mcp`.
4. Tell the person to start a new session, so the tools show up.

## Building interfaces

Use the library's tools: `start_building` first, then `get_item`, and `check_code` at the end. For a report, proposal, deck or other page outside a project, call `start_building` with `page: true`.

If the tools aren't connected, read `design.md`. It has the style, the rules and what to build with. Check your work with `node library.mjs check <file>`.

## Changing the library

When the person corrects something that will hold next time too, keep it with `save_rule`.

Prefer the tools, which keep `registry.json`, `design.md` and `design.css` right and save through git. When editing files by hand, run `node library.mjs check` and `node library.mjs index` before you commit. Don't edit those three by hand, or `library.mjs`, which is made from `tool/`.
