import { createIntentParser } from "@openpet/agent-kit"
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
import { Button } from "./components/ui/button.tsx"
import { Empty } from "./components/ui/empty.tsx"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "./components/ui/input-group.tsx"
import { Bubble, Message, MessageScroller } from "./components/ui/message.tsx"
import { TraceCollapsible, TraceLine } from "./components/ui/trace.tsx"

type ToolCall = {
  readonly type: "tool"
  readonly id: string
  readonly name: string
  readonly detail: string
  readonly state: "running" | "succeeded" | "failed" | "cancelled"
}

/** @experimental */
export type Turn = {
  readonly id: string
  readonly question: string
  readonly parts: readonly (
    | { readonly type: "text"; readonly id: string; readonly text: string }
    | ToolCall
  )[]
  readonly sources: readonly { readonly url: string; readonly title: string }[]
  readonly status: "running" | "done" | "failed" | "stopped"
  readonly error?: string
}

type ScreenProps = {
  turns: readonly Turn[]
  ready: boolean
  onSend(question: string): void
  onStop(): void
  children: ReactNode
}

const example = "What’s new in Firefox 140?"

function withoutCues(text: string) {
  if (!text.includes("<")) return text
  const parser = createIntentParser()
  return parser.push(text).text + parser.end().text
}

/** @experimental */
export function Screen({
  turns,
  ready,
  onSend,
  onStop,
  children,
}: ScreenProps) {
  const running = turns.at(-1)?.status === "running"
  return (
    <main className="research">
      <header className="flex items-center gap-2">
        <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
          <path
            fill="currentColor"
            className="text-primary"
            d="M2 5Q2 2 5 4L12 9Q16 8 20 9L27 4Q30 2 30 5L28 16L31 20L19 28Q16 30 13 28L1 20L4 16Z"
          />
          <path
            fill="currentColor"
            className="text-background"
            d="M2 21Q10 19 16 26Q22 19 30 21L16 31Z"
          />
          <path
            fill="currentColor"
            d="M9 17a1.5 2 0 1 0 3 0a1.5 2 0 1 0-3 0m11 0a1.5 2 0 1 0 3 0a1.5 2 0 1 0-3 0M13 25Q16 24 19 25Q16 31 13 25"
          />
        </svg>
        <h1 className="text-xl font-semibold tracking-tight">openpet</h1>
      </header>
      <aside className="garden">{children}</aside>
      {turns.length === 0 ? (
        <Empty>
          <h2 className="font-serif text-[clamp(2rem,4.4vw,4.5rem)] leading-[1.05] tracking-tight">
            What are you <br />
            <em className="text-primary">curious</em> about?
          </h2>
          <p className="text-pretty text-muted-foreground">
            I’ll look it up and share my sources.
          </p>
          <Button
            variant="outline"
            disabled={!ready}
            onClick={() => onSend(example)}
          >
            <Search data-icon="inline-start" />
            {example}
            <ArrowUpRight data-icon="inline-end" />
          </Button>
        </Empty>
      ) : (
        <Chat turns={turns} />
      )}
      <PromptInput
        ready={ready}
        running={running}
        onSend={onSend}
        onStop={onStop}
      />
    </main>
  )
}

function Chat({ turns }: Pick<ScreenProps, "turns">) {
  return (
    <MessageScroller>
      {turns.map((turn) => (
        <article key={turn.id} className="flex min-w-0 flex-col gap-5">
          <Message align="end" aria-label="You">
            <Bubble>{withoutCues(turn.question)}</Bubble>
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
                {turn.error ?? "The request failed."}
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
  const detail = withoutCues(call.detail)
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
            {withoutCues(title) || url}
            <ArrowUpRight />
            <span className="sr-only">Opens in a new tab</span>
          </TraceLine>
        </a>
      ))}
    </TraceCollapsible>
  )
}

function PromptInput({
  ready,
  running,
  onSend,
  onStop,
}: Pick<ScreenProps, "ready" | "onSend" | "onStop"> & { running: boolean }) {
  const [text, setText] = useState("")
  const question = text.trim()
  const canSend = ready && !running && question.length > 0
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
          placeholder={ready ? "Ask a question…" : "Starting…"}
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
