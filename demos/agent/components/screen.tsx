import { useState, type ReactNode } from "react"
import { ArrowUp, ArrowUpRight, Globe, Search, Square } from "lucide-react"
import type { Turn } from "../chat/conversation.ts"
import { Button } from "./ui/button.tsx"
import { Chat } from "./chat.tsx"

type ScreenProps = {
  turns: readonly Turn[]
  onSend(question: string): void
  onStop(): void
  children: ReactNode
}

const example = "What’s new in Firefox 140?"

/** @experimental */
export function Screen({ turns, onSend, onStop, children }: ScreenProps) {
  const running = turns.at(-1)?.status === "running"
  return (
    <main className="research">
      <header className="flex items-center gap-2">
        <svg
          viewBox="0 0 24 24"
          className="size-6 -rotate-12 fill-primary"
          aria-hidden="true"
        >
          <rect x="3" y="2" width="7" height="20" rx="3.5" />
          <rect x="15" y="2" width="7" height="20" rx="3.5" />
        </svg>
        <h1 className="text-xl font-semibold tracking-tight">openpet</h1>
      </header>
      {children}
      {turns.length === 0 ? (
        <section className="flex min-h-0 flex-col items-start justify-center-safe gap-[clamp(0.625rem,2dvh,1rem)] overflow-auto p-1 sm:[&>button]:mt-2">
          <h2 className="font-serif text-[clamp(2rem,4.4vw,4.5rem)] leading-[1.05] tracking-tight">
            What are you <br />
            <em className="text-primary">curious</em> about?
          </h2>
          <p className="text-pretty text-muted-foreground">
            I’ll look it up and share my sources.
          </p>
          <Button variant="outline" onClick={() => onSend(example)}>
            <Search data-icon="inline-start" />
            {example}
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        </section>
      ) : (
        <Chat turns={turns} />
      )}
      <PromptInput running={running} onSend={onSend} onStop={onStop} />
    </main>
  )
}

function PromptInput({
  running,
  onSend,
  onStop,
}: Pick<ScreenProps, "onSend" | "onStop"> & { running: boolean }) {
  const [text, setText] = useState("")
  const question = text.trim()
  const canSend = !running && question.length > 0
  return (
    <form
      aria-label="Research question"
      className="flex min-w-0 flex-col gap-2 rounded-3xl border border-border bg-card p-3 shadow-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canSend) return
        onSend(question)
        setText("")
      }}
    >
      <textarea
        rows={2}
        className="field-sizing-content max-h-[20dvh] min-h-10 resize-none bg-transparent px-2 py-1 text-base outline-none placeholder:text-muted-foreground"
        aria-label="Ask a question"
        placeholder="Ask a question…"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key !== "Enter" ||
            event.shiftKey ||
            event.nativeEvent.isComposing ||
            event.nativeEvent.keyCode === 229
          )
            return
          event.preventDefault()
          if (!event.repeat) event.currentTarget.form?.requestSubmit()
        }}
      />
      <div className="flex items-center gap-1.5 pl-2 text-sm text-muted-foreground [&>svg]:size-4">
        <Globe aria-hidden="true" />
        Web search
        {running ? (
          <Button className="ml-auto" type="button" onClick={onStop}>
            <Square data-icon="inline-start" fill="currentColor" />
            Stop
          </Button>
        ) : (
          <Button
            className="ml-auto"
            type="submit"
            size="icon"
            aria-label="Send"
            disabled={!canSend}
          >
            <ArrowUp />
          </Button>
        )}
      </div>
    </form>
  )
}
