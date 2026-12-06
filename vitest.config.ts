import { defineConfig } from "vitest/config"

// These projects replay whole fixtures, in tests and in `beforeAll`:
// session-c's resume test takes ~4 s against the 5 s default.
const replayTimeout = 30_000
const replays = { testTimeout: replayTimeout, hookTimeout: replayTimeout }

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
          ...replays,
        },
      },
      {
        test: {
          name: "aliveness",
          include: ["tests/aliveness/**/*.test.ts"],
          ...replays,
        },
      },
      {
        test: {
          name: "fidelity",
          include: ["tests/fidelity/**/*.test.ts"],
          hookTimeout: replayTimeout,
        },
      },
      {
        test: {
          name: "budget",
          include: ["tests/budget/**/*.test.ts"],
          ...replays,
        },
      },
      { test: { name: "intents", include: ["tests/intents/**/*.test.ts"] } },
      { test: { name: "demo", include: ["tests/demo/**/*.test.ts"] } },
      {
        test: {
          name: "selection",
          include: ["tests/selection/**/*.test.ts"],
          ...replays,
        },
      },
      {
        test: {
          name: "attention",
          include: ["tests/attention/**/*.test.ts"],
          ...replays,
        },
      },
      {
        test: {
          name: "moments",
          include: ["tests/moments/**/*.test.ts"],
          ...replays,
        },
      },
    ],
  },
})
