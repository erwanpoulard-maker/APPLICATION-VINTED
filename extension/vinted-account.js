// Vendia · quel compte Vinted est ouvert dans cet onglet ?
// Lu dans la page elle-même (le numéro et le pseudo du compte connecté, que Vinted met dans
// sa page). Aucun appel à Vinted, aucun cookie lu.
// Quand vous ouvrez une page Vinted, le compte connecté est noté sur ce PC : à la prochaine
// ouverture de Vendia, un compte encore inconnu reçoit sa boutique (Boutique 2, 3…).
(() => {
  if (window.__vendiaVintedMe) return;
  window.__vendiaVintedMe = function vintedMe() {
    let id = "";
    let login = "";
    for (const s of document.scripts) {
      const t = s.textContent;
      if (!t || t.length < 20) continue;
      if (!login) {
        // Objet du compte connecté : user → id, anon_id, login (pseudo)
        const m = t.match(/\\?"user\\?"\s*:\s*\{\s*\\?"id\\?"\s*:\s*(\d{1,20})\s*,[^{}]{0,400}?\\?"login\\?"\s*:\s*\\?"([^"\\]{1,80})/);
        if (m) {
          id = id || m[1];
          if (m[1] === id) login = m[2];
        }
      }
      if (!id) {
        const m = t.match(/\\?"userId\\?"\s*:\s*\\?"?(\d{1,20})/);
        if (m) id = m[1];
      }
      if (id && login) break;
    }
    if (!login) {
      const img = document.querySelector('#user-menu-button img[alt], [data-testid="user-menu-button"] img[alt]');
      if (img) login = (img.getAttribute("alt") || "").slice(0, 80);
    }
    return id ? { id, login } : null;
  };

  // Compte vu sur Vinted → noté pour Vendia (une seule fois par compte, sauf changement de pseudo).
  const SEEN_KEY = "pliVintedSeen";
  async function remember() {
    let me = null;
    try {
      me = window.__vendiaVintedMe();
    } catch {
      return false;
    }
    if (!me || !me.id) return false;
    try {
      const { [SEEN_KEY]: seen = {} } = await chrome.storage.local.get(SEEN_KEY);
      const old = seen[me.id];
      if (old && (old.login || "") === (me.login || "")) return true;
      seen[me.id] = { login: me.login || "", at: Date.now(), synced: false };
      await chrome.storage.local.set({ [SEEN_KEY]: seen });
    } catch {
      // extension en cours de rechargement
    }
    return true;
  }
  remember().then((ok) => {
    if (!ok) setTimeout(remember, 4000);
  });
})();
