import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { packages } from "../packages.mjs";
import { digestPackage } from "./convert.mjs";
import { convertCommits, latestCommit, readLock, siteRoot, writeLock } from "./sources.mjs";

const siteBuilds = () => spawnSync("npm", ["run", "check"], { cwd: siteRoot, stdio: "inherit" }).status === 0;

let lastGood = readLock();
const updated = [];
const rejected = [];

for (const definition of packages) {
  const { name } = definition;
  try {
    const candidate = { ...lastGood, [name]: latestCommit(definition) };
    if (candidate[name] === lastGood[name]) continue;
    if (digestPackage(convertCommits(candidate), name) === digestPackage(convertCommits(lastGood), name)) continue;
    writeLock(candidate);
    if (!siteBuilds()) throw new Error("the site does not build with its new docs");
    lastGood = candidate;
    updated.push(name);
  } catch (error) {
    writeLock(lastGood);
    rejected.push(name);
    console.log(`::warning title=${name} stays at its last good docs::${error.message}`);
  }
}

console.log(`updated: ${updated.join(", ") || "none"}; kept at last good: ${rejected.join(", ") || "none"}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${updated.length > 0}\n`);
