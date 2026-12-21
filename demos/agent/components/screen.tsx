import { useState, type ReactNode } from "react"
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  CircleAlert,
  CircleMinus,
  Globe,
  LoaderCircle,
  Search,
  Square,
} from "lucide-react"
import { labelText, type ToolCall, type Turn } from "../chat/conversation.ts"
import { Button } from "./ui/button.tsx"
import { Empty } from "./ui/empty.tsx"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "./ui/input-group.tsx"
import { Bubble, Message, MessageScroller } from "./ui/message.tsx"
import { TraceCollapsible, TraceLine } from "./ui/trace.tsx"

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
      <aside className="creature">{children}</aside>
      {turns.length === 0 ? (
        <Empty>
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
        </Empty>
      ) : (
        <Chat turns={turns} />
      )}
      <PromptInput running={running} onSend={onSend} onStop={onStop} />
    </main>
  )
}

function Chat({ turns }: Pick<ScreenProps, "turns">) {
  return (
    <MessageScroller>
      {turns.map((turn) => (
        <article key={turn.id} className="flex min-w-0 flex-col gap-5">
          <Message align="end" aria-label="You">
            <Bubble>{labelText(turn.question)}</Bubble>
          </Message>
          <Message aria-label="Assistant" aria-busy={turn.status === "running"}>
            {turn.parts.map((part, index) =>
              part.type === "text" ? (
                <p key={index} className="whitespace-pre-wrap">
                  {part.text}
                </p>
              ) : (
                <Tool key={part.id} call={part} />
              )
            )}
            {turn.status === "running" && turn.parts.length === 0 && (
              <TraceLine status="running">
                <LoaderCircle />
                Working…
              </TraceLine>
            )}
            {turn.status === "stopped" && <TraceLine>Stopped</TraceLine>}
            {turn.status === "failed" && (
              <p role="alert" className="text-sm text-destructive">
                {turn.error ?? "The research request failed. Please try again."}
              </p>
            )}
            {turn.sources.length > 0 && <Sources sources={turn.sources} />}
          </Message>
        </article>
      ))}
    </MessageScroller>
  )
}

const toolStates = {
  running: { Icon: LoaderCircle, label: "Running" },
  succeeded: { Icon: Check, label: "Done" },
  failed: { Icon: CircleAlert, label: "Failed" },
  cancelled: { Icon: CircleMinus, label: "Cancelled" },
}

function Tool({ call }: { call: ToolCall }) {
  const { Icon, label } = toolStates[call.state]
  const detail = labelText(call.detail)
  return (
    <TraceCollapsible
      title={
        <TraceLine status={call.state}>
          <Icon />
          <span className="shrink-0 font-medium">{call.name}</span>
          <span className="truncate">{detail}</span>
          <span className="shrink-0 text-xs">{label}</span>
        </TraceLine>
      }
    >
      <p className="text-sm whitespace-pre-wrap text-muted-foreground">
        {detail}
      </p>
    </TraceCollapsible>
  )
}

function Sources({ sources }: Pick<Turn, "sources">) {
  return (
    <TraceCollapsible
      title={
        <TraceLine>
          <Globe />
          {sources.length} {sources.length === 1 ? "source" : "sources"}
        </TraceLine>
      }
    >
      {sources.map(({ url, title }) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          className="hover:underline"
        >
          <TraceLine>
            {labelText(title) || url}
            <ArrowUpRight />
            <span className="sr-only">Opens in a new tab</span>
          </TraceLine>
        </a>
      ))}
    </TraceCollapsible>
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
      onSubmit={(event) => {
        event.preventDefault()
        if (!canSend) return
        onSend(question)
        setText("")
      }}
    >
      <InputGroup>
        <InputGroupTextarea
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
        <InputGroupAddon>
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
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}
