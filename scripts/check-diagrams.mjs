import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium, webkit } from "playwright-core";
import { parseSiteNames } from "../packages.mjs";
import { siteDirectory } from "./sources.mjs";

const engines = { chromium: { launcher: chromium, args: ["--font-render-hinting=none"] }, webkit: { launcher: webkit } };
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];
const themes = ["light", "dark"];
const smallestText = 11;
const lowestContrast = 4.5;
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

/** Runs in the page: every way a drawn diagram can still fail its reader. */
export function readDiagrams({ smallestText, lowestContrast }) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgba = (color, opacity = 1) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = canvas.getImageData(0, 0, 1, 1).data;
    return [red, green, blue, (alpha / 255) * opacity];
  };
  const luminance = (color) =>
    color.slice(0, 3).map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
      .reduce((sum, value, channel) => sum + value * [0.2126, 0.7152, 0.0722][channel], 0);
  const contrast = (one, other) => {
    const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  };
  const behind = (text) => {
    const box = text.getBoundingClientRect();
    const layers = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2).filter((element) => element.tagName !== "text" && element.tagName !== "tspan");
    return layers.reverse().reduce((under, element) => {
      const style = getComputedStyle(element);
      const [red, green, blue, alpha] =
        element instanceof SVGGeometryElement ? (style.fill === "none" ? [0, 0, 0, 0] : rgba(style.fill, Number(style.fillOpacity))) : rgba(style.backgroundColor);
      return [red, green, blue].map((value, channel) => value * alpha + under[channel] * (1 - alpha));
    }, [255, 255, 255]);
  };
  const problems = [];
  const seen = { diagrams: 0, labels: 0, text: Infinity, contrast: Infinity };
  for (const [index, host] of [...document.querySelectorAll("blume-mermaid")].entries()) {
    const note = (problem) => problems.push(`diagram ${index + 1}: ${problem}`);
    const drawing = host.querySelector("svg.pele");
    if (!drawing || !drawing.querySelector("path, rect, polygon")) {
      note(`not drawn: ${host.textContent.trim().slice(0, 80)}`);
      continue;
    }
    seen.diagrams++;
    host.scrollIntoView({ block: "center", behavior: "instant" });
    if (host.scrollWidth > host.clientWidth + 1) note(`${host.scrollWidth - host.clientWidth}px wider than its box`);
    const scale = drawing.getBoundingClientRect().width / drawing.viewBox.baseVal.width;
    for (const label of [...drawing.querySelectorAll("text")].filter((text) => getComputedStyle(text).fill !== "none")) {
      label.scrollIntoView({ block: "center", behavior: "instant" });
      const size = Number.parseFloat(getComputedStyle(label).fontSize) * scale;
      const ratio = contrast(rgba(getComputedStyle(label).fill), behind(label));
      const words = label.textContent.trim();
      seen.labels++;
      seen.text = Math.min(seen.text, size);
      seen.contrast = Math.min(seen.contrast, ratio);
      if (size < smallestText) note(`"${words}" is ${size.toFixed(1)}px`);
      if (ratio < lowestContrast) note(`"${words}" has contrast ${ratio.toFixed(2)}`);
      const group = label.matches(".pele-cluster-label") && label.parentElement.querySelector("rect, path, polygon")?.getBoundingClientRect();
      const box = label.getBoundingClientRect();
      if (group && (box.left < group.left + 2 || box.right > group.right - 2)) note(`the title "${words}" leaves its group`);
    }
  }
  if (document.documentElement.scrollWidth > innerWidth) problems.push(`the page is ${document.documentElement.scrollWidth - innerWidth}px too wide`);
  return { problems, seen };
}

function serve(root) {
  const server = http.createServer((request, response) => {
    const pathname = path.normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname));
    const file = [pathname, `${pathname}/index.html`].map((candidate) => path.join(root, candidate)).find((candidate) => fs.statSync(candidate, { throwIfNoEntry: false })?.isFile());
    response.writeHead(file ? 200 : 404, { "content-type": types[path.extname(file ?? "")] ?? "application/octet-stream" });
    response.end(file ? fs.readFileSync(file) : "");
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const pagesWithDiagrams = (root) =>
  fs.readdirSync(root, { recursive: true })
    .filter((file) => file.endsWith("index.html") && !file.startsWith("blume-nav") && fs.readFileSync(path.join(root, file), "utf8").includes("<blume-mermaid"))
    .map((file) => `/${path.dirname(file) === "." ? "" : path.dirname(file)}`);

async function checkPage(browser, origin, route, viewport, theme) {
  const context = await browser.newContext({ viewport, colorScheme: theme });
  const page = await context.newPage();
  const problems = [];
  page.on("console", (message) => message.type() === "error" && problems.push(`console: ${message.text()}`));
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("request", (request) => /^https?:/.test(request.url()) && !request.url().startsWith(origin) && problems.push(`asks ${request.url()}`));
  await page.goto(`${origin}${route}`);
  await page.waitForFunction(() => [...document.querySelectorAll("blume-mermaid")].every((host) => host.firstElementChild && !host.firstElementChild.hasAttribute("aria-busy")), undefined, { timeout: 15_000 }).catch(() => problems.push("a diagram was still waiting after 15 s"));
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(readDiagrams, { smallestText, lowestContrast });
  await context.close();
  return { problems: [...problems, ...result.problems], seen: result.seen };
}

async function checkSites(names, engineNames) {
  const failures = [];
  for (const engineName of engineNames) {
    const { launcher, args } = engines[engineName];
    const browser = await launcher.launch({ args, executablePath: process.env[`${engineName.toUpperCase()}_PATH`] });
    for (const name of names) {
      const root = path.join(siteDirectory(name), "dist");
      const server = await serve(root);
      const origin = `http://127.0.0.1:${server.address().port}`;
      const runs = pagesWithDiagrams(root).flatMap((route) => viewports.flatMap((viewport) => themes.map((theme) => ({ route, viewport, theme }))));
      const total = { site: name, engine: engineName, runs: runs.length, diagrams: 0, labels: 0, smallestText: Infinity, lowestContrast: Infinity };
      const queue = [...runs];
      const worker = async () => {
        for (let run = queue.shift(); run; run = queue.shift()) {
          const { problems, seen } = await checkPage(browser, origin, run.route, run.viewport, run.theme);
          failures.push(...problems.map((problem) => `${name}${run.route} ${engineName} ${run.viewport.width} ${run.theme}: ${problem}`));
          total.diagrams += seen.diagrams;
          total.labels += seen.labels;
          total.smallestText = Math.min(total.smallestText, seen.text);
          total.lowestContrast = Math.min(total.lowestContrast, seen.contrast);
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      server.close();
      if (runs.length) console.log(JSON.stringify(total));
    }
    await browser.close();
  }
  if (failures.length) throw new Error(`diagrams failed (${failures.length}):\n  ${failures.slice(0, 60).join("\n  ")}`);
  console.log(`diagrams: no problems in ${engineNames.join(" and ")}`);
}

if (import.meta.main ?? process.argv[1] === import.meta.filename)
  await checkSites(parseSiteNames(process.argv[2]), process.argv[3]?.split(",") ?? Object.keys(engines));
