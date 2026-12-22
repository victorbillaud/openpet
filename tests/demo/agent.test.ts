import type {
  SDKAssistantMessage,
  SDKPartialAssistantMessage,
  SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk"
import { createRuntime, type Runtime } from "@openpet/core"
import { expect, test, vi } from "vitest"
import { ask } from "../../demos/agent/chat/ask.ts"
import { forBrowser, type AgentMessage } from "../../demos/agent/messages.ts"
import { eventsOf, startTurn } from "../../demos/agent/openpet/bridge.ts"
import { creature } from "../../demos/agent/openpet/creature.ts"

const tools = {
  type: "assistant",
  message: {
    content: [
      {
        type: "tool_use",
        id: "a",
        name: "mcp__firecrawl__firecrawl_search",
        detail: "Firefox 140",
      },
      {
        type: "tool_use",
        id: "b",
        name: "mcp__firecrawl__firecrawl_scrape",
        detail: "https://example.org",
      },
    ],
  },
} satisfies AgentMessage

const results = {
  type: "user",
  parent_tool_use_id: null,
  message: {
    role: "user",
    content: [
      { type: "tool_result", tool_use_id: "b", is_error: true },
      { type: "tool_result", tool_use_id: "a" },
    ],
  },
} satisfies SDKUserMessage

const success = {
  type: "result",
  subtype: "success",
  is_error: false,
} satisfies AgentMessage

const start = (id: string): AgentMessage => ({
  type: "stream_event",
  event: { type: "message_start", message: { id } },
})
const delta = (text: string): AgentMessage => ({
  type: "stream_event",
  event: { type: "content_block_delta", delta: { type: "text_delta", text } },
})
const end = {
  type: "stream_event",
  event: { type: "message_stop" },
} satisfies AgentMessage

function recordRuntime() {
  const calls: unknown[] = []
  const runtime: Runtime = {
    ...createRuntime({ creature, seed: 1, renderers: [] }),
    send: (event) => calls.push(event),
    showText: (units) => calls.push({ showText: units }),
    express: (intent) => calls.push(intent),
    endText: () => calls.push("endText"),
    interrupt: () => calls.push("interrupt"),
  }
  return { runtime, calls }
}

function send() {
  const { runtime, calls } = recordRuntime()
  const shown: [string, string][] = []
  const turn = startTurn(runtime, "turn", (id, text) => shown.push([id, text]))
  return { ...turn, calls, shown }
}

test("one turn reveals two texts with tool calls in between", () => {
  const { receive, close, calls, shown } = send()
  expect(calls).toEqual([{ type: "turn.started", id: "turn" }])
  receive(start("plan"))
  receive(delta("Look<fe"))
  receive(delta("el curious clearly/>"))
  receive(end)
  receive(tools)
  receive(forBrowser(results)!)
  receive(start("answer"))
  receive(delta("Done"))
  receive(end)
  receive(success)
  close("disconnect")
  expect(shown).toEqual([
    ["plan", "Look"],
    ["answer", "Done"],
  ])
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    { showText: 4 },
    { verb: "feel", emotion: "curious", level: "clearly" },
    "endText",
    { type: "tool.started", id: "a" },
    { type: "tool.started", id: "b" },
    { type: "tool.failed", id: "b" },
    { type: "tool.succeeded", id: "a" },
    { showText: 4 },
    "endText",
    { type: "turn.ended", id: "turn" },
  ])
})

test("strips every cue and sends only the creature's declared intents", () => {
  const { receive, calls, shown } = send()
  receive(start("answer"))
  receive(delta("<look work/>Done<do rel"))
  receive(delta("ief/>"))
  receive(end)
  expect(shown).toEqual([["answer", "Done"]])
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    { showText: 4 },
    { verb: "look", target: "work" },
    "endText",
  ])
})

test("feels from the emoji in an answer and keeps them in the chat", () => {
  const { receive, calls, shown } = send()
  receive(start("answer"))
  receive(delta("Done 😃😃"))
  receive(delta(" 😌"))
  receive(end)
  expect(shown.map(([, text]) => text).join("")).toBe("Done 😃😃 😌")
  expect(calls.filter((call) => Object.hasOwn(Object(call), "verb"))).toEqual([
    { verb: "feel", emotion: "pleased", level: "clearly" },
  ])
})

test("shows a last emoji before the tool call, and keeps text after it", () => {
  const { receive, calls, shown } = send()
  const blockEnd = {
    type: "stream_event",
    event: { type: "content_block_stop" },
  } satisfies AgentMessage
  receive(start("plan"))
  receive(delta("On it 😃"))
  receive(blockEnd)
  receive(tools)
  receive(blockEnd)
  receive(delta("Searching"))
  receive(end)
  expect(shown.map(([, text]) => text).join("|")).toBe("On it |😃|Searching")
  expect(calls.slice(1)).toEqual([
    { showText: 6 },
    { showText: 2 },
    "endText",
    { verb: "feel", emotion: "pleased", level: "clearly" },
    { type: "tool.started", id: "a" },
    { type: "tool.started", id: "b" },
    { showText: 9 },
    "endText",
  ])
})

test("maps each tool block by its own id, even when results arrive out of order", () => {
  expect(eventsOf(tools, "turn")).toEqual([
    { type: "tool.started", id: "a" },
    { type: "tool.started", id: "b" },
  ])
  expect(eventsOf(results, "turn")).toEqual([
    { type: "tool.failed", id: "b" },
    { type: "tool.succeeded", id: "a" },
  ])
})

test("takes a tool outcome from its flag alone, ignoring prose and child results", () => {
  const message = {
    type: "user",
    parent_tool_use_id: null,
    message: {
      role: "user",
      content: [
        { type: "text", text: "The call failed." },
        {
          type: "tool_result",
          tool_use_id: "a",
          is_error: false,
          content: "error",
        },
      ],
    },
  } satisfies SDKUserMessage
  expect(eventsOf(message, "turn")).toEqual([
    { type: "tool.succeeded", id: "a" },
  ])
  expect(eventsOf({ ...message, parent_tool_use_id: "child" }, "turn")).toEqual(
    []
  )
})

test.each([
  ["success", false, "turn.ended"],
  ["success", true, "turn.failed"],
  ["error_max_turns", false, "turn.failed"],
  ["error_during_execution", true, "turn.failed"],
  ["error_max_budget_usd", true, "turn.failed"],
  ["error_max_structured_output_retries", true, "turn.failed"],
] as const)(
  "result %s with is_error %s gives %s",
  (subtype, is_error, type) => {
    expect(eventsOf({ type: "result", subtype, is_error }, "t")).toEqual([
      { type, id: "t" },
    ])
  }
)

test("a tool block does not discard later text in the same assistant message", () => {
  const { receive, calls, shown } = send()
  receive(start("plan"))
  receive(delta("Checking"))
  receive(tools)
  receive(delta(" both sites."))
  receive(end)
  expect(shown).toEqual([
    ["plan", "Checking"],
    ["plan", " both sites."],
  ])
  expect(calls.filter((call) => call === "endText")).toHaveLength(1)
  expect(calls.at(-1)).toBe("endText")
})

test("shows only root text deltas, once, and ignores thinking, child messages and complete text", () => {
  const { receive, calls, shown } = send()
  const raw = (
    event: SDKPartialAssistantMessage["event"],
    parent_tool_use_id: string | null = null
  ): SDKPartialAssistantMessage => ({
    type: "stream_event",
    event,
    parent_tool_use_id,
    uuid: "0-0-0-0-0",
    session_id: "session",
  })
  receive(delta("orphan"))
  receive(start("answer"))
  receive(
    raw({
      type: "content_block_delta",
      index: 0,
      delta: {
        type: "thinking_delta",
        thinking: "hidden",
        estimated_tokens: null,
      },
    })
  )
  receive(
    raw(
      {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: "child" },
      },
      "child"
    )
  )
  receive(raw({ type: "message_stop" }, "child"))
  receive(delta("Hi"))
  receive(raw({ type: "content_block_stop", index: 0 }))
  receive({
    type: "assistant",
    parent_tool_use_id: null,
    message: {
      id: "answer",
      content: [{ type: "text", text: "Hi", citations: null }],
    },
  } as SDKAssistantMessage)
  receive(delta("!"))
  receive({
    type: "user",
    parent_tool_use_id: null,
    message: { role: "user", content: "it failed" },
  })
  receive(end)
  receive(delta("late"))
  expect(shown).toEqual([
    ["answer", "Hi"],
    ["answer", "!"],
  ])
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    { showText: 2 },
    "endText",
    { showText: 1 },
    "endText",
  ])
})

test("a failed result closes unfinished text and ignores late messages", () => {
  const { receive, calls } = send()
  receive(start("answer"))
  receive(delta("Hi"))
  receive({ type: "result", subtype: "error_during_execution", is_error: true })
  receive(success)
  receive(tools)
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    { showText: 2 },
    "endText",
    { type: "turn.failed", id: "turn" },
  ])
})

test("Stop cuts an open reply and cancels once even if the SDK later reports failure", () => {
  const { receive, close, calls, shown } = send()
  receive(start("answer"))
  receive(delta("Hi<lo"))
  close("abort")
  close("abort")
  receive(delta("ok user/>"))
  receive(start("late"))
  receive(delta("late"))
  receive({ type: "result", subtype: "error_during_execution", is_error: true })
  close("disconnect")
  expect(shown).toEqual([["answer", "Hi"]])
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    { showText: 2 },
    "interrupt",
    { type: "turn.cancelled", id: "turn" },
  ])
})

test("Stop during a tool interrupts even between texts and ignores late results", () => {
  const { receive, close, calls } = send()
  receive(tools)
  close("abort")
  receive(results)
  receive(success)
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    { type: "tool.started", id: "a" },
    { type: "tool.started", id: "b" },
    "interrupt",
    { type: "turn.cancelled", id: "turn" },
  ])
})

test.each([
  ["error", "turn.failed"],
  ["disconnect", "turn.cancelled"],
] as const)(
  "a stream %s ends the open text and ignores late messages",
  (reason, outcome) => {
    const { receive, close, calls, shown } = send()
    receive(start("answer"))
    receive(delta("Hi"))
    close(reason)
    receive(start("late"))
    receive(delta("later"))
    receive(success)
    expect(shown).toEqual([["answer", "Hi"]])
    expect(calls).toEqual([
      { type: "turn.started", id: "turn" },
      { showText: 2 },
      "endText",
      { type: outcome, id: "turn" },
    ])
  }
)

test("Stop aborts the request and immediately cancels the same turn", () => {
  const request = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(""))
  try {
    const { runtime, calls } = recordRuntime()
    let id: string | undefined
    const stop = ask(runtime, [], "What changed in Firefox?", (turn) => {
      id = turn.id
    })
    expect(calls).toEqual([{ type: "turn.started", id }])
    stop()
    expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    expect(calls).toEqual([
      { type: "turn.started", id },
      "interrupt",
      { type: "turn.cancelled", id },
    ])
  } finally {
    request.mockRestore()
  }
})
