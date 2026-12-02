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

/** @experimental Every channel's value at one engine tick. */
export interface Frame {
  readonly tick: number
  readonly channels: Readonly<Record<string, number>>
}

/** @experimental Receives every frame. It may draw only some of them. */
export interface Renderer {
  render(frame: Frame): void
}
