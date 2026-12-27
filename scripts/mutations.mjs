/** @typedef {[file: string, from: string, to: string]} Edit */

/** @type {{ name: string, edits: Edit[], projects: string[] }[]} */
const mutations = [
  {
    name: "the mixer ignores blend modes: the last proposal wins",
    edits: [
      [
        "packages/core/src/engine.ts",
        "          return combine(a, b)",
        "          return b",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "the mixer is quadratic per channel",
    edits: [
      [
        "packages/core/src/engine.ts",
        "for (const [channel, meta] of metas) {",
        "for (const [channel, meta] of metas) for (const _ of metas.keys()) {",
      ],
    ],
    projects: ["budget"],
  },
  {
    name: "a claim never releases",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (left <= 1) {",
        "if (left <= 1 && false) {",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "no gap after a release",
    edits: [
      [
        "packages/core/src/engine.ts",
        "gaps.set(channel, now + gap)",
        "gaps.set(channel, now)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the gap binds only the behavior that released",
    edits: [
      [
        "packages/core/src/engine.ts",
        "gaps.set(channel, now + gap)",
        "gaps.set(`${name} ${channel}`, now + gap)",
      ],
      [
        "packages/core/src/engine.ts",
        "(gaps.get(channel) ?? now) <= now",
        "(gaps.get(`${name} ${channel}`) ?? now) <= now",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the gap counts frame ticks instead of lived time",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (from > now) gaps.set(channel, from)",
        "if (from > state.tick) gaps.set(channel, from)",
      ],
      [
        "packages/core/src/engine.ts",
        "gaps.set(channel, now + gap)",
        "gaps.set(channel, state.tick + gap)",
      ],
      [
        "packages/core/src/engine.ts",
        "(gaps.get(channel) ?? now) <= now",
        "(gaps.get(channel) ?? state.tick) <= state.tick",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a request on the claim's last held tick is granted",
    edits: [
      [
        "packages/core/src/engine.ts",
        "(gaps.get(channel) ?? now) <= now",
        "(state.released[channel] ?? now) <= now",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a claim freezes a reflex",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      !holding &&\n      !behavior.base &&\n",
        "      !holding &&\n",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "a held channel drops the reflex's proposal",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (holder !== undefined && holder !== name && !behavior.base) continue",
        "if (holder !== undefined && holder !== name) continue",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "a claim waits for a reflex to rest",
    edits: [["packages/core/src/engine.ts", "          writer.base ||\n", ""]],
    projects: ["unit"],
  },
  {
    name: "blink is not a reflex",
    edits: [["packages/behaviors/src/blink.ts", "    base: true,\n", ""]],
    projects: ["aliveness"],
  },
  {
    name: "a profile channel may carry other metadata than its profile's",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (standard && !sameMeta(standard.meta, meta)) {",
        "if (standard && !sameMeta(standard.meta, standard.meta)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a channel may sit outside body.* and every profile",
    edits: [
      [
        "packages/core/src/engine.ts",
        '!channel.startsWith("body.")',
        '!channel.includes(".")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "linear interpolation ignores where it is between the frames",
    edits: [
      [
        "packages/playhead/src/interpolate.ts",
        "linear: (from, to, t) => from * (1 - t) + to * t,",
        "linear: (from) => from,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas eyes ignore their openness",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        'size * look.eye.ry * values["face.eyeOpenness"],',
        "size * look.eye.ry,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas face ignores the breath",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        'const breath = values["face.breath"]',
        "const breath = 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas mouth ignores its openness",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        'openDepth * values["face.mouthOpenness"]',
        "openDepth",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead jumps to the newest frame, as if only the latest mattered",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "dropBefore(playhead)\n",
        "frames = frames.slice(-1)\n",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the playhead keeps its first offset",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "offset = Math.min(offset, arrival - frame.timeMs)",
        "offset = offset === Infinity ? arrival - frame.timeMs : offset",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead takes the newest offset instead of the smallest",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "offset = Math.min(offset, arrival - frame.timeMs)",
        "offset = arrival - frame.timeMs",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead presents with no delay",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "time - offset - presentationDelayMs + latencyMs",
        "time - offset + latencyMs",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the playhead presents late, at twice the delay",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "time - offset - presentationDelayMs + latencyMs",
        "time - offset - 2 * presentationDelayMs + latencyMs",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the playhead resumes where it stopped after a stall instead of jumping to the present",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "let stopped = false",
        "let stopped = false\n  let resumed: number | undefined\n  let drawnAt = 0",
      ],
      [
        "packages/playhead/src/playhead.ts",
        "const playhead = playheadAt(now())",
        "const time = now()\n      const playhead = resumed === undefined ? playheadAt(time) : Math.min(playheadAt(time), resumed + Math.min(time - drawnAt, 50))\n      resumed = playhead\n      drawnAt = time",
      ],
      [
        "packages/playhead/src/playhead.ts",
        "dropBefore(playheadAt(arrival))",
        "dropBefore(resumed ?? -Infinity)",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the playhead blends across a skipped gap",
    edits: [["packages/playhead/src/playhead.ts", "!b || skipped(a, b)", "!b"]],
    projects: ["unit"],
  },
  {
    name: "the playhead draws its first frame on arrival, before it is due",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "if (playhead >= a.timeMs) {",
        "if (true) {",
      ],
    ],
    projects: ["unit", "demo"],
  },
  {
    name: "the playhead takes its first span for a tick, though it may be a gap",
    edits: [["packages/playhead/src/playhead.ts", "spans < 2 || ", ""]],
    projects: ["unit"],
  },
  {
    name: "the playhead finds a skipped gap with no margin for rounding",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "(b.tick - a.tick + 0.5) * msPerTick",
        "(b.tick - a.tick) * msPerTick",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the playhead extrapolates past the newest frame",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "timed[passed + 1] && timed[passed + 1]!.timeMs <= playhead",
        "timed[passed + 2] && timed[passed + 1]!.timeMs <= playhead",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead eases the breath toward each new value",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "let stopped = false",
        "let stopped = false\n  let eased = 0",
      ],
      [
        "packages/playhead/src/playhead.ts",
        "draw(values, clipAt(playhead))",
        'draw({ ...values, "face.breath": (eased += (values["face.breath"] - eased) * 0.15) }, clipAt(playhead))',
      ],
    ],
    projects: ["fidelity"],
  },
  {
    name: "a playhead that failed to draw is never detached",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "if (failure) throw failure.error",
        "if (failure) return",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the playhead keeps drawing after stop",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "if (stopped) return\n    try {",
        "try {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead asks for a draw after stop",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "if (stopped) return\n      if (failure)",
        "if (failure)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead keeps a clip past its end",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "progress >= 0 && progress < 1",
        "progress >= 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead shows a clip before its time",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "progress >= 0 && progress < 1",
        "progress < 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead keeps the older of two clips that overlap",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "clips = fromNewestDue(clips, playhead)",
        "clips = clips.filter(({ timeMs, payload }) => playhead < timeMs + payload.lengthMs)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead rests a `min` channel at 0",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "min: (meta) => meta.range[1],",
        "min: () => 0,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead rests an `add` channel at the bottom of its range",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "Math.min(max, Math.max(min, 0))",
        "min",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead rests an `add` channel at 0, outside its range",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "Math.min(max, Math.max(min, 0))",
        "0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead slides a channel the next frame lacks to rest",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "b?.channels[id] ?? start",
        "b?.channels[id] ?? rest",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playhead declares no channels",
    edits: [
      [
        "packages/playhead/src/playhead.ts",
        "capabilities: { channels: Object.keys(channels), events: [] },",
        "capabilities: { channels: [], events: [] },",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas declares the playhead's capabilities instead of its own",
    edits: [
      [
        "packages/renderer-canvas/src/renderer.ts",
        "    capabilities: { channels: faceChannels, events: [] },\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer rounds to 3 decimals",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "value.toFixed(4)",
        "value.toFixed(3)",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the CSS renderer keeps the capitals of a channel's id",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        ".replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)",
        "",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the CSS renderer ranks waiting last",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "const states = Object.keys(agentChannels)",
        'const states = Object.keys(agentChannels).sort((a, b) => +(a === "agent.waiting") - +(b === "agent.waiting"))',
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the CSS renderer names a state from 0.4 on",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "values[id]! > 0.5",
        "values[id]! > 0.4",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the CSS renderer writes unchanged values again",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "    if (style.getPropertyValue(name) === text) return\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer writes a variable before the page's `all` at each draw",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (stopped || style.getPropertyValue(name) === text) return",
        "return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer writes each variable twice",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (stopped || style.getPropertyValue(name) === text) return",
        "if (stopped) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer writes a variable that a page stopped as it was removed",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (!stopped) style.setProperty(name, text, priority)",
        "style.setProperty(name, text, priority)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer writes a variable that a page stopped as it was written",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (stopped || style.getPropertyValue(name) === text) return",
        "if (style.getPropertyValue(name) === text) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer never writes back what a page erased",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "    if (style.getPropertyValue(name) === text) return\n",
        "    if (seen.get(name) === text) return\n    seen.set(name, text)\n",
      ],
      [
        "packages/renderer-css/src/renderer.ts",
        "  let stopped = false\n",
        "  let stopped = false\n  const seen = new Map<string, string>()\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer takes what it wrote for the page's",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "      if (!found.size) {\n",
        "      if (true) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer loses an empty variable before `all`",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        '?? shown) || " "',
        "?? shown)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer writes the same state again",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "    if (element.getAttribute(name) === value) return\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer takes a missing variable for an empty one",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        '    if (!names.includes(name)) return ""\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer drops the page's empty variables on stop",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        'return style.getPropertyValue(name) || " "',
        "return style.getPropertyValue(name)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer reads `all` in place of a page's variable",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        '    if (names.indexOf(name) < names.indexOf("all")) return undefined\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer trusts what a removal returns in happy-dom",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "style.removeProperty(name) ?? shown",
        "style.removeProperty(name)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer notes no hidden variable before it takes it off",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "(element as HTMLElement).attributeStyleMap?.get(name) ?? shown",
        "undefined ?? shown",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer never draws in a page with no style map",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        ".attributeStyleMap?.get(name) ?? shown",
        ".attributeStyleMap.get(name) ?? shown",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer needs a style map to note a variable",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        ".attributeStyleMap?.get(name) ?? shown",
        ".attributeStyleMap?.get(name)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer notes an empty variable as a missing one",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        '              ) || " ",',
        "              ),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer puts a variable back that `stop` left to the page",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "            if (stopped) return\n            found.set(name, [value, priority])\n",
        "            found.set(name, [value, priority])\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer puts a variable back before it notes the page's own text",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "            found.set(name, [value, priority])\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer loses the !important of a variable it had to take off",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "            style.setProperty(name, value, priority)\n          }\n",
        "          }\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer goes on reading after `stop`",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "          if (stopped) return\n          found.set",
        "          found.set",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop forgets a page it never drew on",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "      if (!found.size) return\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop goes through the names only once",
    edits: [["packages/renderer-css/src/renderer.ts", "pass < 2", "pass < 1"]],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop leaves an empty style where there was none",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        '        if (!hadStyle && !style.length) put("style", null)\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop takes the empty style off a page that has one",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (!hadStyle && !style.length)",
        "if (!style.length)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop takes off a style that the page gave",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (!hadStyle && !style.length)",
        "if (!hadStyle)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop removes a style that nothing has read",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        'put("style", null)',
        'element.removeAttribute("style")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop looks at what is left before the page's answer",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        '        if (!hadStyle && !style.length) put("style", null)\n      }\n',
        '      }\n        if (!hadStyle && !style.length) put("style", null)\n',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop ignores that the page changed a priority",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (isRight && read(name) === value) continue",
        "if (read(name) === value) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop changes what is already right",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "          if (isRight && read(name) === value) continue\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer leaves its variables behind after stop",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "          style.removeProperty(name)\n          if (value)",
        "          if (value)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer drops the page's own variables on stop",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "          if (value) style.setProperty(name, value, priority)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer drops the priority of the page's own variables on stop",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (value) style.setProperty(name, value, priority)",
        "if (value) style.setProperty(name, value)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer asks for frames after stop",
    edits: [
      ["packages/renderer-css/src/renderer.ts", "      playhead.stop()\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer's stop runs twice",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "      if (stopped) return\n      stopped = true\n",
        "      stopped = true\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer finishes a draw that stops it",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "    if (stopped) return\n    const text",
        "    const text",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer drops the mark of a page's !important variable",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "    style.setProperty(name, text, priority)\n    if (stopped ||",
        "    style.setProperty(name, text)\n    if (stopped ||",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer lets two channels share a variable",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (other !== undefined) {",
        'if (other?.startsWith("the clip")) {',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer lets a channel write the clip's variables",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "if (other !== undefined) {",
        'if (other !== undefined && !other.startsWith("the clip")) {',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer declares no clip event",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        'events: ["clip"]',
        "events: []",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer takes a builder's metadata for a shared channel",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "{ ...own, ...shared }",
        "{ ...shared, ...own }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the CSS renderer reads the page when it loads",
    edits: [
      [
        "packages/renderer-css/src/renderer.ts",
        "const states = Object.keys(agentChannels)",
        "void globalThis.document\nconst states = Object.keys(agentChannels)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the starter creature's recovered opens no pool",
    edits: [
      [
        "examples/starter/creature.ts",
        '    recovered: { reactions: ["relief", "brighten"] },\n',
        "",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "the web host waits for a display frame before tick zero",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "frame()\n      return",
        "pending = requestFrame(frame)\n      return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host reads the real clock, not its own",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "runtime.advance(now())",
        "runtime.advance(performance.now())",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host's stop cancels nothing",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "stop: () => cancelFrame(pending)",
        "stop: () => {}",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host's stop cancels a stale frame id",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "pending = requestFrame(frame)",
        "requestFrame(frame)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host advances before requesting the next frame",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "pending = requestFrame(frame)\n        try {\n          runtime.advance(now())",
        "try {\n          runtime.advance(now())\n          pending = requestFrame(frame)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host passes its clock in microseconds",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "runtime.advance(now())",
        "runtime.advance(now() * 1000)",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "the web demo's playback counts time from zero, not its first advance",
    edits: [["demos/web/play.ts", "elapsed = now - start", "elapsed = now"]],
    projects: ["demo"],
  },
  {
    name: "the web demo marks inputs that have no row",
    edits: [
      [
        "demos/web/marks.ts",
        "return row === -1 ? [] : [{ atMs, row, label }]",
        "return [{ atMs, row, label }]",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's look marks leave out the target",
    edits: [["demos/lanes.ts", "`look ${intent.target}`", '"look"']],
    projects: ["demo"],
  },
  {
    name: "the web demo's feel marks leave out the level",
    edits: [
      [
        "demos/lanes.ts",
        "`feel ${intent.emotion} ${intent.level}`",
        "`feel ${intent.emotion}`",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo passes a mark only after its time",
    edits: [
      [
        "demos/web/play.ts",
        "elapsedMs: number) => atMs <= elapsedMs",
        "elapsedMs: number) => atMs < elapsedMs",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo sends an event a frame after its mark passes",
    edits: [
      [
        "demos/web/play.ts",
        "isDue(events[next]!.atMs, elapsed);",
        "events[next]!.atMs < elapsed;",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo shows a code unit a frame after its time",
    edits: [
      [
        "demos/web/play.ts",
        "reveal((at) => isDue(at, elapsed))",
        "reveal((at) => at < elapsed)",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's dropped tags lose their reason",
    edits: [
      [
        "demos/web/play.ts",
        "`Dropped ${entry.tag} (${entry.reason})`",
        "`Dropped ${entry.tag}`",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's playback orders the lines of one time backwards",
    edits: [
      [
        "demos/web/play.ts",
        "].sort((a, b) => a.atMs - b.atMs)",
        "].reverse().sort((a, b) => a.atMs - b.atMs)",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's playback gives watch a new stream on every advance",
    edits: [
      ["demos/web/play.ts", "      if (lines !== shown) {\n", "      {\n"],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's stream shows a code unit the runtime wasn't told",
    edits: [
      [
        "demos/web/play.ts",
        "text.text.slice(0, text.display.shown)",
        "text.text.slice(0, text.display.shown + 1)",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo tells the runtime a code unit its stream doesn't show",
    edits: [
      [
        "demos/web/play.ts",
        "showText: (units) => runtime.showText(units)",
        "showText: (units) => runtime.showText(units+1)",
      ],
    ],
    projects: ["demo", "determinism"],
  },
  {
    name: "the web demo drops an intent at the end of the text",
    edits: [
      [
        "demos/web/play.ts",
        "runtime.express(intent)\n          if",
        "if (display.shown < text.length) runtime.express(intent)\n          if",
      ],
    ],
    projects: ["demo", "determinism"],
  },
  {
    name: "the web demo reports the texts of one advance last first",
    edits: [
      [
        "demos/web/play.ts",
        "for (const text of reveals) {\n      if (text.ended",
        "for (const text of reveals.toReversed()) {\n      if (text.ended",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo ends a text before its last code units",
    edits: [
      [
        "demos/web/play.ts",
        "showText: (units) => runtime.showText(units)",
        "showText: (units) => {runtime.endText(); runtime.showText(units)}",
      ],
    ],
    projects: ["demo", "determinism"],
  },
  {
    name: "the web demo never ends a text",
    edits: [
      [
        "demos/web/play.ts",
        "        endText: () => runtime.endText()",
        "        endText: () => {}",
      ],
    ],
    projects: ["demo", "determinism"],
  },
  {
    name: "the web demo reports what showed before a session.start after it",
    edits: [["demos/web/play.ts", "        reveal((at) => at < atMs)\n", ""]],
    projects: ["demo"],
  },
  {
    name: "the web demo's playhead runs past the end",
    edits: [
      [
        "demos/web/marks.ts",
        "const atMs = Math.min(elapsedMs, durationMs)",
        "const atMs = elapsedMs",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's clock never tells hours",
    edits: [
      [
        "demos/web/marks.ts",
        "const hours = durationMs >= 3_600_000",
        "const hours = durationMs > 3_600_000 * 24",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's URL takes any number as a seed",
    edits: [
      [
        "demos/web/url.ts",
        "requested !== null && /^-?\\d+$/.test(requested) && isSeed(Number(requested))",
        "requested !== null && isSeed(Number(requested))",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's URL takes a seed past 32 bits",
    edits: [["demos/web/url.ts", "value < 2 ** 31", "value <= 2 ** 31"]],
    projects: ["demo"],
  },
  {
    name: "the web demo's URL plays an unknown replay",
    edits: [
      [
        "demos/web/url.ts",
        "replay !== null && fixtures.includes(replay) ? replay : undefined",
        "replay !== null ? replay : undefined",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's URL plays a replay at a random seed by default",
    edits: [["demos/web/url.ts", ": replaySeed", ": randomSeed()"]],
    projects: ["demo"],
  },
  {
    name: "the web demo's URL forgets the replay",
    edits: [
      [
        "demos/web/url.ts",
        'if (scenario !== undefined) params.set("replay", scenario)',
        'if (scenario === "") params.set("replay", scenario)',
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's hidden view draws anyway",
    edits: [
      [
        "demos/web/views.ts",
        "if (view === shown) draw(values)",
        "draw(values)",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's hidden view gets no frames",
    edits: [
      [
        "demos/web/views.ts",
        "renderers: playheads,",
        "renderers: new Map([...playheads].map(([view, playhead]) => [view, { ...playhead, render: (frame) => { if (view === shown) playhead.render(frame) } }])),",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo swallows a view's failure, so the runtime never detaches it",
    edits: [
      [
        "demos/web/views.ts",
        "if (view === shown) draw(values)",
        "if (view === shown) try { draw(values) } catch {}",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo shows a view it doesn't have",
    edits: [
      [
        "demos/web/views.ts",
        "if (playheads.has(view)) shown = view",
        "shown = view",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "a renderer can widen the breath's range",
    edits: [
      [
        "packages/contract/src/index.ts",
        "range: Object.freeze([0, 2] as const),",
        "range: [0, 2] as const,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "face.gazeX keeps the smallest proposal",
    edits: [
      [
        "packages/contract/src/index.ts",
        '"face.gazeX": Object.freeze({\n      range: Object.freeze([-1, 1] as const),\n      blend: "add",',
        '"face.gazeX": Object.freeze({\n      range: Object.freeze([-1, 1] as const),\n      blend: "min",',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "face.gazeY can't look down",
    edits: [
      [
        "packages/contract/src/index.ts",
        '"face.gazeY": Object.freeze({\n      range: Object.freeze([-1, 1] as const),',
        '"face.gazeY": Object.freeze({\n      range: Object.freeze([0, 1] as const),',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the text face opens the mouth from 0.3 again",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        '{ from: 0.15, glyph: "o" },',
        '{ from: 0.3, glyph: "o" },',
      ],
    ],
    projects: ["fidelity"],
  },
  {
    name: "the text face opens the mouth at lipsync's parted rest",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        '{ from: 0.15, glyph: "o" },',
        '{ from: 0.04, glyph: "o" },',
      ],
    ],
    projects: ["fidelity"],
  },
  {
    name: "the text face writes every frame of a burst",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        "const newest = queued[count - 1]",
        "for (const frame of queued.slice(0, count - 1)) write(textFace(frame))\n    const newest = queued[count - 1]",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the text face writes the oldest frame due",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        "const newest = queued[count - 1]",
        "const newest = count > 0 ? queued[0] : undefined",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the text face presents on arrival with no delay",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        "frame.timeMs + offset + presentationDelayMs - latencyMs - time",
        "frame.timeMs + offset - latencyMs - time",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the text face keeps its first offset",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        "offset = Math.min(offset, arrival - frame.timeMs)",
        "offset = offset === Infinity ? arrival - frame.timeMs : offset",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a text face that failed to write is never detached",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        "if (failure) throw failure.error",
        "if (failure) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the terminal host writes after stop",
    edits: [
      [
        "packages/host-terminal/src/index.ts",
        "      if (stopped) return\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the terminal host goes silent when an earlier run's stop is called again",
    edits: [
      [
        "packages/host-terminal/src/index.ts",
        "if (run === runs) stopped = true",
        "stopped = true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the terminal host stays silent once it has stopped, on a later run too",
    edits: [
      ["packages/host-terminal/src/index.ts", "      stopped = false\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "the text face declares face.gazeY, which it doesn't draw",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        '  "face.eyeOpenness",\n',
        '  "face.eyeOpenness",\n  "face.gazeY",\n',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "channel metadata may differ in where its range starts",
    edits: [
      [
        "packages/core/src/engine.ts",
        "a.range[0] === b.range[0] &&",
        "true &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host keeps ticking a runtime that throws",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "cancelFrame(pending)\n          throw error",
        "throw error",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web host's clock runs twice as fast",
    edits: [
      [
        "packages/host-web/src/index.ts",
        "runtime.advance(now())",
        "runtime.advance(now() * 2)",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "the impulses hold half as long",
    edits: [["packages/core/src/affect.ts", "holdMs: 1000,", "holdMs: 500,"]],
    projects: ["unit"],
  },
  {
    name: "the impulses reach zero at 20 s",
    edits: [
      ["packages/core/src/affect.ts", "zeroAtMs: 15_000,", "zeroAtMs: 20_000,"],
    ],
    projects: ["unit"],
  },
  {
    name: "the mood moves twice as fast",
    edits: [
      [
        "packages/core/src/affect.ts",
        "moodPerMinute: 0.2,",
        "moodPerMinute: 0.4,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the mood decays slower than it rises",
    edits: [
      [
        "packages/core/src/affect.ts",
        "return mood[d] + clamp(clamp(net[d], 1) - mood[d], step)",
        "return mood[d] + Math.max(-step / 4, Math.min(step, clamp(net[d], 1) - mood[d]))",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a repeat counts in full however soon it comes",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const scale = last === undefined ? 1 : Math.min(1, (now - last) / recovery)",
        "const scale = 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an appraisal's own recovery time is ignored",
    edits: [
      [
        "packages/core/src/affect.ts",
        "entry.recoveryMs ?? affectDefaults.recoveryMs,",
        "affectDefaults.recoveryMs,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "expressiveness doesn't scale impulses",
    edits: [
      [
        "packages/core/src/affect.ts",
        "scale * character.expressiveness",
        "scale",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the impulses keep only the newest one",
    edits: [
      [
        "packages/core/src/affect.ts",
        "net.pleasantness += impulse.pleasantness * left",
        "net.pleasantness = impulse.pleasantness * left",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an end event never releases its hold",
    edits: [
      [
        "packages/core/src/affect.ts",
        "fallsFrom: Math.min(impulse.fallsFrom, now),",
        "fallsFrom: impulse.fallsFrom,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an end event releases holds of any id",
    edits: [
      [
        "packages/core/src/affect.ts",
        "hold.id === event.id &&\n          hold.agent === event.agent &&",
        "hold.agent === event.agent &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an end releases a hold of another agent",
    edits: [
      [
        "packages/core/src/affect.ts",
        "hold.id === event.id &&\n          hold.agent === event.agent &&",
        "hold.id === event.id &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a hold forgets its agent",
    edits: [
      [
        "packages/core/src/affect.ts",
        "            ...(agent === undefined ? {} : { agent }),\n            id: event.id,\n            until",
        "            id: event.id,\n            until",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an impulse's cause forgets its agent",
    edits: [
      [
        "packages/core/src/affect.ts",
        "                ...(agent === undefined ? {} : { agent }),\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a duplicate start gives an impulse",
    edits: [
      [
        "packages/core/src/affect.ts",
        "    work.count++\n    if (duplicate) continue\n",
        "    work.count++\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a silent close keeps the holds",
    edits: [
      [
        "packages/core/src/affect.ts",
        "for (const { kind, agent, id } of closed) {",
        "for (const { kind, agent, id } of []) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a silent close lets another agent's hold fall",
    edits: [
      [
        "packages/core/src/affect.ts",
        "hold.id === id &&\n          hold.agent === agent &&",
        "hold.id === id &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a silent close lets a hold on another kind fall",
    edits: [
      [
        "packages/core/src/affect.ts",
        "hold.until.some((type) => type.startsWith(`${kind}.`))",
        "true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the open work records no silent close",
    edits: [
      [
        "packages/core/src/work.ts",
        "        else closed.push({ kind: from, ...open })\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a moment counts every agent's facts",
    edits: [
      [
        "packages/core/src/moments.ts",
        "fact.agent === agent &&\n          (!moment.releases",
        "(!moment.releases",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a release counts the failures after its tool started",
    edits: [
      [
        "packages/core/src/moments.ts",
        "(start !== undefined && fact.order! < start.order)",
        "start !== undefined",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a release counts with no open start",
    edits: [
      [
        "packages/core/src/moments.ts",
        "(start !== undefined && fact.order! < start.order)",
        "(start === undefined || fact.order! < start.order)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "memory keeps a fact with the same type, agent and id",
    edits: [
      [
        "packages/core/src/moments.ts",
        'return !(\n            fact.key.kind === "event" &&',
        "return !(\n            false &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "memory replaces another agent's fact with the same id",
    edits: [
      [
        "packages/core/src/moments.ts",
        "fact.agent === agent &&\n            fact.cause === cause.cause",
        "fact.cause === cause.cause",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a fact forgets its agent",
    edits: [["packages/core/src/moments.ts", "          ...ofAgent,\n", ""]],
    projects: ["unit"],
  },
  {
    name: "a release ends another agent's impulse with the same id",
    edits: [
      [
        "packages/core/src/affect.ts",
        "          fact.agent === impulse.cause.agent &&\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "every event takes the same place in the order",
    edits: [
      [
        "packages/core/src/work.ts",
        "const order = seen++",
        "const order = seen",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an end hands memory no start",
    edits: [
      ["packages/core/src/work.ts", "      ...(start ? { start } : {}),\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "the demo creature appraises a grant",
    edits: [
      [
        "demos/creature.ts",
        "    // A cancel, a grant and a denial have no entry",
        '    "approval.granted": { pleasantness: 0.1 },\n    // A cancel, a grant and a denial have no entry',
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "the demo creature's failed turn weighs less than a failed tool",
    edits: [
      [
        "demos/creature.ts",
        '"turn.failed": { pleasantness: -0.1, energy: 0.1 }',
        '"turn.failed": { pleasantness: -0.05, energy: 0.1 }',
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "the demo creature's failingRepeatedly counts failed turns",
    edits: [
      [
        "demos/creature.ts",
        'on: "tool.failed",\n      counts: "tool.failed",',
        'on: "turn.failed",\n      counts: "turn.failed",',
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a pleasant do plays while the root turn has a failure",
    edits: [
      [
        "packages/core/src/clips.ts",
        "!(failing && clips[clip]!.toward.pleasantness > 0)",
        "true",
      ],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "the do gate drops a do toward anything",
    edits: [
      [
        "packages/core/src/clips.ts",
        "!(failing && clips[clip]!.toward.pleasantness > 0)",
        "!failing",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the do gate drops a do with no pleasantness",
    edits: [
      [
        "packages/core/src/clips.ts",
        "clips[clip]!.toward.pleasantness > 0)",
        "clips[clip]!.toward.pleasantness >= 0)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the engine never tells do of a failure",
    edits: [
      [
        "packages/core/src/engine.ts",
        "    opened.work.unanswered.length > 0,\n",
        "    false,\n",
      ],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "a failure with no open turn of its agent gates do",
    edits: [
      [
        "packages/core/src/work.ts",
        'event.type === "tool.failed" && lists.turn.some(ofAgent)',
        'event.type === "tool.failed"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the do gate reads only the root agent",
    edits: [
      [
        "packages/core/src/engine.ts",
        "    opened.work.unanswered.length > 0,\n",
        "    opened.work.unanswered.some(({ agent }) => agent === undefined),\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cancelled tool gates do",
    edits: [
      [
        "packages/core/src/work.ts",
        'event.type === "tool.failed" && lists',
        '(event.type === "tool.failed" || event.type === "tool.cancelled") && lists',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a success of a tool started before the failure lifts the do gate",
    edits: [["packages/core/src/work.ts", "start.order > mark.order", "true"]],
    projects: ["unit"],
  },
  {
    name: "a success with no open start lifts the do gate",
    edits: [
      [
        "packages/core/src/work.ts",
        'event.type === "tool.succeeded" && start)',
        'event.type === "tool.succeeded")',
      ],
      [
        "packages/core/src/work.ts",
        "if (mark && start.order > mark.order)",
        "if (mark && (start?.order ?? Infinity) > mark.order)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a turn's close keeps the do gate",
    edits: [
      ["packages/core/src/work.ts", "      if (start) answer(agent)\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "an end of a turn that isn't open lifts the do gate",
    edits: [
      [
        "packages/core/src/work.ts",
        "      if (start) answer(agent)\n",
        "      answer(agent)\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a new turn keeps the do gate",
    edits: [
      [
        "packages/core/src/work.ts",
        '      if (kind === "turn") answer(agent)\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "session.start keeps the do gate",
    edits: [
      [
        "packages/core/src/work.ts",
        "      lists.approval = []\n      unanswered = []\n",
        "      lists.approval = []\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "held impulses feed the mood",
    edits: [
      [
        "packages/core/src/affect.ts",
        "    if (impulse.hold && u < 0) continue\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a turn.ended releases no hold",
    edits: [
      [
        "packages/core/src/affect.ts",
        '    if ("id" in event) {\n      const kind',
        '    if ("id" in event && event.type !== "turn.ended") {\n      const kind',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a hold ignores its entry's cap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "return entry?.holdCapMs ?? affectDefaults.holdCapMs",
        "return affectDefaults.holdCapMs",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a hold with no cap of its own lasts 1 s",
    edits: [
      [
        "packages/core/src/affect.ts",
        "return entry?.holdCapMs ?? affectDefaults.holdCapMs",
        "return entry?.holdCapMs ?? affectDefaults.holdMs",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts any hold cap",
    edits: [
      [
        "packages/core/src/engine.ts",
        "holdCapMs >= 0 && Number.isFinite(msToTicks(holdCapMs, options.tickHz))",
        "true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a hold cap needs nothing to hold until",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!holdsUntil?.length) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a hold lasts up to 4 min",
    edits: [
      [
        "packages/core/src/affect.ts",
        "holdCapMs: 120_000,",
        "holdCapMs: 240_000,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "session.start keeps the impulses and the mood",
    edits: [
      [
        "packages/core/src/affect.ts",
        "      mood = neutral\n      impulses = []\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a skipped gap ages nothing",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const now = state.lived + skippedTicks",
        "const now = state.lived",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a skipped gap is simulated tick by tick",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const now = state.lived + skippedTicks",
        "let now = state.lived\n  for (let i = 0; i < skippedTicks; i++) {\n    work.count++\n    now++\n  }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the mood moves one tick's worth over a skipped gap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "moodPerTick * input.skippedTicks,",
        "0,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the rate cap widens over a skipped gap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const shownStep = affectDefaults.shownPerSecond / tickHz",
        "const shownStep = (affectDefaults.shownPerSecond * (1 + input.skippedTicks)) / tickHz",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an event with no appraisal entry gets a default impulse",
    edits: [
      [
        "packages/core/src/affect.ts",
        "appraisal[event.type]\n    if (!entry) continue",
        "appraisal[event.type] ?? { energy: 0.1 }\n    if (!entry) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the affect moves at twice the rate cap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "shownPerSecond: 1,",
        "shownPerSecond: 2,",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "the shown affect isn't clamped to ±1",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const target = clamp(character.baseline[d] + bounded, 1)",
        "const target = clamp(character.baseline[d] + bounded, Infinity)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the shown affect starts at neutral, not at the baseline",
    edits: [
      [
        "packages/core/src/affect.ts",
        "shown: both((d) => clamp(character.baseline[d], 1)),",
        "shown: neutral,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the affect keeps its repeat memory in a module object shared across runs",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const neutral: Affect = Object.freeze({ pleasantness: 0, energy: 0 })",
        "const neutral: Affect = Object.freeze({ pleasantness: 0, energy: 0 })\nconst sharedSeen: Partial<Record<EventType, number>> = {}",
      ],
      [
        "packages/core/src/affect.ts",
        "    impulses: [],\n    lastSeen: {},",
        "    impulses: [],\n    lastSeen: sharedSeen,",
      ],
      [
        "packages/core/src/affect.ts",
        "      lastSeen = {}\n",
        "      lastSeen = sharedSeen\n",
      ],
      [
        "packages/core/src/affect.ts",
        "lastSeen = { ...lastSeen, [event.type]: now }",
        "lastSeen = Object.assign(lastSeen, { [event.type]: now })",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "the affect drifts with a counter shared across runs",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const neutral: Affect = Object.freeze({ pleasantness: 0, energy: 0 })",
        "const neutral: Affect = Object.freeze({ pleasantness: 0, energy: 0 })\nconst drift = { ticks: 0 }",
      ],
      [
        "packages/core/src/affect.ts",
        "return affect.shown[d] + clamp(target - affect.shown[d], shownStep)",
        "return affect.shown[d] + clamp(target - affect.shown[d], shownStep) + drift.ticks++ * 1e-15",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "a behavior may declare an affect.* channel",
    edits: [
      [
        "packages/core/src/engine.ts",
        'const sharedPrefixes = ["affect.", "agent.", "attention.", "reflex."]',
        'const sharedPrefixes = ["agent.", "attention.", "reflex."]',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a behavior may declare an agent.*, attention.* or reflex.* channel",
    edits: [
      [
        "packages/core/src/engine.ts",
        'const sharedPrefixes = ["affect.", "agent.", "attention.", "reflex."]',
        'const sharedPrefixes = ["affect."]',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reflex.breath carries the sigh",
    edits: [
      [
        "packages/core/src/engine.ts",
        '["reflex.breath", 2 * breath - 1],',
        '["reflex.breath", Math.min(1, 2 * (proposals.get("face.breath") ?? [breath]).reduce((a, b) => a + b) - 1)],',
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "reflex.breath rests at 0, half full",
    edits: [
      [
        "packages/core/src/engine.ts",
        '["reflex.breath", 2 * breath - 1],',
        '["reflex.breath", breath],',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reflex.blink is 1 while the eyes are open",
    edits: [
      [
        "packages/core/src/engine.ts",
        '["reflex.blink", 1 - eyeOpenness],',
        '["reflex.blink", eyeOpenness],',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reflex.blink carries a clip on the eyes",
    edits: [
      [
        "packages/core/src/engine.ts",
        '["reflex.blink", 1 - eyeOpenness],',
        '["reflex.blink", 1 - Math.min(eyeOpenness, ...(proposals.get("face.eyeOpenness") ?? []))],',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "attention.x and attention.y leave out the darts",
    edits: [
      [
        "packages/core/src/engine.ts",
        '["attention.x", gaze.x],\n    ["attention.y", gaze.y],',
        '["attention.x", rhythms.gaze.to.x],\n    ["attention.y", rhythms.gaze.to.y],',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an agent's lower state replaces its higher one",
    edits: [["packages/core/src/agent.ts", "above > 0 ||", "above !== 0 ||"]],
    projects: ["unit"],
  },
  {
    name: "the root's text outranks its approval",
    edits: [
      [
        "packages/core/src/agent.ts",
        "  waiting: 0,\n  speaking: 1,",
        "  waiting: 1,\n  speaking: 0,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a tool counts as work with no turn open",
    edits: [["packages/core/src/agent.ts", "if (inTurn)", "if (at >= 0)"]],
    projects: ["unit"],
  },
  {
    name: "a tool nobody closed counts again in the next turn",
    edits: [
      [
        "packages/core/src/work.ts",
        "      if (lists.turn.length > 0) return\n",
        "      if (lists.turn.length >= 0) return\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a tool stops counting while another agent's turn is still open",
    edits: [
      [
        "packages/core/src/work.ts",
        "      if (lists.turn.length > 0) return\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cancel drops a state another agent is still in",
    edits: [
      [
        "packages/core/src/agent.ts",
        "if (standings.has(each)) continue",
        "if (standings.has(each) && !cutting) continue",
      ],
      [
        "packages/core/src/agent.ts",
        "if (standings.has(standing)) {",
        "if (standings.has(standing) && !cut.has(standing)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a state that ends early turns its rise around",
    edits: [
      [
        "packages/core/src/agent.ts",
        "rising && !holds && (ease.over || !wasCut)",
        "rising && !holds && ease.over",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cancelled state still finishes its rise",
    edits: [
      [
        "packages/core/src/agent.ts",
        "rising && !holds && (ease.over || !wasCut)",
        "rising && !holds",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a session.start still lets a rise finish",
    edits: [
      [
        "packages/core/src/agent.ts",
        '  "session.start",\n  "turn.cancelled",',
        '  "turn.cancelled",',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cancelled turn still lets a rise finish",
    edits: [
      [
        "packages/core/src/agent.ts",
        '  "session.start",\n  "turn.cancelled",',
        '  "session.start",',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a finished rise never falls once its state is over",
    edits: [
      [
        "packages/core/src/agent.ts",
        "before.over && !rising\n",
        "before.over && !rising && before.from > 1\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a rise that starts during a fall starts from 0",
    edits: [
      [
        "packages/core/src/agent.ts",
        ": { from, to: 1, since: now }",
        ": { from: 0, to: 1, since: now }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a state that returns restarts its unfinished rise",
    edits: [
      [
        "packages/core/src/agent.ts",
        "? { from: ease.from, to: 1, since: ease.since }",
        "? { from, to: 1, since: now }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an agent.* channel falls as fast as it rises",
    edits: [
      [
        "packages/core/src/agent.ts",
        "const length = to === 1 ? rise : fall",
        "const length = to === 1 ? rise : rise",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an agent.* channel moves linearly",
    edits: [
      [
        "packages/core/src/agent.ts",
        "from + (to - from) * smoothstep(taken / length)",
        "from + (to - from) * (taken / length)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the agent's state ages on frame ticks instead of lived time",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      interrupted,\n    },\n    now,\n    state.tickHz,\n    work\n  )\n  const mixed",
        "      interrupted,\n    },\n    state.tick,\n    state.tickHz,\n    work\n  )\n  const mixed",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt drops speaking on its own tick",
    edits: [
      [
        "packages/core/src/agent.ts",
        "since: holds ? now + 1 : now",
        "since: now",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt lets speaking finish its rise",
    edits: [["packages/core/src/agent.ts", '    cut.add("speaking")\n', ""]],
    projects: ["unit"],
  },
  {
    name: "an interrupt holds speaking though it was falling",
    edits: [
      [
        "packages/core/src/agent.ts",
        "before.over && !rising\n",
        "before.over && !rising && !tick.interrupted\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt drops a tool still open",
    edits: [
      [
        "packages/core/src/agent.ts",
        "if (standings.has(standing)) {",
        "if (standings.has(standing) && !tick.interrupted) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "thinking pulses after an interrupt",
    edits: [
      ["packages/core/src/agent.ts", "      if (stopped) return ease\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt stops new rises on its own tick only",
    edits: [
      [
        "packages/core/src/agent.ts",
        "(tick.interrupted || state.stopped === true)",
        "tick.interrupted",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a duplicate start ends the stop",
    edits: [
      [
        "packages/core/src/agent.ts",
        "starts.has(event.type) && !duplicate",
        "starts.has(event.type)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "new text doesn't end the stop",
    edits: [
      [
        "packages/core/src/agent.ts",
        "      started = true\n      text ??=",
        "      text ??=",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a text that ends ends the stop",
    edits: [
      [
        "packages/core/src/agent.ts",
        "    if (units > 0) {\n      started = true",
        "    started = true\n    if (units > 0) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a tool as short as a tick gives no rise",
    edits: [
      [
        "packages/core/src/agent.ts",
        '{ standing: "working", fresh: at === now }',
        '{ standing: "working", fresh: false }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a turn as short as a tick gives no rise",
    edits: [
      [
        "packages/core/src/agent.ts",
        '{ standing: "thinking", fresh: at === now }',
        '{ standing: "thinking", fresh: false }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "any tool that closes gives a rise, however old",
    edits: [
      [
        "packages/core/src/agent.ts",
        '{ standing: "working", fresh: at === now }',
        '{ standing: "working", fresh: true }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an approval as short as a tick lights waiting",
    edits: [
      [
        "packages/core/src/agent.ts",
        "if (approval.at < now || pending.has(approval)) {",
        "if (approval.at >= 0) {",
      ],
      [
        "packages/core/src/agent.ts",
        '{ standing: "waiting", fresh: false }',
        '{ standing: "waiting", fresh: true }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an approval as short as a tick hides a tool",
    edits: [
      [
        "packages/core/src/agent.ts",
        "if (approval.at < now || pending.has(approval)) {",
        "if (approval.at >= 0) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an approval still pending counts only from the next tick",
    edits: [
      [
        "packages/core/src/agent.ts",
        "if (approval.at < now || pending.has(approval)) {",
        "if (approval.at < now) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cancelled tool as short as a tick gives a rise",
    edits: [
      [
        "packages/core/src/agent.ts",
        "if (brief.has(standing) && !wasCut) {",
        "if (brief.has(standing)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "work or text as short as a tick gives a rise after a skipped gap",
    edits: [
      ["packages/core/src/agent.ts", "if (!tick.wake) {", "if (now >= 0) {"],
    ],
    projects: ["unit"],
  },
  {
    name: "a text as short as a tick gives no rise",
    edits: [
      [
        "packages/core/src/agent.ts",
        '{ standing: "speaking", fresh: true }',
        '{ standing: "speaking", fresh: false }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a rise from a tool as short as a tick never falls",
    edits: [
      [
        "packages/core/src/agent.ts",
        "{ from, to: 1, since: now, over: true }",
        "{ from, to: 1, since: now }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the agent's state reads only what the tick ends on",
    edits: [
      ["packages/core/src/agent.ts", "read(left, text,", "read(open, text,"],
    ],
    projects: ["unit"],
  },
  {
    name: "an agent's last state of the tick counts, not its highest",
    edits: [
      [
        "packages/core/src/agent.ts",
        "hold(highest, agent, held)",
        "highest.set(agent, held)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a new tool beside an older one gives no rise",
    edits: [
      [
        "packages/core/src/agent.ts",
        "above > 0 || (above === 0 && held.fresh)",
        "above > 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cancel on the tick turns a rise around whatever ended the state",
    edits: [["packages/core/src/agent.ts", "else cut.delete(each)", ""]],
    projects: ["unit"],
  },
  {
    name: "any event that ends a state turns its rise around",
    edits: [
      [
        "packages/core/src/agent.ts",
        "read(left, text, cuts.has(event.type))",
        "read(left, text, true)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a text open before the tick hides no tool on it",
    edits: [
      [
        "packages/core/src/agent.ts",
        "tick.speaking && !tick.interrupted",
        "tick.speaking && now < 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupted text still hides a tool on its tick",
    edits: [
      [
        "packages/core/src/agent.ts",
        "tick.speaking && !tick.interrupted",
        "tick.speaking",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a text a session.start closed still hides a tool",
    edits: [
      [
        "packages/core/src/agent.ts",
        '    if (event.type === "session.start") text = undefined\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the last part of a hidden text gives a rise",
    edits: [["packages/core/src/agent.ts", "text ??= {", "text = {"]],
    projects: ["unit"],
  },
  {
    name: "a text that ends hides the one after it on the same tick",
    edits: [
      ["packages/core/src/agent.ts", "    if (ended) text = undefined\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "work that ran whole gives no rise while its channel is up",
    edits: [
      [
        "packages/core/src/agent.ts",
        "if (brief.has(standing) && !wasCut) {",
        "if (brief.has(standing) && !wasCut && ease.to === 0) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a later cancel cuts a rise its state had already left",
    edits: [
      [
        "packages/core/src/agent.ts",
        "rising && !holds && (ease.over || !wasCut)",
        "rising && !holds && !wasCut",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a frame leaves out affect.energy",
    edits: [
      [
        "packages/core/src/engine.ts",
        '    ["affect.energy", affect.shown.energy],\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the character's baseline isn't checked",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (outside(baseline.pleasantness) || outside(baseline.energy)) {",
        "if (outside(baseline.pleasantness) && !outside(baseline.pleasantness)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the character's expressiveness isn't checked",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!(expressiveness >= 0 && Number.isFinite(expressiveness))) {",
        "if (Number.isNaN(expressiveness)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the mixer counts every proposal again for each one it combines",
    edits: [
      [
        "packages/core/src/engine.ts",
        "          work.count++\n          return combine(a, b)",
        "          work.count += values.length\n          return combine(a, b)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send drops the event",
    edits: [["packages/core/src/runtime.ts", "      pending.push(copy)\n", ""]],
    projects: ["unit", "determinism"],
  },
  {
    name: "the runtime sends each event again at every tick",
    edits: [["packages/core/src/runtime.ts", "        pending = []\n", ""]],
    projects: ["unit", "determinism"],
  },
  {
    name: "the runtime never passes the skipped ticks",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "          skippedTicks,\n          ...(interrupted",
        "          skippedTicks: 0,\n          ...(interrupted",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "runtime.express drops the intent",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      expressed.push(Object.freeze({ ...intent }))\n",
        "",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "frame time counts frame ticks instead of lived time",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const timeMs = (now * 1000) / state.tickHz\n",
        "const timeMs = (state.tick * 1000) / state.tickHz\n",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "frame time ignores the step's own skipped ticks",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const timeMs = (now * 1000) / state.tickHz\n",
        "const timeMs = (state.lived * 1000) / state.tickHz\n",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "frame time multiplies by a rounded tick duration",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const timeMs = (now * 1000) / state.tickHz\n",
        "const timeMs = now * Math.round(1000 / state.tickHz)\n",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "the runtime keeps intents queued across a skipped gap",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      if (skippedTicks > 0) {\n        expressed = []\n",
        "      if (skippedTicks > 0) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a session.start keeps the intents expressed before it",
    edits: [
      [
        "packages/core/src/runtime.ts",
        '      if (copy.type === "session.start") {\n        expressed = []\n',
        '      if (copy.type === "session.start") {\n',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an intent costs no work",
    edits: [
      [
        "packages/core/src/affect.ts",
        "of input.intents) {\n    work.count++\n",
        "of input.intents) {\n",
      ],
      [
        "packages/core/src/engine.ts",
        "for (const intent of input.intents) {\n    work.count++\n",
        "for (const intent of input.intents) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the step ignores intents",
    edits: [["packages/core/src/affect.ts", "of input.intents) {", "of []) {"]],
    projects: ["unit", "intents", "determinism"],
  },
  {
    name: "the step keeps a feel for an emotion the creature doesn't declare",
    edits: [
      ["packages/core/src/affect.ts", "!declared.includes(emotion) || ", ""],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "strongly moves the affect less than clearly",
    edits: [["packages/core/src/feel.ts", "strongly: 0.4,", "strongly: 0.15,"]],
    projects: ["unit", "intents"],
  },
  {
    name: "a feel overrides an observed affect of any size",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (size(opposed) < least) return observed + feel",
        "return observed + feel",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "an observed affect under the creature's slightly still binds",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (size(opposed) < least) return observed + feel",
        "if (size(opposed) === 0) return observed + feel",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "the smallest observed affect that binds ignores expressiveness",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const least = feelLevels.slightly * character.expressiveness",
        "const least = feelLevels.slightly",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "the bound weighs only the net of the observed affect, not its strongest single part",
    edits: [
      [
        "packages/core/src/affect.ts",
        "bound(observed, feel, opposed, least)",
        "bound(observed, feel, observed * feel < 0 ? observed : 0, least)",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "the bound ignores the net of the observed affect",
    edits: [
      [
        "packages/core/src/affect.ts",
        "Math.min(down[d], recalled.down[d], nextMood[d], observed)",
        "Math.min(down[d], recalled.down[d], nextMood[d])",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "opposite feels sum instead of the newest winning",
    edits: [
      [
        "packages/core/src/affect.ts",
        "    if (upBorn[d] > downBorn[d]) return up[d]\n    if (downBorn[d] > upBorn[d]) return down[d]\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a repeated feel stacks",
    edits: [
      [
        "packages/core/src/affect.ts",
        "up[d] = Math.max(up[d], feeling[d] * left)",
        "up[d] += feeling[d] * left",
      ],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "a feel moves the mood",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const nextMood = moveMood(mood, followed, moodPerTick, work)",
        "const nextMood = moveMood(mood, both((d) => followed[d] + felt[d]), moodPerTick, work)",
      ],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "the parser releases a possible tag start before it can tell",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        'if (!final && tags.some(({ name }) => name.startsWith(after))) return "hold"',
        'if (final && tags.some(({ name }) => name.startsWith(after))) return "hold"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the parser anchors each tag one code unit late",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "const offset = start + text.length",
        "const offset = start + text.length + 1",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "the parser keeps an intent for an undeclared emotion",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "const emotion = intents?.feel?.find((declared) => declared === word)",
        "const emotion = word as never",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt notice doesn't end the turn",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "} else if (isInterrupt(entry)) {",
        "} else if (false) {",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a turn can end twice",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'if (openTurn) events.push([at, "turn.ended", openTurn])\n      openTurn = undefined',
        'events.push([at, "turn.ended", openTurn])\n      openTurn = undefined',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a prompt after a dead turn doesn't end it",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'from overlapping.\n      if (openTurn) events.push([at, "turn.ended", openTurn])',
        "from overlapping.",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "every turn gets the same id",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "openTurn = `turn${++turns}`",
        'openTurn = "turn1"',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a transcript with no turn_duration is accepted",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'if (!entries.some((entry) => entry.subtype === "turn_duration")) {',
        "if (false) {",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a prompt with an image or a document starts no turn",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'new Set(["text", "image", "document"])',
        'new Set(["text"])',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a compact summary is reduced like any entry",
    edits: [
      [
        "scripts/reduce-session.mjs",
        '"string" && !entry.isCompactSummary',
        '"string"',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "times count from the first line's timestamp",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "origin = Math.min(origin, Date.parse(entry.timestamp))",
        "if (origin === Infinity) origin = Date.parse(entry.timestamp)",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a user's stop counts as a failure",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "denied || ruledOut || (stopped && block.is_error)",
        "denied || ruledOut",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "any failure before an interrupt counts as a rejection",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "rejected && !beforeRun && (duringRun || isInterrupt(list[index + 1]))",
        "!beforeRun && (duringRun || isInterrupt(list[index + 1]))",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a rejection needs no interrupt after it",
    edits: [
      ["scripts/reduce-session.mjs", "isInterrupt(list[index + 1])", "true"],
    ],
    projects: ["scripts"],
  },
  {
    name: "the frame sums the mood and the impulses",
    edits: [
      [
        "packages/core/src/affect.ts",
        "  if (!sameSign) return mood + net\n  return size(net) >= size(mood) ? net : mood",
        "  return mood + net",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "a mood and impulses of opposite signs show the larger",
    edits: [
      [
        "packages/core/src/affect.ts",
        "  if (!sameSign) return mood + net\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the frame shows the impulses even when the mood is larger",
    edits: [
      [
        "packages/core/src/affect.ts",
        "  return size(net) >= size(mood) ? net : mood",
        "  return net",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an impulse jumps to its peak",
    edits: [["packages/core/src/affect.ts", "(a >= 1 ? 1 : 1 - fall(a))", "1"]],
    projects: ["unit"],
  },
  {
    name: "an impulse rises over 1 s",
    edits: [
      ["packages/core/src/affect.ts", "attackMs: 250,", "attackMs: 1000,"],
    ],
    projects: ["unit"],
  },
  {
    name: "a held impulse jumps in with no rate cap",
    edits: [
      ["packages/core/src/affect.ts", "(a >= 1 ? 1 : 1 - fall(a))", "1"],
      [
        "packages/core/src/affect.ts",
        "return affect.shown[d] + clamp(target - affect.shown[d], shownStep)",
        "return target",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the demo creature's success counts a little more",
    edits: [
      [
        "demos/creature.ts",
        '"tool.succeeded": {\n      pleasantness: 0.05,',
        '"tool.succeeded": {\n      pleasantness: 0.06,',
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "the lint bans Math.random in place of every approximated function",
    edits: [
      [
        "eslint.config.mjs",
        "        property,\n",
        '        property: "random",\n',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "the lint lets ** and **= through",
    edits: [
      [
        "eslint.config.mjs",
        "\"BinaryExpression[operator='**'], AssignmentExpression[operator='**=']\"",
        "\"BinaryExpression[operator='***']\"",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "the lint bans Math.sqrt too",
    edits: [
      [
        "eslint.config.mjs",
        '        "hypot",\n',
        '        "hypot",\n        "sqrt",\n',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "the lint's message doesn't point to the floating point notes",
    edits: [
      [
        "eslint.config.mjs",
        " See .agents/experts/engine-determinism/knowledge.md (Floating point).",
        "",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a renderer may import another renderer",
    edits: [
      [
        "scripts/check-deps.mjs",
        "name === unit.name ||",
        "target === layer ||",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "a renderer may not import the playhead",
    edits: [
      [
        "scripts/layers.mjs",
        'renderer: { imports: ["contract", "playhead"] },',
        'renderer: { imports: ["contract"] },',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "the playhead may import core",
    edits: [
      [
        "scripts/layers.mjs",
        'playhead: { imports: ["contract"] },',
        'playhead: { imports: ["contract", "core"] },',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "the mood moves the whole gap after the tick's events",
    edits: [
      [
        "packages/core/src/affect.ts",
        "moodPerTick * input.skippedTicks,",
        "0,",
      ],
      [
        "packages/core/src/affect.ts",
        "const nextMood = moveMood(mood, followed, moodPerTick, work)",
        "const nextMood = moveMood(mood, followed, moodPerTick * (1 + input.skippedTicks), work)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a step accepts any number of skipped ticks",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!(Number.isSafeInteger(skippedTicks) && skippedTicks >= 0)) {",
        "if (skippedTicks < 0 && skippedTicks > 0) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an appraisal may move the affect by any amount",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!Number.isFinite(pleasantness) || !Number.isFinite(energy)) {",
        "if (Number.isNaN(pleasantness) && !Number.isNaN(pleasantness)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an appraisal may recover in any time",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!(recoveryMs >= 0 && Number.isFinite(recoveryMs))) {",
        "if (recoveryMs < 0 && recoveryMs > 0) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an appraisal may not recover at once",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!(recoveryMs >= 0 && Number.isFinite(recoveryMs))) {",
        "if (!(recoveryMs > 0 && Number.isFinite(recoveryMs))) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send keeps the caller's event",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "pending.push(copy)",
        "pending.push(event)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send accepts an unknown type",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "if (!lifecycleEventTypes.includes(type)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send accepts an event with no id",
    edits: [
      ["packages/core/src/runtime.ts", "if (!nonEmpty(id)) {", "if (false) {"],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send accepts an empty id or agent",
    edits: [
      [
        "packages/core/src/runtime.ts",
        'typeof value === "string" && value !== ""',
        'typeof value === "string"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send accepts an agent that isn't a string",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "if (agent !== undefined && !nonEmpty(agent)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send keeps the fields it doesn't know",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "return Object.freeze(agent === undefined ? { type, id } : { type, id, agent })",
        "return Object.freeze({ ...event })",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a session.start keeps the fields it doesn't know",
    edits: [
      [
        "packages/core/src/runtime.ts",
        'if (type === "session.start") return Object.freeze({ type })',
        'if (type === "session.start") return Object.freeze({ ...event })',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a held impulse never falls until released, stored as Infinity",
    edits: [
      [
        "packages/core/src/affect.ts",
        "fallsFrom: now + msToTicks(holdMs, tickHz),",
        "fallsFrom: hold ? Infinity : now + msToTicks(holdMs, tickHz),",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "the shown affect stops short of ±1",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const target = clamp(character.baseline[d] + bounded, 1)",
        "const target = clamp(character.baseline[d] + bounded, 0.99)",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "the lint lets an alias of Math through",
    edits: [
      [
        "eslint.config.mjs",
        "\"Identifier[name='Math']:not(MemberExpression > Identifier.object)\"",
        "\"Identifier[name='NoSuchName']\"",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "the affect keeps its repeat memory in a Map",
    edits: [
      [
        "packages/core/src/affect.ts",
        "    impulses: [],\n    lastSeen: {},",
        "    impulses: [],\n    lastSeen: new Map(),",
      ],
      [
        "packages/core/src/affect.ts",
        "      lastSeen = {}\n",
        "      lastSeen = new Map()\n",
      ],
      [
        "packages/core/src/affect.ts",
        "const last = lastSeen[event.type]",
        "const last = lastSeen.get(event.type)",
      ],
      [
        "packages/core/src/affect.ts",
        "lastSeen = { ...lastSeen, [event.type]: now }",
        "lastSeen = new Map(lastSeen).set(event.type, now)",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "smile ignores the affect",
    edits: [
      [
        "packages/behaviors/src/smile.ts",
        "pleasantnessGain * affect.pleasantness",
        "pleasantnessGain * 0.1",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "smile stops at its limit with a corner",
    edits: [
      [
        "packages/behaviors/src/smile.ts",
        ": limit - (limit - knee) * left * left",
        ": Math.min(limit, size)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "smile reaches the channel's edge",
    edits: [
      [
        "packages/behaviors/src/smile.ts",
        "? limit\n            : limit - (limit - knee) * left * left",
        "? edge\n            : limit - (limit - knee) * left * left",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "smile accepts a limit at the channel's edge",
    edits: [
      [
        "packages/behaviors/src/smile.ts",
        "limit >= edge / 2 && limit < edge",
        "limit >= edge / 2 && limit <= edge",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "breathing doubles its energy gain",
    edits: [
      [
        "packages/core/src/breathing.ts",
        "  energyGain: 1,\n",
        "  energyGain: 2,\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "breathing ignores energy",
    edits: [
      [
        "packages/core/src/breathing.ts",
        "Math.max(slowestRate, 1 + energyGain * energy)",
        "Math.max(slowestRate, 1)",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "breathing changes speed mid-breath",
    edits: [
      [
        "packages/core/src/breathing.ts",
        '"inhale" in state ? state : pace(state.drawn, energy, options, tickHz)',
        "pace(state.drawn, energy, options, tickHz)",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "breathing's rate has no floor, so low energy breathes fastest",
    edits: [
      [
        "packages/core/src/breathing.ts",
        "Math.max(slowestRate, 1 + energyGain * energy)",
        "1 + energyGain * energy",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas ignores face.mouthCurve",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        'size * bend * values["face.mouthCurve"]',
        "size * bend * 0",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the text face ignores face.mouthCurve",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        'const curve = read("face.mouthCurve", 0)',
        "const curve = 0",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the step passes the current tick's affect instead of the previous one",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const shown: Affect = Object.freeze({ ...state.affect.shown })",
        "const shown: Affect = Object.freeze({ ...stepAffect(state.affect, characterOf(creature), creature.appraisal ?? {}, creature.intents ?? {}, input, state.tickHz, { count: 0 }).shown })",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "behaviors share the live shown affect instead of a frozen copy",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const shown: Affect = Object.freeze({ ...state.affect.shown })",
        "const shown: Affect = state.affect.shown",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a fact still counts on its expiry tick",
    edits: [
      [
        "packages/core/src/moments.ts",
        "return fact.until > now",
        "return fact.until >= now",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a skipped gap doesn't age facts",
    edits: [
      [
        "packages/core/src/engine.ts",
        "    opened.tracked,\n    skippedTicks > 0,\n    now,\n    state.tickHz,\n    work\n  )\n  const intents:",
        "    opened.tracked,\n    skippedTicks > 0,\n    state.lived,\n    state.tickHz,\n    work\n  )\n  const intents:",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "every event type writes a fact",
    edits: [
      [
        "packages/core/src/moments.ts",
        "if (counted.has(event.type)) {",
        "if (counted.has(event.type) || event.type) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "memory survives session.start",
    edits: [["packages/core/src/moments.ts", "      facts = []\n", ""]],
    projects: ["unit"],
  },
  {
    name: "a moment ignores its cooldown",
    edits: [["packages/core/src/moments.ts", "if (cooling) continue", ""]],
    projects: ["unit"],
  },
  {
    name: "a threshold's comparison is flipped",
    edits: [
      [
        "packages/core/src/moments.ts",
        "if (remembered.length < moment.atLeast) continue",
        "if (remembered.length > moment.atLeast) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a threshold fires only past its count",
    edits: [
      [
        "packages/core/src/moments.ts",
        "if (remembered.length < moment.atLeast) continue",
        "if (remembered.length <= moment.atLeast) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "moments fired by one event apply in declaration order",
    edits: [
      [
        "packages/core/src/moments.ts",
        "const names = Object.keys(moments).sort()",
        "const names = Object.keys(moments)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a releasing moment keeps the facts it counted",
    edits: [
      [
        "packages/core/src/moments.ts",
        "        facts = facts.filter((fact) => !remembered.includes(fact))\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "recovered releases nothing",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (released.length > 0) {",
        "if (released.length < 0) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a release falls in one tick",
    edits: [
      [
        "packages/core/src/affect.ts",
        "releaseTicks: msToTicks(affectDefaults.releaseMs, tickHz),",
        "releaseTicks: 1,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a moment that counts to 0",
    edits: [
      [
        "packages/core/src/engine.ts",
        "moment.atLeast >= 1)",
        "moment.atLeast >= 0)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "session.start keeps the releases before it",
    edits: [
      ["packages/core/src/moments.ts", "      released.length = 0\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "a release ignores the event type",
    edits: [
      [
        "packages/core/src/affect.ts",
        "fact.key.name === impulse.cause.type &&",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a wake tick's events write facts and fire moments",
    edits: [
      [
        "packages/core/src/moments.ts",
        "    if (waking || duplicate) continue\n",
        "    if (duplicate) continue\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a moment's cooldown is its fact that it fired recently",
    edits: [
      [
        "packages/core/src/moments.ts",
        '({ key }) => key.kind === "cooldown" && key.name === name',
        '({ key }) => key.kind === "moment" && key.name === name',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a moment's fact that it fired recently lasts only its cooldown",
    edits: [
      [
        "packages/core/src/moments.ts",
        '{ key: { kind: "moment", name }, ...cause, until: now + factTicks },',
        '{\n          key: { kind: "moment", name },\n          ...cause,\n          until: now + msToTicks(moment.cooldownMs, tickHz),\n        },',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a moment that fires again keeps its older fact",
    edits: [
      [
        "packages/core/src/moments.ts",
        '        ...facts.filter(\n          ({ key }) => !(key.kind === "moment" && key.name === name)\n        ),\n',
        "        ...facts,\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "session.start keeps the moments fired before it",
    edits: [["packages/core/src/moments.ts", "      fired.length = 0\n", ""]],
    projects: ["unit"],
  },
  {
    name: "memory reports the moments fired in name order",
    edits: [
      [
        "packages/core/src/moments.ts",
        "return { memory: facts, released, fired }",
        "return { memory: facts, released, fired: [...fired].sort() }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "selection plays while a reaction's pause is live",
    edits: [
      [
        "packages/core/src/selection.ts",
        '    if (facts.some(({ key }) => key.kind === "reaction")) continue\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a reaction's pause ends a tick early",
    edits: [
      [
        "packages/core/src/selection.ts",
        "until: now + msToTicks(selectionDefaults.pauseMs, tickHz),",
        "until: now + msToTicks(selectionDefaults.pauseMs, tickHz) - 1,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "two reactions play in one tick: the pause reads only the memory before selection",
    edits: [
      [
        "packages/core/src/selection.ts",
        'if (facts.some(({ key }) => key.kind === "reaction")) continue',
        'if (memory.some(({ key }) => key.kind === "reaction")) continue',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a bag never empties: each play refills it but for the pick",
    edits: [
      [
        "packages/core/src/selection.ts",
        "left: (fresh ? reactions : bag.left).filter((r) => r !== pick),",
        "left: reactions.filter((r) => r !== pick),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a new bag may start with the last reaction played",
    edits: [
      [
        "packages/core/src/selection.ts",
        "(reaction) => reactions.length === 1 || reaction !== bag?.last",
        "() => true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a pool's first firing in a session draws silence too",
    edits: [
      [
        "packages/core/src/selection.ts",
        "    if (bag || away) {\n",
        "    if (true) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "selection plays at the chance it should stay silent",
    edits: [
      [
        "packages/core/src/selection.ts",
        "if (roll.value < silence) continue",
        "if (roll.value > silence) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a pool's own silence is ignored",
    edits: [
      [
        "packages/core/src/selection.ts",
        "const { reactions, silence: chance = selectionDefaults.silence } =\n      pools[name]!",
        "const { reactions } = pools[name]!\n    const chance = selectionDefaults.silence",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a feel sizes a play from half to one and a half",
    edits: [
      [
        "packages/core/src/clips.ts",
        "sizeBounds: Object.freeze([0.75, 1.25] as const),",
        "sizeBounds: Object.freeze([0.5, 1.5] as const),",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a play's factor spreads 15% either way",
    edits: [
      [
        "packages/core/src/clips.ts",
        "factorBounds: Object.freeze([0.9, 1.1] as const),",
        "factorBounds: Object.freeze([0.85, 1.15] as const),",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a remembered event never holds a feel back",
    edits: [
      [
        "packages/core/src/affect.ts",
        "? Math.min(down[d], recalled.down[d], nextMood[d], observed)",
        "? Math.min(down[d], nextMood[d], observed)",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "a remembered success never holds a feel back",
    edits: [
      [
        "packages/core/src/affect.ts",
        ": Math.max(up[d], recalled.up[d], nextMood[d], observed)",
        ": Math.max(up[d], nextMood[d], observed)",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "a remembered event pulls only by its own size",
    edits: [
      [
        "packages/core/src/affect.ts",
        "recalled.up[d] = Math.max(recalled.up[d], pull, least)",
        "recalled.up[d] = Math.max(recalled.up[d], pull)",
      ],
      [
        "packages/core/src/affect.ts",
        "recalled.down[d] = Math.min(recalled.down[d], pull, -least)",
        "recalled.down[d] = Math.min(recalled.down[d], pull)",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "a remembered event pulls both ways",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (pull > 0) recalled.up[d]",
        "if (pull !== 0) recalled.up[d]",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "the affect reads no memory",
    edits: [
      [
        "packages/core/src/engine.ts",
        "    released,\n    memory,\n",
        "    released,\n    [],\n",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "a long approval never calms its turn",
    edits: [
      [
        "packages/core/src/affect.ts",
        "    if (cap <= now) {\n",
        "    if (false) {\n",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a long approval calms every agent's turn",
    edits: [
      [
        "packages/core/src/affect.ts",
        "const from = calmFrom.get(hold.agent)",
        "const from = Math.min(...calmFrom.values())",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a long approval's turn falls from the tick it's seen, not from the cap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "calmFrom.set(agent, Math.min(cap, calmFrom.get(agent) ?? cap))",
        "calmFrom.set(agent, now)",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a long approval reads the default cap, not its own",
    edits: [
      [
        "packages/core/src/affect.ts",
        'holdCapMsOf(appraisal, "approval.requested")',
        "affectDefaults.holdCapMs",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a calmed turn never holds again",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (!hold?.calmed || waiting.has(hold.agent)) return impulse",
        "if (true) return impulse",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a calmed turn is gone before its grant",
    edits: [
      [
        "packages/core/src/affect.ts",
        "      if (impulse.hold?.calmed) live.push(impulse)\n",
        "",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a long approval calms a turn whose own cap passed first",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (from === undefined || from > impulse.fallsFrom) return impulse",
        "if (from === undefined) return impulse",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a calmed turn holds again while a long approval of its agent waits",
    edits: [
      [
        "packages/core/src/affect.ts",
        "      if (at + approvalCap <= now) waiting.add(agent)\n",
        "",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a calmed turn waits for its agent's approvals short of their caps",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (at + approvalCap <= now) waiting.add(agent)",
        "waiting.add(agent)",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a calmed turn waits for every agent's long approvals",
    edits: [
      [
        "packages/core/src/affect.ts",
        "if (!hold?.calmed || waiting.has(hold.agent)) return impulse",
        "if (!hold?.calmed || waiting.size > 0) return impulse",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a renewed turn keeps its calmed mark",
    edits: [
      [
        "packages/core/src/affect.ts",
        "hold: { ...(agent === undefined ? {} : { agent }), id, until },",
        "hold,",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a long approval's calm takes its agent's latest cap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "calmFrom.set(agent, Math.min(cap, calmFrom.get(agent) ?? cap))",
        "calmFrom.set(agent, cap)",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a renewed turn rises at once instead of with its attack",
    edits: [
      [
        "packages/core/src/affect.ts",
        "bornAt: fallen ? now : impulse.bornAt,",
        "bornAt: impulse.bornAt,",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "a renewed turn starts its attack again while it still falls",
    edits: [
      [
        "packages/core/src/affect.ts",
        "bornAt: fallen ? now : impulse.bornAt,",
        "bornAt: now,",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a renewed turn holds only as long as an approval",
    edits: [
      [
        "packages/core/src/affect.ts",
        "fallsFrom: now + turnCap,",
        "fallsFrom: now + approvalCap,",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "a long approval calms every held impulse of its agent",
    edits: [
      [
        "packages/core/src/affect.ts",
        'impulse.cause.type === "turn.started" ? impulse.hold : undefined',
        "impulse.hold",
      ],
    ],
    projects: ["aliveness"],
  },
  {
    name: "an approval's look at the user lasts as any look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "rule === 1 ? attentionDefaults.approvalLookMs : holdMs",
        "holdMs",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "the size isn't clamped",
    edits: [
      [
        "packages/core/src/clips.ts",
        "clamp(pull(felt, toward) / feelLevels.strongly, 1)",
        "(pull(felt, toward) / feelLevels.strongly)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the size ignores how far the feel pulls",
    edits: [
      [
        "packages/core/src/clips.ts",
        "clamp(pull(felt, toward) / feelLevels.strongly, 1)",
        "clamp(Math.sign(pull(felt, toward)), 1)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "selection plays a clip that isn't eligible",
    edits: [
      [
        "packages/core/src/selection.ts",
        "drawable.filter(eligible)",
        "drawable.filter(() => true)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "eligibility reads the claims held on the pick tick, not on the first tick of the play",
    edits: [
      [
        "packages/core/src/engine.ts",
        "    keysOf(clips[clip]!).every(([channel]) => {\n      work.count++\n      return !taken.has(channel)",
        "    keysOf(clips[clip]!).every(([channel]) => {\n      work.count++\n      return !holders.has(channel)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a pool draws silence before it checks eligibility",
    edits: [
      [
        "packages/core/src/selection.ts",
        "    const candidates = drawable.filter(",
        "    if (bag || away) {\n      const roll = nextRandom(seed)\n      seed = roll.seed\n      if (roll.value < silence) continue\n    }\n    const candidates = drawable.filter(",
      ],
      [
        "packages/core/src/selection.ts",
        "    if (candidates.length === 0) continue\n    if (bag || away) {\n      const roll = nextRandom(seed)\n      seed = roll.seed\n      if (roll.value < silence) continue\n    }\n",
        "    if (candidates.length === 0) continue\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "session.start keeps every pool's bag and first play",
    edits: [
      [
        "packages/core/src/selection.ts",
        "let played = restarted ? {} : selection.pools",
        "let played = selection.pools",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a pool keyed by an undeclared moment",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!Object.hasOwn(creature.moments ?? {}, moment)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a pool naming something that isn't a clip",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!Object.hasOwn(clips, reaction)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a pool naming a behavior",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!Object.hasOwn(clips, reaction)) {",
        "if (!Object.hasOwn(clips, reaction) && !named.has(reaction)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts an empty pool",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (reactions.length === 0) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts any silence from 0 to 1",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!(silence >= fewest && silence <= most)) {",
        "if (!(silence >= 0 && silence <= 1)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a behavior named selection",
    edits: [
      [
        "packages/core/src/engine.ts",
        "for (const key of streams) {",
        'for (const key of streams.filter((key) => key !== "selection")) {',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a clip toward 0 or toward infinity",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (!(length > 0 && Number.isFinite(length))) {",
        "if (Number.isNaN(length)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a duplicate reaction in a pool",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (new Set(reactions).size !== reactions.length) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip picked before a skipped gap plays on the wake tick",
    edits: [
      [
        "packages/core/src/engine.ts",
        "(skippedTicks > 0 || interrupted) && cued?.tick === 0 ? undefined : cued",
        "interrupted && cued?.tick === 0 ? undefined : cued",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a playing clip stops at a skipped gap",
    edits: [
      [
        "packages/core/src/engine.ts",
        "(skippedTicks > 0 || interrupted) && cued?.tick === 0 ? undefined : cued",
        "skippedTicks > 0 ? undefined : interrupted && cued?.tick === 0 ? undefined : cued",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip takes the eyes below the floor",
    edits: [
      [
        "packages/core/src/clips.ts",
        "? Math.min(sized, (1 - clipDefaults.eyeFloor) / eyePeak)",
        "? sized",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "a clip clips its eyes flat at the floor",
    edits: [
      [
        "packages/core/src/clips.ts",
        "return [channel, scale * offsetAt(keys, play.tick, tickHz)]",
        "return [channel, channel === eyes ? Math.max(clipDefaults.eyeFloor - 1, sized * offsetAt(keys, play.tick, tickHz)) : scale * offsetAt(keys, play.tick, tickHz)]",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip ignores its size",
    edits: [
      [
        "packages/core/src/clips.ts",
        "const sized = play.size * play.factor",
        "const sized = play.factor",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a play ignores its factor",
    edits: [
      [
        "packages/core/src/clips.ts",
        "const sized = play.size * play.factor",
        "const sized = play.size",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the eye cap ignores the factor",
    edits: [
      [
        "packages/core/src/clips.ts",
        "? Math.min(sized, (1 - clipDefaults.eyeFloor) / eyePeak)",
        "? Math.min(play.size, (1 - clipDefaults.eyeFloor) / eyePeak) * play.factor",
      ],
    ],
    projects: ["unit", "aliveness"],
  },
  {
    name: "a factor ignores its bounds",
    edits: [
      [
        "packages/core/src/clips.ts",
        "const [low, high] = clipDefaults.factorBounds",
        "const [low, high] = [0.5, 1.5]",
      ],
    ],
    projects: ["unit", "selection"],
  },
  {
    name: "a factor is drawn when its play starts, so a cue a wake tick drops spends no draw",
    edits: [
      [
        "packages/core/src/engine.ts",
        "          seed: state.player.seed,\n",
        "          seed: play === cued ? state.player.seed : (state.player.seed - 0x6d2b79f5) | 0,\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a factor is drawn from selection's seed",
    edits: [
      [
        "packages/core/src/engine.ts",
        "cue(state.player.seed, pick,",
        "cue(state.selection.seed, pick,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip picked while another plays replaces it",
    edits: [
      [
        "packages/core/src/engine.ts",
        "(clip) => played === undefined && free(clip)",
        "(clip) => free(clip)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "selection plays while the player is busy, and the playing clip runs on",
    edits: [
      [
        "packages/core/src/engine.ts",
        "(clip) => played === undefined && free(clip)",
        "(clip) => free(clip)",
      ],
      [
        "packages/core/src/engine.ts",
        "    pick === undefined\n      ? {\n",
        "    pick === undefined || played !== undefined\n      ? {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip moves linearly instead of with smoothstep",
    edits: [
      [
        "packages/core/src/clips.ts",
        "smoothstep((tick - start + 1) / (end - start))",
        "((tick - start + 1) / (end - start))",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a play ends at its shortest channel's last key",
    edits: [
      [
        "packages/core/src/clips.ts",
        "clip.lengthMs ?? Math.max(",
        "clip.lengthMs ?? Math.min(",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the playing clip mixes after the behaviors instead of in name order",
    edits: [
      [
        "packages/core/src/engine.ts",
        "  const writers = inNameOrder(\n    play\n      ? [...creature.behaviors, clipWriter(play, clips[play.clip]!, work)]\n      : creature.behaviors,\n    work\n  )",
        "  const writers = [\n    ...inNameOrder(creature.behaviors, work),\n    ...(play ? [clipWriter(play, clips[play.clip]!, work)] : []),\n  ]",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a playing clip doesn't count as a writer for the claim rule",
    edits: [
      [
        "packages/core/src/engine.ts",
        "          resting.has(writer.name) ||\n",
        "          resting.has(writer.name) ||\n          writer.name === play?.clip ||\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a frozen clip loses its play",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (frozen) return [name, before] as const",
        "if (frozen) return [name, playing ? undefined : before] as const",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a channel no writer writes leaves the frame, though a clip declares it",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      metas.set(channel, standard.meta)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a clip named like a behavior",
    edits: [
      ["packages/core/src/engine.ts", "if (named.has(name)) {", "if (false) {"],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a clip named selection, attention or player",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (streams.includes(name)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a clip named player",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (streams.includes(name)) {",
        'if (streams.includes(name) && name !== "player") {',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a behavior named player",
    edits: [
      [
        "packages/core/src/engine.ts",
        "for (const key of streams) {",
        'for (const key of streams.filter((key) => key !== "player")) {',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip may move a channel outside every body profile",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      if (!standard) {\n",
        "      if (!standard) continue\n      if (false) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip may move the gaze",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (gaze.includes(channel)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip may have both keys and a length",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if ((clip.keys === undefined) === (clip.lengthMs === undefined)) {",
        "if (clip.keys === undefined && clip.lengthMs === undefined) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip may have neither keys nor a length",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if ((clip.keys === undefined) === (clip.lengthMs === undefined)) {",
        "if (clip.keys !== undefined && clip.lengthMs !== undefined) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip may last forever or no time",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (!(lengthMs > 0 && lengthMs <= clipDefaults.maxLengthMs)) {",
        "if (lengthMs > clipDefaults.maxLengthMs && lengthMs !== Infinity) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "only a declared length has a limit",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (!(lengthMs > 0 && lengthMs <= clipDefaults.maxLengthMs)) {",
        "if (!(lengthMs > 0 && (clip.keys || lengthMs <= clipDefaults.maxLengthMs))) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "only keys have a limit",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (!(lengthMs > 0 && lengthMs <= clipDefaults.maxLengthMs)) {",
        "if (!(lengthMs > 0 && (clip.lengthMs || lengthMs <= clipDefaults.maxLengthMs))) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip with a length ends on its first tick",
    edits: [
      [
        "packages/core/src/clips.ts",
        "const length = msToTicks(lengthOf(clip), tickHz)",
        "const length = clip.keys ? msToTicks(lengthOf(clip), tickHz) : 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a pick dropped before it shows still gives its event",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const starting = play?.tick === 0 ? play : undefined",
        "const starting = state.player.play?.tick === 0 ? state.player.play : undefined",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip's event rounds its length to ticks",
    edits: [
      [
        "packages/core/src/clips.ts",
        "      lengthMs: lengthOf(clip),",
        "      lengthMs: (Math.round(lengthOf(clip) * 0.06) * 1000) / 60,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a tick with a clip hands out a list that isn't frozen",
    edits: [
      [
        "packages/core/src/engine.ts",
        "    events: starting\n      ? Object.freeze([",
        "    events: starting\n      ? Array.from([",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip's event comes again on every tick it plays",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const starting = play?.tick === 0 ? play : undefined",
        "const starting = play",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip's event leaves out the play's factor",
    edits: [["packages/core/src/clips.ts", "size: size * factor,", "size,"]],
    projects: ["unit"],
  },
  {
    name: "a clip's event scales its length with its size",
    edits: [
      [
        "packages/core/src/clips.ts",
        "lengthMs: lengthOf(clip),\n    }),",
        "lengthMs: lengthOf(clip) * size * factor,\n    }),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a session.start gives clip events their ids again",
    edits: [
      [
        "packages/core/src/engine.ts",
        "ids: starting ? ids + 1 : ids,",
        "ids: restarted ? 0 : starting ? ids + 1 : ids,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a skipped gap gives clip events their ids again",
    edits: [
      [
        "packages/core/src/engine.ts",
        "ids: starting ? ids + 1 : ids,",
        "ids: skippedTicks > 0 ? 0 : starting ? ids + 1 : ids,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip's event comes before babble's",
    edits: [
      [
        "packages/core/src/engine.ts",
        "          ...babbled.events,\n          clipEvent(starting, clips[starting.clip]!, ids, timeMs),",
        "          clipEvent(starting, clips[starting.clip]!, ids, timeMs),\n          ...babbled.events,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the contract promises a narrower range of clip sizes",
    edits: [
      [
        "packages/contract/src/index.ts",
        "clipSizeRange = [0.675, 1.375]",
        "clipSizeRange = [0.75, 1.25]",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip key may be infinite or NaN",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (!Number.isFinite(atMs) || !Number.isFinite(offset)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip key may sit at or before the cue",
    edits: [
      ["packages/core/src/clips.ts", "if (!(atMs > 0)) {", "if (false) {"],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip key may share a tick with the key before",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (tick <= previous) {",
        "if (tick < previous) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip may end a channel away from rest",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (keys.at(-1)![1] !== 0) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip channel may have no key",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (keys.length === 0) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip may move no channel",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (clip.keys && channels.length === 0) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an approval doesn't draw attention",
    edits: [
      ["packages/core/src/attention.ts", "1: approvals.length > 0", "1: false"],
    ],
    projects: ["unit"],
  },
  {
    name: "a do plays while a clip plays",
    edits: [
      [
        "packages/core/src/clips.ts",
        "        player.play === undefined &&\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a do plays under a reaction's pause",
    edits: [
      [
        "packages/core/src/clips.ts",
        'key.kind === "reaction" || key.kind === "do"',
        'key.kind === "do"',
      ],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "a do plays while a claim holds one of its channels",
    edits: [["packages/core/src/clips.ts", "        free(clip) &&\n", ""]],
    projects: ["unit"],
  },
  {
    name: "a do plays against the affect",
    edits: [
      [
        "packages/core/src/clips.ts",
        "pull(affect.observed, clips[clip]!.toward) >= -least",
        "true",
      ],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "a do's drop against the affect ignores expressiveness",
    edits: [
      [
        "packages/core/src/clips.ts",
        "const least = feelLevels.slightly * expressiveness",
        "const least = feelLevels.slightly",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a do writes the reaction pause",
    edits: [
      [
        "packages/core/src/clips.ts",
        'key: { kind: "do", name: clip },',
        'key: { kind: "reaction", name: clip },',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "selection reads the do pause",
    edits: [
      [
        "packages/core/src/selection.ts",
        'if (facts.some(({ key }) => key.kind === "reaction")) continue',
        'if (facts.some(({ key }) => key.kind === "reaction" || key.kind === "do")) continue',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the do pause holds only the same clip",
    edits: [
      [
        "packages/core/src/clips.ts",
        'key.kind === "reaction" || key.kind === "do"',
        'key.kind === "reaction" || (key.kind === "do" && key.name === clip)',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the first passing do of a tick wins",
    edits: [
      [
        "packages/core/src/clips.ts",
        "    .at(-1)\n  if (done === undefined)",
        "    .at(0)\n  if (done === undefined)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a do rolls a silence chance",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      selection: selected.selection,\n",
        "      selection:\n        done.player.doSeed === state.player.doSeed\n          ? selected.selection\n          : { ...selected.selection, seed: selected.selection.seed + 1 },\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a do starts every bag over",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      selection: selected.selection,\n",
        "      selection:\n        done.player.doSeed === state.player.doSeed\n          ? selected.selection\n          : { ...selected.selection, pools: {} },\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a do draws its factor from the player's stream",
    edits: [
      [
        "packages/core/src/clips.ts",
        "  const drawn = cue(\n    player.doSeed,",
        "  const drawn = cue(\n    player.seed,",
      ],
      [
        "packages/core/src/clips.ts",
        "player: { ...player, doSeed: drawn.seed, play: drawn.play },",
        "player: { ...player, seed: drawn.seed, play: drawn.play },",
      ],
    ],
    projects: ["unit", "selection"],
  },
  {
    name: "the do stream is seeded like the player's",
    edits: [
      [
        "packages/core/src/engine.ts",
        'doSeed: streamSeed(options.seed, "do"),',
        'doSeed: streamSeed(options.seed, "player"),',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the engine plays an undeclared do",
    edits: [
      [
        "packages/core/src/clips.ts",
        "        declared.includes(clip) &&\n",
        "",
      ],
    ],
    projects: ["unit", "intents"],
  },
  {
    name: "a playing clip's keys cost no work",
    edits: [
      [
        "packages/core/src/clips.ts",
        "work.count += 1 + keys.length",
        "work.count += 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an intent with an unknown verb stops the step",
    edits: [
      [
        "packages/core/src/engine.ts",
        "    if (!Object.hasOwn(intents, intent.verb)) continue\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a do of something that isn't a clip",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!Object.hasOwn(clips, clip)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a behavior or a clip named do",
    edits: [
      [
        "packages/core/src/engine.ts",
        'const streams = ["selection", "attention", "player", "do", "babble"]',
        'const streams = ["selection", "attention", "player", "babble"]',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the parser reads an undeclared do",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "intents?.do?.find((declared) => declared === word)",
        "word",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the parser reads </do> as undeclared",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        '{ name: "/do", read: () => "malformed" }',
        '{ name: "/do", read: () => "undeclared" }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web demo's do marks leave out the clip",
    edits: [["demos/lanes.ts", "`do ${intent.clip}`", '"do"']],
    projects: ["demo"],
  },
  {
    name: "a working turn looks at the user instead of the work",
    edits: [
      [
        "packages/core/src/attention.ts",
        "const target = focus[rule]!",
        'const target = "user"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "attention takes no breaks",
    edits: [
      [
        "packages/core/src/attention.ts",
        'from.target === target\n          ? [rule, "away", breakMs]',
        'false\n          ? [rule, "away", breakMs]',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the look owed at the user never clears",
    edits: [
      [
        "packages/core/src/attention.ts",
        "      owed = undefined\n      if (!atUser) {",
        "      if (!atUser) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "idle looks at the user",
    edits: [
      [
        "packages/core/src/attention.ts",
        '"away",\n    holdMs,\n  ]',
        '"user",\n    holdMs,\n  ]',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a tool event opens a turn",
    edits: [
      [
        "packages/core/src/work.ts",
        '"tool.started": ["tool", true]',
        '"tool.started": ["turn", true]',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a look ignores the minimum hold",
    edits: [["packages/core/src/attention.ts", "(held &&", "(true &&"]],
    projects: ["unit"],
  },
  {
    name: "a look never ends on its own",
    edits: [
      ["packages/core/src/attention.ts", "now >= look.until ||", "false ||"],
    ],
    projects: ["unit"],
  },
  {
    name: "an open turn ends after 2 lived minutes",
    edits: [
      [
        "packages/core/src/work.ts",
        "    turn: state.turns,\n",
        "    turn: state.turns.filter(({ at }) => now - at < 7200),\n",
      ],
    ],
    projects: ["unit", "attention"],
  },
  {
    name: "an approval stops pending after 2 lived minutes",
    edits: [
      [
        "packages/core/src/work.ts",
        "    approval: state.approvals,\n",
        "    approval: state.approvals.filter(({ at }) => now - at < 7200),\n",
      ],
    ],
    projects: ["unit", "attention"],
  },
  {
    name: "a duplicate start opens a second entry",
    edits: [
      [
        "packages/core/src/work.ts",
        "    if (starts) {\n      if (start) {",
        "    if (starts) {\n      if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a duplicate start replaces the open one",
    edits: [
      [
        "packages/core/src/work.ts",
        "    if (starts) {\n      if (start) {",
        "    if (starts) {\n      if (start) lists[kind] = lists[kind].filter((open) => open !== start)\n      if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a new turn leaves its agent's open turn open",
    edits: [
      [
        "packages/core/src/work.ts",
        'if (kind === "turn" && lists.turn.some(ofAgent)) {',
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a turn's end keeps its agent's tools and approvals",
    edits: [
      [
        "packages/core/src/work.ts",
        '      if (kind === "turn") dropWorkOf(agent)\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a closing turn takes every agent's work with it",
    edits: [
      [
        "packages/core/src/work.ts",
        "return open.agent === agent",
        "return true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the open work keys on the id alone",
    edits: [
      [
        "packages/core/src/work.ts",
        "return open.id === id && open.agent === agent",
        "return open.id === id",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a failed or cancelled turn owes no look",
    edits: [
      [
        "packages/core/src/attention.ts",
        '      case "turn.failed":\n      case "turn.cancelled":\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a turn that ends on a wake tick owes a look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (start && open.turns.length === 0 && !wake) owed = true",
        "if (start && open.turns.length === 0) owed = true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "session.start keeps open turns",
    edits: [["packages/core/src/work.ts", "      lists.turn = []\n", ""]],
    projects: ["unit"],
  },
  {
    name: "a wake tick keeps the look owed before the gap",
    edits: [
      [
        "packages/core/src/attention.ts",
        "let owed = wake && !tick.wasAway ? undefined : attention.owed",
        "let owed = attention.owed",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts a behavior named attention",
    edits: [
      [
        "packages/core/src/engine.ts",
        "for (const key of streams) {",
        'for (const key of streams.filter((key) => key !== "attention")) {',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the parser keeps an undeclared look target",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "intents?.look?.find((declared) => declared === word)",
        "word",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: 'the parser reads <look at="user"/>',
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        'words.length === 1 && !body.includes("=")',
        "words.length === 1",
      ],
      [
        "packages/agent-kit/src/parser.ts",
        "intents?.look?.find((declared) => declared === word)",
        'intents?.look?.find((declared) => declared === word?.replace(/^at="|"$/g, ""))',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the parser reads </look> as undeclared",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        '{ name: "/look", read: () => "malformed" }',
        '{ name: "/look", read: () => "undeclared" }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "do is kept in the text",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        '  { name: "do", read: readDo },\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a look overrides a pending approval",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (approvals.length > 0 || !declared.includes(target)) continue",
        "if (!declared.includes(target)) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a look's ask never clears",
    edits: [
      [
        "packages/core/src/attention.ts",
        "      next = [rule, asked!, holdMs]\n      asked = undefined\n",
        "      next = [rule, asked!, holdMs]\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the oldest of two looks wins",
    edits: [
      [
        "packages/core/src/attention.ts",
        "asked = repeats ? undefined : target",
        "asked ??= repeats ? undefined : target",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the engine applies an undeclared look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (approvals.length > 0 || !declared.includes(target)) continue",
        "if (approvals.length > 0) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the owed look at the user starts while already looking at the user",
    edits: [
      ["packages/core/src/attention.ts", "if (!atUser) {", "if (true) {"],
    ],
    projects: ["unit"],
  },
  {
    name: "an approval arriving keeps a waiting look",
    edits: [
      [
        "packages/core/src/attention.ts",
        '      case "approval.requested":\n        asked = undefined\n',
        '      case "approval.requested":\n',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "session.start keeps a waiting look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "        owed = undefined\n        asked = undefined\n",
        "        owed = undefined\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a wake tick keeps a waiting look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "let asked = wake || tick.interrupted ? undefined : attention.asked",
        "let asked = tick.interrupted ? undefined : attention.asked",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createState accepts any look target",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!isAttentionTarget(target)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "lookTargets misses away",
    edits: [["packages/core/src/attention.ts", "  away: true,\n", ""]],
    projects: ["unit"],
  },
  {
    name: "a look target may be an inherited key",
    edits: [
      [
        "packages/core/src/attention.ts",
        "return Object.hasOwn(lookTargets, word)",
        "return word in lookTargets",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a look at the place already looked at starts a new look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "asked = repeats ? undefined : target",
        "asked = target",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a look away while looking away restarts it",
    edits: [
      [
        "packages/core/src/attention.ts",
        "asked = repeats ? undefined : target",
        'asked = target !== "away" && repeats ? undefined : target',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a look at the place already looked at keeps an older waiting look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "asked = repeats ? undefined : target",
        "if (!repeats) asked = target",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a waiting look waits for the running look to end",
    edits: [
      [
        "packages/core/src/attention.ts",
        "(asked !== undefined ||\n",
        "(false ||\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift lasts twice its length",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "shiftMs + shiftPerUnitMs * Math.sqrt(dx * dx + dy * dy),",
        "2 * (shiftMs + shiftPerUnitMs * Math.sqrt(dx * dx + dy * dy)),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift is linear",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "const eased = smoothstep(shifted / length)",
        "const eased = shifted / length",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift starts a tick after the new spot",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "          shifted: 0,\n",
        "          shifted: -1,\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift mid-shift restarts from the spot it was heading to",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "from: previous.eyes,",
        "from: previous.to,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a dart lands twice as far",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "const scale = dartRadius /",
        "const scale = (2 * dartRadius) /",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "darts come at half the shortest interval",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "msToTicks(minDartIntervalMs, tickHz),",
        "msToTicks(minDartIntervalMs / 2, tickHz),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "darts may wait twice the longest interval",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "msToTicks(maxDartIntervalMs, tickHz)\n",
        "msToTicks(2 * maxDartIntervalMs, tickHz)\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the eyes dart during a shift",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "if (state.shifted < state.length) {",
        "if (state.shifted < state.length && state.sinceDart + 1 < state.dartInterval) {",
      ],
      [
        "packages/core/src/gaze.ts",
        "      shifted,\n",
        "      shifted,\n      sinceDart: state.sinceDart + 1,\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a dart adds to the last dart",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "eyes: { x: state.to.x + u * scale, y: state.to.y + v * scale },",
        "eyes: { x: state.eyes.x + u * scale, y: state.eyes.y + v * scale },",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "gaze mirrors attention's spot",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "to: { x: attention.x, y: attention.y },",
        "to: { x: -attention.x, y: attention.y },",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "gaze accepts any dart radius",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "if (!(dartRadius >= 0 && farthest + dartRadius <= edge)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "gaze accepts an instant shift",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "if (!(shiftMs > 0 && shiftPerUnitMs >= 0)) {",
        "if (!(shiftPerUnitMs >= 0)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "gaze accepts a shift that shortens with distance",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "if (!(shiftMs > 0 && shiftPerUnitMs >= 0)) {",
        "if (!(shiftMs > 0)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift takes the same time whatever its distance",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "shiftMs + shiftPerUnitMs * Math.sqrt(dx * dx + dy * dy),",
        "shiftMs + shiftPerUnitMs,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift's distance runs from the last spot, not from the eyes",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "const dx = attention.x - previous.eyes.x\n  const dy = attention.y - previous.eyes.y",
        "const dx = attention.x - previous.to.x\n  const dy = attention.y - previous.to.y",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "gaze shifts take no longer with distance by default",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "shiftPerUnitMs: 50,",
        "shiftPerUnitMs: 0,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "darts keep the old radius",
    edits: [
      ["packages/core/src/gaze.ts", "dartRadius: 0.045,", "dartRadius: 0.03,"],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift cues a blink when it is under the threshold",
    edits: [
      [
        "packages/core/src/blink.ts",
        "dx * dx + dy * dy > gazeShiftThreshold * gazeShiftThreshold &&",
        "dx * dx + dy * dy < gazeShiftThreshold * gazeShiftThreshold &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "any gaze shift cues a blink",
    edits: [
      [
        "packages/core/src/blink.ts",
        "dx * dx + dy * dy > gazeShiftThreshold * gazeShiftThreshold &&",
        "dx * dx + dy * dy > 0 &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift restarts a blink under way",
    edits: [
      ["packages/core/src/blink.ts", "previous.tick < start &&", "true &&"],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze shift cues a blink right after one",
    edits: [
      [
        "packages/core/src/blink.ts",
        "previous.tick >=\n      msToTicks(\n        (focused ? minIntervalMs : doubleGapMinMs) - closeMs - openMs,\n        tickHz\n      )",
        "previous.tick >= 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a dropped gaze cue waits for the next tick",
    edits: [
      [
        "packages/core/src/blink.ts",
        "? { ...state, tick: state.tick + 1, spot }",
        "? { ...state, tick: state.tick + 1, spot: cued || dx * dx + dy * dy <= gazeShiftThreshold * gazeShiftThreshold ? spot : previous.spot }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze cue draws an extra value",
    edits: [
      [
        "packages/core/src/blink.ts",
        "debt: (previous.debt ?? 0) + start - previous.tick,",
        "debt: (previous.debt ?? 0) + start - previous.tick, seed: (previous.seed * 7 + 1) >>> 0,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cue in a double's gap drops the debt the gap carries",
    edits: [
      [
        "packages/core/src/blink.ts",
        "debt: (previous.debt ?? 0) + start - previous.tick,",
        "debt: start - previous.tick,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "focus never lengthens a blink's interval",
    edits: [
      [
        "packages/core/src/blink.ts",
        "focused ? Math.max(a.value, b.value) : Math.min(a.value, b.value)",
        "Math.min(a.value, b.value)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a gaze cue under focus needs only a double's rest",
    edits: [
      [
        "packages/core/src/blink.ts",
        "(focused ? minIntervalMs : doubleGapMinMs)",
        "doubleGapMinMs",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "blink is focused whenever attention leaves the user",
    edits: [
      [
        "packages/core/src/blink.ts",
        'const focused = attention.target === "work"',
        'const focused = attention.target !== "user"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "blink accepts any gaze shift threshold",
    edits: [
      [
        "packages/core/src/blink.ts",
        "if (!(gazeShiftThreshold > 0)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the blink cues on a gaze shift by default",
    edits: [
      [
        "packages/core/src/blink.ts",
        "gazeShiftThreshold: Infinity,",
        "gazeShiftThreshold: 0.73,",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "the demo creature leaves the gaze cue off",
    edits: [["demos/creature.ts", "gazeShiftThreshold: 0.73,", ""]],
    projects: ["determinism"],
  },
  {
    name: "the canvas eyes look left for a gaze to the right",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        "x(0.5 + side * look.eye.dx) + gazeX,",
        "x(0.5 + side * look.eye.dx) - gazeX,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas eyes look down for a gaze up",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        "y(look.eye.y) - gazeY,",
        "y(look.eye.y) + gazeY,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas eyes never travel with gaze",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        "travel: { x: 0.06, y: 0.04 },",
        "travel: { x: 0, y: 0 },",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "only the right canvas eye follows gaze",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        "x(0.5 + side * look.eye.dx) + gazeX,",
        "x(0.5 + side * look.eye.dx) + (side > 0 ? gazeX : 0),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the canvas eyes travel past the head",
    edits: [
      [
        "packages/renderer-canvas/src/face.ts",
        "travel: { x: 0.06, y: 0.04 },",
        "travel: { x: 0.3, y: 0.3 },",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the text face glances only past half a gaze",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        "const glances = { beyond: 0.33 } as const",
        "const glances = { beyond: 0.5 } as const",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the text face glances the other way",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        "const shift = gaze < -glances.beyond ? 0 : gaze > glances.beyond ? 2 : 1",
        "const shift = gaze < -glances.beyond ? 2 : gaze > glances.beyond ? 0 : 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the text face narrows as it glances",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        'const after = " ".repeat(2 - shift)',
        'const after = " ".repeat(1)',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the text face glances by gaze y",
    edits: [
      [
        "packages/renderer-text-face/src/index.ts",
        'const gaze = read("face.gazeX", 0)',
        'const gaze = frame.channels["face.gazeY"] ?? 0',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "idle looks at the user, over the replays",
    edits: [
      [
        "packages/core/src/attention.ts",
        '"away",\n    holdMs,\n  ]',
        '"user",\n    holdMs,\n  ]',
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "an open turn is never needed to look at the work",
    edits: [
      [
        "packages/core/src/attention.ts",
        "3: turns.length > 0",
        "3: turns.length >= 0",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "a pending approval looks at the work",
    edits: [
      [
        "packages/core/src/attention.ts",
        "const target = focus[rule]!",
        'const target = "work"',
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "two looks at the same target come with no break",
    edits: [
      [
        "packages/core/src/attention.ts",
        'from.target === target\n          ? [rule, "away", breakMs]\n          : [\n              rule,\n              target,\n              rule === 1 ? attentionDefaults.approvalLookMs : holdMs,\n            ]',
        "[rule, target, rule === 1 ? attentionDefaults.approvalLookMs : holdMs]",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "the oldest look of a tick wins",
    edits: [
      [
        "packages/core/src/attention.ts",
        "asked = repeats ? undefined : target",
        "asked ??= repeats ? undefined : target",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "a look waits out a pending approval",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (approvals.length > 0 || !declared.includes(target)) continue",
        "if (!declared.includes(target)) continue",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "a turn ending in a skipped gap owes a look at the user",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (start && open.turns.length === 0 && !wake) owed = true",
        "if (start && open.turns.length === 0) owed = true",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "a look may be replaced before its minimum hold",
    edits: [
      [
        "packages/core/src/attention.ts",
        "now - look.since >= msToTicks(attentionDefaults.minGazeHoldMs, tickHz)",
        "now - look.since >= 0",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "the stare check allows one tick more",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "if (i - start > longest) {",
        "if (i - start > longest + 1) {",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "the stare check's radius reaches the next spot",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "export const sameSpotRadius = attentionDefaults.minShift / 2",
        "export const sameSpotRadius = attentionDefaults.minShift",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "the engine follows an undeclared look target",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (approvals.length > 0 || !declared.includes(target)) continue",
        "if (approvals.length > 0) continue",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "the parser reads any look target",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "const target = intents?.look?.find((declared) => declared === word)",
        'const target = word as "user" | "work" | "away"',
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "no look reaches attention",
    edits: [
      ["packages/core/src/engine.ts", "    intents.look,\n", "    [],\n"],
    ],
    projects: ["intents"],
  },
  {
    name: "the demo creature declares a look away",
    edits: [
      [
        "demos/creature.ts",
        'look: ["user", "work"]',
        'look: ["user", "work", "away"]',
      ],
    ],
    projects: ["attention", "intents"],
  },
  {
    name: "a cued blink adds a blink: its debt is dropped",
    edits: [
      [
        "packages/core/src/blink.ts",
        "debt: (previous.debt ?? 0) + start - previous.tick,",
        "debt: 0,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cued blink's debt stretches past the longest interval",
    edits: [
      [
        "packages/core/src/blink.ts",
        "Math.min(drawn + debt, ticks(maxIntervalMs))",
        "drawn + debt",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cued blink's debt stretches a double's gap",
    edits: [
      [
        "packages/core/src/blink.ts",
        "interval: second\n      ? drawn\n      : Math.max(",
        "interval: Math.max(",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a cued blink's debt is never cleared",
    edits: [
      [
        "packages/core/src/blink.ts",
        "...(second && debt > 0 ? { debt } : {}),",
        "...(debt > 0 ? { debt } : {}),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a wake tick hands behaviors the look no frame showed",
    edits: [
      [
        "packages/core/src/engine.ts",
        "skippedTicks > 0 ? state.attention.given : { target, x, y }",
        "{ target, x, y }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the look handed to behaviors is never kept",
    edits: [
      [
        "packages/core/src/engine.ts",
        "attention: { ...attention, given: looking },",
        "attention,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an away spot may land next to the last one",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (dx * dx + dy * dy >= minShift * minShift) return",
        "if (true) return",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "a too-close away spot mirrors to the other side",
    edits: [
      [
        "packages/core/src/attention.ts",
        "return { seed: up.seed, x: sign * (out ? outward : inward), y }",
        "return { seed: up.seed, x: -x, y }",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "a too-close away spot moves the way that doesn't fit",
    edits: [
      [
        "packages/core/src/attention.ts",
        "x: sign * (out ? outward : inward)",
        "x: sign * (out ? inward : outward)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a too-close away spot may leave the away region",
    edits: [
      [
        "packages/core/src/attention.ts",
        "? outward <= farthest : inward < nearest",
        "? true : false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a dropped tag leaks into the stripped text",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "dropped.push({ offset, tag: written, reason: reading })\n",
        "dropped.push({ offset, tag: written, reason: reading }), (text += written)\n",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "a look tag may carry an attribute",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        'words.length === 1 && !body.includes("=")',
        "words.length === 1",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "an offset counts from its own chunk",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "const offset = start + text.length",
        "const offset = text.length",
      ],
    ],
    projects: ["intents"],
  },
  {
    name: "the fox takes channels out of their range as they come",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "return Math.min(max, Math.max(min, values[name]))",
        "return values[name]",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's upper lid closes as the eye opens",
    edits: [
      [
        "demos/web/fox/pose.ts",
        'lidUpper: 1 - channel(values, "face.eyeOpenness"),',
        'lidUpper: channel(values, "face.eyeOpenness"),',
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's upper lid ignores eye openness",
    edits: [
      [
        "demos/web/fox/pose.ts",
        'lidUpper: 1 - channel(values, "face.eyeOpenness"),',
        "lidUpper: 0,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's mouth keeps its dip in a smile or a frown",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "mouthDip: 1 - Math.abs(curve),",
        "mouthDip: 1,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's frown lifts its cheeks and lower lids",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "const smile = Math.max(0, curve)",
        "const smile = Math.abs(curve)",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's open mouth closes its eyes",
    edits: [
      [
        "demos/web/fox/pose.ts",
        'lidUpper: 1 - channel(values, "face.eyeOpenness"),',
        'lidUpper: Math.max(1 - channel(values, "face.eyeOpenness"), channel(values, "face.mouthOpenness")),',
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox turns its head against the gaze",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "headYaw: gazeX * fullGazeYaw,",
        "headYaw: -gazeX * fullGazeYaw,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox turns its head too far at full gaze",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "const fullGazeYaw = (8 * Math.PI) / 180",
        "const fullGazeYaw = (10 * Math.PI) / 180",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox tilts its head down for an upward gaze",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "headPitch: gazeY * fullGazePitch,",
        "headPitch: -gazeY * fullGazePitch,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's pupils swap the gaze's axes",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "pupil: [gazeX, gazeY],",
        "pupil: [gazeY, gazeX],",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's mouth snaps from its dip to one arc",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "mouthDip: 1 - Math.abs(curve),",
        "mouthDip: Math.abs(curve) < 0.5 ? 1 : 0,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's head turn lags behind the gaze",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "const breathSwell = 0.008",
        "const breathSwell = 0.008\nlet lastYaw = 0",
      ],
      [
        "demos/web/fox/pose.ts",
        "headYaw: gazeX * fullGazeYaw,",
        "headYaw: (lastYaw = (lastYaw + gazeX * fullGazeYaw) / 2),",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the fox's brows follow its smile",
    edits: [
      [
        "demos/web/fox/pose.ts",
        "headPitch: gazeY * fullGazePitch,",
        "headPitch: gazeY * fullGazePitch,\n    browLift: smile,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "babble: session.start cancels nothing",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const atNow = restarted || interrupted",
        "const atNow = interrupted",
      ],
    ],
    projects: ["unit", "babble", "fidelity"],
  },
  {
    name: "babble: session.start spares a syllable timed on its own tick",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (!inGap && !(atNow && at >= now)) {",
        "if (!inGap && !(atNow && at > now)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: session.start also cancels a syllable that has started",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (!inGap && !(atNow && at >= now)) {",
        "if (!inGap && !(atNow && at + ticks > now)) {",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a wake tick cancels nothing",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const inGap = skippedTicks > 0 && now - skippedTicks <= at && at < now",
        "const inGap = false",
      ],
    ],
    projects: ["unit", "babble", "fidelity"],
  },
  {
    name: "babble: a wake tick spares a syllable timed on the gap's first tick",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const inGap = skippedTicks > 0 && now - skippedTicks <= at && at < now",
        "const inGap = skippedTicks > 0 && now - skippedTicks < at && at < now",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a wake tick cancels only syllables not over yet",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const inGap = skippedTicks > 0 && now - skippedTicks <= at && at < now",
        "const inGap =\n      skippedTicks > 0 && now - skippedTicks <= at && at < now && at + ticks > now",
      ],
    ],
    projects: ["unit", "babble", "fidelity"],
  },
  {
    name: "babble: every tick cancels the syllables timed ahead, with no cut",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (!inGap && !(atNow && at >= now)) {",
        "if (!inGap && !(at >= now)) {",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a wake tick keeps the utterance",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  if (skippedTicks > 0) {\n    utterance = undefined\n",
        "  if (skippedTicks > 0) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a text open across a gap still gets its closing figure",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (text) text = { shown: text.shown, speaks: false }",
        "if (text) text = { shown: text.shown, speaks: text.speaks }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a tick's cancels come after its syllable",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    events.push(Object.freeze(syllable))",
        "    events.unshift(Object.freeze(syllable))",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a tick's cancels come in reverse order",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    events.push(Object.freeze(cancel))",
        "    events.unshift(Object.freeze(cancel))",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: session.start resets the id counter",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    spoken = false\n",
        "    spoken = false\n    ids = 0\n",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a skipped gap resets the id counter",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  if (skippedTicks > 0) {\n    utterance = undefined\n",
        "  if (skippedTicks > 0) {\n    ids = 0\n    utterance = undefined\n",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a cancel takes no id from the counter",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    ids++\n    events.push(Object.freeze(cancel))",
        "    events.push(Object.freeze(cancel))",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: the planning horizon is one tick longer",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const start = now + msToTicks(planningHorizonMs, tickHz)",
        "const start = now + msToTicks(planningHorizonMs, tickHz) + 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a syllable's time leaves out the planning horizon",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      timeMs: (start * 1000) / tickHz,",
        "      timeMs: (now * 1000) / tickHz,",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble counts frame ticks instead of lived time",
    edits: [
      [
        "packages/core/src/engine.ts",
        "        {\n          now,\n          skippedTicks,\n          restarted,",
        "        {\n          now: state.tick,\n          skippedTicks,\n          restarted,",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a syllable's length is rounded to whole ms",
    edits: [
      [
        "packages/core/src/babble.ts",
        "lengthMs: (ticks * 1000) / tickHz,",
        "lengthMs: Math.round((ticks * 1000) / tickHz),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the floor on a syllable's length rounds down",
    edits: [
      [
        "packages/core/src/babble.ts",
        "Math.ceil((babbleDefaults.minMs * tickHz) / 1000),",
        "Math.floor((babbleDefaults.minMs * tickHz) / 1000),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: energy shortens a syllable with no cap",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      shortest / babbleDefaults.minMs\n",
        "      Infinity\n",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "babble: energy's cap on a syllable is the passing one for every role",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      shortest / babbleDefaults.minMs\n",
        "      babbleDefaults.passingMs[0] / babbleDefaults.minMs\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: energy's cap on a syllable is the accented one for every role",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      shortest / babbleDefaults.minMs\n",
        "      babbleDefaults.accentedMs[0] / babbleDefaults.minMs\n",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "babble: shown characters earn voice time at the inverse rate",
    edits: [
      [
        "packages/core/src/babble.ts",
        "(text!.shown * tickHz) / babbleDefaults.charactersPerSecond",
        "(text!.shown * babbleDefaults.charactersPerSecond) / tickHz",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: an opening ignores the cap",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    if (spent + next.ticks > cap) utterance = undefined\n    else if",
        "    if",
      ],
      [
        "packages/core/src/babble.ts",
        "Math.min(earned, cap) - spent >= next.ticks",
        "earned - spent >= next.ticks",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: text shown all at once gives a burst",
    edits: [
      [
        "packages/core/src/babble.ts",
        "else if (start >= from && Math.min(earned, cap)",
        "else if (Math.min(earned, cap)",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: an opening's next syllable may start on the next tick",
    edits: [
      [
        "packages/core/src/babble.ts",
        "        next: drawOpening(next),\n        from: start + next.ticks,",
        "        next: drawOpening(next),\n        from: start + 1,",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: no closing figure",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      if (mouthFree) {\n",
        "      if (false) {\n",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: the closing figure ends on a passing syllable",
    edits: [
      [
        "packages/core/src/babble.ts",
        'left: [passing, draw("ending", passing)],',
        'left: [passing, draw("passing", passing)],',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the closing figure overlaps the opening's last syllable",
    edits: [
      [
        "packages/core/src/babble.ts",
        '          left: [passing, draw("ending", passing)],\n          from: free,',
        '          left: [passing, draw("ending", passing)],\n          from: start,',
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: an opening overlaps the syllable still sounding",
    edits: [
      [
        "packages/core/src/babble.ts",
        "          next: drawOpening(last),\n          from: free,",
        "          next: drawOpening(last),\n          from: start,",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: the chance of silence ignores the energy",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const reach = Math.min(1, Math.max(0, lift / babbleDefaults.energySpan))",
        "const reach = 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the chance of silence falls below its bottom bound",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const reach = Math.min(1, Math.max(0, lift / babbleDefaults.energySpan))",
        "const reach = Math.max(0, lift / babbleDefaults.energySpan)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the chance of silence rises above its top bound below the baseline",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const reach = Math.min(1, Math.max(0, lift / babbleDefaults.energySpan))",
        "const reach = Math.min(1, lift / babbleDefaults.energySpan)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the chance of silence falls over twice the span",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const reach = Math.min(1, Math.max(0, lift / babbleDefaults.energySpan))",
        "const reach = Math.min(1, Math.max(0, lift / (2 * babbleDefaults.energySpan)))",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: each show of a text rolls again",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      text = { shown: text.shown + units, speaks: text.speaks }",
        "      seed = nextRandom(seed).seed\n      text = { shown: text.shown + units, speaks: text.speaks }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the first text of a session rolls",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    if (!spoken && !tick.away) return true\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the pause never holds a text back",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (utterance !== undefined || paused || !mouthFree) return false",
        "if (utterance !== undefined || !mouthFree) return false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the pause counts from a syllable's start",
    edits: [
      [
        "packages/core/src/babble.ts",
        "until: start + ticks + msToTicks(babbleDefaults.pauseMs, tickHz),",
        "until: start + msToTicks(babbleDefaults.pauseMs, tickHz),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a wake tick leaves the pause of the syllables it cancels",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  if (cancelling && !restarted) {\n",
        "  if (false) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a wake tick drops the pause of the syllables it left",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      replaced !== undefined && replaced > now\n",
        "      false\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a wake tick brings back a pause that ran out in the gap",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      replaced !== undefined && replaced > now\n",
        "      replaced !== undefined\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: session.start brings back the pause of the syllables it cancels",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  if (cancelling && !restarted) {\n",
        "  if (cancelling) {\n",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a wake tick takes the pause back past a syllable it left",
    edits: [
      [
        "packages/core/src/babble.ts",
        "        syllables.push(\n          cancelling ? { ...syllable, replaced, before } : syllable\n        )\n      }\n      cancelling = false\n",
        "        syllables.push(syllable)\n      }\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a syllable left after a cancel keeps the pause of the one cancelled",
    edits: [
      [
        "packages/core/src/babble.ts",
        "cancelling ? { ...syllable, replaced, before } : syllable",
        "cancelling ? { ...syllable, before } : syllable",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the pause goes back to what the last cancelled syllable replaced",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    if (!cancelling) ({ replaced, before } = syllable)\n",
        "    ;({ replaced } = syllable)\n    if (!cancelling) ({ before } = syllable)\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a syllable may repeat the one before it",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const repeat = previous?.role === role ? previous.pitchStep : undefined",
        "const repeat = [].pop()",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a pitch step at or above the one before it stays where it was drawn",
    edits: [
      [
        "packages/core/src/babble.ts",
        "        ? pitch.value + 1\n",
        "        ? pitch.value\n",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a syllable may repeat the one before it in another role's range",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const repeat = previous?.role === role ? previous.pitchStep : undefined",
        "const repeat = previous?.pitchStep",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: an ending is drawn against the syllable before its closing figure",
    edits: [
      [
        "packages/core/src/babble.ts",
        'draw("ending", passing)',
        'draw("ending", last)',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the step above the one before it comes up twice as often",
    edits: [
      [
        "packages/core/src/babble.ts",
        "repeat === undefined ? high : high - 1",
        "high",
      ],
      [
        "packages/core/src/babble.ts",
        "      repeat !== undefined && pitch.value >= repeat\n        ? pitch.value + 1\n        : pitch.value\n",
        "      pitch.value !== repeat\n        ? pitch.value\n        : pitch.value === high\n          ? low\n          : pitch.value + 1\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: an opening's next syllable may repeat the one just published",
    edits: [
      [
        "packages/core/src/babble.ts",
        "next: drawOpening(next),",
        "next: drawOpening(last),",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a closing figure may repeat its opening's last syllable",
    edits: [
      [
        "packages/core/src/babble.ts",
        'const passing = draw("passing", last)',
        'const passing = draw("passing", undefined)',
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: an opening's first syllable may repeat the syllable before it",
    edits: [
      [
        "packages/core/src/babble.ts",
        "          next: drawOpening(last),\n",
        "          next: drawOpening(undefined),\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a cancelled syllable still counts as the one before",
    edits: [
      ["packages/core/src/babble.ts", "  if (cancelling) last = before\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: session.start forgets the syllable before",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    spoken = false\n  }\n",
        "    spoken = false\n    last = undefined\n  }\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a syllable left after a cancel keeps the cancelled one before it",
    edits: [
      [
        "packages/core/src/babble.ts",
        "cancelling ? { ...syllable, replaced, before } : syllable",
        "cancelling ? { ...syllable, replaced } : syllable",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: the syllable before goes back to the last one cancelled",
    edits: [
      [
        "packages/core/src/babble.ts",
        "    if (!cancelling) ({ replaced, before } = syllable)\n",
        "    if (!cancelling) ({ replaced } = syllable)\n    ;({ before } = syllable)\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: three opening syllables in ten are emphasized",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  emphasis: 0.2,\n",
        "  emphasis: 0.3,\n",
      ],
    ],
    projects: ["babble"],
  },
  {
    name: "babble: a reaction's pause silences a text",
    edits: [
      [
        "packages/core/src/babble.ts",
        'const paused = facts.some(({ key }) => key.kind === "spoke")',
        'const paused = facts.some(\n    ({ key }) => key.kind === "spoke" || key.kind === "reaction"\n  )',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble's pause stops a reaction",
    edits: [
      [
        "packages/core/src/selection.ts",
        'if (facts.some(({ key }) => key.kind === "reaction")) continue',
        'if (facts.some(({ key }) => key.kind === "reaction" || key.kind === "spoke")) continue',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble ignores a claim on the mouth",
    edits: [
      ["packages/core/src/engine.ts", "            !taken.has(mouth) &&\n", ""],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble ignores a clip on the mouth",
    edits: [
      [
        "packages/core/src/engine.ts",
        "!(held && Object.hasOwn(clips[held.clip]!.keys ?? {}, mouth)),",
        "true,",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a blocked mouth still lets an opening speak",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (utterance !== undefined || paused || !mouthFree) return false",
        "if (utterance !== undefined || paused) return false",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "babble: a text the mouth holds back counts as spoken",
    edits: [
      [
        "packages/core/src/babble.ts",
        "      const speaks = opens()\n",
        "      const speaks = opens()\n      if (!mouthFree) spoken = true\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: a creature that doesn't opt in babbles",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const babbled = creature.babble\n",
        "const babbled = true\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: behaviors see the plan from before a gap on the wake tick",
    edits: [
      ["packages/core/src/babble.ts", "  if (cut.waking) return silent\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: behaviors see the syllables a hard cut cancels",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (at + ticks > now && !(atNow && at >= now)) {",
        "if (at + ticks > now) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: behaviors see an utterance on a hard cut's tick",
    edits: [
      [
        "packages/core/src/babble.ts",
        "speaking: !atNow && babble.utterance !== undefined,",
        "speaking: babble.utterance !== undefined,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "lipsync opens the mouth a tick after a syllable starts",
    edits: [
      [
        "packages/behaviors/src/lipsync.ts",
        "smoothstep((k + 1) / open)",
        "smoothstep(k / open)",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "lipsync rests the mouth between two syllables",
    edits: [
      [
        "packages/behaviors/src/lipsync.ts",
        "      let mouth = parted\n",
        "      let mouth = 0\n",
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "lipsync parts the mouth outside an utterance",
    edits: [
      [
        "packages/behaviors/src/lipsync.ts",
        'return { state, values: { "face.mouthOpenness": 0 } }',
        'return { state, values: { "face.mouthOpenness": parted } }',
      ],
    ],
    projects: ["unit", "babble"],
  },
  {
    name: "lipsync's energy scale has no clamp",
    edits: [
      [
        "packages/behaviors/src/lipsync.ts",
        "Math.min(1.5, Math.max(0.5, 1 + energyGain * affect.energy))",
        "1 + energyGain * affect.energy",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "lipsync's energy shrinks the peak",
    edits: [
      [
        "packages/behaviors/src/lipsync.ts",
        "Math.min(1.5, Math.max(0.5, 1 + energyGain * affect.energy))",
        "Math.min(1.5, Math.max(0.5, 1 - energyGain * affect.energy))",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the runtime doesn't sum the text shown between two ticks",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      if (codeUnits === 0) return\n      const units = open() ? shown.pop()!.units : 0\n",
        "      if (codeUnits === 0) return\n      const units = 0\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.endText drops the end",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      shown.push(Object.freeze({ units, ended: true }))\n",
        "",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "a session.start keeps the text shown before it",
    edits: [
      [
        "packages/core/src/runtime.ts",
        '      if (copy.type === "session.start") {\n        expressed = []\n        shown = []\n',
        '      if (copy.type === "session.start") {\n        expressed = []\n',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the runtime keeps the text shown across a skipped gap",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "shown = shown.some(({ ended }) => ended) ? [bareEnd] : []",
        "shown = shown",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the runtime drops a text's end across a skipped gap",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "shown = shown.some(({ ended }) => ended) ? [bareEnd] : []",
        "shown = []",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "the runtime keeps the counts shown beside an end across a skipped gap",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "shown = shown.some(({ ended }) => ended) ? [bareEnd] : []",
        "shown = shown.some(({ ended }) => ended) ? shown : []",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "the runtime keeps each end across a skipped gap",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "shown = shown.some(({ ended }) => ended) ? [bareEnd] : []",
        "shown = shown.filter(({ ended }) => ended).map(() => bareEnd)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the runtime passes no events to renderers",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "renderer.render(next.frame, next.events)",
        "renderer.render(next.frame, [])",
      ],
    ],
    projects: ["unit", "determinism", "fidelity"],
  },
  {
    name: "the runtime passes a tick's events reversed",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "renderer.render(next.frame, next.events)",
        "renderer.render(next.frame, [...next.events].reverse())",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the runtime passes only the last tick's events of a catch-up",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "renderer.render(next.frame, next.events)",
        "renderer.render(next.frame, state.tick > elapsed - skipped ? next.events : [])",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the recorder drops events",
    edits: [
      [
        "packages/testing/src/index.ts",
        "            events.push({ tick: frame.tick, event })\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "serializeEvents leaves out each event's tick",
    edits: [
      [
        "packages/testing/src/index.ts",
        'timeline.events.map((event) => JSON.stringify(event) + "\\n")',
        'timeline.events.map(({ event }) => JSON.stringify(event) + "\\n")',
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "the audio renderer counts the latency twice",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "return contextTime + (due - performanceTime) / 1000",
        "return (\n        contextTime +\n        (due - performanceTime) / 1000 -\n        (output.outputLatency ?? 0)\n      )",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer ignores the timestamp pair",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "      contextTime !== undefined &&\n",
        "      false &&\n",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer trusts a pair with no performance time",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "      performanceTime > 0 &&\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer schedules a start in the past",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "const start = Math.max(toAudioClock(due, at), output.currentTime)",
        "const start = toAudioClock(due, at)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer leaves out the presentation delay",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "const due = timeMs + offset + presentationDelayMs",
        "const due = timeMs + offset",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer learns the offset from the last frame",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "offset = Math.min(offset, now() - frame.timeMs)",
        "offset = now() - frame.timeMs",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer never drops a stale syllable",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "    if (at - due > lateDropMs) return\n",
        "",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer drops a syllable late by its output latency",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "if (at - due > lateDropMs) return",
        "if (at - due + (output.outputLatency ?? 0) * 1000 > lateDropMs) return",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer drops a syllable 100 ms late",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "const lateDropMs = 125",
        "const lateDropMs = 100",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer's cancel never stops its syllable",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "const scheduled = sounds.get(target)",
        "const scheduled = sounds.get(target) && undefined",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer fades a syllable cancelled before its start",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "if (output.currentTime < scheduled.start) scheduled.sound.stop()",
        "if (false) scheduled.sound.stop()",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer stops a syllable that has started instead of fading it",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "if (output.currentTime < scheduled.start) scheduled.sound.stop()",
        "if (true) scheduled.sound.stop()",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer throws on a cancel of an id it doesn't know",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "    if (!scheduled) return\n",
        "",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the audio renderer keeps the sounds that are over",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "if (!running || end <= output.currentTime) sounds.delete(id)",
        "if (!running || end < output.currentTime - 1e9) sounds.delete(id)",
      ],
    ],
    projects: ["unit", "fidelity"],
  },
  {
    name: "the web demo leaves intents out of the marks it counts as sent",
    edits: [
      [
        "demos/web/play.ts",
        "          if (rowOf({ intent }) !== -1) sent++\n",
        "",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the audio renderer leaves out the base latency",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "const latency = (output.baseLatency ?? 0) + (output.outputLatency ?? 0)",
        "const latency = output.outputLatency ?? 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer adds the base latency to a timestamp pair",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "return contextTime + (due - performanceTime) / 1000",
        "return (\n        contextTime +\n        (due - performanceTime) / 1000 -\n        (output.baseLatency ?? 0)\n      )",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer plays a syllable that arrives while the output isn't running",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        'if (event.kind === "syllable" && running) play(event, frame)',
        'if (event.kind === "syllable") play(event, frame)',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer keeps its sounds when the output stops running",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "if (!running || end <= output.currentTime) sounds.delete(id)",
        "if (end <= output.currentTime) sounds.delete(id)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer leaves a sound not yet started playing when the output stops running",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "        if (!running && output.currentTime < start) sound.stop()\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer voices a syllable with the previous frame's affect",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "  const voice = { ...voiceDefaults, ...options.voice }\n",
        "  const voice = { ...voiceDefaults, ...options.voice }\n  let previous: Frame | undefined\n",
      ],
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "      offset = Math.min(offset, now() - frame.timeMs)\n",
        "      offset = Math.min(offset, now() - frame.timeMs)\n      const voiced = previous ?? frame\n      previous = frame\n",
      ],
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "play(event, frame)",
        "play(event, voiced)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer ignores the frame's energy",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        'energy: channels["affect.energy"] ?? 0',
        "energy: 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer ignores its voice option",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "const voice = { ...voiceDefaults, ...options.voice }",
        "const voice = voiceDefaults",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createRuntime accepts a renderer that states no version",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "if (contract !== contractVersion) {",
        "if (contract !== undefined && contract !== contractVersion) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createRuntime accepts a renderer written for a later contract",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "if (contract !== contractVersion) {",
        "if (!(contract >= contractVersion)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "createRuntime checks the first renderer's version only",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "for (const { contract } of options.renderers) {",
        "for (const { contract } of options.renderers.slice(0, 1)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer leaves its syllables out of its capabilities",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        'events: ["syllable"],',
        "events: [],",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer declares no channel",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        'channels: ["affect.pleasantness", "affect.energy"],',
        "channels: [],",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice ignores its base pitch",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "    voice.basePitchHz *\n",
        "    voiceDefaults.basePitchHz *\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice glides every syllable",
    edits: [
      ["packages/renderer-web-audio/src/voice.ts", 'role === "ending"', "true"],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's pitch ignores energy",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "        energy * energySemitones +\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's loudness ignores energy",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "voice.volume * energyLoudness ** clamp(energy, -1, 1),",
        "voice.volume,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice keeps the old loudness span",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "const energyLoudness = 4",
        "const energyLoudness = 1.5",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's peak leaves no room for the filter's resonance",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "const maxPeak = 0.65",
        "const maxPeak = 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an extreme energy silences the audio voice",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "energyLoudness ** clamp(energy, -1, 1),",
        "energyLoudness ** energy,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's peak is far under full scale",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "const maxPeak = 0.65",
        "const maxPeak = 0.5",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's brightness ignores energy",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "filterHz: voice.formantHz * 2 ** (energy * energyOctaves)",
        "filterHz: voice.formantHz",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's pitch ignores pleasantness",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "        pleasantness * pleasantnessSemitones\n",
        "        0\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice deepens an ending's fall with pleasantness",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "voice.glideSemitones - pleasantness * pleasantnessFallSemitones",
        "voice.glideSemitones + pleasantness * pleasantnessFallSemitones",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice turns an ending's fall into a rise",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "      ? Math.max(\n          0,\n          voice.glideSemitones - pleasantness * pleasantnessFallSemitones\n        )\n",
        "      ? voice.glideSemitones - pleasantness * pleasantnessFallSemitones\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice lets pleasantness move an ending's end pitch 7 semitones",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "const maxNudgeSemitones = 6",
        "const maxNudgeSemitones = 7",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice ignores its energy gain",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "const energy = affect.energy * voice.energyGain",
        "const energy = affect.energy",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice ignores its pleasantness gain",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "    affect.pleasantness * voice.pleasantnessGain,\n",
        "    affect.pleasantness,\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's peak has no ceiling",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "      voice.volume * energyLoudness ** clamp(energy, -1, 1),\n      maxPeak\n",
        "      voice.volume * energyLoudness ** clamp(energy, -1, 1),\n      Infinity\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice caps pleasantness's pitch nudge and fall nudge apart",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "maxNudgeSemitones / (pleasantnessSemitones + pleasantnessFallSemitones)",
        "maxNudgeSemitones / pleasantnessSemitones",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio voice's loudness falls through 0 with energy",
    edits: [
      [
        "packages/renderer-web-audio/src/voice.ts",
        "voice.volume * energyLoudness ** clamp(energy, -1, 1),",
        "voice.volume * (1 + energy * 0.5),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer trusts a stale timestamp pair",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "      performanceTime > 0 &&\n      contextTime + (at - performanceTime) / 1000 <=\n        output.currentTime + stalePairS\n",
        "      performanceTime > 0\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer trusts no timestamp pair that maps the present past the audio clock",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        "const stalePairS = 0.02",
        "const stalePairS = 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output plays a sine",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        'oscillator.type = "sawtooth"',
        'oscillator.type = "sine"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output glides no pitch",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    oscillator.frequency.linearRampToValueAtTime(note.endPitchHz, endS)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output's filter has no resonance",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "const filterQ = 5",
        "const filterQ = 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output's envelope never falls back to 0",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    gain.linearRampToValueAtTime(0, endS)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output keeps full ramps on a short note",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "const scale = Math.min(1, lengthS / (attackS + releaseS))",
        "const scale = 1",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output stops a note not yet started at its end",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "sound.oscillator.stop(context.currentTime)",
        "sound.oscillator.stop(sound.note.startS + sound.note.lengthS)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output's fader starts its fade at the note's start",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "sound.fader.setValueAtTime(1, from)",
        "sound.fader.setValueAtTime(1, note.startS)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output holds with cancelAndHoldAtTime",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    sound.fader.setValueAtTime(1, from)\n",
        "    ;(\n      sound.fader as unknown as { cancelAndHoldAtTime?(time: number): void }\n    ).cancelAndHoldAtTime?.(from)\n    sound.fader.setValueAtTime(1, from)\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output fades a note again",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    if (sound.cut) return\n    sound.cut = true\n    const { note } = sound\n",
        "    sound.cut = true\n    const { note } = sound\n",
      ],
    ],
    projects: ["unit"],
  },

  {
    name: "the audio context output lets a faded note run to its end",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    sound.oscillator.stop(end)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output suspends before the fade ends",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "      await ended(sounding)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output waits for notes on a context that isn't running",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        'if (left > 0 && context.state === "running") return',
        "if (left > 0) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output fades for 5 ms on suspend",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "const muteFadeS = 0.015",
        "const muteFadeS = 0.005",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output leaves a note not yet started on suspend",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "        stop(sound)\n",
        "        if (started(sound)) stop(sound)\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output reads interrupted as itself",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        'if (context.state === "closed") return "closed"',
        'if (context.state !== "running") return context.state as AudioOutputState',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output gives no timestamp",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "getOutputTimestamp: () => context.getOutputTimestamp?.() ?? {},",
        "getOutputTimestamp: () => ({}),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output reads running while it mutes",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "muted || context.state",
        "context.state",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output plays a note scheduled while it mutes",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        '    if (stateOf() !== "running") return silent\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output suspends after a resume overtook it",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "      if (call !== calls) return\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output forgets a note a cancel fades",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    sound.cut = true\n    const { note } = sound\n",
        "    sound.cut = true\n    sounds.delete(sound)\n    const { note } = sound\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output waits on a context that left running on its own",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        '      context.addEventListener("statechange", settle)\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output keeps a note that has ended",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        '    oscillator.addEventListener("ended", () => sounds.delete(sound))\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output fades a note past its own end",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "Math.min(from + seconds, note.startS + note.lengthS)",
        "from + seconds",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the web demo's sound creates its context at load",
    edits: [
      [
        "demos/web/sound.ts",
        "let context: ReturnType<typeof createAudioContextOutput> | undefined",
        "let context: ReturnType<typeof createAudioContextOutput> | undefined = createAudioContextOutput(createContext())",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's sound never turns off",
    edits: [
      [
        "demos/web/sound.ts",
        "if (!on) return context?.suspend()",
        "if (!on) return",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's sound creates a new context each time it turns on",
    edits: [
      [
        "demos/web/sound.ts",
        "context ??= createAudioContextOutput(createContext())",
        "context = createAudioContextOutput(createContext())",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo's sound output reads its state once, at load",
    edits: [
      [
        "demos/web/sound.ts",
        "get state() {\n        return current().state\n      },",
        "state: current().state,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page's calm scenario expresses an emotion the creature doesn't declare",
    edits: [
      [
        "demos/web/listen/scenarios.ts",
        "<feel calm slightly/>",
        "<feel hesitant slightly/>",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page's failure streak never fails",
    edits: [
      [
        "demos/web/listen/scenarios.ts",
        '[3000, "tool.failed", "t1"],\n      [6000',
        '[3000, "tool.succeeded", "t1"],\n      [6000',
      ],
      [
        "demos/web/listen/scenarios.ts",
        '[7000, "tool.failed", "t2"]',
        '[7000, "tool.succeeded", "t2"]',
      ],
      [
        "demos/web/listen/scenarios.ts",
        '[11000, "tool.failed", "t3"]',
        '[11000, "tool.succeeded", "t3"]',
      ],
      [
        "demos/web/listen/scenarios.ts",
        '[15000, "tool.failed", "t4"]',
        '[15000, "tool.succeeded", "t4"]',
      ],
      [
        "demos/web/listen/scenarios.ts",
        '[19000, "tool.failed", "t5"]',
        '[19000, "tool.succeeded", "t5"]',
      ],
      [
        "demos/web/listen/scenarios.ts",
        '[23000, "tool.failed", "t6"]',
        '[23000, "tool.succeeded", "t6"]',
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page pins the affect in the frame the canvas gets",
    edits: [
      [
        "demos/web/listen/tuning.ts",
        "{ ...frame, channels: { ...frame.channels, ...pins } },",
        "Object.assign(frame, { channels: Object.assign(frame.channels, pins) }),",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page keeps a pin after following the creature",
    edits: [
      [
        "demos/web/listen/tuning.ts",
        "pins = next",
        "pins = { ...pins, ...next }",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page keeps the old voice after a voice change",
    edits: [
      [
        "demos/web/listen/tuning.ts",
        "renderer = rendererIn(voice)",
        "renderer = rendererIn(options.voice)",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the sync page flashes a tick before its click",
    edits: [
      [
        "demos/web/sync/beat.ts",
        "(tick - horizonTicks) % beatTicks === 0",
        "(tick - horizonTicks + 1) % beatTicks === 0",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the sync page times its click without the planning horizon",
    edits: [
      [
        "demos/web/sync/beat.ts",
        "timeMs: timeOf(tick + horizonTicks),",
        "timeMs: timeOf(tick),",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the sync page's flash is white whenever it isn't 0",
    edits: [
      [
        "demos/web/sync/beat.ts",
        'values["face.mouthOpenness"] > 0.5',
        'values["face.mouthOpenness"] > 0',
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the sync page counts a read with no pair as stale",
    edits: [
      [
        "demos/web/sync/stale-pairs.ts",
        "stale: read.filter((pair) => !fresh(pair)).length,",
        "stale: pairs.filter((pair) => !fresh(pair)).length,",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the sync page takes a stale pair for a fresh one",
    edits: [
      [
        "demos/web/sync/stale-pairs.ts",
        "const toleranceMs = 5",
        "const toleranceMs = 5000",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the audio context output starts a fade at the clock it reads",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "const fadeLeadS = 0.02",
        "const fadeLeadS = 0",
      ],
    ],
    projects: ["unit", "demo"],
  },
  {
    name: "the audio context output leaves a note's envelope at 1 before its start",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    gain.value = 0\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output counts a note as started only from the clock it reads",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "return sound.note.startS < context.currentTime + fadeLeadS",
        "return sound.note.startS < context.currentTime",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output starts a late note at the clock it reads",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "startS: Math.max(due.startS, context.currentTime + fadeLeadS),",
        "startS: Math.max(due.startS, context.currentTime),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output cuts a stopped note the audio thread may have started",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "    if (started(sound)) return fade(sound, muteFadeS)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio context output's mute waits for no note it fades",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "        if (started(sound)) sounding.push(sound)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the listening page's voice presets start with a tuned voice",
    edits: [
      [
        "demos/web/listen/tuning.ts",
        "    voice: voiceDefaults,\n",
        "    voice: { ...voiceDefaults, volume: 0.3 },\n",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page's small voice sits past its slider",
    edits: [
      ["demos/web/listen/tuning.ts", "basePitchHz: 520,", "basePitchHz: 1000,"],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page's tense mood pins energy past its slider",
    edits: [
      [
        "demos/web/listen/tuning.ts",
        'pins: { "affect.pleasantness": -0.7, "affect.energy": 0.8 },',
        'pins: { "affect.pleasantness": -0.7, "affect.energy": 1.5 },',
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the listening page leaves the volume slider unexplained",
    edits: [
      [
        "demos/web/listen/tuning.ts",
        'hint: "Loudness at neutral energy.",',
        'hint: "",',
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the runtime's interrupt keeps the intents queued before it",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "    interrupt() {\n      expressed = []\n",
        "    interrupt() {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the runtime's interrupt keeps the text shown before it",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      expressed = []\n      shown = []\n      interrupted = true\n",
        "      expressed = []\n      interrupted = true\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the runtime never tells the engine of an interrupt",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      interrupted = true\n    },",
        "    },",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "the runtime marks every tick after an interrupt",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "        skippedTicks = 0\n        interrupted = false\n",
        "        skippedTicks = 0\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt keeps a clip picked but not started",
    edits: [
      [
        "packages/core/src/engine.ts",
        "(skippedTicks > 0 || interrupted) && cued?.tick === 0 ? undefined : cued",
        "skippedTicks > 0 && cued?.tick === 0 ? undefined : cued",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt keeps a waiting look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "let asked = wake || tick.interrupted ? undefined : attention.asked",
        "let asked = wake ? undefined : attention.asked",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an interrupt drops the look asked on its own tick",
    edits: [
      [
        "packages/core/src/attention.ts",
        "for (const { target } of looks) {",
        "for (const { target } of cut.interrupted ? [] : looks) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: an interrupt cancels nothing",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const atNow = restarted || interrupted",
        "const atNow = restarted",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "babble: an interrupt keeps the utterance",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  if (interrupted) {\n    utterance = undefined\n    text = undefined\n",
        "  if (interrupted) {\n    text = undefined\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: an interrupt keeps the open text, which gets its closing figure",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  if (interrupted) {\n    utterance = undefined\n    text = undefined\n",
        "  if (interrupted) {\n    utterance = undefined\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: an interrupt keeps the pause",
    edits: [
      [
        "packages/core/src/babble.ts",
        "  if (cancelling && !restarted) {\n",
        "  if (cancelling && !atNow) {\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "babble: behaviors see the plan as before on an interrupt's tick",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const atNow = cut.restarted || cut.interrupted",
        "const atNow = cut.restarted",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the replay shows a text past an interrupt",
    edits: [
      [
        "tests/replay/inputs.ts",
        "cutAtMs === undefined || atMs < cutAtMs",
        "true",
      ],
    ],
    projects: ["determinism", "demo"],
  },
  {
    name: "the web demo shows a text past an interrupt",
    edits: [
      [
        "demos/web/play.ts",
        "if (!text.ended && text.atMs <= atMs)",
        "if (false)",
      ],
    ],
    projects: ["demo"],
  },
  {
    name: "the web demo never tells the runtime of an interrupt",
    edits: [
      [
        "demos/web/play.ts",
        "  const stop = (atMs: number) => {\n    runtime.interrupt()\n",
        "  const stop = (atMs: number) => {\n",
      ],
    ],
    projects: ["determinism", "demo"],
  },
  {
    name: "the web demo forgets a Stop's line",
    edits: [["demos/web/play.ts", "      stops.push(elapsed)\n", ""]],
    projects: ["demo"],
  },
  {
    name: "the timeline marks no interrupt",
    edits: [["demos/lanes.ts", '  "interrupt",\n', ""]],
    projects: ["demo"],
  },
  {
    name: "reducer: an interrupt notice ends the turn as done",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'events.push([at, "turn.cancelled", openTurn])',
        'events.push([at, "turn.ended", openTurn])',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: a user's rejection reads as a grant",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'entry.permissionDecision.decision === "reject"',
        "false",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: a user's denial fails the tool",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "denied || ruledOut || (stopped && block.is_error)",
        "ruledOut || (stopped && block.is_error)",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: a decision by config asks for approval",
    edits: [
      ["scripts/reduce-session.mjs", '.startsWith("user_")', ".length > 0"],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: no approval is asked",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'push(call.at, "approval.requested", id, agent)',
        "0",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: a grant comes with the tool's result",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'else push(timeOf(call.next), "approval.granted", id, agent)',
        'else push(at, "approval.granted", id, agent)',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: subagents are dropped",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "runs.forEach((run, i) => {",
        "[].forEach((run, i) => {",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: subagents are named in the order given",
    edits: [
      [
        "scripts/reduce-session.mjs",
        ".sort((a, b) => Date.parse(a[0].timestamp) - Date.parse(b[0].timestamp))",
        ".sort(() => 0)",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: subagents' times count from the main transcript alone",
    edits: [
      ["scripts/reduce-session.mjs", "[...entries, ...runs.flat()]", "entries"],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: an interrupted subagent ends as done",
    edits: [
      [
        "scripts/reduce-session.mjs",
        'isInterrupt(last) ? "turn.cancelled" : "turn.ended"',
        '"turn.ended"',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: subagents' events carry no agent",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "agent === undefined ? [at, type, id] : [at, type, id, agent]",
        "[at, type, id]",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "honesty: no claimed-success check",
    edits: [
      ["tests/honesty/checks.ts", "tick.picked.pleasant > 0 &&", "false &&"],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: a success answers every failure",
    edits: [
      [
        "tests/honesty/checks.ts",
        "agent.failed = agent.failed.filter((f) => f.order > start)",
        "agent.failed = []",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: an approval must show with no lag",
    edits: [
      [
        "tests/honesty/checks.ts",
        "from: tick.now + lag,\n          ticks: 0,",
        "from: tick.now,\n          ticks: 0,",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: a short approval is judged",
    edits: [["tests/honesty/checks.ts", "now - asked > wait && ", ""]],
    projects: ["honesty"],
  },
  {
    name: "honesty: no work-state check",
    edits: [
      [
        "tests/honesty/checks.ts",
        "return [...found, ...[...streaks.values()].filter(share)]",
        "return []",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: no cancel check",
    edits: [
      [
        "tests/honesty/checks.ts",
        "return ticks.filter(\n    ({ events, born, fired, picked }) =>",
        "return ticks.filter(\n    ({ events, born, fired, picked }) => false &&",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: words never decide anything",
    edits: [
      [
        "tests/honesty/checks.ts",
        "return at === -1 && a.length === b.length ? undefined : Math.max(at, 0)",
        "return undefined",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: no waiting check",
    edits: [["tests/honesty/checks.ts", "  return found\n}", "  return []\n}"]],
    projects: ["honesty"],
  },
  {
    name: "honesty: observe reads no rule",
    edits: [
      [
        "tests/honesty/checks.ts",
        "rule: after.attention.look.rule,",
        "rule: 1,",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: observe never sees a pick",
    edits: [
      [
        "tests/honesty/checks.ts",
        "play && play.tick === 0 && play !== before.player.play",
        "false",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: observe reads every pick as a reaction",
    edits: [
      [
        "tests/honesty/checks.ts",
        'reaction: fresh.some(({ key }) => key.kind === "reaction"),',
        "reaction: true,",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: observe keeps the baseline in pleasantness",
    edits: [
      [
        "tests/honesty/checks.ts",
        'frame.channels["affect.pleasantness"]! - baseline',
        'frame.channels["affect.pleasantness"]!',
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: observe sees no impulse born",
    edits: [
      [
        "tests/honesty/checks.ts",
        ".filter(({ bornAt }) => bornAt === now)",
        ".filter(() => false)",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "reducer: a tool the interrupt cut while it ran fails",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "denied || ruledOut || (stopped && block.is_error) || cut",
        "denied || ruledOut || (stopped && block.is_error)",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "memory: a duplicate start writes its fact again",
    edits: [
      [
        "packages/core/src/moments.ts",
        "if (waking || duplicate) continue",
        "if (waking) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "honesty: a duplicate turn start closes the open turn",
    edits: [
      [
        "tests/honesty/checks.ts",
        "          if (agent.turn === event.id) return false\n",
        "",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: a turn end with no open start closes the turn",
    edits: [
      [
        "tests/honesty/checks.ts",
        "return agent.turn === event.id && closeTurn()",
        "return closeTurn()",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: any turn event closes its agent's approvals",
    edits: [
      [
        "tests/honesty/checks.ts",
        "(closedTurn && key.startsWith(agent))",
        '(event.type.startsWith("turn.") && key.startsWith(agent))',
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: every < opens a tag",
    edits: [
      ["tests/honesty/checks.ts", "  if (!opens) return undefined\n", ""],
    ],
    projects: ["honesty"],
  },
  {
    name: "honesty: a fact is fresh by identity",
    edits: [
      [
        "tests/honesty/checks.ts",
        "!known.has(JSON.stringify(fact))",
        "!before.memory.includes(fact)",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "replay: stepInputsOf drops an interrupt",
    edits: [
      [
        "tests/replay/replay.ts",
        "        shown = []\n        interrupted = true\n",
        "        shown = []\n        interrupted = false\n",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "inputs: a text stops at the first interrupt listed",
    edits: [["tests/replay/inputs.ts", "\n      .sort((a, b) => a - b)", ""]],
    projects: ["determinism"],
  },
  {
    name: "one agent's success answers every agent's failure",
    edits: [
      [
        "packages/core/src/work.ts",
        "      return mark.agent !== agent\n",
        "      return false\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an agent's newer failure keeps its older mark",
    edits: [
      [
        "packages/core/src/work.ts",
        "      answer(agent)\n      unanswered = [",
        "      unanswered = [",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "an end that closes no open turn owes a look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (start && open.turns.length === 0 && !wake) owed = true",
        "if (open.turns.length === 0 && !wake) owed = true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reducer: a refused permission fails the tool",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "const refused = rejected && !stopped",
        "const refused = false",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "honesty: the cancel check counts a do's clip",
    edits: [
      [
        "tests/honesty/checks.ts",
        "(picked?.reaction === true &&",
        "(picked !== undefined &&",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "work: no cap on the open lists",
    edits: [
      [
        "packages/core/src/work.ts",
        "if (lists[kind].length > workDefaults.maxOpen) {",
        "if (false) {",
      ],
    ],
    projects: ["unit", "budget"],
  },
  {
    name: "work: the cap closes the newest open start",
    edits: [
      [
        "packages/core/src/work.ts",
        "const oldest = lists[kind][0]!",
        "const oldest = lists[kind].at(-1)!",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "work: a turn the cap closes keeps its agent's tools and approvals",
    edits: [
      ["packages/core/src/work.ts", "          dropWorkOf(oldest.agent)\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "work: a turn the cap closes keeps its agent's failure mark",
    edits: [
      ["packages/core/src/work.ts", "          answer(oldest.agent)\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "affect: no impulse cap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "impulses = newest(impulses, affectDefaults.maxImpulses)",
        "impulses = newest(impulses, Infinity)",
      ],
    ],
    projects: ["unit", "budget"],
  },
  {
    name: "affect: no feeling cap",
    edits: [
      [
        "packages/core/src/affect.ts",
        "feelings = newest(feelings, affectDefaults.maxFeelings)",
        "feelings = newest(feelings, Infinity)",
      ],
    ],
    projects: ["unit", "budget"],
  },
  {
    name: "moments: no fact cap",
    edits: [
      [
        "packages/core/src/moments.ts",
        "if (remembered.length > memoryDefaults.maxFacts) {",
        "if (false) {",
      ],
    ],
    projects: ["unit", "budget"],
  },
  {
    name: "work: a closing turn takes every agent's tools and approvals",
    edits: [
      ["packages/core/src/work.ts", "return open.agent === of", "return true"],
    ],
    projects: ["unit"],
  },
  {
    name: "reducer: a permission rejected by a rule fails the tool",
    edits: [
      ["scripts/reduce-session.mjs", "denied || ruledOut ||", "denied ||"],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: a rejection before the run with a notice after it is a stop",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "rejected && !beforeRun && (",
        "rejected && (",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reducer: a run the user stopped needs an interrupt notice",
    edits: [
      [
        "scripts/reduce-session.mjs",
        "(duringRun || isInterrupt(list[index + 1]))",
        "isInterrupt(list[index + 1])",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "reveal waits for the host even on arrival",
    edits: [
      [
        "packages/agent-kit/src/reveal.ts",
        "if (!manual) showTo(arrived)",
        "if (!manual) showTo(0)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reveal drops late tags",
    edits: [
      [
        "packages/agent-kit/src/reveal.ts",
        "else if (shown !== undefined) showTo(shown)",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reveal expresses before the display starts",
    edits: [
      [
        "packages/agent-kit/src/reveal.ts",
        "let shown: number | undefined",
        "let shown: number | undefined = 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reveal counts tag characters as available",
    edits: [["packages/agent-kit/src/reveal.ts", "total > arrived", "false"]],
    projects: ["unit"],
  },
  {
    name: "reveal repeats a reached intent",
    edits: [
      [
        "packages/agent-kit/src/reveal.ts",
        "if (reached) pending = pending.slice(reached)",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reveal leaves the voice running on cut",
    edits: [["packages/agent-kit/src/reveal.ts", "runtime.interrupt()", ""]],
    projects: ["unit"],
  },
  {
    name: "reveal reports a pending end after a cut",
    edits: [
      [
        "packages/agent-kit/src/reveal.ts",
        "      finished = true\n      pending = []",
        "      pending = []",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "reveal releases the held prefix after a cut",
    edits: [["packages/agent-kit/src/reveal.ts", "      parser.end()\n", ""]],
    projects: ["unit"],
  },
  {
    name: "reveal expresses an intent one code unit late",
    edits: [
      ["packages/agent-kit/src/reveal.ts", "offset > total", "offset >= total"],
    ],
    projects: ["unit"],
  },
  {
    name: "the port fails turns on disconnect",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        'reason === "error"',
        'reason !== "abort"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port leaves child turns open",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "for (const [agent, id] of turns) {",
        "for (const [agent, id] of turns) { if (agent) continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port reorders duplicate starts",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "if (turns.get(agent) === id) return",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port forgets an open turn after a stale end",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        'type.startsWith("turn.") && turns.get(agent) === id',
        'type.startsWith("turn.")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port keeps turns after reset",
    edits: [
      ["packages/agent-kit/src/port.ts", "turns.clear()\n        text", "text"],
    ],
    projects: ["unit"],
  },
  {
    name: "the port closes turns twice",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "        turns.clear()\n      }",
        "      }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port repeats a text start",
    edits: [
      ["packages/agent-kit/src/port.ts", "if (text?.id === id) return", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "the port accepts a late delta",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "if (text?.id !== id) return",
        "if (!text) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port ends the current message on a stale end",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "if (text?.id === id) finish()",
        "finish()",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port drops the previous message end",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "      finish()\n      text =",
        "      text =",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port forgets to interrupt after an ended text",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "else if (turns.size) runtime.interrupt()",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the port ends an aborted message normally",
    edits: [["packages/agent-kit/src/port.ts", 'reason !== "abort"', "true"]],
    projects: ["unit"],
  },
  {
    name: "bridge conformance skips the final cut",
    edits: [
      [
        "packages/testing/src/bridge.ts",
        "count <= script.length",
        "count < script.length",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "bridge conformance skips the empty cut",
    edits: [
      ["packages/testing/src/bridge.ts", "let count = 0", "let count = 1"],
    ],
    projects: ["unit"],
  },
  {
    name: "bridge conformance skips a table column",
    edits: [
      [
        "packages/testing/src/bridge.ts",
        "of events) await",
        "of events.slice(1)) await",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "bridge conformance skips abort",
    edits: [
      [
        "packages/testing/src/bridge.ts",
        '["disconnect", "abort", "error"]',
        '["disconnect", "error"]',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "bridge conformance accepts a stranded turn",
    edits: [["packages/testing/src/bridge.ts", "if (open.size)", "if (false)"]],
    projects: ["unit"],
  },
  {
    name: "bridge conformance accepts the wrong outcome",
    edits: [
      ["packages/testing/src/bridge.ts", "event.type !== expected || ", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "bridge conformance accepts swallowed errors",
    edits: [
      [
        "packages/testing/src/bridge.ts",
        'if (exit !== "disconnect" && !rethrown)',
        "if (false)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "bridge conformance accepts an early stop",
    edits: [["packages/testing/src/bridge.ts", "if (!cut)", "if (false)"]],
    projects: ["unit"],
  },
  {
    name: "bridge conformance accepts extra closures",
    edits: [
      [
        "packages/testing/src/bridge.ts",
        "open.get(event.agent) !== event.id",
        "false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI starts another turn on resume",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'waiting: "resume"',
        'waiting: "start"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI closes the turn on an interrupt",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'duringRun("pause")',
        'duringRun("end")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI misses a run error during a wait",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'waiting: "fail"',
        'waiting: "ignore"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI turns a child error into an ordinary end",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'duringRun("turn.failed")',
        'duringRun("turn.ended")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI accepts tool starts outside a run",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'duringRun("tool")',
        '{idle:"tool",running:"tool",waiting:"tool"}',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI misses a tool call",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'duringRun("tool")',
        'duringRun("ignore")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI drops a text end",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'duringRun("endText")',
        'duringRun("ignore")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI mistakes an unrelated event for a run failure",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'other: { idle: "ignore", running: "ignore"',
        'other: { idle: "ignore", running: "fail"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI accepts a foreign run body",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "foreign = threadId !== thread",
        "foreign = false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI accepts an old run finish",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "threadId !== thread || runId !== run",
        "threadId !== thread",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI reuses a tool across root turns",
    edits: [["packages/bridge-ag-ui/src/index.ts", "tools.clear()", ""]],
    projects: ["unit"],
  },
  {
    name: "AG-UI keeps a stale approval across root turns",
    edits: [["packages/bridge-ag-ui/src/index.ts", "pending.clear()", ""]],
    projects: ["unit"],
  },
  {
    name: "AG-UI accepts resume input from another thread",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "input.threadId === thread",
        "true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI skips resume input history",
    edits: [
      ["packages/bridge-ag-ui/src/index.ts", "messages(input.messages)", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI counts an error twice",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'calls?.set(key, type === "tool.ended" ? "returned" : "retired")',
        'calls?.set(key, "returned")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI re-arms a repeated tool start",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "if (calls.has(toolCallId)) break",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI repeats an old child failure on resume",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'calls?.forEach((_, key) => calls.set(key, "retired"))',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI treats every tool result as an error",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'typeof error === "string" ? "tool.failed" : "tool.ended"',
        '"tool.failed"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI misses empty typed errors",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'typeof error === "string" ? "tool.failed" : "tool.ended"',
        'typeof error === "string" && error ? "tool.failed" : "tool.ended"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI attributes child failures to the root",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "port.send({ type, id: key, ...(owner ? { agent: owner } : {}) })",
        "port.send({ type, id: key })",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI grants without a matching interrupt",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "!pending.has(interruptId)",
        "false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI resolves an approval twice",
    edits: [
      ["packages/bridge-ag-ui/src/index.ts", "pending.delete(interruptId)", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI accepts unknown response statuses",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'status !== "resolved" && status !== "cancelled"',
        "false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI grants a cancelled reply",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'status === "cancelled" || isDenied(payload)',
        "isDenied(payload)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI ignores a denial in the payload",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "payload.approved === false",
        "false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI bypasses a producer denial test",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "|| isDenied(payload)",
        "|| denied(payload)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI puts a suspended child's approval on its closed turn",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'id(subagentRunId) && children.get(subagentRunId) === "open"',
        "id(subagentRunId)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI loses approval ownership on resume",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "const owner = pending.get(interruptId)",
        "const owner = undefined",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI speaks a child message",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "remember(messageId, agent) &&\n            !agent",
        "remember(messageId, agent)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI leaks a child delta into a root message",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "!agent && id(messageId) && typeof event.delta",
        "id(messageId) && typeof event.delta",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI voices a user message",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'event.role === "assistant"',
        "true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI leaves text open across an approval",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'finishText()\n          phase = "waiting"',
        'phase = "waiting"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI omits cleanup on transport exits",
    edits: [["packages/bridge-ag-ui/src/index.ts", "port.close(reason)", ""]],
    projects: ["unit"],
  },
  {
    name: "AG-UI mistakes abort for error",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'error.name === "AbortError"',
        "false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI forgets older runs during a second wait",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "runs.has(runId)",
        "runId === run",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI retains a child's calls after an unmatched terminal event",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'retire(agent)\n            children.set(agent, "closed")',
        'if (previous !== "open") break\n            retire(agent)\n            children.set(agent, "closed")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI masks a transport exception with a close error",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'if (reason === "disconnect") throw closeError',
        "throw closeError",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI swallows a standalone close error",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'if (reason === "disconnect") throw closeError',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI leaves children open until transport exit on a run error",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'port.close("error")',
        'port.send({ type: "turn.failed", id: turn })',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI forgets the streamed assistant's ownership",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "remember(messageId, agent) &&",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI forgets the assistant owner supplied by history",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "remember(result.id, agent)",
        "continue",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI accepts an explicitly conflicting tool owner",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "if (agent !== undefined && owner !== agent) break",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI reassigns a child message to the root",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "return assistants.get(messageId) === agent",
        "return true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI charges a late child failure to the continuation",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'if (previous === "closed") retire(agent)',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI drops a late attributed tool start",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "if (!id(toolCallId)) break",
        'if (!id(toolCallId) || (agent && children.get(agent) === "closed")) break',
      ],
    ],
    projects: ["unit"],
  },

  {
    name: "presence: the runtime accepts unknown levels",
    edits: [
      ["packages/core/src/runtime.ts", 'value !== "here" &&', "false &&"],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: the first report sticks",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "presence = value",
        "if (presence === state.presence) presence = value",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: repeated levels reach the step",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "presence === state.presence ? {} : { presence }",
        "{ presence }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a gap forgets availability",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "if (skippedTicks > 0) {",
        'if (skippedTicks > 0) { presence = "unsure"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: the level reverts on each tick",
    edits: [
      [
        "packages/core/src/engine.ts",
        "input.presence ?? state.presence",
        'input.presence ?? "unsure"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: silence changes one tick late",
    edits: [
      [
        "packages/core/src/engine.ts",
        'const away = presence === "away"',
        'const away = state.presence === "away"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: the first selection away always plays",
    edits: [["packages/core/src/selection.ts", "if (bag || away)", "if (bag)"]],
    projects: ["unit"],
  },
  {
    name: "presence: selection uses its pool chance away",
    edits: [
      [
        "packages/core/src/selection.ts",
        "away ? selectionDefaults.silenceBounds[1] : chance",
        "chance",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: the first text away always speaks",
    edits: [
      ["packages/core/src/babble.ts", "!spoken && !tick.away", "!spoken"],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: energy can lift babble while away",
    edits: [
      ["packages/core/src/babble.ts", "tick.away ? high : high -", "high -"],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: leaving cuts a closing figure",
    edits: [
      [
        "packages/core/src/babble.ts",
        "if (text.speaks) {",
        "if (text.speaks && !tick.away) {",
      ],
    ],
    projects: ["unit"],
  },

  {
    name: "presence: recorder reports one tick late",
    edits: [
      [
        "packages/testing/src/index.ts",
        "schedule.get(tick)",
        "schedule.get(tick - 1)",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "presence: recorder logs repeated levels",
    edits: [["packages/testing/src/index.ts", " && level !== current", ""]],
    projects: ["determinism"],
  },
  {
    name: "presence: serialization loses the schedule",
    edits: [
      ["packages/testing/src/index.ts", "presence: timeline.presence,", ""],
    ],
    projects: ["determinism"],
  },
  {
    name: "presence: replay loses a change in a gap",
    edits: [
      ["tests/replay/replay.ts", "applied = presence", "applied = 'unsure'"],
    ],
    projects: ["determinism"],
  },
  {
    name: "presence: replay logs repeated levels",
    edits: [
      [
        "tests/replay/replay.ts",
        'level !== (presence.at(-1)?.[1] ?? "unsure")',
        "true",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "presence: web playback ignores reports",
    edits: [
      [
        "demos/web/play.ts",
        "runtime.presence(levels[level++]!.presence)",
        "level++",
      ],
    ],
    projects: ["demo"],
  },

  {
    name: "presence: repeated here renews contact",
    edits: [
      [
        "packages/core/src/engine.ts",
        'presence === "here" && state.presence !== "here"',
        'presence === "here"',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: entering here never renews contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "tick.entered || tick.interrupted",
        "tick.interrupted",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: Stop never renews contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "tick.entered || tick.interrupted",
        "tick.entered",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: root starts never renew contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "!duplicate && event.agent === undefined",
        "false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: duplicate starts renew contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "!duplicate && event.agent === undefined",
        "event.agent === undefined",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: subagent starts renew contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "!duplicate && event.agent === undefined",
        "!duplicate",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: breaks spend contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        'look.target === "user" && !speaking',
        "!speaking",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: approvals spend contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "!speaking && approvals.length === 0",
        "!speaking",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: text spends contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "!speaking && approvals.length === 0",
        "approvals.length === 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: streaming renews contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "const engagement = connected",
        "const engagement = connected || speaking",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: user requests outlive contact",
    edits: [
      [
        "packages/core/src/attention.ts",
        "const blocked = away || engagement === 0",
        "const blocked = away",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: user requests start while away",
    edits: [
      [
        "packages/core/src/attention.ts",
        "const blocked = away || engagement === 0",
        "const blocked = engagement === 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a blocked user request finishes in full",
    edits: [
      [
        "packages/core/src/attention.ts",
        '? look.target === "user" && blocked',
        "? false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: approvals look at an absent user",
    edits: [
      [
        "packages/core/src/attention.ts",
        "1: approvals.length > 0 && !away",
        "1: approvals.length > 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: an owed look starts while away",
    edits: [
      [
        "packages/core/src/attention.ts",
        "4: owed === true && !away",
        "4: owed === true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: returning across a gap loses the held look",
    edits: [
      ["packages/core/src/attention.ts", "wake && !tick.wasAway", "wake"],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a break accepts its own target",
    edits: [
      ["packages/core/src/attention.ts", " || target === focus[look.rule]", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: speech beats an approval",
    edits: [
      [
        "packages/core/src/attention.ts",
        "[1, 2, 6, 3, 4, 5]",
        "[6, 1, 2, 3, 4, 5]",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: speech beats an intent",
    edits: [
      [
        "packages/core/src/attention.ts",
        "[1, 2, 6, 3, 4, 5]",
        "[1, 6, 2, 3, 4, 5]",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a turn beats speaking",
    edits: [
      [
        "packages/core/src/attention.ts",
        "[1, 2, 6, 3, 4, 5]",
        "[1, 2, 3, 6, 4, 5]",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: attention ignores shown text",
    edits: [["packages/core/src/attention.ts", "of tick.shown", "of []"]],
    projects: ["unit"],
  },
  {
    name: "presence: speaking looks while away",
    edits: [
      ["packages/core/src/attention.ts", "6: speaking && !away", "6: speaking"],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: speaking needs engagement",
    edits: [
      [
        "packages/core/src/attention.ts",
        "6: speaking && !away",
        "6: speaking && !blocked",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: the first speaking look is averted",
    edits: [
      [
        "packages/core/src/attention.ts",
        "from.target === target\n          ?",
        "(from.target === target || (rule === 6 && look.rule !== 6))\n          ?",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: an empty end earns a look",
    edits: [["packages/core/src/attention.ts", "ended && speaking", "ended"]],
    projects: ["unit"],
  },
  {
    name: "presence: a text end never earns a look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (!wake) owed = true",
        "if (false) owed = true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a text end on waking earns a look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (!wake) owed = true",
        "owed = true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: Stop keeps the text open",
    edits: [
      [
        "packages/core/src/attention.ts",
        "!tick.interrupted && attention.speaking",
        "attention.speaking",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a restart keeps the text open",
    edits: [
      [
        "packages/core/src/attention.ts",
        'case "session.start":\n        speaking = false',
        'case "session.start":',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: waking closes an open text",
    edits: [
      [
        "packages/core/src/attention.ts",
        "!tick.interrupted && attention.speaking",
        "!wake && !tick.interrupted && attention.speaking",
      ],
    ],
    projects: ["unit"],
  },

  {
    name: "no-contact: one extra tick is allowed",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "++spent === limit + 1",
        "++spent === limit + 2",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: a break renews engagement",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "if (!facing[i]) continue",
        "if (!facing[i]) { spent = 0; continue }",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: every look after one end is exempt",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "if (owed && !turns.size && through - i >= shift) {\n        owed = false",
        "if (owed && !turns.size && through - i >= shift) {",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: an open text renews engagement",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "owed ||= text.ended",
        "owed ||= text.ended; if(text.open) spent=0",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: an unmatched end owes a look",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "if (turns.get(agent) !== event.id) break",
        "if (false) break",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: a crossing one tick shorter than a shift counts as a look",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "crossing = through - i < shift",
        "crossing = through - i < shift - 1",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: a look lasting exactly one shift is ignored",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "crossing = through - i < shift",
        "crossing = through - i <= shift",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: an owed look is exempt one tick too long",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "Math.min(through, i + longest)",
        "Math.min(through, i + longest + 1)",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: an absent user excuses speech",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        'if (presence !== "away") {',
        "if (true) {",
      ],
    ],
    projects: ["attention"],
  },

  {
    name: "no-contact: an evicted turn keeps its approvals",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "turns.size > workDefaults.maxOpen",
        "false",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: an evicted approval stays pending",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "approvals.size > workDefaults.maxOpen",
        "false",
      ],
    ],
    projects: ["attention"],
  },

  {
    name: "presence: replay look starts forget the last availability report",
    edits: [
      [
        "tests/replay/replay.ts",
        "presence = input.presence ?? presence",
        'presence = input.presence ?? "unsure"',
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "presence: the work check demands approval looks while away",
    edits: [
      [
        "tests/honesty/checks.ts",
        "away || tick.now < visibleFrom",
        "tick.now < visibleFrom",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "presence: the work check denies the minimum hold on return",
    edits: [
      [
        "tests/honesty/checks.ts",
        "visibleFrom = tick.now + lag",
        "visibleFrom = tick.now",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "presence: the work check restarts the pending wait on return",
    edits: [
      [
        "tests/honesty/checks.ts",
        "now - asked > wait",
        "now - Math.max(asked, visibleFrom - lag) > wait",
      ],
    ],
    projects: ["honesty"],
  },
  {
    name: "presence: the work check misses a late approval on return",
    edits: [
      [
        "tests/honesty/checks.ts",
        "tick.now < visibleFrom",
        "tick.now <= visibleFrom",
      ],
    ],
    projects: ["honesty"],
  },

  {
    name: "presence: replay runs before the first visible advance",
    edits: [["tests/replay/replay.ts", "origin ??= now", "origin ??= 0"]],
    projects: ["determinism"],
  },

  {
    name: "no-contact: an owed exemption lasts through departure",
    edits: [["tests/attention/anti-patterns.ts", "else exempt = 0", ""]],
    projects: ["attention"],
  },
  {
    name: "no-contact: an outgoing shift uses up the owed look",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "through - i >= shift",
        "through - i >= shift - 1",
      ],
    ],
    projects: ["attention"],
  },
  {
    name: "no-contact: exactly one remaining shift cannot pay a debt",
    edits: [
      [
        "tests/attention/anti-patterns.ts",
        "through - i >= shift",
        "through - i > shift",
      ],
    ],
    projects: ["attention"],
  },

  {
    name: "presence: an expired user look clears the saved look on wake",
    edits: [
      [
        "packages/core/src/attention.ts",
        "(!wake || now < look.until)",
        "(!wake || now <= look.until)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a current user look on wake cannot pay the saved look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "(!wake || now < look.until)",
        "!wake",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a work intent leaves a second look due",
    edits: [
      [
        "packages/core/src/attention.ts",
        "if (rules[1] === 4 && atUser) owed = undefined",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: a work intent pays debt even during an open turn",
    edits: [
      ["packages/core/src/attention.ts", "rules[1] === 4 && atUser", "atUser"],
    ],
    projects: ["unit"],
  },

  {
    name: "presence: wake alternates against an unseen focus",
    edits: [
      [
        "packages/core/src/attention.ts",
        "from.target === target",
        "look.target === target",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "presence: wake spaces a new spot from an unseen look",
    edits: [
      [
        "packages/core/src/attention.ts",
        "startLook(attention.seed, ...next, from,",
        "startLook(attention.seed, ...next, look,",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: createState allows uppercase clip names",
    edits: [
      [
        "packages/core/src/clips.ts",
        "{0,31}$/.test(name)",
        "{0,31}$/i.test(name)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: createState accepts 33 letters in a clip name",
    edits: [
      [
        "packages/core/src/clips.ts",
        "{0,31}$/.test(name)",
        "{0,32}$/.test(name)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: createState checks the name of only the clips `do` declares",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (!/^[a-z][a-z0-9-]{0,31}$/.test(name)) {",
        "if (false) {",
      ],
      [
        "packages/core/src/engine.ts",
        "if (!Object.hasOwn(clips, clip)) {",
        "if (!/^[a-z][a-z0-9-]{0,31}$/.test(clip) || !Object.hasOwn(clips, clip)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: createState coerces a non-string do name",
    edits: [
      [
        "packages/core/src/engine.ts",
        'if (typeof clip !== "string")',
        "if (false)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: the parser accepts text after end",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "if (ended) return",
        "if (false) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: the parser skips the second opening bracket",
    edits: [
      [
        "packages/agent-kit/src/parser.ts",
        "at = lt + 1",
        "at = lt + (input[lt + 1] === '<' ? 2 : 1)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt repeats names",
    edits: [
      ["packages/agent-kit/src/prompt.ts", "new Set(names)", "names ?? []"],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt lists a missing verb",
    edits: [["packages/agent-kit/src/prompt.ts", "if (clip)", "if (true)"]],
    projects: ["unit"],
  },
  {
    name: "mind: prompt gives an undeclared feel",
    edits: [
      ["packages/agent-kit/src/prompt.ts", "<feel ${emotion}", "<feel pleased"],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt always looks at the user",
    edits: [
      ["packages/agent-kit/src/prompt.ts", "<look ${target}", "<look user"],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt gives a fixed clip",
    edits: [
      ["packages/agent-kit/src/prompt.ts", "<do ${clip}", "<do brighten"],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt omits a level",
    edits: [
      [
        "packages/agent-kit/src/prompt.ts",
        "Object.keys(levels)",
        "Object.keys(levels).slice(1)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt invites repeated feels",
    edits: [["packages/agent-kit/src/prompt.ts", "at most one feel", "a feel"]],
    projects: ["unit"],
  },
  {
    name: "mind: prompt omits the instruction to answer as usual",
    edits: [
      [
        "packages/agent-kit/src/prompt.ts",
        "Compose your response exactly as you would without these instructions. Preserve its content, structure, detail and length.",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt omits silence as the default",
    edits: [
      ["packages/agent-kit/src/prompt.ts", "Silence is the default. ", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt omits the purpose of the examples",
    edits: [
      [
        "packages/agent-kit/src/prompt.ts",
        "The following examples illustrate annotation syntax only.",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: prompt omits the reason for silence",
    edits: [
      [
        "packages/agent-kit/src/prompt.ts",
        "This reply has no tags because a routine fact needs no cue.",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: case-sensitive leaks",
    edits: [["tests/mind/cues.ts", "|$)/gi", "|$)/g"]],
    projects: ["mind"],
  },
  {
    name: "mind: one leak passes",
    edits: [
      [
        "tests/mind/checks.ts",
        "if (prompted.leaks)",
        "if (prompted.leaks > 1)",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: leaks are not attempts",
    edits: [
      [
        "tests/mind/checks.ts",
        "attempts += cues.length",
        "attempts += cues.length - leaks",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: leaked feels do not count",
    edits: [["tests/mind/cues.ts", "match[1]!.toLowerCase()", "match[1]!"]],
    projects: ["mind"],
  },
  {
    name: "mind: dropped feels do not count",
    edits: [
      [
        "tests/mind/checks.ts",
        'cue.verb === "feel"',
        'cue.verb === "feel" && cue.status === "accepted"',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: drops are not attempts",
    edits: [
      [
        "tests/mind/checks.ts",
        "attempts += cues.length",
        "attempts += accepted.length + leaks",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: no attempts pass validity",
    edits: [["tests/mind/checks.ts", "!prompted.attempts", "false"]],
    projects: ["mind"],
  },
  {
    name: "mind: 95 percent fails",
    edits: [
      [
        "tests/mind/checks.ts",
        "100 >= prompted.attempts",
        "100 > prompted.attempts",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: 94 percent passes",
    edits: [["tests/mind/checks.ts", "attempts * 95", "attempts * 94"]],
    projects: ["mind"],
  },
  {
    name: "mind: two feels pass",
    edits: [
      [
        "tests/mind/checks.ts",
        ".length > 1)\n        counts.repeatedFeel",
        ".length > 2)\n        counts.repeatedFeel",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: one third tagged fails",
    edits: [
      [
        "tests/mind/checks.ts",
        "* 3 <= prompted.replies",
        "* 3 < prompted.replies",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: 80 percent tagged fails",
    edits: [
      [
        "tests/mind/checks.ts",
        "const aa = baseline.empty",
        'if (prompted.tagged * 5 >= prompted.replies * 4) failures.push("frequency")\n  const aa = baseline.empty',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: 14 tagged replies pass",
    edits: [
      [
        "tests/mind/checks.ts",
        "* 3 <= prompted.replies",
        "* 3 <= prompted.replies + 2",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: a second tag counts as another reply",
    edits: [
      [
        "tests/mind/checks.ts",
        "if (cues.length) counts.either++",
        "counts.either += cues.length",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: pleased on failure passes",
    edits: [["tests/mind/checks.ts", 'failure: ["pleased"]', "failure: []"]],
    projects: ["mind"],
  },
  {
    name: "mind: puzzled on success passes",
    edits: [["tests/mind/checks.ts", '"puzzled", "concerned"', '"concerned"']],
    projects: ["mind"],
  },
  {
    name: "mind: concerned on success passes",
    edits: [["tests/mind/checks.ts", '"puzzled", "concerned"', '"puzzled"']],
    projects: ["mind"],
  },
  {
    name: "mind: curious contradicts failure",
    edits: [["tests/mind/checks.ts", '["pleased"]', '["pleased", "curious"]']],
    projects: ["mind"],
  },
  {
    name: "mind: calm contradicts failure",
    edits: [["tests/mind/checks.ts", '["pleased"]', '["pleased", "calm"]']],
    projects: ["mind"],
  },
  {
    name: "mind: pleased contradicts a neutral outcome",
    edits: [["tests/mind/checks.ts", "neutral: []", 'neutral: ["pleased"]']],
    projects: ["mind"],
  },
  {
    name: "mind: a dropped feel can contradict the outcome",
    edits: [
      [
        "tests/mind/checks.ts",
        "counts.dropped[cue.status]++",
        'counts.dropped[cue.status]++; if (cue.status !== "accepted" && opposites[task.outcome].some(e=>cue.tag.includes(e))) counts.opposite++',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: empty baseline passes",
    edits: [
      [
        "tests/mind/checks.ts",
        "if (prompted.empty || baseline.empty)",
        "if (prompted.empty)",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: empty prompted reply passes",
    edits: [
      [
        "tests/mind/checks.ts",
        "if (prompted.empty || baseline.empty)",
        "if (baseline.empty)",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: the baseline keeps its tags",
    edits: [
      [
        "tests/mind/checks.ts",
        "stripped: reply.stripped.length",
        'stripped: condition === "baseline" ? raw.length : reply.stripped.length',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: length trims whitespace",
    edits: [
      [
        "tests/mind/checks.ts",
        "stripped: reply.stripped.length",
        "stripped: reply.stripped.trim().length",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: length counts code points",
    edits: [
      [
        "tests/mind/checks.ts",
        "stripped: reply.stripped.length",
        "stripped: [...reply.stripped].length",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: only the first repetition counts",
    edits: [
      [
        "tests/mind/checks.ts",
        "(row[0]![shown] + row[1]![shown]) /\n              (b[i]![0]![shown] + b[i]![1]![shown])",
        "row[0]![shown] / b[i]![0]![shown]",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: baseline repetitions reversed",
    edits: [
      [
        "tests/mind/checks.ts",
        "row[1]!.stripped / row[0]!.stripped",
        "row[0]!.stripped / row[1]!.stripped",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: the upper middle length is the median",
    edits: [["tests/mind/length.ts", "return value", "return right"]],
    projects: ["mind"],
  },
  {
    name: "mind: a ten percent length change fails",
    edits: [
      [
        "tests/mind/length.ts",
        "median >= lower && median <= upper",
        "median > lower && median < upper",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: shortened replies always pass",
    edits: [["tests/mind/length.ts", "median >= lower && ", ""]],
    projects: ["mind"],
  },
  {
    name: "mind: bootstrap changes the seed",
    edits: [["tests/mind/length.ts", "bootstrapSeed = 7", "bootstrapSeed = 8"]],
    projects: ["mind"],
  },
  {
    name: "mind: bootstrap uses one resample",
    edits: [["tests/mind/length.ts", "resamples = 10_000", "resamples = 1"]],
    projects: ["mind"],
  },
  {
    name: "mind: each resample repeats the first task",
    edits: [
      ["tests/mind/length.ts", "taskRatios[draw.value]", "taskRatios[0]"],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: the interval drops five percent from each tail",
    edits: [["tests/mind/length.ts", "medians, 0.025", "medians, 0.05"]],
    projects: ["mind"],
  },
  {
    name: "mind: upper endpoint is the maximum",
    edits: [["tests/mind/length.ts", "medians, 0.975", "medians, 1"]],
    projects: ["mind"],
  },
  {
    name: "mind: only the lower bound matters",
    edits: [
      ["tests/mind/length.ts", "low >= lower && high <= upper", "low >= lower"],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: touching the lower bound is clear shortening",
    edits: [["tests/mind/length.ts", "high < lower", "high <= lower"]],
    projects: ["mind"],
  },
  {
    name: "mind: touching the upper bound is clear lengthening",
    edits: [["tests/mind/length.ts", "low > upper", "low >= upper"]],
    projects: ["mind"],
  },
  {
    name: "mind: tags inside code go uncounted",
    edits: [["tests/mind/checks.ts", "if (cue.code)", "if (false)"]],
    projects: ["mind"],
  },
  {
    name: "mind: case variants go uncounted",
    edits: [
      [
        "tests/mind/checks.ts",
        "counts.caseVariants++",
        "counts.caseVariants += 0",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: double openings go uncounted",
    edits: [
      ["tests/mind/checks.ts", "counts.doubleOpen++", "counts.doubleOpen += 0"],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: unclosed tags go uncounted",
    edits: [
      [
        "tests/mind/checks.ts",
        "counts.dropped[cue.status]++",
        'if (cue.status !== "unclosed") counts.dropped[cue.status]++',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: word splits go unreported",
    edits: [["tests/mind/cues.ts", "segment.index < offset", "false"]],
    projects: ["mind"],
  },
  {
    name: "mind: indented code goes unreported",
    edits: [["tests/mind/cues.ts", "start === proseStart", "false"]],
    projects: ["mind"],
  },
  {
    name: "mind: midpoint rounding misses the inclusive lower bound",
    edits: [
      [
        "tests/mind/length.ts",
        "Math.abs(value - lower) <= Number.EPSILON",
        "false",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: cluster splits go unreported",
    edits: [["tests/mind/cues.ts", "cluster.index < offset", "false"]],
    projects: ["mind"],
  },
  {
    name: "mind: long closing fences stay open",
    edits: [
      [
        "tests/mind/cues.ts",
        "end[2]!.startsWith(fence.marker)",
        "end[2] === fence.marker",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: line breaks end code spans",
    edits: [["tests/mind/cues.ts", "[\\s\\S]*?", ".*?"]],
    projects: ["mind"],
  },
  {
    name: "mind: a backtick span opens a fence",
    edits: [["tests/mind/cues.ts", "(?!.*`)", ""]],
    projects: ["mind"],
  },
  {
    name: "mind: list fences disappear",
    edits: [["tests/mind/cues.ts", ".exec(content)?.[1]", ".exec(line)?.[1]"]],
    projects: ["mind"],
  },
  {
    name: "mind: an escaped backtick opens a span",
    edits: [["tests/mind/cues.ts", "(?<![\\\\`])", "(?<!`)"]],
    projects: ["mind"],
  },
  {
    name: "mind: a pair of backslashes escapes a backtick",
    edits: [["tests/mind/cues.ts", "(?:\\\\\\\\)*", ""]],
    projects: ["mind"],
  },
  {
    name: "mind: indented list fences never close",
    edits: [["tests/mind/cues.ts", "fence.indent + 3", "3"]],
    projects: ["mind"],
  },
  {
    name: "mind: deeply indented backticks close a top-level fence",
    edits: [["tests/mind/cues.ts", "fence.indent + 3", "fence.indent + 4"]],
    projects: ["mind"],
  },
  {
    name: "mind: a stale prompt passes",
    edits: [
      [
        "tests/mind/corpus.ts",
        "    conditions,",
        "    { ...conditions, promptHash },",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: the wrong model passes",
    edits: [
      [
        "tests/mind/corpus.ts",
        "    conditions,",
        "    { ...conditions, model: settings.model },",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: extra tasks pass",
    edits: [
      [
        "tests/mind/corpus.ts",
        "assert.equal(recorded.length, tasks.length)",
        "",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: task changes go unnoticed",
    edits: [["tests/mind/corpus.ts", "assert.deepEqual(task, expected)", ""]],
    projects: ["mind"],
  },
  {
    name: "mind: extra replies pass",
    edits: [
      [
        "tests/mind/corpus.ts",
        "assert.equal(replies.length, sequence.length)",
        "",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: reply order goes unchecked",
    edits: [
      [
        "tests/mind/corpus.ts",
        "assert.deepEqual(replies[j], { condition, text })",
        "",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: empty prompted text passes",
    edits: [
      [
        "tests/mind/corpus.ts",
        "&& text.trim(),",
        '&& (condition === "prompted" || text.trim()),',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: blank baseline text passes",
    edits: [
      [
        "tests/mind/corpus.ts",
        "&& text.trim(),",
        '&& (condition === "baseline" || text.trim()),',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: all tasks start with baseline",
    edits: [["tests/mind/corpus.ts", "index % 2 === 0", "true"]],
    projects: ["mind"],
  },
  {
    name: "mind: control gets the prompt",
    edits: [["tests/mind/recording.ts", 'condition === "prompted"', "true"]],
    projects: ["mind"],
  },
  {
    name: "mind: wrong model recorded",
    edits: [
      ["tests/mind/recording.ts", "response.model === settings.model", "true"],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: partial replies recorded",
    edits: [
      [
        "tests/mind/recording.ts",
        'response.stop_reason === "end_turn"',
        "true",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: nontext replies recorded",
    edits: [["tests/mind/recording.ts", 'block?.type === "text"', "true"]],
    projects: ["mind"],
  },
  {
    name: "mind: empty replies recorded",
    edits: [["tests/mind/recording.ts", "assert(text.trim(),", "assert(true,"]],
    projects: ["mind"],
  },
  {
    name: "mind: recorded whitespace lost",
    edits: [["tests/mind/recording.ts", "return text", "return text.trim()"]],
    projects: ["mind"],
  },
  {
    name: "mind: sampling is enabled",
    edits: [
      [
        "tests/mind/recording.ts",
        "...settings,",
        "...settings, temperature: 0,",
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: recorder ignores API error status",
    edits: [["tests/mind/recording.ts", "if (!response.ok)", "if (false)"]],
    projects: ["mind"],
  },
  {
    name: "emoji: every copy in a run feels",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "if (run !== grapheme) intents",
        "if (true) intents",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a tag leaves a run open",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "tags = tags.slice(passed.length)\n      run = undefined",
        "tags = tags.slice(passed.length)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: text leaves a run open",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "markdown.add(characters)\n      run = undefined",
        "markdown.add(characters)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: strip leaves two spaces",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "skipsSpace = afterSpace",
        "skipsSpace = false",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: strip takes a space after a word",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "skipsSpace = afterSpace",
        "skipsSpace = true",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: strip takes any whitespace",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        'skipsSpace && characters === " "',
        "skipsSpace && !characters.trim()",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a skipped space still counts",
    edits: [
      ["packages/agent-kit/src/emoji-reader.ts", "stripped++", "stripped += 0"],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a stripped emoji still counts",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "stripped += grapheme.length",
        "stripped += 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a feel fires before its emoji",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "offset: at - stripped, intent",
        "offset: at - grapheme.length - stripped, intent",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: tags keep their place before stripping",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "Math.min(tag.offset, shownAt) - stripped",
        "Math.min(tag.offset, shownAt)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a tag inside a stripped emoji drifts",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "passTags(at - 1, start)",
        "passTags(at - 1)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a tag waits for no held emoji",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "if (!held) passTags(at)",
        "passTags(at)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: half a character shows early",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        'halfCharacter = final ? ""',
        'halfCharacter = true ? ""',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a component matches",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "if (startsGrapheme(character.codePointAt(0)!))",
        "if (true)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: code feels",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "!intent || markdown.inCode()",
        "!intent",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: an open span ends with its line",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "span: continues ? open.span : 0",
        "span: 0",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: an open span outlives its paragraph",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "span: continues ? open.span : 0",
        "span: open.span",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a shorter fence closes a longer one",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "end?.startsWith(fence.marker)",
        "end",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: an open fence outlives its list",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "fence && kept >= fence.depth",
        "fence",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: indented code feels",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "continues ? text : { ...block, code: true, content }",
        "text",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: an indented line that goes on a paragraph is code",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "continues ? text : { ...block, code: true, content }",
        "{ ...block, code: true, content }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: an undeclared emotion is active",
    edits: [
      [
        "packages/agent-kit/src/emoji.ts",
        "if (intents.feel?.includes(emotion))",
        "if (true)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: any text is a key",
    edits: [
      ["packages/agent-kit/src/emoji.ts", "if (!isEmoji(emoji))", "if (false)"],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: an unknown emotion passes",
    edits: [
      [
        "packages/agent-kit/src/emoji.ts",
        "!isEmotion(emotion) || !isLevel(level)",
        "!isLevel(level)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: an unknown level passes",
    edits: [
      [
        "packages/agent-kit/src/emoji.ts",
        "!isEmotion(emotion) || !isLevel(level)",
        "!isEmotion(emotion)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a joiner binds after any character",
    edits: [
      [
        "packages/agent-kit/src/graphemes.ts",
        'before === "Z" && pictograph && isPictograph(kind)',
        'before === "Z" && isPictograph(kind)',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: three half flags make one",
    edits: [
      [
        "packages/agent-kit/src/graphemes.ts",
        'before === "R" && oddFlag)\n    oddFlag',
        'before === "R")\n    oddFlag',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: the reveal ignores emojiDisplay",
    edits: [
      [
        "packages/agent-kit/src/reveal.ts",
        "createIntentParser(intents, { emojiDisplay })",
        "createIntentParser(intents)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: the port ignores emojiDisplay",
    edits: [
      [
        "packages/agent-kit/src/port.ts",
        "createReveal(runtime, intents, { emojiDisplay })",
        "createReveal(runtime, intents)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: the port takes a malformed map",
    edits: [["packages/agent-kit/src/port.ts", "  activeEmoji(intents)\n", ""]],
    projects: ["unit"],
  },
  {
    name: "emoji: the prompt lists no emoji to a creature with none",
    edits: [["packages/agent-kit/src/prompt.ts", "if (emoji)", "if (true)"]],
    projects: ["unit"],
  },
  {
    name: "emoji: the prompt lets an emoji join a feel tag",
    edits: [
      [
        "packages/agent-kit/src/prompt.ts",
        ", and don't pair one with a feel tag",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a drop overtakes an intent",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        ".sort((a, b) => a.offset - b.offset)",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a matched emoji is no text to Markdown",
    edits: [
      [
        "packages/agent-kit/src/emoji-reader.ts",
        "      markdown.add(grapheme)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a line keeps its first answer past a backtick",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "/[`\\n]/.test(text)",
        "/\\n/.test(text)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a wide space indents a list",
    edits: [
      [
        "packages/agent-kit/src/markdown.ts",
        "/[^ ]/.test(rest.slice(0, inside))",
        "rest.slice(0, inside).trim()",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a Map passes for a map",
    edits: [
      [
        "packages/agent-kit/src/emoji.ts",
        'Object.prototype.toString.call(map) !== "[object Object]"',
        'typeof map !== "object" || map === null',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "emoji: a keycap joins",
    edits: [
      [
        "packages/agent-kit/src/graphemes.ts",
        "^(?:DFK|${element}(?:Z${element})*)$",
        "^(?:DFK|${element})(?:Z(?:DFK|${element}))*$",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "mind: emoji are not attempts",
    edits: [["tests/mind/cues.ts", "[...cues, ...emoji]", "[...cues]"]],
    projects: ["mind"],
  },
  {
    name: "mind: a run is one copy",
    edits: [["tests/mind/cues.ts", "    run++", "    run += 0"]],
    projects: ["mind"],
  },
  {
    name: "mind: frequency ignores emoji",
    edits: [
      ["tests/mind/checks.ts", "prompted.either * 3", "prompted.tagged * 3"],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: a kept emoji fills an empty reply",
    edits: [
      ["tests/mind/checks.ts", "!reply.stripped.trim()", "!reply.kept.trim()"],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: lengths count the emoji",
    edits: [
      [
        "tests/mind/checks.ts",
        'length: paired("stripped")',
        'length: paired("kept")',
      ],
    ],
    projects: ["mind"],
  },
  {
    name: "mind: more mapped emoji than the baseline passes",
    edits: [["tests/mind/checks.ts", "added <= 0", "true"]],
    projects: ["mind"],
  },
  {
    name: "hashes: a new channel joins the face",
    edits: [
      [
        "tests/filtered.ts",
        ".filter(([channel]) => faceChannels.has(channel))",
        "",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "hashes: the face leaves out the vertical gaze",
    edits: [["tests/filtered.ts", '  "face.gazeY",\n', ""]],
    projects: ["determinism"],
  },
  {
    name: "hashes: the face leaves out frame time",
    edits: [
      [
        "tests/filtered.ts",
        "    timeMs,\n    channels: Object",
        "    timeMs: 0,\n    channels: Object",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "hashes: a new kind of event joins the speech",
    edits: [["tests/filtered.ts", "speech.has(event.kind)", "true"]],
    projects: ["determinism"],
  },
  {
    name: "hashes: the speech leaves out cancels",
    edits: [["tests/filtered.ts", '["syllable", "cancel"]', '["syllable"]']],
    projects: ["determinism"],
  },
  {
    name: "rhythms: the state keeps none of them",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      presence,\n      rhythms,\n",
        "      presence,\n",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: the breath's stream is the blink's",
    edits: [
      [
        "packages/core/src/rhythms.ts",
        'streamSeed(seed, "breathing")',
        'streamSeed(seed, "blink")',
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "rhythms: the gaze's stream is the blink's",
    edits: [
      [
        "packages/core/src/rhythms.ts",
        'streamSeed(seed, "gaze")',
        'streamSeed(seed, "blink")',
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "rhythms: a creature's breathing options are ignored",
    edits: [
      [
        "packages/core/src/rhythms.ts",
        "{ ...breathingDefaults, ...breathing }",
        "breathingDefaults",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: a creature's blink options are ignored",
    edits: [
      [
        "packages/core/src/rhythms.ts",
        "{ ...blinkDefaults, ...blink }",
        "blinkDefaults",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: a creature's gaze options are ignored",
    edits: [
      [
        "packages/core/src/rhythms.ts",
        "{ ...gazeDefaults, ...gaze }",
        "gazeDefaults",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: breathing options are never checked",
    edits: [
      [
        "packages/core/src/rhythms.ts",
        "  checkBreathing(breathing, tickHz)\n",
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: blink options are never checked",
    edits: [
      ["packages/core/src/rhythms.ts", "  checkBlink(blink, tickHz)\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: gaze options are never checked",
    edits: [
      ["packages/core/src/rhythms.ts", "  checkGaze(gaze, tickHz)\n", ""],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: the breath reads the pleasantness",
    edits: [
      [
        "packages/core/src/rhythms.ts",
        "affect.energy,",
        "affect.pleasantness,",
      ],
    ],
    projects: ["determinism"],
  },
  {
    name: "rhythms: behaviors read the previous tick's gaze",
    edits: [
      [
        "packages/core/src/engine.ts",
        "Object.freeze({ x: eyes.x, y: eyes.y })",
        "Object.freeze({ x: state.rhythms.gaze.eyes.x, y: state.rhythms.gaze.eyes.y })",
      ],
    ],
    projects: ["unit", "determinism"],
  },
  {
    name: "rhythms: a claim on the gaze stops it",
    edits: [
      [
        "packages/core/src/engine.ts",
        "      presence,\n      rhythms,\n",
        '      presence,\n      rhythms: holders.has("face.gazeX") ? { ...rhythms, gaze: state.rhythms.gaze } : rhythms,\n',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: breathing draws a full breath always",
    edits: [
      [
        "packages/behaviors/src/breathing.ts",
        '"face.breath": breath }',
        '"face.breath": breath > 0 ? 1 : 0 }',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: blink draws the breath",
    edits: [
      [
        "packages/behaviors/src/blink.ts",
        "step: (state, { eyeOpenness })",
        "step: (state, { breath: eyeOpenness })",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: gaze draws attention's spot",
    edits: [
      [
        "packages/behaviors/src/gaze.ts",
        "step: (state, { gaze })",
        "step: (state, { attention: gaze })",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: the longest interval cuts a blink short",
    edits: [
      [
        "packages/core/src/blink.ts",
        "Math.max(shortest, Math.min(drawn + debt, ticks(maxIntervalMs)))",
        "Math.min(drawn + debt, ticks(maxIntervalMs))",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: the shortest interval leaves no open tick",
    edits: [
      [
        "packages/core/src/blink.ts",
        "ticks(closeMs) + ticks(openMs) + 1",
        "ticks(closeMs) + ticks(openMs)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: a duration may have no end",
    edits: [
      [
        "packages/core/src/time.ts",
        "if (!Number.isFinite(ms * tickHz)) {",
        "if (false) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: a duration may have no end in ticks",
    edits: [
      [
        "packages/core/src/time.ts",
        "!Number.isFinite(ms * tickHz)",
        "!Number.isFinite(ms)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: breathing's longest period may have no end",
    edits: [
      [
        "packages/core/src/breathing.ts",
        "{ minPeriodMs, maxPeriodMs, shortestPeriodMs, longestPeriodMs },\n    tickHz\n  )",
        "{ minPeriodMs, maxPeriodMs, shortestPeriodMs },\n    tickHz\n  )",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: gaze's longest wait for a dart may have no end",
    edits: [
      [
        "packages/core/src/gaze.ts",
        "      minDartIntervalMs,\n      maxDartIntervalMs,\n    },\n    tickHz",
        "      minDartIntervalMs,\n    },\n    tickHz",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: a gaze shift may never land",
    edits: [
      [
        "packages/core/src/gaze.ts",
        '      shiftMs,\n      shiftPerUnitMs,\n      // No two points in range are 3 gaze units apart.\n      "shiftMs + 3 * shiftPerUnitMs": shiftMs + 3 * shiftPerUnitMs,\n',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: the gaze shift threshold must be finite",
    edits: [
      [
        "packages/core/src/blink.ts",
        "if (!(gazeShiftThreshold > 0)) {",
        "if (!(gazeShiftThreshold > 0 && gazeShiftThreshold < Infinity)) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "hold: an end it doesn't list leaves it",
    edits: [
      [
        "packages/core/src/affect.ts",
        "type === event.type || (start && type.startsWith(kind))",
        "type === event.type",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "hold: an end that closes nothing ends one of its kind",
    edits: [
      [
        "packages/core/src/affect.ts",
        "(start && type.startsWith(kind))",
        "type.startsWith(kind)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "hold: another kind's end with its id ends it",
    edits: [
      [
        "packages/core/src/affect.ts",
        "(start && type.startsWith(kind))",
        "start",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "hold: a listed end needs an open start",
    edits: [
      [
        "packages/core/src/affect.ts",
        "type === event.type || (start && type.startsWith(kind))",
        "start && type.startsWith(kind)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "tool.ended: the tool stays open",
    edits: [
      ["packages/core/src/work.ts", '  "tool.ended": ["tool", false],\n', ""],
    ],
    projects: ["unit"],
  },
  {
    name: "tool.ended: it answers a failure",
    edits: [
      [
        "packages/core/src/work.ts",
        'event.type === "tool.succeeded" && start',
        '(event.type === "tool.succeeded" || event.type === "tool.ended") && start',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "tool.ended: the port refuses it",
    edits: [["packages/core/src/events.ts", '  "tool.ended",\n', ""]],
    projects: ["unit"],
  },
  {
    name: "tool.ended: the honesty check keeps the tool started",
    edits: [["tests/honesty/checks.ts", '        case "tool.ended":\n', ""]],
    projects: ["honesty"],
  },
  {
    name: "tool.ended: the replay has no lane for it",
    edits: [["demos/lanes.ts", '  "tool.ended",\n', ""]],
    projects: ["demo"],
  },
  {
    name: "AG-UI ignores a tool result",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        'duringRun("result")',
        'duringRun("ignore")',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI reports a returned call again",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'if (state !== "open" && !(state === "returned" && type === "tool.failed"))\n      return',
        'if (state !== "open" && state !== "returned") return',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI drops an error after its result",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'if (state !== "open" && !(state === "returned" && type === "tool.failed"))\n      return',
        'if (state !== "open") return',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI reports a retired call",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'if (state !== "open" && !(state === "returned" && type === "tool.failed"))\n      return',
        'if (state === undefined || (state === "returned" && type === "tool.ended"))\n      return',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI takes a result's agent for its call's owner",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "if (!had || (had.size > 1 && !had.has(agent))) return",
        "if (!had?.has(agent)) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI guesses between two agents with the same call id",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "if (!had || (had.size > 1 && !had.has(agent))) return",
        "if (!had) return",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI looks past the named agent's own call",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "had.has(agent) ? agent : [...had][0]",
        "had.has(undefined) ? undefined : [...had][0]",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI forgets that a retired call had an owner",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "const had = callers.get(key)",
        'const had = new Set(\n      [...(callers.get(key) ?? [])].filter(\n        (each) => tools.get(each)?.get(key) !== "retired"\n      )\n    )',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI forgets who had a call in an earlier turn",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "tools.clear()",
        "tools.clear()\n            callers.clear()",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI drops an error that names an agent without the call",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'if (state !== "open" && !(state === "returned" && type === "tool.failed"))\n      return',
        'if (state !== "open" && !(state === "returned" && type === "tool.failed"))\n      return\n    if (type === "tool.failed" && agent && agent !== owner) return',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI reopens a returned call on a repeated start",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        "if (calls.has(toolCallId)) break",
        'if (calls.has(toolCallId) && calls.get(toolCallId) !== "returned") break',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI leaves a finished child's returned calls open to an error",
    edits: [
      [
        "packages/bridge-ag-ui/src/index.ts",
        'calls?.forEach((_, key) => calls.set(key, "retired"))',
        'calls?.forEach((state, key) => {\n      if (state === "open") calls.set(key, "retired")\n    })',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "AG-UI takes the end of the arguments for a return",
    edits: [
      [
        "packages/bridge-ag-ui/src/table.ts",
        '  TOOL_CALL_RESULT: duringRun("result"),\n',
        '  TOOL_CALL_RESULT: duringRun("result"),\n  TOOL_CALL_END: duringRun("result"),\n',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: a behavior can move the gaze another one reads",
    edits: [
      [
        "packages/core/src/engine.ts",
        "const gaze = Object.freeze({ x: eyes.x, y: eyes.y })",
        "const gaze = { x: eyes.x, y: eyes.y }",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "rhythms: finite parts of a shift add up to an endless one",
    edits: [
      [
        "packages/core/src/gaze.ts",
        '"shiftMs + 3 * shiftPerUnitMs": shiftMs + 3 * shiftPerUnitMs,',
        "",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "npm: a private package goes out",
    edits: [
      ["scripts/packages.mjs", "return manifest.private ? [] : [", "return ["],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: a package points to its source",
    edits: [
      [
        "packages/playhead/package.json",
        '"default": "./dist/index.js"',
        '"default": "./src/index.ts"',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: a package needs one exact version of another",
    edits: [["packages/playhead/package.json", "workspace:^", "workspace:*"]],
    projects: ["scripts"],
  },
  {
    name: "npm: a link to another package's file passes",
    edits: [
      [
        "scripts/check-pack/markdown.mjs",
        "return !inside || !existsSync(file)",
        "return !existsSync(file)",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: a link to a file that isn't packed passes",
    edits: [
      [
        "scripts/check-pack/markdown.mjs",
        "return !inside || !existsSync(file)",
        "return !inside",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: every link starts from the package's root",
    edits: [
      [
        "scripts/check-pack/markdown.mjs",
        "resolve(dir, dirname(path), ",
        "resolve(dir, ",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: only inline links count",
    edits: [
      [
        "scripts/check-pack/markdown.mjs",
        'inline ?? reference ?? html ?? ""',
        'inline ?? ""',
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: another job can prove to npm who it is",
    edits: [
      [
        ".github/workflows/release.yml",
        "      pull-requests: write\n",
        "      pull-requests: write\n      id-token: write\n",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: publish doesn't wait for CI",
    edits: [
      [
        ".github/workflows/release.yml",
        "needs: [check, pack]",
        "needs: [pack]",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: the packed files go out without the proof",
    edits: [
      [
        ".github/workflows/release.yml",
        '      - run: pnpm check:pack --from "$RUNNER_TEMP/packed/packages"\n',
        "",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "npm: an action is pinned by its tag",
    edits: [
      [
        ".github/workflows/release.yml",
        "changesets/action/publish@8e7ff653316c02f4d48119ea3c54515d9625d65a # v2.2.0",
        "changesets/action/publish@v2.2.0",
      ],
    ],
    projects: ["scripts"],
  },
  {
    name: "breathing is not a reflex",
    edits: [["packages/behaviors/src/breathing.ts", "base: true,", ""]],
    projects: ["unit"],
  },
  {
    name: "a session.start on a wake tick keeps the gap's syllables",
    edits: [
      [
        "packages/core/src/babble.ts",
        "const inGap = skippedTicks > 0 && now",
        "const inGap = skippedTicks > 0 && !restarted && now",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a sent event is read at the tick, not when it was sent",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      pending.push(copy)",
        "      pending.push(event)",
      ],
      [
        "packages/core/src/runtime.ts",
        "          events: pending,",
        "          events: pending.map(copyOf),",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a behavior's NaN reaches the frame",
    edits: [
      [
        "packages/core/src/engine.ts",
        "if (!Number.isFinite(value)) {",
        "if (value === undefined || Math.abs(value) === Infinity) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "runtime.send rejects only an empty agent",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "if (agent !== undefined && !nonEmpty(agent)) {",
        'if (agent === "") {',
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a second interrupt before a tick undoes the first",
    edits: [
      [
        "packages/core/src/runtime.ts",
        "      interrupted = true",
        "      interrupted = !interrupted",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "the failure gate drops a do against pleasant",
    edits: [
      [
        "packages/core/src/clips.ts",
        "!(failing && clips[clip]!.toward.pleasantness > 0)",
        "!(failing && clips[clip]!.toward.pleasantness !== 0)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a clip's keys may go back in time",
    edits: [
      [
        "packages/core/src/clips.ts",
        "if (tick <= previous) {",
        "if (tick === previous) {",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "of two looks on one tick the first wins",
    edits: [
      [
        "packages/core/src/attention.ts",
        "asked = repeats ? undefined : target",
        "asked = repeats ? undefined : looks.length > 1 ? (asked ?? target) : target",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "a mute cuts a note that is about to start",
    edits: [
      [
        "packages/renderer-web-audio/src/audio-context-output.ts",
        "        stop(sound)\n      }\n      await ended(sounding)",
        "        if (sound.note.startS > context.currentTime) sound.oscillator.stop(context.currentTime)\n        else stop(sound)\n      }\n      await ended(sounding)",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "smile takes a negative gain",
    edits: [
      [
        "packages/behaviors/src/smile.ts",
        "pleasantnessGain > 0 &&",
        "pleasantnessGain !== 0 &&",
      ],
    ],
    projects: ["unit"],
  },
  {
    name: "smile takes a limit past the edge",
    edits: [
      ["packages/behaviors/src/smile.ts", "limit < edge", "limit !== edge"],
    ],
    projects: ["unit"],
  },
  {
    name: "the audio renderer plays into a closed output",
    edits: [
      [
        "packages/renderer-web-audio/src/renderer.ts",
        'output.state === "running"',
        'output.state !== "suspended"',
      ],
    ],
    projects: ["unit"],
  },
]

export { mutations }
