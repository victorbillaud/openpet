import { createLifecyclePort } from "@openpet/agent-kit"
import { breathing } from "@openpet/behaviors"
import { bridgeAgUi } from "@openpet/bridge-ag-ui"
import type { Renderer } from "@openpet/contract"
import { createRuntime, type Creature } from "@openpet/core"

const breaths = new Set<number | undefined>()
const recorder: Renderer = {
  contract: 1,
  render({ channels }) {
    breaths.add(channels["reflex.breath"])
  },
}
const creature: Creature = {
  behaviors: [breathing()],
  intents: { feel: ["pleased"] },
}
const runtime = createRuntime({ creature, seed: 1, renderers: [recorder] })
const port = createLifecyclePort(runtime, creature.intents, () => {})
port.send({ type: "session.start" })
for (let now = 0; now <= 5000; now += 50) runtime.advance(now)
if (breaths.size < 10) throw new Error("The creature's breath doesn't change.")

export { bridgeAgUi, port }
