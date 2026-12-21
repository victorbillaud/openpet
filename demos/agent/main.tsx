import type { Runtime } from "@openpet/core"
import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { ask } from "./chat/ask.ts"
import type { Turn } from "./chat/conversation.ts"
import { Fox } from "./components/fox.tsx"
import { Screen } from "./components/screen.tsx"

function App() {
  const [runtime, setRuntime] = useState<Runtime>()
  const [turns, setTurns] = useState<readonly Turn[]>([])
  const stop = useRef<() => void>(undefined)

  useEffect(() => {
    return () => stop.current?.()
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
      <Fox onReady={setRuntime} />
    </Screen>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
