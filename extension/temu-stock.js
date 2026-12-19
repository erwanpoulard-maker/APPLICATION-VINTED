// Vendia · stock des produits suivis, lu sur la page produit Temu.
// Sur une page produit que vous ouvrez (ou que l'extension ouvre en arrière-plan pour un produit suivi),
// lit la disponibilité de chaque taille dans les données de la page et la transmet à Vendia.
// Ne clique sur rien et ne change rien sur Temu. Rien ne se passe pour les produits que vous ne suivez pas.
(() => {
  if (window.__vendiaStock) return;
  window.__vendiaStock = true;
  const P = self.VendiaTemuParse;
  if (!P) return;
  const goodsId = P.goodsIdOf(location.href);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Données envoyées par temu-main.js (même page, monde de la page) quand le <script> n'est pas lisible.
  let mainStore = null;
  window.addEventListener("message", (e) => {
    if (e.source === window && e.data && e.data.source === "vendia-temu-main" && e.data.store) mainStore = e.data.store;
  });

  function readPage() {
    for (const s of document.querySelectorAll("script:not([src])")) {
      const t = s.textContent || "";
      if (t.indexOf("window.rawData") === -1) continue;
      const raw = P.rawDataFrom(t);
      if (raw && raw.store) return P.fromStore(raw.store);
    }
    if (mainStore) return P.fromStore(mainStore);
    const text = ((document.body && document.body.innerText) || "").slice(0, 4000).toLowerCase();
    if (/captcha|vérification de sécurité|verification de securite|security verification|faites glisser|slide to verify|verify you are human|je ne suis pas un robot/.test(text)) return { ok: false, problem: "verification" };
    if (!goodsId && /se connecter|connectez-vous|sign in|log in/.test(text)) return { ok: false, problem: "connexion" };
    return { ok: false, problem: "illisible" };
  }

  const LABEL = {
    en_stock: ["en stock", "#1d6b37", "#e3f4e8"],
    stock_faible: ["presque épuisé", "#7a5300", "#fff3d6"],
    taille_epuisee: ["épuisé", "#a1281b", "#fdeceb"],
    epuise: ["épuisé", "#a1281b", "#fdeceb"],
    retire: ["retiré", "#a1281b", "#fdeceb"],
  };

  /** Petit rappel en bas à gauche : ce produit est suivi par Vendia, et ce qu'il en est de votre taille. */
  function pill(page, watched) {
    const w = watched[0];
    const state = P.chosenState(page, w.choice || {});
    const [word, color, bg] = LABEL[state] || ["suivi", "#2f3fe0", "#e6e9ff"];
    const size = Object.values(w.choice || {}).filter(Boolean).join(" · ");
    const el = document.createElement("div");
    el.setAttribute("role", "status");
    Object.assign(el.style, {
      position: "fixed", left: "16px", bottom: "16px", zIndex: 2147483646, padding: "8px 12px", borderRadius: "999px",
      background: bg, color, font: "600 13px system-ui, sans-serif", boxShadow: "0 4px 16px rgba(0,0,0,.18)", cursor: "pointer", maxWidth: "70vw",
    });
    el.textContent = `Vendia suit ce produit · ${size ? `${size} : ` : ""}${word}`;
    el.title = "Cliquer pour masquer";
    el.addEventListener("click", () => el.remove());
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 15000);
  }

  async function run() {
    let hello;
    try {
      hello = await chrome.runtime.sendMessage({ type: "temu-hello", goodsId, url: location.href.split("?")[0] });
    } catch {
      return; // extension rechargée : rien à faire
    }
    if (!hello || !hello.read) return;
    await wait(1200);
    let page = readPage();
    for (let i = 0; i < 4 && !page.ok && page.problem === "illisible"; i++) {
      await wait(2000);
      page = readPage();
    }
    try {
      await chrome.runtime.sendMessage({ type: "temu-page", goodsId, url: location.href.split("?")[0], page });
    } catch {
      return;
    }
    if (!hello.check && page.ok && hello.watched && hello.watched.length && document.body) pill(page, hello.watched);
  }
  run();
})();
