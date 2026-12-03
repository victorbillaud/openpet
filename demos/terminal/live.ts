import { parseArgs } from "node:util"
import { createRuntime } from "@openpet/core"
import { createTerminalHost } from "@openpet/host-terminal"
import { createTextFaceRenderer } from "@openpet/renderer-text-face"
import { creature } from "../creature.ts"

const { values } = parseArgs({
  options: {
    seed: { type: "string" },
    seconds: { type: "string" },
  },
})
const seed =
  values.seed === undefined
    ? (Math.random() * 2 ** 32) | 0
    : Number(values.seed)

console.log(`Seed ${seed}. Replay it with pnpm demo --seed ${seed}.`)
const host = createTerminalHost()
const runtime = createRuntime({
  creature,
  seed,
  renderers: [createTextFaceRenderer(host.write)],
  onRendererError: (error) =>
    host.write(`The text face failed and was detached: ${error}`),
})
const { stop } = host.run(runtime)
if (values.seconds) setTimeout(stop, Number(values.seconds) * 1000).unref()
