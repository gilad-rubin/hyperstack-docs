import fs from "node:fs";
import { parseSiteNames, siteNames } from "../packages.mjs";
import { sitesWithNewDocs } from "./convert.mjs";
import { convertCommits, git, readLock } from "./sources.mjs";

const isNotPublished = (file) => /^(test|\.github)\/|^(README\.md|\.gitignore|sources\.lock\.json)$/.test(file);

const deployedCommits = new Map(
  git("for-each-ref", "--format=%(refname:lstrip=3) %(objectname)", "refs/tags/deployed/")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split(" ")),
);

function hasChanged(name) {
  const deployed = deployedCommits.get(name);
  if (!deployed) return false;
  const files = git("diff", "--name-only", deployed).split("\n").filter(Boolean);
  if (files.some((file) => (file.startsWith("sites/") ? file.startsWith(`sites/${name}/`) : !isNotPublished(file)))) return true;
  if (!files.includes("sources.lock.json")) return false;
  return sitesWithNewDocs(convertCommits(readLock(git("show", `${deployed}:sources.lock.json`))), convertCommits(readLock())).includes(name);
}

const requested = process.argv[2];
const selected = requested ? parseSiteNames(requested) : siteNames.filter(hasChanged);
console.log(`to deploy: ${selected.join(", ") || "none"}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `sites=${selected.join(" ")}\n`);
