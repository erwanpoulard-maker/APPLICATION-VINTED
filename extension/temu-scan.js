// Vendia · lecture des articles affichés sur une page Temu (résultats de recherche, rayon, fiche).
// Partagé par le bouton de la page (temu-capture.js) et par la recherche lancée depuis Vendia (temu-chasse.js).
// Lit seulement la page déjà ouverte : rien de plus n'est demandé à Temu, rien n'est cliqué.
(function (root) {
  "use strict";

  const P = root.VendiaTemuParse;
  const PRICE = /(\d{1,4}(?:[.,]\d{1,2})?)\s?€|€\s?(\d{1,4}(?:[.,]\d{1,2})?)/;
  const SALES = /(\d[\d\s.,]*\s?k?\+?)\s*(ventes?|vendus?|sold)(?![a-zà-ÿ])/i;
  const STARS = /(\d(?:[.,]\d)?)\s*(?:sur 5|\/\s*5|étoiles?|etoiles?|stars?|out of 5)/i;
  const REVIEWS = /(\d[\d\s.,]*k?)\s*(?:avis|reviews?|évaluations?)/i;
  const SPEC = /^(composition|mati[eè]re|mat[ée]riau|tissu|doublure|rembourrage|material|fabric|composants?)\b/i;
  const CHECK = /captcha|v[ée]rification de (?:la )?s[ée]curit[ée]|security verification|faites glisser|slide to verify|verify you are human|je ne suis pas un robot/i;
  const LOCAL = /entrep[ôo]t local|local warehouse/i;

  const text = (v, max) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
  const goodsId = (href) => ((href || "").match(/-g-(\d{6,20})\.html/) || [])[1] || null;

  /** « 8.7K+ », « 1 000+ », « 2 486 » → 8700, 1000, 2486. */
  function count(t) {
    const s = String(t == null ? "" : t).replace(/\s/g, "");
    const m = s.match(/(\d[\d.,]*)(k?)/i);
    if (!m) return null;
    const n = m[2] ? Number.parseFloat(m[1].replace(",", ".")) * 1000 : Number.parseInt(m[1].replace(/[.,]/g, ""), 10);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  /** Le nombre de ventes, écrit comme on le lit : « 8 700+ ventes ». */
  function sales(t) {
    const n = count(t);
    if (!n) return "";
    return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${/\+/.test(String(t)) ? "+" : ""} vente${n > 1 ? "s" : ""}`;
  }
  const rating = (v) => {
    const n = Number.parseFloat(String(v == null ? "" : v).replace(",", "."));
    return Number.isFinite(n) && n > 0 && n <= 5 ? n : null;
  };
  function address(href, origin) {
    try {
      const u = new URL(href, origin);
      return /(^|\.)temu\.com$/i.test(u.hostname) && u.protocol === "https:" ? (u.origin + u.pathname).slice(0, 500) : "";
    } catch {
      return "";
    }
  }
  function picture(src) {
    const s = text(src, 600);
    return /^https:\/\//.test(s) ? s.split("?")[0].slice(0, 500) : "";
  }

  /** Un article, tel que Temu le range dans les données de la page (« window.rawData »). */
  function fromData(d, origin) {
    if (!d || typeof d !== "object") return null;
    const url = address(d.seoLinkUrl || "", origin);
    const id = goodsId(url) || text(d.goodsId, 20);
    const title = text(d.title, 200);
    if (!/^\d{6,20}$/.test(id) || !title) return null;
    const p = d.priceInfo && typeof d.priceInfo === "object" ? d.priceInfo : {};
    const euros = !p.currency || p.currency === "EUR";
    const cents = euros ? P.centsFromText(p.priceStr) ?? (Number.isInteger(p.price) && p.price > 0 ? p.price : null) : null;
    const c = d.comment && typeof d.comment === "object" ? d.comment : {};
    return {
      id, title, url, image: picture(d.thumbUrl) || picture(d.image && d.image.url),
      price: cents != null ? (cents / 100).toFixed(2) : "",
      sales: sales(d.salesTip || d.salesNum), rating: rating(c.goodsScore), reviews: count(c.commentNumTips), specs: "",
      local: d.wareHouseType === 1 || LOCAL.test(JSON.stringify(d.tagsInfo || "")),
    };
  }

  function fromStore(store, origin) {
    const list = store && Array.isArray(store.goodsList) ? store.goodsList : [];
    return list.map((g) => fromData((g && g.data) || g, origin)).filter(Boolean);
  }

  // --- Ce qui est affiché (les articles ajoutés ensuite par « Afficher plus » ne sont que là) ---

  function cardOf(link) {
    const group = link.closest('[role="group"]');
    if (group && PRICE.test(group.innerText || "")) return group;
    let el = link;
    for (let i = 0; i < 8 && el.parentElement; i++) {
      if (PRICE.test(el.innerText || "")) return el;
      el = el.parentElement;
    }
    return PRICE.test(el.innerText || "") ? el : null;
  }

  function titleOf(link, card) {
    const h = card.querySelector("h2, h3");
    const alt = (card.querySelector("img[alt]") || {}).alt || "";
    const candidates = [
      h && h.getAttribute("aria-label"), link.getAttribute("title"), link.getAttribute("aria-label"),
      ...(h ? (h.innerText || "").split("\n").reverse() : []), alt.replace(/^photo de l[’']article\s*/i, ""), ...(card.innerText || "").split("\n"),
    ];
    return text(candidates.map((t) => text(t, 400)).find((t) => t.length >= 12 && !PRICE.test(t) && !SALES.test(t)), 200);
  }

  function priceOf(card) {
    // Le premier prix affiché est le prix payé ; le prix conseillé ou barré vient après.
    const m = (card.innerText || "").match(PRICE);
    return m ? m[1] || m[2] : "";
  }

  /** La grande photo de l'article (la vignette floue et les pictogrammes sont plus petits). */
  function imageOf(card) {
    const imgs = [...card.querySelectorAll("img")].filter((i) => /^https:/.test(i.currentSrc || i.src || ""));
    const size = (i) => Math.max(i.getBoundingClientRect().width || 0, i.width || 0);
    const big = imgs.filter((i) => size(i) >= 80).sort((a, b) => (b.naturalWidth || 0) - (a.naturalWidth || 0))[0];
    return big ? picture(big.currentSrc || big.src) : "";
  }

  function fromCard(link, origin) {
    const id = goodsId(link.getAttribute("href"));
    const card = id && cardOf(link);
    const title = card && titleOf(link, card);
    if (!title) return null;
    const t = card.innerText || "";
    const stars = [...card.querySelectorAll("[aria-label]")].map((e) => (e.getAttribute("aria-label") || "").match(STARS)).find(Boolean) || t.match(STARS);
    return {
      id, title, url: address(link.getAttribute("href"), origin), image: imageOf(card), price: priceOf(card), sales: sales((t.match(SALES) || [])[0]),
      rating: stars ? rating(stars[1]) : null, reviews: count((t.match(REVIEWS) || [])[1]), specs: "", local: LOCAL.test(t),
    };
  }

  /** Les données écrites par Temu dans la page, sans aller les chercher ailleurs. */
  function storeOf(doc) {
    for (const s of doc.querySelectorAll("script:not([src])")) {
      const t = s.textContent || "";
      if (t.indexOf("window.rawData") === -1) continue;
      const raw = P.rawDataFrom(t);
      if (raw && raw.store) return raw.store;
    }
    return null;
  }

  /** Fiche technique d'une page produit : les lignes « Composition », « Matière »… et leur valeur. */
  function specsOfPage(doc) {
    const lines = ((doc.body && doc.body.innerText) || "").split("\n").map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((l, i) => {
      if (SPEC.test(l)) out.push(l.length > 14 || !lines[i + 1] ? l : `${l} ${lines[i + 1]}`);
    });
    return [...new Set(out)].join(" ; ").slice(0, 1500);
  }

  /** La fiche d'un seul article, ouverte par la personne. */
  function fromProductPage(doc, loc, known) {
    const id = goodsId(loc.pathname);
    if (!id) return null;
    const specs = specsOfPage(doc);
    if (known.has(id)) return { ...known.get(id), specs };
    const h1 = doc.querySelector("h1");
    const title = h1 ? text(h1.innerText, 200) : "";
    if (!title) return null;
    const og = doc.querySelector('meta[property="og:image"]');
    const block = h1.closest("div");
    const page = (doc.body && doc.body.innerText) || "";
    return {
      id, title, url: address(loc.href, loc.origin), image: og ? picture(og.content) : "", price: block ? priceOf(block.parentElement || block) : "",
      sales: sales((page.match(SALES) || [])[0]), rating: rating((page.match(STARS) || [])[1]), reviews: count((page.match(REVIEWS) || [])[1]), specs, local: LOCAL.test(page.slice(0, 6000)),
    };
  }

  let cached = null;
  /**
   * Les articles de la page : ceux des données de Temu d'abord (complets), puis ceux qui sont seulement affichés.
   * Sur la fiche d'un article, on garde cet article seul, pas les suggestions autour.
   */
  function scan(doc, loc) {
    const found = new Map();
    if (!cached) cached = fromStore(storeOf(doc), loc.origin);
    const links = [...doc.querySelectorAll('a[href*="-g-"]')];
    // Une nouvelle recherche faite dans la même page laisse les anciennes données : on ne garde que ce qui est affiché.
    const shown = new Set(links.map((a) => goodsId(a.getAttribute("href"))));
    for (const p of cached) if (!found.has(p.id) && (!links.length || shown.has(p.id))) found.set(p.id, p);
    for (const a of links) {
      const id = goodsId(a.getAttribute("href"));
      if (!id || found.has(id)) continue;
      const p = fromCard(a, loc.origin);
      if (p) found.set(id, p);
    }
    if (goodsId(loc.pathname)) {
      const own = fromProductPage(doc, loc, found);
      return own ? [own] : [];
    }
    return [...found.values()];
  }

  /** Temu demande quelque chose à la personne ? On s'arrête et on le lui dit, on ne passe jamais outre. */
  function problemOf(doc, loc) {
    if (/\/(?:login|signin)|bgn_verification|\/captcha/i.test(loc.pathname)) return /verif|captcha/i.test(loc.pathname) ? "verification" : "connexion";
    const seen = ((doc.body && doc.body.innerText) || "").slice(0, 20000);
    if (CHECK.test(seen)) return "verification";
    return null;
  }

  root.VendiaTemuScan = { count, sales, fromData, fromStore, scan, problemOf, goodsId };
})(typeof self !== "undefined" ? self : this);
