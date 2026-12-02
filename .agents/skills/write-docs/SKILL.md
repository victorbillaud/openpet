---
name: write-docs
description: Writes and reviews openpet Markdown (READMEs, contributing guides, test docs, skills and expert files) so it is short, plain, uses the glossary terms and never restates what the code defines. Use whenever you write or review a Markdown file in this repo.
metadata:
  internal: true
---

# Write openpet docs

The bar: someone who has never heard of openpet reads the page once and knows what to do. Nothing on it goes stale when the code changes.

## 1. Find the page's one job

Say in one sentence what the reader does after reading it. If you need two sentences, write two pages. Check the page doesn't already exist: [contributing/README.md](../../../contributing/README.md) lists the guides.

## 2. Decide what belongs

Read [docs-writing.md](../../../contributing/docs-writing.md). Then:

- **Keep out what code defines.** Signatures, defaults, numbers, channel names, the dependency table. Link to the file that defines it.
- **Keep out decisions.** No decision records. An open question goes under [Not settled yet](../../../contributing/architecture.md#not-settled-yet). A settled one shows up in code.
- **Keep out guesses.** If the code doesn't do it yet, don't describe it as if it did.

## 3. Write

- Use the [glossary](../../../contributing/architecture.md#glossary) terms, the same one every time.
- Short declarative sentences. Lead with what the reader does or gets.
- Lists for parallel items, tables for comparisons, prose for reasons.
- No filler, no hedging, no closing summary.

## 4. Verify

- Run every command on the page and check its exit code.
- Open every link and anchor.
- Run `pnpm format:write`, then `pnpm format`.
- Run [unslop](../unslop/SKILL.md) on the diff.
