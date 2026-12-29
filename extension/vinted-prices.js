// Vendia · relevé des prix d'une recherche Vinted, pour « Dropshipping ».
// Quand VOUS cliquez « Prix réels sur Vinted » dans Vendia, la page Vinted s'ouvre devant vous et ses prix,
// favoris et états AFFICHÉS sont notés une fois. Sur les autres recherches Vinted, un bouton le propose.
// Aucune autre page n'est chargée, rien n'est fait sur votre compte.
(() => {
  if (window.__vendiaPrices) return;
  window.__vendiaPrices = true;
  const KEY = "pliVintedPrices";
  const MAX = 50;

  const query = () => new URLSearchParams(location.search).get("search_text") || "";
  const onCatalog = () => location.pathname.startsWith("/catalog") && query().trim().length > 1;

  /** Les annonces affichées : numéro, prix, favoris, état. Les carrousels « dressing » sont ignorés. */
  function items() {
    const out = [];
    const seen = new Set();
    for (const n of document.querySelectorAll('[data-testid$="--price-text"]')) {
      if (n.closest('[data-testid^="closet-item"], [data-testid*="promoted"]')) continue;
      let box = n;
      for (let i = 0; i < 10 && box.parentElement && !box.querySelector('a[href*="/items/"]'); i++) box = box.parentElement;
      const link = box.querySelector('a[href*="/items/"]');
      const id = link ? ((link.getAttribute("href") || "").match(/\/items\/(\d+)/) || [])[1] || "" : "";
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      const price = (n.innerText || "").trim();
      if (!/\d/.test(price)) continue;
      const fav = box.querySelector('[data-testid="favourite-count-text"]');
      const cond = box.querySelector('[data-testid$="--description-subtitle"]');
      // Sans compteur affiché, l'annonce n'a pas de favori.
      out.push({ id, price, favs: fav ? Number.parseInt(fav.innerText, 10) || 0 : 0, condition: cond ? cond.innerText.trim().slice(0, 40) : "" });
      if (out.length >= 200) break;
    }
    return out;
  }

  async function keep() {
    const entry = { query: query().trim().slice(0, 120), items: items(), at: Date.now() };
    const { [KEY]: list = [] } = await chrome.storage.local.get(KEY);
    const next = [...list.filter((s) => s.query.toLowerCase() !== entry.query.toLowerCase()), entry].slice(-MAX);
    await chrome.storage.local.set({ [KEY]: next });
    return entry.items.length;
  }

  const button = document.createElement("button");
  button.type = "button";
  Object.assign(button.style, {
    position: "fixed", left: "16px", bottom: "16px", zIndex: 2147483646, padding: "13px 18px", borderRadius: "0",
    border: "none", background: "#1d33f0", color: "#fff", font: "700 15px system-ui, sans-serif", cursor: "pointer",
  });
  const refresh = () => {
    if (!onCatalog()) return button.remove();
    if (document.body && !button.isConnected) document.body.appendChild(button);
    if (button.dataset.busy) return;
    const n = items().length;
    button.textContent = n ? `Vendia : relever ${n} annonces` : "Vendia : aucune annonce visible";
    button.disabled = !n;
    button.style.opacity = n ? "1" : ".6";
  };
  async function note(stay) {
    button.dataset.busy = "1";
    try {
      const n = await keep();
      button.textContent = `✓ ${n} annonces relevées, revenez dans Vendia`;
    } catch {
      button.textContent = "Extension mise à jour : rechargez la page Vinted";
    }
    setTimeout(() => {
      delete button.dataset.busy;
      refresh();
    }, stay);
  }
  button.addEventListener("click", () => note(3000));
  refresh();

  /** Page ouverte par votre clic dans Vendia : relevée une fois, dès que les annonces sont affichées. */
  const same = (a, b) => String(a).toLowerCase().replace(/\s+/g, " ").trim() === String(b).toLowerCase().replace(/\s+/g, " ").trim();
  async function wanted() {
    const { pliPricesWanted: w } = await chrome.storage.local.get("pliPricesWanted");
    if (!w || Date.now() - w.at > 120e3 || !onCatalog() || !same(w.query, query())) return;
    await chrome.storage.local.remove("pliPricesWanted");
    for (let i = 0, before = -1; i < 12; i++) {
      const n = items().length;
      if (n >= 5 && n === before) break;
      before = n;
      await new Promise((r) => setTimeout(r, 800));
    }
    if (items().length) await note(15000);
  }
  wanted().catch(() => {});
  let timer = null;
  new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      refresh();
    }, 1000);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
