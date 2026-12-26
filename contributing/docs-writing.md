# Writing docs

How Markdown in this repo is written: READMEs, `contributing/`, skills, expert files and, later, user docs. Use the [write-docs](../.agents/skills/write-docs/SKILL.md) skill to write or review any of them.

## What goes in Markdown

- **How to work, never what the code defines.** Types define the contract and the conformance tests define its behavior. A doc links to them and never copies a signature, a default or a number.
- **No decision records.** There are no ADRs, spec folders or `decisions.md` files. A settled decision shows up in code. An open question goes under [Not settled yet](architecture.md#not-settled-yet).
- **One job per file.** If a file needs a second heading level to hold two topics, it is two files.
- **No placeholders.** A folder with no code yet gets one short README: what will live there and which layer it belongs to.

## How it reads

- Plain words for someone who has never heard of openpet. The root README is the test: a newcomer should get it in one read.
- Use the [glossary](architecture.md#glossary) terms exactly, every time. "Affect", not "emotional state" in one place and "mood" in another.
- Short declarative sentences. One idea each.
- Lead with what the reader does or gets. Put the reason after, if it's needed.
- No filler: no "simply", "just", "powerful", "seamless", "robust", no "it's worth noting", no closing summary.
- Lists for parallel items, tables for comparisons, prose for reasoning.
- Every command in a doc is one you ran, with its exit code checked.

## Package READMEs

Name the package, say in one sentence what it is, name its layer with a link to [architecture.md](architecture.md), and say what it owns and never does. Add usage only when there's an API to use.

npm shows a public package's README outside the repo, and its source isn't packed. Link to any file of the repo by its full GitHub URL. `pnpm check:pack` fails on a relative link that leads to no packed file.
