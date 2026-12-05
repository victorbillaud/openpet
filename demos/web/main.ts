import { createRuntime, defaultTickHz } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import type { Fixture } from "../../tests/replay/inputs.ts"
import { creature } from "../creature.ts"
import { play } from "./play.ts"

const canvas = document.querySelector("canvas")!
const status = document.querySelector("#status")!
const log = document.querySelector("#log")!
canvas.width = canvas.clientWidth * devicePixelRatio
canvas.height = canvas.clientHeight * devicePixelRatio

const params = new URLSearchParams(location.search)
const replay = params.get("replay")
const fixture: Fixture | undefined =
  replay === null
    ? undefined
    : await import(`../../tests/replay/sessions/${replay}.json`).then(
        (module: { default: Fixture }) => module.default,
        () => undefined
      )
const requested = params.get("seed")
// A replay defaults to the seed its snapshot and plot use. Inputs still land
// on display frames, not the replay's 50 ms steps, so a tick can differ.
const seed =
  requested !== null
    ? Number(requested)
    : fixture
      ? 7
      : (Math.random() * 2 ** 32) | 0
status.textContent =
  replay !== null && !fixture
    ? `No replay fixture named ${replay}. Seed ${seed}.`
    : fixture
      ? `Replaying ${replay} at seed ${seed}, in real time. Inputs land on display frames, so ticks can differ from the snapshot.`
      : `Seed ${seed}. Replay it with ?seed=${seed}, or in a terminal with pnpm demo --seed ${seed}.`

const runtime = createRuntime({
  creature,
  seed,
  tickHz: defaultTickHz,
  renderers: [
    createCanvasRenderer({
      context: canvas.getContext("2d")!,
      tickHz: defaultTickHz,
    }),
  ],
  onRendererError: (error) => {
    status.textContent = `The canvas failed and was detached: ${error}`
  },
})
createWebHost().run(
  fixture
    ? play(runtime, creature, fixture, (lines) => {
        log.textContent = lines.join("\n")
      })
    : runtime
)
