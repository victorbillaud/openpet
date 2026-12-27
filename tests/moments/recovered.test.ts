import { createState, step, type Creature } from "@openpet/core"
import { serializeTimeline } from "@openpet/testing"
import { beforeAll, describe, expect, test } from "vitest"
import { creature as demo } from "../../demos/creature.ts"
import { firstDifference } from "../first-difference.ts"
import {
  loadFixture,
  momentsOf,
  replay,
  stepInputsOf,
  type Fixture,
  type Replay,
} from "../replay/replay.ts"

/** Reactions change the face too, so both creatures leave them out. */
const creature: Creature = { ...demo, pools: {} }
const forgetful: Creature = { ...creature, moments: {} }
const baseline = creature.character!.baseline.pleasantness

/** Seconds after the success that pleasantness stays more than 0.01 below the baseline. */
function lingers(from: Creature, fixture: Fixture): number {
  const { frames, sent, tickHz } = replay(from, fixture, 7)
  const success = sent.find(({ event }) => event?.type === "tool.succeeded")!
  const below = frames.filter(
    (frame) => frame.channels["affect.pleasantness"]! - baseline < -0.01
  )
  return (below.at(-1)!.tick + 1 - success.tick) / tickHz
}

test("a recovered failure fades sooner", () => {
  const fixture = loadFixture("one-failure-recovers")
  const before = lingers(forgetful, fixture)
  const after = lingers(creature, fixture)
  console.log(
    `Lingers ${before.toFixed(2)} s past the success without moments, ${after.toFixed(2)} s with them.`
  )
  expect(after).toBeLessThan(before)
})

test("failures with no later success move the affect as without moments", () => {
  const failures: Fixture = {
    seconds: 60,
    events: [
      [0, "session.start"],
      ...[2000, 4000, 6000, 8000, 30_000].map(
        (atMs, i) => [atMs, "tool.failed", `t${i}`] as const
      ),
    ],
  }
  expect(momentsOf(creature, failures).map(({ name }) => name)).toContain(
    "failingRepeatedly"
  )
  expect(
    firstDifference(
      serializeTimeline(replay(creature, failures, 7)),
      serializeTimeline(replay(forgetful, failures, 7))
    )
  ).toBeUndefined()
})

test("parallel-probe: a failure ends only on a success of its own agent's tool that started after it", () => {
  const fixture = loadFixture("parallel-probe")
  const { sent } = replay(creature, fixture, 7)
  const success = (id: string) =>
    sent.find(
      ({ event }) =>
        event?.type === "tool.succeeded" && "id" in event && event.id === id
    )!.tick
  expect(momentsOf(creature, fixture)).toEqual([
    expect.objectContaining({ name: "recovered", tick: success("t4") }),
  ])
  expect(success("t2")).toBeLessThan(success("t4"))
  expect(success("t3")).toBeLessThan(success("t4"))
})

/**
 * The first tick on which a feel is live while an event is remembered, which
 * may bind the feel, or undefined.
 */
function firstRemembering(fixture: Fixture): number | undefined {
  // Only text carries a feel, and the longest fixtures have none.
  if (!fixture.text) return undefined
  let state = createState(creature, { seed: 7, tickHz: 60 })
  for (const input of stepInputsOf(creature, fixture, 60)) {
    const { frame, state: next } = step(creature, state, input)
    state = next
    if (
      state.affect.feelings.length > 0 &&
      state.memory.some(({ key }) => key.kind === "event")
    ) {
      return frame.tick
    }
  }
  return undefined
}

const replayed = [
  "approval-wait",
  "do-tags",
  "error-streak",
  "failure-fades-under-feel",
  "feel-delays-failure",
  "feel-tags",
  "hidden-tab",
  "one-failure-recovers",
  "parallel-probe",
]

describe.each(replayed)("replaying %s", (name) => {
  const fixture = loadFixture(name)
  let first: ReturnType<typeof momentsOf>[number] | undefined
  let remembering: number | undefined
  let withMoments: Replay
  let without: Replay
  beforeAll(() => {
    first = momentsOf(creature, fixture).find(
      (fired) => fired.name === "recovered"
    )
    remembering = firstRemembering(fixture)
    withMoments = replay(creature, fixture, 7)
    without = replay(forgetful, fixture, 7)
  })
  const upTo = (timeline: Replay, end: number) =>
    serializeTimeline({
      ...timeline,
      frames: timeline.frames.filter((frame) => frame.tick < end),
    })

  test("frames before the first recovery, or a feel meeting a remembered event, are the same as without moments", () => {
    const end = Math.min(
      first?.tick ?? Number.POSITIVE_INFINITY,
      remembering ?? Number.POSITIVE_INFINITY
    )
    expect(
      firstDifference(upTo(withMoments, end), upTo(without, end))
    ).toBeUndefined()
  })

  test("the timeline differs from one without moments exactly when recovered fires or a feel meets a remembered event", () => {
    const differs =
      firstDifference(
        serializeTimeline(withMoments),
        serializeTimeline(without)
      ) !== undefined
    expect(differs).toBe(first !== undefined || remembering !== undefined)
  })
})
