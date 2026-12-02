/**
 * @experimental 0 is exhaled. The top is 2 so a sigh added to a full breath
 * isn't clamped: a clamped breath would flatten at the top.
 */
export const breathMeta = { range: [0, 2], blend: "add" } as const

/** @experimental 1 is open. */
export const eyeOpennessMeta = { range: [0, 1], blend: "min" } as const

/** @experimental 0 is closed. */
export const mouthOpennessMeta = { range: [0, 1], blend: "add" } as const
