import type { Frame } from "@openpet/contract"
import { prepareShader } from "@vgpu/wgsl/prepare"
import type { GpuErrorListener } from "vgpu"
import { init, target } from "vgpu/mock"
import { describe, expect, test } from "vitest"
import { creature } from "../../demos/creature.ts"
import { createShaderRenderer } from "../../demos/web/mochi/renderer.ts"
import { mochiWgsl } from "../../demos/web/mochi/shader.ts"
import { firstDifference } from "../first-difference.ts"

// This repo has no WebGPU types, so vgpu's come through as `any`.
type LostInfo = { readonly message: string; readonly reason: string }

const tickHz = 60
const tickMs = 1000 / tickHz

const source = prepareShader(mochiWgsl)
const mochi = source.reflection.bindings.find(
  (binding) => binding.name === "mochi"
)!.layout!

/** One write of the `Mochi` struct, read as the shader reads it: by its own reflection. */
function decode(bytes: Uint8Array): Record<string, number | number[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Object.fromEntries(
    mochi.members!.map(({ name, offset, type }) => {
      const element = type.kind === "vector" ? type.element : type
      if (element.kind !== "scalar" || element.name !== "f32") {
        throw new Error(`${name} isn't f32 or a vector of f32`)
      }
      const read = (i: number) => view.getFloat32(offset + 4 * i, true)
      return [
        name,
        type.kind === "vector"
          ? Array.from({ length: type.width }, (_, i) => read(i))
          : read(0),
      ]
    })
  )
}

/** `raise` and `loseDevice` stand in for gpu errors and device loss, which the mock can't produce. */
async function setup(size: readonly [number, number] = [64, 32]) {
  const gpu = await init()
  const surface = target(gpu, { size })
  const writes: Uint8Array[] = []
  const queue = gpu.device.gpu.queue
  const writeBuffer = queue.writeBuffer.bind(queue)
  queue.writeBuffer = (
    buffer: { readonly label: string },
    offset: number,
    data: unknown,
    dataOffset = 0,
    length?: number
  ) => {
    if (buffer.label === "vgpu.frame.uniforms") {
      if (!(data instanceof ArrayBuffer)) throw new Error("not an ArrayBuffer")
      writes.push(
        new Uint8Array(data.slice(dataOffset, dataOffset + mochi.size!))
      )
    }
    writeBuffer(buffer, offset, data, dataOffset, length)
  }
  const listeners: GpuErrorListener[] = []
  const onError = gpu.onError.bind(gpu)
  gpu.onError = (listener) => {
    listeners.push(listener)
    const unsubscribe = onError(listener)
    return () => {
      listeners.splice(listeners.indexOf(listener), 1)
      unsubscribe()
    }
  }
  let loseDevice!: (info: LostInfo) => void
  Object.defineProperty(gpu, "lost", {
    value: new Promise<LostInfo>((resolve) => (loseDevice = resolve)),
  })
  let time = 0
  let pending: (() => void)[] = []
  const renderer = createShaderRenderer({
    gpu,
    target: surface,
    source,
    tickHz,
    now: () => time,
    requestFrame: (draw) => pending.push(draw),
  })
  return {
    gpu,
    surface,
    renderer,
    writes,
    sent: () => writes.map(decode),
    raise: (error: unknown) => {
      for (const listener of [...listeners]) listener(error as never)
    },
    loseDevice,
    listening: () => listeners.length,
    display(ms = tickMs) {
      time += ms
      const due = pending
      pending = []
      for (const draw of due) draw()
    },
  }
}

async function inputsFor(channels: Frame["channels"]) {
  const { renderer, display, sent } = await setup()
  renderer.render({ tick: 0, channels })
  display()
  const [inputs, ...rest] = sent()
  expect(rest).toEqual([])
  return inputs!
}

const geometry = ["breath", "eyeOpenness", "mouthCurve", "mouthOpenness"]
const { pleasantness: basePleasantness, energy: baseEnergy } =
  creature.character!.baseline

describe("the shader renderer", () => {
  test("declares the face and the affect as its capabilities", async () => {
    const { renderer } = await setup()
    expect(renderer.capabilities).toEqual({
      channels: [
        "face.breath",
        "face.eyeOpenness",
        "face.mouthCurve",
        "face.mouthOpenness",
        "affect.pleasantness",
        "affect.energy",
      ],
    })
  })

  test("sends nothing before its first frame", async () => {
    const { display, writes } = await setup()
    display()
    expect(writes).toEqual([])
  })

  test.each([1, 0, 0.4])("sends eyes open at %d as they came", async (eyes) => {
    expect((await inputsFor({ "face.eyeOpenness": eyes })).eyeOpenness).toBe(
      Math.fround(eyes)
    )
  })

  test.each([-1, 0, 1, -0.4])(
    "sends a mouth curve of %d as it came",
    async (curve) => {
      expect((await inputsFor({ "face.mouthCurve": curve })).mouthCurve).toBe(
        Math.fround(curve)
      )
    }
  )

  test.each([0, 1, 0.3])(
    "sends a mouth open at %d as it came",
    async (open) => {
      expect(
        (await inputsFor({ "face.mouthOpenness": open })).mouthOpenness
      ).toBe(Math.fround(open))
    }
  )

  test.each([0, 1, 2, 1.5])(
    "sends a breath of %d as it came",
    async (breath) => {
      expect((await inputsFor({ "face.breath": breath })).breath).toBe(
        Math.fround(breath)
      )
    }
  )

  test("sends the values halfway between two frames at half a tick", async () => {
    const { renderer, display, sent } = await setup()
    renderer.render({
      tick: 0,
      channels: { "face.eyeOpenness": 1, "face.mouthCurve": -1 },
    })
    renderer.render({
      tick: 1,
      channels: { "face.eyeOpenness": 0, "face.mouthCurve": 1 },
    })
    display()
    display(tickMs / 2)
    const halfway = sent()[1]!
    expect(halfway.eyeOpenness).toBeCloseTo(0.5, 6)
    expect(halfway.mouthCurve).toBeCloseTo(0, 6)
  })

  test("sends the target's size as the resolution, also after a resize", async () => {
    const { renderer, surface, display, sent } = await setup([64, 32])
    renderer.render({ tick: 0, channels: {} })
    display()
    surface.resize([300, 120])
    renderer.render({ tick: 1, channels: {} })
    display()
    expect(sent().map((inputs) => inputs.resolution)).toEqual([
      [64, 32],
      [300, 120],
    ])
  })

  test("sends a missing channel at its rest", async () => {
    const inputs = await inputsFor({})
    expect(inputs.breath).toBe(0)
    expect(inputs.eyeOpenness).toBe(1)
    expect(inputs.mouthCurve).toBe(0)
    expect(inputs.mouthOpenness).toBe(0)
    expect(inputs.warmth).toBeCloseTo(0.5, 6)
    expect(inputs.glow).toBeCloseTo(0.5, 6)
  })

  test("ignores the channels it doesn't read", async () => {
    const face = { "face.breath": 0.7, "affect.energy": 0.3 }
    expect(
      await inputsFor({ ...face, "body.tail": 0.9, "face.ears": 1 })
    ).toEqual(await inputsFor(face))
  })

  describe("shapes the look with the affect, and never the geometry", () => {
    test.each([
      [-1, 0, 0],
      [-0.5, 0, 0.2],
      [0, 0.05, 0.5],
      [basePleasantness, 0.15, 0.56],
      [0.5, 0.55, 0.8],
      [1, 1, 1],
    ])(
      "pleasantness %d gives a blush of %d and a warmth of %d",
      async (pleasantness, blush, warmth) => {
        const inputs = await inputsFor({ "affect.pleasantness": pleasantness })
        expect(inputs.blush).toBeCloseTo(blush, 6)
        expect(inputs.warmth).toBeCloseTo(warmth, 6)
        expect(inputs.glow).toBeCloseTo(0.5, 6)
      }
    )

    test.each([
      [-1, 0],
      [-0.5, 0.2],
      [baseEnergy, 0.5],
      [0.5, 0.8],
      [1, 1],
    ])("energy %d gives a glow of %d", async (energy, glow) => {
      const inputs = await inputsFor({ "affect.energy": energy })
      expect(inputs.glow).toBeCloseTo(glow, 6)
      expect(inputs.warmth).toBeCloseTo(0.5, 6)
    })

    test("keeps every affect input inside 0 to 1, and leaves the geometry alone", async () => {
      const face = {
        "face.breath": 1.2,
        "face.eyeOpenness": 0.6,
        "face.mouthCurve": -0.3,
        "face.mouthOpenness": 0.2,
      }
      const plain = await inputsFor(face)
      for (const pleasantness of [-1, -0.2, 0, 0.3, 1]) {
        for (const energy of [-1, 0, 1]) {
          const inputs = await inputsFor({
            ...face,
            "affect.pleasantness": pleasantness,
            "affect.energy": energy,
          })
          for (const name of ["blush", "warmth", "glow"]) {
            expect(inputs[name]).toBeGreaterThanOrEqual(0)
            expect(inputs[name]).toBeLessThanOrEqual(1)
          }
          for (const name of geometry) expect(inputs[name]).toBe(plain[name])
        }
      }
    })
  })

  test("sends the same bytes in the same order on two fresh gpus", async () => {
    const runs = await Promise.all([setup(), setup()])
    for (const { renderer, display } of runs) {
      let tick = 0
      for (let i = 0; i < 120; i++) {
        const arriving = i % 3 === 1 ? 0 : i % 3 === 2 ? 2 : 1
        for (let k = 0; k < arriving; k++, tick++) {
          renderer.render({
            tick,
            channels: {
              "face.breath": (tick % 40) / 20,
              "face.eyeOpenness": ((tick * 7) % 11) / 10,
              "affect.pleasantness": ((tick % 9) - 4) / 4,
              "affect.energy": ((tick % 5) - 2) / 2,
            },
          })
        }
        display(tickMs + ((i % 5) - 2) * 0.05)
      }
    }
    const [a, b] = runs.map(({ writes }) =>
      writes.map((bytes) => Buffer.from(bytes).toString("hex")).join("\n")
    )
    expect(a!.split("\n").length).toBeGreaterThan(100)
    expect(firstDifference(a!, b!)).toBeUndefined()
  })

  test("sends nothing while hidden, then the current position once shown", async () => {
    const hidden = await setup()
    const shown = await setup()
    const ramp = (tick: number) => ({
      tick,
      channels: { "face.breath": tick / 100 },
    })
    hidden.renderer.setVisible(false)
    for (let tick = 0; tick < 60; tick++) {
      for (const { renderer, display } of [hidden, shown]) {
        renderer.render(ramp(tick))
        display()
      }
    }
    expect(hidden.writes).toEqual([])
    hidden.renderer.setVisible(true)
    for (const { renderer, display } of [hidden, shown]) {
      renderer.render(ramp(60))
      display()
    }
    expect(hidden.sent()).toEqual([shown.sent().at(-1)])
    expect(hidden.sent()[0]!.breath).toBeGreaterThan(0.5)
  })

  test("after a draw that throws, render throws its error", async () => {
    const { gpu, renderer, display } = await setup()
    renderer.render({ tick: 0, channels: {} })
    display()
    gpu.dispose()
    renderer.render({ tick: 1, channels: {} })
    display()
    expect(() => renderer.render({ tick: 2, channels: {} })).toThrow(
      /after gpu.dispose\(\)/
    )
  })

  test.each([
    ["an asynchronous gpu error", "raise"],
    ["a lost device", "loseDevice"],
  ] as const)(
    "after %s, render throws it, even while hidden",
    async (_, failure) => {
      const shader = await setup()
      shader.renderer.render({ tick: 0, channels: {} })
      shader.display()
      shader.renderer.setVisible(false)
      if (failure === "raise") shader.raise(new Error("device gone"))
      else shader.loseDevice({ message: "device gone", reason: "unknown" })
      await Promise.resolve()
      shader.renderer.render({ tick: 1, channels: {} })
      shader.display()
      expect(() => shader.renderer.render({ tick: 2, channels: {} })).toThrow(
        /device gone/
      )
    }
  )

  test("stops listening to the gpu once stopped, and leaves the target to its owner", async () => {
    const { renderer, surface, display, writes, listening } = await setup()
    const destroyed: unknown[] = []
    surface.onDestroy((target) => destroyed.push(target))
    expect(listening()).toBe(1)
    renderer.render({ tick: 0, channels: {} })
    display()
    renderer.stop()
    renderer.render({ tick: 1, channels: {} })
    display()
    expect(writes).toHaveLength(1)
    expect(listening()).toBe(0)
    expect(destroyed).toEqual([])
  })
})
