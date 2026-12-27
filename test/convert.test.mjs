import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { packages, parseSiteNames, siteNames } from "../packages.mjs";
import { convertAll, sitesWithNewDocs } from "../scripts/convert.mjs";
import { mermaidProblems } from "../scripts/mermaid.mjs";

function writeSources(overrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "convert-"));
  const sources = {};
  for (const { name, overview, summary, pages = [] } of packages) {
    const files = {
      [overview]: `# ${name}\n\nIntro.\n`,
      ...(summary && { [summary]: "# Summary\n\n* [Welcome](README.md)\n" }),
      ...Object.fromEntries(pages.map(({ file }) => [file, `# ${file}\n\nBody.\n`])),
      ...overrides[name],
    };
    sources[name] = path.join(root, name);
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(sources[name], file)), { recursive: true });
      fs.writeFileSync(path.join(sources[name], file), text);
    }
  }
  return sources;
}

const summary = "# Summary\n\n* [Welcome](README.md)\n\n## Guides\n\n* [First](01-guides/first.md)\n  * [Nested](01-guides/nested.md)\n\n## Contributing\n\n* [Release](contributing/releasing.md)\n";
const nested = "# Nested\n\nText.\n\n## Part\n\nText.\n";

test("GitBook blocks become Blume Markdown and code stays as written", () => {
  const first = [
    "# The `first` page",
    "",
    "Uses {braces} and `{code}`. See [nested](nested.md#part).",
    "",
    '{% code overflow="wrap" %}',
    "```python",
    'values = {"a": 1}  # [x](nested.md) {% kept %}',
    "```",
    "{% endcode %}",
    "",
    '{% hint style="danger" %}',
    "Careful.",
    "{% endhint %}",
  ].join("\n");
  const { files } = convertAll(
    writeSources({ hypster: { "docs/SUMMARY.md": summary, "docs/01-guides/first.md": first, "docs/01-guides/nested.md": nested, "docs/contributing/releasing.md": "# Release\n" } }),
  ).sites.hypster;
  const page = files.get("01-guides/first.mdx");
  assert.match(page, /^---\ntitle: "The first page"\nsidebar:\n {2}label: "First"\n/);
  assert.match(page, /Uses \\\{braces\\\} and `\{code\}`\. See \[nested\]\(nested\.md#part\)\./);
  assert.match(page, /\n```python\nvalues = \{"a": 1\} {2}# \[x\]\(nested\.md\) \{% kept %\}\n```\n/);
  assert.match(page, /\n> \[!CAUTION\]\n> Careful\.\n$/);
  assert.equal([...files.keys()].some((file) => file.includes("releasing")), false);
});

test("the sidebar follows SUMMARY.md without the excluded page", () => {
  const { routes, sidebar } = convertAll(
    writeSources({ hypster: { "docs/SUMMARY.md": summary, "docs/01-guides/first.md": "# First\n", "docs/01-guides/nested.md": nested, "docs/contributing/releasing.md": "# Release\n" } }),
  ).sites.hypster;
  assert.deepEqual(routes, ["/", "/guides/first", "/guides/nested"]);
  assert.deepEqual(sidebar, ["/", { label: "Guides", items: [{ label: "First", root: "/guides/first", items: ["/guides/nested"] }] }]);
});

test("GitHub and relative links go to site pages when the page is listed, else to GitHub", () => {
  const readme = [
    "# superposition",
    "",
    "## Quickstart",
    "",
    "[a](https://github.com/gilad-rubin/superposition/blob/main/docs/core-concepts.md#the-gate) [b](https://github.com/gilad-rubin/superposition#quickstart)",
    "[c](LICENSE) [d](https://github.com/gilad-rubin/hypster) [e](https://github.com/gilad-rubin/superposition/blob/main/CONTEXT.md)",
  ].join("\n");
  const { sites } = convertAll(writeSources({ superposition: { "README.md": readme, LICENSE: "MIT", "docs/core-concepts.md": "# Core concepts\n\n## The `Gate`\n" } }));
  const page = sites.superposition.files.get("index.md");
  assert.match(page, /\[a\]\(core-concepts\.md#the-gate\) \[b\]\(index\.md#quickstart\)/);
  assert.match(page, /\[c\]\(https:\/\/github\.com\/gilad-rubin\/superposition\/blob\/main\/LICENSE\)/);
  assert.match(page, /\[d\]\(https:\/\/github\.com\/gilad-rubin\/hypster\) \[e\]\(https:\/\/github\.com\/gilad-rubin\/superposition\/blob\/main\/CONTEXT\.md\)/);
});

test("a link to a heading that is gone opens the page and is reported", () => {
  const design = "# Design\n\n[gone](api.md#old) [kept](api.md#new-name) [explicit](api.md#E1) [self gone](#nowhere) [self kept](#why)\n\n## Why\n\n```md\n## Old\n```\n";
  const api = "# API\n\n## New name\n\n### <a id=\"E1\"></a>E_ONE\n\n```md\n## Old\n```\n";
  const { sites, warnings } = convertAll(writeSources({ hypercache: { "docs/design.md": design, "docs/api.md": api } }));
  assert.match(sites.hypercache.files.get("design.md"), /\[gone\]\(api\.md\) \[kept\]\(api\.md#new-name\) \[explicit\]\(api\.md#E1\) \[self gone\]\(design\.md\) \[self kept\]\(#why\)/);
  assert.deepEqual(warnings.map((warning) => warning.match(/#\S+(?=,)/)[0]), ["#old", "#nowhere"]);
});

test("a dead relative link or an unknown GitBook block stops the conversion", () => {
  const page = (body) => writeSources({ hyperlimit: { "README.md": `# hyperlimit\n\n${body}\n` } });
  assert.throws(() => convertAll(page("[gone](docs/gone.md)")), /does not exist/);
  assert.throws(() => convertAll(page('{% swagger src="x" %}')), /unhandled GitBook block/);
});

test("a link to another package's page is a full address on that package's site", () => {
  const readme = [
    "# hyperlimit",
    "",
    "[page](https://github.com/gilad-rubin/hypercache/blob/main/docs/api.md#stores) [overview](https://github.com/gilad-rubin/hypercache/blob/main/README.md)",
    "[gone](https://github.com/gilad-rubin/hypercache/blob/main/docs/api.md#old)",
  ].join("\n");
  const { sites, warnings } = convertAll(writeSources({ hyperlimit: { "README.md": readme }, hypercache: { "docs/api.md": "# API\n\n## Stores\n" } }));
  const page = sites.hyperlimit.files.get("index.md");
  assert.match(page, /\[page\]\(https:\/\/hypercache\.giladrubin\.com\/api#stores\) \[overview\]\(https:\/\/hypercache\.giladrubin\.com\/\)/);
  assert.match(page, /\[gone\]\(https:\/\/hypercache\.giladrubin\.com\/api\)/);
  assert.equal(warnings.length, 1);
});

const diagram = "```mermaid\nflowchart LR\n    a[\"load {x}\"] --> b{{\"is < 3?\"}}\n```";
const convertReadme = (body) => convertAll(writeSources({ hyperlimit: { "README.md": `# hyperlimit\n\n${body}\n` } }));

test("a page with a mermaid fence becomes MDX, with the diagram as written and its prose safe for MDX", () => {
  const prose = "Keep {limit} < 3 and <= 4, `{x} < y`, and see <https://example.com/a>.\n<https://example.com/b> too, <b>bold</b>.";
  const { files } = convertReadme(`${prose}\n\n${diagram}`).sites.hyperlimit;
  const page = files.get("index.mdx");
  assert.equal(files.has("index.md"), false);
  assert.ok(page.includes(diagram));
  assert.ok(page.includes("Keep \\{limit\\} \\< 3 and \\<= 4, `{x} < y`, and see [https://example.com/a](https://example.com/a)."));
  assert.ok(page.includes("[https://example.com/b](https://example.com/b) too, <b>bold</b>."));
});

test("a page that only shows mermaid source inside another fence stays Markdown", () => {
  const { files } = convertReadme(`Uses {braces}.\n\n\`\`\`\`md\n${diagram}\n\`\`\`\``).sites.hyperlimit;
  assert.match(files.get("index.md"), /Uses \{braces\}\./);
});

test("a box drawn in text is reported, and a tree or a table is not", () => {
  const warned = (body) => convertReadme(`\`\`\`text\n${body}\n\`\`\``).warnings;
  assert.match(warned("┌────┐\n│ a  │\n└────┘")[0], /hyperlimit\/README\.md draws boxes in text/);
  assert.deepEqual(warned("app\n├── a\n└── b"), []);
});

test("the audit refuses a fence that is not a diagram, and a diagram Pele cannot draw", () => {
  const source = "flowchart LR\n  a --> b";
  assert.deepEqual(mermaidProblems(`\`\`\`mermaid\n${source}\n\`\`\``, [source]), []);
  assert.deepEqual(mermaidProblems(`\`\`\`mermaid\n${source}\n\`\`\``, []), ["1 mermaid fences but 0 diagrams"]);
  assert.match(mermaidProblems("```mermaid\n```", ["flowchart LR\n  a[ --> b"])[0], /^Pele cannot draw "flowchart LR…"/);
});

test("only the sites whose published docs changed are rebuilt", () => {
  const link = { "README.md": "# hyperlimit\n\n[api](https://github.com/gilad-rubin/hypercache/blob/main/docs/api.md#stores)\n" };
  const convert = (hypercache, hyperlimit = {}) => convertAll(writeSources({ hypercache, hyperlimit }));
  assert.deepEqual(sitesWithNewDocs(convert({}), convert({ "docs/README.md": "# Unlisted\n" })), []);
  assert.deepEqual(sitesWithNewDocs(convert({}), convert({ "docs/design.md": "# Design\n\nChanged.\n" })), ["hypercache"]);
  assert.deepEqual(sitesWithNewDocs(convert({ "docs/api.md": "# API\n\n## Stores\n" }, link), convert({ "docs/api.md": "# API\n" }, link)), ["hypercache", "hyperlimit"]);
});

test("each site has its own Worker and domain, and an unknown site name is refused", () => {
  const workers = siteNames.map((name) => JSON.parse(fs.readFileSync(new URL(`../sites/${name}/wrangler.jsonc`, import.meta.url), "utf8")));
  assert.deepEqual(workers.map(({ name }) => name), siteNames.map((name) => `${name}-docs`));
  assert.deepEqual(workers.map(({ routes }) => routes), siteNames.map((name) => [{ pattern: `${name}.giladrubin.com`, custom_domain: true }]));
  assert.equal(workers.some(({ main, workers_dev }) => main || workers_dev), false);
  assert.deepEqual(parseSiteNames("hyperstack, hypergraph"), ["hyperstack", "hypergraph"]);
  assert.throws(() => parseSiteNames("hyperstack,docs"), /unknown sites: docs/);
});
