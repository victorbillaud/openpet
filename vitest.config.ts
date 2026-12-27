import { defineConfig } from "vitest/config"

// These projects replay whole fixtures, in tests and in `beforeAll`:
// a long session takes seconds, and several times that on a slow CI runner.
const replayTimeout = 60_000
// A `beforeAll` may replay a long fixture several times: about 7 s on a fast
// machine, and a describe body, where this ran before, had no limit.
const setupTimeout = 120_000
const replays = { testTimeout: replayTimeout, hookTimeout: setupTimeout }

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
          hookTimeout: setupTimeout,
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
      { test: { name: "mind", include: ["tests/mind/**/*.test.ts"] } },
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
          name: "babble",
          include: ["tests/babble/**/*.test.ts"],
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
      {
        test: {
          name: "honesty",
          include: ["tests/honesty/**/*.test.ts"],
          ...replays,
        },
      },
    ],
  },
})
