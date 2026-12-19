// Vendia · lecture du stock d'une page produit Temu.
// Partagé par l'onglet Temu (temu-stock.js) et la vérification en arrière-plan (background.js).
// Temu range les données de la page dans « window.rawData » : le produit (goods) et ses variantes
// (sku), chacune avec ses caractéristiques (taille, couleur…), sa disponibilité (isOnsale) et
// souvent son stock (stockQuantity). On lit seulement la page reçue : rien n'est envoyé à Temu.
(function (root) {
  "use strict";

  const NOT_FOUND = [49001]; // GOODS_NOT_EXIST : la page du produit n'existe plus
  const LOGIN = [40001]; // needLogin
  const REFUSED = [54001, 40002, 40003, 429]; // vérification « robot », refus : on s'arrête, sans contourner

  /** Le texte JSON d'un objet {…} qui commence à `start`, en respectant les chaînes et les échappements. */
  function balanced(text, start) {
    let i = start;
    while (i < text.length && (text[i] === " " || text[i] === "\n" || text[i] === "\t" || text[i] === "\r")) i++;
    if (text[i] !== "{") return null;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let j = i; j < text.length; j++) {
      const c = text.charCodeAt(j);
      if (inString) {
        if (escaped) escaped = false;
        else if (c === 92) escaped = true; // \
        else if (c === 34) inString = false; // "
        continue;
      }
      if (c === 34) inString = true;
      else if (c === 123 || c === 91) depth++; // { [
      else if (c === 125 || c === 93) {
        depth--;
        if (depth === 0) return text.slice(i, j + 1);
      }
    }
    return null;
  }

  /** L'objet « window.rawData » d'une page HTML (ou du texte d'un <script>), ou null. */
  function rawDataFrom(text) {
    if (typeof text !== "string" || !text) return null;
    const re = /window\.rawData\s*=\s*/g;
    let m;
    while ((m = re.exec(text))) {
      const json = balanced(text, m.index + m[0].length);
      if (!json) continue;
      for (const candidate of [json, json.replace(/:\s*undefined(?=\s*[,}\]])/g, ":null")]) {
        try {
          return JSON.parse(candidate);
        } catch {
          // essai suivant
        }
      }
    }
    return null;
  }

  const str = (v, max) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
  const int = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? Math.round(n) : null;
  };
  const yes = (v) => v === 1 || v === true || v === "1";

  function dig(obj, path) {
    let cur = obj;
    for (const k of path) {
      if (!cur || typeof cur !== "object") return null;
      cur = cur[k];
    }
    return cur === undefined ? null : cur;
  }

  /** Prix en centimes d'un texte affiché : « 8,49 € », « €8.49 », « 1 234,50 € ». */
  function centsFromText(t) {
    const m = String(t || "").replace(/\u00a0/g, " ").match(/\d[\d\s.,]*/);
    if (!m) return null;
    let s = m[0].replace(/\s/g, "").replace(/[.,]$/, "");
    const lastComma = s.lastIndexOf(",");
    const lastDot = s.lastIndexOf(".");
    const sep = Math.max(lastComma, lastDot);
    if (sep >= 0 && s.length - sep - 1 <= 2) s = s.slice(0, sep).replace(/[.,]/g, "") + "." + s.slice(sep + 1);
    else s = s.replace(/[.,]/g, "");
    const n = Number(s);
    return Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n * 100) : null;
  }

  /** Prix d'une variante : d'abord un texte affiché, sinon un nombre (Temu compte en centimes). */
  function priceOf(sku, track) {
    for (const src of [sku, sku && sku.priceInfo, track]) {
      if (!src || typeof src !== "object") continue;
      for (const k of ["salePriceStr", "normalPriceStr", "priceStr", "price_str", "salePriceText", "priceText"]) {
        const c = typeof src[k] === "string" ? centsFromText(src[k]) : null;
        if (c != null) return c;
      }
    }
    for (const src of [sku, sku && sku.priceInfo, track]) {
      if (!src || typeof src !== "object") continue;
      for (const k of ["salePrice", "normalPrice", "price"]) {
        const n = typeof src[k] === "number" ? src[k] : null;
        if (n != null && Number.isInteger(n) && n > 0 && n < 10000000) return n;
      }
    }
    return null;
  }

  function specsOf(sku) {
    const out = {};
    const list = Array.isArray(sku.specs) ? sku.specs : Array.isArray(sku.specList) ? sku.specList : [];
    for (const sp of list) {
      if (!sp || typeof sp !== "object") continue;
      const k = str(sp.specKey ?? sp.spec_key ?? sp.specName ?? sp.parentSpecName ?? sp.name, 40);
      const v = str(sp.specValue ?? sp.spec_value ?? sp.specValueName ?? sp.value, 60);
      if (k && v && !(k in out)) out[k] = v;
    }
    return out;
  }

  /** Les variantes : là où Temu les range (store.sku), sinon le premier tableau d'objets à « skuId ». */
  function findSkus(store) {
    if (Array.isArray(store.sku)) return store.sku;
    if (Array.isArray(store.skuList)) return store.skuList;
    const queue = [store];
    for (let i = 0; i < queue.length && i < 20000; i++) {
      const node = queue[i];
      if (Array.isArray(node)) {
        if (node.length && node.every((x) => x && typeof x === "object" && "skuId" in x && ("specs" in x || "isOnsale" in x))) return node;
        for (const x of node) if (x && typeof x === "object") queue.push(x);
      } else {
        for (const k in node) {
          const v = node[k];
          if (v && typeof v === "object") queue.push(v);
        }
      }
    }
    return [];
  }

  function errorCode(store) {
    const e = store.error && typeof store.error === "object" ? store.error : null;
    const c = (e && (e.errorCode ?? e.error_code ?? e.code)) ?? store.errorCode ?? store.error_code;
    const n = Number(c);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  /** Le produit lui-même est-il en vente ? (null : on ne sait pas) */
  function goodsOnSale(goods) {
    if (!goods) return null;
    const soldOutTitle = dig(goods, ["soldOutContent", "soldOutTitleContent"]);
    if (soldOutTitle && goods.goodsName === soldOutTitle) return false;
    const onSale = goods.isOnsale ?? goods.isOnSale;
    if (onSale !== undefined && onSale !== null && !yes(onSale)) return false;
    if (goods.status !== undefined && goods.status !== null && Number(goods.status) !== 1) return false;
    return true;
  }

  /**
   * Ce que dit une page produit (store = window.rawData.store) :
   *   { ok: true, removed, available, goodsId, title, priceCents, variants: [{ specs, available, left, priceCents }] }
   *   { ok: false, problem: "verification" | "connexion" | "illisible", code }
   */
  function fromStore(store) {
    if (!store || typeof store !== "object") return { ok: false, problem: "illisible", code: null };
    const code = errorCode(store);
    if (code != null && NOT_FOUND.includes(code)) return { ok: true, removed: true, available: false, goodsId: null, title: null, priceCents: null, variants: [] };
    if (code != null && LOGIN.includes(code)) return { ok: false, problem: "connexion", code };
    if (code != null && REFUSED.includes(code)) return { ok: false, problem: "verification", code };
    const goods = store.goods && typeof store.goods === "object" && !Array.isArray(store.goods) ? store.goods : null;
    const skus = findSkus(store).slice(0, 400);
    if (!goods && !skus.length) return { ok: false, problem: "illisible", code };
    const track = dig(store, ["moduleMap", "priceModule", "data", "skuTrackInfo"]);
    const onSale = goodsOnSale(goods);
    const variants = skus
      .filter((s) => s && typeof s === "object")
      .map((s) => {
        const left = int(s.stockQuantity ?? s.stock_quantity ?? s.stockNum ?? s.stock);
        const flag = s.isOnsale ?? s.isOnSale ?? s.is_onsale ?? s.onSale;
        return {
          specs: specsOf(s),
          available: onSale !== false && (flag === undefined || flag === null ? true : yes(flag)) && left !== 0,
          left: left != null && left >= 0 ? left : null,
          priceCents: priceOf(s, track && typeof track === "object" ? track[String(s.skuId)] : null),
        };
      });
    const prices = variants.filter((v) => v.available && v.priceCents != null).map((v) => v.priceCents);
    return {
      ok: true,
      removed: false,
      available: onSale === false ? false : variants.length ? variants.some((v) => v.available) : true,
      goodsId: goods ? str(goods.goodsId ?? goods.goods_id, 24) || null : null,
      title: goods ? str(goods.goodsName, 200) || null : null,
      priceCents: prices.length ? Math.min(...prices) : goods ? priceOf(goods, goods.priceInfo) : null,
      variants,
    };
  }

  /** Page HTML reçue (vérification en arrière-plan). */
  function fromHtml(html, finalUrl) {
    const raw = rawDataFrom(html);
    if (raw && raw.store) return fromStore(raw.store);
    const url = String(finalUrl || "").toLowerCase();
    if (/[/_-]login|sign[-_]?in/.test(url)) return { ok: false, problem: "connexion", code: null };
    if (/captcha|verif|challenge|robot/.test(url)) return { ok: false, problem: "verification", code: null };
    return { ok: false, problem: "illisible", code: null };
  }

  /** Numéro du produit dans une adresse Temu (« …-g-601099512345678.html » ou « goods_id=… »). */
  function goodsIdOf(url) {
    const s = String(url || "");
    return (s.match(/-g-(\d{6,20})\.html/) || s.match(/[?&]goods_id=(\d{6,20})/) || [])[1] || null;
  }

  // --- Taille voulue : la même règle que dans Vendia (src/lib/stock/evaluate.ts) ---
  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  const simple = (s) =>
    norm(s)
      .replace(/\(.*?\)|\[.*?\]/g, " ")
      .replace(/^(taille|size|pointure)\s*:?\s*/, "")
      .replace(/\s+/g, " ")
      .trim();
  const same = (a, b) => norm(a) === norm(b) || (simple(a) !== "" && simple(a) === simple(b));

  /**
   * La variante correspond-elle au choix ({ "Taille": "M" } ; « * » = n'importe quelle caractéristique) ?
   * Si la page n'a plus ce nom de caractéristique (Temu passé en anglais : « Size »), on cherche la valeur partout.
   */
  function matches(specs, choice) {
    const entries = Object.entries(specs || {});
    for (const [key, want] of Object.entries(choice || {})) {
      if (!want) continue;
      const named = key === "*" ? [] : entries.filter(([k]) => same(k, key));
      const values = (named.length ? named : entries).map(([, v]) => v);
      if (!values.some((v) => same(v, want))) return false;
    }
    return true;
  }

  /** État de l'article pour le choix fait dans Vendia (affiché sur la page Temu). */
  function chosenState(page, choice) {
    if (!page || !page.ok) return null;
    if (page.removed) return "retire";
    if (!page.available || (page.variants.length && !page.variants.some((v) => v.available))) return "epuise";
    if (!page.variants.length) return "en_stock";
    const wanted = Object.values(choice || {}).some(Boolean) && page.variants.some((v) => Object.keys(v.specs).length);
    const pool = wanted ? page.variants.filter((v) => matches(v.specs, choice)) : page.variants;
    const avail = pool.filter((v) => v.available);
    if (!avail.length) return "taille_epuisee";
    const lefts = avail.map((v) => v.left);
    const left = lefts.every((l) => l != null) ? lefts.reduce((a, b) => a + b, 0) : null;
    return left != null && left <= 5 ? "stock_faible" : "en_stock";
  }

  root.VendiaTemuParse = { rawDataFrom, fromStore, fromHtml, goodsIdOf, centsFromText, matches, chosenState, norm, simple, same };
})(typeof self !== "undefined" ? self : this);
