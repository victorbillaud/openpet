import type { Runtime } from "@openpet/core"

/** @experimental */
export interface TerminalHost {
  /** The one writer to the terminal: redraws the current line until `stop`. */
  write(text: string): void
  /** Ticks the runtime on the host's monotonic clock until `stop` or Ctrl+C. */
  run(runtime: Runtime): { stop(): void }
}

/** @experimental The simplest host: a loop in a terminal, no inputs yet. */
export function createTerminalHost(
  output: { write(text: string): unknown } = process.stdout
): TerminalHost {
  let stopped = false
  let runs = 0
  return {
    write(text) {
      if (stopped) return
      output.write(`\r${text}\x1b[K`)
    },
    run(runtime) {
      const run = ++runs
      stopped = false
      output.write("\x1b[?25l")
      runtime.advance(performance.now())
      const timer = setInterval(
        () => runtime.advance(performance.now()),
        1000 / runtime.tickHz
      )
      function stop() {
        if (run === runs) stopped = true
        clearInterval(timer)
        process.off("SIGINT", stop)
        output.write("\x1b[?25h\n")
      }
      process.on("SIGINT", stop)
      return { stop }
    },
  }
}
