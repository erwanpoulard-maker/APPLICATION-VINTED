// Vendia · produits Temu gardés pour la recherche de produits.
// Ne fait rien tout seul : un bouton apparaît en bas à droite de Temu. Quand VOUS cliquez,
// il note les produits AFFICHÉS sur la page (nom, prix, photo, ventes, lien) et les garde
// dans l'extension. Vendia les récupère ensuite (« Depuis l'extension ») et les analyse.
// Aucune page n'est ouverte ni chargée à votre place : seulement ce que vous voyez.
(() => {
  if (window.__vendiaTemu) return;
  window.__vendiaTemu = true;
  const KEY = "pliTemu";
  const MAX = 400;
  const PRICE = /(\d{1,4}(?:[.,]\d{1,2})?)\s?€|€\s?(\d{1,4}(?:[.,]\d{1,2})?)/;
  const SALES = /(\d[\d.,]*\s?[kK]?\+?)\s*(vendus?|sold)/;

  const goodsId = (href) => ((href || "").match(/-g-(\d{6,20})\.html/) || [])[1] || null;

  /** La « carte » d'un produit : on remonte depuis son lien jusqu'au bloc qui contient un prix. */
  function cardOf(link) {
    let el = link;
    for (let i = 0; i < 8 && el.parentElement; i++) {
      if (PRICE.test(el.innerText || "")) return el;
      el = el.parentElement;
    }
    return PRICE.test(el.innerText || "") ? el : null;
  }

  function titleOf(link, card) {
    const candidates = [link.getAttribute("title"), link.getAttribute("aria-label"), (card.querySelector("img[alt]") || {}).alt, ...(card.innerText || "").split("\n")];
    return (candidates.map((t) => (t || "").trim()).find((t) => t.length >= 12 && !PRICE.test(t) && !SALES.test(t)) || "").slice(0, 200);
  }

  function priceOf(card) {
    // Le premier prix affiché est le prix payé ; le prix barré vient après.
    const m = (card.innerText || "").match(PRICE);
    return m ? m[1] || m[2] : "";
  }

  function scan() {
    const found = new Map();
    for (const a of document.querySelectorAll('a[href*="-g-"]')) {
      const id = goodsId(a.getAttribute("href"));
      if (!id || found.has(id)) continue;
      const card = cardOf(a);
      if (!card) continue;
      const title = titleOf(a, card);
      if (!title) continue;
      const img = card.querySelector("img[src^='https']");
      const sales = ((card.innerText || "").match(SALES) || [])[0] || "";
      found.set(id, { id, title, price: priceOf(card), url: new URL(a.getAttribute("href"), location.origin).href.split("?")[0], image: img ? img.src : "", sales });
    }
    // Page d'un seul produit : son titre et son prix en haut de page.
    const own = goodsId(location.pathname);
    if (own && !found.has(own)) {
      const h1 = document.querySelector("h1");
      const og = document.querySelector('meta[property="og:image"]');
      const block = h1 ? h1.closest("div") : null;
      if (h1 && h1.innerText.trim()) found.set(own, { id: own, title: h1.innerText.trim().slice(0, 200), price: block ? priceOf(block.parentElement || block) : "", url: location.href.split("?")[0], image: og ? og.content : "", sales: "" });
    }
    return [...found.values()];
  }

  async function keep(products) {
    const { [KEY]: list = [] } = await chrome.storage.local.get(KEY);
    const known = new Set(list.map((p) => p.id));
    const fresh = products.filter((p) => !known.has(p.id));
    const next = [...list, ...fresh].slice(-MAX);
    await chrome.storage.local.set({ [KEY]: next });
    return { added: fresh.length, total: next.length };
  }

  // --- Le bouton ---
  const button = document.createElement("button");
  button.type = "button";
  Object.assign(button.style, {
    position: "fixed", right: "16px", bottom: "16px", zIndex: 2147483646, padding: "10px 16px", borderRadius: "999px",
    border: "none", background: "#2f3fe0", color: "#fff", font: "600 14px system-ui, sans-serif", boxShadow: "0 4px 16px rgba(0,0,0,.25)", cursor: "pointer",
  });
  const label = () => {
    const n = scan().length;
    button.textContent = n ? `Vendia : garder ces ${n} produits` : "Vendia : aucun produit visible";
    button.disabled = !n;
    button.style.opacity = n ? "1" : ".6";
  };
  button.addEventListener("click", async () => {
    const products = scan();
    if (!products.length) return;
    button.disabled = true;
    try {
      const r = await keep(products);
      button.textContent = `✓ ${r.added} ajouté(s) — ${r.total} en attente dans Vendia`;
    } catch {
      button.textContent = "Extension rechargée : rechargez la page Temu";
    }
    setTimeout(() => {
      button.disabled = false;
      label();
    }, 3500);
  });
  const mount = () => document.body && !button.isConnected && document.body.appendChild(button);
  mount();
  label();
  // Temu charge les produits au fil du défilement : le compte se met à jour.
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
