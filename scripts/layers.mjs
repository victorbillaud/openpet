// The dependency rules. Each layer lists the layers its source may import, its
// own included if its packages may import each other; `typeImports` may be
// imported with `import type` only, and `platform` allows the host platform's
// built-in modules. Changing a rule is a design change.

/** @typedef {{ imports: string[], typeImports?: string[], platform?: boolean }} Layer */

/** @type {Record<string, Layer>} */
const layers = {
  contract: { imports: [] },
  core: { imports: ["contract"] },
  behaviors: { imports: ["core"] },
  "agent-kit": { imports: ["contract"], typeImports: ["core"] },
  bridge: { imports: ["agent-kit", "bridge"] },
  host: { imports: ["core", "contract", "host"], platform: true },
  playhead: { imports: ["contract"] },
  renderer: { imports: ["contract", "playhead"] },
  manifest: { imports: ["core"] },
  testing: { imports: ["core", "contract"] },
}

const singles = [
  "contract",
  "core",
  "behaviors",
  "agent-kit",
  "playhead",
  "testing",
]
const families = {
  "bridge-": "bridge",
  "host-": "host",
  "renderer-": "renderer",
}

/** @param {string} unit A package folder name, or `examples`. */
function layerOf(unit) {
  if (unit === "examples") return "manifest"
  if (singles.includes(unit)) return unit
  const prefix = Object.keys(families).find((p) => unit.startsWith(p))
  return prefix
    ? families[/** @type {keyof typeof families} */ (prefix)]
    : undefined
}

export { layerOf, layers }
