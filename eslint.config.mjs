import { builtinModules } from "node:module"
import { defineConfig } from "eslint/config"
import tseslint from "typescript-eslint"

// The engine and behaviors must give the same timeline from the same seed and
// inputs on every host. These rules ban what breaks that: clocks, unseeded
// randomness, timers, I/O, asynchrony and math functions that engines may
// round differently. The determinism tests catch the rest.
const pureFiles = [
  "packages/contract/src/**/*.ts",
  "packages/core/src/**/*.ts",
  "packages/behaviors/src/**/*.ts",
]

const clockOrIo = "The engine and behaviors take time and inputs as arguments."

const approximated =
  "Engines may round this differently, so timelines drift between hosts. Use + - * / and Math.sqrt. See .agents/experts/engine-determinism/knowledge.md (Floating point)."

/** @type {import("eslint").Linter.Config} */
const purity = {
  files: pureFiles,
  rules: {
    "no-restricted-globals": [
      "error",
      ...[
        "Date",
        "performance",
        "setTimeout",
        "setInterval",
        "setImmediate",
        "clearTimeout",
        "clearInterval",
        "queueMicrotask",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "Promise",
        "fetch",
        "XMLHttpRequest",
        "WebSocket",
        "crypto",
        "console",
        "process",
        "globalThis",
        "window",
        "document",
        "navigator",
      ].map((name) => ({ name, message: clockOrIo })),
    ],
    "no-restricted-properties": [
      "error",
      {
        object: "Math",
        property: "random",
        message: "Draw randomness from the seed kept in the state.",
      },
      ...[
        "sin",
        "cos",
        "tan",
        "asin",
        "acos",
        "atan",
        "atan2",
        "sinh",
        "cosh",
        "tanh",
        "asinh",
        "acosh",
        "atanh",
        "exp",
        "expm1",
        "log",
        "log1p",
        "log2",
        "log10",
        "pow",
        "cbrt",
        "hypot",
      ].map((property) => ({
        object: "Math",
        property,
        message: approximated,
      })),
    ],
    "no-restricted-syntax": [
      "error",
      {
        selector: ":function[async=true]",
        message: "Engine steps and behaviors are synchronous.",
      },
      {
        selector: "AwaitExpression",
        message: "Engine steps and behaviors are synchronous.",
      },
      {
        selector: "ImportExpression",
        message: "Engine steps and behaviors are synchronous.",
      },
      {
        selector:
          "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
        message: approximated,
      },
      {
        selector:
          "Identifier[name='Math']:not(MemberExpression > Identifier.object)",
        message:
          "Write Math.name in full, so the lint sees which function is called.",
      },
      {
        selector:
          "Program > VariableDeclaration[kind!='const'], Program > ExportNamedDeclaration > VariableDeclaration[kind!='const']",
        message: "Keep state in the creature's state, not in the module.",
      },
    ],
    "no-restricted-imports": [
      "error",
      {
        paths: builtinModules.map((name) => ({ name, message: clockOrIo })),
        patterns: [{ regex: "^node:", message: clockOrIo }],
      },
    ],
  },
}

export default defineConfig(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/coverage/**"] },
  tseslint.configs.recommended,
  purity
)
