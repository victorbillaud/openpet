import type { Renderer } from "@openpet/contract"
import { createRuntime, defaultTickHz } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { createCanvasRenderer } from "@openpet/renderer-canvas"
import { prepareShader } from "@vgpu/wgsl/prepare"
import {
  effect,
  init,
  surface,
  type Gpu,
  type ShaderSource,
  type Target,
} from "vgpu"
import type { Fixture } from "../../tests/replay/inputs.ts"
import { creature } from "../creature.ts"
import type { RendererKind, ShaderFailure } from "./fallback.ts"
import { createShaderRenderer } from "./mochi/renderer.ts"
import { mochiWgsl } from "./mochi/shader.ts"
import { play, type Playback } from "./play.ts"

/** vgpu's code for a failed `init()` once `navigator.gpu` exists: no adapter. */
const noAdapter = "VGPU-RING1-UNSUPPORTED"

/** What every run's shader renderer draws with. It lives as long as the page. */
export interface Shading {
  readonly gpu: Gpu
  readonly target: Target
  readonly source: ShaderSource
}

/**
 * Starts WebGPU on `canvas` and compiles Mochi's shader for it, so a shader
 * that doesn't compile is caught here rather than drawn black.
 */
export async function startGpu(
  canvas: HTMLCanvasElement
): Promise<Shading | { readonly failure: ShaderFailure }> {
  // Browsers hide WebGPU on a page served over plain HTTP from another host.
  if (!isSecureContext) return { failure: { stage: "insecure" } }
  if (!("gpu" in navigator)) return { failure: { stage: "webgpu" } }
  let gpu: Gpu | undefined
  let stage: "init" | "compile" = "init"
  try {
    gpu = await init()
    stage = "compile"
    const source = prepareShader(mochiWgsl)
    const target = surface(gpu, canvas)
    const mochi = effect(gpu, source, { label: "mochi" })
    try {
      await mochi.compile(target)
    } finally {
      mochi.dispose()
    }
    return { gpu, target, source }
  } catch (error) {
    gpu?.dispose()
    if (stage === "init" && (error as { code?: unknown }).code === noAdapter) {
      return { failure: { stage: "adapter" } }
    }
    return { failure: { stage, error } }
  }
}

export function startRun(options: {
  readonly canvas: HTMLCanvasElement
  readonly shader?: Shading
  readonly seed: number
  readonly replay?: {
    readonly fixture: Fixture
    readonly watch: (playback: Playback) => void
  }
  readonly onRendererError: (kind: RendererKind, error: unknown) => void
}): { stop(): void; show(kind: RendererKind): void } {
  const { canvas, shader, seed, replay, onRendererError } = options
  const drawing = createCanvasRenderer({
    context: canvas.getContext("2d")!,
    tickHz: defaultTickHz,
  })
  const shading =
    shader && createShaderRenderer({ ...shader, tickHz: defaultTickHz })
  const kinds = new Map<Renderer, RendererKind>([[drawing, "canvas"]])
  if (shading) kinds.set(shading, "shader")
  const runtime = createRuntime({
    creature,
    seed,
    tickHz: defaultTickHz,
    renderers: [...kinds.keys()],
    onRendererError: (error, renderer) =>
      onRendererError(kinds.get(renderer)!, error),
  })
  const run = createWebHost().run(
    replay
      ? play(runtime, creature, replay.fixture, () => {}, replay.watch)
      : runtime
  )
  return {
    stop() {
      run.stop()
      // The renderers draw on their own clocks, so stopping the host leaves them drawing.
      drawing.stop()
      shading?.stop()
    },
    show(kind) {
      shading?.setVisible(kind === "shader")
    },
  }
}
