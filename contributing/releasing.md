# Releasing

[Changesets](https://github.com/changesets/changesets) versions the packages together. CI publishes them, never a person's machine, and stores no npm token: npm trusts `release.yml`. The experimental Web Audio renderer stays private and [outside the release](../.changeset/config.json).

## In a pull request

Add a changeset when the change reaches users of a package:

```bash
pnpm changeset
```

Pick the packages and the bump, and write one line a user would understand. Start a breaking change with "Breaking:". Tooling, tests and repo docs need none.

## What 0.x promises

A minor version may break. A patch never does, and it keeps the same frames and events for the same seed and inputs. A change to a creature's timeline is at least a minor.

## What goes to npm

Every package without `private` in its `package.json`, under `@openpet/`. [packages.test.ts](../scripts/test/packages.test.ts) holds the list, so none goes out by accident. A new package starts private, and a maintainer decides when it goes out. npm trusts a workflow only for a package that exists, so its first version takes [the path 0.1.0 took](https://github.com/victorbillaud/openpet/blob/326a44fcee3ab4ec037b6fd9a2f92d89d4c0ea69/contributing/releasing.md#the-first-release).

- **Source here, build on npm.** Tests, demos and scripts run `src`, with no build step. Only the packed `package.json` points to the build, through `publishConfig`.
- **The build** is plain `tsc`, with no bundler. `pnpm build` writes it into each package's `dist`, as ES modules and types.
- **One package needs another** through `workspace:^`, which any patch of the same minor fits.
- **Emoji** stay in `@openpet/agent-kit`, with no import path of their own.
- **The builder skill** ships in `@openpet/core`.

[`pnpm check:pack`](../tests/README.md#packed-packages) proves that the packed files work outside this repo.

## Cutting a release

[release.yml](../.github/workflows/release.yml) runs on every push to main.

1. **While changesets are pending,** it opens the pull request `chore: version packages`, or updates it. That pull request bumps the versions and writes the changelogs. Its CI waits until a maintainer approves the run on the pull request, because a workflow opened it.
2. **Merging it is a maintainer's approval to publish.** The workflow then runs the whole CI, packs the packages, proves those files, publishes the same ones and tags each package.

If publishing stops halfway, run the failed job again. It takes the same files and skips what npm already has.
