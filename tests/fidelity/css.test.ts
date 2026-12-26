import { faceProfile, presentationDelayMs } from "@openpet/contract"
import { createCssRenderer } from "@openpet/renderer-css"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { fakeElement } from "../../packages/renderer-css/test/fake-element.ts"
import { loadFixture, perFixture, replay } from "../replay/replay.ts"

const variables = {
  "affect.pleasantness": "--openpet-affect-pleasantness",
  "affect.energy": "--openpet-affect-energy",
  "agent.waiting": "--openpet-agent-waiting",
  "agent.speaking": "--openpet-agent-speaking",
  "agent.working": "--openpet-agent-working",
  "agent.thinking": "--openpet-agent-thinking",
  "reflex.breath": "--openpet-reflex-breath",
  "reflex.blink": "--openpet-reflex-blink",
  "attention.x": "--openpet-attention-x",
  "attention.y": "--openpet-attention-y",
  "face.eyeOpenness": "--openpet-face-eye-openness",
}
const states = ["waiting", "speaking", "working", "thinking"] as const
const tickMs = 1000 / 60
const stallMs = 400
/** Half of the fourth decimal, and room for the last bit. */
const rounding = 0.00005 + 1e-9

const replayed = perFixture((name) => replay(creature, loadFixture(name), 7))

/**
 * Shows a replay on an element that draws `hz` times a second, except in a
 * stall that starts just before the first clip and while the tab is hidden.
 * Each draw is compared with what the frames received so far say at the
 * playhead, worked out here on its own.
 */
function show(name: string, hz: number) {
  const { frames, events } = replayed(name)
  const { hidden = [] } = loadFixture(name)
  const clips = events.flatMap(({ event }) =>
    event.kind === "clip" ? [event] : []
  )
  const stall = (clips[0]?.timeMs ?? 5000) - 100
  let time = 0
  let pending: (() => void)[] = []
  const { element } = fakeElement()
  const renderer = createCssRenderer({
    element,
    channels: { "face.eyeOpenness": faceProfile.channels["face.eyeOpenness"] },
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  const read = (variable: string) => {
    const text = element.style.getPropertyValue(variable)
    return text === "" ? Infinity : Number(text)
  }

  let received = 0
  let at = 0
  let draws = 0
  let worst = 0
  const wrong: unknown[] = []
  const seen = new Set<string | null>()
  for (let refresh = 0; received < frames.length; refresh++) {
    time = (refresh * 1000) / hz
    if (time > stall && time < stall + stallMs) continue
    if (hidden.some(([from, to]) => from <= time && time < to)) continue
    for (; frames[received] && frames[received]!.timeMs <= time; received++) {
      const { tick } = frames[received]!
      const published = events.filter((event) => event.tick === tick)
      renderer.render(
        frames[received]!,
        published.map(({ event }) => event)
      )
    }
    const due = pending
    pending = []
    for (const draw of due) draw()

    const playhead = time - presentationDelayMs
    const drawn = element.getAttribute("data-openpet-agent")
    if (playhead < 0) {
      if (drawn !== null) wrong.push({ time, drawn })
      continue
    }
    draws++
    seen.add(drawn)
    while (at + 1 < received && frames[at + 1]!.timeMs <= playhead) at++
    const from = frames[at]!
    const to = at + 1 < received ? frames[at + 1]! : from
    const span = to.timeMs - from.timeMs
    const held = span === 0 || span > 1.5 * tickMs
    const share = held ? 0 : (playhead - from.timeMs) / span
    const valueOf = (id: string) =>
      from.channels[id]! + (to.channels[id]! - from.channels[id]!) * share
    const clip = clips.filter(({ timeMs }) => timeMs <= playhead).at(-1)
    const progress = clip
      ? (playhead - clip.timeMs) / clip.payload.lengthMs
      : Infinity
    const playing = progress < 1 ? clip!.payload : undefined

    for (const [id, variable] of Object.entries(variables)) {
      worst = Math.max(worst, Math.abs(read(variable) - valueOf(id)))
    }
    worst = Math.max(
      worst,
      Math.abs(read("--openpet-clip-progress") - (playing ? progress : 0)),
      Math.abs(read("--openpet-clip-size") - (playing?.size ?? 1))
    )
    const expected = {
      agent: states.find((state) => valueOf(`agent.${state}`) > 0.5) ?? "none",
      clip: playing ? `openpet-${playing.name}` : "none",
    }
    const clipDrawn = element.style.getPropertyValue("--openpet-clip")
    seen.add(clipDrawn)
    if (drawn !== expected.agent || clipDrawn !== expected.clip) {
      wrong.push({ time, drawn, clipDrawn, expected })
    }
  }
  return { draws, worst, wrong, seen }
}

const fixtures = ["do-tags", "look-tags", "parallel-probe", "hidden-tab"]

describe.each(fixtures)("over %s", (name) => {
  test.each([30, 60, 144])(
    "at %i draws a second, the element says what the frames say at the playhead",
    (hz) => {
      const { draws, worst, wrong } = show(name, hz)
      expect(draws).toBeGreaterThan(20 * hz)
      expect(worst).toBeLessThan(rounding)
      expect(wrong.slice(0, 3)).toEqual([])
    }
  )
})

test("the fixtures show every state of the agent and two clips", () => {
  const seen = new Set(fixtures.flatMap((name) => [...show(name, 60).seen]))
  expect([...seen].sort()).toEqual(
    ["none", ...states, "openpet-brighten", "openpet-relief"].sort()
  )
})
