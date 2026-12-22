import { readFileSync } from "node:fs"
import { createLifecyclePort } from "@openpet/agent-kit"
import type { LifecycleEvent } from "@openpet/core"
import { bridgeConformance } from "@openpet/testing"
import { describe, expect, test, vi } from "vitest"
import { bridgeAgUi } from "../src/index.ts"
import { transitions, type Phase } from "../src/table.ts"

const first = { threadId: "thread", runId: "one" }
const second = { ...first, runId: "two" }
const start = { type: "RUN_STARTED", ...first }
const end = { type: "RUN_FINISHED", ...first }
const resumed = { type: "RUN_STARTED", ...second }
const done = { type: "RUN_FINISHED", ...second }
const error = { type: "RUN_ERROR", message: "error" }
const child = { type: "SUBAGENT_STARTED", subagentRunId: "s" }
const finishChild = { type: "SUBAGENT_FINISHED", subagentRunId: "s" }
const tool = { type: "TOOL_CALL_START", toolCallId: "tool" }
const failure = { id: "m", role: "tool", toolCallId: "tool", error: "" }
const snapshot = { type: "MESSAGES_SNAPSHOT", messages: [failure] }
const toolResult = {
  type: "TOOL_CALL_RESULT",
  toolCallId: "tool",
  content: "exit 1",
}
const returned = { id: "m", role: "tool", toolCallId: "tool", content: "ok" }
const message = {
  type: "TEXT_MESSAGE_START",
  messageId: "m",
  role: "assistant",
}
const content = {
  type: "TEXT_MESSAGE_CONTENT",
  messageId: "m",
  delta: "yes<look user/>",
}
const endText = { type: "TEXT_MESSAGE_END", messageId: "m" }
const opened = { type: "turn.started", id: "one" }
const ended = { type: "turn.ended", id: "one" }
const failed = { type: "turn.failed", id: "one" }
const cancelled = { type: "turn.cancelled", id: "one" }
const started = { type: "tool.started", id: "tool" }
const toolEnded = { type: "tool.ended", id: "tool" }
const toolFailed = { type: "tool.failed", id: "tool" }
const childStart = { type: "turn.started", id: "s", agent: "s" }
const childEnd = { ...childStart, type: "turn.ended" }
const request = { type: "approval.requested", id: "i" }
const grant = { ...request, type: "approval.granted" }
const deny = { ...request, type: "approval.denied" }
const pause = {
  ...end,
  outcome: { type: "interrupt", interrupts: [{ id: "i", reason: "input" }] },
}
const reply = { interruptId: "i", status: "resolved" }
const resume = { ...resumed, input: { resume: [reply] } }

function connect(
  send: (event: LifecycleEvent) => void,
  display: unknown[] = []
) {
  return createLifecyclePort(
    {
      send,
      showText: (units) => display.push(units),
      express: (intent) => display.push(intent),
      endText: () => display.push("end"),
      interrupt: () => display.push("cut"),
    },
    { look: ["user"] }
  )
}

async function observe(
  stream: readonly unknown[],
  isDenied?: (payload: unknown) => boolean
) {
  const events: LifecycleEvent[] = []
  const text: unknown[] = []
  await bridgeAgUi(
    connect((event) => events.push(event), text),
    stream,
    { isDenied }
  )
  return { events, text }
}

for (const name of ["chosen", "cancelled"]) {
  const script: unknown[] = JSON.parse(
    readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), "utf8")
  )
  test(`recorded ${name} reply keeps the turn open across two runs`, async () => {
    await checkExits(script)
    const id = "tool:call_schedule_meeting_1:schedule_meeting"
    const result = await observe(
      script,
      (payload) =>
        !!payload &&
        typeof payload === "object" &&
        "cancelled" in payload &&
        payload.cancelled === true
    )
    expect(result.events).toEqual([
      { type: "turn.started", id: "id-2" },
      { type: "tool.started", id: "id-5" },
      { type: "approval.requested", id },
      { type: name === "chosen" ? "approval.granted" : "approval.denied", id },
      { type: "tool.ended", id: "id-5" },
      { type: "turn.ended", id: "id-2" },
    ])
  })
}

test("matches each recorded reply to its owner once and never guesses missing replies", async () => {
  const interrupts = [
    { id: "i", subagentRunId: "s" },
    { id: "j" },
    { id: "k" },
    { id: "l" },
  ]
  const answers = [
    { ...reply, interruptId: "j", status: "cancelled" },
    { ...reply, interruptId: "unknown" },
    reply,
    reply,
    { ...reply, interruptId: "k", payload: { approved: false } },
    { ...reply, interruptId: "l", status: "pending" },
  ]
  const stream = [
    start,
    child,
    { ...pause, outcome: { type: "interrupt", interrupts } },
    { ...resumed, input: { resume: answers } },
    finishChild,
    done,
  ]
  expect((await observe(stream)).events).toEqual([
    opened,
    childStart,
    { ...request, agent: "s" },
    { ...request, id: "j" },
    { ...request, id: "k" },
    { ...request, id: "l" },
    { ...deny, id: "j" },
    { ...grant, agent: "s" },
    { ...deny, id: "k" },
    childEnd,
    ended,
  ])
  const isDenied = vi.fn(() => false)
  await observe(stream, isDenied)
  expect(isDenied.mock.calls).toEqual([[undefined], [{ approved: false }]])
})

test("missing input and a new run alone never grant", async () => {
  expect((await observe([start, pause, resumed, done])).events).toEqual([
    opened,
    request,
    ended,
  ])
  expect((await observe([start, pause, start, resume, done])).events).toEqual([
    opened,
    request,
    grant,
    ended,
  ])
})

test.each(["s", "other"])(
  "suspended child resumes as %s and its approval stays with the open root",
  async (id) => {
    const before = [
      start,
      child,
      { ...finishChild, outcome: { type: "suspended", interruptIds: ["i"] } },
      {
        ...pause,
        outcome: {
          type: "interrupt",
          interrupts: [{ id: "i", subagentRunId: "s" }],
        },
      },
    ]
    expect((await observe(before)).events).toEqual([
      opened,
      childStart,
      childEnd,
      request,
      cancelled,
    ])
    expect(
      (
        await observe([
          ...before,
          resume,
          { ...child, subagentRunId: id },
          { type: "SUBAGENT_ERROR", subagentRunId: id },
          done,
        ])
      ).events
    ).toEqual([
      opened,
      childStart,
      childEnd,
      request,
      grant,
      { type: "turn.started", id, agent: id },
      { type: "turn.failed", id, agent: id },
      ended,
    ])
  }
)

test("only typed errors for this turn and agent count as failures, once per call", async () => {
  const sub = { subagentRunId: "s" }
  const messages = [{ ...failure, ...sub }]
  const result = await observe([
    start,
    snapshot,
    child,
    tool,
    { ...tool, ...sub },
    { type: "TOOL_CALL_END", toolCallId: "tool" },
    {
      type: "TOOL_CALL_RESULT",
      toolCallId: "tool",
      error: "bad",
      content: "failed",
    },
    {
      ...snapshot,
      messages: [
        { ...failure, error: undefined },
        { ...failure, error: true },
        { ...failure, role: "assistant" },
        { ...failure, toolCallId: "another" },
      ],
    },
    pause,
    { ...resume, input: { resume: [reply], messages } },
    snapshot,
    snapshot,
    { ...snapshot, messages },
    finishChild,
    done,
    { ...start, runId: "three", input: { messages: [failure] } },
    snapshot,
    error,
  ])
  expect(result.events).toEqual([
    opened,
    childStart,
    started,
    { ...started, agent: "s" },
    toolEnded,
    request,
    grant,
    { ...toolFailed, agent: "s" },
    toolFailed,
    childEnd,
    ended,
    { type: "turn.started", id: "three" },
    { type: "turn.failed", id: "three" },
  ])
})

test("root assistant text alone reaches the runtime, including an unfinished message at a run boundary", async () => {
  const sub = { subagentRunId: "s" }
  const stream = [
    start,
    { ...message, role: "user" },
    content,
    { ...message, ...sub, messageId: "child" },
    { ...content, messageId: "child" },
    message,
    { ...content, ...sub },
    { ...endText, ...sub },
    { ...content, type: "REASONING_MESSAGE_CONTENT" },
    content,
    pause,
    resume,
    { ...message, role: undefined },
    content,
    endText,
    done,
  ]
  const result = await observe(stream)
  const shown = [3, { verb: "look", target: "user" }, "end"]
  expect(result.text).toEqual([...shown, ...shown])
})

test("ignores foreign runs, stale finishes, duplicate starts and malformed input", async () => {
  const foreign = { ...start, threadId: "other" }
  expect(
    (
      await observe([
        start,
        start,
        done,
        tool,
        pause,
        foreign,
        error,
        foreign,
        tool,
        { ...end, threadId: "other" },
        resume,
        null,
        { type: "__proto__" },
        { ...tool, toolCallId: "" },
        { ...child, subagentRunId: 0 },
        end,
        error,
      ])
    ).events
  ).toEqual([opened, started, request, grant, failed])
})

test("a denial test throwing fails all open work and propagates the same error", async () => {
  const thrown = new Error("bad payload")
  const events: LifecycleEvent[] = []
  await expect(
    bridgeAgUi(
      connect((event) => events.push(event)),
      [start, child, pause, resume],
      {
        isDenied() {
          throw thrown
        },
      }
    )
  ).rejects.toBe(thrown)
  expect(events).toEqual([
    opened,
    childStart,
    request,
    failed,
    { ...childStart, type: "turn.failed" },
  ])
})

test("repeated starts and snapshots cannot report the same error twice", async () => {
  expect(
    (await observe([start, tool, snapshot, tool, snapshot, end])).events
  ).toEqual([opened, started, toolFailed, ended])
})

test("a resume belonging to another thread cannot grant", async () => {
  const unrelated = { ...resume, input: { ...resume.input, threadId: "other" } }
  expect((await observe([start, pause, unrelated, error])).events).toEqual([
    opened,
    request,
    failed,
  ])
})

describe("a tool's return", () => {
  const sub = { subagentRunId: "s" }
  const other = { subagentRunId: "other" }
  const of = (agent: string, event: object) => ({ ...event, agent })
  const withMessages = (...messages: object[]) => ({ ...snapshot, messages })

  test.each<[string, unknown[], unknown[]]>([
    ["a result alone returns the call", [toolResult], [toolEnded]],
    ["a result twice returns it once", [toolResult, toolResult], [toolEnded]],
    [
      "a late error follows a result, once",
      [toolResult, snapshot, snapshot, toolResult],
      [toolEnded, toolFailed],
    ],
    [
      "an error with no result fails it, and a later result says nothing",
      [snapshot, toolResult, withMessages(returned)],
      [toolFailed],
    ],
    [
      "a message with no error returns an open call, once",
      [withMessages(returned), withMessages(returned)],
      [toolEnded],
    ],
    [
      "a message with no error says nothing after the result",
      [toolResult, withMessages(returned)],
      [toolEnded],
    ],
    [
      "an error that isn't a string is no error",
      [withMessages({ ...returned, error: true })],
      [toolEnded],
    ],
    [
      "a repeated start after the result opens nothing",
      [toolResult, tool, toolResult, snapshot],
      [toolEnded, toolFailed],
    ],
    [
      "the end of the arguments is no return",
      [{ type: "TOOL_CALL_END", toolCallId: "tool" }],
      [],
    ],
    [
      "a result or a message for a call never seen says nothing",
      [
        { ...toolResult, toolCallId: "unseen" },
        withMessages({ ...returned, toolCallId: "unseen" }),
        { ...toolResult, toolCallId: undefined },
      ],
      [],
    ],
    [
      "a message in a resumed run's input returns an open call",
      [pause, { ...resume, input: { ...resume.input, messages: [returned] } }],
      [request, grant, toolEnded],
    ],
  ])("%s", async (_, stream, reported) => {
    const { events } = await observe([start, tool, ...stream, error])
    expect(events).toEqual([opened, started, ...reported, failed])
  })

  test.each<[string, object]>([
    ["untagged", toolResult],
    ["tagged with its agent", { ...toolResult, ...sub }],
    ["tagged with an agent that never had it", { ...toolResult, ...other }],
  ])("a result %s returns the subagent's call", async (_, answer) => {
    const { events } = await observe([start, { ...tool, ...sub }, answer, end])
    expect(events).toEqual([
      opened,
      of("s", started),
      of("s", toolEnded),
      ended,
    ])
  })

  test("a result tagged with an agent that never had the call returns the root's", async () => {
    const { events } = await observe([
      start,
      tool,
      { ...toolResult, ...sub },
      end,
    ])
    expect(events).toEqual([opened, started, toolEnded, ended])
  })

  test.each<[string, unknown[], unknown[]]>([
    ["alone", [], []],
    ["after its result", [toolResult], [of("s", toolEnded)]],
  ])(
    "an untagged error on a subagent's call fails it under the subagent, %s",
    async (_, before, reported) => {
      const { events } = await observe([
        start,
        child,
        { ...tool, ...sub },
        ...before,
        snapshot,
        snapshot,
        finishChild,
        end,
      ])
      expect(events).toEqual([
        opened,
        childStart,
        of("s", started),
        ...reported,
        of("s", toolFailed),
        childEnd,
        ended,
      ])
    }
  )

  test("an error tagged with an agent that never had the call fails the only one that did", async () => {
    const { events } = await observe([
      start,
      { ...tool, ...sub },
      withMessages({ ...failure, ...other }),
      end,
    ])
    expect(events).toEqual([
      opened,
      of("s", started),
      of("s", toolFailed),
      ended,
    ])
  })

  test("a late error on a returned call says nothing once its subagent has ended", async () => {
    const { events } = await observe([
      start,
      child,
      { ...tool, ...sub },
      toolResult,
      finishChild,
      snapshot,
      end,
    ])
    expect(events).toEqual([
      opened,
      childStart,
      of("s", started),
      of("s", toolEnded),
      childEnd,
      ended,
    ])
  })

  test.each<[string, object, object, object]>([
    ["the root", sub, {}, {}],
    ["another subagent", sub, other, { agent: "other" }],
    ["another subagent, untagged,", {}, other, { agent: "other" }],
  ])(
    "an earlier turn's error never moves to %s when it reuses the id",
    async (_, tag, caller, agent) => {
      const old = withMessages({ ...failure, ...tag })
      const { events } = await observe([
        start,
        { ...tool, ...sub },
        old,
        end,
        { ...start, runId: "two" },
        { ...tool, ...caller },
        old,
        { ...toolResult, ...caller },
        old,
        { ...end, runId: "two" },
      ])
      expect(events).toEqual([
        opened,
        of("s", started),
        of("s", toolFailed),
        ended,
        { type: "turn.started", id: "two" },
        { ...started, ...agent },
        { ...toolEnded, ...agent },
        { type: "turn.ended", id: "two" },
      ])
    }
  )

  test("with the same id in two agents, each result returns its own agent's call, and an untagged one the root's", async () => {
    const { events } = await observe([
      start,
      tool,
      { ...tool, ...sub },
      toolResult,
      { ...toolResult, ...sub },
      end,
    ])
    expect(events).toEqual([
      opened,
      started,
      of("s", started),
      toolEnded,
      of("s", toolEnded),
      ended,
    ])
  })

  test("nothing says whose call it is when two subagents have the id and neither is named", async () => {
    const { events } = await observe([
      start,
      { ...tool, ...sub },
      { ...tool, ...other },
      toolResult,
      snapshot,
      end,
    ])
    expect(events).toEqual([
      opened,
      of("s", started),
      of("other", started),
      ended,
    ])
  })

  describe("with the id retired in a suspended subagent", () => {
    const suspended = [
      start,
      child,
      { ...tool, ...sub },
      { ...finishChild, outcome: { type: "suspended" } },
    ]
    const before = [opened, childStart, of("s", started), childEnd]
    const stale = [
      { ...toolResult, ...sub },
      withMessages({ ...failure, ...sub }),
      withMessages({ ...returned, ...sub }),
    ]

    test("a result or an error on it says nothing, tagged or not", async () => {
      const { events } = await observe([
        ...suspended,
        toolResult,
        snapshot,
        ...stale,
        end,
      ])
      expect(events).toEqual([...before, ended])
    })

    test("neither moves to the open call of another subagent, which its own error still fails", async () => {
      const { events } = await observe([
        ...suspended,
        { ...tool, ...other },
        toolResult,
        snapshot,
        ...stale,
        withMessages({ ...failure, ...other }),
        end,
      ])
      expect(events).toEqual([
        ...before,
        of("other", started),
        of("other", toolFailed),
        ended,
      ])
    })

    test("neither moves to the root's open call", async () => {
      const { events } = await observe([...suspended, tool, ...stale, end])
      expect(events).toEqual([...before, started, ended])
    })
  })
})

const examples = {
  RUN_STARTED: resume,
  RUN_FINISHED: end,
  interrupt: pause,
  RUN_ERROR: error,
  SUBAGENT_STARTED: child,
  SUBAGENT_FINISHED: finishChild,
  SUBAGENT_ERROR: { ...finishChild, type: "SUBAGENT_ERROR" },
  TOOL_CALL_START: tool,
  TOOL_CALL_RESULT: toolResult,
  MESSAGES_SNAPSHOT: snapshot,
  TEXT_MESSAGE_START: message,
  TEXT_MESSAGE_CONTENT: content,
  TEXT_MESSAGE_END: endText,
  other: { type: "TOOL_CALL_END", toolCallId: "tool" },
} satisfies Record<keyof typeof transitions, unknown>

const running = {
  RUN_STARTED: [],
  RUN_FINISHED: [ended],
  interrupt: [request],
  RUN_ERROR: [failed],
  SUBAGENT_STARTED: [childStart],
  SUBAGENT_FINISHED: [childEnd],
  SUBAGENT_ERROR: [{ ...childStart, type: "turn.failed" }],
  TOOL_CALL_START: [started],
  TOOL_CALL_RESULT: [toolEnded],
  MESSAGES_SNAPSHOT: [toolFailed],
  TEXT_MESSAGE_START: ["startText"],
  TEXT_MESSAGE_CONTENT: ["pushText"],
  TEXT_MESSAGE_END: ["endText"],
  other: [],
} satisfies Record<keyof typeof transitions, unknown[]>

async function check(phase: Phase, column: keyof typeof examples) {
  const effects: unknown[] = []
  const before: unknown[] = phase === "idle" ? [start, end] : [start]
  if (phase !== "idle") {
    if (column === "SUBAGENT_FINISHED" || column === "SUBAGENT_ERROR")
      before.push(child)
    if (
      column === "MESSAGES_SNAPSHOT" ||
      column === "TOOL_CALL_RESULT" ||
      column === "other"
    )
      before.push(tool)
    if (column === "TEXT_MESSAGE_END" || column === "TEXT_MESSAGE_CONTENT")
      before.push(message)
  }
  if (phase === "waiting") before.push(pause)
  const expected =
    phase === "running"
      ? running[column]
      : column === "RUN_STARTED"
        ? phase === "waiting"
          ? [grant]
          : [{ type: "turn.started", id: "two" }]
        : phase === "waiting" && column === "RUN_ERROR"
          ? [failed]
          : []
  const next =
    column === "RUN_ERROR" || (phase === "running" && column === "RUN_FINISHED")
      ? "idle"
      : column === "RUN_STARTED"
        ? "running"
        : phase === "running" && column === "interrupt"
          ? "waiting"
          : phase
  async function* transport() {
    yield* before
    effects.length = 0
    yield examples[column]
    expect(effects, `${phase} × ${column}`).toEqual(expected)
    effects.length = 0
    yield { ...tool, toolCallId: "probe" }
    yield error
    const types = effects.filter(
      (e) => typeof e === "object" && e !== null && !("agent" in e)
    )
    const failure = phase === "idle" ? { ...failed, id: "two" } : failed
    expect(types, `after ${phase} × ${column}`).toEqual(
      next === "idle"
        ? []
        : next === "waiting"
          ? [failure]
          : [{ ...started, id: "probe" }, failure]
    )
  }
  await bridgeAgUi(
    {
      ...connect((event) => effects.push(event)),
      startText() {
        effects.push("startText")
      },
      pushText() {
        effects.push("pushText")
      },
      endText() {
        effects.push("endText")
      },
    },
    transport()
  )
}

function checkExits(script: readonly unknown[]) {
  return bridgeConformance({
    states: Object.keys(transitions.RUN_STARTED) as Phase[],
    events: Object.keys(transitions) as (keyof typeof transitions)[],
    check,
    script,
    run: (stream, send) => bridgeAgUi(connect(send), stream),
  })
}

test("all state and event pairs, and every exit with root and child work open", async () => {
  await checkExits([
    start,
    child,
    tool,
    snapshot,
    message,
    content,
    pause,
    resume,
    finishChild,
    done,
  ])
})

test("foreign bodies stay isolated, and matching ids still work after an unrelated run", async () => {
  const foreign = { ...start, threadId: "other", runId: "there" }
  const events = [
    start,
    foreign,
    tool,
    child,
    message,
    content,
    { ...foreign, type: "RUN_FINISHED" },
    end,
  ]
  expect(await observe(events)).toEqual({ events: [opened, ended], text: [] })
})

test("abort cuts live text and rethrows, while EOF ends the same text", async () => {
  const thrown = new Error("stop")
  thrown.name = "AbortError"
  async function* transport() {
    yield start
    yield message
    yield content
    throw thrown
  }
  const text: unknown[] = []
  const events: LifecycleEvent[] = []
  await expect(
    bridgeAgUi(
      connect((event) => events.push(event), text),
      transport()
    )
  ).rejects.toBe(thrown)
  expect(events).toEqual([opened, cancelled])
  expect(text.at(-1)).toBe("cut")
  expect((await observe([start, message, content])).text.at(-1)).toBe("end")
})

test("a later turn cannot inherit an open tool or approval from a failed run", async () => {
  const stream = [
    start,
    tool,
    pause,
    error,
    resumed,
    snapshot,
    {
      ...pause,
      runId: "two",
      outcome: { type: "interrupt", interrupts: [{ id: "j" }] },
    },
    { ...resume, runId: "three" },
    error,
  ]
  expect((await observe(stream)).events).toEqual([
    opened,
    started,
    request,
    failed,
    { ...opened, id: "two" },
    { ...request, id: "j" },
    { ...failed, id: "two" },
  ])
})

test("invalid outcomes, repeated starts and stale child ends give no outcome", async () => {
  const stream = [
    start,
    { ...end, outcome: { type: "invalid" } },
    { ...end, outcome: { type: "interrupt", interrupts: [] } },
    child,
    child,
    finishChild,
    finishChild,
    end,
  ]
  expect((await observe(stream)).events).toEqual([
    opened,
    childStart,
    childEnd,
    ended,
  ])
})

test("attributed tools never invent child lifecycle or outcomes", async () => {
  const stream = [start, { ...tool, subagentRunId: "s" }, end]
  expect((await observe(stream)).events).toEqual([
    opened,
    { ...started, agent: "s" },
    ended,
  ])
})

test("a snapshot cannot charge a suspended child's error to its continuation", async () => {
  const sub = { subagentRunId: "s" }
  const messages = [{ ...failure, ...sub }]
  const stream = [
    start,
    child,
    { ...tool, ...sub },
    { ...finishChild, outcome: { type: "suspended" } },
    pause,
    resume,
    child,
    { ...tool, ...sub },
    { ...snapshot, messages },
    { ...tool, ...sub, toolCallId: "fresh" },
    {
      ...snapshot,
      messages: [...messages, { ...failure, ...sub, toolCallId: "fresh" }],
    },
    finishChild,
    done,
  ]
  expect((await observe(stream)).events).toEqual([
    opened,
    childStart,
    { ...started, agent: "s" },
    childEnd,
    request,
    grant,
    childStart,
    { ...started, id: "fresh", agent: "s" },
    { ...toolFailed, id: "fresh", agent: "s" },
    childEnd,
    ended,
  ])
})

test.each([
  { ...finishChild, outcome: { type: "suspended" } },
  { type: "SUBAGENT_ERROR", subagentRunId: "s" },
])(
  "$type without a start retires calls without inventing a turn end",
  async (terminal) => {
    const sub = { subagentRunId: "s" }
    const messages = [
      { ...failure, ...sub },
      { ...failure, ...sub, toolCallId: "fresh" },
    ]
    const result = await observe([
      start,
      { ...tool, ...sub },
      terminal,
      pause,
      { ...resume, input: { ...resume.input, messages } },
      child,
      { ...tool, ...sub, toolCallId: "fresh" },
      { ...snapshot, messages },
      finishChild,
      done,
    ])
    expect(result.events).toEqual([
      opened,
      { ...started, agent: "s" },
      request,
      grant,
      childStart,
      { ...started, id: "fresh", agent: "s" },
      { ...toolFailed, id: "fresh", agent: "s" },
      childEnd,
      ended,
    ])
  }
)

test("replaying an earlier run start cannot consume a second resume", async () => {
  const next = {
    ...done,
    outcome: { type: "interrupt", interrupts: [{ id: "next" }] },
  }
  const third = {
    ...start,
    runId: "three",
    input: { resume: [{ interruptId: "next", status: "cancelled" }] },
  }
  const result = await observe([
    start,
    pause,
    resume,
    next,
    start,
    third,
    { ...end, runId: "three" },
  ])
  expect(result.events).toEqual([
    opened,
    request,
    grant,
    { ...request, id: "next" },
    { ...deny, id: "next" },
    ended,
  ])
})

test.each(["error", "abort", "disconnect"] as const)(
  "preserves the first exception on %s and still closes the turn",
  async (reason) => {
    const original = Object.assign(new Error("transport"), {
      name: reason === "abort" ? "AbortError" : "Error",
    })
    const display = new Error("display")
    const events: LifecycleEvent[] = []
    const port = createLifecyclePort(
      {
        send(event) {
          events.push(event)
        },
        express() {},
        showText() {},
        endText() {},
        interrupt() {
          throw display
        },
      },
      undefined,
      (_, part) => {
        if (part.text === "<") throw display
      }
    )
    async function* transport() {
      yield start
      yield message
      yield { ...content, delta: "hello<" }
      if (reason !== "disconnect") throw original
    }
    await expect(bridgeAgUi(port, transport())).rejects.toBe(
      reason === "disconnect" ? display : original
    )
    expect(events).toEqual([opened, reason === "error" ? failed : cancelled])
  }
)

test("a run error closes all outstanding turns before reading the next request", async () => {
  const events: LifecycleEvent[] = []
  const text: unknown[] = []
  async function* transport() {
    yield start
    yield child
    yield { ...tool, subagentRunId: "s" }
    yield message
    yield content
    yield error
    expect(events).toEqual([
      opened,
      childStart,
      { ...started, agent: "s" },
      failed,
      { ...childStart, type: "turn.failed" },
    ])
    expect(text.at(-1)).toBe("end")
    events.length = 0
    yield resumed
    yield child
    yield finishChild
    yield done
  }
  await bridgeAgUi(
    connect((event) => events.push(event), text),
    transport()
  )
  expect(events).toEqual([
    { ...opened, id: "two" },
    childStart,
    childEnd,
    { ...ended, id: "two" },
  ])
})

const assistant = { id: "m", role: "assistant", subagentRunId: "s" }
const inherited = { ...tool, parentMessageId: "m" }
test.each(["stream", "snapshot", "input"])(
  "tool starts inherit the assistant owner from %s",
  async (source) => {
    const history = { messages: [assistant] }
    const before =
      source === "stream"
        ? [start, { ...message, subagentRunId: "s" }]
        : source === "snapshot"
          ? [start, { ...snapshot, ...history }]
          : [{ ...start, input: history }]
    const result = await observe([
      ...before,
      inherited,
      { ...tool, toolCallId: "root" },
      end,
    ])
    expect(result.events).toEqual([
      opened,
      { ...started, agent: "s" },
      { ...started, id: "root" },
      ended,
    ])
    expect(result.text).toEqual([])
  }
)

test("conflicting ownership can neither reassign a message nor attribute its tools to a different agent", async () => {
  const stream = [
    start,
    { ...snapshot, messages: [assistant] },
    message,
    content,
    { ...inherited, subagentRunId: "other" },
    inherited,
    { ...message, messageId: "root" },
    { ...tool, parentMessageId: "root", subagentRunId: "s", toolCallId: "bad" },
    end,
  ]
  const result = await observe(stream)
  expect(result.events).toEqual([opened, { ...started, agent: "s" }, ended])
  expect(result.text).toEqual(["end"])
})

test("late child tools count until the next start, which retires them without reporting an outcome", async () => {
  const sub = { subagentRunId: "s" }
  const messages = [
    { ...failure, ...sub },
    { ...failure, ...sub, toolCallId: "fresh" },
  ]
  const late = [
    start,
    child,
    { ...finishChild, outcome: { type: "suspended" } },
    { ...tool, ...sub },
  ]
  expect(
    (await observe([...late, { ...snapshot, messages }, end])).events
  ).toEqual([
    opened,
    childStart,
    childEnd,
    { ...started, agent: "s" },
    { ...toolFailed, agent: "s" },
    ended,
  ])
  const result = await observe([
    ...late,
    pause,
    resume,
    child,
    { ...tool, ...sub, toolCallId: "fresh" },
    { ...snapshot, messages },
    finishChild,
    done,
  ])
  expect(result.events).toEqual([
    opened,
    childStart,
    childEnd,
    { ...started, agent: "s" },
    request,
    grant,
    childStart,
    { ...started, id: "fresh", agent: "s" },
    { ...toolFailed, id: "fresh", agent: "s" },
    childEnd,
    ended,
  ])
})
