// Vendia · quel compte Vinted est ouvert dans cet onglet ?
// Lu dans la page elle-même (le numéro et le pseudo du compte connecté, que Vinted met dans
// sa page), seulement au moment où vous remplissez une annonce ou gardez un bordereau.
// Aucun appel à Vinted, aucun cookie lu, rien en arrière-plan.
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
})();
