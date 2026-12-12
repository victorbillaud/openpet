import { createRuntime, type Intent } from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { lineOf, play, type Playback } from "../../demos/web/play.ts"
import { loadFixture } from "../replay/replay.ts"
import { inputsOf, shownAt, type Fixture } from "../replay/inputs.ts"

/** What the playback told the runtime about the text by the end of one advance. */
interface Reported {
  readonly codeUnits: number
  readonly ends: number
  readonly intents: readonly Intent[]
}

function playAt(
  fixture: Fixture,
  times: readonly number[]
): { watched: Playback[]; reported: Reported[] } {
  const watched: Playback[] = []
  const reported: Reported[] = []
  const runtime = createRuntime({ creature, seed: 7, renderers: [] })
  let codeUnits = 0
  let ends = 0
  const intents: Intent[] = []
  const player = play(
    {
      ...runtime,
      showText(shown) {
        codeUnits += shown
        runtime.showText(shown)
      },
      endText() {
        ends++
        runtime.endText()
      },
      express(intent) {
        intents.push(intent)
        runtime.express(intent)
      },
    },
    creature,
    fixture,
    (playback) => {
      watched.push(playback)
      reported.push({ codeUnits, ends, intents: [...intents] })
    }
  )
  for (const now of times) player.advance(now)
  return { watched, reported }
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
        events: [[1000, "turn.started", "turn1"]],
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

  test.each(["feel-tags", "do-tags", "text-cut-by-restart", "interrupt"])(
    "playing %s tells the runtime exactly the text its stream shows, on every advance: the code units, each intent the text has reached and each text's end",
    (name) => {
      const fixture = loadFixture(name)
      const { texts } = inputsOf(creature, fixture)
      const times = [0]
      for (const stepMs of [16, 17, 50, 3, 700, 16, 2600, 33]) {
        while (times.at(-1)! % 9000 < 8000) times.push(times.at(-1)! + stepMs)
        times.push(times.at(-1)! + 1000)
      }
      expect(times.at(-1)).toBeGreaterThan(fixture.seconds * 1000)
      const { watched, reported } = playAt(fixture, times)
      watched.forEach(({ stream }, advance) => {
        const slices = stream.flatMap((entry) =>
          entry.kind === "text" ? [entry.text] : []
        )
        const whole = slices.filter((slice, i) => slice === texts[i]!.text)
        const reached = slices.flatMap((slice, i) =>
          texts[i]!.intents.flatMap(({ offset, intent }) =>
            offset <= slice.length ? [intent] : []
          )
        )
        expect(reported[advance], `advance ${advance}`).toEqual({
          codeUnits: slices.join("").length,
          ends: whole.length,
          intents: reached,
        })
      })
      const last = reported.at(-1)!
      const shown = texts.map(({ atMs, text, cutAtMs }) =>
        text.slice(
          0,
          [...text].filter(
            (_, unit) =>
              cutAtMs === undefined || shownAt(atMs, unit + 1) < cutAtMs
          ).length
        )
      )
      expect(last.ends).toBe(
        texts.filter(({ cutAtMs }) => cutAtMs === undefined).length
      )
      expect(last.codeUnits).toBe(shown.join("").length)
      expect(last.intents).toEqual(
        texts.flatMap(({ intents }, i) =>
          intents.flatMap(({ offset, intent }) =>
            offset <= shown[i]!.length ? [intent] : []
          )
        )
      )
    }
  )

  test("reports two texts that one advance covers in order: the first text's code units, its end, then the second's", () => {
    const calls: string[] = []
    const runtime = createRuntime({ creature, seed: 7, renderers: [] })
    const player = play(
      {
        ...runtime,
        showText(codeUnits) {
          calls.push(`show ${codeUnits}`)
          runtime.showText(codeUnits)
        },
        endText() {
          calls.push("end")
          runtime.endText()
        },
      },
      creature,
      {
        seconds: 1,
        events: [],
        text: [
          [0, "Eleven unit"],
          [300, "A second text that is still streaming."],
        ],
      },
      () => {}
    )
    player.advance(0)
    player.advance(500)
    expect(calls).toEqual(["show 11", "end", "show 11"])
  })

  test("reports what showed before a session.start before it, and the rest after", () => {
    const calls: string[] = []
    const runtime = createRuntime({ creature, seed: 7, renderers: [] })
    const player = play(
      {
        ...runtime,
        send(event) {
          calls.push(event.type)
          runtime.send(event)
        },
        showText(codeUnits) {
          calls.push(`show ${codeUnits}`)
          runtime.showText(codeUnits)
        },
      },
      creature,
      {
        seconds: 1,
        events: [[100, "session.start"]],
        text: [[0, "Twenty-two code units."]],
      },
      () => {}
    )
    player.advance(0)
    player.advance(200)
    expect(calls).toEqual(["show 5", "session.start", "show 6"])
  })

  test("stops the open text at the fixture's interrupt, and shows the interrupt", () => {
    const fixture = loadFixture("interrupt")
    const { texts } = inputsOf(creature, fixture)
    const { watched, reported } = playAt(fixture, every50ms(0, 21_000))
    const at = (ms: number) =>
      watched.findIndex(({ elapsedMs }) => elapsedMs === ms)
    const first = (advance: number) =>
      watched[advance]!.stream.find((entry) => entry.kind === "text")
    expect(reported[at(8950)]).toEqual(reported[at(3000)])
    const cut = (first(at(8950)) as { text: string }).text
    expect(first(at(3000))).toEqual(first(at(8950)))
    expect(cut.length).toBeGreaterThan(0)
    expect(cut.length).toBeLessThan(texts[0]!.text.length)
    expect(texts[0]!.text.startsWith(cut)).toBe(true)
    expect(watched[at(3000)]!.stream).toContainEqual({
      kind: "interrupt",
      atMs: 3000,
    })
    expect(reported.at(-1)!.intents).not.toContainEqual(
      expect.objectContaining({ verb: "look" })
    )
  })

  test("stops every open text when its runtime is interrupted, and shows it at that time", () => {
    const runtime = createRuntime({ creature, seed: 7, renderers: [] })
    let codeUnits = 0
    let interrupts = 0
    const watched: Playback[] = []
    const player = play(
      {
        ...runtime,
        showText(shown) {
          codeUnits += shown
          runtime.showText(shown)
        },
        interrupt() {
          interrupts++
          runtime.interrupt()
        },
      },
      creature,
      { seconds: 5, events: [], text: [[0, "A text long enough to be cut."]] },
      (playback) => watched.push(playback)
    )
    player.advance(0)
    player.advance(200)
    const before = codeUnits
    player.interrupt()
    player.advance(400)
    player.advance(3000)
    expect(interrupts).toBe(1)
    expect(before).toBeGreaterThan(0)
    expect(codeUnits).toBe(before)
    expect(watched.at(-1)!.stream).toContainEqual({
      kind: "interrupt",
      atMs: 200,
    })
  })

  test("shows a text streaming at 55 code units a second, in slices that only grow", () => {
    const { watched } = playAt(loadFixture("long-answer"), every50ms(0, 16_000))
    const slices = watched.map(
      ({ stream }) =>
        stream.flatMap((entry) =>
          entry.kind === "text" ? [entry.text] : []
        )[0]
    )
    const first = slices.findIndex((slice) => slice !== undefined)
    slices.slice(first + 1).forEach((slice, i) => {
      const grew = slice!.length - slices[first + i]!.length
      expect(slice!.startsWith(slices[first + i]!)).toBe(true)
      expect(grew).toBeLessThanOrEqual(3)
    })
    expect(slices.at(-1)!.length).toBeGreaterThan(500)
  })
})

test("playback reports the fixture's explicit presence changes before advancing", () => {
  const calls: string[] = []
  const runtime = createRuntime({ creature, seed: 7, renderers: [] })
  const player = play(
    {
      ...runtime,
      presence(value) {
        calls.push(value)
      },
      advance(now) {
        calls.push(String(now))
      },
    },
    creature,
    {
      events: [],
      seconds: 1,
      presence: [
        [0, "here"],
        [10, "away"],
      ],
    },
    () => {}
  )
  player.advance(1000)
  player.advance(1009)
  player.advance(1010)
  expect(calls).toEqual(["here", "1000", "1009", "away", "1010"])
})
