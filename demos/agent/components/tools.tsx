import {
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleAlert,
  CircleMinus,
  Globe,
  LoaderCircle,
} from "lucide-react"
import type { ReactNode } from "react"
import { labelText, type ToolCall, type Turn } from "../chat/conversation.ts"

function Disclosure({
  summary,
  children,
}: {
  summary: ReactNode
  children: ReactNode
}) {
  return (
    <details className="group min-w-0 text-sm text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
      <summary className="flex w-fit max-w-full cursor-pointer items-center gap-2 py-1 hover:text-foreground [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronRight className="group-open:rotate-90 motion-safe:transition-transform" />
      </summary>
      <div className="mt-2 ml-2 flex min-w-0 flex-col gap-2 border-l border-border pl-4">
        {children}
      </div>
    </details>
  )
}

const toolStates = {
  running: {
    icon: <LoaderCircle className="motion-safe:animate-spin" />,
    label: "Running",
  },
  succeeded: { icon: <Check className="text-success" />, label: "Done" },
  failed: { icon: <CircleAlert />, label: "Failed" },
  cancelled: { icon: <CircleMinus />, label: "Cancelled" },
}

/** @experimental */
export function Tool({ call }: { call: ToolCall }) {
  const { icon, label } = toolStates[call.state]
  const detail = labelText(call.detail)
  return (
    <Disclosure
      summary={
        <span
          data-state={call.state}
          className="flex min-w-0 items-center gap-2 data-[state=failed]:text-destructive"
        >
          {icon}
          <span className="shrink-0 font-medium">{call.name}</span>
          <span className="truncate">{detail}</span>
          <span className="shrink-0 text-xs">{label}</span>
        </span>
      }
    >
      <p className="whitespace-pre-wrap">{detail}</p>
    </Disclosure>
  )
}

/** @experimental */
export function Sources({ sources }: Pick<Turn, "sources">) {
  return (
    <Disclosure
      summary={
        <>
          <Globe />
          {sources.length} {sources.length === 1 ? "source" : "sources"}
        </>
      }
    >
      {sources.map(({ url, title }) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 hover:text-foreground hover:underline"
        >
          {labelText(title) || url}
          <ArrowUpRight />
          <span className="sr-only">Opens in a new tab</span>
        </a>
      ))}
    </Disclosure>
  )
}
