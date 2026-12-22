import {
  faceProfile,
  presentationDelayMs,
  type SyllableEvent,
} from "@openpet/contract"
import { createPlayhead } from "@openpet/playhead"
import { createWebAudioRenderer } from "@openpet/renderer-web-audio"
import { describe, expect, test } from "vitest"
import {
  beatAt,
  clickVoice,
  createBeats,
  flashOf,
} from "../../demos/web/sync/beat.ts"
import { roundOf } from "../../demos/web/sync/stale-pairs.ts"
import { fakeOutput } from "../../packages/renderer-web-audio/test/fake-output.ts"

const tickMs = 1000 / 60

describe("the sync page's beat", () => {
  test("puts each flash tick and its click at one presentation time, once a second", () => {
    const flashes: number[] = []
    const clicks: number[] = []
    for (let tick = 0; tick < 200; tick++) {
      const { frame, events } = beatAt(tick)
      if (frame.channels["face.mouthOpenness"] === 1) flashes.push(frame.timeMs)
      else expect(frame.channels["face.mouthOpenness"]).toBe(0)
      for (const event of events as SyllableEvent[]) {
        expect(event.kind).toBe("syllable")
        expect(event.timeMs).toBeGreaterThan(frame.timeMs)
        clicks.push(event.timeMs)
      }
    }
    expect(clicks).toEqual([200, 1200, 2200, 3200])
    expect(flashes).toEqual(clicks)
  })

  test("draws the flash white exactly on the beat the click is heard, through the real playhead and audio renderer", () => {
    const fake = fakeOutput()
    let pending: (() => void)[] = []
    const draws: { readonly at: number; readonly color: string }[] = []
    const beats = createBeats([
      createPlayhead({
        channels: faceProfile.channels,
        draw: (values) =>
          draws.push({ at: fake.now(), color: flashOf(values) }),
        now: fake.now,
        requestFrame: (play) => pending.push(play),
      }),
      createWebAudioRenderer({
        output: fake.output,
        voice: clickVoice,
        now: fake.now,
      }),
    ])
    const startMs = 5000
    for (let at = startMs; at < startMs + 3500; at++) {
      fake.at(at)
      beats.advance(at)
      const due = pending
      pending = []
      for (const play of due) play()
    }

    const heard = fake.scheduled.map(({ heardAt }) => heardAt)
    expect(heard).toEqual(
      [200, 1200, 2200, 3200].map((ms) => startMs + ms + presentationDelayMs)
    )
    const onBeat = (at: number) =>
      heard.some((beat) => Math.abs(at - beat) < tickMs / 2)
    const wrong = draws.filter(
      ({ at, color }) => (color === "white") !== onBeat(at)
    )
    expect(wrong).toEqual([])
    for (const beat of heard) {
      expect(draws.find(({ at }) => at === beat)?.color).toBe("white")
    }
  })
})

describe("the sync page's stale pair measurement", () => {
  /** A pair whose host time is `offsetMs` ahead of its audio time. */
  const pair = (contextTime: number, offsetMs: number) => ({
    contextTime,
    performanceTime: contextTime * 1000 + offsetMs,
  })

  test("counts the reads after a resume whose offset isn't the one the pairs settle on", () => {
    expect(
      roundOf([
        pair(1, 100),
        pair(1.01, 100),
        pair(1.02, 1100),
        pair(1.03, 1101),
        pair(1.04, 1100),
      ])
    ).toEqual({ stale: 2, firstFresh: 2, firstOffMs: -1000 })
  })

  test("counts an empty pair as neither stale nor fresh", () => {
    expect(
      roundOf([{ contextTime: 0, performanceTime: 0 }, pair(1, 50)])
    ).toEqual({ stale: 0, firstFresh: 1, firstOffMs: 0 })
  })
})
