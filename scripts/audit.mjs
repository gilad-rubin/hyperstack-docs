import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parse } from "node-html-parser";
import { hub, packages, siteNames, siteUrl } from "../packages.mjs";
import { fontCssProblems } from "./font-css.mjs";
import { mermaidProblems } from "./mermaid.mjs";
import { repoRoot, siteDirectory } from "./sources.mjs";

const skillFile = ".well-known/agent-skills/hyperstack/SKILL.md";
const nameByOrigin = new Map(siteNames.map((name) => [siteUrl(name), name]));
const htmlOf = (route) => (route === "/" ? "index.html" : `${route.slice(1)}/index.html`);
const markdownOf = (route) => (route === "/" ? "index.md" : `${route.slice(1)}.md`);

function loadSite(name) {
  const dist = path.join(siteDirectory(name), "dist");
  const files = fs
    .readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dist, path.join(entry.parentPath, entry.name)));
  const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
  const documents = new Map(files.filter((file) => file.endsWith(".html")).map((file) => [file, parse(read(file))]));
  const anchors = new Map(
    [...documents].map(([file, document]) => [
      file,
      new Set(document.querySelectorAll("[id], a[name]").map((element) => element.getAttribute("id") ?? element.getAttribute("name"))),
    ]),
  );
  return { name, files, fileSet: new Set(files), read, documents, anchors };
}

export function auditSites(names) {
  const navigation = JSON.parse(fs.readFileSync(path.join(repoRoot, "navigation.json"), "utf8"));
  const skill = fs.readFileSync(path.join(repoRoot, "skills/hyperstack/SKILL.md"), "utf8");
  const skillDigest = `sha256:${createHash("sha256").update(skill).digest("hex")}`;
  const built = new Map(names.map((name) => [name, loadSite(name)]));

  const reaches = (url) => {
    const name = nameByOrigin.get(url.origin);
    const pathname = decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g, "");
    const site = built.get(name);
    if (!site) return navigation[name].routes.some((route) => [route.slice(1), markdownOf(route), "llms.txt"].includes(pathname));
    const file = [pathname, pathname ? `${pathname}/index.html` : "index.html", `${pathname}.html`].find((candidate) => site.fileSet.has(candidate));
    const anchor = decodeURIComponent(url.hash.slice(1));
    return Boolean(file) && (!anchor || !site.anchors.has(file) || site.anchors.get(file).has(anchor));
  };

  const skillLinks = [...new Set([...skill.matchAll(/https:\/\/[^\s)`<>]+(?=[\s)`])/g)].map(([url]) => url))].filter((url) => nameByOrigin.has(new URL(url).origin));

  function auditSite({ name, files, fileSet, read, documents }) {
    const { routes } = navigation[name];
    const broken = new Set();
    const counts = { links: 0, crossSiteLinks: 0 };
    for (const [file, document] of documents) {
      const base = `${siteUrl(name)}/${file.replace(/index\.html$/, "")}`;
      for (const element of document.querySelectorAll("a[href], link[href], img[src], script[src], source[src]")) {
        const address = element.getAttribute("href") ?? element.getAttribute("src");
        const url = new URL(address, base);
        if (!nameByOrigin.has(url.origin)) continue;
        counts.links++;
        if (url.origin !== siteUrl(name)) counts.crossSiteLinks++;
        if (element.rawTagName !== "a") url.hash = "";
        if (!reaches(url)) broken.add(`${file} -> ${address}`);
      }
    }
    const expectedHtml = new Set(routes.map(htmlOf));
    const expectedMarkdown = new Set(routes.map(markdownOf));
    const texts = files.filter((file) => /\.(html|md|mdx|txt|json|js|xml)$/.test(file)).map((file) => [file, read(file)]);
    const styles = [
      ...files.filter((file) => file.endsWith(".css")).map((file) => [file, read(file)]),
      ...[...documents].flatMap(([file, document]) => document.querySelectorAll("style").map((element) => [file, element.rawText])),
    ];
    const diagramsOf = (route) => documents.get(htmlOf(route)).querySelectorAll("blume-mermaid").map((element) => element.getAttribute("data-source"));
    const llms = read("llms.txt");
    const search = read("blume-search.json");
    const published = JSON.parse(read(".well-known/agent-skills/index.json")).skills;
    const expectedRedirects = name === hub.name ? packages.flatMap((item) => [`/${item.name} ${siteUrl(item.name)} 301`, `/${item.name}/* ${siteUrl(item.name)}/:splat 301`]) : [];
    const redirects = fileSet.has("_redirects") ? read("_redirects").split("\n").filter((line) => line && !line.startsWith("#")).map((line) => line.trim().replace(/\s+/g, " ")) : [];

    const problems = {
      missingPages: [...expectedHtml].filter((file) => !fileSet.has(file)),
      missingMarkdown: [...expectedMarkdown].filter((file) => !fileSet.has(file)),
      unlistedPages: files.filter((file) => file.endsWith(".html") && !expectedHtml.has(file) && file !== "404.html" && !file.startsWith("blume-nav/")),
      unlistedMarkdown: files.filter((file) => /\.mdx?$/.test(file) && !expectedMarkdown.has(file.replace(/\.mdx$/, ".md")) && ![skillFile, "skill.md", "404.md"].includes(file)),
      brokenLinks: [...broken],
      leftoverGitBook: texts.filter(([file, text]) => !file.endsWith(".js") && /\{%\s*(end)?(hint|code|tabs?|step|stepper|embed)\b/.test(text)).map(([file]) => file),
      templateTags: texts.filter(([, text]) => text.includes("BLUME_TEMPLATE_TAG")).map(([file]) => file),
      unrenderedAlerts: [...documents].filter(([, document]) => /\[!(NOTE|TIP|WARNING|CAUTION)\]/.test(document.querySelector("main")?.text ?? "")).map(([file]) => file),
      fontCss: styles.flatMap(([file, css]) => fontCssProblems(css).map((problem) => `${file}: ${problem}`)),
      diagrams: routes
        .filter((route) => fileSet.has(htmlOf(route)) && fileSet.has(markdownOf(route)))
        .flatMap((route) => mermaidProblems(read(markdownOf(route)), diagramsOf(route)).map((problem) => `${route}: ${problem}`)),
      headingCount: [...expectedHtml].filter((file) => documents.get(file)?.querySelectorAll("h1").length !== 1),
      missingFromLlms: routes.filter((route) => !llms.includes(`${siteUrl(name)}/${markdownOf(route)}`) && !llms.includes(`(${siteUrl(name)}${route})`)),
      missingFromSearch: routes.filter((route) => !search.includes(JSON.stringify(route))),
      skillListing: published.length === 1 && published[0].name === "hyperstack" && published[0].digest === skillDigest && read(skillFile) === skill ? [] : [JSON.stringify(published)],
      redirects: [...expectedRedirects.filter((line) => !redirects.includes(line)), ...redirects.filter((line) => !expectedRedirects.includes(line))],
    };
    console.log(JSON.stringify({ site: name, pages: routes.length, files: files.length, ...counts, diagrams: routes.flatMap((route) => (documents.has(htmlOf(route)) ? diagramsOf(route) : [])).length }));
    return Object.entries(problems).filter(([, entries]) => entries.length).map(([problem, entries]) => [`${name} ${problem}`, entries]);
  }

  const failed = [...built.values()].flatMap(auditSite);
  const brokenSkillLinks = skillLinks.filter((url) => !reaches(new URL(url)));
  if (brokenSkillLinks.length) failed.push(["SKILL.md links", brokenSkillLinks]);
  if (failed.length)
    throw new Error(`audit failed\n${failed.map(([problem, entries]) => `${problem} (${entries.length}):\n  ${entries.slice(0, 40).join("\n  ")}`).join("\n")}`);
  console.log(`audit: no problems in ${names.length} sites; ${skillLinks.length} SKILL.md links reach a page`);
}
