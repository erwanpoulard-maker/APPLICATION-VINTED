// Vendia · pont entre l'application Vendia et l'extension.
// Tourne uniquement sur le site Vendia. Reçoit l'annonce envoyée par la fiche article
// et la garde dans le stockage local de l'extension (sur ce PC uniquement).
(() => {
  const VERSION = chrome.runtime.getManifest().version;
  const MAX_PHOTOS = 20;
  const reply = (msg) => window.postMessage({ source: "pli-extension", ...msg }, location.origin);
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

  /** Où en est la recherche sur Temu ou l'envoi à Gemini : seulement ce que la page affiche. */
  const only = (s, keys) => (s ? Object.fromEntries(keys.map((k) => [k, s[k]])) : null);
  const chasseView = (s) => only(s, ["id", "etat", "raison", "i", "total", "at", "recherches"]);
  const envoiView = (s) => s && { ...only(s, ["id", "etat", "raison", "i", "at"]), objets: s.objets.map((o) => only(o, ["id", "nom", "etat", "source", "raison"])) };

  const mark = () => document.documentElement && (document.documentElement.dataset.pliExtension = VERSION);
  mark();
  document.addEventListener("DOMContentLoaded", mark);

  // Quand la série avance (vous avez enregistré un brouillon sur Vinted), Vendia est prévenu tout de suite.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.pliSeries) reply({ type: "series", series: changes.pliSeries.newValue || null });
    if (area === "local" && changes.pliLabels) reply({ type: "labels-changed" });
    if (area === "local" && changes.pliVintedSeen) reply({ type: "seen-changed" });
    // La recherche sur Temu avance (une page lue, une vérification demandée, la fin).
    if (area === "local" && changes.pliChasse) reply({ type: "chasse", chasse: chasseView(changes.pliChasse.newValue) });
    // Votre Gemini a rendu une image, ou demande quelque chose.
    if (area === "local" && changes.pliGemini) reply({ type: "gemini", envoi: envoiView(changes.pliGemini.newValue) });
    // Suivi du stock : un relevé vient d'arriver dans Vendia, la page peut se mettre à jour.
    if (area === "local" && changes.pliStock) {
      const before = changes.pliStock.oldValue || {};
      const after = changes.pliStock.newValue || {};
      if (before.lastOkAt !== after.lastOkAt || before.unseen !== after.unseen) reply({ type: "stock-changed" });
    }
  });

  // Le suivi du stock (en arrière-plan) parle à ce Vendia-ci : site en ligne, ou version d'essai sur ce PC.
  try {
    chrome.runtime.sendMessage({ type: "app-origin", origin: location.origin }).catch(() => {});
  } catch {
    // extension en cours de rechargement
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (!data || data.source !== "pli-app") return;

    if (data.type === "ping") {
      reply({ type: "pong", version: VERSION });
      return;
    }
    // Suivi du stock : où en est la vérification en arrière-plan, « Vérifier maintenant », alertes vues.
    if (data.type === "stock-status" || data.type === "stock-run" || data.type === "stock-seen") {
      const ids = Array.isArray(data.ids) ? data.ids.filter((x) => typeof x === "string").slice(0, 50) : [];
      const ask = data.type === "stock-run" ? { type: "stock-run", ids, origin: location.origin } : { type: data.type };
      let sent;
      try {
        sent = chrome.runtime.sendMessage(ask);
      } catch (err) {
        sent = Promise.reject(err);
      }
      sent.then(
        (result) => reply({ type: data.type, requestId: data.requestId, result: result || null }),
        (err) => reply({ type: data.type, requestId: data.requestId, result: null, error: String((err && err.message) || err) }),
      );
      return;
    }
    // Vendia demande si des brouillons ont été enregistrés sur Vinted (codes d'articles uniquement).
    if (data.type === "drafts") {
      chrome.storage.local.get("pliDrafts").then(({ pliDrafts = {} }) => {
        const codes = Array.isArray(data.codes) ? data.codes.filter((c) => typeof c === "string").slice(0, 500) : Object.keys(pliDrafts);
        reply({ type: "drafts", requestId: data.requestId, drafts: Object.fromEntries(codes.filter((c) => pliDrafts[c]).map((c) => [c, pliDrafts[c]])) });
      });
      return;
    }
    // Bordereaux gardés sur Vinted à votre clic : Vendia les range, puis les efface d'ici.
    if (data.type === "labels-get") {
      chrome.storage.local.get("pliLabels").then(({ pliLabels = [] }) => reply({ type: "labels", requestId: data.requestId, labels: pliLabels }));
      return;
    }
    if (data.type === "labels-done" && Array.isArray(data.ids)) {
      const ids = new Set(data.ids.map(String));
      chrome.storage.local.get("pliLabels").then(({ pliLabels = [] }) =>
        chrome.storage.local.set({ pliLabels: pliLabels.filter((l) => !ids.has(l.id)) }).then(() => reply({ type: "labels-done", requestId: data.requestId })),
      );
      return;
    }
    // Série de brouillons : Vendia tient la liste, l'extension dit où on en est.
    if (data.type === "series-start" && data.series) {
      const s = data.series;
      const codes = Array.isArray(s.codes) ? s.codes.filter((c) => typeof c === "string").slice(0, 200).map((c) => c.slice(0, 40)) : [];
      if (!codes.length) return;
      const index = Math.max(0, Math.min(codes.length, Number(s.index) || 0));
      // Pause choisie dans Vendia entre deux brouillons (0 = aucune), affichée en compte à rebours.
      const pauseSec = Math.max(0, Math.min(600, Math.round(Number(s.pauseSec) || 0)));
      const pliSeries = { id: str(s.id, 40), codes, total: codes.length, index, stopped: false, pauseSec, startedAt: Date.now(), advancedAt: Date.now() };
      // Une annonce restée d'avant ne doit pas être remplie à la place du premier article.
      chrome.storage.local
        .remove("pliListing")
        .then(() => chrome.storage.local.set({ pliSeries }))
        .then(() => reply({ type: "series", requestId: data.requestId, series: pliSeries }));
      return;
    }
    if (data.type === "series-stop") {
      chrome.storage.local.get("pliSeries").then(({ pliSeries }) => {
        if (!pliSeries) return reply({ type: "series", requestId: data.requestId, series: null });
        const next = { ...pliSeries, stopped: true };
        chrome.storage.local.set({ pliSeries: next }).then(() => reply({ type: "series", requestId: data.requestId, series: next }));
      });
      return;
    }
    if (data.type === "series-get") {
      chrome.storage.local.get("pliSeries").then(({ pliSeries = null }) => reply({ type: "series", requestId: data.requestId, series: pliSeries }));
      return;
    }
    // Comptes Vinted vus sur Vinted et pas encore traités par Vendia (boutique créée ou reliée).
    if (data.type === "seen-get") {
      chrome.storage.local.get("pliVintedSeen").then(({ pliVintedSeen = {} }) =>
        reply({ type: "seen", requestId: data.requestId, accounts: Object.entries(pliVintedSeen).filter(([, a]) => !a.synced).map(([memberId, a]) => ({ memberId, login: a.login || "", at: a.at })) }),
      );
      return;
    }
    if (data.type === "seen-done" && Array.isArray(data.memberIds)) {
      chrome.storage.local.get("pliVintedSeen").then(({ pliVintedSeen = {} }) => {
        for (const id of data.memberIds) if (pliVintedSeen[id]) pliVintedSeen[id] = { ...pliVintedSeen[id], synced: true };
        chrome.storage.local.set({ pliVintedSeen }).then(() => reply({ type: "seen-done", requestId: data.requestId }));
      });
      return;
    }
    // Comptes Vinted que VOUS avez confirmés sur Vinted (« c'est bien le compte de … ») : Vendia les enregistre.
    if (data.type === "links-get") {
      chrome.storage.local.get("pliShopLinks").then(({ pliShopLinks = {} }) =>
        reply({ type: "links", requestId: data.requestId, links: Object.entries(pliShopLinks).filter(([, l]) => !l.synced).map(([shopId, l]) => ({ shopId, ...l })) }),
      );
      return;
    }
    if (data.type === "links-done" && Array.isArray(data.shopIds)) {
      chrome.storage.local.get("pliShopLinks").then(({ pliShopLinks = {} }) => {
        for (const id of data.shopIds) if (pliShopLinks[id]) pliShopLinks[id] = { ...pliShopLinks[id], synced: true };
        chrome.storage.local.set({ pliShopLinks }).then(() => reply({ type: "links-done", requestId: data.requestId }));
      });
      return;
    }
    // Recherche de produits : produits Temu et prix Vinted gardés à votre clic.
    if (data.type === "temu-get") {
      chrome.storage.local.get("pliTemu").then(({ pliTemu = [] }) => reply({ type: "temu", requestId: data.requestId, products: pliTemu }));
      return;
    }
    if (data.type === "temu-done") {
      const ids = Array.isArray(data.ids) ? data.ids.filter((x) => typeof x === "string").slice(0, 400) : null;
      const done = () => reply({ type: "temu-done", requestId: data.requestId });
      chrome.runtime.sendMessage({ type: "temu-done", ids }).then(done, done);
      return;
    }
    // Recherche d'objets sur Temu : lancée, arrêtée ou suivie depuis Vendia. L'onglet s'ouvre devant vous.
    if (data.type === "chasse-start" || data.type === "chasse-stop" || data.type === "chasse-etat") {
      const answer = (r) => reply({ type: "chasse", requestId: data.requestId, chasse: (r && r.chasse) || null, error: (r && r.error) || null });
      const recherches = Array.isArray(data.recherches) ? data.recherches.slice(0, 10) : [];
      chrome.runtime.sendMessage({ type: data.type, recherches }).then(answer, (err) => answer({ error: String((err && err.message) || err) }));
      return;
    }
    // Envoi à votre Gemini : lancé, arrêté ou suivi depuis Vendia. Le prompt part tel que vous l'avez écrit.
    if (data.type === "gemini-start" || data.type === "gemini-stop" || data.type === "gemini-etat") {
      const answer = (r) => reply({ type: "gemini", requestId: data.requestId, envoi: (r && r.envoi) || null, error: (r && r.error) || null });
      const objets = Array.isArray(data.objets) ? data.objets.slice(0, 10) : [];
      chrome.runtime.sendMessage({ type: data.type, objets, prompt: data.prompt, page: data.page }).then(answer, (err) => answer({ error: String((err && err.message) || err) }));
      return;
    }
    // Vous ouvrez une recherche Vinted depuis Vendia pour ses prix : cette page-là, et elle seule, est relevée.
    if (data.type === "prices-want") {
      chrome.storage.local.set({ pliPricesWanted: { query: str(data.query, 120), at: Date.now() } }).then(() => reply({ type: "prices-want", requestId: data.requestId }));
      return;
    }
    if (data.type === "prices-get") {
      chrome.storage.local.get("pliVintedPrices").then(({ pliVintedPrices = [] }) => reply({ type: "prices", requestId: data.requestId, snapshots: pliVintedPrices }));
      return;
    }
    if (data.type === "prices-done") {
      chrome.storage.local.remove("pliVintedPrices").then(() => reply({ type: "prices-done", requestId: data.requestId }));
      return;
    }
    // Temu n'en a plus : l'annonce à retirer, montrée sur Vinted dans l'onglet que vous venez d'ouvrir. C'est vous qui appuyez.
    if (data.type === "retrait-want") {
      const id = (str(data.url, 300).match(/^https:\/\/www\.vinted\.[a-z]{2,3}\/items\/(\d{4,20})/) || [])[1] || null;
      chrome.storage.local.set({ pliRetrait: { titre: str(data.titre, 200), id, at: Date.now() } }).then(() => reply({ type: "retrait-want", requestId: data.requestId }));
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
      materials: Array.isArray(l.materials) ? l.materials.filter((x) => typeof x === "string").slice(0, 3).map((x) => x.slice(0, 40)) : [],
      categoryPath: Array.isArray(l.categoryPath) ? l.categoryPath.filter((x) => typeof x === "string").slice(0, 8).map((x) => x.slice(0, 80)) : [],
      colors: Array.isArray(l.colors) ? l.colors.filter((x) => typeof x === "string").slice(0, 2).map((x) => x.slice(0, 40)) : [],
      autoFill: data.autoFill === true,
      // Article d'une série : rempli tout seul, mais c'est vous qui cliquez « Sauvegarder le brouillon ».
      series: data.series && typeof data.series.id === "string" ? { id: str(data.series.id, 40), index: Number(data.series.index) || 0, total: Number(data.series.total) || 0 } : null,
      draft: data.autoFill === true && data.draft === true,
      // Boutique Vendia de l'article : sur Vinted, le compte ouvert doit être le sien.
      shop:
        data.shop && typeof data.shop.id === "string"
          ? {
              id: str(data.shop.id, 40),
              name: str(data.shop.name, 60),
              vintedMemberId: /^\d{1,20}$/.test(String(data.shop.vintedMemberId || "")) ? String(data.shop.vintedMemberId) : "",
              vintedLogin: str(data.shop.vintedLogin, 80),
              // Comptes Vinted déjà reliés aux autres boutiques : jamais remplis pour celle-ci.
              others: Array.isArray(data.shop.others)
                ? data.shop.others
                    .filter((o) => o && /^\d{1,20}$/.test(String(o.vintedMemberId || "")))
                    .slice(0, 20)
                    .map((o) => ({ name: str(o.name, 60), vintedMemberId: String(o.vintedMemberId) }))
                : [],
            }
          : null,
      photos,
      sentAt: Date.now(),
    };
    chrome.storage.local.set({ pliListing: listing }).then(
      () => reply({ type: "stored", code: listing.code, photos: photos.length }),
      (err) => reply({ type: "error", message: String((err && err.message) || err) }),
    );
  });
})();
