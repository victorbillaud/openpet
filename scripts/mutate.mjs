import { spawn } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")

/** @typedef {[file: string, from: string, to: string]} Edit */

/** @type {{ name: string, edits: Edit[], projects: string[] }[]} */
const mutations = [
  {
    name: "the mixer ignores blend modes: the last proposal wins",
    edits: [
      [
        "packages/core/src/engine.ts",
        "values.reduce(blends[meta.blend].combine)",
        "values.at(-1)!",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "the mixer is quadratic per channel",
    edits: [
      [
        "packages/core/src/engine.ts",
        "for (const channel of [...metas.keys()].sort()) {",
        "for (const channel of [...metas.keys()].sort()) for (const _ of metas.keys()) {",
      ],
    ],
    projects: ["budget"],
  },
  {
    name: "a claim never releases",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (left === undefined || left <= 1) continue",
        "if (left === undefined) continue",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "the yawn claims face.breath and the base layer check is bypassed",
    edits: [
      [
        "packages/behaviors/src/yawn.ts",
        '"face.mouthOpenness": mouth,',
        '"face.mouthOpenness": mouth,\n  "face.breath": 0,',
      ],
      [
        "packages/behaviors/src/yawn.ts",
        '"face.mouthOpenness": faceProfile.channels["face.mouthOpenness"],',
        '"face.mouthOpenness": faceProfile.channels["face.mouthOpenness"],\n      "face.breath": faceProfile.channels["face.breath"],',
      ],
      [
        "packages/behaviors/src/yawn.ts",
        'claims: ["face.eyeOpenness", "face.mouthOpenness"]',
        'claims: ["face.eyeOpenness", "face.mouthOpenness", "face.breath"]',
      ],
      [
        "packages/core/src/engine.ts",
        "if (keeper !== undefined) {",
        "if (keeper === undefined && keeper !== undefined) {",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a profile channel may carry other metadata than its profile's",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (standard && !sameMeta(standard.meta, meta)) {",
        "if (standard && !sameMeta(standard.meta, standard.meta)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a channel may sit outside body.* and every profile",
    edits: [
      [
        "packages/core/src/engine.ts",
        '!channel.startsWith("body.")',
        '!channel.includes(".")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "linear interpolation ignores where it is between the frames",
    edits: [
      [
        "packages/renderer-canvas/src/interpolate.ts",
        "linear: (from, to, t) => from * (1 - t) + to * t,",
        "linear: (from) => from,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas eyes ignore their openness",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        'size * look.eye.ry * values["face.eyeOpenness"],',
        "size * look.eye.ry,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas face ignores the breath",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        'const breath = values["face.breath"]',
        "const breath = 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas mouth ignores its openness",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        'openDepth * values["face.mouthOpenness"]',
        "openDepth",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas jumps to the newest frame, as if only the latest mattered",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "position + step * (catchingUp ? catchUpSpeed : 1),",
        "newest,",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the canvas never plays a backlog faster than real time",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "step * (catchingUp ? catchUpSpeed : 1)",
        "step",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the canvas moves as far as its clock says after a stall",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "const step = stalled ? interval : elapsed",
        "const step = elapsed",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the canvas counts every draw of a slower display as a stall",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "interval = stalled ? 2 * interval : elapsed",
        "interval = stalled ? interval : elapsed",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas playhead starts on the newest frame",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "if (drawnAt === undefined) position = newest - 1",
        "if (drawnAt === undefined) position = newest",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the canvas catches up as soon as it trails by more than a tick",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "newest - position - step > catchUpFrom",
        "newest - position > 1",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the canvas never stops catching up",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "if (newest - position <= 1) catchingUp = false",
        "",
      ],
    ],
    projects: ["fidelity"],
  },
  {
    name: "the canvas eases the breath toward each new value",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "let catchingUp = false",
        "let catchingUp = false\n  let eased = 0",
      ],
      [
        "packages/renderer-canvas/src/renderer.ts",
        "drawFace(context, values)",
        'drawFace(context, { ...values, "face.breath": (eased += (values["face.breath"] - eased) * 0.15) })',
      ],
    ],
    projects: ["fidelity"],
  },
  {
    name: "a canvas that failed to draw is never detached",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "if (failure) throw failure.error",
        "if (failure) return",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the canvas trails without bound",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "if (frames.length === 0 || frame.tick - position > maxLag) {",
        "if (frames.length === 0) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas keeps drawing after stop",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "if (stopped) return",
        "if (stopped && !stopped) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host waits for a display frame before tick zero",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "frame()\n      return",
        "pending = requestFrame(frame)\n      return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host reads the real clock, not its own",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "runtime.advance(now())",
        "runtime.advance(performance.now())",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host's stop cancels nothing",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "stop: () => cancelFrame(pending)",
        "stop: () => {}",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host's stop cancels a stale frame id",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "pending = requestFrame(frame)",
        "requestFrame(frame)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host advances before requesting the next frame",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "pending = requestFrame(frame)\n        try {\n          runtime.advance(now())",
        "try {\n          runtime.advance(now())\n          pending = requestFrame(frame)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host passes its clock in microseconds",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "runtime.advance(now())",
        "runtime.advance(now() * 1000)",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "a renderer can widen the breath's range",
    edits: [
      [
        "packages/contract/src/index.ts",
        "range: Object.freeze([0, 2] as const),",
        "range: [0, 2] as const,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "channel metadata may differ in where its range starts",
    edits: [
      [
        "packages/core/src/engine.ts",
        "a.range[0] === b.range[0] &&",
        "true &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host keeps ticking a runtime that throws",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "cancelFrame(pending)\n          throw error",
        "throw error",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host's clock runs twice as fast",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "runtime.advance(now())",
        "runtime.advance(now() * 2)",
      ],
    ],
    projects: ["determinism"],
  },
]

/** @type {Map<string, string>} */
const originals = new Map()
/** @type {import("node:child_process").ChildProcess | undefined} */
let running

function restore() {
  for (const [file, source] of originals) {
    writeFileSync(join(root, file), source)
  }
  originals.clear()
}

for (const signal of /** @type {const} */ (["SIGINT", "SIGTERM"])) {
  process.on(signal, () => {
    running?.kill(signal)
    restore()
    process.exit(1)
  })
}

/** @param {Edit[]} edits */
function apply(edits) {
  for (const [file, from, to] of edits) {
    const path = join(root, file)
    const source = readFileSync(path, "utf8")
    if (source.split(from).length !== 2) {
      throw new Error(
        `${file} must contain exactly one ${JSON.stringify(from)}.`
      )
    }
    writeFileSync(path, source.replace(from, to))
  }
}

/**
 * @param {string} project
 * @returns {Promise<number | null>}
 */
function test(project) {
  return new Promise((resolve, reject) => {
    running = spawn("pnpm", ["vitest", "run", "--project", project], {
      cwd: root,
      stdio: "ignore",
    })
    running.on("error", reject)
    running.on("close", resolve)
  })
}

for (const project of new Set(mutations.flatMap(({ projects }) => projects))) {
  if ((await test(project)) !== 0) {
    console.error(
      `The ${project} tests fail without a mutation, so no mutation can be checked.`
    )
    process.exit(1)
  }
}

/** @type {string[]} */
const survivors = []
for (const { name, edits, projects } of mutations) {
  for (const [file] of edits) {
    if (!originals.has(file)) {
      originals.set(file, readFileSync(join(root, file), "utf8"))
    }
  }
  try {
    apply(edits)
    /** @type {string[]} */
    const failed = []
    for (const project of projects) {
      const status = await test(project)
      if (status !== null && status !== 0) failed.push(project)
    }
    const caught = failed.length === projects.length
    if (!caught) survivors.push(name)
    console.log(
      `${caught ? "caught" : "survived"}: ${name}. Failed: ${failed.join(", ") || "none"} of ${projects.join(", ")}.`
    )
  } finally {
    restore()
  }
}
process.exit(survivors.length ? 1 : 0)
