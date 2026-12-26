# @openpet/bridge-ag-ui

Connect an AG-UI thread to one creature through the [lifecycle port](https://github.com/victorbillaud/openpet/blob/main/packages/agent-kit/README.md). This [agent bridge](https://github.com/victorbillaud/openpet/blob/main/contributing/architecture.md#lifecycle-port) contains no creature logic. Its API is experimental.

## Feed one thread

Give [`bridgeAgUi`](https://github.com/victorbillaud/openpet/blob/main/packages/bridge-ag-ui/src/index.ts) a port and an ordered iterable or async iterable of decoded [events](https://docs.ag-ui.com/concepts/events). Expand text and tool call chunks with your AG-UI client first. Use a separate stream and port per thread. Events such as `RUN_ERROR` carry no thread id.

Keep the stream open across [interrupts](https://docs.ag-ui.com/concepts/interrupts) and resumed runs. The first run identifies the turn. An interrupt asks for approval and leaves the turn open. If the producer omits `RUN_STARTED.input`, attach the actual input you sent. Only a recorded reply to a pending interrupt can grant or deny it. By default, a resolved reply denies only when `payload.approved === false`. Otherwise it grants. Supply `isDenied` to override that test. A cancelled reply always denies.

End the stream on disconnect. Throw an error named `AbortError` on a user Stop. The bridge closes the port in `finally` and propagates the original exception even if closing also fails. On normal stream end, a close error reaches the caller. Only the root assistant's text reaches the creature.

## Check attribution

A run error fails every open turn at once, including children that never reported an end. The same port can take the next request.

A [subagent](https://docs.ag-ui.com/concepts/subagents) run has its own turn. Suspension ends that turn. A later start can reuse the subagent id. If no child turn remains open when an interrupt arrives, the root owns the approval and its reply.

An untagged tool call inherits the owner of the assistant message named by `parentMessageId` when the stream or history identifies that owner. The bridge ignores conflicting starts.

A result, or a tool message, [names who ran the tool](https://docs.ag-ui.com/concepts/subagents#tool-results-carry-their-own-attribution), which may not be who called it. So the bridge finds who called it by the call's id, and remembers every agent that ever had the id, earlier turns included:

1. If the agent the result names ever had that id, the call is that agent's. A result that names no agent looks at the root's calls.
2. Otherwise, if exactly one other agent had it, the call is that agent's.
3. Otherwise the bridge ignores the result.

The event carries the agent that called the tool. An untagged error on a subagent's call is therefore that subagent's failure.

Use fresh tool call ids on continuation. A child's end retires its calls, so a later result or error on them says nothing. A child can still report new calls after it finishes. Its next start retires those too. The bridge checks [tool messages](https://docs.ag-ui.com/concepts/messages#tool-messages) in snapshots and run input against calls observed in this turn. A tool result sends `tool.ended`: the tool returned, and AG-UI doesn't say how it went. So does a tool message without a string error, if its call is still open. Only a string error signals failure, once per call, also after the result. Without a child lifecycle, an attributed tool still belongs to that child. The root turn cannot clear it. It can remain open until its result or a typed failure arrives, a matching child turn closes, the session resets or the engine drops it at the flood limit.

The [tests](https://github.com/victorbillaud/openpet/blob/main/packages/bridge-ag-ui/test/bridge.test.ts) replay two reduced [AG-UI Dojo recordings](https://github.com/ag-ui-protocol/ag-ui/blob/a22e1f3e0e8518701f8c40fe9c6e2494433ef021/apps/dojo/e2e/tests/awsStrandsTypescriptTests/interruptPage.event-trace.ts). [Chosen](https://github.com/victorbillaud/openpet/blob/main/packages/bridge-ag-ui/test/fixtures/chosen.json) and [cancelled](https://github.com/victorbillaud/openpet/blob/main/packages/bridge-ag-ui/test/fixtures/cancelled.json) retain the run and tool boundaries and the recorded replies. This producer records cancellation inside a resolved payload, so the test supplies its denial rule.
