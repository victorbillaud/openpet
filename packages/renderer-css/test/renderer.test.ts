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
  channels: Readonly<Record<string, ChannelMeta>> = {},
  page = fakeElement(attributes)
) {
  let time = 0
  let pending: (() => void)[] = []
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

type Page = ReturnType<typeof setup>["element"]

describe("a page that changes what the renderer wrote", () => {
  const channels = { "reflex.breath": 0.5, "agent.working": 1 }

  test.each<[string, (page: Page) => void]>([
    ["its style", (page) => page.setAttribute("style", "color: blue")],
    ["its style attribute", (page) => page.removeAttribute("style")],
    [
      "one variable",
      (page) => page.style.removeProperty("--openpet-agent-working"),
    ],
    ["the state", (page) => page.removeAttribute("data-openpet-agent")],
    ["the state's name", (page) => page.setAttribute("data-openpet-agent", "")],
  ])("gets it all back at the next draw after replacing %s", (_, change) => {
    const { element, show, state, read } = setup()
    show(channels)
    const variables = Object.values(shared).concat("--openpet-clip")
    const before = variables.map(read)
    change(element)
    show(channels)
    expect(variables.map(read)).toEqual(before)
    expect(state()).toBe("working")
  })

  test("gets back only what is missing", () => {
    const { element, show, writes } = setup()
    show(channels)
    element.style.removeProperty("--openpet-agent-working")
    const first = writes.length
    show(channels)
    expect(writes.slice(first)).toEqual(["--openpet-agent-working"])
  })

  test.each([
    ["Chrome", false],
    ["WebKit", true],
  ])("can't hide the creature with !important in %s", (_, webkit) => {
    const { element, show, read } = setup({}, {}, fakeElement({}, webkit))
    show(channels)
    element.style.setProperty("--openpet-agent-working", "0", "important")
    show(channels)
    expect(read("--openpet-agent-working")).toBe("1")
  })
})

describe("stop", () => {
  const channels = { "reflex.breath": 0.5, "agent.working": 1 }
  const wince = clip("wince", 0, 800, 1.2)
  const given = {
    "data-openpet-agent": "mine",
    style: "--openpet-clip:fish;color:red",
  }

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
    [
      "a text that holds one of the renderer's names",
      { style: '--label:"x; --openpet-reflex-breath: y"' },
    ],
    ["an !important declaration", { style: "color:red !important;top:1px" }],
    ["a shorthand with a variable", { style: "margin:var(--gap);color:red" }],
    [
      "a partly replaced margin",
      { style: "margin:var(--gap);margin-left:1px" },
    ],
    [
      "a partly replaced padding",
      { style: "padding:var(--gap) !important;padding-top:1px !important" },
    ],
    [
      "a partly replaced border",
      { style: "border:var(--line);border-left-width:2px" },
    ],
    [
      "a partly replaced font",
      { style: "font:var(--type);font-size:3px;color:red" },
    ],
    [
      "a variable of the first name that a draw writes",
      { style: "color:red;--openpet-affect-pleasantness:3" },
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

  test.each([
    ["a bare element", { class: "logo" }],
    [
      "an element with !important variables",
      {
        style:
          "--openpet-affect-energy: 1 !important; --openpet-agent-waiting: 1 !important;",
      },
    ],
  ])(
    "in the middle of a draw, from a page that watches the style of %s, writes nothing more",
    (_, given) => {
      for (const last of [1, 2, 3, 4]) {
        const { renderer, element, show, attributes } = setup(given)
        const { setProperty } = element.style
        let sets = 0
        element.style.setProperty = (...declaration) => {
          setProperty(...declaration)
          if (++sets === last) renderer.stop()
        }
        show(channels, [wince])
        expect(attributes()).toEqual(given)
      }
    }
  )

  test.each([1, 3])(
    "leaves no style on a page that removes it as soon as it sees set %i of a draw",
    (last) => {
      const { renderer, element, show, attributes } = setup({
        style: "color:red",
      })
      const { setProperty } = element.style
      let sets = 0
      element.style.setProperty = (...declaration) => {
        setProperty(...declaration)
        if (++sets !== last || element.getAttribute("style") === null) return
        element.removeAttribute("style")
      }
      show(channels, [wince])
      renderer.stop()
      expect(attributes()).toEqual({})
    }
  )

  test("gives back an element that had an empty variable for a channel whose name CSS escapes", () => {
    const given = { style: "--openpet-my\\ own: ;color:red" }
    const { renderer, show, attributes } = setup(given, { "my own": own })
    show(channels)
    renderer.stop()
    expect(attributes()).toEqual(given)
  })

  test("keeps what a page declares when its policy refuses style attributes", () => {
    const page = fakeElement({ style: "--tint: red; width: 200px;" })
    const { renderer, show, element, attributes } = setup({}, {}, page)
    show(channels)
    element.style.removeProperty("--tint")
    element.style.setProperty("--tint", "red")
    // What Firefox does with a text that the policy refuses.
    const { setAttribute } = element
    element.setAttribute = (name) => setAttribute(name, "")
    renderer.stop()
    expect(attributes()).toEqual({ style: "width: 200px; --tint: red;" })
  })

  test.each([1, 5])(
    "gives back what it found, not what the page writes at set %i of the first draw",
    (last) => {
      const { renderer, element, show, attributes } = setup(given)
      const { setProperty } = element.style
      let sets = 0
      element.style.setProperty = (...declaration) => {
        setProperty(...declaration)
        if (++sets !== last) return
        setProperty("--openpet-clip", "cat")
        element.setAttribute("data-openpet-agent", "waiting")
      }
      show(channels, [wince])
      renderer.stop()
      expect(attributes()).toEqual(given)
    }
  )

  test.each([1, 5, 13])(
    "keeps the style that the page gives at set %i of a draw",
    (last) => {
      const { renderer, element, show, attributes } = setup({
        style: "margin:var(--a);margin-left:1px",
      })
      const { setProperty } = element.style
      let sets = 0
      element.style.setProperty = (...declaration) => {
        setProperty(...declaration)
        if (++sets !== last) return
        element.setAttribute("style", "margin:var(--b);margin-left:1px")
      }
      show(channels, [wince])
      renderer.stop()
      expect(attributes()).toEqual({ style: "margin:var(--b);margin-left:1px" })
    }
  )

  test("writes nothing over a style that the page gives in a draw with the value just written", () => {
    const { renderer, element, show, attributes, writes } = setup()
    const { setProperty } = element.style
    element.style.setProperty = (...declaration) => {
      element.style.setProperty = setProperty
      setProperty(...declaration)
      element.setAttribute(
        "style",
        "margin:var(--b);margin-left:1px;--openpet-affect-pleasantness:0"
      )
    }
    show({ ...channels, "affect.pleasantness": 0 })
    expect(writes.filter((name) => name === "style")).toHaveLength(1)
    renderer.stop()
    expect(attributes()).toEqual({
      style: "margin-top: ; margin-right: ; margin-bottom: ; margin-left: 1px;",
    })
  })

  test.each(["color:red", ""])(
    "before the first draw leaves an element with the style %j alone",
    (style) => {
      const { renderer, attributes, writes } = setup({ style })
      renderer.render({ tick: 0, timeMs: 0, channels }, [])
      renderer.stop()
      expect(attributes()).toEqual({ style })
      expect(writes).toEqual([])
    }
  )

  test("a second time leaves the next renderer's creature alone", () => {
    const first = setup()
    first.show(channels)
    first.renderer.stop()
    const next = setup({}, {}, first)
    next.show(channels)
    const shown = next.attributes()
    first.renderer.stop()
    expect(next.attributes()).toEqual(shown)
  })

  type Attributes = Readonly<Record<string, string>>
  describe.each<
    [string, (page: Page) => void, after: Attributes, before?: Attributes]
  >([
    [
      "set another style",
      (page) => page.style.setProperty("color", "blue"),
      { ...given, style: "--openpet-clip: fish; color: blue;" },
    ],
    [
      "moved a declaration of its own, which can change what shows",
      (page) => {
        page.style.removeProperty("margin-left")
        page.style.setProperty("margin-left", "1px")
      },
      { style: "margin-inline-start: 2px; margin-left: 1px;" },
      { style: "margin-left:1px;margin-inline-start:2px" },
    ],
    [
      "changed a space inside a text",
      (page) => page.style.setProperty("--label", '"a; b"'),
      { style: '--label: "a; b";' },
      { style: '--label:"a;b"' },
    ],
    [
      "swapped the parts of a text",
      (page) => page.style.setProperty("--label", '"x; or --c; --b;"'),
      { style: '--label: "x; or --c; --b;";' },
      { style: '--label:"x; --b; or --c;"' },
    ],
    [
      "changed a space inside brackets",
      (page) => page.style.setProperty("--parts", "{a; --b} [c;d]"),
      { style: "--parts: {a; --b} [c;d];" },
      { style: "--parts:{a;--b} [c;d]" },
    ],
    [
      "changed the variable of a shorthand",
      (page) => page.style.setProperty("margin", "var(--b)"),
      { style: "margin: var(--b);" },
      { style: "margin:var(--a)" },
    ],
    [
      "replaced its whole style, with another variable in a partly replaced shorthand",
      (page) => page.setAttribute("style", "margin:var(--b);margin-left:1px"),
      { style: "margin:var(--b);margin-left:1px" },
      { style: "margin:var(--a);margin-left:1px" },
    ],
    [
      "made a declaration of its own !important",
      (page) => page.style.setProperty("color", "red", "important"),
      { style: "color: red !important;" },
      { style: "color:red" },
    ],
    [
      "took !important away from a declaration of its own",
      (page) => page.style.setProperty("color", "red"),
      { style: "color: red;" },
      { style: "color:red !important" },
    ],
    [
      "replaced its whole style, spelled its own way",
      (page) => page.setAttribute("style", "color:blue"),
      { ...given, style: "color:blue" },
    ],
    [
      "removed its style",
      (page) => page.removeAttribute("style"),
      { "data-openpet-agent": "mine" },
    ],
    [
      "removed the style it never had",
      (page) => page.removeAttribute("style"),
      {},
      {},
    ],
    [
      "removed its empty style",
      (page) => page.removeAttribute("style"),
      {},
      { style: "" },
    ],
    [
      "emptied the style it never had",
      (page) => page.setAttribute("style", ""),
      { style: "" },
      {},
    ],
    [
      "set a variable of the same name",
      (page) => page.style.setProperty("--openpet-clip", "cat", "important"),
      given,
    ],
    [
      "set a variable of the same name, ahead of one of its own,",
      (page) => page.style.setProperty("--openpet-clip", "cat", "important"),
      { style: "--openpet-clip:fish;--mine:1" },
      { style: "--openpet-clip:fish;--mine:1" },
    ],
    [
      "emptied a variable of the same name",
      (page) => page.style.setProperty("--openpet-clip", " "),
      given,
    ],
    [
      "set an empty variable it didn't have",
      (page) => page.style.setProperty("--openpet-reflex-breath", " "),
      given,
    ],
    [
      "set a variable it didn't have",
      (page) => page.style.setProperty("--openpet-reflex-breath", "0.25"),
      given,
    ],
    [
      "put back a style it saved during the run",
      (page) =>
        page.setAttribute(
          "style",
          "--openpet-clip: none; color: red; --openpet-reflex-breath: 0.1;"
        ),
      given,
    ],
    [
      "removed its own variable",
      (page) => page.style.removeProperty("--openpet-clip"),
      { ...given, style: "color: red;" },
    ],
    [
      "set the state",
      (page) => page.setAttribute("data-openpet-agent", "yours"),
      given,
    ],
    [
      "removed the state",
      (page) => page.removeAttribute("data-openpet-agent"),
      { style: given.style },
    ],
  ])(
    "gives back an element whose page %s meanwhile,",
    (_, change, after, before = given) => {
      describe.each([
        ["Chrome", false],
        ["WebKit", true],
      ])("in %s,", (_, webkit) => {
        test.each([
          ["with no draw since", 0, 1],
          ["written over by later draws", 2, 1],
          ["and again after later draws", 2, 2],
        ])("%s", (_, draws, times) => {
          const page = fakeElement(before, webkit)
          const { renderer, element, show, attributes } = setup({}, {}, page)
          show(channels, [wince])
          change(element)
          for (let i = 0; i < draws; i++) show(channels)
          if (times > 1) change(element)
          renderer.stop()
          expect(attributes()).toEqual(after)
        })
      })
    }
  )
})
