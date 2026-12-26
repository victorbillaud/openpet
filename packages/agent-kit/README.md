# @openpet/agent-kit

Connect an agent to a creature with lifecycle events and inline intents.

The [agent kit](https://github.com/victorbillaud/openpet/blob/main/contributing/architecture.md#lifecycle-port) imports only types from core. It never writes channels or bypasses the engine. Its exports are experimental. Snapshots are planned.

## Give the mind its vocabulary

Pass the loaded creature's `intents` to [`contractPrompt`](https://github.com/victorbillaud/openpet/blob/main/packages/agent-kit/src/prompt.ts). Use the result as system instructions if it has text. Give the same declarations to the reveal, parser or lifecycle port.

Add `emoji` to the intents to read the mind's own emoji as `feel`: `"default"` for [the kit's map](https://github.com/victorbillaud/openpet/blob/main/packages/agent-kit/src/emoji.ts), or a map of yours from one emoji to an emotion and a level. The reveal, parser and port keep those emoji in the text. Pass them `emojiDisplay: "strip"` to remove them.

## Show a plain text stream

Give [`createReveal`](https://github.com/victorbillaud/openpet/blob/main/packages/agent-kit/src/reveal.ts) the runtime and the creature's declared intents. Push chunks as they arrive. Display the stripped text each call returns, including the last part from `end()`. On a user Stop, call `cut()` to interrupt the runtime and drop unreached intents. It also drops the text still held back, such as a last emoji.

For a paced display, choose manual mode. Call `showTo` at zero and as the displayed length grows. Count UTF-16 code units as `string.length` does. Draw through `shown` so the voice and the intents follow the same text. After `end()`, keep advancing until the last code unit shows.

Use [`createIntentParser`](https://github.com/victorbillaud/openpet/blob/main/packages/agent-kit/src/parser.ts) on its own to inspect tags and offsets without a runtime. After the parser's `end()`, its `push` returns an empty result. Never feed parser drops back to the mind.

## Connect a bridge

Pass a [lifecycle port](https://github.com/victorbillaud/openpet/blob/main/packages/agent-kit/src/port.ts) to the bridge. Send observed lifecycle events and identify the root assistant's text by message id. Use the text callback to display stripped chunks and inspect dropped tags. Starting another message ends the previous one. Late chunks and ends for the old id do nothing.

Call `close` in `finally` so every open turn fails on error or cancels on abort or disconnect. No timer does this for you. See the [AG-UI bridge](https://github.com/victorbillaud/openpet/blob/main/packages/bridge-ag-ui/README.md).
