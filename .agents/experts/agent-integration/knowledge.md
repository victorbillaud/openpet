# Agent integration: knowledge

Part 1 is what holds for any agent stream. Part 2 is how it applies to openpet. Part 3 is the checklist a review walks.

## 1. Agent streams

### How text arrives

- Models stream tokens, and transports batch them, so text arrives in bursts of uneven size with gaps between. A gap can be the model thinking, a tool running or the network.
- A chunk boundary can fall anywhere: mid-word, mid-character for some encodings, and mid-tag for anything parsed inline.
- A stream can end three ways: normally, with an error, or cut off when the user interrupts. Consumers have to handle all three at any point.

### Inline markup in model output

- Models follow a format they've been shown in the prompt most of the time, not always. A parser has to expect malformed, unknown and unclosed tags.
- A streaming parser holds back text that might be the start of a tag until it can tell, and releases it as plain text once it can't be one. Releasing early leaks a partial tag to the screen.
- An inline marker's position is the offset in the text with markup removed, which is what the user sees and what a speech-like voice follows.
- How often a model emits a marker follows the prompt's examples and wording. Too few examples and it never emits them; too many and it emits them everywhere.

### AG-UI

AG-UI is an open, event-based protocol between agent backends and user-facing apps. Its events include run lifecycle (`RUN_STARTED`, `RUN_FINISHED`, `RUN_ERROR`), steps (`STEP_STARTED`, `STEP_FINISHED`), text messages (`TEXT_MESSAGE_START`, `TEXT_MESSAGE_CONTENT`, `TEXT_MESSAGE_END`), tool calls (`TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`, `TOOL_CALL_RESULT`) and state (`STATE_SNAPSHOT`, `STATE_DELTA`). `TEXT_MESSAGE_CHUNK` and `TOOL_CALL_CHUNK` are shortcuts that a client expands into start, content and end events. `TOOL_CALL_END` marks the end of the call's arguments streaming, not the end of the tool's run. A tool's result comes in `TOOL_CALL_RESULT`, possibly much later. Check the current AG-UI docs before relying on any of these names.

## 2. In openpet

- **Where.** The agent kit lives in `packages/agent-kit`, bridges in `packages/bridge-*`, and the builder skill in `packages/core/skills/openpet`. Nothing is implemented yet.
- **Two speeds.** The mind sets how the creature feels every few seconds. Behaviors keep it alive every tick. Aliveness never depends on the agent.
- **Three channels from the mind:**
  - **Body language, for free.** Six lifecycle events: turn started, text, tool started, tool ended, turn ended, error. The creature reacts to them with no prompt or tokens. A plain text stream is the baseline with no integration.
  - **Intentional emotions.** A contract prompt, generated from the manifest, lists the allowed intents. The mind writes them inline. The kit validates them, strips them, and anchors each to its place in the text, so the creature reacts when the babble reaches that point, not when the token arrives.
  - **Questions and actions.** A tool call or a snapshot. Feelings never wait for an answer.
- **Intents, never channel values.** Nothing in the kit or a bridge writes a channel.
- **Timing.** The babble planner smooths bursty text with a small buffer inside the planning horizon. Planned events are cancelled when the user interrupts or the answer stops.
- **The mind test** passes when intents come at a reasonable frequency, nearly all are valid, reactions land at the right place in the text, and no tag leaks into the displayed text.
- **Bridges** translate one agent stack into lifecycle events and contain no creature logic. V1 ships one, for AG-UI.
- **Not settled:** the tag syntax, the prompt's wording, and the payload of each lifecycle event. The mapping from AG-UI events to lifecycle events is part of the bridge, which doesn't exist yet. See [Not settled yet](../../../contributing/architecture.md#not-settled-yet). Point out the trade-offs, but don't pick.

## 3. Review checklist

1. Feed the parser a tag split across two chunks, at every split point. Does any part of it reach the displayed text?
2. Feed it an unknown intent, a malformed tag and an unclosed tag at the end of the stream. Is each dropped or released as text, never shown as a tag?
3. Is each intent anchored to its offset in the stripped text, not to its arrival time?
4. Interrupt mid-answer. Are planned events cancelled, and does the creature keep breathing and blinking?
5. Raise an error mid-tool-call. Does the lifecycle port report it, and does the creature stay alive?
6. Does a bridge contain anything beyond translating events? Does anything write a channel?
7. Does a plain text stream alone, with no bridge, still bring the creature to life?
8. Does anything make the creature wait for the agent?
