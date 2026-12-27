import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { owner, packages } from "../packages.mjs";
import { convertAll } from "./convert.mjs";

export const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lockFile = path.join(siteRoot, "sources.lock.json");
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

export const readLock = () =>
  Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(lockFile, "utf8"))).map(([name, entry]) => [name, entry["last-good"]]));

export function writeLock(commits) {
  const lines = packages.map(({ name }) => `  ${JSON.stringify(name)}: { "last-good": ${JSON.stringify(commits[name])} }`);
  fs.writeFileSync(lockFile, `{\n${lines.join(",\n")}\n}\n`);
}

const remote = (name) => `https://github.com/${owner}/${name}.git`;

export const latestCommit = ({ name, branch }) => git("ls-remote", "--exit-code", remote(name), `refs/heads/${branch}`).split(/\s/)[0];

export function checkout(name, commit) {
  const directory = path.join(siteRoot, ".sources", name, commit);
  if (fs.existsSync(path.join(directory, "README.md"))) return directory;
  fs.rmSync(directory, { recursive: true, force: true });
  fs.mkdirSync(directory, { recursive: true });
  git("-C", directory, "init", "-q");
  git("-C", directory, "fetch", "-q", "--depth", "1", remote(name), commit);
  git("-C", directory, "checkout", "-q", "FETCH_HEAD");
  return directory;
}

export const convertCommits = (commits) =>
  convertAll(Object.fromEntries(packages.map(({ name }) => [name, checkout(name, commits[name])])));

export function writeSite({ files, navigation }) {
  for (const { name } of packages) fs.rmSync(path.join(siteRoot, "docs", name), { recursive: true, force: true });
  for (const [output, content] of files) {
    const destination = path.join(siteRoot, "docs", output);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, content);
  }
  fs.writeFileSync(path.join(siteRoot, "navigation.json"), `${JSON.stringify(navigation, null, 2)}\n`);
}
