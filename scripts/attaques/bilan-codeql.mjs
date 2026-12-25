// Lit le résultat de CodeQL et échoue s'il reste une faille possible qui n'a pas été étudiée.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Alertes étudiées une par une et sans danger ici : règle + fichier, et pourquoi. */
const ETUDIEES = [
  ["js/request-forgery", "src/app/(app)/recherche/stock/actions.ts", "l'adresse vient de parseTemuLink, qui n'accepte que temu.to et temu.com, à chaque redirection"],
  ["js/missing-origin-check", "src/lib/photos/detourage/detourage.worker.ts", "fil de travail privé de la page : aucun autre site ne peut lui écrire"],
  ["js/user-controlled-bypass", "src/app/auth/confirm/route.ts", "le code reçu est vérifié par Supabase, la condition évite seulement un appel inutile"],
];

const dossier = process.argv[2];
let restantes = 0;
for (const f of readdirSync(dossier).filter((x) => x.endsWith(".sarif")))
  for (const run of JSON.parse(readFileSync(join(dossier, f), "utf8")).runs) {
    const regles = [run.tool.driver, ...(run.tool.extensions ?? [])].flatMap((t) => t.rules ?? []);
    for (const r of run.results) {
      const gravite = Number(regles.find((x) => x.id === r.ruleId)?.properties?.["security-severity"] ?? 0);
      if (!gravite) continue;
      const lieu = r.locations[0].physicalLocation;
      const fichier = decodeURIComponent(lieu.artifactLocation.uri);
      const vue = ETUDIEES.find(([regle, ou]) => regle === r.ruleId && ou === fichier);
      if (!vue) restantes++;
      console.log(`${vue ? "étudiée " : "✗ À VOIR"} ${gravite} ${r.ruleId} ${fichier}:${lieu.region?.startLine ?? "?"}${vue ? ` (${vue[2]})` : ""}`);
    }
  }
console.log(`${restantes} faille(s) possible(s) à regarder.`);
process.exit(restantes ? 1 : 0);
