// Lit le rapport d'OWASP ZAP et échoue s'il reste une alerte moyenne ou grave qui n'a pas été étudiée.
import { readFileSync } from "node:fs";

/** Alertes étudiées et acceptées : numéro ZAP, début du nom, et pourquoi. */
const ETUDIEES = [
  ["10202", "Absence of Anti-CSRF Tokens", "Next.js refuse les formulaires envoyés depuis un autre site (vérifié par attaques.mjs)"],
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

// Un rapport vide ne vaut rien si une famille d'attaques n'a pas tourné jusqu'au bout.
const journal = readFileSync(process.argv[3], "utf8");
const plan = readFileSync(new URL("./zap.yaml", import.meta.url), "utf8");
const prevues = [...plan.matchAll(/\{ id: (\d+)/g)].length;
const finies = [...journal.matchAll(/completed host\/plugin \S+ \| (\w+) in ([\d.]+)s with (\d+) message/g)];
const coupees = [...journal.matchAll(/(?:skipped|stopped)[^|\n]*\| (\w+)/g)].map((m) => m[1]);
for (const [, nom, s, n] of finies) console.log(`fini     ${nom} : ${n} envois, ${Math.round(Number(s))} s`);
for (const nom of coupees) console.log(`✗ COUPÉE ${nom}`);
console.log(`${finies.length} famille(s) d'attaques sur ${prevues} allées au bout.`);
if (finies.length < prevues) restantes++;

console.log(`${alertes.length} remarque(s), dont ${restantes} point(s) à regarder.`);
process.exit(restantes ? 1 : 0);
