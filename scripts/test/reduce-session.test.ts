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
      [2000, "turn.started"],
      [5000, "tool.started", "t1"],
      [5000, "tool.started", "t2"],
      [8000, "tool.succeeded", "t2"],
      [8000, "tool.failed", "t1"],
      [12000, "turn.ended"],
      [40000, "turn.started"],
      [50000, "turn.ended"],
      [60000, "turn.started"],
      [70000, "turn.ended"],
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
    const ids = fixture.events.flatMap(([, , id]) => (id ? [id] : []))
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
      expect(eventTypes.includes(value) || /^t\d+$/.test(value)).toBe(true)
    }
  })

  test("writes JSON that parses back to the same fixture", () => {
    expect(JSON.parse(formatFixture(fixture))).toEqual(fixture)
  })
})
