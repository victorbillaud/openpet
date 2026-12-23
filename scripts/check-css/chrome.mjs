import { spawn } from "node:child_process"
import {
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readlinkSync,
  rmdirSync,
  rmSync,
} from "node:fs"
import { homedir, tmpdir } from "node:os"
import { delimiter, dirname, join } from "node:path"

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
 * byte. Both last until this process exits, and a Chrome that
 * stops or hangs ends it. End it with `process.exit`.
 * @param {string} path
 * @param {number} [longestRunMs]
 */
async function openChrome(path, longestRunMs = 180_000) {
  // Before the profile exists, so no signal can leave it behind.
  for (const signal of ["SIGINT", "SIGQUIT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => process.exit(1))
  }
  const profile = mkdtempSync(join(tmpdir(), "openpet-chrome-"))
  /** @type {import("node:child_process").ChildProcess | undefined} */
  let chrome
  process.on("exit", () => {
    try {
      // Its whole group: CHROME_PATH may be a script that starts Chrome.
      if (chrome?.pid) process.kill(-chrome.pid, "SIGKILL")
    } catch {
      chrome?.kill("SIGKILL")
    }
    try {
      // A killed Chrome leaves the folder of its socket, outside the profile.
      const folder = dirname(readlinkSync(join(profile, "SingletonSocket")))
      rmSync(join(folder, "SingletonSocket"))
      rmSync(join(folder, "SingletonCookie"))
      rmdirSync(folder)
    } catch {
      // This Chrome made none, or removed it.
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 10 })
  })
  const errors = join(profile, "stderr.txt")
  chrome = spawn(
    path,
    [
      "--headless=new",
      "--remote-debugging-pipe",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      // A download that a kill cuts would stay in the temporary folder.
      "--disable-background-networking",
      "--disable-component-update",
      "about:blank",
    ],
    {
      detached: true,
      stdio: ["ignore", "ignore", openSync(errors, "w"), "pipe", "pipe"],
    }
  )
  const [, , , toChrome, fromChrome] =
    /** @type {[null, null, null, import("node:stream").Writable, import("node:stream").Readable]} */ (
      /** @type {unknown} */ (chrome.stdio)
    )
  /** @param {string} problem */
  function fail(problem) {
    console.error(problem)
    process.exit(1)
  }
  chrome.on("error", (error) => fail(`Chrome stopped (${error}).`))
  chrome.on("exit", (code, signal) =>
    fail(
      `Chrome stopped (${signal ?? `exit code ${code}`}).\n${readFileSync(errors, "utf8")}`
    )
  )
  setTimeout(
    () => fail(`Chrome was still busy after ${longestRunMs / 1000} s.`),
    longestRunMs
  )
  // Writing to a Chrome that stopped fails here first. Its exit tells why.
  toChrome.on("error", () => {})

  /** @type {Map<number, { resolve(result: any): void, reject(error: Error): void }>} */
  const calls = new Map()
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
      const id = ++last
      calls.set(id, { resolve, reject })
      toChrome.write(JSON.stringify({ id, method, params, sessionId }) + "\0")
    })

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
  return { send, evaluate }
}

export { findChrome, openChrome }
