import {
  faceProfile,
  presentationDelayMs,
  type ChannelMeta,
  type TimedEvent,
} from "@openpet/contract"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { createCssRenderer } from "../src/index.ts"
import { fakeElement, FakeObserver, observersOf } from "./fake-element.ts"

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

test("an element whose style isn't tied to its attributes keeps every variable", () => {
  const page = fakeElement({ style: "color:red" })
  const { getAttribute, setAttribute, removeAttribute } = fakeElement().element
  const element = {
    ...page.element,
    getAttribute,
    setAttribute,
    removeAttribute,
  }
  const { show, read, renderer } = setup({}, {}, { ...page, element })
  const names = [...Object.values(shared), "--openpet-clip"]
  for (const breath of [0.2, 0.4]) {
    show({ "reflex.breath": breath })
    expect(names.map(read)).not.toContain("")
    expect(read("--openpet-reflex-breath")).toBe(String(breath))
  }
  renderer.stop()
  expect(element.style.cssText).toBe("color: red;")
})

describe("stop", () => {
  const channels = { "reflex.breath": 0.5, "agent.working": 1 }
  const wince = clip("wince", 0, 800, 1.2)

  beforeEach(() => void vi.stubGlobal("MutationObserver", FakeObserver))
  afterEach(() => void vi.unstubAllGlobals())

  describe.each([
    ["in a page", true],
    ["in Node, which has no observer", false],
  ])("%s,", (_, hasObserver) => {
    beforeEach(() => {
      if (!hasObserver) vi.unstubAllGlobals()
    })

    test.each<[string, Readonly<Record<string, string>>]>([
      ["nothing", {}],
      ["an empty style", { style: "" }],
      ["a style that declares nothing", { style: " " }],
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
      ["all: initial", { style: "all:initial" }],
      [
        "all: unset after variables of the same names",
        {
          style:
            "--openpet-clip: fish !important; --openpet-reflex-breath: ; all: unset; color: red;",
        },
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
      [
        "an element with variables before all: unset",
        {
          style:
            "--openpet-affect-pleasantness: 3; --openpet-affect-energy: 1; --openpet-clip: fish; all: unset;",
        },
      ],
    ])(
      "in the middle of a draw, from a page that watches the style of %s, writes nothing more",
      (_, given) => {
        for (const nth of [1, 2, 3, 4]) {
          const { renderer, show, during, attributes } = setup(given)
          during(nth, renderer.stop)
          show(channels, [wince])
          expect(attributes()).toEqual(given)
        }
      }
    )

    test("gives back an element that had an empty variable for a channel whose name CSS escapes", () => {
      const given = { style: "--openpet-my\\ own: ;color:red" }
      const { renderer, show, attributes } = setup(given, { "my own": own })
      show(channels)
      renderer.stop()
      expect(attributes()).toEqual(given)
    })
  })

  const script = "--tint: red; width: 200px;"
  const important = "--openpet-clip: fish !important; width: 200px;"
  test.each<[string, string, (page: Page) => void, string]>([
    ["a script set", script, () => {}, script],
    ["a script set, !important", important, () => {}, important],
    [
      "a script set and then put in another order",
      script,
      (page) => {
        page.style.removeProperty("--tint")
        page.style.setProperty("--tint", "red")
      },
      "width: 200px; --tint: red;",
    ],
    [
      "came before the policy",
      "color:red;width:200px",
      () => {},
      "color: red; width: 200px;",
    ],
  ])(
    "keeps a style that %s, when the page's policy refuses style attributes",
    (_, given, act, style) => {
      const { renderer, show, element, attributes } = setup({ style: given })
      show(channels)
      act(element)
      // What Firefox does with a text that the policy refuses.
      const { setAttribute } = element
      element.setAttribute = (name) => setAttribute(name, "")
      renderer.stop()
      expect(attributes()).toEqual({ style })
    }
  )

  test.each(["color:red", ""])(
    "before the first draw leaves an element with the style %j alone",
    (style) => {
      const given = { style, "data-openpet-agent": "mine" }
      const { renderer, attributes, writes } = setup(given)
      renderer.render({ tick: 0, timeMs: 0, channels }, [])
      renderer.stop()
      expect(attributes()).toEqual(given)
      expect(writes).toEqual([])
    }
  )

  test("counts a change that the page makes before the first draw as its first style", () => {
    const { renderer, element, show, attributes } = setup({ style: "top:1px" })
    element.setAttribute("style", "color:red")
    show(channels)
    renderer.stop()
    expect(attributes()).toEqual({ style: "color:red" })
  })

  test("keeps a change that the browser told about before a later draw", async () => {
    const { renderer, element, show, attributes } = setup({
      style: "color:red",
    })
    show(channels)
    element.style.setProperty("color", "blue")
    await Promise.resolve()
    show(channels)
    renderer.stop()
    expect(attributes()).toEqual({ style: "color: blue;" })
  })

  test("keeps the page's change after a clip name that the browser trims", () => {
    const { renderer, element, show, attributes } = setup({
      style: "color:red",
    })
    show(channels, [clip("wince ", 0, 800)])
    show(channels)
    element.style.setProperty("color", "blue")
    renderer.stop()
    expect(attributes()).toEqual({ style: "color: blue;" })
  })

  test("listens to the element from the first draw until stop()", () => {
    const { renderer, element, show } = setup()
    expect(observersOf(element)).toBe(0)
    show(channels)
    expect(observersOf(element)).toBe(1)
    renderer.stop()
    expect(observersOf(element)).toBe(0)
  })

  test.each<Attributes>([{}, { style: "" }, { style: "color:red" }])(
    "gives a fake element back %j, whatever the test did to its style",
    (given) => {
      const page = fakeElement(given)
      Reflect.deleteProperty(page.element, "nodeType")
      const { renderer, element, show, attributes } = setup({}, {}, page)
      show(channels)
      element.style.setProperty("color", "blue")
      renderer.stop()
      expect(attributes()).toEqual(given)
    }
  )

  test("gives the next renderer the page's own style", () => {
    const given = { style: "--openpet-clip:fish;color:red" }
    const first = setup(given)
    first.show(channels)
    first.renderer.stop()
    const next = setup({}, {}, first)
    next.show(channels, [wince])
    next.renderer.stop()
    expect(next.attributes()).toEqual(given)
  })

  test("keeps a change that the page makes at any change of stop(), beside all", () => {
    const given = { style: "--openpet-clip:fish;all:unset;color:red" }
    const alone = setup(given)
    alone.show(channels)
    const changes = changesOf(alone)
    for (let nth = 1; nth <= changes; nth++) {
      const { renderer, element, show, during } = setup(given)
      show(channels)
      during(nth, () => element.style.setProperty("color", "blue"))
      renderer.stop()
      expect(element.style.getPropertyValue("color")).toBe("blue")
      expect(element.style.getPropertyValue("--openpet-clip")).not.toBe("none")
    }
  })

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

  /** Stops the renderer, and counts what a page that watches the style sees. */
  function changesOf({ renderer, during }: ReturnType<typeof setup>) {
    let changes = 0
    const count = () => {
      changes++
      during(1, count)
    }
    during(1, count)
    renderer.stop()
    during(Infinity, () => {})
    return changes
  }

  type Attributes = Readonly<Record<string, string>>
  const mine = {
    "data-openpet-agent": "mine",
    style: "--openpet-clip:fish;color:red",
  }
  const gap = { style: "margin:var(--a);margin-left:1px" }

  describe.each([
    ["Chrome", false],
    ["WebKit", true],
  ])("in %s, from a page that acts", (_, webkit) => {
    type Moment = (
      page: ReturnType<typeof setup>,
      act: () => void,
      last: number
    ) => void
    describe.each<[string, Moment]>([
      [
        "before a draw",
        ({ renderer, show }, act) => {
          show(channels, [wince])
          act()
          show(channels)
          renderer.stop()
        },
      ],
      [
        "after the last draw",
        ({ renderer, show }, act) => {
          show(channels, [wince])
          act()
          renderer.stop()
        },
      ],
      ...[1, 5, 13].flatMap((nth): [string, Moment][] => [
        [
          `at change ${nth} of the first draw`,
          ({ renderer, show, during }, act) => {
            during(nth, act)
            show(channels, [wince])
            renderer.stop()
          },
        ],
        [
          `at change ${nth} of stop()`,
          ({ renderer, show, during }, act) => {
            show(channels, [wince])
            during(nth, act)
            renderer.stop()
          },
        ],
      ]),
      [
        "at the last change of stop()",
        ({ renderer, show, during }, act, last) => {
          show(channels, [wince])
          during(last, act)
          renderer.stop()
        },
      ],
      [
        "at change 2 of a later draw",
        ({ renderer, show, during }, act) => {
          show(channels)
          during(2, act)
          show({ "affect.energy": 0.2, "reflex.breath": 0.6, "attention.x": 1 })
          renderer.stop()
        },
      ],
    ])("%s,", (_, run) => {
      test.each<[string, Attributes, (page: Page) => void, Attributes]>([
        [
          "set a style of its own",
          mine,
          (page) => page.style.setProperty("color", "blue"),
          { ...mine, style: "--openpet-clip:fish;color:blue" },
        ],
        [
          "removed a style of its own",
          { style: "color:red" },
          (page) => page.style.removeProperty("color"),
          { style: "" },
        ],
        [
          "moved a style of its own, which can change what shows",
          { style: "margin-left:1px;margin-inline-start:2px" },
          (page) => {
            page.style.removeProperty("margin-left")
            page.style.setProperty("margin-left", "1px")
          },
          { style: "margin-inline-start:2px;margin-left:1px" },
        ],
        [
          "changed a style beside all: initial",
          { style: "all:initial;--openpet-clip:fish;color:red" },
          (page) => page.style.setProperty("color", "blue"),
          { style: "all:initial;--openpet-clip:fish;color:blue" },
        ],
        [
          "changed a style beside variables of its own before all: unset",
          {
            style:
              "--openpet-clip:fish !important;--openpet-reflex-breath: ;all:unset;color:red",
          },
          (page) => page.style.setProperty("color", "blue"),
          {
            style:
              "all:unset;color:blue;--openpet-clip:fish !important;--openpet-reflex-breath: ",
          },
        ],
        [
          "changed a style before all: initial, which Chrome's text leaves out",
          { style: "color:red;all:initial" },
          (page) => page.style.setProperty("color", "blue", "important"),
          { style: "color:blue !important;all:initial" },
        ],
        [
          "changed a style before all: initial that stays !important",
          { style: "color:red !important;all:initial" },
          (page) => page.style.setProperty("color", "blue", "important"),
          { style: "color:blue !important;all:initial" },
        ],
        [
          "changed only the variable of a partly replaced shorthand",
          gap,
          (page) => {
            page.style.setProperty("margin", "var(--b)")
            page.style.setProperty("margin-left", "1px")
          },
          { style: "margin:var(--b);margin-left:1px" },
        ],
        [
          "changed the variable of a shorthand",
          { style: "margin:var(--a)" },
          (page) => page.style.setProperty("margin", "var(--b)"),
          { style: "margin:var(--b)" },
        ],
        [
          "replaced its whole style",
          mine,
          (page) => page.setAttribute("style", "color:blue"),
          { ...mine, style: "color:blue;--openpet-clip:fish" },
        ],
        [
          "replaced its whole style, a partly replaced shorthand",
          gap,
          (page) =>
            page.setAttribute("style", "margin:var(--b);margin-left:1px"),
          { style: "margin:var(--b);margin-left:1px" },
        ],
        [
          "added a partly replaced shorthand to the text of its style",
          gap,
          (page) => {
            const text = page.getAttribute("style") ?? ""
            page.setAttribute(
              "style",
              `${text};margin:var(--b);margin-left:1px`
            )
          },
          { style: "margin:var(--b);margin-left:1px" },
        ],
        [
          "removed its style",
          { style: "color:red" },
          (page) => page.removeAttribute("style"),
          {},
        ],
        [
          "removed the style it never had",
          {},
          (page) => page.removeAttribute("style"),
          {},
        ],
        [
          "removed its empty style",
          { style: "" },
          (page) => page.removeAttribute("style"),
          {},
        ],
        [
          "emptied its style",
          { style: "color:red" },
          (page) => page.setAttribute("style", ""),
          { style: "" },
        ],
        [
          "put back a style it saved during the run",
          mine,
          (page) =>
            page.setAttribute(
              "style",
              "--openpet-clip: none; color: red; --openpet-reflex-breath: 0.1; --openpet-affect-pleasantness: 0;"
            ),
          mine,
        ],
        [
          "set variables under the renderer's names",
          mine,
          (page) => {
            page.style.setProperty("--openpet-clip", "cat", "important")
            page.style.setProperty("--openpet-reflex-breath", " ")
            page.style.setProperty("--openpet-agent-working", "3", "important")
          },
          mine,
        ],
        [
          "removed its own variable under a name of the renderer's",
          mine,
          (page) => page.style.removeProperty("--openpet-clip"),
          mine,
        ],
        [
          "set the state",
          mine,
          (page) => page.setAttribute("data-openpet-agent", "yours"),
          mine,
        ],
        [
          "removed the state",
          mine,
          (page) => page.removeAttribute("data-openpet-agent"),
          mine,
        ],
      ])("and %s", (_, before, act, after) => {
        const alone = setup({}, {}, fakeElement(before, webkit))
        alone.show(channels, [wince])
        const last = changesOf(alone)
        const page = setup({}, {}, fakeElement(before, webkit))
        let acts = 0
        const once = () => {
          acts++
          act(page.element)
        }
        run(page, once, last)
        expect(acts).toBe(1)
        // A page that removes its style can end with an empty one.
        const allowed = [after, { style: "", ...after }]
        expect(allowed.map((one) => fakeElement(one).shown())).toContainEqual(
          page.shown()
        )
      })
    })
  })

  test.each([0, 1])(
    "keeps the empty style that a page gives, with %i draws after it",
    (draws) => {
      const { renderer, element, show, attributes } = setup()
      show(channels)
      element.setAttribute("style", "")
      for (let i = 0; i < draws; i++) show(channels)
      renderer.stop()
      expect(attributes()).toEqual({ style: "" })
    }
  )

  test("changes only what it must", () => {
    const page = setup()
    page.show(channels)
    // The thirteen variables, the empty style and the state.
    expect(changesOf(page)).toBe(15)
  })
})
