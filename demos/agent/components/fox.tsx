import type { Runtime } from "@openpet/core"
import { drawFace } from "@openpet/renderer-canvas"
import { useEffect, useRef, useState } from "react"
import { fitToDevicePixels } from "../../web/fit.ts"
import { startFox } from "../../web/fox/start.ts"
import { createViews } from "../../web/views.ts"
import { startRuntime } from "../openpet/runtime.ts"

/** @experimental */
export function Fox({ onReady }: { onReady(runtime: Runtime): void }) {
  const fox = useRef<HTMLCanvasElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState<string>()

  useEffect(() => {
    const face = canvas.current!
    const context = face.getContext("2d")!
    const unfit = fitToDevicePixels(face)
    let dispose: (() => void) | undefined
    let stopped = false
    void startFox(fox.current!).then((support) => {
      if (stopped) return
      if (support.state === "unavailable") setFallback(support.reason)
      const views = createViews({
        canvas: (values) => drawFace(context, values),
        fox: support.state === "ready" ? support.draw : undefined,
        shown: support.state === "ready" ? "fox" : "canvas",
      })
      const live = startRuntime(
        [...views.renderers.values()],
        (error, renderer) => {
          if (renderer !== views.renderers.get("fox")) {
            console.error(error)
            return
          }
          views.show("canvas")
          setFallback("The fox stopped drawing.")
        }
      )
      onReady(live.runtime)
      dispose = () => {
        live.stop()
        views.stop()
      }
    })
    return () => {
      stopped = true
      dispose?.()
      unfit()
    }
  }, [onReady])

  return (
    <>
      <canvas
        ref={fox}
        aria-label="The fox"
        style={{ visibility: fallback ? "hidden" : "visible" }}
      />
      <canvas
        ref={canvas}
        aria-label="The creature"
        style={{ visibility: fallback ? "visible" : "hidden" }}
      />
      {fallback && (
        <p className="absolute inset-x-4 bottom-3 text-center text-xs text-muted-foreground">
          {fallback} Showing the canvas face.
        </p>
      )}
    </>
  )
}
