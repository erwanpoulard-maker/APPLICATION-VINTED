// Pli · pont entre l'application Pli et l'extension.
// Tourne uniquement sur le site Pli. Reçoit l'annonce envoyée par la fiche article
// et la garde dans le stockage local de l'extension (sur ce PC uniquement).
(() => {
  const VERSION = chrome.runtime.getManifest().version;
  const MAX_PHOTOS = 20;
  const reply = (msg) => window.postMessage({ source: "pli-extension", ...msg }, location.origin);
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

  const mark = () => document.documentElement && (document.documentElement.dataset.pliExtension = VERSION);
  mark();
  document.addEventListener("DOMContentLoaded", mark);

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data.source !== "pli-app") return;

    if (data.type === "ping") {
      reply({ type: "pong", version: VERSION });
      return;
    }
    // Pli demande si des brouillons ont été enregistrés sur Vinted (codes d'articles uniquement).
    if (data.type === "drafts") {
      chrome.storage.local.get("pliDrafts").then(({ pliDrafts = {} }) => {
        const codes = Array.isArray(data.codes) ? data.codes.filter((c) => typeof c === "string").slice(0, 500) : Object.keys(pliDrafts);
        reply({ type: "drafts", requestId: data.requestId, drafts: Object.fromEntries(codes.filter((c) => pliDrafts[c]).map((c) => [c, pliDrafts[c]])) });
      });
      return;
    }
    // Réponse à un acheteur : gardée ici le temps que VOUS la placiez dans la conversation Vinted.
    if (data.type === "reply") {
      const text = str(data.text, 3000).trim();
      if (!text) return;
      const pliReply = { text, code: str(data.code, 40), conversation: /^\d{1,20}$/.test(String(data.conversation || "")) ? String(data.conversation) : "", at: Date.now() };
      chrome.storage.local.set({ pliReply }).then(
        () => reply({ type: "reply-stored", requestId: data.requestId }),
        (err) => reply({ type: "error", requestId: data.requestId, message: String((err && err.message) || err) }),
      );
      return;
    }
    if (data.type !== "listing" || !data.listing) return;

    const l = data.listing;
    const photos = Array.isArray(l.photos)
      ? l.photos.filter((p) => typeof p === "string" && p.startsWith("data:image/")).slice(0, MAX_PHOTOS)
      : [];
    const listing = {
      code: str(l.code, 40),
      title: str(l.title, 200),
      description: str(l.description, 5000),
      price: str(l.price, 20),
      brand: str(l.brand, 120),
      size: str(l.size, 120),
      category: str(l.category, 300),
      color: str(l.color, 120),
      condition: str(l.condition, 80),
      material: str(l.material, 120),
      categoryPath: Array.isArray(l.categoryPath) ? l.categoryPath.filter((x) => typeof x === "string").slice(0, 8).map((x) => x.slice(0, 80)) : [],
      colors: Array.isArray(l.colors) ? l.colors.filter((x) => typeof x === "string").slice(0, 2).map((x) => x.slice(0, 40)) : [],
      autoFill: data.autoFill === true,
      draft: data.autoFill === true && data.draft === true,
      photos,
      sentAt: Date.now(),
    };
    chrome.storage.local.set({ pliListing: listing }).then(
      () => reply({ type: "stored", code: listing.code, photos: photos.length }),
      (err) => reply({ type: "error", message: String((err && err.message) || err) }),
    );
  });
})();
