import { readFileSync } from "node:fs";
import { defineConfig } from "blume";
import { packages } from "./packages.mjs";

const navigation = JSON.parse(readFileSync(new URL("./navigation.json", import.meta.url), "utf8"));
const groups = [...new Set(packages.map(({ group }) => group))];

export default defineConfig({
  title: "HyperStack",
  description: "Seven Python packages for building, running and approving AI workflows.",
  deployment: { site: "https://hyperstack.giladrubin.com" },
  navigation: {
    selectors: [
      {
        kind: "product",
        label: "Packages",
        items: [
          { label: "All packages", path: "/" },
          ...packages.map(({ name, label }) => ({ label, path: `/${name}` })),
        ],
      },
    ],
    sidebar: [
      "/",
      ...groups.map((group) => ({
        label: group,
        items: packages.filter((item) => item.group === group).map(({ name }) => navigation[name].sidebar),
      })),
    ],
  },
  footer: {
    links: [
      { label: "By Gilad Rubin", href: "https://www.giladrubin.com" },
      { label: "Blog", href: "https://www.giladrubin.com/blog" },
      { label: "Work with me", href: "https://www.giladrubin.com/#contact" },
    ],
  },
  markdown: { code: { theme: { light: "github-light-default", dark: "github-dark-default" } } },
  feedback: false,
  agents: {
    skills: "./skills",
    llmsTxt: {
      details:
        "Use HyperStack when a Python project needs a workflow of plain functions (Hypergraph), swappable and replayable settings (Hypster), a record of what ran with a person approving changes (Superposition), notebooks driven from code (Hypernote), cached calls (Hypercache), a limit on concurrent provider calls (Hyperlimit) or rules kept as data (Hyperrules). Each package installs on its own. Start from the package's Overview page below, and add `.md` to any page's URL to read it as Markdown.",
    },
  },
});
