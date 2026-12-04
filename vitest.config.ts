import { defineConfig } from "vitest/config"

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
        },
      },
      {
        test: { name: "aliveness", include: ["tests/aliveness/**/*.test.ts"] },
      },
      { test: { name: "fidelity", include: ["tests/fidelity/**/*.test.ts"] } },
      { test: { name: "budget", include: ["tests/budget/**/*.test.ts"] } },
      { test: { name: "intents", include: ["tests/intents/**/*.test.ts"] } },
    ],
  },
})
