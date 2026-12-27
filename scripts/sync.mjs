import { convertCommits, readLock, writeSites } from "./sources.mjs";

const converted = convertCommits(readLock());
writeSites(converted);
for (const warning of converted.warnings) console.log(`::warning title=Source docs::${warning}`);
for (const [name, { routes }] of Object.entries(converted.sites)) console.log(`${name}: ${routes.length} pages`);
