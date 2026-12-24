// Emballe le dossier extension/ en public/pli-extension.zip (lancé avant chaque build).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildZip } from "../src/lib/extension/zip.ts";

const root = join(import.meta.dirname, "..");
const src = join(root, "extension");
const files = readdirSync(src).filter((f) => !f.startsWith(".")).sort();

/** « localhost » sert aux essais sur le PC de développement : l'extension livrée ne parle qu'au vrai site. */
function shipped(file: string): Uint8Array {
  const data = readFileSync(join(src, file));
  if (file !== "manifest.json") return data;
  const local = (url: string) => url.startsWith("http://localhost");
  const m = JSON.parse(data.toString("utf8"));
  m.host_permissions = m.host_permissions.filter((u: string) => !local(u));
  for (const c of m.content_scripts) c.matches = c.matches.filter((u: string) => !local(u));
  return Buffer.from(JSON.stringify(m, null, 2) + "\n");
}

const zip = buildZip(files.map((f) => ({ name: `pli-extension/${f}`, data: shipped(f) })));
mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public", "pli-extension.zip"), zip);
console.log(`pli-extension.zip : ${files.length} fichiers, ${Math.round(zip.length / 1024)} Ko`);
