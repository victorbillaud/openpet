# Tuft

<p>
  <img src="assets/portraits/listen.svg" alt="One tuft lifts toward a sound" width="130">
  <img src="assets/portraits/search.svg" alt="Tuft tips sideways to look again" width="130">
  <img src="assets/portraits/catch.svg" alt="A star lands on the right tuft" width="130">
  <img src="assets/portraits/sleep.svg" alt="Both tufts fold away" width="130">
  <img src="assets/portraits/peek.svg" alt="One tuft and one eye pop back up" width="130">
</p>

The best moment in the first sketch was a snag. One eye narrowed and the head tipped sideways. We wanted to know what the creature had noticed.

We dropped the feet and shading and tried three silhouettes. Cat felt familiar. Bot could get by with eyes alone. Tuft had two locks of hair that could move like ears.

Then we gave them something to notice. In the desk study, a search for `mooon` makes the drawing of the moon disappear. Cat pauses, blinks and looks back at the search box. Try **Swap reactions**. That's how Tuft got [Cat's double take](src/cat.js).

The smile took longer. Closing both eyes made the joy obvious, but we lost sight of what Tuft was looking at. Try **Eyes only** in the smile study. With **Small arc**, the lower lids lift just enough to smile while the eyes stay open.

## A scene for the landing page

Let the star slip behind Tuft. Give the visitor time to notice the double take. Let them turn Tuft around to find it. When it lands on the hair, cut from 3D to the same pose in flat art. End in the terminal, where one eye opens to check if the star came back.

Watch the [film](assets/tuft.mp4) or switch views mid-gesture in the studio. The [flat drawing](src/flat.js), [3D model](src/geometry.js) and [ASCII art](src/ascii.js) share an [authored scene](src/scene.js). It runs independently of the OpenPet SDK.

## Use the artwork

The [portraits](assets/portraits/) pair each flat SVG with a transparent 3D PNG and a plain text drawing. The [small mark](assets/mark.svg) works as a favicon. The [animated model](assets/tuft.glb) uses the viewer's lights. The [WebGL shader](src/webgl.js) adds the fuzzy coat and ground shadow in the studio.

From the repo root, build a portable folder and try the terminal version.

```sh
pnpm install --frozen-lockfile
node design/tuft/build.mjs
node design/tuft/dist/tuft.cjs --small
```

Press **Q** to quit. Open `design/tuft/dist/index.html` in a browser. Choose **All three** to compare poses or **Studies** to start with the first sketch. The folder works offline.

For the flat animation, copy `figure.html` and `figure.js` from that folder beside your page. [The example](web/figure.js) plays once when it comes into view. It holds the catch pose if the visitor prefers reduced motion.

```html
<iframe
  src="figure.html"
  title="Tuft plays hide-and-seek"
  width="373"
  height="296"
  style="border: 0; max-width: 100%"
></iframe>
```
