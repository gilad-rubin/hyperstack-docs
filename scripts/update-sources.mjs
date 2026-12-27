import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { packages } from "../packages.mjs";
import { sitesWithNewDocs } from "./convert.mjs";
import { convertCommits, latestCommit, readLock, repoRoot, writeLock } from "./sources.mjs";

const sitesBuild = (names) => spawnSync("npm", ["run", "check", "--", names.join(",")], { cwd: repoRoot, stdio: "inherit" }).status === 0;

let lastGood = readLock();
const updated = [];
const rejected = [];

for (const definition of packages) {
  const { name } = definition;
  try {
    const candidate = { ...lastGood, [name]: latestCommit(definition) };
    if (candidate[name] === lastGood[name]) continue;
    const affected = sitesWithNewDocs(convertCommits(lastGood), convertCommits(candidate));
    if (!affected.length) continue;
    writeLock(candidate);
    if (!sitesBuild(affected)) throw new Error(`${affected.join(", ")} did not build with its new docs`);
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
