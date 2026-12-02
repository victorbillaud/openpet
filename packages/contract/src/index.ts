/**
 * @experimental Provisional: the full list of blend modes isn't settled. `add`
 * sums the proposals and rests at 0. `min` keeps the smallest and rests at the
 * range's maximum.
 */
export type BlendMode = "add" | "min"

/**
 * @experimental Provisional: channel metadata beyond the range and blend mode
 * isn't settled.
 */
export interface ChannelMeta {
  readonly range: readonly [min: number, max: number]
  readonly blend: BlendMode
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
    "face.breath": { range: [0, 2], blend: "add" },
    /** 1 is open. */
    "face.eyeOpenness": { range: [0, 1], blend: "min" },
    /** 0 is closed. */
    "face.mouthOpenness": { range: [0, 1], blend: "add" },
  },
} as const satisfies BodyProfile

/** @experimental Every channel's value at one engine tick. */
export interface Frame {
  readonly tick: number
  readonly channels: Readonly<Record<string, number>>
}

/** @experimental Receives every frame. It may draw only some of them. */
export interface Renderer {
  render(frame: Frame): void
}
