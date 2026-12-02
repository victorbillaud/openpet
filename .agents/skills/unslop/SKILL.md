---
name: unslop
description: Cleans an openpet diff before commit. Removes comments that restate the code, filler docs, defensive checks the types rule out, one-caller helpers, vague names and filler prose, without changing behavior. Use when you finish a change, or when a file reads as generated. Pass files to go beyond the diff.
metadata:
  internal: true
---

# Unslop

Cut what a careful human author wouldn't have written. Behavior stays the same.

## 1. Get the scope

The staged and unstaged diff (`git diff HEAD`), or the files you were given. Touch nothing outside it.

## 2. In code, remove

- **Comments that say what the code does**, what a value is, or which section starts here. Keep a comment only if a reader would get the code wrong without it.
- **Doc blocks that repeat the signature.**
- **Defensive checks the types already rule out.** Validation belongs at boundaries: a manifest from disk, a tag in the agent's text, an event from a bridge.
- **Helpers with one caller** that don't name a real idea. Inline them.
- **Options nobody passes**, unused exports and dead branches.
- **Swallowed errors.** A `catch` that hides a failure goes. The runtime detaching a failing renderer is the one deliberate place errors are contained.
- **Vague names**: `data`, `info`, `item`, `handle`, `manager`, `util`, `helper`. Use the glossary term for what it is.
- **Synonyms for glossary terms**, like "emotion" for affect or "command" for intent.

## 3. In prose, remove

- Filler: "simply", "just", "basically", "powerful", "seamless", "robust", "it's worth noting", "in order to".
- Hedging that carries no information, and closing summaries.
- Anything that restates what code defines. Link to it.

## 4. Check

Run `pnpm lint && pnpm format && pnpm typecheck && pnpm test && pnpm check:deps`, and read each exit code. If a test fails, you changed behavior: undo that cut.
