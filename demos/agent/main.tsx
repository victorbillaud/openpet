import { createRuntime, defaultTickHz, type Runtime } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { drawFace } from "@openpet/renderer-canvas"
import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { creature } from "../creature.ts"
import { fitToDevicePixels } from "../web/fit.ts"
import { startFox } from "../web/fox/start.ts"
import { createViews } from "../web/views.ts"
import { ask } from "./ask.ts"
import { Screen, type Turn } from "./screen.tsx"

function App() {
  const fox = useRef<HTMLCanvasElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState<string>()
  const [runtime, setRuntime] = useState<Runtime>()
  const [turns, setTurns] = useState<readonly Turn[]>([])
  const stop = useRef<() => void>(undefined)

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
      const live = createRuntime({
        creature,
        seed: crypto.getRandomValues(new Int32Array(1))[0]!,
        tickHz: defaultTickHz,
        renderers: [...views.renderers.values()],
        onRendererError(error, renderer) {
          if (renderer !== views.renderers.get("fox")) {
            console.error(error)
            return
          }
          views.show("canvas")
          setFallback("The fox stopped drawing.")
        },
      })
      const presence = () =>
        live.presence(!document.hidden && document.hasFocus() ? "here" : "away")
      document.addEventListener("visibilitychange", presence)
      window.addEventListener("focus", presence)
      window.addEventListener("blur", presence)
      presence()
      const host = createWebHost().run(live)
      setRuntime(live)
      dispose = () => {
        document.removeEventListener("visibilitychange", presence)
        window.removeEventListener("focus", presence)
        window.removeEventListener("blur", presence)
        host.stop()
        views.stop()
      }
    })
    return () => {
      stopped = true
      stop.current?.()
      dispose?.()
      unfit()
    }
  }, [])

  function send(question: string) {
    if (!runtime || turns.at(-1)?.status === "running") return
    stop.current = ask(runtime, turns, question, (turn) =>
      setTurns([...turns, turn])
    )
  }
  return (
    <Screen
      turns={turns}
      ready={!!runtime}
      onSend={send}
      onStop={() => stop.current?.()}
    >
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
    </Screen>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
