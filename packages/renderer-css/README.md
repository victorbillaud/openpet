# @openpet/renderer-css

Writes an openpet creature on an HTML or SVG element, as CSS variables and one attribute, so plain CSS animates any art: a logo, a drawing with parts, an orb, a button.

**Layer:** Renderers. See [contributing/architecture.md](../../contributing/architecture.md).

It imports `@openpet/contract` and [`@openpet/playhead`](../playhead/README.md), and nothing else of openpet.

## What exists

`createCssRenderer({ element })` writes on the element you give it, with the timing of `createPlayhead`:

- **The channels,** each on a variable: `--openpet-` plus its id in kebab-case, such as `--openpet-reflex-breath`. It always writes the [shared channels](../contract/src/channels.ts). To write a creature's own, pass their metadata as `channels`, as for the playhead: `face.eyeOpenness` goes on `--openpet-face-eye-openness`. A value keeps its channel's range. Two channels that would share a variable throw at creation, and so does one that would take a variable of the clip.
- **The clip that shows,** on three variables: `--openpet-clip` is `openpet-` plus its name, `--openpet-clip-progress` runs from 0 to 1 over its length, and `--openpet-clip-size` is 1 as authored. When none shows, they are `none`, 0 and 1.
- **The agent's state,** on the attribute `data-openpet-agent`: `waiting`, `speaking`, `working`, `thinking` or `none`.

The variables inherit, so any part inside the element reads them. The renderer moves nothing itself: your CSS does. It rounds each value to 4 decimals and writes it only when it changes.

**When you remove the element, call `stop()`.** The element gets back the style and the attribute it had before the first draw. If the page changed the element's style meanwhile, the page's changes stay and only the variables go back.

Importing the package touches no page, and `element` needs only the few methods its type names, so a fake one works in Node. The clock and the frame callback default to the browser's and can be injected for tests. Everything here is experimental. See [src/](src/).

**Never:** Setting a visual property, combining channels, or knowing the art it writes on.
