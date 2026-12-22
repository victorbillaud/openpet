import type { LifecycleEvent } from "@openpet/core"
import { expect, test } from "vitest"
import { createLifecyclePort } from "../src/index.ts"

function setup() {
  const events: LifecycleEvent[] = []
  const text: unknown[] = []
  const port = createLifecyclePort(
    {
      send: (event) => events.push(event),
      showText: (units) => text.push(units),
      express: (intent) => text.push(intent),
      endText: () => text.push("end"),
      interrupt: () => text.push("cut"),
    },
    { look: ["user"] },
    (id, part) => {
      if (part.text) text.push([id, part.text])
    }
  )
  return { events, text, port }
}

test.each(["abort", "disconnect", "error"] as const)(
  "closes each remaining turn exactly once on %s",
  (reason) => {
    const { port, events, text } = setup()
    port.send({ type: "turn.started", id: "a" })
    port.send({ type: "turn.started", id: "a", agent: "sub" })
    port.send({ type: "turn.started", id: "a" })
    port.send({ type: "tool.started", id: "a" })
    port.send({ type: "turn.ended", id: "stale" })
    port.startText("m")
    port.pushText("m", "x<")
    const before = events.length
    port.close(reason)
    port.close(reason)
    const type = reason === "error" ? "turn.failed" : "turn.cancelled"
    expect(events.slice(before)).toEqual([
      { type, id: "a" },
      { type, agent: "sub", id: "a" },
    ])
    expect(text).toEqual(
      reason === "abort"
        ? [1, ["m", "x"], "cut"]
        : [1, ["m", "x"], 1, "end", ["m", "<"]]
    )
  }
)

test("replaced, ended and reset turns stay closed", () => {
  const { port, events, text } = setup()
  port.send({ type: "turn.started", id: "a" })
  port.send({ type: "turn.started", id: "a", agent: "previous" })
  port.startText("m")
  port.send({ type: "session.start" })
  port.pushText("m", "stale")
  port.send({ type: "turn.started", id: "b", agent: "s" })
  port.send({ type: "turn.started", id: "c", agent: "s" })
  port.send({ type: "turn.failed", id: "b", agent: "s" })
  port.send({ type: "turn.started", id: "d" })
  port.send({ type: "turn.ended", id: "d" })
  const before = events.length
  port.close("disconnect")
  expect(events.slice(before)).toEqual([
    { type: "turn.cancelled", id: "c", agent: "s" },
  ])
  expect(text).toEqual([])
})

test("a new message finishes the old one and ignores late chunks and ends", () => {
  const { port, text } = setup()
  port.startText("a")
  port.pushText("a", "A<lo")
  port.startText("a")
  port.pushText("a", "ok user/>")
  port.startText("b")
  port.pushText("a", "late")
  port.endText("a")
  port.pushText("b", "B")
  port.endText("b")
  port.endText("b")
  port.close("disconnect")
  expect(text).toEqual([
    1,
    ["a", "A"],
    { verb: "look", target: "user" },
    "end",
    1,
    ["b", "B"],
    "end",
  ])
})

test("abort interrupts even after a text end while its turn stays open", () => {
  const { port, text } = setup()
  port.send({ type: "turn.started", id: "a" })
  port.startText("m")
  port.endText("m")
  port.close("abort")
  expect(text).toEqual(["end", "cut"])
})

test("every agent closes even if the display fails on the last release", () => {
  const sent: LifecycleEvent[] = []
  const port = createLifecyclePort(
    {
      send: (event) => sent.push(event),
      express() {},
      interrupt() {},
      showText() {},
      endText() {},
    },
    undefined,
    () => {
      throw new Error("display")
    }
  )
  port.send({ type: "turn.started", id: "a" })
  port.startText("m")
  expect(() => port.close("error")).toThrow("display")
  expect(sent.at(-1)).toEqual({ type: "turn.failed", id: "a" })
})

test("the port closes all turns, even beyond the engine's flood cap", () => {
  const { port, events } = setup()
  for (let n = 0; n < 70; n++)
    port.send({ type: "turn.started", agent: String(n), id: "a" })
  port.close("disconnect")
  expect(
    events.filter((event) => event.type === "turn.cancelled")
  ).toHaveLength(70)
})

test.each([
  [undefined, "Done 😄 now", 11],
  ["strip", "Done now", 8],
] as const)(
  "emojiDisplay %s reaches every message",
  (emojiDisplay, shown, units) => {
    const calls: unknown[] = []
    let text = ""
    const port = createLifecyclePort(
      {
        send: () => {},
        showText: (count) => calls.push(count),
        express: (intent) => calls.push(intent),
        endText: () => {},
        interrupt: () => {},
      },
      {
        feel: ["pleased"],
        emoji: { "😄": { emotion: "pleased", level: "clearly" } },
      },
      (_, part) => (text += part.text),
      { emojiDisplay }
    )
    for (const id of ["a", "b"]) {
      text = ""
      calls.length = 0
      port.startText(id)
      port.pushText(id, "Done 😄 now")
      port.endText(id)
      expect(text).toBe(shown)
      expect(calls).toEqual([
        units,
        { verb: "feel", emotion: "pleased", level: "clearly" },
      ])
    }
  }
)
