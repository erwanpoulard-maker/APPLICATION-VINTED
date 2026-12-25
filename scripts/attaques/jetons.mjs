// Jetons de connexion des deux personnes de test. Le secret est tiré au hasard à chaque séance d'attaques.
import crypto from "node:crypto";

export const A = "11111111-1111-1111-1111-111111111111";
export const B = "22222222-2222-2222-2222-222222222222";

const secret = process.env.JWT_TEST;
if (!secret) throw new Error("JWT_TEST manquant (voir lancer.sh)");
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const signer = (texte, cle) => crypto.createHmac("sha256", cle).update(texte).digest("base64url");

export function jeton(sub, { cle = secret, alg = "HS256", duree = 86400, role = "authenticated" } = {}) {
  const exp = Math.floor(Date.now() / 1000) + duree;
  const texte = `${b64({ alg, typ: "JWT" })}.${b64({ sub, role, exp, aud: "authenticated" })}`;
  return `${texte}.${alg === "none" ? "" : signer(texte, cle)}`;
}

/** Contenu d'un jeton valable, sinon null. */
export function lireJeton(t) {
  const [h, p, s] = t.split(".");
  if (!h || !p || !s) return null;
  const attendu = Buffer.from(signer(`${h}.${p}`, secret));
  const recu = Buffer.from(s);
  if (attendu.length !== recu.length || !crypto.timingSafeEqual(attendu, recu)) return null;
  const c = JSON.parse(Buffer.from(p, "base64url").toString());
  return c.exp > Date.now() / 1000 ? c : null;
}

/** Cookie posé par Vendia pour cette personne. */
export function cookie(sub, options) {
  const access_token = jeton(sub, options);
  const expires_in = options?.duree ?? 86400;
  const session = { access_token, refresh_token: "x", expires_at: Math.floor(Date.now() / 1000) + expires_in, expires_in, token_type: "bearer", user: { id: sub, email: "a@example.test" } };
  return `sb-localhost-auth-token=base64-${b64(session)}`;
}

if (process.argv[2] === "cookie") console.log(cookie(A));
