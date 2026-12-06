import { serializeTimeline, type Timeline } from "@openpet/testing"

/** `serializeTimeline` with each frame cut to its tick and channels. */
export function serializeWithoutTime(timeline: Timeline): string {
  const header = serializeTimeline({ ...timeline, frames: [] })
  const lines = timeline.frames.map(
    ({ tick, channels }) => JSON.stringify({ tick, channels }) + "\n"
  )
  return header + lines.join("")
}
