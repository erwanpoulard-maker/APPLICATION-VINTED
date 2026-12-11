// Emballe le dossier extension/ en public/pli-extension.zip (lancé avant chaque build).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildZip } from "../src/lib/extension/zip.ts";

const root = join(import.meta.dirname, "..");
const src = join(root, "extension");
const files = readdirSync(src).filter((f) => !f.startsWith(".")).sort();
const zip = buildZip(files.map((f) => ({ name: `pli-extension/${f}`, data: readFileSync(join(src, f)) })));
mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public", "pli-extension.zip"), zip);
console.log(`pli-extension.zip : ${files.length} fichiers, ${Math.round(zip.length / 1024)} Ko`);
