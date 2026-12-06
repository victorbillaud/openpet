import { effect, frame, target } from "vgpu"
import type { Gpu, ShaderSource, Target } from "vgpu"
import type { FoxPose } from "./pose.ts"

export interface FoxShaders {
  readonly fox: ShaderSource
  readonly garden: ShaderSource
}

export interface FoxScene {
  /** Draws the fox in `pose` into a target of the scene's size. */
  draw(pose: FoxPose, into: Target): void
}

/** Draws the garden once at `size`, then the fox over it on every call. */
export function foxScene(
  gpu: Gpu,
  shaders: FoxShaders,
  size: readonly [width: number, height: number]
): FoxScene {
  const garden = target(gpu, { size })
  effect(gpu, shaders.garden, { set: { view: { size } } }).draw(garden)
  const fox = effect(gpu, shaders.fox, { set: { garden } })
  return {
    draw(pose, into) {
      fox.set({ pose })
      frame(gpu, (current) => current.pass(into, fox))
    },
  }
}
