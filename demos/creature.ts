import {
  blink,
  breathing,
  gaze,
  lipsync,
  sigh,
  smile,
  yawn,
} from "@openpet/behaviors"
import type { Creature } from "@openpet/core"

/**
 * Every value is provisional. Magnitudes start from Vector's median emotion
 * event, 0.2 on a −1 to 1 scale (game data, motion-and-feel knowledge). Tool
 * events are sized for agent-integration's real rates: about 3.8 tool calls a
 * working minute, so about 16 s apart on average. 1.6 s is the median gap
 * between any two agent events.
 */
export const creature: Creature = {
  behaviors: [
    breathing(),
    /**
     * Provisional: Evinger et al. (verified, motion-and-feel knowledge) found
     * lid activity with 97% of gaze shifts larger than 33°. The gaze channels
     * have no degree scale, so this is a maintainer's choice in their units,
     * set just above the user to work distance, 0.71, so user to work and
     * back never blinks. Crossing from one side to the other always blinks,
     * at 1.0 or more.
     */
    blink({ gazeShiftThreshold: 0.73 }),
    gaze(),
    lipsync(),
    sigh(),
    smile(),
    yawn(),
  ],
  character: {
    /** Provisional: content at rest, since being left alone is normal. */
    baseline: { pleasantness: 0.1, energy: 0 },
    expressiveness: 1,
  },
  appraisal: {
    /**
     * The creature stays lively while a turn runs: the impulse holds until that
     * turn's turn.ended, then falls at once. A held impulse doesn't move the
     * mood, so the energy doesn't outlast the turn.
     */
    "turn.started": {
      /** Provisional: 0.15 keeps a turn's plateau under Vector's median event, measured on the three sessions. */
      energy: 0.15,
      /** A restarted turn holds full size; a recovery would shrink the hold for the whole turn. */
      recoveryMs: 0,
      holdsUntil: ["turn.ended", "turn.failed", "turn.cancelled"],
      /** Provisional: covers 95 of 98 measured turns; 3 ran up to ~28 min. It caps only the energy: attention keeps the turn open until it ends. */
      holdCapMs: 960_000,
    },
    /** Provisional: the work settles. Half of Vector's median event. */
    "turn.ended": { energy: -0.1 },
    /** Provisional: a few calls within an impulse's 15 s add up to about the median event. */
    "tool.started": {
      energy: 0.05,
      /** Provisional: Vector's unscaled 10 s repetition penalty. A recovery longer than the gap between events makes the impulses independent of the rate. */
      recoveryMs: 10_000,
    },
    /** Provisional: a weak signal, since 41% of shell calls only inspect. */
    "tool.succeeded": {
      pleasantness: 0.05,
      /** Provisional: Vector's unscaled 10 s repetition penalty. A recovery longer than the gap between events makes the impulses independent of the rate. */
      recoveryMs: 10_000,
    },
    /** Provisional: one failure reaches neutral from the baseline, and a second within the first impulse's 15 s crosses it. Streaks are the signal (agent-integration rates). */
    "tool.failed": { pleasantness: -0.1, energy: 0.1 },
    /** Provisional, from the slice 8a grill (decision 12): a failed turn weighs as much as a failed tool. failingRepeatedly doesn't count it. */
    "turn.failed": { pleasantness: -0.1, energy: 0.1 },
    /** Provisional: waiting on the user is not bad news, so energy only. */
    "approval.requested": {
      energy: 0.3,
      holdsUntil: ["approval.granted", "approval.denied"],
    },
    // A cancel, a grant and a denial have no entry: none of them says how
    // the work went.
  },
  moments: {
    /** Provisional: streaks of 3 or more are 1% of error streaks in main sessions and 5% in subagents (agent-integration rates). Hades' barks cool down a median 40 s (motion-and-feel knowledge). */
    failingRepeatedly: {
      on: "tool.failed",
      counts: "tool.failed",
      atLeast: 3,
      cooldownMs: 40_000,
    },
    /** A success ends the failures its agent had before that tool started, related or not. */
    recovered: {
      on: "tool.succeeded",
      counts: "tool.failed",
      atLeast: 1,
      /** Provisional: no source. A release already forgets the failures it counted, so no cooldown is needed for a failure to end once. 0 cools down for one tick. */
      cooldownMs: 0,
      releases: true,
    },
  },
  clips: {
    /**
     * A flinch toward unpleasant: the eyes squeeze half shut at once and keep
     * closing a little, and the mouth turns down with them. 0.8 s.
     * Provisional: every number has no source. It starts on the tick after
     * its pick, without anticipation, as reactions land within frames
     * (PF.Magic, motion-and-feel knowledge), and the closed eyes keep moving,
     * Lasseter's moving hold (verified). The mouth stays shallow, so at size
     * 1.25 and factor 1.1, the largest play, it never pushes a frown into the
     * channel's clamp. It leaves the breath alone: breathing and a full sigh
     * already reach the top of `face.breath`, so any more pins it still.
     */
    wince: {
      toward: { pleasantness: -1, energy: 0 },
      keys: {
        "face.eyeOpenness": [
          [100, -0.5],
          [300, -0.55],
          [800, 0],
        ],
        "face.mouthCurve": [
          [100, -0.2],
          [300, -0.2],
          [800, 0],
        ],
      },
    },
    /**
     * Relief toward pleasant: a slow blink, with a small smile only while the
     * lids are down, falling as they open. It leaves the breath alone, so it
     * never reads as a sigh. 1.5 s. Provisional: every number has no source.
     * The changing expression on a closed lid is Lasseter's (verified).
     */
    relief: {
      toward: { pleasantness: 1, energy: 0 },
      keys: {
        "face.eyeOpenness": [
          [450, -0.6],
          [850, -0.66],
          [1500, 0],
        ],
        "face.mouthCurve": [
          [450, 0],
          [850, 0.25],
          [1500, 0],
        ],
      },
    },
    /**
     * A lift toward pleasant and lively: the mouth opens and curves up, keeps
     * rising a little, then settles. The eyes and the breath stay as they
     * are, the breath for the same reason as wince's. 1.2 s. It leans toward
     * energy, so a calm feel shrinks it and a curious one grows it, while
     * relief, a slow blink, doesn't. Provisional: every number has no source;
     * higher energy reads as larger motion (motion-and-feel knowledge).
     */
    brighten: {
      toward: { pleasantness: 1, energy: 0.5 },
      keys: {
        "face.mouthCurve": [
          [200, 0.27],
          [500, 0.3],
          [1200, 0],
        ],
        "face.mouthOpenness": [
          [200, 0.27],
          [500, 0.3],
          [1200, 0],
        ],
      },
    },
  },
  pools: {
    failingRepeatedly: { reactions: ["wince"] },
    recovered: { reactions: ["relief", "brighten"] },
  },
  intents: {
    /** Every emotion but hesitant, so a replay shows an undeclared one dropped. */
    feel: ["pleased", "curious", "puzzled", "concerned", "calm"],
    /** Not away, so a replay shows an undeclared target dropped. */
    look: ["user", "work"],
    /** Not wince, so a replay shows a clip the mind may not do dropped. */
    do: ["brighten", "relief"],
    emoji: "default",
  },
  babble: true,
}
