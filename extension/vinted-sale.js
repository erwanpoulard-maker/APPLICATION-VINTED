// Vendia · bordereau d'une vente, gardé pour Vendia.
// Ne fait rien tout seul : il agit seulement quand VOUS cliquez sur le bouton du bordereau
// dans une conversation de vente Vinted. Il récupère alors ce même PDF (comme votre
// téléchargement) et le garde dans l'extension, avec le numéro et le titre de l'annonce.
// Vendia le range ensuite avec le bon article et le marque vendu, à sa prochaine ouverture.
(() => {
  if (window.__pliSale) return;
  window.__pliSale = true;
  const KEY = "pliLabels";
  const MAX = 20;
  const LABEL_TEXT = /bordereau|étiquette|etiquette|imprimer|télécharger|telecharger|shipping label|print label/i;
  const LABEL_HREF = /label|bordereau|etiquette|shipment|\.pdf(\?|$)/i;

  /** L'annonce dont parle la conversation ouverte : lien /items/<numéro>, et son titre. */
  function saleItem() {
    const links = [...document.querySelectorAll('a[href*="/items/"]')].filter((a) => /\/items\/(\d+)/.test(a.getAttribute("href") || ""));
    // L'en-tête de la conversation est en haut de la zone de messages : on prend le premier lien hors de la liste des conversations.
    const inList = (a) => a.closest('[data-testid="conversation-list"]');
    const link = links.find((a) => !inList(a)) || null;
    if (!link) return null;
    const id = (link.getAttribute("href").match(/\/items\/(\d+)/) || [])[1];
    const box = link.closest('[data-testid*="item"], [class*="item"], header, section') || link;
    const img = link.querySelector("img[alt]") || box.querySelector("img[alt]");
    const texts = [link.innerText, img && img.getAttribute("alt"), link.getAttribute("title"), box.innerText]
      .map((t) => (t || "").split("\n").map((s) => s.trim()).find((s) => s.length >= 6 && !/€|^\d/.test(s)) || "")
      .filter(Boolean);
    return { vintedId: id, title: texts[0] || "" };
  }

  function isLabelControl(el) {
    if (!el) return false;
    const text = `${el.innerText || ""} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`;
    const href = el.getAttribute("href") || "";
    if (/\/items\/new|ajouter|publier/i.test(text)) return false;
    return LABEL_TEXT.test(text) || (href && LABEL_HREF.test(href)) || el.hasAttribute("download");
  }

  async function fetchPdf(url) {
    try {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      const head = new Uint8Array(buf.slice(0, 5));
      if (String.fromCharCode(...head) !== "%PDF-") return null;
      if (buf.byteLength > 2 * 1024 * 1024) return null;
      let bin = "";
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    } catch {
      return null;
    }
  }

  async function keep(pdf, item) {
    const { [KEY]: list = [] } = await chrome.storage.local.get(KEY);
    // Le compte Vinted ouvert : Vendia range le bordereau dans la boutique de ce compte, jamais ailleurs.
    const me = window.__vendiaVintedMe ? window.__vendiaVintedMe() : null;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      at: Date.now(),
      vintedId: item ? item.vintedId : "",
      title: item ? item.title : "",
      vintedMemberId: me ? me.id : "",
      vintedLogin: me ? me.login : "",
      pdf,
    };
    const next = [...list.filter((l) => !(item && l.vintedId === item.vintedId)), entry].slice(-MAX);
    await chrome.storage.local.set({ [KEY]: next });
    toast(item && item.title ? `Bordereau gardé pour Vendia : « ${item.title} »` : "Bordereau gardé pour Vendia");
  }

  function toast(text) {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#1f3d2b;color:#fff;font:14px system-ui,sans-serif;padding:10px 14px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.25);max-width:360px";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }

  // Les liens PDF déjà présents ou apparus juste après votre clic (fenêtre de 10 s).
  function pdfLinks() {
    return [...document.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => LABEL_HREF.test(h) || h.startsWith("blob:"));
  }

  let busy = false;
  document.addEventListener(
    "click",
    (event) => {
      if (!event.isTrusted || busy || !/\/inbox\/|\/transaction|\/my_orders/.test(location.pathname)) return;
      const el = event.target && event.target.closest && event.target.closest("a, button, [role='button']");
      if (!isLabelControl(el)) return;
      const item = saleItem();
      const direct = el.tagName === "A" && el.getAttribute("href") ? el.href : null;
      const before = new Set(pdfLinks());
      busy = true;
      (async () => {
        let pdf = direct ? await fetchPdf(direct) : null;
        for (let t = 0; !pdf && t < 20; t++) {
          await new Promise((r) => setTimeout(r, 500));
          for (const h of pdfLinks().filter((x) => !before.has(x))) {
            pdf = await fetchPdf(h);
            if (pdf) break;
          }
        }
        if (pdf) await keep(pdf, item);
      })().finally(() => {
        busy = false;
      });
    },
    true,
  );
})();
