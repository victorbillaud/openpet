import { spawn } from "node:child_process"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { delimiter, join } from "node:path"

function usualPlaces() {
  const app = "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  const folders = (process.env.PATH ?? "").split(delimiter)
  const programs = [
    process.env.PROGRAMFILES,
    process.env["PROGRAMFILES(X86)"],
  ].flatMap((folder) => (folder ? [folder] : []))
  return [
    join("/", app),
    join(homedir(), app),
    ...["google-chrome", "google-chrome-stable", "chromium"].flatMap((name) =>
      folders.map((folder) => join(folder, name))
    ),
    ...programs.map((folder) =>
      join(folder, "Google/Chrome/Application/chrome.exe")
    ),
  ]
}

/**
 * @param {string | undefined} asked The path in `CHROME_PATH`, if any.
 * @param {readonly string[]} [places] Where to look without one, in order.
 */
function findChrome(asked, places = usualPlaces()) {
  if (asked && !existsSync(asked)) {
    throw new Error(`No Chrome at CHROME_PATH, ${asked}.`)
  }
  const found = asked || places.find((place) => existsSync(place))
  if (!found) {
    throw new Error(
      "No Google Chrome found. Install it, or set CHROME_PATH to its executable."
    )
  }
  return found
}

/**
 * Opens a page in a headless Chrome with a profile of its own, and speaks the
 * DevTools protocol to it over two pipes: JSON messages, each ended by a zero
 * byte. A signal that stops the command takes Chrome and its profile with it.
 * @param {string} path
 * @param {number} [longestRunMs] A Chrome still busy after this long is killed.
 */
async function openChrome(path, longestRunMs = 180_000) {
  // Before the profile exists, so no signal can leave it behind.
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      kill()
      void ended.then(() => process.exit(1))
    })
  }
  // A Chrome that hangs doesn't answer SIGTERM.
  const kill = () => chrome.kill("SIGKILL")
  const profile = mkdtempSync(join(tmpdir(), "openpet-chrome-"))
  const chrome = spawn(
    path,
    [
      "--headless=new",
      "--remote-debugging-pipe",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] }
  )
  const [, , errors, toChrome, fromChrome] =
    /** @type {[null, null, import("node:stream").Readable, import("node:stream").Writable, import("node:stream").Readable]} */ (
      /** @type {unknown} */ (chrome.stdio)
    )
  let stderr = ""
  errors.setEncoding("utf8").on("data", (text) => (stderr += text))

  /** @type {Map<number, { resolve(result: any): void, reject(error: Error): void }>} */
  const calls = new Map()
  /** @type {Error | undefined} */
  let gone
  const ended = new Promise((resolve) => {
    /** @param {unknown} reason */
    const end = (reason) => {
      gone ??= new Error(`Chrome stopped (${reason}).\n${stderr}`)
      for (const { reject } of calls.values()) reject(gone)
      calls.clear()
      rmSync(profile, { recursive: true, force: true, maxRetries: 10 })
      resolve(undefined)
    }
    chrome.on("error", end)
    chrome.on("close", (code, signal) => end(signal ?? `exit code ${code}`))
  })
  setTimeout(() => {
    gone = new Error(`Chrome was still busy after ${longestRunMs / 1000} s.`)
    kill()
  }, longestRunMs).unref()
  // Writing to a Chrome that stopped fails here first. `ended` tells why.
  toChrome.on("error", () => {})

  let received = ""
  fromChrome.setEncoding("utf8").on("data", (text) => {
    const messages = (received + text).split("\0")
    received = messages.pop() ?? ""
    for (const message of messages) {
      const { id, result, error } = JSON.parse(message)
      if (error) calls.get(id)?.reject(new Error(error.message))
      else calls.get(id)?.resolve(result)
      calls.delete(id)
    }
  })

  let last = 0
  /** @type {string | undefined} */
  let sessionId
  /**
   * @param {string} method
   * @param {object} [params]
   * @returns {Promise<any>}
   */
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (gone) return reject(gone)
      const id = ++last
      calls.set(id, { resolve, reject })
      toChrome.write(JSON.stringify({ id, method, params, sessionId }) + "\0")
    })

  async function close() {
    sessionId = undefined
    // Chrome may stop before it answers.
    send("Browser.close").catch(() => {})
    await ended
  }

  /**
   * The value of an expression in the page, once it settles.
   * @param {string} expression
   */
  async function evaluate(expression) {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (exceptionDetails) {
      throw new Error(
        exceptionDetails.exception?.description ?? exceptionDetails.text
      )
    }
    return result.value
  }

  try {
    const { targetId } = await send("Target.createTarget", {
      url: "about:blank",
    })
    ;({ sessionId } = await send("Target.attachToTarget", {
      targetId,
      flatten: true,
    }))
    // `about:blank` lays out by the old rules, with no doctype.
    await send("Page.setDocumentContent", {
      frameId: targetId,
      html: "<!doctype html>",
    })
  } catch (error) {
    await close()
    throw error
  }
  return { send, evaluate, close }
}

export { findChrome, openChrome }
