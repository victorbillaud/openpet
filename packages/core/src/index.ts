export { faceProfile } from "@openpet/contract"
export {
  createState,
  defaultTickHz,
  msToTicks,
  step,
  type Behavior,
  type Creature,
  type EngineState,
  type StepInput,
} from "./engine.ts"
export type { LifecycleEvent } from "./events.ts"
export { nextRandom, randomInt } from "./random.ts"
export { createRuntime, type Runtime } from "./runtime.ts"
