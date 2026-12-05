import { createRuntime } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { lineOf, play, type Playback } from "../../demos/web/play.ts"
import { loadFixture } from "../replay/replay.ts"
import type { Fixture } from "../replay/inputs.ts"

function playAt(
  fixture: Fixture,
  times: readonly number[],
  watching = true
): { shown: (readonly string[])[]; watched: Playback[] } {
  const shown: (readonly string[])[] = []
  const watched: Playback[] = []
  const runtime = createRuntime({ creature, seed: 7, renderers: [] })
  const player = play(
    runtime,
    creature,
    fixture,
    (lines) => shown.push(lines),
    watching ? (playback) => watched.push(playback) : undefined
  )
  for (const now of times) player.advance(now)
  return { shown, watched }
}

const every50ms = (fromMs: number, toMs: number) =>
  Array.from({ length: (toMs - fromMs) / 50 + 1 }, (_, i) => fromMs + i * 50)

describe("the web demo's playback", () => {
  test("counts elapsed time from the first advance", () => {
    const { watched } = playAt(loadFixture("error-streak"), [5000, 5016, 6000])
    expect(watched.map(({ elapsedMs }) => elapsedMs)).toEqual([0, 16, 1000])
  })

  test("shows each dropped tag with its reason from its time on, and not before", () => {
    const { watched } = playAt(
      loadFixture("feel-tags"),
      [0, 17_350, 17_400, 30_000]
    )
    const droppedAt = watched.map(({ stream }) =>
      stream.filter((entry) => entry.kind === "dropped")
    )
    const hesitant = {
      kind: "dropped",
      tag: "<feel hesitant slightly/>",
      reason: "undeclared",
    }
    expect(droppedAt[0]).toEqual([])
    expect(droppedAt[1]).toEqual([])
    expect(droppedAt[2]).toEqual([expect.objectContaining(hesitant)])
    expect(droppedAt[3]).toEqual([
      expect.objectContaining(hesitant),
      expect.objectContaining({ tag: "<look user/>", reason: "undeclared" }),
      expect.objectContaining({ tag: "<feel concerned", reason: "unclosed" }),
    ])
    expect(droppedAt[2]![0]!.atMs).toBeGreaterThan(17_350)
    expect(droppedAt[2]![0]!.atMs).toBeLessThanOrEqual(17_400)
  })

  test("keeps every line once the fixture ends, then adds the end", () => {
    const fixture = loadFixture("failure-fades-under-feel")
    const { watched } = playAt(fixture, every50ms(0, 26_000))
    const atEnd = watched.find(({ elapsedMs }) => elapsedMs === 25_000)!
    const after = watched.at(-1)!
    expect(atEnd.stream.at(-1)?.kind).not.toBe("ended")
    expect(after.stream.slice(0, -1)).toEqual(atEnd.stream)
    expect(after.stream.at(-1)).toEqual({ kind: "ended", atMs: 25_000 })
  })

  test("streams text sliced to what has shown", () => {
    const { watched } = playAt(loadFixture("feel-tags"), [0, 2000, 2100, 9000])
    const textAt = watched.map(({ stream }) =>
      stream.flatMap((entry) => (entry.kind === "text" ? [entry.text] : []))
    )
    expect(textAt[0]).toEqual([])
    expect(textAt[1]).toEqual([""])
    expect(textAt[2]).toEqual(["Let m"])
    expect(textAt[3]![0]).toBe(
      "Let me look at the failing test.  First I'll read the parser."
    )
  })

  test("puts a dropped tag after the event and the text of its own time", () => {
    const { watched } = playAt(
      {
        seconds: 5,
        events: [[1000, "turn.started"]],
        text: [[1000, "<feel hesitant slightly/>Hi"]],
      },
      [0, 1000]
    )
    expect(watched[1]!.stream.map(({ kind }) => kind)).toEqual([
      "event",
      "text",
      "dropped",
    ])
  })

  test("writes a dropped tag's line with its reason", () => {
    expect(
      lineOf({
        kind: "dropped",
        atMs: 0,
        tag: "<feel hesitant slightly/>",
        reason: "undeclared",
      })
    ).toBe("Dropped <feel hesitant slightly/> (undeclared)")
  })

  test("gives watch the same stream until what it shows changes", () => {
    const { watched } = playAt(
      loadFixture("feel-tags"),
      [0, 16, 1500, 1516, 17_350, 17_400, 17_416]
    )
    const [start, idle, turn, same, beforeDrop, drop, afterDrop] = watched.map(
      ({ stream }) => stream
    )
    expect(idle).toBe(start)
    expect(turn).not.toBe(idle)
    expect(same).toBe(turn)
    expect(drop).not.toBe(beforeDrop)
    expect(afterDrop).toBe(drop)
  })

  test("calls show only when its lines change", () => {
    const { shown } = playAt(loadFixture("error-streak"), every50ms(0, 20_000))
    const texts = shown.map((lines) => lines.join("\n"))
    expect(texts.length).toBeGreaterThan(1)
    for (const [i, text] of texts.entries()) {
      expect(text).not.toBe(texts[i - 1])
    }
  })

  test("gives show the same lines whether it is watched or not", () => {
    const fixture = loadFixture("feel-tags")
    const times = every50ms(0, 91_000)
    expect(playAt(fixture, times).shown).toEqual(
      playAt(fixture, times, false).shown
    )
  })
})
