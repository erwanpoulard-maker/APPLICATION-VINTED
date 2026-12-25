// Imite Supabase devant une base de test (connexion, fichiers, API), pour attaquer une copie de Vendia
// sans jamais toucher au vrai site. Le jeton reçu est vérifié et transmis tel quel : une personne
// non connectée l'est vraiment, et les règles RLS s'appliquent comme en vrai.
import crypto from "node:crypto";
import http from "node:http";
import { A, B, lireJeton } from "./jetons.mjs";

const json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const personne = (req) => lireJeton((req.headers.authorization ?? "").replace(/^Bearer /i, ""));

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const qui = personne(req);
    if (url.pathname === "/auth/v1/user") {
      if (!qui) return json(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
      return json(res, 200, { id: qui.sub, aud: "authenticated", role: "authenticated", email: { [A]: "a@example.test", [B]: "b@example.test" }[qui.sub], app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" });
    }
    if (url.pathname.startsWith("/auth/v1/")) return json(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    if (url.pathname.startsWith("/storage/v1/")) return json(res, 404, { statusCode: "404", error: "not_found", message: "Object not found" });
    if (url.pathname.startsWith("/rest/v1")) {
      const headers = { ...req.headers, host: "localhost:3001" };
      // Comme Supabase : la clé publique seule vaut « non connecté ».
      if (headers.authorization === `Bearer ${headers.apikey}`) delete headers.authorization;
      const p = http.request({ host: "127.0.0.1", port: 3001, path: req.url.slice("/rest/v1".length) || "/", method: req.method, headers }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      p.on("error", () => json(res, 502, { message: "base injoignable" }));
      req.pipe(p);
      return;
    }
    json(res, 404, { requete: crypto.randomUUID() });
  })
  .listen(54321, "127.0.0.1", () => console.log("passerelle prête"));
