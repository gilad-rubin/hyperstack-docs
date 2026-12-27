import { spawn } from "node:child_process";
import fs from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import { parseSiteNames } from "../packages.mjs";
import { auditSites } from "./audit.mjs";
import { rewriteWeightRanges } from "./font-css.mjs";
import { repoRoot, siteDirectory } from "./sources.mjs";

const blume = path.join(repoRoot, "node_modules/.bin/blume");

function runBlume(name, ...args) {
  return new Promise((resolve, reject) => {
    const child = spawn(blume, args, { cwd: siteDirectory(name), stdio: ["ignore", "pipe", "pipe"] });
    let log = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (log += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 && !log.includes("BLUME_TEMPLATE_TAG")) resolve();
      else reject(new Error(`${name}: blume ${args.join(" ")} exited ${code}\n${log}`));
    });
  });
}

function rewriteFontCss(dist) {
  for (const file of fs.readdirSync(dist, { recursive: true }).filter((name) => /\.(css|html)$/.test(name))) {
    const target = path.join(dist, file);
    const text = fs.readFileSync(target, "utf8");
    const rewritten = rewriteWeightRanges(text);
    if (rewritten !== text) fs.writeFileSync(target, rewritten);
  }
}

async function buildSite(name) {
  const started = Date.now();
  const dist = path.join(siteDirectory(name), "dist");
  fs.rmSync(dist, { recursive: true, force: true });
  await runBlume(name, "build");
  rewriteFontCss(dist);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  await runBlume(name, "validate", "--strict");
  console.log(`${name}: built in ${seconds} s, validate --strict passed`);
}

const names = parseSiteNames(process.argv[2]);
const queue = [...names];
const worker = async () => {
  while (queue.length) await buildSite(queue.shift());
};
await Promise.all(Array.from({ length: Math.min(availableParallelism(), names.length) }, worker));
auditSites(names);
