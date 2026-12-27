import { readFileSync } from "node:fs";
import { defineConfig } from "blume";
import { codeTheme } from "./code-theme.mjs";
import { diagrams } from "./diagrams.mjs";
import { hub, packages, siteUrl } from "./packages.mjs";

const navigation = JSON.parse(readFileSync(new URL("./navigation.json", import.meta.url), "utf8"));
const groups = [...new Set(packages.map(({ group }) => group))];

const hubConfig = {
  sidebar: [
    "/",
    ...groups.map((group) => ({
      label: group,
      items: packages.filter((item) => item.group === group).map(({ name, label }) => ({ label, href: siteUrl(name) })),
    })),
  ],
  redirects: packages.map(({ name }) => ({ from: `/${name}/*`, to: `${siteUrl(name)}/*`, status: 301 })),
  llmsDetails: `Use HyperStack when a Python project needs a workflow of plain functions (Hypergraph), swappable and replayable settings (Hypster), a record of what ran with a person approving changes (Superposition), notebooks driven from code (Hypernote), cached calls (Hypercache), a limit on concurrent provider calls (Hyperlimit) or rules kept as data (Hyperrules). Each package installs on its own and has its own site, whose \`llms.txt\` lists every page: ${packages.map(({ name, label }) => `[${label}](${siteUrl(name)}/llms.txt)`).join(", ")}.`,
};

const collapsible = (items, depth = 0) =>
  items.map((item) =>
    item.items ? { ...item, display: "group", ...(depth === 0 && { collapsed: false }), items: collapsible(item.items, depth + 1) } : item,
  );

const font = (file, face) => ({ src: `../../fonts/${file}.woff2`, ...face });
const inter = { name: "Inter", variants: [font("inter", { style: "normal" }), font("inter-italic", { style: "italic" })] };
const plexMono = { name: "IBM Plex Mono", fallback: "mono", variants: [400, 600].map((weight) => font(`plex-mono-${weight}`, { weight, style: "normal" })) };

const packageConfig = ({ name, label, description }) => ({
  sidebar: navigation[name].sidebar,
  redirects: [],
  llmsDetails: `Use ${label} to ${description[0].toLowerCase()}${description.slice(1)} Start from the Overview page below, and add \`.md\` to any other page's URL to read it as Markdown. ${label} is one of the seven HyperStack packages; the others are listed in ${siteUrl(hub.name)}/llms.txt.`,
});

export function siteConfig(name) {
  const site = [hub, ...packages].find((candidate) => candidate.name === name);
  const { sidebar, redirects, llmsDetails } = site === hub ? hubConfig : packageConfig(site);
  const switcherItem = (label, target) => ({ label, path: target === name ? "/" : siteUrl(target) });

  return defineConfig({
    title: site.label,
    description: site.description,
    logo: { text: hub.label, href: name === hub.name ? "/" : siteUrl(hub.name) },
    deployment: { site: siteUrl(name) },
    navigation: {
      selectors: [
        {
          kind: "product",
          label: "Packages",
          items: [switcherItem("All packages", hub.name), ...packages.map((item) => switcherItem(item.label, item.name))],
        },
      ],
      sidebar: collapsible(sidebar),
    },
    theme: {
      fonts: {
        body: inter,
        display: inter,
        mono: plexMono,
      },
    },
    redirects,
    footer: {
      links: [
        { label: "By Gilad Rubin", href: "https://www.giladrubin.com" },
        { label: "Blog", href: "https://www.giladrubin.com/blog" },
        { label: "Work with me", href: "https://www.giladrubin.com/#contact" },
      ],
    },
    markdown: { code: { theme: { light: codeTheme("light"), dark: codeTheme("dark") } } },
    integrations: [diagrams],
    feedback: false,
    agents: { skills: "../../skills", skillMd: site === hub, llmsTxt: { details: llmsDetails } },
  });
}
