import { faceProfile, type Behavior } from "@openpet/core"

/** @experimental A reflex, always on: draws the engine's breath on the face. */
export function breathing(): Behavior<null> {
  return {
    name: "breathing",
    channels: { "face.breath": faceProfile.channels["face.breath"] },
    base: true,
    init: () => null,
    step: (state, { breath }) => ({ state, values: { "face.breath": breath } }),
  }
}
