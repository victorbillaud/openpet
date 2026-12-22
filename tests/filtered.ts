import {
  serializeEvents,
  serializeTimeline,
  type Timeline,
} from "@openpet/testing"

/** Listed by name, so a channel added later never joins them. */
export const faceChannels: ReadonlySet<string> = new Set([
  "affect.energy",
  "affect.pleasantness",
  "face.breath",
  "face.eyeOpenness",
  "face.gazeX",
  "face.gazeY",
  "face.mouthCurve",
  "face.mouthOpenness",
])

const speech: ReadonlySet<string> = new Set(["syllable", "cancel"])

/** The timeline with each frame cut to its tick, its time and the face's channels. */
export const faceOf = <T extends Timeline>(timeline: T): T => ({
  ...timeline,
  frames: timeline.frames.map(({ tick, timeMs, channels }) => ({
    tick,
    timeMs,
    channels: Object.fromEntries(
      Object.entries(channels).filter(([channel]) => faceChannels.has(channel))
    ),
  })),
})

export const serializeFace = (timeline: Timeline): string =>
  serializeTimeline(faceOf(timeline))

/** `serializeEvents` with the syllables and the cancels alone. */
export const serializeSpeech = (timeline: Timeline): string =>
  serializeEvents({
    ...timeline,
    events: timeline.events.filter(({ event }) => speech.has(event.kind)),
  })
