import { affectChannels } from "@openpet/contract"
import {
  blinkDefaults,
  defaultTickHz,
  gazeDefaults,
  msToTicks,
} from "@openpet/core"
import { describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { creature } from "../../examples/starter/creature.ts"
import {
  fixtureNames,
  loadFixture,
  perFixture,
  playsOf,
  replay,
} from "../replay/replay.ts"

const ticks = (ms: number) => msToTicks(ms, defaultTickHz)
const replayed = perFixture((name) => replay(creature, loadFixture(name), 7))

/** The most ticks in a row that `hit` misses. */
function longestWithout(length: number, hit: (tick: number) => boolean) {
  let longest = 0
  let current = 0
  for (let tick = 0; tick < length; tick++) {
    current = hit(tick) ? 0 : current + 1
    longest = Math.max(longest, current)
  }
  return longest
}

describe.each(fixtureNames())("the starter creature replaying %s", (name) => {
  const { frames } = replayed(name)
  const valueOf = (channel: string, tick: number) =>
    frames[tick]!.channels[channel]!
  const moved = (channel: string, tick: number) =>
    tick > 0 && valueOf(channel, tick) !== valueOf(channel, tick - 1)

  test("never holds its breath still", () => {
    const still = longestWithout(frames.length, (tick) =>
      moved("reflex.breath", tick)
    )
    expect(still).toBeLessThanOrEqual(1)
  })

  test("shuts its eyes at least every longest interval", () => {
    const open = longestWithout(
      frames.length,
      (tick) => valueOf("reflex.blink", tick) === 1
    )
    expect(open).toBeLessThanOrEqual(ticks(blinkDefaults.maxIntervalMs))
  })

  test("never rests its gaze longer than the longest dart interval and a shift of no length", () => {
    const still = longestWithout(
      frames.length,
      (tick) => moved("attention.x", tick) || moved("attention.y", tick)
    )
    expect(still).toBeLessThanOrEqual(
      ticks(gazeDefaults.maxDartIntervalMs) + ticks(gazeDefaults.shiftMs)
    )
  })

  test.each(Object.keys(affectChannels))("never jumps on %s", (channel) => {
    const steps = frames.map((_, tick) =>
      tick > 0
        ? Math.abs(valueOf(channel, tick) - valueOf(channel, tick - 1))
        : 0
    )
    expect(steps.filter((step) => step > 1 / defaultTickHz + 1e-12)).toEqual([])
  })
})

test.each([
  ["error-streak", "failingRepeatedly", ["wince"]],
  ["session-a", "recovered", ["brighten", "relief"]],
])(
  "on %s, the moment %s plays each of its reactions",
  (name, moment, reactions) => {
    const played = playsOf(creature, loadFixture(name))
      .filter((play) => play.moment === moment)
      .map(({ reaction }) => reaction)
    expect([...new Set(played)].sort()).toEqual(reactions)
    const shown = replayed(name).events.flatMap(({ event }) =>
      event.kind === "clip" ? [event.payload.name] : []
    )
    expect(shown).toEqual(expect.arrayContaining(reactions))
  }
)

test("the starter creature reacts as the demo creature does, with lengths in place of keys", () => {
  const { appraisal, moments, pools, intents, clips } = demo
  expect(creature).toEqual({
    behaviors: [],
    appraisal,
    moments,
    pools,
    intents,
    clips: Object.fromEntries(
      Object.entries(clips!).map(([name, { toward, keys }]) => {
        const ends = Object.values(keys!).map((moves) => moves.at(-1)![0])
        return [name, { toward, lengthMs: Math.max(...ends) }]
      })
    ),
  })
})
