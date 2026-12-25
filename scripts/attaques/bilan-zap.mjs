// Lit le rapport d'OWASP ZAP et échoue s'il reste une alerte moyenne ou grave qui n'a pas été étudiée.
import { readFileSync } from "node:fs";

/** Alertes étudiées et acceptées : numéro ZAP, début du nom, et pourquoi. */
const ETUDIEES = [
  ["10055", "CSP: script-src unsafe-inline", "Next.js écrit des scripts dans les pages préparées à l'avance (voir src/lib/security/headers.ts)"],
  ["10055", "CSP: style-src unsafe-inline", "styles posés par les pages, sans pouvoir d'exécution"],
  ["10055", "CSP: Wildcard Directive", "images des produits suivis, venues de plusieurs adresses Temu"],
];

const sites = [JSON.parse(readFileSync(process.argv[2], "utf8")).site].flat();
const alertes = sites.flatMap((s) => s.alerts ?? []);
if (!sites.length) throw new Error("Rapport vide : ZAP n'a rien visité");
let restantes = 0;
for (const a of alertes.sort((x, y) => y.riskcode - x.riskcode)) {
  const grave = Number(a.riskcode) >= 2;
  const vue = ETUDIEES.find(([id, nom]) => id === a.pluginid && a.name.startsWith(nom));
  if (grave && !vue) restantes++;
  const ex = a.instances?.[0];
  console.log(`${grave ? (vue ? "étudiée " : "✗ À VOIR") : "info    "} ${a.riskdesc} · ${a.name} [${a.pluginid}] ×${a.count}${vue ? ` (${vue[2]})` : ex ? ` · ${ex.method} ${ex.uri} ${ex.param ?? ""}` : ""}`);
}
console.log(`${alertes.length} remarque(s), dont ${restantes} moyenne(s) ou grave(s) à regarder.`);
process.exit(restantes ? 1 : 0);
