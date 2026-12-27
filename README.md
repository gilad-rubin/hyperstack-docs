# HyperStack docs

The documentation site of seven packages: Hypergraph, Hypster, Superposition, Hypernote, Hypercache, Hyperlimit and Hyperrules. It is built with [Blume](https://github.com/haydenbleasel/blume) from the docs in each package's own repository.

## Change a page

Edit it in the package's repository. This repository holds only what is shared:

- `docs/index.md`: the home page
- `packages.mjs`: which pages of each package are published
- `sources.lock.json`: the last commit of each package whose docs built
- `skills/hyperstack/SKILL.md`: the skill that agents install

`docs/<package>/` is generated and not committed.

## Build

Needs Node 22.19 or later.

```bash
npm ci
npm run check   # fetch the docs, build dist/, check every page and link
npm run dev     # the same docs with live reload
```

## Deploy

`.github/workflows/deploy.yml` runs every six hours, on a push to `main` and by hand. It takes a package's new docs only when the whole site still builds with them. Otherwise that package stays at its last good commit, and the run shows a warning.

Deploying needs the repository variable `DEPLOY_DOCS` set to `true`, and the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Without the variable the workflow only builds. The package repositories need no secrets.
