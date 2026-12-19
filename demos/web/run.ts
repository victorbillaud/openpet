import type { Renderer } from "@openpet/contract"
import { createRuntime, defaultTickHz } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import type { Fixture } from "../../tests/replay/inputs.ts"
import { creature } from "../creature.ts"
import { play, type Playback } from "./play.ts"
import { createViews, type Draw, type ViewName } from "./views.ts"

export function startRun(options: {
  readonly draws: { readonly canvas: Draw; readonly fox?: Draw }
  readonly shown: ViewName
  readonly audio?: {
    readonly renderer: Renderer
    readonly onError: (error: unknown) => void
  }
  readonly seed: number
  readonly replay?: {
    readonly fixture: Fixture
    readonly watch: (playback: Playback) => void
  }
  readonly onViewError: (view: ViewName, error: unknown) => void
}): { show(view: ViewName): void; interrupt(): void; stop(): void } {
  const { draws, shown, audio, seed, replay, onViewError } = options
  const views = createViews({ ...draws, shown })
  const renderers = [...views.renderers.values()]
  if (audio) renderers.push(audio.renderer)
  const runtime = createRuntime({
    creature,
    seed,
    tickHz: defaultTickHz,
    renderers,
    onRendererError(error, renderer) {
      if (renderer === audio?.renderer) return audio.onError(error)
      for (const [view, attached] of views.renderers) {
        if (attached === renderer) onViewError(view, error)
      }
    },
  })
  const driven = replay
    ? play(runtime, creature, replay.fixture, replay.watch)
    : runtime
  const run = createWebHost().run(driven)
  return {
    show: views.show,
    interrupt: () => driven.interrupt(),
    stop() {
      run.stop()
      // The views draw on their own clock, so stopping the host leaves them drawing.
      views.stop()
    },
  }
}
