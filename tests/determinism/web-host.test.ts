import type { Frame } from "@openpet/contract"
import { blink, breathing, sigh, yawn } from "@openpet/behaviors"
import { createRuntime, nextRandom } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { record } from "@openpet/testing"
import { describe, expect, test } from "vitest"

const creature = { behaviors: [breathing(), blink(), sigh(), yawn()] }
const seconds = 140

describe("the web host", () => {
  test("gives the recorded timeline at jittered display frames", () => {
    let clock = 0
    let next: (() => void) | undefined
    const frames: Frame[] = []
    const host = createWebHost({
      now: () => clock,
      requestFrame: (callback) => {
        next = callback
        return 1
      },
      cancelFrame: () => {},
    })
    host.run(
      createRuntime({
        creature,
        seed: 7,
        renderers: [{ contract: 1, render: (frame) => frames.push(frame) }],
      })
    )
    let jitter = nextRandom(7)
    while (clock <= seconds * 1000) {
      clock += 4 + jitter.value * 36
      jitter = nextRandom(jitter.seed)
      next!()
    }
    const recorded = record(creature, { seed: 7, seconds }).frames
    expect(frames.slice(0, recorded.length)).toEqual(recorded)
    expect(frames).toHaveLength(Math.floor((clock * 60) / 1000) + 1)
  })
})
