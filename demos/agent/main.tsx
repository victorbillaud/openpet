import type { Runtime } from "@openpet/core"
import { useLayoutEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { ask } from "./chat/ask.ts"
import type { Turn } from "./chat/conversation.ts"
import { Screen } from "./components/screen.tsx"
import { startRuntime } from "./openpet/runtime.ts"

function App() {
  const view = useRef<HTMLElement>(null)
  const runtime = useRef<Runtime>(null)
  const stop = useRef<() => void>(undefined)
  const [turns, setTurns] = useState<readonly Turn[]>([])

  useLayoutEffect(() => {
    const live = startRuntime(view.current!)
    runtime.current = live.runtime
    return () => {
      stop.current?.()
      live.stop()
    }
  }, [])

  function send(question: string) {
    if (!runtime.current || turns.at(-1)?.status === "running") return
    stop.current = ask(runtime.current, turns, question, (turn) =>
      setTurns([...turns, turn])
    )
  }

  return (
    <Screen turns={turns} onSend={send} onStop={() => stop.current?.()}>
      <aside ref={view} className="creature" aria-label="The creature" />
    </Screen>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
