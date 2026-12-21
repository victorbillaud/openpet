import { createRuntime } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { creature } from "./creature.ts"
import { createRenderer } from "./renderer.ts"

/** @experimental */
export function startRuntime(view: HTMLElement) {
  const { canvas, renderer } = createRenderer()
  view.append(canvas)
  const runtime = createRuntime({
    creature,
    seed: crypto.getRandomValues(new Int32Array(1))[0]!,
    renderers: [renderer],
    onRendererError: console.error,
  })

  function reportPresence() {
    runtime.presence(!document.hidden && document.hasFocus() ? "here" : "away")
  }
  document.addEventListener("visibilitychange", reportPresence)
  window.addEventListener("focus", reportPresence)
  window.addEventListener("blur", reportPresence)
  reportPresence()

  const host = createWebHost().run(runtime)
  return {
    runtime,
    stop() {
      document.removeEventListener("visibilitychange", reportPresence)
      window.removeEventListener("focus", reportPresence)
      window.removeEventListener("blur", reportPresence)
      host.stop()
      renderer.stop()
      canvas.remove()
    },
  }
}
