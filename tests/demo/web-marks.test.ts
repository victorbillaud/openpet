import { createRuntime } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { lanes } from "../../demos/lanes.ts"
import {
  describeMark,
  marksOf,
  passedCount,
  playheadAt,
} from "../../demos/web/marks.ts"
import { play } from "../../demos/web/play.ts"
import { loadFixture } from "../replay/replay.ts"

const row = (type: string) => lanes.indexOf(type)

describe("the web demo's timeline marks", () => {
  test("mark each event and feel intent on its row, in time order", () => {
    const marks = marksOf(creature, loadFixture("feel-tags"))
    expect(marks.slice(0, 4)).toEqual([
      { atMs: 0, row: row("session.start"), label: "session.start" },
      { atMs: 1500, row: row("turn.started"), label: "turn.started" },
      {
        atMs: expect.closeTo(2000 + (33 * 1000) / 55, 6),
        row: row("feel"),
        label: "feel curious clearly",
      },
      { atMs: 5000, row: row("tool.started"), label: "tool.started" },
    ])
    expect(marks.map(({ atMs }) => atMs)).toEqual(
      marks.map(({ atMs }) => atMs).sort((a, b) => a - b)
    )
  })

  test("mark every input and no dropped tag", () => {
    const fixture = loadFixture("feel-tags")
    const marks = marksOf(creature, fixture)
    expect(marks.filter(({ label }) => label.startsWith("feel "))).toHaveLength(
      8
    )
    expect(marks.filter(({ label }) => label === "look user")).toHaveLength(1)
    expect(marks).toHaveLength(fixture.events.length + 9)
    expect(marksOf(creature, loadFixture("session-c"))).toHaveLength(269)
  })

  test("mark a look intent on its own row", () => {
    const looking = { ...creature, intents: { look: ["user" as const] } }
    expect(
      marksOf(looking, {
        seconds: 10,
        events: [],
        text: [[0, "a<look user/>"]],
      })
    ).toEqual([
      {
        atMs: expect.closeTo(1000 / 55, 6),
        row: row("look"),
        label: "look user",
      },
    ])
  })

  test("mark a declared do intent on its own row, and no undeclared one", () => {
    expect(
      marksOf(creature, {
        seconds: 10,
        events: [],
        text: [[0, "a<do brighten/><do wince/>"]],
      })
    ).toEqual([
      {
        atMs: expect.closeTo(1000 / 55, 6),
        row: row("do"),
        label: "do brighten",
      },
    ])
  })

  test("leave out inputs that have no row", () => {
    const marks = marksOf(creature, {
      seconds: 10,
      events: [
        [0, "session.start"],
        [1000, "user.typed"],
        [2000, "tool.failed", "t1"],
      ],
    })
    expect(marks).toEqual([
      { atMs: 0, row: row("session.start"), label: "session.start" },
      { atMs: 2000, row: row("tool.failed"), label: "tool.failed" },
    ])
  })

  test("count a mark as passed from its own time on", () => {
    const marks = [
      { atMs: 1000, row: 0, label: "session.start" },
      { atMs: 2000, row: 1, label: "turn.started" },
    ]
    expect(passedCount(marks, 999)).toBe(0)
    expect(passedCount(marks, 1000)).toBe(1)
    expect(passedCount(marks, 5000)).toBe(2)
  })

  test("have passed exactly when play has sent their inputs", () => {
    const fixture = loadFixture("feel-tags")
    const marks = marksOf(creature, fixture)
    const runtime = createRuntime({ creature, seed: 7, renderers: [] })
    let sent = 0
    const counted: number[] = []
    const passed: number[] = []
    const player = play(
      {
        ...runtime,
        send(event) {
          sent++
          runtime.send(event)
        },
        express(intent) {
          sent++
          runtime.express(intent)
        },
      },
      creature,
      fixture,
      () => {},
      ({ elapsedMs }) => {
        counted.push(sent)
        passed.push(passedCount(marks, elapsedMs))
      }
    )
    for (let now = 3; now <= 91_000; now += 37) player.advance(now)
    expect(counted.at(-1)).toBe(marks.length)
    expect(counted).toEqual(passed)
  })
})

describe("the web demo's mark tooltips", () => {
  test("tell the input and its time on the playhead's clock", () => {
    const failed = {
      atMs: 16_400,
      row: row("tool.failed"),
      label: "tool.failed",
    }
    const feel = { atMs: 42_000, row: row("feel"), label: "feel calm clearly" }
    expect(describeMark(failed, 105_000)).toBe("tool.failed at 0:16")
    expect(describeMark(feel, 5_635_000)).toBe("feel calm clearly at 0:00:42")
  })
})

describe("the web demo's playhead", () => {
  test("moves with elapsed time and tells it as minutes and seconds", () => {
    expect(playheadAt(0, 105_000)).toEqual({
      fraction: 0,
      clock: "0:00 / 1:45",
    })
    expect(playheadAt(42_900, 105_000)).toEqual({
      fraction: 42_900 / 105_000,
      clock: "0:42 / 1:45",
    })
  })

  test("stops at the end and keeps the clock at the duration", () => {
    expect(playheadAt(105_000, 105_000)).toEqual({
      fraction: 1,
      clock: "1:45 / 1:45",
    })
    expect(playheadAt(140_000, 105_000)).toEqual({
      fraction: 1,
      clock: "1:45 / 1:45",
    })
  })

  test("tells hours when the fixture runs an hour or more", () => {
    expect(playheadAt(5_635_000, 5_635_000).clock).toBe("1:33:55 / 1:33:55")
    expect(playheadAt(42_000, 5_635_000).clock).toBe("0:00:42 / 1:33:55")
    expect(playheadAt(3_725_000, 5_635_000).clock).toBe("1:02:05 / 1:33:55")
  })
})
