import { prepareShader } from "@vgpu/wgsl/prepare"
import { init, surface } from "vgpu"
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
 * Starts the fox on `canvas`. Never rejects: a browser or device that can't
 * draw it resolves to unavailable, with the reason in one line.
 */
export async function startFox(canvas: HTMLCanvasElement): Promise<FoxSupport> {
  // TypeScript's DOM library has no WebGPU types yet.
  const { gpu: webgpu } = navigator as Navigator & {
    readonly gpu?: { requestAdapter(): Promise<unknown> }
  }
  if (!webgpu) return unavailable("This browser has no WebGPU.")
  try {
    if (!(await webgpu.requestAdapter())) {
      return unavailable("WebGPU found no adapter.")
    }
    // init takes vgpu's own adapter type, not the browser's, so it asks again.
    const gpu = await init()
    // With a listener, vgpu reports asynchronous errors here instead of the
    // console. The next draw throws the first one, so the runtime detaches the fox.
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
    return unavailable(`The fox failed to start: ${messageOf(error)}.`)
  }
}

const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).replace(/\.$/, "")
