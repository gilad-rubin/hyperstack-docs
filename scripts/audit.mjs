import fs from "node:fs";
import path from "node:path";
import { parse } from "node-html-parser";
import { siteRoot } from "./sources.mjs";

const dist = path.join(siteRoot, "dist");
const site = "https://hyperstack.giladrubin.com";
const navigation = JSON.parse(fs.readFileSync(path.join(siteRoot, "navigation.json"), "utf8"));
const routes = ["/", ...Object.values(navigation).flatMap((entry) => entry.routes)];
const files = fs
  .readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(dist, path.join(entry.parentPath, entry.name)));
const fileSet = new Set(files);
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const htmlOf = (route) => (route === "/" ? "index.html" : `${route.slice(1)}/index.html`);
const markdownOf = (route) => (route === "/" ? "index.md" : `${route.slice(1)}.md`);

const locate = (pathname) => {
  const clean = decodeURIComponent(pathname).replace(/^\/+|\/+$/g, "");
  return [clean, clean ? `${clean}/index.html` : "index.html", `${clean}.html`].find((file) => fileSet.has(file));
};

const documents = new Map(files.filter((file) => file.endsWith(".html")).map((file) => [file, parse(read(file))]));
const anchors = new Map(
  [...documents].map(([file, document]) => [
    file,
    new Set(document.querySelectorAll("[id], a[name]").map((element) => element.getAttribute("id") ?? element.getAttribute("name"))),
  ]),
);

const broken = new Set();
let links = 0;
let images = 0;
for (const [file, document] of documents) {
  const base = `${site}/${file.replace(/index\.html$/, "")}`;
  for (const element of document.querySelectorAll("a[href], link[href], img[src], script[src], source[src]")) {
    const address = element.getAttribute("href") ?? element.getAttribute("src");
    const url = new URL(address, base);
    if (element.rawTagName === "img") images++;
    if (url.origin !== site) continue;
    links++;
    const target = locate(url.pathname);
    const anchor = decodeURIComponent(url.hash.slice(1));
    if (!target || (element.rawTagName === "a" && anchor && anchors.has(target) && !anchors.get(target).has(anchor)))
      broken.add(`${file} -> ${address}`);
  }
}

const expectedHtml = new Set(routes.map(htmlOf));
const expectedMarkdown = new Set(routes.map(markdownOf));
const skillFiles = fs.readdirSync(path.join(siteRoot, "skills")).map((name) => `.well-known/agent-skills/${name}/SKILL.md`);
const llms = read("llms.txt");
const search = read("blume-search.json");
const skill = fs.readFileSync(path.join(siteRoot, "skills/hyperstack/SKILL.md"), "utf8");
const skillLinks = [...new Set([...skill.matchAll(/https:\/\/hyperstack\.giladrubin\.com[^\s)`>]*/g)].map(([url]) => url))];
const published = JSON.parse(read(".well-known/agent-skills/index.json")).skills.map(({ name }) => name);

const problems = {
  missingPages: [...expectedHtml].filter((file) => !fileSet.has(file)),
  missingMarkdown: [...expectedMarkdown].filter((file) => !fileSet.has(file)),
  unlistedPages: files.filter((file) => file.endsWith(".html") && !expectedHtml.has(file) && file !== "404.html" && !file.startsWith("blume-nav/")),
  unlistedMarkdown: files.filter((file) => /\.mdx?$/.test(file) && !expectedMarkdown.has(file.replace(/\.mdx$/, ".md")) && !skillFiles.includes(file) && !["skill.md", "404.md"].includes(file)),
  brokenLinks: [...broken],
  leftoverGitBook: files.filter((file) => /\.(html|md|mdx|txt|json)$/.test(file) && /\{%\s*(end)?(hint|code|tabs?|step|stepper|embed)\b/.test(read(file))),
  unrenderedAlerts: [...documents].filter(([, document]) => /\[!(NOTE|TIP|WARNING|CAUTION)\]/.test(document.querySelector("main")?.text ?? "")).map(([file]) => file),
  headingCount: [...expectedHtml].filter((file) => documents.get(file)?.querySelectorAll("h1").length !== 1),
  missingFromLlms: routes.filter((route) => !llms.includes(`${site}/${markdownOf(route)}`) && !llms.includes(`(${site}${route})`)),
  missingFromSearch: routes.filter((route) => !search.includes(JSON.stringify(route))),
  skillLinks: skillLinks.filter((url) => !fileSet.has(new URL(url).pathname.slice(1))),
  skillListing: published.filter((name) => name === "hyperstack").length === 1 ? [] : published,
};

console.log(JSON.stringify({ files: files.length, pages: routes.length, linksChecked: links, images, skillLinks: skillLinks.length }));
const failed = Object.entries(problems).filter(([, entries]) => entries.length);
for (const [name, entries] of failed) console.error(`${name} (${entries.length}):\n  ${entries.slice(0, 40).join("\n  ")}`);
if (failed.length) process.exit(1);
console.log("audit: no problems");
