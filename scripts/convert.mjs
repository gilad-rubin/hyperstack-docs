import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gemoji } from "gemoji";
import GithubSlugger from "github-slugger";
import { parse } from "node-html-parser";
import { owner, packages, siteUrl } from "../packages.mjs";

const alerts = { info: "NOTE", success: "TIP", warning: "WARNING", danger: "CAUTION" };
const emojiByName = new Map(gemoji.flatMap(({ emoji, names }) => names.map((name) => [name, emoji])));
const literalText = /(?<!`)(`+)(?!`)(?:(?!\n\s*\n)[\s\S])*?[^`]\1(?!`)|\{%.*?%\}|^<(?!https?:).*$/gm;
const componentBlock = /^\s*\{% (hint|stepper)\b|<table data-view="cards"/m;
const mermaidFence = /^\s*(?:`{3,}|~{3,})\s*mermaid\b/;
const textBox = /^\s*┌─+┐\s*$/m;

const readSource = (root, file) => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

export function splitFences(text) {
  const segments = [];
  let lines = [];
  let fence;
  const flush = (type) => {
    if (lines.length) segments.push({ type, text: lines.join("\n") });
    lines = [];
  };
  for (const line of text.split("\n")) {
    const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (!fence && mark) {
      flush("prose");
      fence = mark;
      lines.push(line);
    } else {
      lines.push(line);
      if (fence && mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) {
        flush("code");
        fence = undefined;
      }
    }
  }
  if (fence) throw new Error(`code fence is never closed: ${lines[0]}`);
  flush("prose");
  return segments;
}

const mapProse = (text, transform) =>
  splitFences(text)
    .map((segment) => (segment.type === "code" ? segment.text : transform(segment.text)))
    .join("\n");

function mapOutsideLiterals(text, transform) {
  let output = "";
  let end = 0;
  for (const match of text.matchAll(literalText)) {
    output += transform(text.slice(end, match.index)) + match[0];
    end = match.index + match[0].length;
  }
  return output + transform(text.slice(end));
}

const proseOf = (text) =>
  splitFences(text)
    .filter(({ type }) => type === "prose")
    .map((segment) => segment.text);

export const mermaidFences = (text) => splitFences(text).filter((segment) => segment.type === "code" && mermaidFence.test(segment.text));

const isMdxPage = (text) => mermaidFences(text).length > 0 || proseOf(text).some((prose) => componentBlock.test(prose));

const plainText = (markdown) =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function headingAnchors(text) {
  const slugger = new GithubSlugger();
  const prose = proseOf(text).join("\n");
  const elements = parse(prose).querySelectorAll("[id], a[name]");
  const headings = [...prose.matchAll(/^#{2,6} (.+)$/gm)].map(([, heading]) => slugger.slug(plainText(heading.replace(/<[^>]+>/g, ""))));
  return new Set([...headings, ...elements.map((element) => element.getAttribute("id") ?? element.getAttribute("name"))]);
}

export function describe(body, limit = 160) {
  const paragraph = proseOf(body)
    .flatMap((text) => text.split(/\n\s*\n/))
    .map((text) => text.trim().split(/\n(?=[-*|] )/)[0])
    .find((text) => /^(?!\d+\. )[A-Za-z`[*]/.test(text) && !/^\* |^\*\*[^*]+\*\*:?$/.test(text));
  if (!paragraph) return undefined;
  const text = plainText(paragraph).replace(/:$/, ".");
  if (text.length <= limit) return text;
  const sentence = text.slice(0, limit).match(/^.*[.!?](?=\s)/)?.[0];
  return sentence ?? `${text.slice(0, limit - 1).replace(/\s+\S*$/, "")}…`;
}

export function readSummary(text) {
  const sections = [{ items: [] }];
  let parent;
  for (const line of text.split("\n")) {
    const heading = line.match(/^## (.+)$/);
    const entry = line.match(/^(\s*)[*-] \[(.+)\]\(([^)]+\.md)\)\s*$/);
    if (heading) sections.push({ label: heading[1].trim(), items: [] });
    else if (entry) {
      const item = { title: entry[2], file: path.posix.join("docs", entry[3]), items: [] };
      if (entry[1]) parent.items.push(item);
      else sections.at(-1).items.push((parent = item));
    } else if (/^\s*[*-] /.test(line)) throw new Error(`unread SUMMARY line: ${line}`);
  }
  return sections;
}

const flatten = (items) => items.flatMap((item) => [item, ...flatten(item.items ?? [])]);

function listPages(definition, root) {
  const overview = { file: definition.overview, title: "Overview", items: [] };
  if (!definition.summary) return [{ items: [overview, ...definition.pages.map((page) => ({ ...page, items: [] }))] }];
  const listed = (item) => item.file !== definition.overview && !definition.exclude.includes(item.file);
  const [top, ...sections] = readSummary(readSource(root, definition.summary)).map((section) => ({
    ...section,
    items: section.items.filter(listed).map((item) => ({ ...item, items: item.items.filter(listed) })),
  }));
  return [{ items: [overview, ...top.items] }, ...sections.filter(({ items }) => items.length)];
}

function outputPath(definition, file, mdx) {
  const relative = file === definition.overview ? "index.md" : file.replace(/^docs\//, "").replace(/(^|\/)README\.md$/, "$1index.md");
  return mdx ? relative.replace(/\.md$/, ".mdx") : relative;
}

const routeOf = (output) => {
  const parts = output.replace(/\.mdx?$/, "").split("/").map((part) => part.replace(/^\d+[-_.](?=\D)/, ""));
  if (parts.at(-1) === "index") parts.pop();
  return `/${parts.join("/")}`;
};

export function indexPages(sources) {
  const index = new Map();
  for (const definition of packages) {
    const root = sources[definition.name];
    const sections = listPages(definition, root);
    const pages = new Map();
    for (const { file, title } of flatten(sections.flatMap(({ items }) => items))) {
      const text = readSource(root, file);
      const mdx = isMdxPage(text);
      const output = outputPath(definition, file, mdx);
      const route = routeOf(output);
      pages.set(file, { file, text, title, mdx, output, route, url: `${siteUrl(definition.name)}${route}`, anchors: headingAnchors(text) });
    }
    index.set(definition.name, { definition, root, sections, pages });
  }
  return index;
}

function linkResolver(index, source, file, { assets, warnings }) {
  const { definition, root, pages } = source;
  const from = path.posix.dirname(pages.get(file).output);
  const liveAnchor = (page, suffix) => {
    if (!suffix || page.anchors.has(decodeURIComponent(suffix.slice(1)))) return suffix;
    warnings.push(`${definition.name}/${file} links to ${suffix}, a heading ${page.url} does not have; the link opens the page`);
    return "";
  };
  const addressOf = (page) =>
    pages.get(page.file) === page ? path.posix.relative(from, page.output) || path.posix.basename(page.output) : page.url;
  const toPage = (page, suffix) => `${addressOf(page)}${liveAnchor(page, suffix)}`;

  return (target) => {
    const suffix = target.match(/#.*$/)?.[0] ?? "";
    const address = target.slice(0, target.length - suffix.length);
    const github = address.match(new RegExp(`^https://github\\.com/${owner}/([\\w-]+)(?:/blob/\\w+/(.+))?$`));
    if (github) {
      const other = index.get(github[1]);
      const linked = github[2] ?? (suffix && other?.definition.overview === "README.md" ? "README.md" : undefined);
      const page = other?.pages.get(linked);
      return page ? toPage(page, suffix) : target;
    }
    const self = pages.get(file);
    if (!address) return liveAnchor(self, suffix) || path.posix.basename(self.output);
    if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(address)) return target;
    const joined = path.posix.join(path.posix.dirname(file), decodeURI(address));
    const resolved = joined.endsWith("/") && pages.has(`${joined}README.md`) ? `${joined}README.md` : joined;
    const page = pages.get(resolved);
    if (page) return toPage(page, suffix);
    if (!fs.existsSync(path.join(root, resolved))) throw new Error(`${definition.name}/${file} links to ${target}, which does not exist`);
    if (/\.(png|jpe?g|gif|svg|webp|avif)$/i.test(resolved)) {
      const asset = resolved.replace(/^docs\//, "").replace(/(^|\/)\./g, "$1");
      assets.set(asset, path.join(root, resolved));
      return encodeURI(path.posix.relative(from, asset));
    }
    const kind = fs.statSync(path.join(root, resolved)).isDirectory() ? "tree" : "blob";
    return `https://github.com/${owner}/${definition.name}/${kind}/${definition.branch}/${encodeURI(resolved.replace(/\/$/, ""))}${suffix}`;
  };
}

function convertCards(html, resolve) {
  const table = parse(html);
  const targetColumn = table.querySelectorAll("th").findIndex((cell) => cell.hasAttribute("data-card-target"));
  const cards = table.querySelectorAll("tbody tr").map((row) => {
    const cells = row.querySelectorAll("td");
    const href = resolve(cells[targetColumn].querySelector("a").getAttribute("href"));
    return `  <Card title=${JSON.stringify(cells[0].text.trim())} href=${JSON.stringify(href)}>\n    ${cells[1].text.trim()}\n  </Card>`;
  });
  return `<CardGroup cols={${Math.min(cards.length, 3)}}>\n${cards.join("\n")}\n</CardGroup>`;
}

const embedTitle = (index, url) => {
  for (const { pages } of index.values())
    for (const { text } of pages.values()) {
      const start = text.indexOf(`](${url})`);
      if (start > 0) return text.slice(text.lastIndexOf("[", start) + 1, start);
    }
  return new URL(url).hostname;
};

function convertBlocks(text, { index, file, resolve }) {
  let hint = false;
  let stepTitle = false;
  const convertLine = (line) => {
    if (/^\s*\{% (end)?code\b.*%\}\s*$/.test(line) || /^\s*<!--.*-->\s*$/.test(line)) return [];
    if (/^<div [^>]*><figure><picture>.*alt=""/.test(line)) return [];
    if (/^<table data-view="cards"/.test(line)) return [convertCards(line, resolve)];
    const embed = line.match(/^\{% embed url="([^"]+)" %\}$/);
    if (embed) return [`- [${embedTitle(index, embed[1])}](${embed[1]})`];
    const style = line.match(/^\{% hint style="(\w+)" %\}$/)?.[1];
    if (style) {
      if (!alerts[style]) throw new Error(`${file}: unknown hint style ${style}`);
      hint = true;
      return [`> [!${alerts[style]}]`];
    }
    if (line === "{% endhint %}") {
      hint = false;
      return [];
    }
    if (line === "{% stepper %}") return ["<Steps>"];
    if (line === "{% endstepper %}") return ["</Steps>"];
    if (line === "{% step %}") {
      stepTitle = true;
      return [];
    }
    if (line === "{% endstep %}") return ["", "</Step>"];
    if (stepTitle && line.trim()) {
      stepTitle = false;
      return [`<Step title=${JSON.stringify(plainText(line.replace(/^#+ /, "")))}>`];
    }
    if (/^\s*\{%/.test(line)) throw new Error(`${file}: unhandled GitBook block ${line}`);
    return [line];
  };
  return splitFences(text)
    .map(({ type, text: segment }) => {
      const lines = segment.split("\n").flatMap((line) => {
        const converted = type === "code" ? [line] : convertLine(line);
        return hint && !converted[0]?.startsWith("> [!") ? converted.map((entry) => `> ${entry}`.trimEnd()) : converted;
      });
      return lines.join("\n");
    })
    .join("\n");
}

const replaceEmoji = (text) =>
  text.replace(/:((?:[a-z0-9+-]|\\?_)+):/g, (match, name) => emojiByName.get(name.replaceAll("\\", "")) ?? match);

const rewriteLinks = (text, resolve) =>
  text
    .replace(/\]\(([^()\s]+)((?:\s+"[^"]*")?)\)/g, (_, target, title) => `](${resolve(target)}${title})`)
    .replace(/^(\[[^\]]+\]:\s+)(\S+)/gm, (_, label, target) => label + resolve(target));

const escapeForMdx = (text) =>
  text
    .replace(/<(https?:\/\/[^\s<>]+)>/g, "[$1]($1)")
    .replace(/<(?![A-Za-z/!])/g, "\\<")
    .replace(/[{}]/g, "\\$&");

function omitSections(text, headings) {
  let omitted = false;
  let fenced = false;
  return text
    .split("\n")
    .filter((line) => {
      if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
      const heading = !fenced && line.match(/^## (.+)$/)?.[1];
      if (heading) omitted = headings.includes(heading.trim());
      return !omitted;
    })
    .join("\n");
}

function takeTitle(text) {
  let title;
  const body = splitFences(text)
    .map(({ type, text: segment }) => {
      if (type === "code" || title !== undefined) return segment;
      return segment.replace(/^# (.+)\n?/m, (_, heading) => {
        title = plainText(heading);
        return "";
      });
    })
    .join("\n");
  return { title, body };
}

function convertPage(index, source, file, output) {
  const { definition, pages } = source;
  const page = pages.get(file);
  const resolve = linkResolver(index, source, file, output);
  const { title, body } = takeTitle(omitSections(page.text.replace(/^---\n[\s\S]*?\n---\n/, ""), definition.omitSections));
  const overview = file === definition.overview;

  const rewritten = mapProse(body, (prose) =>
    mapOutsideLiterals(prose, (text) => {
      const linked = replaceEmoji(rewriteLinks(text, resolve));
      return page.mdx ? escapeForMdx(linked) : linked;
    }),
  );
  const converted = convertBlocks(rewritten, { index, file: `${definition.name}/${file}`, resolve });
  const heading = overview ? definition.label : definition.summary ? (title ?? page.title) : page.title;
  const description = overview ? definition.description : describe(converted);
  const frontmatter = [
    "---",
    `title: ${JSON.stringify(heading)}`,
    "sidebar:",
    `  label: ${JSON.stringify(page.title)}`,
    "seo:",
    `  title: ${JSON.stringify(overview ? definition.label : `${heading} · ${definition.label}`)}`,
    ...(description ? [`  description: ${JSON.stringify(description)}`] : []),
    "---",
  ];
  return `${frontmatter.join("\n")}\n\n${converted.trim().replace(/\n{3,}/g, "\n\n")}\n`;
}

function sidebarOf({ sections, pages }) {
  const toItem = ({ title, file, items }) =>
    items.length ? { label: title, root: pages.get(file).route, items: items.map(toItem) } : pages.get(file).route;
  return sections.flatMap((section) =>
    section.label ? [{ label: section.label, items: section.items.map(toItem) }] : section.items.map(toItem),
  );
}

export function convertAll(sources) {
  const index = indexPages(sources);
  const warnings = [];
  const sites = {};
  for (const [name, source] of index) {
    const files = new Map();
    const assets = new Map();
    for (const [file, { text }] of source.pages)
      if (splitFences(text).some(({ type, text: segment }) => type === "code" && textBox.test(segment)))
        warnings.push(`${name}/${file} draws boxes in text; write the diagram in a mermaid fence`);
    for (const [file, page] of source.pages) files.set(page.output, convertPage(index, source, file, { assets, warnings }));
    for (const [output, file] of assets) files.set(output, fs.readFileSync(file));
    sites[name] = { files, routes: [...source.pages.values()].map(({ route }) => route), sidebar: sidebarOf(source) };
  }
  return { sites, warnings };
}

function digestSite({ files, routes, sidebar }) {
  const hash = createHash("sha256").update(JSON.stringify({ routes, sidebar }));
  for (const [output, content] of files) hash.update(output).update(content);
  return hash.digest("hex");
}

export const sitesWithNewDocs = (before, after) =>
  Object.keys(after.sites).filter((name) => digestSite(before.sites[name]) !== digestSite(after.sites[name]));
