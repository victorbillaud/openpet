import type { Renderer } from "@openpet/contract"
import { createRuntime } from "@openpet/core"
import { createWebHost } from "@openpet/host-web"
import { creature } from "../../creature.ts"

/** @experimental */
export function startRuntime(
  renderers: readonly Renderer[],
  onRendererError: (error: unknown, renderer: Renderer) => void
) {
  const runtime = createRuntime({
    creature,
    seed: crypto.getRandomValues(new Int32Array(1))[0]!,
    renderers,
    onRendererError,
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
    },
  }
}
