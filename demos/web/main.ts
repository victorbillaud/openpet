import { createRuntime, defaultTickHz } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import { creature } from "../creature.ts"

const canvas = document.querySelector("canvas")!
const status = document.querySelector("#status")!
canvas.width = canvas.clientWidth * devicePixelRatio
canvas.height = canvas.clientHeight * devicePixelRatio

const requested = new URLSearchParams(location.search).get("seed")
const seed =
  requested === null ? (Math.random() * 2 ** 32) | 0 : Number(requested)
status.textContent = `Seed ${seed}. Replay it with ?seed=${seed}, or in a terminal with pnpm demo --seed ${seed}.`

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
createWebHost().run(runtime)
