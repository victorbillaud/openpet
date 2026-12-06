export type RendererKind = "shader" | "canvas"

export type ShaderFailure =
  | { readonly stage: "insecure" | "webgpu" | "adapter" }
  | { readonly stage: "init" | "compile" | "run"; readonly error: unknown }

const reasons: Readonly<Record<ShaderFailure["stage"], string>> = {
  insecure: "WebGPU needs HTTPS or localhost",
  webgpu: "this browser has no WebGPU",
  adapter: "WebGPU found no graphics adapter",
  init: "WebGPU didn't start",
  compile: "the shader didn't compile",
  run: "the shader renderer failed",
}

export function unavailableReason(failure: ShaderFailure): string {
  if (!("error" in failure)) return reasons[failure.stage]
  const { error } = failure
  const message = error instanceof Error ? error.message : String(error)
  return `${reasons[failure.stage]} (${message.split("\n")[0]!.replace(/\.$/, "")})`
}

export const shownRenderer = (
  asked: RendererKind,
  unavailable: string | undefined
): RendererKind =>
  asked === "shader" && unavailable === undefined ? "shader" : "canvas"
