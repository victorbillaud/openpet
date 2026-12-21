import type {
  SDKAssistantMessage,
  SDKPartialAssistantMessage,
  SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk"
import { createLifecyclePort } from "@openpet/agent-kit"
import { expect, test } from "vitest"
import { eventsOf, startTurn } from "../../demos/agent/bridge.ts"
import type { AgentMessage } from "../../demos/agent/server/messages.ts"
import { creature } from "../../demos/creature.ts"

const tools = {
  type: "assistant",
  message: {
    content: [
      {
        type: "tool_use",
        id: "a",
        name: "mcp__firecrawl__firecrawl_search",
        detail: "foxes",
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
  message: {
    content: [
      { type: "tool_result", tool_use_id: "b", is_error: true, sources: [] },
      { type: "tool_result", tool_use_id: "a", sources: [] },
    ],
  },
} satisfies AgentMessage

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

function send() {
  const calls: unknown[] = []
  const shown: [string, string][] = []
  const port = createLifecyclePort(
    {
      send: (event) => calls.push(event),
      showText: (units) => calls.push(units),
      express: (intent) => calls.push(intent),
      endText: () => calls.push("end"),
      interrupt: () => calls.push("cut"),
    },
    creature.intents,
    (id, part) => {
      if (part.text) shown.push([id, part.text])
    }
  )
  return { ...startTurn(port, "turn"), port, calls, shown }
}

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

test("sends immediately and ends each assistant text before tools or the next message", () => {
  const { receive, port, calls, shown } = send()
  expect(calls).toEqual([{ type: "turn.started", id: "turn" }])
  receive(start("plan"))
  receive(delta("Look<fe"))
  receive(delta("el curious clearly/>"))
  receive(end)
  receive(tools)
  receive(results)
  receive(start("answer"))
  receive(delta("Done"))
  receive(end)
  receive(success)
  port.close("disconnect")
  expect(shown).toEqual([
    ["plan", "Look"],
    ["answer", "Done"],
  ])
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    4,
    { verb: "feel", emotion: "curious", level: "clearly" },
    "end",
    { type: "tool.started", id: "a" },
    { type: "tool.started", id: "b" },
    { type: "tool.failed", id: "b" },
    { type: "tool.succeeded", id: "a" },
    4,
    "end",
    { type: "turn.ended", id: "turn" },
  ])
})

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
  expect(calls.filter((call) => call === "end")).toHaveLength(1)
  expect(calls.at(-1)).toBe("end")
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
  expect(calls).toEqual([{ type: "turn.started", id: "turn" }, 2, 1, "end"])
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
    2,
    "end",
    { type: "turn.failed", id: "turn" },
  ])
})

test("Stop cuts an open reply and cancels once even if the SDK later reports failure", () => {
  const { receive, stop, calls, shown, port } = send()
  receive(start("answer"))
  receive(delta("Hi<lo"))
  stop()
  stop()
  receive(delta("ok user/>"))
  receive(start("late"))
  receive(delta("late"))
  receive({ type: "result", subtype: "error_during_execution", is_error: true })
  port.close("abort")
  expect(shown).toEqual([["answer", "Hi"]])
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    2,
    "cut",
    { type: "turn.cancelled", id: "turn" },
  ])
})

test("Stop during a tool interrupts even between texts and ignores late results", () => {
  const { receive, stop, calls } = send()
  receive(tools)
  stop()
  receive(results)
  receive(success)
  expect(calls).toEqual([
    { type: "turn.started", id: "turn" },
    { type: "tool.started", id: "a" },
    { type: "tool.started", id: "b" },
    "cut",
    { type: "turn.cancelled", id: "turn" },
  ])
})
