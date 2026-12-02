/** @experimental Provisional: channel metadata beyond the range isn't settled. */
export interface ChannelMeta {
  readonly range: readonly [min: number, max: number]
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
