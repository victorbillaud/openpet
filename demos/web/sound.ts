import {
  createAudioContextOutput,
  type AudioContextLike,
  type AudioOutput,
} from "@openpet/renderer-web-audio"

/** Before the first unlock there is no context, so every syllable is dropped. */
const locked: AudioOutput = {
  state: "suspended",
  currentTime: 0,
  schedule() {
    throw new Error("A suspended output schedules nothing.")
  },
}

export interface Sound {
  /** The output of every audio renderer the page attaches, for its whole life. */
  readonly output: AudioOutput
  /**
   * Turning sound on the first time creates the AudioContext, so call it only
   * from the user's click. Turning it off fades what sounds, then suspends.
   */
  turn(on: boolean): Promise<void>
}

/** Off on every page load, until the user turns it on. */
export function createSound(createContext: () => AudioContextLike): Sound {
  let context: ReturnType<typeof createAudioContextOutput> | undefined
  const current = () => context ?? locked
  return {
    output: {
      get state() {
        return current().state
      },
      get currentTime() {
        return current().currentTime
      },
      get baseLatency() {
        return current().baseLatency
      },
      get outputLatency() {
        return current().outputLatency
      },
      getOutputTimestamp: () => current().getOutputTimestamp?.() ?? {},
      schedule: (note) => current().schedule(note),
    },
    async turn(on) {
      if (!on) return context?.suspend()
      context ??= createAudioContextOutput(createContext())
      return context.resume()
    },
  }
}
