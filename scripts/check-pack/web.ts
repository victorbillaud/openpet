import { createLifecyclePort } from "@openpet/agent-kit"
import { blink, breathing } from "@openpet/behaviors"
import { bridgeAgUi } from "@openpet/bridge-ag-ui"
import { contractVersion } from "@openpet/contract"
import { createRuntime, type Creature } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { createPlayhead } from "@openpet/playhead"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import { createCssRenderer } from "@openpet/renderer-css"

const creature: Creature = { behaviors: [breathing(), blink()] }
const context = document.createElement("canvas").getContext("2d")!
const runtime = createRuntime({
  creature,
  seed: 1,
  renderers: [
    createCanvasRenderer({ context }),
    createCssRenderer({ element: document.body }),
  ],
})
const port = createLifecyclePort(runtime, creature.intents, () => {})
const run = createWebHost().run(runtime)

export { bridgeAgUi, contractVersion, createPlayhead, port, run }
