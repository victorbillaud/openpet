import { describe, expect, test } from "vitest"
import { formatFixture, reduceSession } from "../reduce-session.mjs"

const at = (seconds: number) => new Date(Date.UTC(2026, 0, 1, 9, 0, seconds))

const entries = [
  { type: "mode", mode: "auto" },
  {
    type: "user",
    isMeta: true,
    timestamp: at(0),
    message: { content: "<local-command-caveat>secret caveat" },
  },
  {
    type: "user",
    timestamp: at(0),
    message: { content: "<command-name>/clear</command-name>" },
  },
  {
    type: "user",
    timestamp: at(0),
    message: {
      content: "<local-command-stdout>cleared</local-command-stdout>",
    },
  },
  {
    type: "user",
    timestamp: at(2),
    origin: { kind: "human" },
    message: { content: "fix the build in /home/someone/private" },
  },
  {
    type: "user",
    isMeta: true,
    timestamp: at(3),
    message: { content: [{ type: "text", text: "Base directory for skill" }] },
  },
  {
    type: "assistant",
    timestamp: at(5),
    message: {
      content: [
        { type: "text", text: "Running the tests" },
        {
          type: "tool_use",
          id: "toolu_SECRET_A",
          name: "Bash",
          input: { command: "pnpm test" },
        },
        { type: "tool_use", id: "toolu_SECRET_B", name: "Read", input: {} },
      ],
    },
  },
  {
    type: "assistant",
    timestamp: at(5),
    message: {
      content: [
        { type: "tool_use", id: "toolu_SECRET_A", name: "Bash", input: {} },
      ],
    },
  },
  {
    type: "assistant",
    isSidechain: true,
    timestamp: at(6),
    message: {
      content: [{ type: "tool_use", id: "toolu_SIDE", name: "Grep" }],
    },
  },
  {
    type: "user",
    timestamp: at(8),
    message: {
      content: [
        {
          type: "tool_result",
          tool_use_id: "toolu_SECRET_B",
          content: "file contents",
        },
        {
          type: "tool_result",
          tool_use_id: "toolu_SECRET_A",
          is_error: true,
          content: "exit code 1",
        },
      ],
    },
  },
  {
    type: "user",
    timestamp: at(9),
    message: {
      content: [{ type: "text", text: "[Request interrupted by user]" }],
    },
  },
  { type: "system", subtype: "turn_duration", timestamp: at(12) },
  {
    type: "user",
    timestamp: at(40),
    origin: { kind: "task-notification" },
    message: { content: "<task-notification>agent done" },
  },
  { type: "system", subtype: "away_summary", timestamp: at(41) },
  { type: "system", subtype: "turn_duration", timestamp: at(50) },
  {
    type: "user",
    isMeta: true,
    promptSource: "system",
    timestamp: at(55),
    message: { content: "<system-reminder>tools used" },
  },
  peerMessage(60),
  peerMessage(65),
  { type: "system", subtype: "turn_duration", timestamp: at(70) },
]

function peerMessage(seconds: number) {
  return {
    type: "user",
    isMeta: true,
    promptSource: "system",
    timestamp: at(seconds),
    origin: {
      kind: "peer",
      from: "a8ab47",
      name: "secret-expert",
      body: "secret report",
    },
    message: { content: "Another Claude session sent a message" },
  }
}

const transcript = entries.map((entry) => JSON.stringify(entry)).join("\n")
const fixture = reduceSession(transcript)

const eventTypes = [
  "session.start",
  "turn.started",
  "turn.ended",
  "tool.started",
  "tool.succeeded",
  "tool.failed",
  "approval.requested",
  "approval.resolved",
]

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value]
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(strings)
  }
  return []
}

describe("reducing a Claude Code session", () => {
  test("maps prompts, tool calls, results and turn ends to timed events", () => {
    expect(fixture.events).toEqual([
      [0, "session.start"],
      [2000, "turn.started", "turn1"],
      [5000, "tool.started", "t1"],
      [5000, "tool.started", "t2"],
      [8000, "tool.succeeded", "t2"],
      [8000, "tool.failed", "t1"],
      [9000, "turn.ended", "turn1"],
      [40000, "turn.started", "turn2"],
      [50000, "turn.ended", "turn2"],
      [60000, "turn.started", "turn3"],
      [70000, "turn.ended", "turn3"],
    ])
  })

  test("a message from another session starts a turn only when none is open", () => {
    const starts = fixture.events.filter(([, type]) => type === "turn.started")
    expect(starts.map(([at]) => at)).toEqual([2000, 40000, 60000])
  })

  test("ends the replay 30 s after the last event", () => {
    expect(fixture.seconds).toBe(100)
  })

  test("renames ids in order of first appearance, and repeats keep theirs", () => {
    const ids = fixture.events.flatMap(([, type, id]) =>
      id && type.startsWith("tool.") ? [id] : []
    )
    expect(ids).toEqual(["t1", "t2", "t2", "t1"])
  })

  test("keeps no string from the transcript other than event types", () => {
    const output = formatFixture(fixture)
    for (const value of strings(entries)) {
      if (output.includes(value)) {
        expect(eventTypes.some((type) => type.includes(value))).toBe(true)
      }
    }
    for (const value of strings(JSON.parse(output))) {
      expect(eventTypes.includes(value) || /^(t|turn)\d+$/.test(value)).toBe(
        true
      )
    }
  })

  test("writes JSON that parses back to the same fixture", () => {
    expect(JSON.parse(formatFixture(fixture))).toEqual(fixture)
  })
})

const reduce = (lines: object[]) =>
  reduceSession(lines.map((line) => JSON.stringify(line)).join("\n"))

const prompt = (seconds: number, content: unknown = "do the thing") => ({
  type: "user",
  timestamp: at(seconds),
  message: { content },
})
const turnEnd = (seconds: number) => ({
  type: "system",
  subtype: "turn_duration",
  timestamp: at(seconds),
})
const toolUse = (seconds: number, id: string) => ({
  type: "assistant",
  timestamp: at(seconds),
  message: { content: [{ type: "tool_use", id, name: "Bash", input: {} }] },
})
const interrupt = (seconds: number) => ({
  type: "user",
  timestamp: at(seconds),
  message: {
    content: [{ type: "text", text: "[Request interrupted by user]" }],
  },
})

describe("reducing edge cases", () => {
  test("an interrupt notice ends the open turn at its time, once", () => {
    const { events } = reduce([
      prompt(0),
      toolUse(1, "a"),
      interrupt(3),
      turnEnd(4),
      prompt(10),
      turnEnd(12),
    ])
    expect(events.filter(([, type]) => type.startsWith("turn."))).toEqual([
      [0, "turn.started", "turn1"],
      [3000, "turn.ended", "turn1"],
      [10000, "turn.started", "turn2"],
      [12000, "turn.ended", "turn2"],
    ])
  })

  test("a prompt after a turn died with no turn_duration ends that turn first, at the prompt's time", () => {
    const { events } = reduce([
      prompt(0),
      toolUse(1, "a"),
      prompt(5),
      turnEnd(9),
    ])
    expect(events.filter(([, type]) => type.startsWith("turn."))).toEqual([
      [0, "turn.started", "turn1"],
      [5000, "turn.ended", "turn1"],
      [5000, "turn.started", "turn2"],
      [9000, "turn.ended", "turn2"],
    ])
  })

  test("a transcript with no turn_duration entry is rejected", () => {
    expect(() =>
      reduce([
        prompt(0),
        { type: "system", subtype: "stop_hook_summary", timestamp: at(5) },
      ])
    ).toThrow("needs a Claude Code CLI transcript")
  })

  test("a prompt of text, images and documents starts a turn", () => {
    const { events } = reduce([
      prompt(0, [
        { type: "image", source: {} },
        { type: "text", text: "what is this" },
      ]),
      turnEnd(2),
      prompt(5, [{ type: "document", source: {} }]),
      turnEnd(7),
    ])
    expect(events.filter(([, type]) => type === "turn.started")).toEqual([
      [0, "turn.started", "turn1"],
      [5000, "turn.started", "turn2"],
    ])
  })

  test("a compact summary starts no turn", () => {
    const { events } = reduce([
      { type: "system", subtype: "local_command", timestamp: at(0) },
      { ...prompt(1, "summary of the conversation"), isCompactSummary: true },
      prompt(5),
      turnEnd(7),
    ])
    expect(events.filter(([, type]) => type === "turn.started")).toEqual([
      [5000, "turn.started", "turn1"],
    ])
  })

  test("times count from the earliest timestamp, so none is negative", () => {
    const { events } = reduce([prompt(10), toolUse(4, "a"), turnEnd(12)])
    expect(events).toEqual([
      [0, "session.start"],
      [0, "tool.started", "t1"],
      [6000, "turn.started", "turn1"],
      [8000, "turn.ended", "turn1"],
    ])
  })

  test("a tool call the user rejected is neither a success nor a failure", () => {
    const { events } = reduce([
      prompt(0),
      toolUse(1, "a"),
      {
        type: "user",
        timestamp: at(2),
        toolUseResult: "User rejected tool use",
        message: {
          content: [
            {
              type: "tool_result",
              tool_use_id: "a",
              is_error: true,
              content: "no",
            },
          ],
        },
      },
      interrupt(2),
      turnEnd(3),
    ])
    expect(events).toEqual([
      [0, "session.start"],
      [0, "turn.started", "turn1"],
      [1000, "tool.started", "t1"],
      [2000, "turn.ended", "turn1"],
    ])
  })

  test("a failed tool call followed by an interrupt is still a failure", () => {
    const { events } = reduce([
      prompt(0),
      toolUse(1, "a"),
      {
        type: "user",
        timestamp: at(2),
        toolUseResult: "Error: Exit code 1",
        message: {
          content: [{ type: "tool_result", tool_use_id: "a", is_error: true }],
        },
      },
      interrupt(2),
      turnEnd(3),
    ])
    expect(events).toContainEqual([2000, "tool.failed", "t1"])
  })

  test("a rejected tool result with no interrupt after it is still a failure", () => {
    const { events } = reduce([
      prompt(0),
      toolUse(1, "a"),
      {
        type: "user",
        timestamp: at(2),
        toolUseResult: "User rejected tool use",
        message: {
          content: [{ type: "tool_result", tool_use_id: "a", is_error: true }],
        },
      },
      turnEnd(3),
    ])
    expect(events).toContainEqual([2000, "tool.failed", "t1"])
  })
})
