// Vendia · recherche d'objets sur Temu, lancée par VOUS dans Vendia (« Chercher sur Temu »).
// Un seul onglet Temu, ouvert devant vous. Il montre vos recherches l'une après l'autre, avec une pause
// fixe entre deux, et note les articles de chaque page. Vous pouvez l'arrêter à tout moment.
// Il ne clique sur rien et n'achète rien. Si Temu demande une vérification ou une connexion,
// il s'arrête et vous le dit : c'est vous qui la faites, jamais Vendia.
(function (root) {
  "use strict";

  const STATE = "pliChasse";
  const KEPT = "pliTemu";
  const MAX_KEPT = 400;
  const MAX_SEARCHES = 10;
  const PAUSE_SEC = 5;
  const PROBLEMS = ["verification", "connexion", "ailleurs", "vide"];

  const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const searchUrl = (words) => `https://www.temu.com/fr/search_result.html?search_key=${encodeURIComponent(words)}`;
  const active = (s) => !!s && (s.etat === "en_cours" || s.etat === "pause");

  function searchesOf(raw) {
    const out = [];
    for (const r of Array.isArray(raw) ? raw : []) {
      const mots = text(r && r.mots, 80);
      if (mots.length < 2 || out.some((x) => x.mots.toLowerCase() === mots.toLowerCase())) continue;
      out.push({ mots, nom: text(r.nom, 40) || mots, trouves: null });
      if (out.length >= MAX_SEARCHES) break;
    }
    return out;
  }

  function create(raw, origin, now) {
    const recherches = searchesOf(raw);
    if (!recherches.length) return null;
    return { id: now.toString(36), etat: "en_cours", raison: "", i: 0, recherches, total: 0, tabId: null, retour: null, origin, at: now };
  }

  /** Une page vient d'être lue (ou Temu a demandé quelque chose) : le nouvel état. */
  function read(s, msg, fresh, now) {
    if (!active(s) || msg.i !== s.i) return s;
    if (msg.probleme) return { ...s, etat: "pause", raison: PROBLEMS.includes(msg.probleme) ? msg.probleme : "vide", at: now };
    const trouves = Array.isArray(msg.products) ? msg.products.length : 0;
    const again = s.recherches[s.i].trouves != null;
    const recherches = s.recherches.map((r, k) => (k === s.i ? { ...r, trouves } : r));
    // Deux recherches de suite sans rien : la page de Temu a sans doute changé, inutile d'insister.
    const empty = !trouves && s.i > 0 && s.recherches[s.i - 1].trouves === 0;
    return { ...s, recherches, total: s.total + (again ? 0 : trouves), nouveaux: (s.nouveaux || 0) + fresh, etat: empty ? "pause" : "en_cours", raison: empty ? "vide" : "", at: now };
  }

  /** La recherche suivante, ou la fin. */
  function next(s, i, now) {
    if (!s || s.etat !== "en_cours" || i !== s.i) return s;
    return s.i + 1 < s.recherches.length ? { ...s, i: s.i + 1, at: now } : { ...s, etat: "finie", at: now };
  }

  const stop = (s, raison, now) => (active(s) ? { ...s, etat: "arretee", raison, at: now } : s);

  /** Garde les articles lus, sans doublon ; un article déjà gardé reçoit sa fiche si on vient de l'ouvrir. */
  function merge(list, products) {
    const byId = new Map(products.map((p) => [p.id, p]));
    const known = new Set(list.map((p) => p.id));
    const merged = list.map((p) => (byId.has(p.id) ? { ...p, ...byId.get(p.id), specs: byId.get(p.id).specs || p.specs || "", mots: byId.get(p.id).mots || p.mots || "" } : p));
    const fresh = [...byId.values()].filter((p) => !known.has(p.id));
    return { list: [...merged, ...fresh].slice(-MAX_KEPT), added: fresh.length };
  }

  /** Seulement ce dont Vendia a besoin, dans des tailles raisonnables. */
  function clean(raw) {
    const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return (Array.isArray(raw) ? raw : [])
      .filter((p) => p && typeof p.id === "string" && /^\d{6,20}$/.test(p.id) && text(p.title, 200))
      .slice(0, 200)
      .map((p) => ({
        id: p.id, title: text(p.title, 200), price: text(p.price, 20), url: text(p.url, 500), image: text(p.image, 500), sales: text(p.sales, 60),
        rating: num(p.rating), reviews: num(p.reviews), specs: text(p.specs, 1500), local: p.local === true, mots: text(p.mots, 80),
      }));
  }

  /** Ce que la page Vendia a besoin de savoir. */
  const view = (s) => (s ? { id: s.id, etat: s.etat, raison: s.raison, i: s.i, total: s.total, at: s.at, recherches: s.recherches } : null);

  root.VendiaChasse = { STATE, KEPT, MAX_SEARCHES, PAUSE_SEC, searchUrl, active, create, read, next, stop, merge, clean, view };
})(typeof self !== "undefined" ? self : this);
