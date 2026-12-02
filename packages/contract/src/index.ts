/**
 * @experimental Provisional: the full list of blend modes isn't settled. `add`
 * sums the proposals and rests at 0. `min` keeps the smallest and rests at the
 * range's maximum.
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

/** @experimental A face: breath, eyes and a mouth. */
export const faceProfile = {
  name: "face",
  channels: {
    /**
     * 0 is exhaled. Provisional: the top is 2 so a sigh added to a full breath
     * isn't clamped, which would flatten it.
     */
    "face.breath": { range: [0, 2], blend: "add", interpolation: "linear" },
    /** 1 is open. */
    "face.eyeOpenness": {
      range: [0, 1],
      blend: "min",
      interpolation: "linear",
    },
    /** 0 is closed. */
    "face.mouthOpenness": {
      range: [0, 1],
      blend: "add",
      interpolation: "linear",
    },
  },
} as const satisfies BodyProfile

/** @experimental Every channel's value at one engine tick. */
export interface Frame {
  readonly tick: number
  readonly channels: Readonly<Record<string, number>>
}

/**
 * @experimental What a renderer can show: the channels it draws. It ignores
 * every other channel. Nothing reads capabilities yet.
 */
export interface Capabilities {
  readonly channels: readonly string[]
}

/** @experimental Receives every frame. It may draw only some of them. */
export interface Renderer {
  /**
   * Missing means the renderer declares nothing about what it shows, like the
   * recorder, which keeps every channel.
   */
  readonly capabilities?: Capabilities
  render(frame: Frame): void
}
