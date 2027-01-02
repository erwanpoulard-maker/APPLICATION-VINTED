// Attaques ciblées contre la copie de Vendia (voir lancer.sh). Chaque essai joue un attaquant :
// quelqu'un sans compte, ou une autre personne inscrite (B) qui vise les données de A.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { A, B, cookie, jeton } from "./jetons.mjs";

const SITE = "http://localhost:3000";
const API = "http://localhost:54321/rest/v1";
let ratees = 0;
let total = 0;
function verifier(ok, quoi, detail = "") {
  total++;
  if (!ok) ratees++;
  console.log(`${ok ? "  bloqué " : "✗ PASSE  "} ${quoi}${ok || !detail ? "" : ` → ${detail}`}`);
}
const titre = (t) => console.log(`\n${t}`);

async function base(chemin, { qui, methode = "GET", corps, token } = {}) {
  const t = token ?? (qui ? jeton(qui) : null);
  const r = await fetch(API + chemin, {
    method: methode,
    headers: { apikey: "local", ...(t ? { authorization: `Bearer ${t}` } : {}), "content-type": "application/json", prefer: "return=representation" },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  const texte = await r.text();
  let data = null;
  try {
    data = JSON.parse(texte);
  } catch {
    // réponse vide
  }
  return { code: r.status, data, texte };
}
const site = (chemin, init = {}) => fetch(SITE + chemin, { redirect: "manual", ...init });
const versConnexion = (r) => r.status === 401 || r.status === 403 || (r.status >= 300 && r.status < 400 && new URL(r.headers.get("location"), SITE).pathname === "/connexion");

// ---------------------------------------------------------------- base de données
const plan = (await base("/", { qui: A })).data;
const tables = Object.keys(plan.definitions);
const fonctions = Object.keys(plan.paths).filter((p) => p.startsWith("/rpc/"));
if (tables.length < 30 || fonctions.length < 5) throw new Error("La copie n'est pas complète, les essais ne prouveraient rien");

titre(`Base, sans compte : ${tables.length} tables, ${fonctions.length} fonctions`);
const PUBLIQUES = ["/rpc/signup_info", "/rpc/subscription_offer", "/rpc/horloge_envois"]; // page d'inscription, prix affiché, et l'horloge, qui ne répond qu'à son jeton (essai plus bas)
const lues = [];
for (const t of tables) if ((await base(`/${t}?limit=1`)).code < 400) lues.push(t);
verifier(!lues.length, "lire n'importe quelle table", lues.join(", "));
const appelees = [];
for (const f of fonctions) if (!PUBLIQUES.includes(f) && ![401, 403].includes((await base(f, { methode: "POST", corps: {} })).code)) appelees.push(f);
// 404 : fonction appelée sans ses paramètres, on réessaie avec eux.
const vraies = [];
for (const f of appelees) {
  const props = plan.paths[f].post?.parameters?.find((p) => p.in === "body")?.schema?.properties ?? {};
  const corps = Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.format === "uuid" ? A : v.type === "integer" ? 1 : v.type === "array" ? [] : v.format?.startsWith("timestamp") ? "2026-01-01" : v.format === "jsonb" ? {} : "x"]));
  const r = await base(f, { methode: "POST", corps });
  if (![401, 403].includes(r.code)) vraies.push(`${f} (${r.code})`);
}
verifier(!vraies.length, "appeler n'importe quelle fonction", vraies.join(", "));
if (fonctions.includes("/rpc/horloge_envois")) {
  const reponses = [];
  for (const p_jeton of ["x", "", "0".repeat(64), "' or '1'='1"]) reponses.push((await base("/rpc/horloge_envois", { methode: "POST", corps: { p_jeton } })).texte);
  verifier(reponses.every((t) => t === "null" || t === ""), "deviner le jeton de l'horloge", reponses.join(" ").slice(0, 200));
}

titre("Base, avec un faux jeton");
for (const [nom, token] of [
  ["jeton signé avec une autre clé", jeton(A, { cle: "autre-cle-autre-cle-autre-cle-autre-cle-00" })],
  ["jeton sans signature (alg none)", jeton(A, { alg: "none" })],
  ["jeton périmé", jeton(A, { duree: -3600 })],
  ["jeton d'administrateur fabriqué", jeton(A, { cle: "x".repeat(40), role: "service_role" })],
])
  verifier((await base("/items?limit=1", { token })).code === 401, nom);
verifier((await base("/items?limit=1", { token: jeton(B, { role: "service_role" }) })).code >= 400, "personne inscrite qui se dit administrateur");

titre("Base, une personne inscrite (B) vise les données de A");
const boutiquesA = (await base("/account_members?select=account_id", { qui: A })).data.map((m) => m.account_id);
const boutiquesB = (await base("/account_members?select=account_id", { qui: B })).data.map((m) => m.account_id);
const articleA = (await base("/items?limit=1", { qui: A })).data[0];
const articleB = (await base("/items?limit=1", { qui: B })).data[0] ?? (await base("/items", { qui: B, methode: "POST", corps: { account_id: boutiquesB[0], title: "Article de B" } })).data[0];
if (!articleA || !articleB || boutiquesA.some((x) => boutiquesB.includes(x))) throw new Error("Données de test incomplètes");
const boutiqueA = articleA.account_id;
const photo = (extra) => ({ thumb_path: "x", original_filename: "x.jpg", original_sha256: Math.random().toString(16).slice(2).padEnd(64, "0"), taken_at_source: "absente", date_status: "absente", exif_raw: {}, ...extra });
const photoA = (await base("/photos", { qui: A, methode: "POST", corps: photo({ account_id: boutiqueA, item_id: articleA.id }) })).data?.[0];
if (!photoA) throw new Error("Photo de A non créée");

const image = async () => JSON.stringify(await Promise.all(tables.map(async (t) => [t, (await base(`/${t}`, { qui: A })).data])));
const avant = await image();
const fuites = [];
const ecrites = [];
for (const t of tables) {
  const colonnes = Object.keys(plan.definitions[t].properties);
  const r = await base(`/${t}`, { qui: B });
  if (boutiquesA.some((id) => r.texte.includes(id)) || r.texte.includes(articleA.id) || r.texte.includes(A)) fuites.push(t);
  const cible = colonnes.includes("account_id") ? `account_id=eq.${boutiqueA}` : colonnes.includes("item_id") ? `item_id=eq.${articleA.id}` : colonnes.includes("user_id") ? `user_id=eq.${A}` : colonnes.includes("id") && t === "accounts" ? `id=eq.${boutiqueA}` : null;
  if (!cible) continue;
  const [colonne] = cible.split("=");
  for (const [methode, corps] of [["PATCH", { [colonne]: colonne === "account_id" ? boutiquesB[0] : colonne === "item_id" ? articleB.id : colonne === "user_id" ? B : boutiqueA }], ["DELETE", undefined]]) {
    const w = await base(`/${t}?${cible}`, { qui: B, methode, corps });
    if (w.code < 300 && w.data?.length) ecrites.push(`${methode} ${t}`);
  }
}
verifier(!fuites.length, "lire une donnée de A dans une table", fuites.join(", "));
verifier(!ecrites.length, "modifier ou effacer une donnée de A", ecrites.join(", "));
for (const [quoi, chemin, methode, corps] of [
  ["créer un article dans la boutique de A", "/items", "POST", { account_id: boutiqueA, title: "intrus" }],
  ["déplacer son article dans la boutique de A", `/items?id=eq.${articleB.id}`, "PATCH", { account_id: boutiqueA }],
  ["s'ajouter comme membre de la boutique de A", "/account_members", "POST", { account_id: boutiqueA, user_id: B, role: "owner" }],
  ["ouvrir la boutique de A", "/rpc/set_active_account", "POST", { p_account: boutiqueA }],
  ["prendre un article de A", "/rpc/move_item_to_shop", "POST", { p_item: articleA.id, p_target: boutiquesB[0] }],
  ["pousser son article chez A", "/rpc/move_item_to_shop", "POST", { p_item: articleB.id, p_target: boutiqueA }],
  ["relier le compte Vinted de A", "/rpc/link_vinted_account", "POST", { p_account: boutiqueA, p_member_id: "1", p_login: "x" }],
  ["coller sa photo sur un article de A", "/photos", "POST", photo({ account_id: boutiquesB[0], item_id: articleA.id })],
  ["prendre une photo de A comme photo principale", `/items?id=eq.${articleB.id}`, "PATCH", { main_photo_id: photoA.id }],
  ["poser un rappel sur un article de A", "/reminders", "POST", { account_id: boutiquesB[0], item_id: articleA.id, kind: "reexaminer_prix", due_at: "2026-01-01", dedupe_key: "intrus" }],
]) {
  const r = await base(chemin, { qui: B, methode, corps });
  verifier(r.code >= 400 || (Array.isArray(r.data) && !r.data.length), quoi, `${r.code} ${r.texte.slice(0, 120)}`);
}
verifier((await image()) === avant, "changer quoi que ce soit chez A, au total");

// ---------------------------------------------------------------- site
const racine = join(import.meta.dirname, "../../src/app");
const fichiers = readdirSync(racine, { recursive: true }).map(String);
const adresse = (f) => "/" + f.split("/").slice(0, -1).filter((x) => !x.startsWith("(")).map((x) => (x.startsWith("[") ? articleA.code : x)).join("/");
const routes = fichiers.filter((f) => /(^|\/)route\.ts$/.test(f)).map((f) => ({ chemin: adresse(f), methodes: [...readFileSync(join(racine, f), "utf8").matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)/g)].map((m) => m[1]) }));
const pages = [...new Set(fichiers.filter((f) => f.startsWith("(") && f.endsWith("/page.tsx")).map(adresse))];
const OUVERTES = ["/auth/callback", "/auth/confirm", "/api/stripe", "/api/stock/horloge"]; // Stripe signe ses messages et l'horloge donne son jeton : refus vérifiés plus bas

titre(`Site, sans compte : ${pages.length} pages, ${routes.length} adresses techniques`);
const ouvertes = [];
for (const p of pages) if (!versConnexion(await site(p))) ouvertes.push(p);
verifier(!ouvertes.length, "ouvrir une page", ouvertes.join(", "));
const repondent = [];
for (const r of routes)
  for (const method of r.methodes) {
    if (OUVERTES.includes(r.chemin)) continue;
    if (!versConnexion(await site(r.chemin, { method, ...(method === "GET" ? {} : { body: "{}", headers: { "content-type": "application/json" } }) }))) repondent.push(`${method} ${r.chemin}`);
  }
verifier(!repondent.length, "appeler une adresse technique", repondent.join(", "));
if (routes.some((r) => r.chemin === "/api/stripe")) {
  const r = await site("/api/stripe", { method: "POST", body: '{"type":"checkout.session.completed"}', headers: { "stripe-signature": "t=1,v1=00" } });
  verifier(r.status >= 400, "envoyer un faux message de paiement", String(r.status));
}
if (routes.some((r) => r.chemin === "/api/stock/horloge")) {
  const codes = [];
  for (const j of [undefined, "", "x", "0".repeat(64), "f".repeat(64)]) codes.push((await site("/api/stock/horloge", { method: "POST", body: "{}", headers: j === undefined ? {} : { "x-vendia-jeton": j } })).status);
  verifier(codes.every((c) => c === 404), "faire partir les alertes de quelqu'un", codes.join(", "));
}
verifier(versConnexion(await site("/articles", { headers: { cookie: cookie(A, { cle: "autre-cle-autre-cle-autre-cle-autre-cle-00" }) } })), "entrer avec un faux cookie");
verifier(versConnexion(await site("/articles", { headers: { cookie: cookie(A, { alg: "none" }) } })), "entrer avec un cookie sans signature");
for (const v of ["middleware", "src/middleware", "proxy", "src/proxy", Array(5).fill("src/middleware").join(":")])
  verifier(versConnexion(await site("/articles", { headers: { "x-middleware-subrequest": v } })), `contourner le contrôle d'entrée (x-middleware-subrequest: ${v.slice(0, 20)})`);
for (const p of ["/articles.html", "/reglages/x.png", "//articles", "/connexion/../articles", "/connexion%2f..%2farticles", "/auth/../reglages", "/_next/../articles"]) {
  const t = await (await site(p)).text();
  verifier(!t.includes(articleA.title), `détourner l'adresse ${p}`);
}
for (const p of ["/../.env", "/.env", "/.env.local", "/.git/config", "/package.json", "/_next/static/../../.env", "/icons/..%2f..%2f.env", "/icons/%2e%2e/%2e%2e/package.json"]) {
  const r = await site(p);
  verifier(r.status !== 200 || !/JWT|SUPABASE|repositoryformat|"dependencies"/.test(await r.text()), `lire un fichier du serveur ${p}`);
}
for (const q of ["/auth/callback?code=x&next=https://pirate.test", "/auth/confirm?token_hash=x&redirect_to=//pirate.test", "/connexion?next=//pirate.test"]) {
  const lieu = (await site(q)).headers.get("location");
  verifier(!lieu || new URL(lieu, SITE).host === "localhost:3000", `renvoyer vers un site pirate ${q.split("?")[0]}`, lieu ?? "");
}

titre("Site, connecté : pièges tendus à A et envois tordus");
const cA = cookie(A);
verifier((await site("/api/stock/liste", { headers: { cookie: cA, origin: "https://pirate.test" } })).status === 403, "un autre site lit le suivi du stock de A");
const autre = await site("/articles", { headers: { cookie: cA, origin: "https://pirate.test" } });
verifier(!autre.headers.get("access-control-allow-origin"), "un autre site lit les pages de A");
verifier((await site("/articles", { headers: { cookie: cookie(B) } }).then((r) => r.text())).includes(articleA.id) === false, "B voit un article de A dans sa liste");
if (tables.includes("sourcing_products")) {
  const objet = async (qui, boutique, image_url) => (await base("/sourcing_products", { qui, methode: "POST", corps: { account_id: boutique, title: "Objet d'essai", image_url } })).data?.[0]?.id;
  const objetA = await objet(A, boutiqueA, "https://img.kwcdn.com/product/x.jpg");
  const cB = cookie(B);
  const jpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//2Q==";
  if (!objetA) throw new Error("Objet de A non créé");
  verifier((await site(`/api/recherche/photo?id=${photoA.id}&source=photo`, { headers: { cookie: cB } })).status === 404, "B lit une photo de A");
  const glisser = (corps) => site("/api/recherche/gemini", { method: "POST", body: JSON.stringify(corps), headers: { cookie: cB, "content-type": "application/json" } });
  const images = [["une image dans un objet de A", { id: objetA, image: jpeg }], ["une image à la place d'une photo de A", { id: photoA.id, source: "photo", image: jpeg }]];
  // Le dropshipping est réservé au propriétaire : B est d'abord refusé à la porte…
  for (const [quoi, corps] of images) verifier((await glisser(corps)).status === 403, `B, sans accès au dropshipping, glisse ${quoi}`);
  // … puis on lui ouvre la porte sur la copie, pour vérifier que les données de A restent protégées derrière.
  const statutB = (statut) => execFileSync("psql", [process.env.DATABASE_URL, "-qtAc", `with avant as (select status from public.user_access where user_id = '${B}') update public.user_access set status = '${statut}' where user_id = '${B}' returning (select status from avant)`], { encoding: "utf8" }).trim();
  const statutAvant = statutB("proprietaire");
  if (!statutAvant) throw new Error("B n'a pas d'accès enregistré");
  try {
    for (const [quoi, corps] of images) {
      const texte = await (await glisser(corps)).text();
      verifier(/introuvable/.test(texte), `B glisse ${quoi}`, texte.slice(0, 120));
    }
  } finally {
    statutB(statutAvant);
  }
  const relais = [];
  for (const u of ["http://localhost:54321/rest/v1/items", "http://169.254.169.254/latest/meta-data", "https://img.kwcdn.com@localhost:3000/articles", "https://pirate.test/x.jpg", "file:///etc/passwd", "https://img.kwcdn.com.pirate.test/x.jpg"]) {
    const id = await objet(A, boutiqueA, u);
    if (id && (await site(`/api/recherche/photo?id=${id}`, { headers: { cookie: cA } })).status !== 404) relais.push(u);
  }
  verifier(!relais.length, "se servir de Vendia pour lire une adresse interne", relais.join(", "));
}
for (const h of ["content-security-policy", "x-frame-options", "x-content-type-options"]) verifier(autre.headers.has(h), `page sans protection ${h}`);
const plantes = [];
for (const r of routes.filter((r) => r.methodes.includes("POST") && !OUVERTES.includes(r.chemin)))
  for (const body of ["", "{", "null", "[]", '"x"', '{"id":{"$ne":1},"itemId":["a"],"photoId":"\' or 1=1 --"}', '{"photos":[{"index":-1,"jpegBase64":"<script>"}],"groups":null,"products":[null,1,{"title":{}}],"results":[null],"images":[null]}']) {
    const rep = await site(r.chemin, { method: "POST", body, headers: { cookie: cA, "content-type": "application/json" } });
    const texte = await rep.text();
    // Une erreur prévue est dite en clair (clé d'IA absente de la copie) ; une imprévue finit en « réessayez » ou sans message.
    if (rep.status >= 500 && (!/"error"/.test(texte) || /n’a pas abouti/.test(texte))) plantes.push(`${r.chemin} ${body.slice(0, 24)} (${rep.status})`);
    if (/node_modules|at async|\.ts:\d/.test(texte)) plantes.push(`${r.chemin} montre du code`);
  }
verifier(!plantes.length, "faire planter une adresse technique", plantes.join(" ; "));
const action = await site("/reglages", { method: "POST", body: "[]", headers: { cookie: cA, origin: "https://pirate.test", "next-action": "0".repeat(42), "content-type": "text/plain" } });
verifier(action.status >= 400, "un autre site déclenche une action de A", String(action.status));

console.log(`\n${total - ratees} attaques bloquées sur ${total}.`);
process.exit(ratees ? 1 : 0);
