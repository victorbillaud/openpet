import type { Behavior } from "@openpet/core"
import { reaction } from "./reaction.ts"

/**
 * @experimental A flinch toward unpleasant: the eyes squeeze half shut at
 * once and keep closing a little, and the mouth turns down with them. 0.8 s.
 * Provisional: every number has no source. It starts on the cue tick, without
 * anticipation, as reactions land within frames (PF.Magic, motion-and-feel
 * knowledge), and the closed eyes keep moving, Lasseter's moving hold
 * (verified). The mouth stays shallow, so at size 1.5 it never pushes a
 * frown into the channel's clamp. It leaves the breath alone: breathing and a
 * full sigh already reach the top of `face.breath`, so any more pins it still.
 */
export const wince = (): Behavior =>
  reaction(
    "wince",
    { pleasantness: -1, energy: 0 },
    {
      eyes: [
        [100, 0.5],
        [200, 0.55],
        [500, 0],
      ],
      mouthCurve: [
        [100, -0.2],
        [200, -0.2],
        [500, 0],
      ],
    }
  )

/**
 * @experimental Relief toward pleasant: a slow blink, with a small smile only
 * while the lids are down, falling as they open. It leaves the breath alone,
 * so it never reads as a sigh. 1.5 s. Provisional: every number has no
 * source. The changing expression on a closed lid is Lasseter's (verified).
 */
export const relief = (): Behavior =>
  reaction(
    "relief",
    { pleasantness: 1, energy: 0 },
    {
      eyes: [
        [450, 0.6],
        [400, 0.66],
        [650, 0],
      ],
      mouthCurve: [
        [450, 0],
        [400, 0.25],
        [650, 0],
      ],
    }
  )

/**
 * @experimental A lift toward pleasant and lively: the mouth opens and curves
 * up, keeps rising a little, then settles. The eyes and the breath stay as
 * they are, the breath for the same reason as wince's. 1.2 s. It leans toward
 * energy, so a calm feel shrinks it and a curious one grows it, while relief,
 * a slow blink, doesn't. Provisional: every number has no source; higher
 * energy reads as larger motion (motion-and-feel knowledge).
 */
export const brighten = (): Behavior =>
  reaction(
    "brighten",
    { pleasantness: 1, energy: 0.5 },
    {
      mouthCurve: [
        [200, 0.27],
        [300, 0.3],
        [700, 0],
      ],
      mouthOpenness: [
        [200, 0.27],
        [300, 0.3],
        [700, 0],
      ],
    }
  )
