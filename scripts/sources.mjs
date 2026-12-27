import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hub, owner, packages } from "../packages.mjs";
import { convertAll } from "./convert.mjs";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const siteDirectory = (name) => path.join(repoRoot, "sites", name);
const lockFile = path.join(repoRoot, "sources.lock.json");
export const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

export const readLock = (text = fs.readFileSync(lockFile, "utf8")) =>
  Object.fromEntries(Object.entries(JSON.parse(text)).map(([name, entry]) => [name, entry["last-good"]]));

export function writeLock(commits) {
  const lines = packages.map(({ name }) => `  ${JSON.stringify(name)}: { "last-good": ${JSON.stringify(commits[name])} }`);
  fs.writeFileSync(lockFile, `{\n${lines.join(",\n")}\n}\n`);
}

const remote = (name) => `https://github.com/${owner}/${name}.git`;

export const latestCommit = ({ name, branch }) => git("ls-remote", "--exit-code", remote(name), `refs/heads/${branch}`).split(/\s/)[0];

export function checkout(name, commit) {
  const directory = path.join(repoRoot, ".sources", name, commit);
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

export function writeSites({ sites }) {
  const navigation = { [hub.name]: { routes: ["/"] } };
  for (const [name, { files, routes, sidebar }] of Object.entries(sites)) {
    const docs = path.join(siteDirectory(name), "docs");
    fs.rmSync(docs, { recursive: true, force: true });
    for (const [output, content] of files) {
      const destination = path.join(docs, output);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, content);
    }
    navigation[name] = { routes, sidebar };
  }
  fs.writeFileSync(path.join(repoRoot, "navigation.json"), `${JSON.stringify(navigation, null, 2)}\n`);
}
