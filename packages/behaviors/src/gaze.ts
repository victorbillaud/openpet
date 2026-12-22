import { faceProfile, type Behavior } from "@openpet/core"

/**
 * @experimental Points the face's eyes where the engine's gaze is. When a
 * claim on them ends, they jump to it.
 */
export function gaze(): Behavior<null> {
  return {
    name: "gaze",
    channels: {
      "face.gazeX": faceProfile.channels["face.gazeX"],
      "face.gazeY": faceProfile.channels["face.gazeY"],
    },
    init: () => null,
    step: (state, { gaze }) => ({
      state,
      values: { "face.gazeX": gaze.x, "face.gazeY": gaze.y },
    }),
  }
}
