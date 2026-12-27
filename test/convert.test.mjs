import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { packages } from "../packages.mjs";
import { convertAll, digestPackage } from "../scripts/convert.mjs";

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
  );
  const page = files.get("hypster/01-guides/first.mdx");
  assert.match(page, /^---\ntitle: "The first page"\nsidebar:\n {2}label: "First"\n/);
  assert.match(page, /Uses \\\{braces\\\} and `\{code\}`\. See \[nested\]\(nested\.md#part\)\./);
  assert.match(page, /\n```python\nvalues = \{"a": 1\} {2}# \[x\]\(nested\.md\) \{% kept %\}\n```\n/);
  assert.match(page, /\n> \[!CAUTION\]\n> Careful\.\n$/);
  assert.equal([...files.keys()].some((file) => file.includes("releasing")), false);
});

test("the sidebar follows SUMMARY.md without the excluded page", () => {
  const { navigation } = convertAll(
    writeSources({ hypster: { "docs/SUMMARY.md": summary, "docs/01-guides/first.md": "# First\n", "docs/01-guides/nested.md": nested, "docs/contributing/releasing.md": "# Release\n" } }),
  );
  assert.deepEqual(navigation.hypster.routes, ["/hypster", "/hypster/guides/first", "/hypster/guides/nested"]);
  assert.deepEqual(navigation.hypster.sidebar.items, [
    "/hypster",
    { label: "Guides", items: [{ label: "First", root: "/hypster/guides/first", items: ["/hypster/guides/nested"] }] },
  ]);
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
  const { files } = convertAll(writeSources({ superposition: { "README.md": readme, LICENSE: "MIT", "docs/core-concepts.md": "# Core concepts\n\n## The `Gate`\n" } }));
  const page = files.get("superposition/index.md");
  assert.match(page, /\[a\]\(core-concepts\.md#the-gate\) \[b\]\(index\.md#quickstart\)/);
  assert.match(page, /\[c\]\(https:\/\/github\.com\/gilad-rubin\/superposition\/blob\/main\/LICENSE\)/);
  assert.match(page, /\[d\]\(https:\/\/github\.com\/gilad-rubin\/hypster\) \[e\]\(https:\/\/github\.com\/gilad-rubin\/superposition\/blob\/main\/CONTEXT\.md\)/);
});

test("a link to a heading that is gone opens the page and is reported", () => {
  const design = "# Design\n\n[gone](api.md#old) [kept](api.md#new-name) [explicit](api.md#E1) [self gone](#nowhere) [self kept](#why)\n\n## Why\n\n```md\n## Old\n```\n";
  const api = "# API\n\n## New name\n\n### <a id=\"E1\"></a>E_ONE\n\n```md\n## Old\n```\n";
  const { files, warnings } = convertAll(writeSources({ hypercache: { "docs/design.md": design, "docs/api.md": api } }));
  assert.match(files.get("hypercache/design.md"), /\[gone\]\(api\.md\) \[kept\]\(api\.md#new-name\) \[explicit\]\(api\.md#E1\) \[self gone\]\(design\.md\) \[self kept\]\(#why\)/);
  assert.deepEqual(warnings.map((warning) => warning.match(/#\S+(?=,)/)[0]), ["#old", "#nowhere"]);
});

test("a dead relative link or an unknown GitBook block stops the conversion", () => {
  const page = (body) => writeSources({ hyperlimit: { "README.md": `# hyperlimit\n\n${body}\n` } });
  assert.throws(() => convertAll(page("[gone](docs/gone.md)")), /does not exist/);
  assert.throws(() => convertAll(page('{% swagger src="x" %}')), /unhandled GitBook block/);
});

test("a package's digest changes only with its own listed docs", () => {
  const digest = (overrides) => digestPackage(convertAll(writeSources(overrides)), "hypercache");
  const before = digest({});
  assert.equal(digest({ hypercache: { "docs/README.md": "# Unlisted\n" }, hypster: { "docs/README.md": "# Other\n" } }), before);
  assert.notEqual(digest({ hypercache: { "docs/design.md": "# Design\n\nChanged.\n" } }), before);
});
