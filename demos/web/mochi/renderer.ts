import type { Renderer } from "@openpet/contract"
import { effect, frame, type Gpu, type ShaderSource, type Target } from "vgpu"
import { createPlayhead, restOf } from "../playhead.ts"
import { channels, shaderInputs, type MochiValues } from "./inputs.ts"

const resting = Object.fromEntries(
  Object.entries(channels).map(([channel, meta]) => [channel, restOf(meta)])
) as MochiValues

/**
 * Draws Mochi with `source`, her prepared fragment shader, on `target`, played with the canvas
 * renderer's playhead. While hidden, the playhead keeps following the frames
 * and nothing reaches the GPU. After a draw that throws, an asynchronous gpu
 * error or a lost device, `render` throws, so the runtime detaches the
 * renderer. It never disposes the target, which belongs to its owner.
 */
export function createShaderRenderer(options: {
  readonly gpu: Gpu
  readonly target: Target
  readonly source: ShaderSource
  readonly tickHz: number
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void; setVisible(visible: boolean): void } {
  const { gpu, target, source, ...clock } = options
  const mochi = effect(gpu, source, {
    label: "mochi",
    set: { mochi: shaderInputs(resting, target.size) },
  })
  let visible = true
  let failure: { readonly error: unknown } | undefined
  const unsubscribe = gpu.onError((error) => {
    failure ??= { error }
  })
  void gpu.lost.then((info) => {
    failure ??= { error: new Error(`The GPU was lost: ${info.message}`) }
  })
  const playhead = createPlayhead({
    channels,
    ...clock,
    draw(values) {
      if (failure) throw failure.error
      if (!visible) return
      frame(gpu, (current) => {
        // Read here: vgpu resizes a surface at the frame boundary, before this.
        mochi.set({ mochi: shaderInputs(values, target.size) })
        current.pass(target, mochi)
      })
    },
  })
  return {
    ...playhead,
    setVisible(next) {
      visible = next
    },
    stop() {
      playhead.stop()
      unsubscribe()
      mochi.dispose()
    },
  }
}
