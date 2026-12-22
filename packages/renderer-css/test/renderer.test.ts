import {
  faceProfile,
  presentationDelayMs,
  type ChannelMeta,
  type TimedEvent,
} from "@openpet/contract"
import { describe, expect, test } from "vitest"
import { createCssRenderer } from "../src/index.ts"
import { fakeElement } from "./fake-element.ts"

const tickMs = 1000 / 60
const delay = presentationDelayMs

const shared = {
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
}

const own: ChannelMeta = {
  range: [-10, 10],
  blend: "add",
  interpolation: "linear",
}

function setup(
  attributes: Readonly<Record<string, string>> = {},
  channels: Readonly<Record<string, ChannelMeta>> = {}
) {
  let time = 0
  let pending: (() => void)[] = []
  const page = fakeElement(attributes)
  const renderer = createCssRenderer({
    element: page.element,
    channels,
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  let tick = 0
  /** Draws the frame at its own time, or `at` later than it. */
  function show(
    channels: Readonly<Record<string, number>>,
    events: readonly TimedEvent[] = [],
    at = 0
  ) {
    const timeMs = tick * tickMs
    time = timeMs
    renderer.render({ tick: tick++, timeMs, channels }, events)
    display(timeMs + at)
  }
  /** Runs the draws the renderer asked for, with the playhead at `playhead`. */
  function display(playhead: number) {
    time = playhead + delay
    const due = pending
    pending = []
    for (const draw of due) draw()
  }
  const read = (name: string) => page.element.style.getPropertyValue(name)
  const state = () => page.element.getAttribute("data-openpet-agent")
  return { ...page, renderer, show, display, read, state }
}

const clip = (
  name: string,
  timeMs: number,
  lengthMs: number,
  size = 1
): TimedEvent => ({
  kind: "clip",
  id: `player:${timeMs}`,
  timeMs,
  payload: { name, size, lengthMs },
})

describe("the variables", () => {
  test("carry the ten shared channels, named after them, with no option", () => {
    const { show, read, renderer } = setup()
    const ids = Object.keys(shared)
    show(Object.fromEntries(ids.map((id, i) => [id, (i + 1) / 16])))
    expect(Object.values(shared).map(read)).toEqual(
      ids.map((_, i) => String((i + 1) / 16))
    )
    expect(renderer.contract).toBe(1)
    expect(renderer.capabilities!.events).toEqual(["clip"])
    expect([...renderer.capabilities!.channels].sort()).toEqual(ids.sort())
  })

  test("carry the channels a builder names too, each capital after a hyphen", () => {
    const channels = { ...faceProfile.channels, "body.leftWing.tipCurl": own }
    const { show, read, renderer } = setup({}, channels)
    show({ "face.eyeOpenness": 0.25, "body.leftWing.tipCurl": -7.5 })
    expect(read("--openpet-face-eye-openness")).toBe("0.25")
    expect(read("--openpet-body-left-wing-tip-curl")).toBe("-7.5")
    expect([...renderer.capabilities!.channels].sort()).toEqual(
      [...Object.keys(shared), ...Object.keys(channels)].sort()
    )
  })

  test("keep the contract's metadata for a shared channel a builder names", () => {
    const { show, read } = setup(
      {},
      { "reflex.breath": { ...own, range: [0, 2], blend: "min" } }
    )
    show({})
    expect(read("--openpet-reflex-breath")).toBe("0")
  })

  test("are rounded to 4 decimals and nothing else", () => {
    const { show, read } = setup()
    show({
      "affect.energy": 0.123456,
      "affect.pleasantness": -0.00001,
      "reflex.breath": 1 / 3,
    })
    expect(read("--openpet-affect-energy")).toBe("0.1235")
    expect(read("--openpet-affect-pleasantness")).toBe("0")
    expect(read("--openpet-reflex-breath")).toBe("0.3333")
  })

  test("are written again only when they change", () => {
    const { show, writes } = setup()
    show({ "reflex.breath": 0.5, "agent.working": 1 })
    expect(new Set(writes).size).toBe(writes.length)
    const first = writes.length
    show({ "reflex.breath": 0.5, "agent.working": 1 })
    show({ "reflex.breath": 0.50001, "agent.working": 1 })
    expect(writes).toHaveLength(first)
    show({ "reflex.breath": 0.6, "agent.working": 1 })
    expect(writes.slice(first)).toEqual(["--openpet-reflex-breath"])
  })

  test.each([
    ["body.armLeft", "body.arm-left"],
    ["body.arm.left", "body.armLeft"],
  ])("that %s and %s would share throw at creation", (a, b) => {
    expect(() => setup({}, { [a]: own, [b]: own })).toThrow(
      `${a} and ${b} would both write --openpet-body-arm-left.`
    )
  })

  test.each([
    ["clip", "the clip's name and clip", "clip"],
    ["clip.progress", "the clip's progress and clip.progress", "clip-progress"],
    ["clip.size", "the clip's size and clip.size", "clip-size"],
    ["reflexBreath", "reflexBreath and reflex.breath", "reflex-breath"],
  ])(
    "that %s would share with the renderer's own throw at creation",
    (id, both, variable) => {
      expect(() => setup({}, { [id]: own })).toThrow(
        `${both} would both write --openpet-${variable}.`
      )
    }
  )
})

describe("the agent's state", () => {
  test.each([
    ["waiting", { "agent.waiting": 0.51, "agent.speaking": 0.9 }],
    ["speaking", { "agent.speaking": 0.6, "agent.working": 1 }],
    ["working", { "agent.waiting": 0.5, "agent.working": 0.7 }],
    ["thinking", { "agent.thinking": 1 }],
    ["none", { "agent.waiting": 0.5, "agent.thinking": 0.45 }],
    ["none", {}],
  ])("is %s for %j", (expected, channels) => {
    const { show, state } = setup()
    show(channels)
    expect(state()).toBe(expected)
  })

  test("is missing until the first draw, and so is every variable", () => {
    const { renderer, display, state, writes } = setup()
    renderer.render({ tick: 0, timeMs: 0, channels: {} }, [])
    display(-1)
    expect(state()).toBeNull()
    expect(writes).toEqual([])
    display(0)
    expect(state()).toBe("none")
  })
})

describe("the clip", () => {
  const read = (page: ReturnType<typeof setup>) => [
    page.read("--openpet-clip"),
    page.read("--openpet-clip-progress"),
    page.read("--openpet-clip-size"),
  ]

  test("gives its name, progress and size while it shows, then none, 0 and 1", () => {
    const page = setup()
    page.show({})
    expect(read(page)).toEqual(["none", "0", "1"])
    page.show({}, [clip("a-name-no-stylesheet-knows", tickMs, 300, 1.25)])
    expect(read(page)).toEqual([
      "openpet-a-name-no-stylesheet-knows",
      "0",
      "1.25",
    ])
    page.display(tickMs + 100)
    expect(read(page)[1]).toBe("0.3333")
    page.display(tickMs + 301)
    expect(read(page)).toEqual(["none", "0", "1"])
  })

  test("starts over when it plays twice in a row", () => {
    const page = setup()
    page.show({}, [clip("wince", 0, 100), clip("wince", 100, 100)])
    const progress = [80, 100, 120].map((playhead) => {
      page.display(playhead)
      return read(page)[1]
    })
    expect(progress).toEqual(["0.8", "0", "0.2"])
  })

  test("joins partway when it arrives late, and never shows once over", () => {
    const page = setup()
    page.show({}, [clip("relief", -30, 100)])
    expect(read(page)).toEqual(["openpet-relief", "0.3", "1"])
    const late = setup()
    late.show({}, [clip("relief", -100, 100)])
    expect(read(late)).toEqual(["none", "0", "1"])
  })
})

describe("stop", () => {
  const channels = { "reflex.breath": 0.5, "agent.working": 1 }
  const wince = clip("wince", 0, 800, 1.2)

  test.each([
    ["nothing", {}],
    ["an empty style", { style: "" }],
    [
      "its own style, spelled its own way",
      { class: "logo", style: "color:red" },
    ],
    [
      "variables and an attribute of the same names",
      {
        "data-openpet-agent": "mine",
        style:
          "--openpet-clip: fish !important; top: 1px; --openpet-reflex-breath: 3",
      },
    ],
    [
      "an empty variable of the same name",
      { style: "--openpet-clip: ; color:red" },
    ],
  ])("gives back an element that had %s", (_, attributes) => {
    const { renderer, show, attributes: now } = setup(attributes)
    show(channels, [wince])
    expect(now()).not.toEqual(attributes)
    renderer.stop()
    expect(now()).toEqual(attributes)
    renderer.stop()
    show(channels, [wince])
    expect(now()).toEqual(attributes)
  })

  test("in the middle of a draw, from a page that watches the style, writes nothing more", () => {
    const { renderer, element, show, attributes } = setup({ class: "logo" })
    const { setProperty } = element.style
    let sets = 0
    element.style.setProperty = (...declaration) => {
      setProperty(...declaration)
      if (++sets === 3) renderer.stop()
    }
    show(channels, [wince])
    expect(attributes()).toEqual({ class: "logo" })
  })

  test("before the first draw leaves the element alone", () => {
    const { renderer, attributes, writes } = setup({ style: "color:red" })
    renderer.render({ tick: 0, timeMs: 0, channels }, [])
    renderer.stop()
    expect(attributes()).toEqual({ style: "color:red" })
    expect(writes).toEqual([])
  })

  test("keeps the styles the page changed meanwhile", () => {
    const { renderer, element, show, attributes } = setup({
      style: "color:red",
    })
    show(channels, [wince])
    element.style.setProperty("color", "blue")
    renderer.stop()
    expect(attributes()).toEqual({ style: "color: blue;" })
  })
})
