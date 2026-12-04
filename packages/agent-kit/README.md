# @openpet/agent-kit

Connects an agent to an openpet creature through the lifecycle port and intents.

**Layer:** Agent kit. See [contributing/architecture.md](../../contributing/architecture.md).

The lifecycle port takes a standard set of typed events that agent stacks report, with a plain text stream as the baseline. Success and failure come from observed events, never from the agent's words. The kit generates the contract prompt from a manifest, parses the `feel`, `look` and `do` intents the mind writes inline, drops the ones the manifest doesn't declare, strips them from the text and anchors each one to its place in it. Snapshots answer questions about the creature.

**Never:** Setting channels or bypassing the engine. It imports types only from core.

**Exists, experimental:** `createIntentParser`. It takes the mind's streamed text in chunks split anywhere, strips every `feel`, `look` and `do` tag, and returns the stripped text, each declared `feel` intent anchored to its offset in that text, and every dropped tag with the reason. Offsets count UTF-16 code units, as `string.length` does. The host calls `runtime.express` once the displayed text is at or past an intent's offset, at once if it already is, drops the intents it hasn't reached when the user cuts the answer off, and decides whether to print what was dropped. `look` and `do` tags are dropped until those verbs exist. The lifecycle port, the contract prompt and snapshots are planned.
