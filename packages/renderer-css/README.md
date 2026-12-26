# @openpet/renderer-css

Writes an openpet creature on an HTML or SVG element, as CSS variables and one attribute, so plain CSS animates any art: a logo, a drawing with parts, an orb, a button.

**Layer:** Renderers. See [contributing/architecture.md](https://github.com/victorbillaud/openpet/blob/main/contributing/architecture.md).

It imports `@openpet/contract` and [`@openpet/playhead`](https://github.com/victorbillaud/openpet/blob/main/packages/playhead/README.md), and nothing else of openpet.

## What exists

`createCssRenderer({ element })` writes on the element you give it, with the timing of `createPlayhead`:

- **The channels,** each on a variable: `--openpet-` plus its id in kebab-case, such as `--openpet-reflex-breath`. It always writes the [shared channels](https://github.com/victorbillaud/openpet/blob/main/packages/contract/src/channels.ts). To write a creature's own, pass their metadata as `channels`, as for the playhead: `face.eyeOpenness` goes on `--openpet-face-eye-openness`. A value keeps its channel's range. Two channels that would share a variable throw at creation, and so does one that would take a variable of the clip.
- **The clip that shows,** on three variables: `--openpet-clip` is `openpet-` plus its name, `--openpet-clip-progress` runs from 0 to 1 over its length, and `--openpet-clip-size` is 1 as authored. When none shows, they are `none`, 0 and 1.
- **The agent's state,** on the attribute `data-openpet-agent`: `waiting`, `speaking`, `working`, `thinking` or `none`.

The variables inherit, so any part inside the element reads them. The renderer moves nothing itself: your CSS does. Never show `--openpet-agent-*` or `--openpet-affect-*` as a number, a bar or a gauge, and never name an emotion from `--openpet-affect-*`. It rounds each value to 4 decimals and writes only what the element doesn't hold yet. So when a page replaces the whole `style`, for example by patching its HTML, the next draw puts the creature back. Put a style that you rewrite at every frame on a wrapper: on the element, it can hide the creature. And leave `data-openpet-agent` in place, since each time it goes, the sway can start over.

**One renderer per element.** To swap creatures, stop the first renderer before you create the next. Two at once write over each other, and the first creature can stay after both stop.

**When you remove the element, call `stop()`.** It only takes the renderer's names away: each variable, and `data-openpet-agent`, gets back the value it had before the first draw, or is removed. What the page wrote under those names during the run is lost, unless it writes them again each time `stop()` changes the element. A variable that the page writes inside the first draw, before the renderer reads it, stays too. Everything else in the `style` stays, with the changes the page made, so the element looks as it did, plus those changes. If it had no `style` and nothing is left in it, the attribute goes too.

**The text of the `style` can change, and `stop()` doesn't put it back.** Once any script writes to a `style`, the browser spells all of its text in its own way: other spaces, another order, without the lines it doesn't know. The style itself still shows the same, but anything that uses its text can differ:

- **A rule that looks for some of it,** such as `img[style*="float:left"]`, can stop matching at the first draw, and it still doesn't match after `stop()`. That shows on the screen.
- **A text you save and write back** has the browser's spelling, and leaves out what a copy does, below. Saved during the run and written back after `stop()`, it also brings the creature's values back.
- **A copy of the HTML** keeps the creature's values, unless you make it after `stop()`. Even then, the text can leave out a shorthand with a variable that you replaced in part, such as `margin: var(--gap); margin-left: 1px`, and in Chrome an `!important` style before an `all`. A clone can lose that shorthand too, in Safari and sometimes in Chrome.

An empty `style=""` can stay if the page removes its own `style` during the run, and nothing shows.

A value of yours under one of the renderer's names can come back changed in rare cases, and that can show on the screen. In Chrome, it ends in a backslash, or it stands before an `all` and the page calls `stop()` while the first draw reads it. In Firefox, it ends in a backslash and a space.

Importing the package touches no page. A fake `element` works in Node if it has the methods its type names, and if its `style` lists the names it holds, by index and `length`, as a browser's does. Without that list, `stop()` leaves the variables on it. The clock and the frame callback default to the browser's and can be injected for tests. Everything here is experimental. See [src/](https://github.com/victorbillaud/openpet/tree/main/packages/renderer-css/src).

**Never:** Setting a visual property, combining channels, or knowing the art it writes on.

## Start from the starter

Copy [examples/starter/](https://github.com/victorbillaud/openpet/tree/main/examples/starter): a creature, and a stylesheet that draws its breath, the agent's state and three reactions on any element. The [builder skill](https://github.com/victorbillaud/openpet/blob/main/packages/core/skills/openpet/SKILL.md#show-the-creature-with-css) shows how to move a part of a drawing, write a reaction and test it.

- **Load `starter.css` before every other stylesheet,** Tailwind included. It sits in a cascade layer named `openpet`, so any rule you write then wins over it, in a layer or not.
- **A reaction is the one exception.** It adds to your own `transform`. `transform: none` doesn't stop it, and `animation: none` does.
- **A reaction adds its fade or its color too,** so the fade doesn't show and the color comes out wrong. Give them a keyframe of their own, at another percentage, with `animation-composition: replace`.
- **`transition: all` on the element damps the breath.** Name the properties you want to ease.
- **Put your own `animation` on a wrapper or on a part.** On the element itself, it stops the sway and the reactions.
- **Browsers.** By MDN's compatibility data, the breath, waiting and the reactions need Chrome 118, Firefox 115 or Safari 16. The sway of an agent at work moves smoothly from Firefox 128 and Safari 16.4 on, and jumps from side to side before them. Only current Chrome and Firefox were tried.
- **In the `<style>` of an inline SVG,** paste the starter as it is. Some bundlers and minifiers, such as esbuild, undo its escape: then the creature stays still, or its sway jumps.
- **In a shadow root,** load the starter in the page too, or the sway jumps: a browser ignores `@property` there.
- **An element you turn or scale yourself** jumps at the first draw, because the starter puts its pivot at its foot. Set your own `transform-origin`. For an SVG part with a `transform` attribute, hand the renderer a `<g>` around it.
- **A drawing that fills its `<svg>`** is cut when it rises or sways. Hand the renderer the `<svg>` itself, or set `overflow: visible` on it.
- **An inline element,** such as `<span>` or `<a>`, ignores transforms. Give it `display: inline-block`. A `<tspan>` always ignores them: use its `<text>`.
