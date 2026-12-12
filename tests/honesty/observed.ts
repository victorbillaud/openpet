import { defaultTickHz, type LifecycleEvent } from "@openpet/core"
import { creature } from "../../demos/creature.ts"
import { loadFixture, perFixture } from "../replay/replay.ts"
import { observe, type Tick } from "./checks.ts"

export const tickHz = defaultTickHz

/** Each tick of a fixture through the demo creature at seed 7, as the checks read it. */
export const observed = perFixture((name) =>
  observe(creature, loadFixture(name))
)

const still = {
  tick: 0,
  channels: { "face.breath": 0.5, "face.gazeX": 0, "face.gazeY": 0 },
}

/** A hand-built tick, quiet and at rest unless `with` says otherwise. */
export const tick = (now: number, with_: Partial<Tick> = {}): Tick => ({
  now,
  events: [],
  input: false,
  streaming: false,
  rule: 5,
  pleasantness: 0,
  born: [],
  fired: [],
  frame: { ...still, tick: now, timeMs: (now * 1000) / tickHz },
  ...with_,
})

/** Hand-built ticks from 0 to `count`, with `at` by tick. */
export const ticksOf = (
  count: number,
  at: Readonly<Record<number, Partial<Tick>>> = {},
  every: Partial<Tick> = {}
): Tick[] =>
  Array.from({ length: count }, (_, now) => tick(now, { ...every, ...at[now] }))

export const sent = (...events: LifecycleEvent[]): Partial<Tick> => ({
  events,
  input: true,
})
