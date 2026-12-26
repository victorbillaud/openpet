import { createLifecyclePort } from "@openpet/agent-kit"
import { breathing, lipsync, smile } from "@openpet/behaviors"
import { bridgeAgUi } from "@openpet/bridge-ag-ui"
import type { Renderer } from "@openpet/contract"
import { createRuntime, type Creature } from "@openpet/core"

declare const console: { log(line: string): void }

const recorder: Renderer = {
  contract: 1,
  render: (frame, events) => console.log(JSON.stringify({ ...frame, events })),
}
const creature: Creature = {
  behaviors: [breathing(), lipsync(), smile()],
  babble: true,
  intents: { feel: ["pleased"] },
}
const runtime = createRuntime({ creature, seed: 1, renderers: [recorder] })
let now = 0

function live() {
  for (const end = now + 1000; now < end; now += 50) runtime.advance(now)
}

function* turn() {
  const run = { threadId: "thread", runId: "run" }
  const message = { messageId: "message", role: "assistant" }
  const call = { toolCallId: "call", toolCallName: "test" }
  for (const event of [
    { type: "RUN_STARTED", ...run },
    { type: "TOOL_CALL_START", ...call },
    { type: "TOOL_CALL_RESULT", ...call, messageId: "result", content: "" },
    { type: "TEXT_MESSAGE_START", ...message },
    { type: "TEXT_MESSAGE_CONTENT", ...message, delta: "<feel plea" },
    {
      type: "TEXT_MESSAGE_CONTENT",
      ...message,
      delta: "sed clearly/>All good.",
    },
    { type: "TEXT_MESSAGE_END", ...message },
    { type: "RUN_FINISHED", ...run },
  ]) {
    yield event
    live()
  }
}

live()
const port = createLifecyclePort(runtime, creature.intents)
await bridgeAgUi(port, turn())
now += 5000 // A gap, which the runtime skips.
live()
