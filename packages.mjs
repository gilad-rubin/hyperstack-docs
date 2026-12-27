export const owner = "gilad-rubin";

export const hub = {
  name: "hyperstack",
  label: "HyperStack",
  description: "Seven Python packages for building, running and approving AI workflows.",
};

export const packages = [
  {
    name: "hypergraph",
    label: "Hypergraph",
    group: "Build",
    branch: "master",
    description: "Connect plain Python functions into pipelines, agent loops and workflows that pause for a person.",
    summary: "docs/SUMMARY.md",
    overview: "docs/README.md",
    exclude: [],
    omitSections: [],
  },
  {
    name: "hypster",
    label: "Hypster",
    group: "Build",
    branch: "master",
    description: "Define swappable, nested configurations as Python functions, then explore, replay or optimize them.",
    summary: "docs/SUMMARY.md",
    overview: "docs/README.md",
    exclude: ["docs/contributing/releasing.md"],
    omitSections: ["AI-Readable Docs"],
  },
  {
    name: "superposition",
    label: "Superposition",
    group: "Operate",
    branch: "main",
    description: "Record exactly what your AI product runs, and hold an agent's change until a person approves it.",
    overview: "README.md",
    pages: [
      { file: "docs/core-concepts.md", title: "Core concepts" },
      { file: "docs/run-a-gate.md", title: "Run a Gate" },
      { file: "docs/s3-records.md", title: "Keep records in S3" },
      { file: "docs/decisions.md", title: "API changes" },
    ],
    omitSections: [],
  },
  {
    name: "hypernote",
    label: "Hypernote",
    group: "Notebooks",
    branch: "master",
    description: "Create, run and inspect Jupyter notebooks from a CLI or Python while JupyterLab stays usable.",
    overview: "README.md",
    pages: [
      { file: "docs/getting-started.md", title: "Getting started" },
      { file: "docs/cli.md", title: "CLI reference" },
      { file: "docs/sdk.md", title: "SDK reference" },
      { file: "docs/runtime-model.md", title: "Runtime model" },
    ],
    omitSections: [],
  },
  {
    name: "hypercache",
    label: "Hypercache",
    group: "Utilities",
    branch: "main",
    description: "Cache expensive Python calls in memory, on disk or in Redis, with keys you can inspect.",
    overview: "README.md",
    pages: [
      { file: "docs/quickstart.md", title: "Quickstart" },
      { file: "docs/api.md", title: "API reference" },
      { file: "docs/eval-loops.md", title: "Eval loops" },
      { file: "docs/design.md", title: "Design decisions" },
    ],
    omitSections: [],
  },
  {
    name: "hyperlimit",
    label: "Hyperlimit",
    group: "Utilities",
    branch: "main",
    description: "Raise the number of concurrent provider calls while they succeed, and cut it when they are throttled.",
    overview: "README.md",
    pages: [],
    omitSections: [],
  },
  {
    name: "hyperrules",
    label: "Hyperrules",
    group: "Utilities",
    branch: "main",
    description: "Check rules written as plain data against a dict of values, and collect what the matching ones carry.",
    overview: "README.md",
    pages: [],
    omitSections: [],
  },
];

export const siteNames = [hub, ...packages].map(({ name }) => name);

export const siteUrl = (name) => `https://${name}.giladrubin.com`;

export function parseSiteNames(list) {
  if (!list || list === "all") return siteNames;
  const names = list.split(",").map((name) => name.trim());
  const unknown = names.filter((name) => !siteNames.includes(name));
  if (unknown.length) throw new Error(`unknown sites: ${unknown.join(", ")}; use all or any of ${siteNames.join(",")}`);
  return names;
}
