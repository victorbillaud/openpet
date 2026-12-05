import { Timeline, TimelineItem } from "@ui-sdk/react/timeline"
import {
  createTooltipController,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip"
import { memo, useState, type CSSProperties, type RefObject } from "react"
import { lanes } from "../lanes.ts"
import { describeMark, type Mark } from "./marks.ts"

type Tip = ReturnType<typeof createTooltipController<string>>

/** A tooltip trigger gives its element `type="button"`, which a mark's div must not carry. */
const notAButton = { type: undefined }

export function InputTimeline({
  marks,
  durationMs,
  passed,
  clock,
  playhead,
}: {
  readonly marks: readonly Mark[]
  readonly durationMs: number
  /** How many marks have passed. They come in time order, so it is the first ones. */
  readonly passed: number
  readonly clock: string
  /** The page moves it by setting its `--at`. */
  readonly playhead: RefObject<HTMLDivElement | null>
}) {
  const [tip] = useState(() => createTooltipController<string>())
  return (
    <section className="timeline">
      <h2>Timeline</h2>
      <div
        className="lanes"
        style={{ "--lanes": lanes.length } as CSSProperties}
      >
        <div className="lane-names" aria-hidden="true">
          {lanes.map((lane) => (
            <span key={lane}>{lane}</span>
          ))}
        </div>
        <div className="track">
          <Timeline aria-label="Inputs" orientation="horizontal" loop={false}>
            {marks.map((mark, i) => (
              <MarkItem
                key={i}
                mark={mark}
                durationMs={durationMs}
                passed={i < passed}
                tip={tip}
              />
            ))}
          </Timeline>
          <div className="playhead" ref={playhead} aria-hidden="true" />
        </div>
      </div>
      <p className="clock">{clock}</p>
      <Tooltip controller={tip}>
        <TooltipContent<string>>{(state) => state.payload}</TooltipContent>
      </Tooltip>
    </section>
  )
}

const MarkItem = memo(function MarkItem({
  mark,
  durationMs,
  passed,
  tip,
}: {
  readonly mark: Mark
  readonly durationMs: number
  readonly passed: boolean
  readonly tip: Tip
}) {
  const text = describeMark(mark, durationMs)
  return (
    <TooltipTrigger
      controller={tip}
      payload={text}
      aria-label={text}
      data-lane={lanes[mark.row]}
      style={
        {
          "--at": mark.atMs / durationMs,
          "--row": mark.row,
        } as CSSProperties
      }
      render={(props) => (
        <TimelineItem
          {...props}
          {...notAButton}
          status={passed ? "complete" : "upcoming"}
        />
      )}
    />
  )
})
