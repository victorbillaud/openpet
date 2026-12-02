import { writeFileSync } from "node:fs"
import { parseArgs } from "node:util"
import { record, serializeTimeline } from "@openpet/testing"
import { creature } from "./creature.ts"

const { values } = parseArgs({
  options: {
    seed: { type: "string", default: "7" },
    seconds: { type: "string", default: "60" },
    out: { type: "string", default: "timeline.jsonl" },
  },
})
const seed = Number(values.seed)
const seconds = Number(values.seconds)
if (!Number.isInteger(seed)) throw new Error("--seed takes a whole number.")
if (!(seconds > 0)) throw new Error("--seconds takes a positive number.")

const timeline = record(creature, { seed, seconds })
writeFileSync(values.out, serializeTimeline(timeline))
console.log(`Wrote ${timeline.frames.length} frames to ${values.out}.`)
