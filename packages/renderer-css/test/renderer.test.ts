import {
  faceProfile,
  presentationDelayMs,
  type ChannelMeta,
  type TimedEvent,
} from "@openpet/contract"
import { describe, expect, test, vi } from "vitest"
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
    ["`all` in Chrome", false, ""],
    ["`all` in WebKit", true, ""],
    ["`all`, then a color, in Chrome", false, "blue"],
    ["`all`, then a color, in WebKit", true, "blue"],
  ])("gets nothing written twice after setting %s", (_, webkit, color) => {
    const page = setup({}, {}, fakeElement({}, webkit))
    const { element, show, read, writes } = page
    show(channels)
    element.style.setProperty("all", "unset")
    if (color) element.style.setProperty("color", color)
    show(channels)
    const written = writes.length
    show(channels)
    expect(writes).toHaveLength(written)
    expect(read("--openpet-reflex-breath")).toBe("0.5")
    element.style.setProperty("all", "initial")
    show(channels)
    expect(writes).toHaveLength(written + 1)
  })

  test.each([1, 2, 3])(
    "can stop the renderer at change %i, as its first variable moves after `all`",
    (nth) => {
      const { element, renderer, show, during, attributes } = setup()
      show(channels)
      element.style.setProperty("all", "unset")
      during(nth, renderer.stop)
      show(channels)
      expect(attributes()).toEqual({ style: "all: unset;" })
    }
  )

  test.each([
    ["Chrome", false],
    ["WebKit", true],
  ])("can't hide the creature with !important in %s", (_, webkit) => {
    const { element, show, read } = setup({}, {}, fakeElement({}, webkit))
    show(channels)
    element.style.setProperty("--openpet-agent-working", "0", "important")
    show(channels)
    expect(read("--openpet-agent-working")).toBe("1")
    const mark = element.style.getPropertyPriority("--openpet-agent-working")
    expect(mark).toBe("important")
  })

  test("keeps the !important of a variable before `all`", () => {
    const { element, show, read } = setup({
      style: "--openpet-reflex-breath: 3 !important; all: unset",
    })
    show(channels)
    expect(read("--openpet-reflex-breath")).toBe("0.5")
    const mark = element.style.getPropertyPriority("--openpet-reflex-breath")
    expect(mark).toBe("important")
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

test("an element of one DOM library plays beside the globals of another", () => {
  vi.stubGlobal(
    "MutationObserver",
    class {
      observe() {
        throw new TypeError("parameter 1 is not of type 'Node'")
      }
    }
  )
  const real = fakeElement()
  Object.assign(real.element, { nodeType: 1 })
  const page = setup({}, {}, real)
  page.show({ "reflex.breath": 0.5 })
  expect(page.read(shared["reflex.breath"])).toBe("0.5")
  page.renderer.stop()
  expect(page.attributes()).toEqual({})
  vi.unstubAllGlobals()
})

describe("stop", () => {
  type Attributes = Readonly<Record<string, string>>
  const channels = { "reflex.breath": 0.5, "agent.working": 1 }
  const wince = clip("wince", 0, 800, 1.2)
  const mine = {
    "data-openpet-agent": "mine",
    style: "--openpet-clip:fish;color:red",
  }
  const gap = { style: "margin:var(--a);margin-left:1px" }

  describe.each([
    ["Chrome", false],
    ["WebKit", true],
  ])("in %s,", (_, webkit) => {
    const given: readonly [string, Attributes][] = [
      ["nothing", {}],
      ["another attribute", { class: "logo" }],
      ["an empty style", { style: "" }],
      ["a style that declares nothing", { style: " " }],
      ["a style", { style: "color:red;top:1px" }],
      ["variables and the state", mine],
      [
        "!important variables",
        {
          style:
            "--openpet-clip: fish !important; top: 1px; --openpet-reflex-breath: 3 !important",
        },
      ],
      ["an empty variable", { style: "--openpet-clip: ; color:red" }],
      [
        "an empty !important variable",
        { style: "--openpet-clip: !important; color:red" },
      ],
      [
        "a text that holds one of the renderer's names",
        { style: '--label:"x; --openpet-reflex-breath: y"' },
      ],
      ["an !important declaration", { style: "color:red !important;top:1px" }],
      ["a shorthand with a variable", { style: "margin:var(--gap);color:red" }],
      ["a partly replaced margin", gap],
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
      ["all: initial", { style: "all:initial" }],
      [
        "an !important color before all: unset",
        {
          style: "color:blue !important;all:unset",
        },
      ],
      [
        "the state, variables before all: unset, and a partly replaced margin",
        {
          "data-openpet-agent": "mine",
          style:
            "--openpet-affect-pleasantness: 3; --openpet-clip: fish !important; --openpet-reflex-breath: ; all: unset; margin:var(--gap);margin-left:1px;",
        },
      ],
      [
        "variables before all: unset !important",
        { style: "--openpet-clip: fish; all: unset !important" },
      ],
    ]

    test.each(given)(
      "gives back the look of an element that had %s",
      (_, had) => {
        const page = fakeElement(had, webkit)
        const { renderer, show, shown } = setup({}, {}, page)
        const before = shown()
        show(channels, [wince])
        expect(shown()).not.toEqual(before)
        renderer.stop()
        expect(shown()).toEqual(before)
        renderer.stop()
        show(channels, [wince])
        expect(shown()).toEqual(before)
      }
    )

    test.each(given)(
      "in the middle of a draw, gives back the look of an element that had %s",
      (_, had) => {
        for (const draws of [0, 1]) {
          for (let nth = 1; nth <= 20; nth++) {
            const page = setup({}, {}, fakeElement(had, webkit))
            const { renderer, element, show, during, shown, writes } = page
            const before = shown()
            const names = Array.from(element.style)
            const hidden = names.filter(
              (name, i) => name.startsWith("--") && i < names.indexOf("all")
            )
            for (let i = 0; i < draws; i++) show(channels)
            // The first draw starts by taking each variable before `all` off,
            // to learn its value, and putting it back. A stop in between loses
            // that variable.
            const isOff =
              draws === 0 && nth % 2 === 1 && nth < 2 * hidden.length
            let lost: string | undefined
            during(nth, () => {
              if (isOff) lost = writes.at(-1)
              renderer.stop()
            })
            show({ "reflex.breath": 1, "agent.waiting": 1 }, [wince])
            renderer.stop()
            const style = before.style?.filter(([name]) => name !== lost)
            expect(shown(), `at change ${nth}`).toEqual(
              style ? { ...before, style } : before
            )
          }
        }
      }
    )

    test.each(given)(
      "in the middle of a draw, is the last to touch an element that had %s",
      (_, had) => {
        for (const draws of [0, 1]) {
          for (let nth = 1; nth <= 20; nth++) {
            const page = setup({}, {}, fakeElement(had, webkit))
            const { renderer, element, show, during, writes } = page
            for (let i = 0; i < draws; i++) show(channels)
            let written: number | undefined
            during(nth, () => {
              renderer.stop()
              element.setAttribute("style", "color: blue")
              written = writes.length
            })
            show({ "reflex.breath": 1, "agent.waiting": 1 }, [wince])
            expect(writes.length, `at change ${nth}`).toBe(
              written ?? writes.length
            )
          }
        }
      }
    )

    test.each([
      ["takes off the variable that a page writes once", 1, "fish"],
      ["leaves the variable that a page writes at each change", 30, "cat"],
    ])("%s in the middle", (_, times, clip) => {
      const page = fakeElement(mine, webkit)
      const { renderer, element, show, during, shown } = setup({}, {}, page)
      show(channels, [wince])
      let left = times
      const answer = () => {
        if (element.style.getPropertyValue("--openpet-clip") !== "cat") {
          left--
          element.style.setProperty("--openpet-clip", "cat")
        }
        if (left > 0) during(1, answer)
      }
      during(1, answer)
      renderer.stop()
      const style = `--openpet-clip:${clip};color:red`
      expect(shown()).toEqual(fakeElement({ ...mine, style }).shown())
    })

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
          "set a style on an element with none",
          {},
          (page) => page.style.setProperty("color", "blue"),
          { style: "color:blue" },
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
          "gave an empty style to an element with none, which goes",
          {},
          (page) => page.setAttribute("style", ""),
          {},
        ],
        [
          "added a style and took it back",
          {},
          (page) => {
            page.style.setProperty("color", "red")
            page.style.removeProperty("color")
          },
          {},
        ],
        [
          "removed one of the renderer's variables",
          {},
          (page) => page.style.removeProperty("--openpet-clip"),
          {},
        ],
        [
          "emptied `all`, which Chrome doesn't write out",
          { ...mine, style: `${mine.style};${gap.style}` },
          (page) => page.style.setProperty("all", ""),
          { ...mine, style: "--openpet-clip:fish" },
        ],
        [
          "removed `all`",
          { style: "all:unset;color:red" },
          (page) => page.style.removeProperty("all"),
          { style: "" },
        ],
        [
          "set `all`",
          mine,
          (page) => page.style.setProperty("all", "unset"),
          { ...mine, style: "all:unset;--openpet-clip:fish" },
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
          "gave an element with no style one it saved during the run",
          {},
          (page) =>
            page.setAttribute(
              "style",
              "--openpet-clip: none; --openpet-agent-waiting: 1;"
            ),
          {},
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
          "made its own variable under a name of the renderer's !important",
          mine,
          (page) =>
            page.style.setProperty("--openpet-clip", "fish", "important"),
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
      ])("keeps that the page %s", (_, before, act, after) => {
        const alone = setup({}, {}, fakeElement(before, webkit))
        alone.show(channels, [wince])
        const last = countChanges(alone, alone.renderer.stop)
        const page = setup({}, {}, fakeElement(before, webkit))
        let acts = 0
        const once = () => {
          acts++
          act(page.element)
        }
        run(page, once, last)
        expect(acts).toBe(1)
        // A page that removes the style it had can end with an empty one.
        const allowed =
          "style" in before ? [after, { style: "", ...after }] : [after]
        expect(allowed.map((one) => fakeElement(one).shown())).toContainEqual(
          page.shown()
        )
      })
    })
  })

  test.each<[string, Attributes, (page: Page) => void, string]>([
    ["did nothing", { style: "color:red" }, () => {}, "color:red"],
    ["did nothing to a partly replaced margin", gap, () => {}, gap.style],
    [
      "set a color",
      gap,
      (page) => page.style.setProperty("color", "blue"),
      `${gap.style};color:blue`,
    ],
  ])(
    "keeps the look when the page %s, and its policy refuses style attributes",
    (_, given, act, style) => {
      const { renderer, show, element, shown } = setup(given)
      show(channels)
      act(element)
      // What Firefox does with a text that the policy refuses.
      const { setAttribute } = element
      element.setAttribute = (name) => setAttribute(name, "")
      renderer.stop()
      expect(shown()).toEqual(fakeElement({ style }).shown())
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

  test("counts what the page does before the first draw as its own", () => {
    const { renderer, element, show, shown } = setup({ style: "top:1px" })
    element.setAttribute("style", mine.style)
    element.setAttribute("data-openpet-agent", "mine")
    show(channels)
    renderer.stop()
    expect(shown()).toEqual(fakeElement(mine).shown())
  })

  test("gives back an empty variable of a channel whose name CSS escapes", () => {
    const given = { style: "--openpet-my\\ own: ;color:red" }
    const { renderer, show, shown } = setup(given, { "my own": own })
    const before = shown()
    show(channels)
    renderer.stop()
    expect(shown()).toEqual(before)
  })

  test.each(["(a", "[a", "{a", '"a'])(
    "gives back %j, which the text of a style can't hold",
    (value) => {
      for (let nth = 0; nth <= 20; nth++) {
        const { element, renderer, show, during, shown } = setup()
        element.style.setProperty("--openpet-clip", value, "important")
        element.style.setProperty("--openpet-reflex-breath", "3")
        element.style.setProperty("all", "unset")
        const before = shown()
        if (nth) during(nth, renderer.stop)
        show(channels)
        if (!nth) expect(shown()).not.toEqual(before)
        renderer.stop()
        // A stop while one of them is off, to be read, loses that one.
        const lost = { 1: "--openpet-clip", 3: "--openpet-reflex-breath" }[nth]
        const style = before.style?.filter(([name]) => name !== lost)
        expect(shown(), `at change ${nth}`).toEqual({ style })
      }
    }
  )

  test("gives back a variable before `all` whose removal tells nothing", () => {
    const { element, renderer, show, shown } = setup({
      style: "--openpet-clip: fish; all: unset",
    })
    const before = shown()
    // happy-dom hides nothing, and returns nothing.
    const { getPropertyValue, removeProperty } = element.style
    let own = "fish"
    Object.assign(element.style, {
      getPropertyValue: (name: string) =>
        (name === "--openpet-clip" && own) || getPropertyValue(name),
      removeProperty(name: string) {
        if (name === "--openpet-clip") own = ""
        removeProperty(name)
      },
    })
    show(channels)
    renderer.stop()
    expect(shown()).toEqual(before)
  })

  test("gives the next renderer the page's own style", () => {
    const first = setup(mine)
    const before = first.shown()
    first.show(channels)
    first.renderer.stop()
    const next = setup({}, {}, first)
    next.show(channels, [wince])
    next.renderer.stop()
    expect(next.shown()).toEqual(before)
  })

  test("asks for no more frames", () => {
    const requestFrame = vi.fn<(draw: () => void) => void>()
    const { element } = fakeElement()
    const renderer = createCssRenderer({ element, now: () => 0, requestFrame })
    renderer.render({ tick: 0, timeMs: 0, channels }, [])
    renderer.stop()
    requestFrame.mock.calls[0]![0]()
    renderer.render({ tick: 1, timeMs: tickMs, channels }, [])
    expect(requestFrame).toHaveBeenCalledOnce()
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

  /** Counts the changes that a page sees when it watches its style. */
  function countChanges({ during }: ReturnType<typeof setup>, act: () => void) {
    let changes = 0
    const count = () => {
      changes++
      during(1, count)
    }
    during(1, count)
    act()
    during(Infinity, () => {})
    return changes
  }

  test("changes only what it must", () => {
    const page = setup()
    // The thirteen variables and the state.
    expect(countChanges(page, () => page.show(channels))).toBe(14)
    // And the empty style.
    expect(countChanges(page, page.renderer.stop)).toBe(15)
  })
})
