import { createRuntime, defaultTickHz } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import type { Fixture } from "../../tests/replay/inputs.ts"
import { creature } from "../creature.ts"
import { play, type Playback } from "./play.ts"

export function startRun(options: {
  readonly canvas: HTMLCanvasElement
  readonly seed: number
  readonly replay?: {
    readonly fixture: Fixture
    readonly watch: (playback: Playback) => void
  }
  readonly onRendererError: (error: unknown) => void
}): { stop(): void } {
  const { canvas, seed, replay, onRendererError } = options
  const renderer = createCanvasRenderer({
    context: canvas.getContext("2d")!,
    tickHz: defaultTickHz,
  })
  const runtime = createRuntime({
    creature,
    seed,
    tickHz: defaultTickHz,
    renderers: [renderer],
    onRendererError,
  })
  const run = createWebHost().run(
    replay
      ? play(runtime, creature, replay.fixture, () => {}, replay.watch)
      : runtime
  )
  return {
    stop() {
      run.stop()
      // The renderer draws on its own clock, so stopping the host leaves it drawing.
      renderer.stop()
    },
  }
}
