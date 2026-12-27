import { convertCommits, readLock, writeSite } from "./sources.mjs";

const site = convertCommits(readLock());
writeSite(site);
for (const warning of site.warnings) console.log(`::warning title=Source docs::${warning}`);
for (const [name, { routes }] of Object.entries(site.navigation)) console.log(`${name}: ${routes.length} pages`);
