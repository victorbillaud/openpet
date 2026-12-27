import type { Frame, TimedEvent } from "@openpet/contract"
import { createRuntime } from "@openpet/core"
import { serializeEvents, serializeTimeline } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { lineOf, play } from "../../demos/web/play.ts"
import { firstDifference } from "../first-difference.ts"
import { inputsOf } from "../replay/inputs.ts"
import {
  fixtureNames,
  loadFixture,
  replay,
  type Replay,
} from "../replay/replay.ts"

const unhidden = fixtureNames().filter((name) => !loadFixture(name).hidden)
const lineFixtures = [
  "do-tags",
  "interrupt",
  "text-cut-by-restart",
  "parallel-probe",
]

describe.each(unhidden)("the web demo playing %s", (name) => {
  const fixture = loadFixture(name)
  const frames: Frame[] = []
  const events: { tick: number; event: TimedEvent }[] = []
  const shown: (readonly string[])[] = []
  let replayed: Replay
  beforeAll(() => {
    const runtime = createRuntime({
      creature,
      seed: 7,
      renderers: [
        {
          contract: 1,
          render(frame, published) {
            frames.push(frame)
            for (const event of published) {
              events.push({ tick: frame.tick, event })
            }
          },
        },
      ],
    })
    let last: unknown
    const player = play(runtime, creature, fixture, ({ stream }) => {
      if (stream === last) return
      last = stream
      shown.push(stream.filter(({ kind }) => kind !== "dropped").map(lineOf))
    })
    for (let now = 0; now <= fixture.seconds * 1000 + 1000; now += 50) {
      player.advance(now)
    }
    replayed = replay(creature, fixture, 7)
  })

  test("gives the replay's timeline and its events on the replay's host clock", () => {
    const played = {
      ...replayed,
      frames: frames.slice(0, replayed.frames.length),
      events: events.filter(({ tick }) => tick < replayed.frames.length),
    }
    expect(
      firstDifference(serializeTimeline(played), serializeTimeline(replayed))
    ).toBeUndefined()
    expect(
      firstDifference(serializeEvents(played), serializeEvents(replayed))
    ).toBeUndefined()
  })

  if (lineFixtures.includes(name))
    test("shows only event names, interrupts and the stripped text, never an affect value", () => {
      const types = new Set([
        ...fixture.events.map(([, type]) => type),
        ...(fixture.interrupts?.length ? ["interrupt"] : []),
      ])
      const { texts } = inputsOf(creature, fixture)
      const last = shown.at(-1)!
      expect(last.at(-1)).toBe("The fixture ended. The creature lives on.")
      for (const line of shown.flat()) {
        const known =
          types.has(line) ||
          texts.some(({ text }) => text.startsWith(line)) ||
          line === last.at(-1)
        expect(known, line).toBe(true)
      }
      for (const { text, cutAtMs } of texts) {
        if (cutAtMs === undefined) expect(last).toContain(text)
        else {
          expect(
            last.some(
              (line) => line.length < text.length && text.startsWith(line)
            )
          ).toBe(true)
        }
      }
    })
})
