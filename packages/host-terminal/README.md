# @openpet/host-terminal

The openpet host adapter for terminal apps.

**Layer:** Host adapters. See [contributing/architecture.md](../../contributing/architecture.md).

## What exists

`createTerminalHost(output?)` returns a host with two methods:

- `run(runtime)` ticks the runtime on the host's monotonic clock with the cursor hidden. It stops on Ctrl+C or when you call the `stop` it returns.
- `write(text)` is the one writer to the terminal. It redraws the current line, so hand it to a renderer such as `@openpet/renderer-text-face`. After `stop` it writes nothing, so a face due after the exit never lands on the shell's line.

It reads no inputs yet. Everything here is experimental.

**Never:** Creature state or logic.
