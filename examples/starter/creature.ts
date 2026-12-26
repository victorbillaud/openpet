import type { Creature } from "@openpet/core"

export const creature: Creature = {
  behaviors: [],
  appraisal: {
    "turn.started": {
      energy: 0.15,
      recoveryMs: 0,
      holdsUntil: ["turn.ended", "turn.failed", "turn.cancelled"],
      holdCapMs: 960_000,
    },
    "turn.ended": { energy: -0.1 },
    "tool.started": { energy: 0.05, recoveryMs: 10_000 },
    "tool.succeeded": { pleasantness: 0.05, recoveryMs: 10_000 },
    "tool.failed": { pleasantness: -0.1, energy: 0.1 },
    "turn.failed": { pleasantness: -0.1, energy: 0.1 },
    "approval.requested": {
      energy: 0.3,
      holdsUntil: ["approval.granted", "approval.denied"],
    },
  },
  moments: {
    failingRepeatedly: {
      on: "tool.failed",
      counts: "tool.failed",
      atLeast: 3,
      cooldownMs: 40_000,
    },
    recovered: {
      on: "tool.succeeded",
      counts: "tool.failed",
      atLeast: 1,
      cooldownMs: 0,
      releases: true,
    },
  },
  clips: {
    wince: { toward: { pleasantness: -1, energy: 0 }, lengthMs: 800 },
    relief: { toward: { pleasantness: 1, energy: 0 }, lengthMs: 1500 },
    brighten: { toward: { pleasantness: 1, energy: 0.5 }, lengthMs: 1200 },
  },
  pools: {
    failingRepeatedly: { reactions: ["wince"] },
    recovered: { reactions: ["relief", "brighten"] },
  },
  intents: {
    feel: ["pleased", "curious", "puzzled", "concerned", "calm"],
    look: ["user", "work"],
    do: ["brighten", "relief"],
    emoji: "default",
  },
}
