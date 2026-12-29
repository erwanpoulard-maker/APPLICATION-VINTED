// Vendia · le bouton « garder » sur Temu.
// Ne fait rien tout seul : un bouton apparaît en bas à droite. Quand VOUS cliquez, il note les articles
// de la page (nom, prix, photo, ventes, lien) et Vendia les range dans « Dropshipping ».
// Aucune page n'est ouverte ni chargée à votre place : seulement ce que vous voyez.
(() => {
  if (window.__vendiaTemu) return;
  window.__vendiaTemu = true;
  const S = self.VendiaTemuScan;
  if (!S) return;

  const button = document.createElement("button");
  button.type = "button";
  Object.assign(button.style, {
    position: "fixed", right: "16px", bottom: "16px", zIndex: 2147483646, padding: "13px 18px", borderRadius: "0",
    border: "none", background: "#1d33f0", color: "#fff", font: "700 15px system-ui, sans-serif", cursor: "pointer",
  });
  const label = () => {
    // Pendant une recherche lancée depuis Vendia, son panneau prend la place du bouton.
    button.style.display = document.documentElement.dataset.vendiaChasse ? "none" : "";
    const n = S.scan(document, location).length;
    button.textContent = n ? (n > 1 ? `Vendia : garder ces ${n} articles` : "Vendia : garder cet article") : "Vendia : aucun article visible";
    button.disabled = !n;
    button.style.opacity = n ? "1" : ".6";
  };
  button.addEventListener("click", async () => {
    const products = S.scan(document, location);
    if (!products.length) return;
    button.disabled = true;
    try {
      const r = await chrome.runtime.sendMessage({ type: "temu-keep", products });
      if (!r || r.error) throw new Error("refus");
      button.textContent = r.added ? `✓ ${r.added} ajouté${r.added > 1 ? "s" : ""}. Retrouvez-les dans Vendia` : "✓ Déjà dans Vendia";
    } catch {
      button.textContent = "Extension mise à jour : rechargez la page Temu";
    }
    setTimeout(() => {
      button.disabled = false;
      label();
    }, 3500);
  });
  const mount = () => document.body && !button.isConnected && document.body.appendChild(button);
  mount();
  label();
  // Temu ajoute des articles au fil de la page : le compte se met à jour.
  let timer = null;
  new MutationObserver(() => {
    mount();
    if (timer || button.disabled) return;
    timer = setTimeout(() => {
      timer = null;
      label();
    }, 1200);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
