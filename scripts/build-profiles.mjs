// Gera public/profiles/profiles.json a partir de:
//  - presets embutidos no cool-retro-term (app/qml/ApplicationSettings.qml)
//  - perfis da comunidade (cool-retro-term-profiles/*.json), baixados de
//    https://github.com/Swordfish90/cool-retro-term/wiki/Third-Party-Themes
// Uso: node scripts/build-profiles.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const qmlPath = join(root, "cool-retro-term/app/qml/ApplicationSettings.qml");
const downloadedDir = join(root, "cool-retro-term-profiles");
const outPath = join(root, "public/profiles/profiles.json");

const profiles = [];

// --- Built-ins: ListElement { text: "..." obj_string: '{...}' builtin: true }
const qml = readFileSync(qmlPath, "utf8");
const re = /ListElement\s*\{\s*text:\s*"([^"]+)"\s*obj_string:\s*'([\s\S]*?)'\s*builtin:\s*true/g;
for (const m of qml.matchAll(re)) {
  profiles.push({ id: "builtin:" + m[1], name: m[1], group: "cool-retro-term", profile: JSON.parse(m[2]) });
}

// --- Comunidade (Third-Party Themes da wiki do cool-retro-term)
for (const file of readdirSync(downloadedDir).filter((f) => f.endsWith(".json")).sort()) {
  const data = JSON.parse(readFileSync(join(downloadedDir, file), "utf8"));
  const name = data.name || basename(file, ".json");
  profiles.push({ id: "downloaded:" + basename(file, ".json"), name, group: "Comunidade", profile: data });
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(profiles, null, 2) + "\n");
console.log(`${profiles.length} perfis -> ${outPath}`);
