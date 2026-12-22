import { faceProfile, type Behavior } from "../src/index.ts"

const { channels } = faceProfile

/** Draws the rhythms it receives on channels of its own, not on the face's. */
export const drawing: Behavior<null> = {
  name: "drawing",
  channels: {
    "body.breath": channels["face.breath"],
    "body.eyeOpenness": channels["face.eyeOpenness"],
    "body.gazeX": channels["face.gazeX"],
    "body.gazeY": channels["face.gazeY"],
  },
  init: () => null,
  step: (state, { breath, eyeOpenness, gaze }) => ({
    state,
    values: {
      "body.breath": breath,
      "body.eyeOpenness": eyeOpenness,
      "body.gazeX": gaze.x,
      "body.gazeY": gaze.y,
    },
  }),
}
