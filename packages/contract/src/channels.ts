import type { ChannelMeta } from "./index.ts"

const signed = Object.freeze({
  range: Object.freeze([-1, 1] as const),
  blend: "add",
  interpolation: "linear",
} as const) satisfies ChannelMeta

const share = Object.freeze({
  range: Object.freeze([0, 1] as const),
  blend: "add",
  interpolation: "linear",
} as const) satisfies ChannelMeta

/**
 * @experimental The shared affect, in every frame. 0 is neutral. Only the
 * engine writes it. A renderer may read it to shape how the creature looks
 * and sounds, never to display it as a meter.
 */
export const affectChannels = Object.freeze({
  "affect.pleasantness": signed,
  "affect.energy": signed,
} as const) satisfies Readonly<Record<string, ChannelMeta>>

/**
 * @experimental What the agent is doing, in every frame, whatever the
 * creature's body. A channel rises to 1 while an agent is in its state and
 * falls to 0 once none is. Each agent is in one state, the first here that
 * fits: waiting for an answer to an approval, speaking, working with a tool,
 * or thinking in an open turn. A tool counts only while a turn has been open
 * since it started, of any agent. After the user's stop no channel starts
 * to rise until something new starts. Two channels may be up at once, with several agents or
 * while one takes over from another. Only the engine writes them. A renderer
 * may name the state in words or icons, never show a channel as a number, a
 * bar or a gauge. A one-word badge shows the first channel here above 0.5.
 */
export const agentChannels = Object.freeze({
  "agent.waiting": share,
  "agent.speaking": share,
  "agent.working": share,
  "agent.thinking": share,
} as const) satisfies Readonly<Record<string, ChannelMeta>>

/**
 * @experimental The breath and the blinks, in every frame, whatever the
 * creature's body. Only the engine writes them. No sigh, yawn or clip shows
 * on them.
 */
export const reflexChannels = Object.freeze({
  /**
   * −1 is fully exhaled. Every breath starts there and rises to its own depth,
   * at most 1. Zero has no meaning, and no average or lowest peak is promised.
   */
  "reflex.breath": signed,
  /** 0 is open, 1 closed. */
  "reflex.blink": share,
} as const) satisfies Readonly<Record<string, ChannelMeta>>

/**
 * @experimental Where the eyes point, darts included, in every frame, whatever
 * the creature's body. 0, 0 is straight ahead. Only the engine writes it.
 */
export const attentionChannels = Object.freeze({
  /** −1 is the viewer's left, 1 the viewer's right. */
  "attention.x": signed,
  /** −1 is down, 1 is up. */
  "attention.y": signed,
} as const) satisfies Readonly<Record<string, ChannelMeta>>
