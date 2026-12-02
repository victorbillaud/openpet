# Changesets

A changeset is a Markdown file in this folder. It names the packages a change releases and the bump for each: patch, minor or major. Add one with `pnpm changeset` in any pull request that changes what users of a package get. Tooling, tests and docs inside the repo need none.

Every `@openpet/*` package releases together at one version. See [contributing/releasing.md](../contributing/releasing.md).
