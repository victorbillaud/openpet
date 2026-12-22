import { faceProfile, type Renderer } from "@openpet/contract"
import { createPlayhead } from "@openpet/playhead"
import type { FaceValues } from "@openpet/renderer-canvas"

export type ViewName = "fox" | "canvas"

export type Draw = (values: FaceValues) => void

/**
 * Both views keep playing and only the shown one draws, so showing a view
 * again never replays or catches up.
 */
export function createViews(options: {
  readonly canvas: Draw
  readonly fox?: Draw
  readonly shown: ViewName
  readonly now?: () => number
  readonly requestFrame?: (play: () => void) => void
}): {
  readonly renderers: ReadonlyMap<ViewName, Renderer>
  show(view: ViewName): void
  stop(): void
} {
  const { canvas, fox, shown: first, ...clock } = options
  const draws: [ViewName, Draw][] = fox
    ? [
        ["fox", fox],
        ["canvas", canvas],
      ]
    : [["canvas", canvas]]
  let shown: ViewName = "canvas"
  const playheads = new Map(
    draws.map(([view, draw]) => [
      view,
      createPlayhead({
        ...clock,
        channels: faceProfile.channels,
        draw: (values) => {
          if (view === shown) draw(values)
        },
      }),
    ])
  )
  function show(view: ViewName) {
    if (playheads.has(view)) shown = view
  }
  show(first)
  return {
    renderers: playheads,
    show,
    stop() {
      for (const playhead of playheads.values()) playhead.stop()
    },
  }
}
