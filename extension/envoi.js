// Vendia · envoi d'objets à VOTRE Gemini, lancé par vous dans Vendia (« Envoyer à Gemini »).
// Un seul onglet Gemini, ouvert devant vous, sur votre compte. Pour chaque objet : une nouvelle discussion,
// la photo de l'objet et votre prompt mot pour mot, puis l'image créée revient se ranger dans Vendia.
// Une pause fixe entre deux objets. Vous pouvez arrêter à tout moment.
(function (root) {
  "use strict";

  const STATE = "pliGemini";
  const NEW_CHAT = "https://gemini.google.com/app";
  const MAX_OBJECTS = 10;
  const PAUSE_SEC = 8;
  const PROBLEMS = ["connexion", "illisible", "photo", "prompt", "sans_image", "lent", "vendia"];

  const UUID = /^[0-9a-f-]{36}$/i;
  /** Où revenir dans Vendia à la fin : seulement une page qui lance des envois. */
  const PAGES = /^\/(recherche\/mise-en-vente|articles\/mannequin(\?d=[A-Za-z0-9,-]{1,4000})?)$/;

  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const active = (s) => !!s && (s.etat === "en_cours" || s.etat === "pause");
  const mark = (s, etat) => s.objets.map((o, k) => (k === s.i ? { ...o, etat } : o));

  /** Photo mannequin : vos vraies photos du vêtement (avant, arrière) et le texte de cet article, avec ses mesures. */
  function mannequin(o) {
    const photos = Array.isArray(o.photos) ? [...new Set(o.photos.filter((p) => typeof p === "string" && UUID.test(p)))].slice(0, 2) : [];
    const ok = photos.length > 0 && typeof o.texte === "string" && !!o.texte.trim();
    return ok ? { source: "mannequin", photos, texte: o.texte.slice(0, 9000) } : null;
  }

  function create(raw, prompt, origin, now, page) {
    const objets = [];
    for (const o of Array.isArray(raw) ? raw : []) {
      const id = o && typeof o.id === "string" && UUID.test(o.id) ? o.id : null;
      if (!id || objets.some((x) => x.id === id)) continue;
      const porte = o.source === "mannequin" ? mannequin(o) : null;
      if (o.source === "mannequin" && !porte) continue;
      // source « photo » : une de vos photos, dont Gemini refait le fond. Sinon, la photo Temu de l'objet.
      objets.push({ id, nom: text(o.nom, 80) || "objet", etat: "attente", ...(porte || (o.source === "photo" ? { source: "photo" } : {})) });
      if (objets.length >= MAX_OBJECTS) break;
    }
    // Le prompt est gardé tel qu'il a été écrit : rien n'y est ajouté ni corrigé.
    if (!objets.length || typeof prompt !== "string" || !prompt.trim()) return null;
    return { id: now.toString(36), etat: "en_cours", raison: "", i: 0, objets, prompt: prompt.slice(0, 8000), tabId: null, retour: null, page: typeof page === "string" && PAGES.test(page) ? page : "/recherche/mise-en-vente", origin, at: now };
  }

  /** L'image de l'objet en cours est rangée dans Vendia. */
  const done = (s, i, now) => (active(s) && i === s.i ? { ...s, etat: "en_cours", raison: "", objets: mark(s, "fait"), at: now } : s);

  /** Vendia a écarté l'image : l'article n'y est plus le même. Votre photo n'a pas changé. */
  const refused = (s, i, raison, now) =>
    active(s) && i === s.i ? { ...s, etat: "en_cours", raison: "", objets: s.objets.map((o, k) => (k === i ? { ...o, etat: "refusee", raison: text(raison, 200) } : o)), at: now } : s;

  /** Gemini demande quelque chose, ou quelque chose a manqué. */
  function trouble(s, i, raison, now) {
    if (!active(s) || i !== s.i) return s;
    const why = PROBLEMS.includes(raison) ? raison : "illisible";
    if (why !== "sans_image") return { ...s, etat: "pause", raison: why, at: now };
    // Gemini a répondu par du texte : on passe au suivant, sauf si c'est le dernier ou le deuxième de suite (limite atteinte ?).
    const twice = s.i > 0 && s.objets[s.i - 1].etat === "sans_image";
    const wait = twice || s.i + 1 >= s.objets.length;
    return { ...s, objets: mark(s, "sans_image"), etat: wait ? "pause" : "en_cours", raison: wait ? why : "", at: now };
  }

  /** Le même objet, à refaire. */
  const again = (s, now) => (active(s) ? { ...s, etat: "en_cours", raison: "", objets: mark(s, "attente"), at: now } : s);

  /** L'objet suivant, ou la fin. */
  function next(s, i, now) {
    if (!s || s.etat !== "en_cours" || i !== s.i) return s;
    return s.i + 1 < s.objets.length ? { ...s, i: s.i + 1, at: now } : { ...s, etat: "finie", at: now };
  }

  const stop = (s, raison, now) => (active(s) ? { ...s, etat: "arretee", raison, at: now } : s);

  /** Ce que la page Vendia et l'onglet Gemini ont besoin de savoir. */
  const shown = ({ id, nom, etat, source, raison }) => ({ id, nom, etat, ...(source ? { source } : {}), ...(raison ? { raison } : {}) });
  const view = (s) => (s ? { id: s.id, etat: s.etat, raison: s.raison, i: s.i, at: s.at, objets: s.objets.map(shown) } : null);
  /** Ce qui part à Gemini pour cet objet. */
  const textOf = (s) => s.objets[s.i].texte || s.prompt;

  root.VendiaEnvoi = { STATE, NEW_CHAT, MAX_OBJECTS, PAUSE_SEC, active, create, done, refused, trouble, again, next, stop, view, textOf };
})(typeof self !== "undefined" ? self : this);
