import type { Syllable } from "@openpet/contract"

/** @experimental One note, plain data fixed when it is scheduled. */
export interface Note {
  /** Its start, in seconds on the audio clock. */
  readonly startS: number
  readonly lengthS: number
  /** Its pitch at the start, in Hz. */
  readonly pitchHz: number
  /** The pitch it glides to by its end, in Hz. */
  readonly endPitchHz: number
  /** Its filter's cutoff, in Hz: its brightness. */
  readonly filterHz: number
  /** Its gain at full, in [0, 1]. */
  readonly peak: number
}

/** @experimental How a creature sounds. */
export interface Voice {
  /** The pitch of pitch step 0 at neutral affect, in Hz. */
  readonly basePitchHz: number
  /** The filter's cutoff at neutral energy, in Hz. */
  readonly formantHz: number
  /** How far an ending syllable falls at neutral pleasantness, in semitones. */
  readonly glideSemitones: number
  /** The peak gain at neutral energy, in [0, 1]. */
  readonly volume: number
  /** Scales how far energy moves the note. */
  readonly energyGain: number
  /** Scales how far pleasantness moves the note. */
  readonly pleasantnessGain: number
}

/** @experimental Provisional: by ear, starting point. */
export const voiceDefaults: Voice = Object.freeze({
  basePitchHz: 330,
  formantHz: 1200,
  glideSemitones: 3,
  volume: 0.25,
  energyGain: 1,
  pleasantnessGain: 1,
})

/** Semitones of pitch for energy ±1 at gain 1. Provisional: by ear, starting point. */
const energySemitones = 4
/** The share of the volume energy ±1 adds or takes at gain 1. Provisional: by ear, starting point. */
const energyLoudness = 0.5
/** Octaves of filter for energy ±1 at gain 1. Provisional: by ear, starting point. */
const energyOctaves = 1
/** Semitones of pitch for pleasantness ±1 at gain 1. Provisional: by ear, starting point. */
const pleasantnessSemitones = 2
/** Semitones an ending's fall shrinks by for pleasantness 1 at gain 1. Provisional: by ear, starting point. */
const pleasantnessFallSemitones = 1.5
/**
 * The most pleasantness moves pitch or a fall, in semitones, whatever its
 * gain: under babble's 7-semitone melody. Provisional: by ear, starting point.
 */
const maxNudgeSemitones = 6

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)
const ratioOf = (semitones: number) => 2 ** (semitones / 12)

/**
 * @experimental The note of `syllable` in `voice` at `affect`, each dimension
 * in [-1, 1]. Energy leads pitch, loudness and brightness. Pleasantness
 * nudges pitch and an ending's fall, each by less than 7 semitones. Only an
 * ending glides, down, and never up.
 */
export function noteOf(
  { lengthMs, role, pitchStep }: Syllable,
  affect: { readonly pleasantness: number; readonly energy: number },
  voice: Voice
): Omit<Note, "startS"> {
  const energy = affect.energy * voice.energyGain
  const nudge = (semitones: number) =>
    clamp(
      affect.pleasantness * voice.pleasantnessGain * semitones,
      -maxNudgeSemitones,
      maxNudgeSemitones
    )
  const pitchHz =
    voice.basePitchHz *
    ratioOf(pitchStep + energy * energySemitones + nudge(pleasantnessSemitones))
  const fall =
    role === "ending"
      ? Math.max(0, voice.glideSemitones - nudge(pleasantnessFallSemitones))
      : 0
  return {
    lengthS: lengthMs / 1000,
    pitchHz,
    endPitchHz: pitchHz * ratioOf(-fall),
    filterHz: voice.formantHz * 2 ** (energy * energyOctaves),
    peak: clamp(voice.volume * (1 + energy * energyLoudness), 0, 1),
  }
}
