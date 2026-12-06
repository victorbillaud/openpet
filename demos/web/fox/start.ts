import { prepareShader } from "@vgpu/wgsl/prepare"
import { init, surface, type Gpu } from "vgpu"
import type { Draw } from "../views.ts"
import fox from "./fox.wgsl"
import garden from "./garden.wgsl"
import { foxPose, restPose } from "./pose.ts"
import { foxScene } from "./scene.ts"

export type FoxSupport =
  | { readonly state: "ready"; readonly draw: Draw }
  | { readonly state: "unavailable"; readonly reason: string }

const unavailable = (reason: string): FoxSupport => ({
  state: "unavailable",
  reason,
})

/**
 * Never rejects: a browser or device that can't draw the fox resolves to
 * unavailable.
 */
export async function startFox(canvas: HTMLCanvasElement): Promise<FoxSupport> {
  // TypeScript's DOM library has no WebGPU types yet.
  const { gpu: webgpu } = navigator as Navigator & {
    readonly gpu?: { requestAdapter(): Promise<unknown> }
  }
  if (!webgpu) return unavailable("This browser has no WebGPU.")
  let gpu: Gpu | undefined
  try {
    if (!(await webgpu.requestAdapter())) {
      return unavailable("WebGPU found no adapter.")
    }
    // init takes vgpu's own adapter type, not the browser's, so it asks again.
    gpu = await init()
    // With a listener, vgpu reports asynchronous errors here instead of the
    // console.
    let failure: { readonly error: unknown } | undefined
    gpu.onError((error) => (failure ??= { error }))
    const view = surface(gpu, canvas, { dpr: [1, 2] })
    const scene = foxScene(
      gpu,
      { fox: prepareShader(fox), garden: prepareShader(garden) },
      view.size
    )
    view.onResize(({ width, height }) => scene.resize([width, height]))
    scene.draw(restPose, view)
    await gpu.settled()
    if (failure) throw failure.error
    return {
      state: "ready",
      draw(values) {
        if (failure) throw failure.error
        scene.draw(foxPose(values), view)
      },
    }
  } catch (error) {
    gpu?.dispose()
    return unavailable(`The fox failed to start: ${messageOf(error)}.`)
  }
}

const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).replace(/\.$/, "")
