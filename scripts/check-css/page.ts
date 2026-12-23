import type { LifecyclePort } from "@openpet/agent-kit"
import { presentationDelayMs, type TimedEvent } from "@openpet/contract"
import { createCssRenderer } from "@openpet/renderer-css"
import { creature } from "../../examples/starter/creature.ts"

const lengths = Object.fromEntries(
  Object.entries(creature.clips!).map(([name, clip]) => [name, clip.lengthMs!])
)
const reactions = Object.keys(lengths)

/** Each is 60 px tall and stands on y = 100, away from its drawing's middle. */
const shapes = {
  path: `<svg width="120" height="120" viewBox="0 0 120 120"><path class="pet" d="M50 40C80 40 80 100 50 100C20 100 20 40 50 40Z"/></svg>`,
  parts: `<svg width="120" height="120" viewBox="0 0 120 120"><g class="pet"><path d="M47 70H53V100H47Z"/><circle cx="50" cy="60" r="20"/></g></svg>`,
  html: `<button is="watching-button" class="pet">Ask</button>`,
}
type Shape = keyof typeof shapes
const shapeNames = Object.keys(shapes) as Shape[]

/** Calls `onChange` inside each change of its style. */
class WatchingButton extends HTMLButtonElement {
  static observedAttributes = ["style"]
  onChange: (() => void) | undefined
  attributeChangedCallback() {
    this.onChange?.()
  }
}
customElements.define("watching-button", WatchingButton, { extends: "button" })

const layout = `
  body { margin: 0; background: white; font: 11px system-ui; }
  svg, button { position: absolute; left: 0; top: 0; }
  button {
    left: 20px;
    top: 40px;
    width: 60px;
    height: 60px;
    border: 0;
    padding: 4px 6px 24px;
    background: black;
    color: white;
  }
`
const declarations =
  "scale: 1.3; rotate: 20deg; translate: 5px 6px; transform: skewX(10deg);"
const builder = `
  .unlayered { ${declarations} }
  .still { animation: none; }
  @layer utilities { .layered { ${declarations} } }
`

/** Parts that carry the class names of the builder skill's examples. */
const flower = `
  <path class="leaf" d="M40 90L30 60H50Z"/>
  <path class="petal" d="M60 90L50 60H70Z"/>
  <path class="bud" d="M80 90L70 60H90Z"/>
`
/** Motion of a builder's own, with rules that outweigh the skill's `.paused *`. */
const bud = `
  .flower .bud {
    animation: 1s linear paused both lean;
    animation-delay: calc((1 + var(--openpet-reflex-breath)) * -0.5s);
  }
  .flower::before, .flower::after, .flower .bud::before, .flower .bud::after {
    content: "";
    animation: 1s linear infinite lean;
  }
`

/** The smallest move a person could see, and the most that rounding explains, in px. */
const visible = 0.5
const noise = 0.05

const breaths = [-1, -0.5, 0, 0.5, 1]

type Lines = Readonly<Record<string, number>>
interface Clip {
  readonly name: string
  readonly progress: number
  readonly size?: number
}

function styled(...sheets: string[]) {
  document.head.replaceChildren(
    ...sheets.map((css) => {
      const style = document.createElement("style")
      style.textContent = css
      return style
    })
  )
}

/** How an element shows, with its variables, however its style is spelled. */
function lookOf(element: Element & ElementCSSInlineStyle) {
  const computed = getComputedStyle(element)
  const variables = Array.from(element.style).filter((n) => n.startsWith("--"))
  return JSON.stringify([
    element.getAttribute("data-openpet-agent"),
    element.hasAttribute("style"),
    ...[...computed, ...variables.sort()].map(
      (name) => `${name}:${computed.getPropertyValue(name).trim()}`
    ),
  ])
}

/** The real renderer on a fresh shape, on a clock that only `pose` moves. */
function mount(
  shape: Shape,
  prepare: (element: HTMLElement | SVGElement) => void = () => {},
  stage: Element = document.body
) {
  stage.innerHTML = shapes[shape]
  const element = stage.querySelector<HTMLElement | SVGElement>(".pet")!
  prepare(element)
  const original = element.outerHTML
  const originalLook = lookOf(element)
  const bare = boxOf(element)
  let time = 0
  let tick = 0
  let pending: (() => void)[] = []
  const { render, stop } = createCssRenderer({
    element,
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  /** Shows a frame, and a clip partway, long after the last ones. */
  function pose(channels: Lines = {}, clip?: Clip) {
    time += 10_000
    const events: TimedEvent[] = []
    if (clip) {
      const { name, progress, size = 1 } = clip
      const lengthMs = lengths[name] ?? 1000
      events.push({
        kind: "clip",
        id: String(tick),
        timeMs: time - progress * lengthMs,
        payload: { name, size, lengthMs },
      })
    }
    render({ tick: tick++, timeMs: time, channels }, events)
    time += presentationDelayMs
    const due = pending
    pending = []
    for (const draw of due) draw()
    return boxOf(element)
  }
  /** What `stop()` left, when it isn't the element as it was. */
  const leftovers = () =>
    lookOf(element) === originalLook
      ? undefined
      : `${element.outerHTML}, not ${original}`
  return { element, original, bare, pose, stop, leftovers }
}

function boxOf(element: Element) {
  const { left, right, top, bottom } = element.getBoundingClientRect()
  return { left, right, top, bottom }
}
type Box = ReturnType<typeof boxOf>

/** How far the edge that moved most is from where it was. */
const between = (a: Box, b: Box) =>
  Math.max(
    ...(["left", "right", "top", "bottom"] as const).map((edge) =>
      Math.abs(a[edge] - b[edge])
    )
  )
const px = (length: number) => `${Number(length.toFixed(2))} px`

const loopOf = (element: Element) =>
  element
    .getAnimations()
    .find(({ effect }) => effect!.getTiming().iterations === Infinity)

/** Holds the loop at a share of its way from one side, 0, to the other, 1. */
function holdLoop(element: Element, share: number) {
  const loop = loopOf(element)
  if (!loop) return
  loop.pause()
  loop.currentTime = share * Number(loop.effect!.getTiming().duration)
}

const angleOf = (element: Element) =>
  Number.parseFloat(getComputedStyle(element).rotate) || 0

/** How far a part's middle is from where a turn around its foot puts it. */
function offFoot(element: Element, rest: Box, degrees: number) {
  const turn = (degrees * Math.PI) / 180
  const half = (rest.bottom - rest.top) / 2
  const { left, right, top, bottom } = boxOf(element)
  return Math.hypot(
    (left + right - rest.left - rest.right) / 2 - half * Math.sin(turn),
    (top + bottom) / 2 - rest.bottom + half * Math.cos(turn)
  )
}

const matrixOf = (element: Element) => {
  const { transform } = getComputedStyle(element)
  return new DOMMatrix(transform === "none" ? "" : transform)
}
const sameMatrix = (a: DOMMatrix, b: DOMMatrix) => {
  const values = b.toFloat64Array()
  return a
    .toFloat64Array()
    .every((value, i) => Math.abs(value - values[i]!) < 1e-3)
}

const states: Readonly<Record<string, Lines>> = {
  none: {},
  waiting: { "agent.waiting": 1 },
  speaking: { "agent.speaking": 1 },
  working: { "agent.working": 1 },
  thinking: { "agent.thinking": 1 },
  "waiting and working": { "agent.waiting": 1, "agent.working": 1 },
}

/** Waits until it is so, for 2 s at most. */
async function until(isSo: () => boolean) {
  const last = performance.now() + 2000
  while (!isSo() && performance.now() < last) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  return isSo()
}

/** The clips that may answer each sequence of events the builder skill sends. */
const answers = [["wince"], ["relief", "brighten"]]
/** What the builder skill's first script leaves on the page. */
declare const example: {
  readonly port: LifecyclePort
  readonly renderer: { stop(): void }
  readonly run: { stop(): void }
}

function runScript(code: string) {
  const script = document.createElement("script")
  script.textContent = code
  document.head.append(script)
}

type Report = (problem: string) => void
interface Given {
  readonly starter: string
  readonly neverStop?: boolean
  readonly noStyleMap?: boolean
  readonly scripts: readonly string[]
}

const clauses: Readonly<
  Record<string, (report: Report, given: Given) => void | Promise<void>>
> = {
  breath(report) {
    for (const shape of shapeNames) {
      const { pose } = mount(shape)
      const boxes = breaths.map((breath) => pose({ "reflex.breath": breath }))
      const heights = boxes.map(({ top, bottom }) => bottom - top)
      if (heights.some((height, i) => i > 0 && height <= heights[i - 1]!)) {
        report(`${shape}: breath doesn't grow it at every step`)
      }
      const grown = heights.at(-1)! - heights[0]!
      if (grown < visible)
        report(`${shape}: breath grows it by only ${px(grown)}`)
      const [first] = boxes
      const middle = ({ left, right }: Box) => (left + right) / 2
      if (
        boxes.some(({ bottom }) => Math.abs(bottom - first!.bottom) > noise)
      ) {
        report(`${shape}: breath moves its foot`)
      }
      if (boxes.some((box) => Math.abs(middle(box) - middle(first!)) > noise)) {
        report(`${shape}: breath moves its middle`)
      }
    }
  },

  async states(report) {
    for (const shape of shapeNames) {
      const { element, bare, pose } = mount(shape)
      const raised = [-1, 0, 1].map((breath) =>
        pose({ "agent.waiting": 1, "reflex.breath": breath })
      )
      if (bare.top - raised[1]!.top < 3 * visible) {
        report(`${shape}: waiting doesn't raise it`)
      }
      if (raised[0]!.bottom - raised[2]!.bottom < visible) {
        report(`${shape}: waiting doesn't move with the breath`)
      }

      const swayOf = (lines: Lines) => {
        pose(lines)
        holdLoop(element, 0.5)
        if (Math.abs(angleOf(element)) > 0.05) {
          report(`${shape}: the sway isn't centered`)
        }
        holdLoop(element, 1)
        return Math.abs(angleOf(element))
      }
      const working = swayOf(states["working"]!)
      const isWorking = (share: number, angle: number) =>
        Math.abs(angle - share * working) < 0.01
      if (working < 1 || between(boxOf(element), bare) < visible) {
        report(`${shape}: working doesn't sway`)
      }
      if (!isWorking(1, swayOf(states["speaking"]!))) {
        report(`${shape}: speaking doesn't sway like working`)
      }
      if (!isWorking(0.5, swayOf(states["thinking"]!))) {
        report(`${shape}: thinking doesn't sway at half of working`)
      }
      if (swayOf(states["waiting"]!) > 0.01) {
        report(`${shape}: waiting sways`)
      }
      const under = (waiting: number) =>
        swayOf({ "agent.working": 1, "agent.waiting": waiting })
      if (!isWorking(0.5, under(0.5)) || !isWorking(0, under(1))) {
        report(`${shape}: working sways while waiting is up`)
      }
    }

    const { element, pose } = mount("path")
    pose(states["working"])
    const from = angleOf(element)
    if (!(await until(() => angleOf(element) !== from))) {
      report("the sway doesn't run by itself")
    }
  },

  reactions(report) {
    for (const shape of shapeNames) {
      const { element, pose } = mount(shape)
      const rest = pose()
      const loop = loopOf(element)
      for (const name of reactions) {
        const from = (progress: number, size?: number) =>
          between(pose({}, { name, progress, ...(size && { size }) }), rest)
        const points = [0.12, 0.25, 0.4, 0.6, 0.8]
        const moves = points.map((progress) => from(progress))
        const most = Math.max(...moves)
        const peak = points[moves.indexOf(most)]!
        if (most < visible) {
          report(`${shape}: ${name} moves it by only ${px(most)}`)
        }
        if (from(0) > noise || from(0.9999) > noise) {
          report(`${shape}: ${name} doesn't start and end at rest`)
        }
        if (from(peak, 1.375) < 1.1 * most) {
          report(`${shape}: ${name} ignores its size`)
        }
        const once = pose({}, { name, progress: peak })
        pose({}, { name, progress: 0.9 })
        if (between(pose({}, { name, progress: peak }), once) > noise) {
          report(`${shape}: ${name} looks different when it plays again`)
        }
      }
      if (between(pose({}, { name: "unknown", progress: 0.4 }), rest) > 0) {
        report(`${shape}: a clip with no keyframes moves it`)
      }
      if (!loop || loopOf(element) !== loop) {
        report(`${shape}: a clip restarts the sway`)
      }
    }
  },

  svgStyle(report, { starter }) {
    styled(layout)
    const { element, bare, pose } = mount("path", ({ parentElement }) => {
      const style = `<style>${starter}</style>`
      parentElement!.insertAdjacentHTML("afterbegin", style)
    })
    if (bare.top - pose(states["waiting"]).top < 3 * visible) {
      report("waiting doesn't raise it")
    }
    pose(states["working"])
    holdLoop(element, 1)
    if (Math.abs(angleOf(element)) < 1) report("working doesn't sway")
    const rest = pose()
    for (const name of reactions) {
      if (between(pose({}, { name, progress: 0.35 }), rest) < visible) {
        report(`${name} doesn't move it`)
      }
    }
  },

  builder(report) {
    const properties = ["scale", "rotate", "translate"] as const
    for (const shape of shapeNames) {
      const plain = mount(shape)
      const clips = [undefined, ...reactions].map((name) => {
        const clip = name === undefined ? undefined : { name, progress: 0.38 }
        plain.pose({}, clip)
        return { clip, alone: matrixOf(plain.element) }
      })
      for (const layer of ["unlayered", "layered"]) {
        const { element, pose } = mount(shape, ({ classList }) =>
          classList.add(layer)
        )
        const own = Object.fromEntries(
          properties.map((name) => [name, getComputedStyle(element)[name]])
        )
        const ownMatrix = matrixOf(element)
        for (const [state, lines] of Object.entries(states)) {
          for (const { clip, alone } of clips) {
            pose({ ...lines, "reflex.breath": 1 }, clip)
            holdLoop(element, 1)
            const now = getComputedStyle(element)
            for (const property of properties) {
              if (now[property] !== own[property]) {
                report(
                  `${shape}, ${layer}: the starter's ${property} beats the builder's`
                )
              }
            }
            if (!sameMatrix(matrixOf(element), ownMatrix.multiply(alone))) {
              report(
                `${shape}, ${layer}: ${state}, the builder's transform is lost during ${clip?.name ?? "no clip"}`
              )
            }
          }
        }
      }
      const still = mount(shape, ({ classList }) => classList.add("still"))
      still.pose({}, { name: reactions[0]!, progress: 0.38 })
      if (!matrixOf(still.element).isIdentity) {
        report(`${shape}: animation: none doesn't stop a reaction`)
      }
    }
  },

  reducedMotion(report) {
    for (const shape of shapeNames) {
      const { element, bare, pose } = mount(shape)
      const expectBare = (what: string, box: Box) => {
        const moved = between(box, bare)
        if (moved > 0) report(`${shape}: ${what} it by ${px(moved)}`)
      }
      for (const breath of [-1, 1]) {
        expectBare("breath moves", pose({ "reflex.breath": breath }))
      }
      expectBare("a rising waiting moves", pose({ "agent.waiting": 0.5 }))
      for (const state of ["speaking", "working", "thinking"]) {
        pose(states[state])
        holdLoop(element, 1)
        expectBare(`${state} moves`, boxOf(element))
      }
      for (const name of reactions) {
        expectBare(`${name} moves`, pose({}, { name, progress: 0.4 }))
      }
      if (element.getAnimations().length > 0) {
        report(`${shape}: an animation is left`)
      }
      const [low, high] = [-1, 1].map((breath) =>
        pose({ "agent.waiting": 1, "reflex.breath": breath })
      )
      if (bare.top - high!.top < 3 * visible) {
        report(`${shape}: waiting doesn't raise it`)
      }
      if (between(low!, high!) > 0) {
        report(`${shape}: waiting moves with the breath`)
      }
    }
  },

  rewrite(report) {
    const lines = { "agent.waiting": 1, "reflex.breath": 1 }
    for (const shape of shapeNames) {
      const { element, pose, stop } = mount(shape)
      const raised = pose(lines)
      element.setAttribute("style", "color: blue;")
      element.removeAttribute("data-openpet-agent")
      const page = element.outerHTML
      const off = between(pose(lines), raised)
      if (off > 0) {
        report(`${shape}: it stays ${px(off)} off after the page's new style`)
      }
      stop()
      if (element.outerHTML !== page) {
        report(`${shape}: stop() left ${element.outerHTML}, not ${page}`)
      }

      const cleared = mount(shape)
      cleared.pose(states["waiting"])
      cleared.element.removeAttribute("style")
      cleared.stop()
      if (cleared.element.outerHTML !== cleared.original) {
        report(`${shape}: a removed style leaves ${cleared.element.outerHTML}`)
      }

      // Chrome shows and says nothing of this change until the next one.
      let color = ""
      const emptied = mount(shape, (element) => {
        color = getComputedStyle(element).color
        element.style.color = "red"
      })
      emptied.pose(states["waiting"])
      emptied.element.style.setProperty("all", "")
      emptied.stop()
      if (getComputedStyle(emptied.element).color !== color) {
        report(`${shape}: stop() gives back the color that the page took off`)
      }

      // The browser's text of this style names no variable, before or after.
      const spaced = mount(shape, (element) => {
        element.setAttribute("style", "margin:var(--none,3px);margin-left:1px")
      })
      spaced.pose(states["waiting"])
      spaced.element.style.margin = "var(--none, 7px)"
      spaced.element.style.marginLeft = "1px"
      spaced.stop()
      const { marginTop } = getComputedStyle(spaced.element)
      if (marginTop !== "7px") {
        report(`${shape}: stop() turns the page's 7px margin into ${marginTop}`)
      }

      const working = mount(shape)
      working.pose(states["working"])
      const loop = loopOf(working.element)
      working.element.setAttribute("style", "color:blue")
      boxOf(working.element)
      working.pose(states["working"])
      if (!loop || loopOf(working.element) !== loop) {
        report(`${shape}: a new style, once laid out, restarts the sway`)
      }
    }
  },

  stop(report, { neverStop, noStyleMap }) {
    const given: readonly Readonly<Record<string, string>>[] = [
      {},
      { style: "" },
      { style: "color:red !important;top:1px" },
      { style: "--openpet-clip: ; color:red" },
      { style: "all:initial" },
      { style: "--openpet-clip:fish;all:unset;color:red" },
      {
        style:
          "--openpet-clip:none;all:revert;margin:var(--none,3px);margin-left:0",
      },
      {
        style:
          '--label:"a; --openpet-reflex-breath: b";margin:var(--openpet-gap)',
      },
      {
        style:
          "margin:var(--none,3px);margin-left:1px;padding:var(--none,3px);padding-top:1px;border:var(--none,3px solid red);border-left-width:2px;font:var(--none,20px serif);font-size:3px",
      },
      {
        style:
          "--openpet-clip: fish !important; opacity: 1; --openpet-reflex-breath: 3",
        "data-openpet-agent": "mine",
      },
    ]
    for (const shape of shapeNames) {
      for (const attributes of given) {
        const { element, pose, stop, leftovers } = mount(shape, (element) => {
          for (const [name, value] of Object.entries(attributes)) {
            element.setAttribute(name, value)
          }
        })
        const lines = {
          "reflex.breath": 1,
          "agent.waiting": 1,
          "agent.working": 1,
        }
        const before = boxOf(element)
        pose(lines, { name: reactions[0]!, progress: 0.4 })
        if (!neverStop) stop()
        const left = leftovers()
        if (left) report(`${shape}: stop() left ${left}`)
        const sent = [
          pose(lines),
          pose({}, { name: reactions[0]!, progress: 0.4 }),
        ]
        const moved = Math.max(...sent.map((box) => between(box, before)))
        if (moved > 0) {
          report(`${shape}: it still moves after stop(), by ${px(moved)}`)
        }
      }

      const newFrame = () => {
        const frame = document.createElement("iframe")
        document.body.append(frame)
        return frame.contentDocument!.body
      }
      const places: Readonly<Record<string, (element: Element) => void>> = {
        "moved into a frame": (element) => newFrame().append(element),
        "taken off the page": (element) => element.remove(),
      }
      for (const [place, move] of Object.entries(places)) {
        const { element, pose, stop, leftovers } = mount(shape, (element) => {
          element.setAttribute("style", "color:red")
        })
        const stage = element.parentElement!
        pose(states["waiting"])
        move(element)
        pose(states["working"])
        stop()
        stage.append(element)
        const left = leftovers()
        if (left) report(`${shape}: ${place}, stop() left ${left}`)
      }

      const framed = mount(shape, () => {}, newFrame())
      framed.pose(states["waiting"])
      framed.element.style.color = "blue"
      framed.stop()
      const outer = mount("parts")
      const inner = mount(shape, () => {}, outer.element as HTMLElement)
      outer.pose(states["waiting"])
      inner.pose(states["waiting"])
      inner.element.style.color = "blue"
      outer.stop()
      inner.stop()
      const [inFrame, around, inside] = [framed, outer, inner].map(
        ({ element }) => element.getAttribute("style")
      )
      if (inFrame !== "color: blue;") {
        report(`${shape}: in a frame, stop() leaves the style ${inFrame}`)
      }
      if (around !== null || inside !== "color: blue;") {
        report(`${shape}: nested, stop() leaves ${around} around ${inside}`)
      }
    }

    for (let nth = 1; nth <= 20; nth++) {
      const { element, pose, stop, leftovers } = mount("html", (element) => {
        if (noStyleMap) {
          Object.defineProperty(element, "attributeStyleMap", { value: null })
        }
        element.setAttribute(
          "style",
          "--openpet-clip: fish; --openpet-reflex-breath: 3; all: unset"
        )
      })
      let changes = 0
      ;(element as WatchingButton).onChange = () => {
        if (++changes === nth) stop()
      }
      pose(states["waiting"])
      stop()
      const left = leftovers()
      if (left) report(`stopped at change ${nth} of a draw, it left ${left}`)
    }

    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>'
    const parsed = (type: "image/svg+xml" | "text/xml", text: string) =>
      new DOMParser().parseFromString(text, type).querySelector("svg")!
    const stages = {
      "in the page": document.body,
      "in an SVG document": parsed("image/svg+xml", svg),
      "in an XML document": parsed("text/xml", `<page>${svg}</page>`),
    }
    // Chrome hides a variable that stands before an `all`. A script can also
    // set a value that no text can hold, and Chrome copies a path by its text.
    const values = ["", "fish", "(a", "[a", "{a", "'a", "a\\"]
    const priorities = ["", "important"]
    const times = ["given", "during the run", "after the last draw"] as const
    const leftBy = (
      stage: Element,
      shape: Shape,
      [value, priority]: readonly [string, string],
      time: (typeof times)[number]
    ) => {
      const { element, pose, stop } = mount(
        shape,
        ({ style }) => style.setProperty("--openpet-clip", value, priority),
        stage
      )
      const { style } = element
      const shown = () =>
        [
          element.getAttribute("data-openpet-agent"),
          ...Array.from(style, (name) =>
            [
              name,
              style.getPropertyValue(name),
              style.getPropertyPriority(name),
            ].join(" ")
          ),
        ].join()
      const before = shown()
      const setAllIf = (now: string) => {
        if (time === now) style.setProperty("all", "unset")
      }
      setAllIf("given")
      pose(states["waiting"])
      setAllIf("during the run")
      pose(states["working"])
      setAllIf("after the last draw")
      stop()
      style.removeProperty("all")
      return shown() === before ? undefined : shown()
    }
    for (const [where, stage] of Object.entries(stages)) {
      for (const shape of ["path", "parts"] as const) {
        for (const value of values) {
          for (const priority of priorities) {
            for (const time of times) {
              const left = leftBy(stage, shape, [value, priority], time)
              if (left !== undefined) {
                report(
                  `${shape} ${where}, \`all\` ${time}: stop() leaves ${left}`
                )
              }
            }
          }
        }
      }
    }
  },

  skill(report) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
    const grow = (element: Element) => {
      element.classList.add("flower")
      element.innerHTML = flower
    }
    const partOf = (element: Element, name: string) =>
      element.querySelector(`.${name}`)!
    const turning = (element: Element, name: string) => {
      const part = partOf(element, name)
      const rest = boxOf(part)
      return (when: string, degrees: number) => {
        const angle = angleOf(part)
        const expected = reduced ? 0 : degrees
        if (Math.abs(angle - expected) > 0.01) {
          report(`.${name} ${when} is at ${angle} deg, not ${expected}`)
        }
        if (offFoot(part, rest, angle) > noise) {
          report(`.${name} doesn't turn around its own foot`)
        }
      }
    }

    const { element, pose, stop } = mount("parts", (element) => {
      grow(element)
      Object.assign(element.style, { scale: "1", rotate: "none" })
    })
    const expectLeaf = turning(element, "leaf")
    const expectPetal = turning(element, "petal")
    expectLeaf("before the first draw", 0)
    for (const breath of breaths) {
      pose({ "reflex.breath": breath })
      expectLeaf(`at breath ${breath}`, 10 * breath)
    }
    for (const working of [0, 0.5, 1]) {
      pose({ "agent.working": working })
      for (const share of [0, 1]) {
        holdLoop(partOf(element, "petal"), share)
        const side = share * 2 - 1
        expectPetal(`at working ${working}`, 6 * working * side)
      }
    }
    stop()
    expectLeaf("after stop()", 0)

    const [usual, underPause] = [false, true].map((isPaused) =>
      mount("html", ({ classList }) => {
        classList.toggle("paused", isPaused)
      }).pose(states["waiting"])
    )
    if (between(usual!, underPause!) > noise) {
      report("waiting has another pose under .paused")
    }
    if (reduced) return

    const own = mount("path")
    own.pose({}, { name: "wince", progress: 0.38 })
    if (!sameMatrix(matrixOf(own.element), new DOMMatrix().rotate(-12))) {
      report("the builder's wince doesn't replace the starter's")
    }
    own.pose({}, { name: "wince", progress: 0.5 })
    const { opacity } = getComputedStyle(own.element)
    if (opacity !== "0.6") {
      report(`the builder's wince fades it to ${opacity}, not 0.6`)
    }

    for (const shape of shapeNames) {
      for (const transform of ["", "skewX(10deg)"]) {
        const at = [0.2, 0.38, 0.5, 0.7]
        const look = (element: Element) => ({
          box: boxOf(element),
          opacity: Number(getComputedStyle(element).opacity),
        })
        const looped = mount(shape, ({ classList, style }) => {
          classList.add("try")
          style.transform = transform
        })
        const inTheLoop = at.map((progress) => {
          holdLoop(looped.element, progress)
          return look(looped.element)
        })
        const creature = mount(shape, ({ style }) => {
          style.transform = transform
        })
        at.forEach((progress, i) => {
          creature.pose({}, { name: "wince", progress })
          const shown = look(creature.element)
          const { box, opacity } = inTheLoop[i]!
          const where = `${shape}${transform && ` with its own ${transform}`}`
          const off = between(box, shown.box)
          if (off > noise) {
            report(`${where}: .try is ${px(off)} away from the creature`)
          }
          if (Math.abs(opacity - shown.opacity) > 0.001) {
            report(`${where}: .try fades unlike the creature`)
          }
        })
      }
    }

    const button = mount("html", (element) => {
      element.innerHTML = '<i class="bud"></i>'
      element.classList.add("flower", "paused")
    })
    button.pose(states["working"])
    for (const { effect } of button.element.getAnimations({ subtree: true })) {
      const { target, pseudoElement } = effect as KeyframeEffect
      report(`${target!.classList[0]}${pseudoElement} moves under .paused`)
    }

    const paused = mount("parts", (element) => {
      grow(element)
      element.classList.add("paused")
    })
    const held = [paused.element, ...paused.element.children]
    const bare = held.map(boxOf)
    const raised: Box[][] = []
    const rising = { "a rising waiting": { "agent.waiting": 0.5 } }
    for (const [state, lines] of Object.entries({ ...states, ...rising })) {
      for (const breath of [-1, 1]) {
        paused.pose(
          { ...lines, "reflex.breath": breath },
          { name: "wince", progress: 0.38 }
        )
        for (const element of held) holdLoop(element, 1)
        const boxes = held.map(boxOf)
        if (lines["agent.waiting"] === 1) {
          raised.push(boxes)
          continue
        }
        boxes.forEach((box, i) => {
          if (between(box, bare[i]!) > 0) {
            const name = held[i]!.classList[0]!
            report(`${state} moves .${name} under .paused`)
          }
        })
      }
    }
    const [first] = raised
    if (bare[0]!.top - first![0]!.top < 3 * visible) {
      report("waiting doesn't raise it under .paused")
    }
    if (
      raised.flat().some((box, i) => between(box, first![i % held.length]!) > 0)
    ) {
      report("waiting moves under .paused")
    }
  },

  async run(report, { scripts: [creature = "", ...sequences] }) {
    if (sequences.length !== answers.length) {
      throw new Error(
        `The skill sends ${sequences.length} sequences of events.`
      )
    }
    const element = mount("path", (element) => (element.id = "logo")).element
    const original = element.outerHTML
    const reply = document.body.appendChild(document.createElement("div"))
    reply.id = "reply"
    runScript(creature)
    if (!(await until(() => element.hasAttribute("data-openpet-agent")))) {
      report("the creature never draws")
    }
    const { port } = example
    const messages = {
      before: ["Let me", " ", "check."],
      tag: ["<feel pleased clearly/>", "\n"],
      after: ["<feel pleased cle", "arly/>All tests", " passed."],
    }
    for (const [id, deltas] of Object.entries(messages)) {
      port.startText(id)
      for (const delta of deltas) port.pushText(id, delta)
      port.endText(id)
    }
    const told = Array.from(reply.childNodes, (node) => node.textContent)
    if (told.join("|") !== "Let me check.|All tests passed.") {
      report(`the page shows the messages as ${JSON.stringify(told)}`)
    }
    const shown = () => element.style.getPropertyValue("--openpet-clip")
    for (const [i, sequence] of sequences.entries()) {
      const names = answers[i]!
      runScript(sequence)
      if (
        !(await until(() => names.includes(shown().replace("openpet-", ""))))
      ) {
        report(`no ${names.join(" or ")} answers its events`)
      }
      await until(() => shown() === "none")
    }
    example.run.stop()
    example.renderer.stop()
    if (element.outerHTML !== original) {
      report(`the two stops left ${element.outerHTML}`)
    }
  },
}

/** Five instants of the breath, of each state and of each reaction. */
const instants: Readonly<
  Record<
    string,
    readonly {
      readonly label: string
      readonly lines?: Lines
      readonly share?: number
      readonly clip?: Clip
    }[]
  >
> = {
  breath: breaths.map((breath) => ({
    label: `breath at ${breath}`,
    lines: { "reflex.breath": breath },
  })),
  waiting: breaths.map((breath) => ({
    label: `breath at ${breath}`,
    lines: { ...states["waiting"], "reflex.breath": breath },
  })),
  ...Object.fromEntries(
    ["speaking", "working", "thinking"].map((state) => [
      state,
      [0, 0.25, 0.5, 0.75, 1].map((share) => ({
        label: `${share * 100}% of the sway`,
        lines: states[state]!,
        share,
      })),
    ])
  ),
  ...Object.fromEntries(
    reactions.map((name) => [
      name,
      [0.05, 0.2, 0.4, 0.6, 0.85].map((progress) => ({
        label: `${progress * 100}% through`,
        clip: { name, progress },
      })),
    ])
  ),
}
export const pictures = Object.keys(instants)

const pictureLayout = `
  body { display: grid; grid-template-columns: repeat(5, 120px); width: 600px; padding: 8px; }
  h1 { grid-column: 1 / -1; margin: 0; font-size: 14px; }
  p { margin: 8px 0 0; text-align: center; }
  .cell { position: relative; height: 120px; }
  .pet { fill: teal; background: teal; opacity: 0.8; }
  .bare .pet { opacity: 0.25; filter: grayscale(1); }
`

/**
 * Shows each shape at five instants, in front of itself at rest. Throws if one
 * looks the same at all five.
 */
export function show(picture: string, starter: string) {
  styled(layout, starter, pictureLayout)
  const title = document.createElement("h1")
  title.textContent = picture
  document.body.replaceChildren(title)
  const add = (tag: string, className: string, parent = document.body) => {
    const element = document.createElement(tag)
    element.className = className
    return parent.appendChild(element)
  }
  for (const { label } of instants[picture]!) {
    add("p", "").textContent = label
  }
  for (const shape of shapeNames) {
    const boxes = instants[picture]!.map(({ lines, share, clip }) => {
      const cell = add("div", "cell")
      add("div", "bare", cell).innerHTML = shapes[shape]
      const { element, pose } = mount(shape, undefined, add("div", "", cell))
      pose(lines, clip)
      if (share !== undefined) holdLoop(element, share)
      const { left, right, top, bottom } = boxOf(element)
      const { x, y } = cell.getBoundingClientRect()
      return {
        left: left - x,
        right: right - x,
        top: top - y,
        bottom: bottom - y,
      }
    })
    if (Math.max(...boxes.map((box) => between(box, boxes[0]!))) < visible) {
      throw new Error(`${picture}: ${shape} looks the same at every instant.`)
    }
  }
  const { width, height } = document.body.getBoundingClientRect()
  return { x: 0, y: 0, width, height }
}

/** What is wrong with a stylesheet, by one clause. */
export async function check(
  clause: string,
  { starter, skill }: { readonly starter: string; readonly skill: string },
  given: Omit<Given, "starter">
) {
  const own = clause === "skill" ? [skill, bud] : [builder]
  styled(layout, starter, ...own)
  const problems = new Set<string>()
  const report = (problem: string) => problems.add(problem)
  await clauses[clause]!(report, { ...given, starter })
  return [...problems]
}
