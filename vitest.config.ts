import { defineConfig } from "vitest/config"

// These projects replay whole fixtures: session-c's resume test takes ~4 s against the 5 s default.
const replayTimeout = 30_000

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      { test: { name: "unit", include: ["packages/*/test/**/*.test.ts"] } },
      { test: { name: "scripts", include: ["scripts/test/**/*.test.ts"] } },
      {
        test: {
          name: "determinism",
          include: ["tests/determinism/**/*.test.ts"],
          testTimeout: replayTimeout,
        },
      },
      {
        test: {
          name: "aliveness",
          include: ["tests/aliveness/**/*.test.ts"],
          testTimeout: replayTimeout,
        },
      },
      { test: { name: "fidelity", include: ["tests/fidelity/**/*.test.ts"] } },
      {
        test: {
          name: "budget",
          include: ["tests/budget/**/*.test.ts"],
          testTimeout: replayTimeout,
        },
      },
      { test: { name: "intents", include: ["tests/intents/**/*.test.ts"] } },
      { test: { name: "demo", include: ["tests/demo/**/*.test.ts"] } },
      {
        test: {
          name: "selection",
          include: ["tests/selection/**/*.test.ts"],
          testTimeout: replayTimeout,
        },
      },
      {
        test: {
          name: "attention",
          include: ["tests/attention/**/*.test.ts"],
          testTimeout: replayTimeout,
        },
      },
      {
        test: {
          name: "moments",
          include: ["tests/moments/**/*.test.ts"],
          testTimeout: replayTimeout,
        },
      },
    ],
  },
})
