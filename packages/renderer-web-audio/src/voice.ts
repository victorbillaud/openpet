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
/**
 * The factor energy 1 multiplies the volume by at gain 1, and energy -1
 * divides it by. Energy times its gain counts within ±1, so no energy
 * silences a voice. Provisional: ±12 dB, so a waiting approval's energy, 0.45,
 * sounds 5 dB louder than the baseline. Vector gets louder with energy (game
 * data, motion-and-feel knowledge); the number has no source.
 */
const energyLoudness = 4
/**
 * The loudest a note's peak gets. The resonant filter lifts a sawtooth's peak
 * by up to 1.49 over the pitches and cutoffs energy times its gain reaches up
 * to 4, so the note stays under full scale. Provisional: measured offline
 * from the Web Audio biquad formulas, not by ear.
 */
const maxPeak = 0.65
/** Octaves of filter for energy ±1 at gain 1. Provisional: by ear, starting point. */
const energyOctaves = 1
/** Semitones of pitch for pleasantness ±1 at gain 1. Provisional: by ear, starting point. */
const pleasantnessSemitones = 2
/** Semitones an ending's fall shrinks by for pleasantness 1 at gain 1. Provisional: by ear, starting point. */
const pleasantnessFallSemitones = 1.5
/**
 * The most pleasantness moves an ending's end pitch, through its pitch and
 * its fall together, in semitones, whatever its gain: under babble's
 * 7-semitone melody. Provisional: by ear, starting point.
 */
const maxNudgeSemitones = 6
/** The largest pleasantness times its gain that counts, so each nudge keeps its share of the cap. */
const maxPleasantness =
  maxNudgeSemitones / (pleasantnessSemitones + pleasantnessFallSemitones)

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)
const ratioOf = (semitones: number) => 2 ** (semitones / 12)

/**
 * @experimental The note of `syllable` in `voice` at `affect`, each dimension
 * in [-1, 1]. Energy leads pitch, loudness and brightness. Pleasantness
 * nudges pitch and an ending's fall, which together move its end pitch by
 * less than 7 semitones. Only an ending glides, down, and never up.
 */
export function noteOf(
  { lengthMs, role, pitchStep }: Syllable,
  affect: { readonly pleasantness: number; readonly energy: number },
  voice: Voice
): Omit<Note, "startS"> {
  const energy = affect.energy * voice.energyGain
  const pleasantness = clamp(
    affect.pleasantness * voice.pleasantnessGain,
    -maxPleasantness,
    maxPleasantness
  )
  const pitchHz =
    voice.basePitchHz *
    ratioOf(
      pitchStep +
        energy * energySemitones +
        pleasantness * pleasantnessSemitones
    )
  const fall =
    role === "ending"
      ? Math.max(
          0,
          voice.glideSemitones - pleasantness * pleasantnessFallSemitones
        )
      : 0
  return {
    lengthS: lengthMs / 1000,
    pitchHz,
    endPitchHz: pitchHz * ratioOf(-fall),
    filterHz: voice.formantHz * 2 ** (energy * energyOctaves),
    peak: Math.min(
      voice.volume * energyLoudness ** clamp(energy, -1, 1),
      maxPeak
    ),
  }
}
