# Releasing

[Changesets](https://github.com/changesets/changesets) versions the packages together. CI publishes them, never a person's machine. The experimental Web Audio renderer stays private and [outside the release](../.changeset/config.json).

## In a pull request

Add a changeset when the change reaches users of a package:

```bash
pnpm changeset
```

Pick the packages and the bump, and write one line a user would understand. Start a breaking change with "Breaking:". Tooling, tests and repo docs need none.

## What 0.x promises

A minor version may break. A patch never does, and it keeps the same frames and events for the same seed and inputs. A change to a creature's timeline is at least a minor.

## What goes to npm

Every package without `private` in its `package.json`, under `@openpet/`. [packages.test.ts](../scripts/test/packages.test.ts) holds the list, so none goes out by accident. A new package starts private, and a maintainer decides when it goes out.

- **Source here, build on npm.** Tests, demos and scripts run `src`, with no build step. Only the packed `package.json` points to the build, through `publishConfig`.
- **The build** is plain `tsc`, with no bundler. `pnpm build` writes it into each package's `dist`, as ES modules and types.
- **One package needs another** through `workspace:^`, which any patch of the same minor fits.
- **Emoji** stay in `@openpet/agent-kit`, with no import path of their own.
- **The builder skill** ships in `@openpet/core`.

[`pnpm check:pack`](../tests/README.md#packed-packages) proves that the packed files work outside this repo.

## Cutting a release

[release.yml](../.github/workflows/release.yml) runs on every push to main.

1. **While changesets are pending,** it opens the pull request `chore: version packages`, or updates it. That pull request bumps the versions and writes the changelogs. GitHub starts no CI on it, because a workflow opened it.
2. **Merging it is a maintainer's approval to publish.** The workflow then runs the whole CI, packs the packages, proves those files, publishes the same ones and tags each package.

If publishing stops halfway, run the failed job again. It takes the same files and skips what npm already has.

## The first release

Nothing is on npm yet. npm only trusts a workflow for a package that exists, so 0.1.0 takes another way in, once: CI stages it with a token that can't publish, and a maintainer approves it on npm. A package that goes public later will need the same.

A maintainer sets this up before the first version pull request merges:

1. On GitHub, under **Settings > Actions > General**, allow GitHub Actions to create and approve pull requests.
2. Make the repo public. A private one has no protected environments on a free plan.
3. Under **Settings > Environments**, create `npm` and limit its deployment branches to `main`. Without the limit, a changed `release.yml` on any branch could publish.
4. On npm, create a granular access token for the `@openpet` scope with the permission **Read and write (stage only)**. Let it expire after 7 days, and don't let it bypass two-factor authentication.
5. Save it as the secret `NPM_STAGE_TOKEN` of the `npm` environment, not of the repo.

Then, in this order:

1. Merge `chore: version packages`. CI stages the packages, and npm shows a public `0.0.0-stage` placeholder for each name.
2. Approve them on npm, under **Staged Packages**, `@openpet/contract` first. Merge nothing else until it's done.
3. Delete the token on npm and the secret on GitHub.
4. Merge the pull request that ends this path. It removes `stagedPublishing` from the [Changesets config](../.changeset/config.json), `registry-url` and `NODE_AUTH_TOKEN` from `release.yml`, and this section. It also updates Status, Install and Packages in the [README](../README.md) to say that openpet is on npm. Its changeset makes 0.1.1.
5. Tell npm to trust the workflow, with npm 11.15 or later. It asks for two-factor authentication:

   ```bash
   for name in contract core playhead behaviors agent-kit bridge-ag-ui host-web renderer-canvas renderer-css; do
     npm trust github "@openpet/$name" --file release.yml --repo victorbillaud/openpet --env npm --allow-publish --yes
   done
   ```

6. Merge the version pull request of 0.1.1 within two days, or npm drops that trust. From then on, CI publishes with no stored token.
7. On npm, in each package's settings, require two-factor authentication and disallow tokens.
