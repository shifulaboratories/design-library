# Security

**Reporting a problem.** Use "Report a vulnerability" on this repository's Security tab. Please don't open a public issue.

**What to know**

- Access is your repository's access. The tool uses the git sign-in already on your computer, and has no keys, accounts or servers of its own.
- Putting the gallery online publishes it. A private repository doesn't change that, so turn on a login where you host it if it isn't for everyone. See "Who can open it" in the README.
- On your computer, the gallery listens to that computer only. Other computers can't open it, and websites you visit can't read or change the library through it.
- Components are code from other people. In the gallery they run in a frame on a separate address, where they can't reach the library. In your products they run like any other code, so read what you add.
- `library.mjs` and `extensions/` run on the computer of everyone who uses the library. Protect the `main` branch if more people can write to the repository than you would trust with that.
- Agents read the text of skills and guides. The library tells them it is reference material, but only add skills you have read.
- Agents can add, change and remove things as far as the person they work for can. Everything is a commit, so everything can be undone. Add `--read-only` after `mcp` in an agent's settings to stop it changing the library.
