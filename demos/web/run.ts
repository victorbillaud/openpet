import { createRuntime, defaultTickHz } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import type { Fixture } from "../../tests/replay/inputs.ts"
import { creature } from "../creature.ts"
import { play, type Playback } from "./play.ts"
import { createViews, type Draw, type ViewName } from "./views.ts"

export function startRun(options: {
  readonly draws: { readonly canvas: Draw; readonly fox?: Draw }
  readonly shown: ViewName
  readonly seed: number
  readonly replay?: {
    readonly fixture: Fixture
    readonly watch: (playback: Playback) => void
  }
  readonly onViewError: (view: ViewName, error: unknown) => void
}): { show(view: ViewName): void; stop(): void } {
  const { draws, shown, seed, replay, onViewError } = options
  const views = createViews({ ...draws, shown, tickHz: defaultTickHz })
  const runtime = createRuntime({
    creature,
    seed,
    tickHz: defaultTickHz,
    renderers: [...views.renderers.values()],
    onRendererError(error, renderer) {
      for (const [view, attached] of views.renderers) {
        if (attached === renderer) onViewError(view, error)
      }
    },
  })
  const run = createWebHost().run(
    replay
      ? play(runtime, creature, replay.fixture, () => {}, replay.watch)
      : runtime
  )
  return {
    show: views.show,
    stop() {
      run.stop()
      // The views draw on their own clock, so stopping the host leaves them drawing.
      views.stop()
    },
  }
}
