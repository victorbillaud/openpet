import type { Runtime } from "@openpet/core"

/** @experimental */
export interface WebHost {
  /** Ticks the runtime on every display frame until `stop`. */
  run(runtime: Runtime): { stop(): void }
}

/**
 * @experimental A clock and a tick scheduler for the browser, no inputs yet.
 * A hidden tab gets no display frames, so the runtime skips that gap.
 */
export function createWebHost(
  options: {
    readonly now?: () => number
    readonly requestFrame?: (callback: () => void) => number
    readonly cancelFrame?: (id: number) => void
  } = {}
): WebHost {
  const {
    now = () => performance.now(),
    requestFrame = requestAnimationFrame,
    cancelFrame = cancelAnimationFrame,
  } = options
  return {
    run(runtime) {
      let pending = 0
      // Request before advancing: a renderer that requests its own frame while
      // rendering then runs after the host in each display frame, and draws
      // the frames that display frame produced.
      function frame() {
        pending = requestFrame(frame)
        try {
          runtime.advance(now())
        } catch (error) {
          cancelFrame(pending)
          throw error
        }
      }
      frame()
      return { stop: () => cancelFrame(pending) }
    },
  }
}
