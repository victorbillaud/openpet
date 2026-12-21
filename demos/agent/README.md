# Connect a chat to openpet

This research chat gives Claude a silent creature. It uses **one runtime per page**, **one turn per question** and **one text per assistant message**. The mouth can rest between messages while Firecrawl searches.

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

## Read the integration

Keep your existing chat UI and transport. Start with these four files in `openpet/`.

1. **Declare the creature.** [creature.ts](openpet/creature.ts) defines how it moves and responds to work. The [server query](server/research.ts) adds `contractPrompt(creature.intents)` to Claude’s instructions. The browser passes the same intents to `createLifecyclePort`.
2. **Draw the face.** [renderer.ts](openpet/renderer.ts) uses `createPlayhead` for timing and passes face values to the [shader](shaders/creature.frag). [serve.ts](serve.ts) loads `.frag` files as text. If WebGL2 fails to start, the SDK’s `createCanvasRenderer` draws a plain face.
3. **Start the runtime.** [main.tsx](main.tsx) passes an empty element to [startRuntime](openpet/runtime.ts), which mounts the canvas and starts the web host. The host keeps the creature moving between questions. The page reports presence from tab visibility and window focus.
4. **Connect the agent.** [bridge.ts](openpet/bridge.ts) opens a lifecycle port for each turn. Adapt `eventsOf` to your agent’s messages. Tool outcomes come from the tool result’s `is_error` flag.

## Follow one answer

Set `includePartialMessages: true` to receive Claude’s text deltas. [messages.ts](messages.ts) selects the fields the server streams over SSE and derives the browser’s `AgentMessage` type from them. The bridge also accepts Claude’s native `SDKMessage` objects.

In [ask.ts](chat/ask.ts), pass each message to `turn.receive`. The bridge pairs `startText` and `endText` by assistant message ID. Only deltas go to `pushText` because complete messages repeat the text.

**Display only what `appendText` receives.** The port’s reveal strips intent tags and drives the mouth from the same text.

**Stop** aborts the request and calls `turn.close("abort")`. The port interrupts the runtime and cancels the turn. The `finally` block handles errors and disconnects.

For follow-ups, [the browser](chat/stream.ts) resends completed questions and revealed replies as JSON context for a fresh query. Reload to clear the conversation.
