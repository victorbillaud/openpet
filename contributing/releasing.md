# Releasing

[Changesets](https://github.com/changesets/changesets) versions the release packages together. The experimental Web Audio renderer stays private and [outside the release](../.changeset/config.json).

## In a pull request

Add a changeset when the change reaches users of a package:

```bash
pnpm changeset
```

Pick the packages and the bump, and write one line a user would understand. Tooling, tests and repo docs need none.

## Cutting a version

```bash
pnpm changeset version
```

This consumes the changesets, bumps the release packages to the new version and writes their changelogs. Commit the result as `chore: version packages`.

## Publishing

Not set up. The packages are `private` until the build is settled (see [Not settled yet](architecture.md#not-settled-yet)). Publishing will need explicit approval from a maintainer.
