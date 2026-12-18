// Vendia · relevé des prix d'une recherche Vinted, pour la recherche de produits.
// Ne fait rien tout seul : sur une page de recherche Vinted (« Vérifier sur Vinted » dans Vendia),
// un bouton apparaît. Quand VOUS cliquez, il note les prix des annonces AFFICHÉES et les garde ;
// Vendia s'en sert à la place de son estimation. Aucune autre page n'est chargée.
(() => {
  if (window.__vendiaPrices) return;
  window.__vendiaPrices = true;
  const KEY = "pliVintedPrices";
  const MAX = 50;

  const query = () => new URLSearchParams(location.search).get("search_text") || "";
  const onCatalog = () => location.pathname.startsWith("/catalog") && query().trim().length > 1;

  function prices() {
    const nodes = document.querySelectorAll('[data-testid$="--price-text"]');
    return [...nodes]
      .filter((n) => !n.closest('[data-testid*="closet"], [data-testid*="promoted"]'))
      .map((n) => (n.innerText || "").trim())
      .filter((t) => /\d/.test(t))
      .slice(0, 200);
  }

  async function keep() {
    const entry = { query: query().trim().slice(0, 120), prices: prices(), at: Date.now() };
    const { [KEY]: list = [] } = await chrome.storage.local.get(KEY);
    const next = [...list.filter((s) => s.query.toLowerCase() !== entry.query.toLowerCase()), entry].slice(-MAX);
    await chrome.storage.local.set({ [KEY]: next });
    return entry.prices.length;
  }

  const button = document.createElement("button");
  button.type = "button";
  Object.assign(button.style, {
    position: "fixed", left: "16px", bottom: "16px", zIndex: 2147483646, padding: "10px 16px", borderRadius: "999px",
    border: "none", background: "#2f3fe0", color: "#fff", font: "600 14px system-ui, sans-serif", boxShadow: "0 4px 16px rgba(0,0,0,.25)", cursor: "pointer",
  });
  const refresh = () => {
    if (!onCatalog()) return button.remove();
    if (document.body && !button.isConnected) document.body.appendChild(button);
    if (button.dataset.busy) return;
    const n = prices().length;
    button.textContent = n ? `Vendia : relever ${n} prix` : "Vendia : aucune annonce visible";
    button.disabled = !n;
    button.style.opacity = n ? "1" : ".6";
  };
  button.addEventListener("click", async () => {
    button.dataset.busy = "1";
    try {
      const n = await keep();
      button.textContent = `✓ ${n} prix gardés pour Vendia`;
    } catch {
      button.textContent = "Extension rechargée : rechargez la page Vinted";
    }
    setTimeout(() => {
      delete button.dataset.busy;
      refresh();
    }, 3000);
  });
  refresh();
  let timer = null;
  new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      refresh();
    }, 1000);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
