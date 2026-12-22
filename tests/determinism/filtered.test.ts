import type { TimedEvent } from "@openpet/contract"
import type { Timeline } from "@openpet/testing"
import { expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { faceChannels } from "../filtered.ts"
import { loadFixture, replay, summarize } from "../replay/replay.ts"

const timeline = replay(creature, loadFixture("text-cut-by-restart"), 7)
const hashesOf = (of: Timeline) => {
  const { sha256Face: face, sha256Speech: speech } = JSON.parse(
    summarize(of).split("\n")[0]!
  ) as Record<string, string>
  return { face, speech }
}
const stored = hashesOf(timeline)

/** The timeline with one frame in the middle changed. */
const withFrame = (
  change: (frame: Timeline["frames"][number]) => object
): Timeline => {
  const at = Math.floor(timeline.frames.length / 2)
  return {
    ...timeline,
    frames: timeline.frames.map((frame, i) =>
      i === at ? { ...frame, ...change(frame) } : frame
    ),
  }
}

test("a new channel, frame field or kind of event changes neither hash", () => {
  const { frames, events } = timeline
  const kind = "unknown" as TimedEvent["kind"]
  const grown: Timeline = {
    ...timeline,
    frames: frames.map((frame) => ({
      ...frame,
      extra: 1,
      channels: { "a.new": 1, ...frame.channels, "face.new": 1 },
    })),
    events: events.flatMap((each) => [
      each,
      { ...each, event: { ...each.event, kind } as TimedEvent },
    ]),
  }
  expect(hashesOf(grown)).toEqual(stored)
})

test.each([...faceChannels])(
  "a change of %s on one frame changes the face's hash alone",
  (channel) => {
    const changed = withFrame(({ channels }) => ({
      channels: { ...channels, [channel]: channels[channel]! + 1e-9 },
    }))
    expect(hashesOf(changed).face).not.toBe(stored.face)
    expect(hashesOf(changed).speech).toBe(stored.speech)
  }
)

test.each(["tick", "timeMs"] as const)(
  "a change of %s on one frame changes the face's hash",
  (field) => {
    const changed = withFrame((frame) => ({ [field]: frame[field] + 1 }))
    expect(hashesOf(changed).face).not.toBe(stored.face)
  }
)

test.each(["syllable", "cancel"])(
  "a missing %s changes the speech's hash alone",
  (kind) => {
    const at = timeline.events.findIndex(({ event }) => event.kind === kind)
    expect(at).toBeGreaterThan(-1)
    const cut = {
      ...timeline,
      events: timeline.events.filter((_, i) => i !== at),
    }
    expect(hashesOf(cut).speech).not.toBe(stored.speech)
    expect(hashesOf(cut).face).toBe(stored.face)
  }
)
