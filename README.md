# HyperStack docs

Eight documentation sites: one for each of Hypergraph, Hypster, Superposition, Hypernote, Hypercache, Hyperlimit and Hyperrules, and a hub at `hyperstack.giladrubin.com` that links to them. [Blume](https://github.com/haydenbleasel/blume) builds each package's site from the docs in that package's own repository.

## Change a page

Edit it in the package's repository. This repository holds only what is shared:

- `sites/<name>/`: one site's Cloudflare Worker and domain (`wrangler.jsonc`)
- `sites/hyperstack/docs/index.md`: the hub's page
- `site-config.mjs` and `theme.css`: the settings and look of all eight sites
- `components/`: the "Copy as Markdown" button beside each title, and the "On this page" outline with short function names
- `code-theme.mjs` and `diagrams.mjs`: the colors of code, and the line height and width that keep text trees joined
- `fonts/`: Inter for text, IBM Plex Mono for code and a few JetBrains Mono symbols that Plex lacks, served from the site itself, with their licenses
- `packages.mjs`: which pages of each package are published
- `sources.lock.json`: the last commit of each package whose docs built
- `skills/hyperstack/SKILL.md`: the skill that agents install, published on every site

`sites/<package>/docs/` is generated and not committed.

## Draw a diagram

Write a `mermaid` fence in the package's docs. Blume draws it with [Pele](https://pele.run) in the reader's browser, and GitHub and the `.md` pages keep the source. `theme.css` sets its colors for light and dark, so leave out `style`, `classDef` and colors. Start with `flowchart LR` when the steps fit one line, since Pele turns it vertical on a phone, and with `flowchart TB` when they don't. The check warns about a box drawn in text.

## Build

Needs Node 22.19 or later.

```bash
npm ci
npm run check                            # fetch the docs, build and check all eight sites
npm run check -- hypergraph,hyperlimit   # only these
npm run check:diagrams                   # after a check: every diagram in Chromium and WebKit
cd sites/hypergraph && npx blume dev     # one site with live reload, after a check or `npm run sync`
```

The check follows every link, including those from one site to another. It also fails on font CSS that browsers drop or that turns off optical sizing. It fails too when a `mermaid` fence is not drawn or Pele cannot read it. The build rewrites Blume's `400..700` weight ranges to the `400 700` that browsers read.

## Deploy

`.github/workflows/deploy.yml` runs every six hours, on a push to `main` and by hand. It takes a package's new docs only when they build. Otherwise that package stays at its last good commit, and the run shows a warning.

- **First time:** run the workflow by hand and name the sites, such as `hyperstack,hypergraph`, or enter `all`. A site that was never deployed goes live only this way. Left blank, it deploys only changed live sites.
- **After that:** a run deploys only the live sites whose docs or settings changed since their last deploy. The tag `deployed/<name>` marks what is live.

Deploying needs the repository variable `DEPLOY_DOCS` set to `true`, and the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Without the variable the workflow only builds. The package repositories need no secrets.
