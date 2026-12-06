import { effect, frame, target } from "vgpu"
import type { Gpu, ShaderSource, Target } from "vgpu"
import type { FoxPose } from "./pose.ts"

export interface FoxShaders {
  readonly fox: ShaderSource
  readonly garden: ShaderSource
}

type Size = readonly [width: number, height: number]

export interface FoxScene {
  /** Draws the fox in `pose` into a target of the scene's size. */
  draw(pose: FoxPose, into: Target): void
  /** Sets the scene's size. The next draw draws the garden again at it. */
  resize(size: Size): void
}

/** Draws the garden once per size, then the fox over it on every call. */
export function foxScene(gpu: Gpu, shaders: FoxShaders, size: Size): FoxScene {
  const garden = target(gpu, { size })
  const backdrop = effect(gpu, shaders.garden)
  const fox = effect(gpu, shaders.fox, { set: { garden } })
  let wanted = size
  let drawn: Size | undefined
  return {
    draw(pose, into) {
      fox.set({ pose })
      frame(gpu, (current) => {
        if (drawn?.[0] !== wanted[0] || drawn[1] !== wanted[1]) {
          garden.resize(wanted)
          backdrop.set({ view: { size: wanted } })
          current.pass(garden, backdrop)
          drawn = wanted
        }
        current.pass(into, fox)
      })
    },
    resize(next) {
      wanted = next
    },
  }
}
