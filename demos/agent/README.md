# Connect a chat to openpet

This research chat gives Claude a silent creature. It uses **one runtime per page**, **one turn per question** and **one text per text block of a root assistant message**. The mouth rests between texts while Firecrawl searches.

```text
Claude messages → bridge → lifecycle port ─┬→ runtime → renderer → creature
                                           └→ revealed text → chat
```

## Run it

From the repository root, run `pnpm install --frozen-lockfile`. Put both keys in `demos/agent/.env`. Git ignores this file. Only the local Node server reads it.

```dotenv
ANTHROPIC_API_KEY=
FIRECRAWL_API_KEY=
```

Run `pnpm demo:agent` and open the printed address. Keep the server local. Claude can use your Firecrawl tools without asking for approval.

Ask “What changed in Firefox 140?” Expand a tool call to see the query or URL. Expand **Sources** to open the pages Firecrawl returned.

Without keys, you can still see the creature. The first [bridge test](../../tests/demo/agent.test.ts) shows what the chat and runtime each receive when a tag spans two chunks.

```bash
pnpm test tests/demo/agent.test.ts --reporter=verbose
```

## Follow one question

Open [ask.ts](chat/ask.ts) and [bridge.ts](openpet/bridge.ts) side by side. The bridge accepts Claude’s native `SDKMessage` objects, so you can keep your UI and transport.

1. **Send.** `ask` passes the runtime, a turn ID and the chat’s [`appendText` callback](chat/conversation.ts) to `startTurn`. The bridge opens a lifecycle port and sends `turn.started`.
2. **Stream.** Give each message to `turn.receive` first so `endText` can release the last characters before the chat checks the reply. The bridge starts a text at its first delta and ends it when its content block stops, so a last emoji shows before the tool call that follows.
3. **Display.** Feed only deltas to `pushText` because complete messages repeat the text. Render only what `appendText` receives. The port’s reveal strips tags and drives the mouth from that text.
4. **Report work.** Adapt `eventsOf` to map your agent’s messages to lifecycle events. Claude reports tool outcomes through `is_error`.
5. **Finish.** The SDK result ends or fails the turn. Close the port in `finally` for errors and disconnects. **Stop** aborts the request and calls `turn.close("abort")` to interrupt the runtime and cancel the turn immediately.

## Set up the page

[creature.ts](openpet/creature.ts) defines how the creature responds to work. The [server query](server/research.ts) adds `contractPrompt(creature.intents)` to Claude’s instructions and enables `includePartialMessages` for text deltas. Pass the same intents to `createLifecyclePort` in the browser. With `emoji: "default"` in them, an emoji such as 😃 in an answer is a feeling too, and stays in the chat.

In [main.tsx](main.tsx), [startRuntime](openpet/runtime.ts) mounts a canvas in an empty element, starts the web host and reports presence from tab visibility and window focus. The host keeps the creature moving between questions.

## Specific to this demo

- [messages.ts](messages.ts) selects the fields sent over SSE. For follow-ups, [the browser](chat/stream.ts) resends completed questions and revealed replies as JSON context for a fresh query. Reload to clear the conversation.
- [renderer.ts](openpet/renderer.ts) uses `createPlayhead` for timing and passes face values to the [shader](shaders/creature.frag). [serve.ts](serve.ts) loads `.frag` files as text. If WebGL2 fails to start, the SDK’s `createCanvasRenderer` draws a plain face.
