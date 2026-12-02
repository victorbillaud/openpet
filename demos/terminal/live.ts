import { parseArgs } from "node:util"
import { createRuntime } from "@openpet/core"
import { createTerminalHost } from "@openpet/host-terminal"
import { createTextFaceRenderer } from "@openpet/renderer-text-face"
import { creature } from "./creature.ts"

const { values } = parseArgs({
  options: {
    seed: { type: "string", default: "7" },
    seconds: { type: "string" },
  },
})
const seed = Number(values.seed)
if (!Number.isInteger(seed)) throw new Error("--seed takes a whole number.")

const host = createTerminalHost()
const runtime = createRuntime({
  creature,
  seed,
  renderers: [createTextFaceRenderer(host.write)],
})
const { stop } = host.run(runtime)
if (values.seconds) setTimeout(stop, Number(values.seconds) * 1000).unref()
