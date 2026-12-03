---
"@openpet/contract": minor
"@openpet/core": minor
"@openpet/behaviors": minor
"@openpet/renderer-text-face": minor
"@openpet/renderer-canvas": minor
"@openpet/host-web": minor
---

Breaking: the behaviors' channels move from `body.*` to the face profile's `face.*`, and channel metadata now requires an interpolation. A channel outside a body profile must sit under `body.*`. Adds the face profile, renderer capabilities, the canvas renderer and the web host.
