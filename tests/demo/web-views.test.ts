import type { Renderer } from "@openpet/contract"
import { createRuntime } from "@openpet/core"
import type { FaceValues } from "@openpet/renderer-canvas"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { createViews, type ViewName } from "../../demos/web/views.ts"

const tickHz = 60
/** Slower than the ticks, and a little uneven, so the playhead sits between frames. */
const refreshMs = 1000 / 50

interface Drawn {
  readonly refresh: number
  readonly values: FaceValues
}

/**
 * The demo creature on a page with both views, or only the canvas, on a
 * display that refreshes at 50 Hz: each refresh advances the runtime, then
 * draws. Each view's draws are kept with the refresh they happened on.
 */
function page(options: {
  readonly shown: ViewName
  readonly fox?: "draws" | "throws"
}) {
  let time = 0
  let refresh = 0
  let pending: (() => void)[] = []
  const drawn: Record<ViewName, Drawn[]> = { canvas: [], fox: [] }
  const draw = (view: ViewName) => (values: FaceValues) =>
    drawn[view].push({ refresh, values })
  const views = createViews({
    canvas: draw("canvas"),
    fox:
      options.fox === "throws"
        ? () => {
            throw new Error("The fox lost its device.")
          }
        : options.fox && draw("fox"),
    shown: options.shown,
    tickHz,
    now: () => time,
    requestFrame: (play) => pending.push(play),
  })
  const failures: [error: unknown, renderer: Renderer][] = []
  const runtime = createRuntime({
    creature,
    seed: 7,
    tickHz,
    renderers: [...views.renderers.values()],
    onRendererError: (error, renderer) => {
      failures.push([error, renderer])
      views.show("canvas")
    },
  })
  function display(refreshes: number) {
    for (const end = refresh + refreshes; refresh < end; refresh++) {
      time = refresh * refreshMs + (refresh % 3) * 0.7
      runtime.advance(time)
      const due = pending
      pending = []
      for (const play of due) play()
    }
  }
  return {
    views,
    drawn,
    failures,
    display,
    refresh: () => refresh,
  }
}

const from = (draws: readonly Drawn[], refresh: number) =>
  draws.filter((drawn) => drawn.refresh >= refresh)

describe("the web demo's views", () => {
  test("draw only the shown view, and nothing of the hidden one", () => {
    const { drawn, display } = page({ shown: "fox", fox: "draws" })
    display(100)
    expect(drawn.fox.map(({ refresh }) => refresh)).toEqual(
      Array.from({ length: 100 }, (_, i) => i)
    )
    expect(drawn.canvas).toEqual([])
  })

  test("show a view from where its playhead is, draw for draw as if it had been shown all along", () => {
    const switched = page({ shown: "fox", fox: "draws" })
    const control = page({ shown: "canvas", fox: "draws" })
    switched.display(100)
    control.display(100)
    expect(switched.drawn.canvas).toEqual([])
    const at = switched.refresh()
    switched.views.show("canvas")
    switched.display(150)
    control.display(150)

    const breaths = control.drawn.canvas.map(
      ({ values }) => values["face.breath"]
    )
    expect(new Set(breaths).size).toBeGreaterThan(100)
    expect(switched.drawn.canvas[0]).toEqual(from(control.drawn.canvas, at)[0])
    expect(switched.drawn.canvas).toEqual(from(control.drawn.canvas, at))
    expect(from(switched.drawn.fox, at)).toEqual([])
  })

  test("switching back and forth replays no frame and loses none", () => {
    const switching = page({ shown: "canvas", fox: "draws" })
    const control = page({ shown: "canvas", fox: "draws" })
    for (let i = 0; i < 12; i++) {
      switching.views.show(i % 2 === 0 ? "canvas" : "fox")
      switching.display(9 + i)
    }
    control.display(switching.refresh())

    const seen = [...switching.drawn.canvas, ...switching.drawn.fox].sort(
      (a, b) => a.refresh - b.refresh
    )
    expect(seen).toEqual(control.drawn.canvas)
    expect(switching.drawn.fox.length).toBeGreaterThan(50)
    expect(switching.drawn.canvas.length).toBeGreaterThan(50)
  })

  test("without a fox, attach only the canvas and keep showing it", () => {
    const { views, drawn, display } = page({ shown: "fox" })
    expect([...views.renderers.keys()]).toEqual(["canvas"])
    display(10)
    views.show("fox")
    display(10)
    expect(drawn.canvas.map(({ refresh }) => refresh)).toEqual(
      Array.from({ length: 20 }, (_, i) => i)
    )
  })

  test("a fox that throws is detached alone, and the canvas keeps drawing", () => {
    const { views, drawn, failures, display } = page({
      shown: "fox",
      fox: "throws",
    })
    display(200)
    expect(failures).toEqual([
      [new Error("The fox lost its device."), views.renderers.get("fox")],
    ])
    expect(failures[0]![1]).toBe(views.renderers.get("fox"))
    expect(drawn.canvas.length).toBeGreaterThan(190)
    expect(drawn.canvas.at(-1)!.refresh).toBe(199)
  })
})
