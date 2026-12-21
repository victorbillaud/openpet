# Connect a chat to openpet

The creature reacts to Claude's web searches and moves its mouth as the answer appears. The demo is silent.

```text
Claude messages → bridge → lifecycle port ─┬→ runtime → renderer → creature
                                           └→ revealed text → chat
```

Keep your existing chat UI, state and transport. Reuse the [runtime setup](openpet/runtime.ts) and adapt the [bridge](openpet/bridge.ts) to your agent's messages. The SDK supplies the runtime and [lifecycle port](../../packages/agent-kit/src/port.ts).

The server [selects fields from Claude's messages](server/for-browser.ts) and streams them over SSE as [`AgentMessage`](messages.ts). If you receive Claude's messages directly, remove the `AgentMessage` import in the bridge and use `SDKMessage` alone for `Message`.

## Follow one turn

1. **Start one runtime per page.** [runtime.ts](openpet/runtime.ts) connects the [creature](openpet/creature.ts) to the [renderer](openpet/renderer.ts). The web host keeps the creature moving between questions. The page reports presence from tab visibility and window focus.
2. **Configure Claude.** Set `includePartialMessages: true` in the [server query](server/research.ts) to receive text deltas. Add `contractPrompt(creature.intents)` to Claude's instructions. The browser passes the same intents to `createLifecyclePort`.
3. **Start one turn per question.** [ask.ts](chat/ask.ts) calls `startTurn` and passes each message to `turn.receive`. In [bridge.ts](openpet/bridge.ts), `eventsOf` maps tool calls and results to lifecycle events. The tool result flag determines success or failure.
4. **Display only what `appendText` receives.** The bridge feeds deltas to `pushText` and ignores the repeated text in complete messages. It pairs `startText` and `endText` by assistant message ID so the mouth can rest during a search. The port strips intent tags and keeps the mouth in sync with the revealed text.
5. **Handle interruptions.** In [ask.ts](chat/ask.ts), **Stop** aborts the request and calls `turn.close("abort")`. The port interrupts the runtime and cancels the turn. Cleanup in `finally` covers errors and disconnects.

## Try it

From the repository root, run `pnpm install --frozen-lockfile`.

**Without keys**, run the [bridge tests](../../tests/demo/agent.test.ts). The first test splits a tag across chunks and shows what the chat and runtime each receive.

```bash
pnpm test tests/demo/agent.test.ts --reporter=verbose
```

**For a live question**, put both keys in `demos/agent/.env`. Git ignores this file. Keep the server local. Claude can use your Firecrawl tools without asking for approval.

```dotenv
ANTHROPIC_API_KEY=
FIRECRAWL_API_KEY=
```

Run `pnpm demo:agent` and open the printed address. Browsers without WebGL2 show the SDK's canvas face.

Ask "What changed in Firefox 140?" Expand a tool call to see its query or URL. Expand **Sources** to open the pages Firecrawl returned.

For follow-ups, [the browser resends completed questions and revealed replies](chat/stream.ts). Reload to clear the conversation.
