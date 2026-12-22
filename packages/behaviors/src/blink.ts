import { faceProfile, type Behavior } from "@openpet/core"

/**
 * @experimental A reflex: draws the engine's blinks on the face, also while
 * another behavior holds the eyes.
 */
export function blink(): Behavior<null> {
  return {
    name: "blink",
    channels: { "face.eyeOpenness": faceProfile.channels["face.eyeOpenness"] },
    base: true,
    init: () => null,
    step: (state, { eyeOpenness }) => ({
      state,
      values: { "face.eyeOpenness": eyeOpenness },
    }),
  }
}
