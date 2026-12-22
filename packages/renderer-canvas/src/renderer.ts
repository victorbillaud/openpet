import { faceProfile, type Renderer } from "@openpet/contract"
import { createPlayhead } from "@openpet/playhead"
import { drawFace, faceChannels, type FaceContext } from "./face.ts"

/**
 * @experimental Draws the face profile on a 2D canvas with
 * {@link createPlayhead}, and ignores every other channel.
 */
export function createCanvasRenderer(options: {
  readonly context: FaceContext
  readonly now?: () => number
  readonly requestFrame?: (draw: () => void) => void
}): Renderer & { stop(): void } {
  const { context, ...clock } = options
  return {
    ...createPlayhead({
      ...clock,
      channels: faceProfile.channels,
      draw: (values) => drawFace(context, values),
    }),
    capabilities: { channels: faceChannels, events: [] },
  }
}
