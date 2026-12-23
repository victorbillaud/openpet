export {
  affectChannels,
  agentChannels,
  attentionChannels,
  reflexChannels,
} from "./channels.ts"

/**
 * @experimental The version of this contract, a whole number. Only a breaking
 * change bumps it.
 */
export const contractVersion = 1

/**
 * @experimental Provisional: the full list of blend modes isn't settled. `add`
 * sums the proposals, each 0 at rest, and holds the sum to the range, so the
 * channel rests at the value closest to 0. `min` keeps the smallest: a proposal
 * and the channel both rest at the range's maximum.
 */
export type BlendMode = "add" | "min"

/**
 * @experimental How a renderer draws a channel between two consecutive frames.
 * `linear` moves in a straight line from one frame's value to the next.
 * Provisional: interpolating between the last two states is the fixed-step
 * norm (engine determinism knowledge). More kinds come when a channel needs one.
 */
export type Interpolation = "linear"

/**
 * @experimental Provisional: channel metadata beyond the range, blend mode and
 * interpolation isn't settled.
 */
export interface ChannelMeta {
  readonly range: readonly [min: number, max: number]
  readonly blend: BlendMode
  readonly interpolation: Interpolation
}

/**
 * @experimental A standard set of channels that any renderer supporting the
 * profile can draw. Each channel's name starts with the profile's name.
 */
export interface BodyProfile {
  readonly name: string
  readonly channels: Readonly<Record<string, ChannelMeta>>
}

/**
 * @experimental A face: breath, eyes that open and look around, and a mouth
 * that opens and curves. Gaze at 0, 0 looks straight ahead. Frozen, since the
 * engine reads it and renderers can reach it.
 */
export const faceProfile = Object.freeze({
  name: "face",
  channels: Object.freeze({
    /**
     * 0 is exhaled. Provisional: the top is 2 so a sigh added to a full breath
     * isn't clamped, which would flatten it.
     */
    "face.breath": Object.freeze({
      range: Object.freeze([0, 2] as const),
      blend: "add",
      interpolation: "linear",
    } as const),
    /** 1 is open. */
    "face.eyeOpenness": Object.freeze({
      range: Object.freeze([0, 1] as const),
      blend: "min",
      interpolation: "linear",
    } as const),
    /** −1 is the viewer's left, 1 the viewer's right. */
    "face.gazeX": Object.freeze({
      range: Object.freeze([-1, 1] as const),
      blend: "add",
      interpolation: "linear",
    } as const),
    /** −1 is down, 1 is up. */
    "face.gazeY": Object.freeze({
      range: Object.freeze([-1, 1] as const),
      blend: "add",
      interpolation: "linear",
    } as const),
    /** −1 is a frown, 1 a smile. */
    "face.mouthCurve": Object.freeze({
      range: Object.freeze([-1, 1] as const),
      blend: "add",
      interpolation: "linear",
    } as const),
    /** 0 is closed. */
    "face.mouthOpenness": Object.freeze({
      range: Object.freeze([0, 1] as const),
      blend: "add",
      interpolation: "linear",
    } as const),
  }),
} as const) satisfies BodyProfile

/** @experimental Every channel's value at one engine tick. */
export interface Frame {
  /** Orders frames. It doesn't count the ticks the runtime skipped. */
  readonly tick: number
  /**
   * The frame's engine time in ms, on lived time: its lived tick times 1000,
   * then divided by the tick rate, derived for each frame and never
   * accumulated. It may not be a whole number. Engine time and the host's
   * clock differ by one constant for the creature's whole life, a skipped gap
   * included.
   */
  readonly timeMs: number
  readonly channels: Readonly<Record<string, number>>
}

/**
 * @experimental Every renderer presents engine time T this long after T, on
 * its own clock, so what two renderers show meets at one moment. Provisional:
 * it covers the canvas renderer's two-tick trail at 60 Hz plus one display
 * frame. It is separate from the planning horizon.
 */
export const presentationDelayMs = 50

/**
 * @experimental What a renderer can show: the channels it draws and the kinds
 * of event it presents. It ignores every other one. `cancel` is never listed:
 * a renderer that presents a kind that can be cancelled must handle it.
 * Nothing reads capabilities yet.
 */
export interface Capabilities {
  readonly channels: readonly string[]
  readonly events: readonly Exclude<TimedEvent["kind"], "cancel">[]
}

/** @experimental What a syllable does in its utterance. */
export type SyllableRole = "passing" | "emphasized" | "ending"

/**
 * @experimental A syllable's shape, never its sound. A renderer chooses the
 * timbre, and which sound plays within a role: there is no variant number.
 * A renderer that picks among recordings must pick repeatably and never play
 * the same one twice in a row.
 */
export interface Syllable {
  /** How long it lasts, in ms: a whole number of ticks. */
  readonly lengthMs: number
  readonly role: SyllableRole
  /** Whole semitones from the voice's base pitch. */
  readonly pitchStep: number
}

/** @experimental */
export interface Cancel {
  /** The id of the event to cancel. A renderer ignores an id it doesn't know. */
  readonly target: string
}

/** @experimental A syllable to present at `timeMs`. */
export interface SyllableEvent {
  readonly kind: "syllable"
  /** Unique for the creature's life. Compare for equality only. */
  readonly id: string
  /**
   * Its presentation time: engine time in ms, by the same rule as a frame's
   * `timeMs`, a planning horizon after the tick that planned it.
   */
  readonly timeMs: number
  readonly payload: Syllable
}

/** @experimental Cancels a planned event. It takes effect when it arrives. */
export interface CancelEvent {
  readonly kind: "cancel"
  readonly id: string
  /** The time of the tick that published it, by the same rule as a frame's. */
  readonly timeMs: number
  readonly payload: Cancel
}

/**
 * @experimental The smallest and the largest size a clip may play at.
 * Provisional, no source: it follows the engine's own bounds.
 */
export const clipSizeRange = [0.675, 1.375] as const

/**
 * @experimental One play of a clip. Who asked for it, the engine or the mind,
 * isn't said.
 */
export interface ClipPlay {
  /** The clip's name in the creature's manifest. */
  readonly name: string
  /**
   * 1 is as authored. Within `clipSizeRange`. A face may show less of it on the
   * eyes, which a clip never closes far enough to read as a blink.
   */
  readonly size: number
  /**
   * As authored, in ms. The size never changes it. A face may take longer: a
   * yawn or a skipped gap can pause the clip partway.
   */
  readonly lengthMs: number
}

/** @experimental A clip that starts to show at `timeMs`. It is never cancelled. */
export interface ClipEvent {
  readonly kind: "clip"
  /** Unique for the creature's life. Compare for equality only. */
  readonly id: string
  /** The time of the first frame that shows it, by the same rule as a frame's. */
  readonly timeMs: number
  readonly payload: ClipPlay
}

/**
 * @experimental Something that happens at a precise moment. A renderer
 * handles a tick's events in the order it receives them and ignores a kind
 * it doesn't present. Only the SDK adds a kind: a creature's own moments are
 * the names of its clips.
 */
export type TimedEvent = SyllableEvent | CancelEvent | ClipEvent

/** @experimental Receives every frame and every event. It may draw only some frames. */
export interface Renderer {
  /**
   * The contract version it was written against. Write the number, never
   * `contractVersion`, which would match a contract it has never seen. The
   * runtime refuses a renderer whose version is missing or isn't its own.
   */
  readonly contract: typeof contractVersion
  /**
   * Missing means the renderer declares nothing about what it shows, like the
   * recorder, which keeps every channel.
   */
  readonly capabilities?: Capabilities
  /** `events` are the tick's events, in order. None is ever dropped. */
  render(frame: Frame, events: readonly TimedEvent[]): void
}
