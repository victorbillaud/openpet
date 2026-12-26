# Releasing

[Changesets](https://github.com/changesets/changesets) versions the release packages together. The experimental Web Audio renderer stays private and [outside the release](../.changeset/config.json).

## In a pull request

Add a changeset when the change reaches users of a package:

```bash
pnpm changeset
```

Pick the packages and the bump, and write one line a user would understand. Start a breaking change with "Breaking:". Tooling, tests and repo docs need none.

## What 0.x promises

A minor version may break. A patch never does.

## Cutting a version

```bash
pnpm changeset version
```

This consumes the changesets, bumps the release packages to the new version and writes their changelogs. Commit the result as `chore: version packages`.

## Publishing

Nothing is on npm yet. This is the plan for 0.1, and the repo becomes public with it.

- **Public packages:** `contract`, `core`, `behaviors`, `agent-kit`, `bridge-ag-ui`, `host-web`, `playhead`, `renderer-canvas` and `renderer-css`, under `@openpet/`.
- **Private packages:** `host-terminal`, `renderer-text-face`, `testing` and `renderer-web-audio` keep `private: true`.
- **Build:** plain `tsc` turns `src` into JavaScript and types, with no bundler.
- **Source here, build on npm:** tests, demos and scripts run `src` with no build step. Only the packed `package.json` points to the build.
- **Proof:** CI packs every public package, installs the packed files in an empty app outside the workspace, checks its types and runs a creature.
- **Releases:** CI always publishes, never a person's machine, through npm trusted publishing with no stored token. Merging the version pull request is a maintainer's approval to publish.
- **First release:** CI stages 0.1.0 with a short-lived token that can only stage, and a maintainer approves it on npm. Trusted publishing takes over from 0.1.1, and the token is deleted.
- **Emoji** stay in `@openpet/agent-kit`, with no import path of their own.
- **The builder skill** ships in `@openpet/core`.
