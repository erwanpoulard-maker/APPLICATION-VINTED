// Vendia · remplissage de la page « Vendre » de Vinted.
//
// Ce que fait ce script, et rien d'autre :
// - il remplit le formulaire quand VOUS avez cliqué « Poster sur Vinted » dans Vendia
//   (ou « Remplir l'annonce » dans le cadre Vendia) ;
// - photos, titre, description, catégorie, marque, taille, état, couleur, matière, prix ;
// - il ne clique JAMAIS sur le bouton de publication : c'est vous qui relisez et publiez ;
// - si VOUS avez cliqué « Mettre en brouillon sur Vinted » dans Vendia, il clique ensuite sur le
//   bouton brouillon de Vinted (un brouillon reste privé, rien n'est publié) ;
// - il n'envoie rien à Vinted lui-même, ne lit pas vos cookies, ne tourne pas en arrière-plan.
(() => {
  if (window.__pliFill) return;
  window.__pliFill = true;

  const KEY = "pliListing";
  const DRAFTS_KEY = "pliDrafts";
  const AUTO_FILL_WINDOW_MS = 3 * 60 * 1000;
  const SERIES_KEY = "pliSeries";
  const isSellPage = () => /\/items\/new\b/.test(location.pathname);
  // Série de brouillons : vrai dès qu'un article a été rempli sur CETTE page,
  // pour ne jamais remplir un deuxième article par-dessus le premier.
  let filledHere = false;
  let series = null; // copie de pliSeries
  // Seul l'onglet ouvert par Vendia suit la série (adresse en « #vendia », ou page venue de Vendia).
  // Vos autres onglets Vinted ne bougent pas, et deux onglets ne remplissent jamais le même article.
  const TAB_KEY = "vendiaSerie";
  const fromVendia = location.hash === "#vendia" || /^https:\/\/application-vinted\.vercel\.app\/|^http:\/\/localhost:3000\//.test(document.referrer);
  const tabSeries = (id) => {
    try {
      if (id) sessionStorage.setItem(TAB_KEY, id);
      return sessionStorage.getItem(TAB_KEY);
    } catch {
      return id || null;
    }
  };
  const seriesTab = () => !!series && tabSeries() === series.id;
  const LISTING_FRESH_MS = 30 * 60 * 1000;
  const seriesActive = () => !!(series && !series.stopped && series.index < series.total);
  // Pause fixe entre deux brouillons, choisie dans Vendia (pas avant le premier).
  const pauseLeft = () => (series && series.index > 0 && series.pauseSec ? series.advancedAt + series.pauseSec * 1000 - Date.now() : 0);
  const clock = (ms) => {
    const sec = Math.ceil(ms / 1000);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  };

  // ---------- Outils ----------

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[’`]/g, "'")
      .replace(/\s*&\s*/g, " et ")
      .replace(/\s*\|\s*/g, " | ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  const inPanel = (el) => !!(el && el.closest && el.closest("#pli-fill-panel"));
  const visible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none";
  };
  // Le bouton « Sauvegarder le brouillon » de Vinted, et lui seul (jamais « Ajouter »).
  const DRAFT_TEXT = /brouillon/;
  const NEVER = /ajouter|publier|vendre/;
  function draftButton() {
    const byId = [...document.querySelectorAll('[data-testid*="draft"]')]
      .map((el) => el.closest('button, [role="button"]') || el)
      .find((el) => !inPanel(el) && visible(el) && !NEVER.test(norm(el.textContent)));
    if (byId) return byId;
    return [...document.querySelectorAll('button, [role="button"]')].find((el) => {
      if (inPanel(el) || !visible(el) || el.disabled) return false;
      const t = norm(el.textContent);
      return DRAFT_TEXT.test(t) && !NEVER.test(t) && t.length < 40;
    });
  }
  // Vinted envoie les photos une par une : on attend qu'aucune ne soit encore en cours.
  function uploading() {
    return [...document.querySelectorAll('[role="progressbar"], [aria-busy="true"], [class*="spinner" i], [class*="loader" i]')].some(
      (el) => !inPanel(el) && visible(el),
    );
  }
  async function saveDraft(listing, report) {
    await sleep(Math.min(2000 + listing.photos.length * 700, 12000));
    await waitFor(() => !uploading(), 30000, 400);
    await sleep(800);
    const btn = draftButton();
    if (!btn) return { ok: false, note: "bouton brouillon introuvable : cliquez-le vous-même" };
    const missing = report.filter((r) => r.ok === false).map((r) => r.label);
    const { [DRAFTS_KEY]: drafts = {} } = await chrome.storage.local.get(DRAFTS_KEY);
    drafts[listing.code || "?"] = { at: Date.now(), missing };
    // On ne garde que les 300 derniers.
    const kept = Object.fromEntries(Object.entries(drafts).sort((a, b) => b[1].at - a[1].at).slice(0, 300));
    await chrome.storage.local.set({ [DRAFTS_KEY]: kept });
    btn.scrollIntoView({ block: "center" });
    btn.click();
    return { ok: true, note: missing.length ? `enregistré, à compléter : ${missing.join(", ")}` : "enregistré" };
  }

  async function waitFor(fn, timeout = 3000, step = 120) {
    const end = Date.now() + timeout;
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await sleep(step);
    }
  }
  // Jamais le bouton de publication ni le brouillon : ce clic-là reste le vôtre.
  const FORBIDDEN = /^(ajouter|publier|sauvegarder le brouillon|enregistrer le brouillon)$/;
  function forbidden(el) {
    const btn = el.closest('button, [role="button"], [data-testid]');
    if (btn && /^upload-form-save/.test(btn.getAttribute("data-testid") || "")) return true;
    return !!btn && FORBIDDEN.test(norm(btn.textContent));
  }
  function press(el) {
    if (forbidden(el)) return false;
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const Ptr = window.PointerEvent || MouseEvent;
    el.dispatchEvent(new Ptr("pointerdown", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Ptr("pointerup", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
    el.click();
    return true;
  }
  function escape() {
    const target = document.activeElement || document.body;
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    target.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", code: "Escape", bubbles: true }));
  }
  // Les formulaires React ignorent « el.value = … » : on passe par le setter natif puis un événement input.
  function typeInto(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    el.focus();
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // ---------- Trouver les champs ----------

  const CONTROL = 'input:not([type="file"]):not([type="hidden"]), textarea, select, [role="combobox"], [aria-haspopup], [role="button"], button';
  const tagOk = (el, tags) => el && tags.includes(el.tagName.toLowerCase());

  function bySelectors(selectors, tags) {
    for (const s of selectors) {
      let el = null;
      try {
        el = document.querySelector(s);
      } catch {
        el = null;
      }
      if (el && !inPanel(el) && (!tags || tagOk(el, tags) || el.matches(CONTROL))) return el;
    }
    return null;
  }

  /** Le contrôle placé près d'un libellé visible (« Catégorie », « Taille »…). */
  const TEXT_INPUT = 'input:not([type="file"]):not([type="hidden"]):not([type="radio"]):not([type="checkbox"])';
  const tagSel = (tags) => tags.map((t) => (t === "input" ? TEXT_INPUT : t)).join(",");
  function byVisibleLabel(re, tags) {
    const sel = tags ? tagSel(tags) : CONTROL;
    const nodes = document.querySelectorAll("label, legend, span, p, div, h2, h3, h4, dt");
    for (const el of nodes) {
      if (inPanel(el) || el.children.length > 3) continue;
      const t = norm(el.textContent);
      if (!t || t.length > 40 || !re.test(t)) continue;
      if (el.tagName === "LABEL" && el.htmlFor) {
        const target = document.getElementById(el.htmlFor);
        if (target && (!tags || tagOk(target, tags))) return target;
      }
      // Le premier contrôle qui SUIT le libellé, au plus près (un titre de section « Prix » ne doit pas renvoyer au champ Titre).
      const after = (x) => el.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING;
      let scope = el;
      for (let i = 0; i < 5 && scope; i++, scope = scope.parentElement) {
        const c = [...scope.querySelectorAll(sel)].find((x) => !inPanel(x) && x !== el && !x.contains(el) && after(x));
        if (c) return c;
      }
    }
    return null;
  }

  function byHint(re, tags) {
    for (const c of document.querySelectorAll(tags ? tagSel(tags) : CONTROL)) {
      if (inPanel(c) || c.type === "file" || c.type === "hidden") continue;
      const hint = [c.placeholder, c.getAttribute("aria-label"), c.getAttribute("name"), c.id, c.getAttribute("data-testid")].filter(Boolean).join(" ");
      if (re.test(norm(hint))) return c;
    }
    return null;
  }

  const find = (spec) => bySelectors(spec.selectors, spec.tags) || byVisibleLabel(spec.label, spec.tags) || byHint(spec.hint || spec.label, spec.tags);

  const SPECS = {
    title: { selectors: ["#title", 'input[name="title"]', '[data-testid="title--input"]'], label: /^titre\b/, hint: /\btitle\b|titre|dis aux acheteurs/, tags: ["input"] },
    description: {
      selectors: ["#description", 'textarea[name="description"]', '[data-testid="description--input"]'],
      label: /^decri|^description/,
      hint: /descri|ajoute des informations/,
      tags: ["textarea"],
    },
    price: { selectors: ["#price", 'input[name="price"]', '[data-testid="price-input--input"]'], label: /^prix\b/, hint: /\bprice\b|prix|^0,00/, tags: ["input"] },
    category: {
      selectors: ['[data-testid="catalog-select-dropdown-input"]', 'input[name="catalog_id"]', "#catalog_id", "#category"],
      label: /^categorie\b/,
      hint: /catalog|categor|selectionne une categorie/,
    },
    brand: { selectors: ['[data-testid="brand-select-dropdown-input"]', 'input[name="brand"]', "#brand_id", "#brand"], label: /^marque\b/, hint: /brand|marque|selectionne une marque/ },
    size: { selectors: ['[data-testid="category-size-single-grid_chips-input"]', '[data-testid="size-select-dropdown-input"]', 'input[name="size_id"]', "#size_id", "#size"], label: /^taille\b/, hint: /\bsize|taille|selectionne une taille/ },
    condition: {
      selectors: ['[data-testid="category-condition-single-list-input"]', '[data-testid="status-select-dropdown-input"]', 'input[name="status_id"]', "#status_id", "#condition"],
      label: /^etat\b/,
      hint: /status|condition|etat|selectionne un etat/,
    },
    color: { selectors: ['[data-testid="category-color-multi-list-input"]', '[data-testid="color-select-dropdown-input"]', 'input[name="color_ids"]', "#color", "#color_ids"], label: /^couleurs?\b/, hint: /colou?r|couleur|couleurs maximum/ },
    material: { selectors: ['[data-testid="category-material-multi-list-input"]', '[data-testid="material-select-dropdown-input"]', "#material"], label: /^(matiere|materiau)\b/, hint: /material|matiere|materiau/ },
  };

  function photoInput() {
    const known = document.querySelector('[data-testid="add-photos-input"], #add-photos-input');
    if (known && known.type === "file") return known;
    const inputs = [...document.querySelectorAll('input[type="file"]')].filter((i) => !inPanel(i));
    return inputs.find((i) => /image|jpe?g|png/i.test(i.accept || "")) || inputs[0] || null;
  }

  // ---------- Listes déroulantes de Vinted ----------

  const LIST_SCOPE = '[role="listbox"], [role="menu"], [role="dialog"], [role="tree"], [class*="dropdown" i], [class*="select" i], [class*="modal" i], [class*="popover" i]';
  const OPTION = '[role="option"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="radio"], [role="checkbox"], [role="treeitem"], li, label, button, [role="button"], a';

  /** L'entrée de liste dont le texte correspond, en préférant celles d'une liste ouverte. */
  function findOption(text, field, exact = false) {
    const t = norm(text);
    if (!t) return null;
    const candidates = [];
    for (const el of document.querySelectorAll(`${OPTION}, span, div, p`)) {
      if (inPanel(el) || el === field || (field && field.contains(el)) || !visible(el)) continue;
      if (el.closest("header, nav, footer")) continue;
      const nt = norm(el.textContent);
      // Une ligne d'état mêle titre et explication : on accepte un texte plus long qui commence par la valeur.
      if (!nt || nt.length > t.length + 160) continue;
      let score = 0;
      if (nt === t) score = 3;
      else if (!exact && (nt.startsWith(t + " ") || nt.startsWith(t + "("))) score = 2;
      else continue;
      if (el.closest(LIST_SCOPE)) score += 2;
      if (el.matches(OPTION)) score += 1;
      candidates.push({ el, score, size: nt.length });
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => b.score - a.score || a.size - b.size);
    // Le plus petit élément qui correspond, puis son ancêtre cliquable.
    let best = candidates[0].el;
    for (const c of candidates) if (c.score === candidates[0].score && best.contains(c.el)) best = c.el;
    return best.closest(OPTION) || best;
  }

  /** Sur une ligne de liste, on coche la case ou le bouton radio s'il y en a un. */
  function pick(opt) {
    const box = opt.matches('input[type="radio"], input[type="checkbox"]') ? opt : opt.querySelector('input[type="radio"], input[type="checkbox"]');
    if (box) {
      if (box.checked) return true;
      return press(box);
    }
    return press(opt);
  }

  /** Bouton « Fait » / « Valider » d'une liste ouverte, s'il y en a un. */
  function doneButton() {
    const known = document.querySelector('[data-testid="input-dropdown-save-button"]');
    if (known && visible(known)) return known;
    return [...document.querySelectorAll('button, [role="button"]')].find(
      (b) => !inPanel(b) && visible(b) && b.closest(LIST_SCOPE) && /^(fait|valider|ok|terminer|appliquer)$/.test(norm(b.textContent)),
    );
  }

  /** Ce qu'une liste ouverte propose, pour le diagnostic quand une valeur manque. */
  const misses = [];
  function visibleOptions() {
    return [...document.querySelectorAll(`${LIST_SCOPE.split(", ").map((x) => x + " li").join(", ")}, [role="option"], [role="radio"], [role="checkbox"], [role="treeitem"]`)]
      .filter((el) => !inPanel(el) && visible(el))
      .map((el) => el.textContent.replace(/\s+/g, " ").trim().slice(0, 50))
      .filter((t, i, all) => t && all.indexOf(t) === i)
      .slice(0, 30);
  }

  /** Champ de recherche visible dans la liste ouverte, s'il y en a un. */
  function listSearch(field) {
    const known = [...document.querySelectorAll('[data-testid="catalog-search-input"], [data-testid="brand-search--input"], [data-testid$="search-input"], [data-testid$="search--input"]')].find(
      (i) => !inPanel(i) && visible(i) && i.tagName === "INPUT",
    );
    if (known) return known;
    if (field && field.tagName === "INPUT" && !field.readOnly) return field;
    // Vu sur la vraie page : « Trouver une catégorie », « Rechercher une marque ».
    const byPlaceholder = [...document.querySelectorAll("input")].find(
      (i) => !inPanel(i) && visible(i) && /^(trouver|rechercher) un/.test(norm(i.placeholder)),
    );
    if (byPlaceholder) return byPlaceholder;
    const inputs = [...document.querySelectorAll('input[type="search"], input[type="text"], input:not([type])')].filter(
      (i) => !inPanel(i) && visible(i) && !i.readOnly && i.closest(LIST_SCOPE),
    );
    return inputs[0] || null;
  }

  const shows = (field, value) => {
    const v = norm(value);
    if (!field) return false;
    const own = norm(field.value || field.textContent || field.getAttribute("aria-label") || "");
    if (own.includes(v)) return true;
    const box = field.closest("div");
    return !!box && norm(box.textContent).includes(v);
  };

  async function openField(field) {
    press(field);
    await sleep(350);
  }

  /** Ce que Vinted affiche dans un champ : dans la case elle-même, ou dans un texte à côté. */
  function valueOf(key) {
    const el = find(SPECS[key]);
    if (!el) return "";
    if (el.tagName === "INPUT" && el.value) return el.value.trim();
    const id = el.getAttribute("data-testid");
    const span = id && document.querySelector(`[data-testid="${id}--value"]`);
    const t = span ? span.textContent.trim() : "";
    return /^selectionne/.test(norm(t)) ? "" : t;
  }
  const isSet = (key, value) => norm(valueOf(key)) === norm(value);

  /**
   * Une fois la catégorie choisie, Vinted coche tout seul une marque, une taille et une couleur d'après les photos.
   * On le laisse finir : sinon la liste qu'on ouvre se referme, et recliquer une couleur déjà cochée la décoche.
   */
  async function suggestionsSettled() {
    const read = () => ["brand", "size", "color"].map(valueOf).join("|");
    await waitFor(() => find(SPECS.size) || find(SPECS.condition), 3500);
    const start = Date.now();
    let last = read();
    let since = Date.now();
    while (Date.now() - start < 4000) {
      await sleep(120);
      const now = read();
      if (now !== last) {
        last = now;
        since = Date.now();
      }
      if (Date.now() - start > 1200 && Date.now() - since > 600) return;
    }
  }

  const splitValues = (text) => text.split(/\s*,\s*/).filter(Boolean);
  /** Couleurs : on retire celles que Vinted a cochées en trop, on ajoute celles qui manquent, puis on relit. */
  async function chooseColors(values) {
    const wanted = values.map(norm);
    for (let pass = 0; pass < 3; pass++) {
      const shown = splitValues(valueOf("color"));
      const extra = shown.filter((c) => !wanted.includes(norm(c)));
      const left = values.filter((c) => !shown.map(norm).includes(norm(c)));
      if (!extra.length && !left.length) return { ok: true };
      // Une seule case par passage dans la liste : Vinted peut la refermer après la deuxième couleur.
      for (const c of [...extra, ...left]) {
        const r = await choose(find(SPECS.color), [c], { exact: true, search: false, close: true });
        if (!r.ok && left.includes(c)) return { ok: false, unknown: c };
        await sleep(200);
      }
    }
    const shown = splitValues(valueOf("color")).map(norm);
    const missing = values.filter((c) => !shown.includes(norm(c)));
    return { ok: !missing.length, missing };
  }

  /** Choisit une valeur (ou un chemin de valeurs) dans une liste de Vinted. */
  async function choose(field, steps, { search = true, close = false, exact = false, open = true } = {}) {
    if (open) await openField(field);
    for (const step of steps) {
      let opt = await waitFor(() => findOption(step, field, exact), 1800);
      if (!opt && search) {
        const box = listSearch(field);
        if (box) {
          typeInto(box, step);
          opt = await waitFor(() => findOption(step, field, exact), 2500);
        }
      }
      if (!opt) {
        misses.push({ step, seen: visibleOptions() });
        escape();
        return { ok: false, missing: step };
      }
      pick(opt);
      await sleep(400);
    }
    const done = doneButton();
    if (done) {
      press(done);
      await sleep(250);
    } else if (close) {
      escape();
      await sleep(150);
    }
    return { ok: true };
  }

  // ---------- Tailles et catégorie : formes propres à Vinted ----------

  /**
   * Vinted range les tailles par onglets (S/M/L, EU, FR, UK, IT, US) avec des puces « FR 42 ».
   * On essaie plusieurs écritures, de la plus sûre à la moins sûre.
   */
  function sizeCandidates(size) {
    const s = String(size || "").trim();
    if (!s) return [];
    if (/^taille unique$/i.test(s)) return ["Taille unique"];
    // Jeans : « W33 | FR 42 » chez les hommes ; chez les femmes Vinted n'a que des puces « FR 34 ».
    const jean = /^W\s*(\d+)\s*\|\s*FR\s*(\d+)/i.exec(s);
    if (jean) return [s, `FR ${jean[2]}`, `W${jean[1]}`];
    if (/^W\d+/i.test(s)) return [s];
    const out = [];
    const parts = s.split(/\s*\/\s*/).filter(Boolean);
    const letters = parts.find((p) => /^(\d?X{0,3}[SML]|XXXS|XXS|XS|\dXL|XXL|XXXL|XL)$/i.test(p));
    const nums = parts.filter((p) => /^\d{2}$/.test(p));
    // Fiche Vendia « XL / 42 / 14 » ou « 42/44 » : le premier nombre est la taille française.
    const fr = nums[0];
    if (fr) out.push(`FR ${fr}`, `EU ${fr}`);
    if (letters) out.push(letters.toUpperCase());
    out.push(s);
    return [...new Set(out)];
  }

  /** L'onglet de la grille des tailles qui contient cette puce (« FR » pour « FR 42 », « S/M/L » pour « M »). */
  function sizeTab(chip) {
    const m = /^(EU|FR|UK|IT|US)\s/i.exec(chip);
    const want = m ? m[1].toUpperCase() : /^[0-9]*X*[SML]$|^X+[SL]$|^\dXL$/i.test(chip) ? "S/M/L" : null;
    if (!want) return null;
    const group = document.querySelector('[data-testid="size-grid-chips"]');
    if (!group) return null;
    return [...group.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === want) || null;
  }

  async function chooseSize(field, size) {
    const tries = sizeCandidates(size);
    const value = () => norm(valueOf("size"));
    // Vinted l'a peut-être déjà cochée d'après la photo de l'étiquette.
    const already = tries.find((chip) => value() === norm(chip));
    if (already) return { ok: true, chip: already };
    await openField(field);
    for (const chip of tries) {
      let opt = findOption(chip, field, true);
      if (!opt) {
        const tab = sizeTab(chip);
        if (tab) {
          press(tab.closest('button, [role="radio"], [role="tab"], label') || tab);
          await sleep(400);
          opt = await waitFor(() => findOption(chip, field, true), 1200);
        }
      }
      if (!opt) continue;
      pick(opt);
      await sleep(400);
      if (document.querySelector('[data-testid="category-size-single-grid_chips-content"]')) escape();
      await sleep(150);
      if (value() === norm(chip)) return { ok: true, chip };
      // Choisie mais écrite autrement : on regarde quand même ce que montre le champ.
      if (value().includes(norm(chip)) || (!value() && shows(find(SPECS.size) || field, chip))) return { ok: true, chip };
    }
    misses.push({ step: size, seen: visibleOptions() });
    escape();
    return { ok: false, tried: tries };
  }

  /**
   * Vinted propose ses propres catégories (« Deux pièces — Femmes > Vêtements > Maillots de bain »)
   * dès que les photos sont là, et a un champ « Trouver une catégorie ».
   * On prend la ligne dont le chemin est exactement celui de Vendia ; sinon on descend dans la liste.
   */
  function categoryRow(path) {
    // Lettres et chiffres seuls : la ligne colle le nom et le chemin, avec ou sans tiret ni espace.
    const bare = (x) => norm(x).replace(/[^a-z0-9]/g, "");
    const want = bare(path[path.length - 1]) + bare(path.slice(0, -1).join(""));
    const rows = [...document.querySelectorAll('[role="radio"], [role="option"], li')].filter((el) => !inPanel(el) && visible(el));
    return rows.find((el) => bare(el.textContent) === want) || null;
  }

  async function chooseCategory(field, path) {
    await openField(field);
    let row = path.length > 1 ? await waitFor(() => categoryRow(path), 1200) : null;
    let how = "suggestion de Vinted";
    if (!row && path.length > 1) {
      const box = document.getElementById("catalog-search-input") || listSearch(field);
      if (box) {
        typeInto(box, path[path.length - 1]);
        row = await waitFor(() => categoryRow(path), 2500);
        how = "recherche";
        if (!row) {
          typeInto(box, "");
          await sleep(500);
        }
      }
    }
    if (row) {
      pick(row);
      await sleep(500);
      return { ok: true, how };
    }
    // La liste est peut-être restée ouverte : on ne la rouvre que si elle s'est fermée.
    const stillOpen = () => {
      const box = document.getElementById("catalog-search-input") || listSearch(field);
      return !!box && visible(box);
    };
    const r = await choose(field, path, { exact: true, search: false, open: !stillOpen() });
    return { ...r, how: "liste" };
  }

  // ---------- Remplissage ----------

  async function dataUrlToFile(dataUrl, name) {
    const blob = await (await fetch(dataUrl)).blob();
    const ext = blob.type === "image/png" ? "png" : "jpg";
    return new File([blob], `${name}.${ext}`, { type: blob.type || "image/jpeg" });
  }

  async function fill(listing, onStep) {
    const report = [];
    const add = (label, ok, note) => {
      report.push({ label, ok, note });
      onStep(report);
    };

    // La page Vinted se charge en plusieurs fois : on attend le formulaire.
    await waitFor(() => find(SPECS.title) || photoInput(), 15000, 250);

    // 1. Photos, dans l'ordre de Vendia.
    const input = photoInput();
    if (!listing.photos.length) add("Photos", false, "aucune photo dans la fiche Vendia");
    else if (!input) add("Photos", false, "zone photos introuvable : ajoutez-les à la main");
    else {
      const files = await Promise.all(listing.photos.map((p, i) => dataUrlToFile(p, `${listing.code || "pli"}-${i + 1}`)));
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      input.files = dt.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      add("Photos", true, `${files.length} photo(s)`);
      await sleep(600);
    }

    // 2. Textes.
    for (const [key, label] of [
      ["title", "Titre"],
      ["description", "Description"],
    ]) {
      const value = listing[key];
      if (!value) continue;
      const el = find(SPECS[key]);
      if (!el) add(label, false, "champ introuvable");
      else {
        typeInto(el, value);
        el.blur();
        add(label, true, "rempli");
      }
    }

    // 3. Listes : la catégorie d'abord, car la taille et la matière en dépendent.
    const lists = [
      ["category", "Catégorie", listing.categoryPath.length ? listing.categoryPath : listing.category ? [listing.category] : []],
      ["brand", "Marque", listing.brand ? [listing.brand] : []],
      ["size", "Taille", listing.size ? [listing.size] : []],
      ["condition", "État", listing.condition ? [listing.condition] : []],
      ["color", "Couleur", listing.colors.slice(0, 2)],
      // Vendia envoie les noms de Vinted (« Coton », pas « 100 % coton ») ; l'ancien champ sert de secours.
      ["material", "Matériau", listing.materials.length ? listing.materials : listing.material ? [listing.material] : []],
    ];
    let categoryOk = true;
    for (const [key, label, values] of lists) {
      if (!values.length) {
        // Rien dans Vendia : on ne coche rien, mais on dit ce qu'il reste à faire.
        if (key === "category") {
          categoryOk = false;
          add(label, false, "pas de catégorie dans la fiche Vendia");
        } else if (key === "size" && categoryOk && find(SPECS.size)) {
          const guess = valueOf("size");
          add(label, false, guess ? `pas de taille dans Vendia ; Vinted propose « ${guess} », vérifiez` : "pas de taille dans la fiche Vendia");
        }
        continue;
      }
      // Sans catégorie, Vinted n'affiche pas les autres listes : inutile de les attendre.
      const field = await waitFor(() => find(SPECS[key]), key === "category" ? 1500 : categoryOk ? 3500 : 300);
      if (!field) {
        if (!categoryOk) add(label, false, "apparaît une fois la catégorie choisie");
        else if (key === "material") add(label, null, "pas demandée par Vinted pour cette catégorie");
        else add(label, false, "champ introuvable");
        continue;
      }
      if (key === "category") {
        // Libellés exacts uniquement (« Accessoires » ne doit pas ouvrir « Accessoires de mode »),
        // puis on vérifie que Vinted affiche bien la catégorie choisie.
        const r = await chooseCategory(field, values);
        const last = values[values.length - 1];
        const chosen = r.ok && (valueOf("category") ? isSet("category", last) : shows(find(SPECS.category) || field, last));
        if (!chosen) {
          escape();
          categoryOk = false;
          add(label, false, `« ${values.join(" › ")} » n'existe pas chez Vinted : choisissez-la vous-même, puis corrigez-la dans la fiche Vendia`);
        } else {
          add(label, true, last);
          await suggestionsSettled();
        }
        continue;
      }
      if (key === "brand" && field.tagName === "INPUT" && !field.readOnly) {
        typeInto(field, values[0]);
        await sleep(500);
        const opt = await waitFor(() => findOption(values[0], field), 2500);
        if (opt) {
          pick(opt);
          await sleep(300);
          add(label, true, values[0]);
        } else add(label, false, `« ${values[0]} » tapée, choisissez-la dans la liste`);
        continue;
      }
      if (key === "size") {
        const r = await chooseSize(field, values[0]);
        add(label, r.ok, r.ok ? r.chip : `« ${values[0]} » introuvable (essayé : ${r.tried.join(", ")}) : choisissez-la vous-même`);
        continue;
      }
      if (key === "brand") {
        // « Denizen from Levi's » : Vinted connaît souvent « Denizen » ou « Levi's » seuls.
        const tries = [...new Set([values[0], ...values[0].split(/\s+(?:from|by|x|pour|par)\s+/i), values[0].split(/\s+/)[0]].map((b) => b.trim()).filter(Boolean))];
        let got = tries[0] && isSet("brand", tries[0]) ? tries[0] : null;
        for (const b of got ? [] : tries) {
          // Vinted a déjà coché cette marque : rien à toucher.
          const r = isSet("brand", b) ? { ok: true } : await choose(find(SPECS.brand) || field, [b]);
          if (r.ok) {
            got = b;
            break;
          }
          await sleep(300);
        }
        const shownBrand = valueOf("brand");
        if (got) add(label, true, got === values[0] ? got : `${got} (pour « ${values[0]} »)`);
        else if (shownBrand) add(label, false, `« ${values[0]} » introuvable ; Vinted a proposé « ${shownBrand} », vérifiez`);
        else add(label, false, `« ${values[0]} » introuvable dans la liste`);
        continue;
      }
      if (key === "color") {
        const r = await chooseColors(values);
        if (r.ok) add(label, true, values.join(", "));
        else if (r.unknown) add(label, false, `« ${r.unknown} » introuvable dans la liste : choisissez-la vous-même`);
        else add(label, false, `${r.missing.join(", ")} pas cochée : choisissez-la vous-même`);
        continue;
      }
      if (key === "material") {
        // Cases à cocher : chaque matière est cherchée seule, une matière absente n'empêche pas les autres.
        const got = [];
        const miss = [];
        const ticked = splitValues(valueOf("material")).map(norm);
        for (const m of values) {
          // Déjà cochée : recliquer la décocherait.
          const r = ticked.includes(norm(m)) ? { ok: true } : await choose(field, [m], { close: true });
          (r.ok ? got : miss).push(m);
          await sleep(200);
        }
        if (!got.length) add(label, false, `« ${miss.join(", ")} » introuvable dans la liste de Vinted : choisissez-la vous-même`);
        else add(label, true, miss.length ? `${got.join(", ")} (pas trouvé : ${miss.join(", ")})` : got.join(", "));
        continue;
      }
      const last = values[values.length - 1];
      const r = isSet(key, last) ? { ok: true } : await choose(field, values);
      if (!r.ok) add(label, false, `« ${r.missing} » introuvable dans la liste`);
      else add(label, true, shows(find(SPECS[key]) || field, last) ? last : `${last} (à vérifier)`);
    }

    // 4. Le prix en dernier : il apparaît parfois après la catégorie.
    if (listing.price) {
      const el = await waitFor(() => find(SPECS.price), 1500);
      if (!el) add("Prix", false, "champ introuvable");
      else {
        typeInto(el, listing.price);
        el.blur();
        add("Prix", true, `${listing.price} €`);
      }
    } else add("Prix", false, "pas de prix dans la fiche Vendia");
    return report;
  }

  // ---------- Diagnostic ----------

  // Décrit les champs de la page (jamais leur contenu) pour corriger un champ non trouvé.
  function diagnostic() {
    const labelOf = (el) => {
      if (el.id) {
        const l = document.querySelector(`label[for="${window.CSS.escape(el.id)}"]`);
        if (l) return l.textContent.trim().slice(0, 60);
      }
      let scope = el.parentElement;
      for (let i = 0; i < 4 && scope; i++, scope = scope.parentElement) {
        const l = scope.querySelector("label");
        if (l) return l.textContent.trim().slice(0, 60);
      }
      return "";
    };
    const fields = [...document.querySelectorAll('input, textarea, select, [role="combobox"], [aria-haspopup], [contenteditable="true"]')]
      .filter((el) => !inPanel(el))
      .slice(0, 80)
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute("type") || "",
        id: el.id || "",
        name: el.getAttribute("name") || "",
        placeholder: (el.getAttribute("placeholder") || "").slice(0, 60),
        aria: (el.getAttribute("aria-label") || "").slice(0, 60),
        role: el.getAttribute("role") || "",
        testid: el.getAttribute("data-testid") || (el.closest("[data-testid]") || { getAttribute: () => "" }).getAttribute("data-testid") || "",
        label: labelOf(el),
        accept: el.getAttribute("accept") || "",
      }));
    const lists = [...document.querySelectorAll(LIST_SCOPE)]
      .filter((el) => !inPanel(el) && visible(el))
      .slice(0, 10)
      .map((el) => ({ role: el.getAttribute("role") || "", cls: String(el.className || "").slice(0, 80), testid: el.getAttribute("data-testid") || "" }));
    const testids = [...new Set([...document.querySelectorAll("[data-testid]")].filter((el) => !inPanel(el)).map((el) => el.getAttribute("data-testid")))].slice(0, 200);
    const report = current && current.report ? current.report.map((r) => ({ field: r.label, ok: r.ok, note: r.note })) : [];
    const l = current && current.listing;
    const tried = l ? { categoryPath: l.categoryPath, size: l.size, condition: l.condition, colors: l.colors, brand: l.brand } : {};
    return JSON.stringify({ page: location.pathname, extension: chrome.runtime.getManifest().version, report, tried, misses: misses.slice(-6), fields, openLists: lists, testids });
  }

  // Copie dans le presse-papiers, avec une méthode de secours si Chrome refuse la première.
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.documentElement.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      ta.remove();
      return ok;
    }
  }

  // ---------- Panneau Vendia (en bas à droite) ----------

  let host = null;
  let shadow = null;
  let collapsed = false;
  let current = null; // { listing, report, busy }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const STYLE = `
    :host { all: initial; }
    .box { position: fixed; right: 18px; bottom: 18px; z-index: 2147483000; width: 340px; max-height: calc(100vh - 36px); overflow: auto;
      background: #fff; color: #0a0a14; border: 2px solid #0a0a14;
      font: 13.5px/1.45 "Segoe UI", system-ui, -apple-system, sans-serif; }
    .head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; background: #1d33f0; color: #fff; }
    .head b { font-size: 14px; }
    .head span { opacity: .85; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .head button { all: unset; cursor: pointer; padding: 2px 6px; font-size: 13px; }
    .head button:hover { background: rgba(255,255,255,.15); }
    .body { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
    .main { all: unset; box-sizing: border-box; text-align: center; cursor: pointer; background: #1d33f0; color: #fff; font-weight: 600; padding: 10px 12px; }
    .main.alt { background: #fff; color: #1d33f0; border: 1px solid #1d33f0; }
    .main:hover { filter: brightness(.93); }
    .main:focus-visible, .copy:focus-visible { outline: 2px solid #1d33f0; outline-offset: 2px; }
    .status { margin: 0; font-weight: 600; font-size: 14px; padding: 10px 12px; }
    .status.done { background: #b9d3ff; color: #0a0a14; }
    .status.part { background: #ffd91a; color: #0a0a14; }
    .status.work { background: #f3f3f6; color: #0a0a14; }
    .status.stop { background: #fff; color: #c42b0b; border: 2px solid #c42b0b; }
    ol.steps { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 4px; }
    ol.steps li { display: list-item; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
    li { display: grid; grid-template-columns: 16px 74px 1fr; gap: 6px; }
    .ok { color: #1d33f0; } .ko { color: #c42b0b; } .k { color: #5a5a66; } .n { overflow-wrap: anywhere; }
    .copy { all: unset; cursor: pointer; font-size: 12px; border: 1px solid #0a0a14; padding: 2px 8px; }
    .copy:hover { background: #f3f3f6; }
    .muted { margin: 0; color: #5a5a66; font-size: 12.5px; }
  `;

  function statusLine(state) {
    if (!state.report) return "";
    if (state.listing && state.listing.series && state.listing.draft && state.busy)
      return `<p class="status work">Remplissage puis brouillon… ne touchez à rien, l'article suivant s'ouvre tout seul.</p>`;
    if (state.listing && state.listing.series && state.listing.draft && !state.busy) {
      const d = state.report.find((r) => r.label === "Brouillon");
      if (d && d.ok)
        return `<p class="status done">Brouillon enregistré. ${series && series.index >= series.total ? "Série terminée : dans votre dressing Vinted, cliquez « Brouillons »." : "Ouverture de l'article suivant…"}</p>`;
    }
    if (state.listing && state.listing.series && !state.busy && seriesActive())
      return `<p class="status ${state.report.some((r) => r.ok === false) ? "part" : "done"}">${
        state.report.some((r) => r.ok === false) ? `À faire vous-même : ${esc(state.report.filter((r) => r.ok === false).map((r) => r.label).join(", "))}. Puis` : "Vérifiez, puis"
      } cliquez « Sauvegarder le brouillon » de Vinted. L'article suivant s'ouvrira tout seul.</p>`;
    if (state.busy) return `<p class="status work">${state.listing && state.listing.draft ? "Remplissage puis brouillon" : "Remplissage"} en cours… ne touchez à rien quelques secondes.</p>`;
    const draft = state.report.find((r) => r.label === "Brouillon");
    if (draft && draft.ok) return `<p class="status done">Brouillon enregistré sur Vinted. Rien n'est publié : vous le retrouvez dans vos brouillons, et c'est vous qui cliquez « Ajouter » quand vous voulez.</p>`;
    const missing = state.report.filter((r) => r.ok === false).map((r) => r.label);
    if (!missing.length) return `<p class="status done">Tout est rempli. Vérifiez, puis cliquez vous-même sur « Ajouter ».</p>`;
    return `<p class="status part">Presque tout est rempli. À faire vous-même : ${esc(missing.join(", "))}. Puis vérifiez et cliquez sur « Ajouter ».</p>`;
  }

  function render() {
    if (!host) {
      host = document.createElement("div");
      host.id = "pli-fill-panel";
      shadow = host.attachShadow({ mode: "open" });
      document.documentElement.appendChild(host);
    }
    const state = current || { listing: null };
    const l = state.listing;
    const pos = l && l.series && series && series.id === l.series.id ? `Série ${l.series.index + 1} sur ${l.series.total} · ` : "";
    const head = `<div class="head"><b>Vendia</b><span>${l ? esc(pos + (l.shop && l.shop.name ? l.shop.name + " · " : "") + l.code + " · " + (l.title || "")) : "aucune annonce"}</span>
      <button type="button" data-act="toggle" title="Réduire ou ouvrir">${collapsed ? "▴" : "▾"}</button></div>`;
    let body = "";
    let toCopy = [];
    if (!collapsed && !l) {
      body = `<div class="body"><p class="muted">Aucune annonce reçue. Dans Vendia, ouvrez une fiche et cliquez « Poster sur Vinted ».</p></div>`;
    } else if (!collapsed && state.ask) {
      const shopName = (l.shop && l.shop.name) || "cette boutique";
      body = `<div class="body">
        <p class="status work">Sur Vinted, vous êtes connecté en tant que <b>${esc(state.ask.who)}</b>.<br>Cet article est rangé dans <b>${esc(shopName)}</b>.<br>Est-ce bien le compte Vinted de ${esc(shopName)} ?</p>
        <button type="button" class="main" data-act="yes">Oui, c'est le compte de ${esc(shopName)}</button>
        <button type="button" class="main alt" data-act="no">Non, je dois changer de compte</button>
        <p class="muted">Une seule fois : ensuite, Vendia remplira les articles de ${esc(shopName)} uniquement sur ce compte.</p>
      </div>`;
    } else if (!collapsed && state.blocked && !state.busy) {
      const bl = state.blocked;
      body = `<div class="body">
        <p class="status stop"><b>⛔ ${esc(bl.title)}</b><br>${esc(bl.text)}</p>
        <ol class="steps">${(bl.steps || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
        <button type="button" class="main alt" data-act="fill">C'est fait, remplir maintenant</button>
      </div>`;
    } else if (!collapsed) {
      const rows = state.report
        ? `<ul>${state.report
            .map((r) => `<li><span class="${r.ok ? "ok" : r.ok === null ? "k" : "ko"}">${r.ok ? "✓" : r.ok === null ? "–" : "✗"}</span><span class="k">${esc(r.label)}</span><span class="n">${esc(r.note)}</span></li>`)
            .join("")}</ul>`
        : "";
      const values = {
        Catégorie: l.category,
        Marque: l.brand,
        Taille: l.size,
        État: l.condition,
        Couleur: l.colors.join(", "),
        Matériau: l.material,
        Titre: l.title,
        Description: l.description,
        Prix: l.price,
      };
      if (state.report && !state.busy) toCopy = state.report.filter((r) => r.ok === false && values[r.label]).map((r) => [r.label, values[r.label]]);
      body = `<div class="body">
        ${statusLine(state)}
        ${state.report ? "" : `<button type="button" class="main" data-act="fill">Remplir l'annonce</button>`}
        ${rows}
        ${toCopy.length ? `<ul>${toCopy.map(([k, v], i) => `<li><span></span><span class="k">${esc(k)}</span><span class="n">${esc(v.length > 60 ? v.slice(0, 60) + "…" : v)} <button type="button" class="copy" data-copy="${i}">Copier</button></span></li>`).join("")}</ul>` : ""}
        ${state.report && !state.busy ? `<button type="button" class="main alt" data-act="fill">Remplir à nouveau</button>` : ""}
        ${pos && seriesActive() && !state.busy ? `<div style="display:flex;gap:8px"><button type="button" class="main alt" style="flex:1" data-act="skip">Passer cet article</button><button type="button" class="main alt" style="flex:1" data-act="stop">Arrêter la série</button></div>` : ""}
        <p class="muted">Vendia ne clique jamais sur « Ajouter » : c'est vous qui publiez.${l.draft ? " En mode brouillon, Vendia clique seulement « Sauvegarder le brouillon »." : ""}</p>
        <p class="muted">Un champ reste vide ? <button type="button" class="copy" data-act="diag">Copier le diagnostic</button> et collez-le à Claude.</p>
      </div>`;
    }
    shadow.innerHTML = `<style>${STYLE}</style><div class="box">${head}${body}</div>`;
    shadow.querySelector('[data-act="toggle"]').addEventListener("click", () => {
      collapsed = !collapsed;
      render();
    });
    shadow.querySelectorAll("[data-copy]").forEach((b) =>
      b.addEventListener("click", async () => {
        const ok = await copyText(toCopy[Number(b.dataset.copy)][1]);
        b.textContent = ok ? "Copié" : "Échec";
        setTimeout(() => (b.textContent = "Copier"), 1400);
      }),
    );
    const skipBtn = shadow.querySelector('[data-act="skip"]');
    if (skipBtn) skipBtn.addEventListener("click", () => advanceSeries(false));
    const stopBtn = shadow.querySelector('[data-act="stop"]');
    if (stopBtn) stopBtn.addEventListener("click", () => stopSeries());
    const yesBtn = shadow.querySelector('[data-act="yes"]');
    if (yesBtn) yesBtn.addEventListener("click", () => confirmAccount(true));
    const noBtn = shadow.querySelector('[data-act="no"]');
    if (noBtn) noBtn.addEventListener("click", () => confirmAccount(false));
    const fillBtn = shadow.querySelector('[data-act="fill"]');
    if (fillBtn) fillBtn.addEventListener("click", () => run());
    const diagBtn = shadow.querySelector('[data-act="diag"]');
    if (diagBtn)
      diagBtn.addEventListener("click", async () => {
        let text;
        try {
          text = diagnostic();
        } catch (e) {
          text = JSON.stringify({ erreur: String((e && e.message) || e) });
        }
        diagBtn.textContent = (await copyText(text)) ? "Copié" : "Échec";
      });
  }

  // ---------- Bonne boutique, bon compte Vinted ----------
  // Chaque article vient d'une boutique Vendia (Boutique 1, Boutique 2…, une par compte Vinted).
  // Avant de remplir, on vérifie que le compte Vinted ouvert dans cet onglet est le sien.
  const LINKS_KEY = "pliShopLinks";

  // blocked = { title, text, steps[] } : affiché en rouge, avec quoi faire.
  async function accountGate(listing) {
    const shop = listing.shop;
    if (!shop || !shop.id) return { ok: true };
    const me = window.__vendiaVintedMe ? window.__vendiaVintedMe() : null;
    if (!me) return { ok: true, row: { label: "Compte", ok: null, note: "compte Vinted non vérifié" } };
    const { [LINKS_KEY]: links = {} } = await chrome.storage.local.get(LINKS_KEY);
    const who = me.login ? `« ${me.login} »` : `n° ${me.id}`;
    const mine = links[shop.id] || {};
    const expected = shop.vintedMemberId || mine.memberId || "";
    const steps = (target) => [
      "En haut à droite de Vinted, cliquez sur votre photo puis « Se déconnecter ».",
      `Connectez-vous au compte Vinted de ${shop.name}${target ? ` (${target})` : ""}.`,
      "Retournez dans Vendia et cliquez à nouveau « Mettre en brouillon » ou « Poster sur Vinted ».",
    ];
    if (expected) {
      if (expected === me.id) return { ok: true, row: { label: "Compte", ok: true, note: `${who}, boutique « ${shop.name} »` } };
      const expLogin = shop.vintedLogin || mine.login || "";
      return {
        blocked: {
          title: "Mauvais compte Vinted : rien n'a été rempli",
          text: `Cet article est rangé dans ${shop.name}, mais vous êtes connecté sur Vinted au compte ${who}.`,
          steps: steps(expLogin ? `« ${expLogin} »` : ""),
        },
      };
    }
    const others = [
      ...(Array.isArray(shop.others) ? shop.others.map((o) => [o.name, o.vintedMemberId]) : []),
      ...Object.entries(links).filter(([id]) => id !== shop.id).map(([, l]) => [l.shopName || "une autre boutique", l.memberId]),
    ];
    const taken = others.find(([, id]) => id && id === me.id);
    if (taken)
      return {
        blocked: {
          title: "Mauvais compte Vinted : rien n'a été rempli",
          text: `Cet article est rangé dans ${shop.name}, mais le compte Vinted ouvert (${who}) est celui de ${taken[0]}.`,
          steps: steps(""),
        },
      };
    return { ask: { id: me.id, login: me.login, who } };
  }

  async function stopSeriesQuietly() {
    const { [SERIES_KEY]: s } = await chrome.storage.local.get(SERIES_KEY);
    if (!s || s.stopped) return false;
    series = { ...s, stopped: true };
    await chrome.storage.local.set({ [SERIES_KEY]: series });
    return true;
  }

  async function confirmAccount(yes) {
    const mine = current;
    if (!mine || !mine.ask || !mine.listing.shop) return;
    const shop = mine.listing.shop;
    if (yes) {
      const { [LINKS_KEY]: links = {} } = await chrome.storage.local.get(LINKS_KEY);
      links[shop.id] = { memberId: mine.ask.id, login: mine.ask.login, shopName: shop.name, at: Date.now(), synced: false };
      await chrome.storage.local.set({ [LINKS_KEY]: links });
      mine.ask = null;
      run(mine.autoRun);
      return;
    }
    const stopped = mine.listing.series ? await stopSeriesQuietly() : false;
    mine.ask = null;
    mine.blocked = {
      title: `D'accord, rien n'a été rempli${stopped ? " et la série est arrêtée" : ""}`,
      text: `Il faut être connecté sur Vinted au compte de ${shop.name}.`,
      steps: [
        "En haut à droite de Vinted, cliquez sur votre photo puis « Se déconnecter ».",
        `Connectez-vous au compte Vinted de ${shop.name}.`,
        "Retournez dans Vendia et cliquez à nouveau « Mettre en brouillon » ou « Poster sur Vinted ».",
      ],
    };
    render();
  }

  async function run(autoRun = false) {
    if (!current || !current.listing || current.busy) return;
    const mine = current;
    mine.autoRun = autoRun;
    const gate = await accountGate(mine.listing);
    mine.blocked = gate.blocked || null;
    mine.ask = gate.ask || null;
    if (!gate.ok) {
      if (gate.blocked && mine.listing.series && (await stopSeriesQuietly())) mine.blocked.text += " La série de brouillons est arrêtée : relancez-la depuis Vendia.";
      mine.report = null;
      if (current === mine) render();
      return;
    }
    const lead = gate.row ? [gate.row] : [];
    mine.busy = true;
    filledHere = true;
    mine.report = [...lead];
    render();
    try {
      const filled = await fill(mine.listing, (r) => {
        mine.report = [...lead, ...r];
        if (current === mine) render();
      });
      const report = [...lead, ...filled];
      mine.report = report;
      if (mine.listing.draft && mine.autoRun) {
        const d = await saveDraft(mine.listing, filled);
        mine.report = [...report, { label: "Brouillon", ok: d.ok, note: d.note }];
        // Série : le brouillon part tel quel, même incomplet, et on passe au suivant.
        if (d.ok && mine.listing.series) {
          mine.busy = false;
          if (current === mine) render();
          await advanceSeries(true, { leaveIfStuck: true });
          return;
        }
      }
    } catch (e) {
      mine.report = [...(mine.report || []), { label: "Erreur", ok: false, note: String((e && e.message) || e) }];
    }
    mine.busy = false;
    if (current === mine) render();
  }

  function normalise(listing) {
    if (!listing) return null;
    return {
      ...listing,
      photos: Array.isArray(listing.photos) ? listing.photos : [],
      categoryPath: Array.isArray(listing.categoryPath) ? listing.categoryPath : [],
      colors: Array.isArray(listing.colors) ? listing.colors : listing.color ? [listing.color] : [],
      materials: Array.isArray(listing.materials) ? listing.materials : [],
    };
  }

  // ---------- Série de brouillons ----------

  function seriesPanel(text, finished = false, paused = false) {
    current = null;
    if (!host) {
      host = document.createElement("div");
      host.id = "pli-fill-panel";
      shadow = host.attachShadow({ mode: "open" });
      document.documentElement.appendChild(host);
    }
    const html = `<style>${STYLE}</style><div class="box"><div class="head"><b>Vendia</b><span>Série de brouillons</span></div><div class="body">
      <p class="status ${finished ? "done" : "work"}">${esc(text)}</p>
      ${paused ? `<button type="button" class="main" data-act="now">Passer la pause</button>` : ""}
      ${finished ? "" : `<button type="button" class="main alt" data-act="stop">Arrêter la série</button>`}</div></div>`;
    if (shadow.innerHTML === html) return;
    shadow.innerHTML = html;
    const nowBtn = shadow.querySelector('[data-act="now"]');
    if (nowBtn) nowBtn.addEventListener("click", () => skipPause());
    const stopBtn = shadow.querySelector('[data-act="stop"]');
    if (stopBtn) stopBtn.addEventListener("click", () => stopSeries());
  }

  async function skipPause() {
    const { [SERIES_KEY]: s } = await chrome.storage.local.get(SERIES_KEY);
    if (!s) return;
    series = { ...s, advancedAt: 0 };
    await chrome.storage.local.set({ [SERIES_KEY]: series });
    refresh();
  }

  async function stopSeries() {
    const { [SERIES_KEY]: s } = await chrome.storage.local.get(SERIES_KEY);
    if (!s) return;
    series = { ...s, stopped: true };
    await chrome.storage.local.set({ [SERIES_KEY]: series });
    closePanel();
    refresh();
  }

  function closePanel() {
    if (!host) return;
    host.remove();
    host = null;
    current = null;
  }

  /** Passe à l'article suivant de la série ; `saved` : vous venez d'enregistrer le brouillon. */
  async function advanceSeries(saved, { leaveIfStuck = false } = {}) {
    const l = current && current.listing;
    const { [SERIES_KEY]: s } = await chrome.storage.local.get(SERIES_KEY);
    if (!l || !l.series || !s || s.id !== l.series.id || s.index !== l.series.index) return;
    if (saved) {
      const missing = (current.report || []).filter((r) => r.ok === false).map((r) => r.label);
      const { [DRAFTS_KEY]: drafts = {} } = await chrome.storage.local.get(DRAFTS_KEY);
      drafts[l.code || "?"] = { at: Date.now(), missing };
      const kept = Object.fromEntries(Object.entries(drafts).sort((a, b) => b[1].at - a[1].at).slice(0, 300));
      await chrome.storage.local.set({ [DRAFTS_KEY]: kept });
    }
    series = { ...s, index: s.index + 1, advancedAt: Date.now() };
    await chrome.storage.local.set({ [SERIES_KEY]: series });
    if (current) render();
    // Vinted quitte la page Vendre après un brouillon enregistré. S'il reste dessus (refus, souci de réseau),
    // on le note pour cet article et on passe quand même au suivant : la série ne reste jamais bloquée.
    if (saved && leaveIfStuck) {
      const left = await waitFor(() => !isSellPage(), 12000, 300);
      if (!left) {
        const { [DRAFTS_KEY]: drafts = {} } = await chrome.storage.local.get(DRAFTS_KEY);
        const prev = drafts[l.code || "?"] || { missing: [] };
        drafts[l.code || "?"] = { at: Date.now(), missing: [...new Set([...(prev.missing || []), "brouillon peut-être pas enregistré"])] };
        await chrome.storage.local.set({ [DRAFTS_KEY]: drafts });
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- page de Vinted, pas de Vendia
        if (series.index < series.total) location.href = `${location.origin}/items/new`;
      }
    }
    // Passer sans enregistrer : on recharge une page Vendre vierge pour le suivant.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- page de Vinted, pas de Vendia
    if (!saved && series.index < series.total) location.href = `${location.origin}/items/new`;
  }

  // C'est VOUS qui cliquez « Sauvegarder le brouillon » : on le note, et la série avance.
  document.addEventListener(
    "click",
    (event) => {
      if (!event.isTrusted || !isSellPage() || !current || !current.listing || !current.listing.series || current.busy) return;
      const btn = draftButton();
      if (btn && event.target instanceof Node && btn.contains(event.target)) advanceSeries(true);
    },
    true,
  );

  let refreshing = false;
  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    try {
      const got = await chrome.storage.local.get([KEY, SERIES_KEY, DRAFTS_KEY]);
      series = got[SERIES_KEY] || null;
      const raw = got[KEY];
      const listing = normalise(raw);
      const nextOfSeries =
        seriesActive() && listing && listing.series && listing.series.id === series.id && listing.series.index === series.index && !listing.claimedAt ? listing : null;
      const inSeries = !!(listing && listing.series && seriesActive() && listing.series.id === series.id && listing.series.index === series.index);
      if (fromVendia && inSeries) tabSeries(series.id);
      if (!isSellPage()) {
        filledHere = false;
        if (seriesActive() && seriesTab()) {
          // Le brouillon vient d'être enregistré : on ouvre la page Vendre pour l'article suivant dès qu'il est prêt.
          if (nextOfSeries && pauseLeft() > 0) {
            seriesPanel(`Pause : article suivant (${series.index + 1} sur ${series.total}) dans ${clock(pauseLeft())}.`, false, true);
            return;
          }
          if (nextOfSeries) {
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- page de Vinted, pas de Vendia
            location.href = `${location.origin}/items/new`;
            return;
          }
          seriesPanel(`Série ${series.index + 1} sur ${series.total} : Vendia prépare l'article suivant… Gardez l'onglet Vendia ouvert.`);
          return;
        }
        if (series && seriesTab() && !series.stopped && series.index >= series.total && Date.now() - series.advancedAt < 10 * 60 * 1000) {
          seriesPanel(`Série terminée : ${series.total > 1 ? `${series.total} brouillons` : "1 brouillon"}. Dans votre dressing Vinted, cliquez « Brouillons » pour ${series.total > 1 ? "les" : "le"} relire et publier.`, true);
          return;
        }
        closePanel();
        return;
      }
      if (!filledHere) {
        // Une annonce déjà passée (série avancée, brouillon enregistré, envoi d'il y a longtemps) ne revient pas
        // sur une page Vendre que vous ouvrez vous-même : la remplir à nouveau ferait un doublon.
        const saved = listing && (got[DRAFTS_KEY] || {})[listing.code || "?"];
        const past = !listing || (listing.series ? !inSeries : Date.now() - listing.sentAt > LISTING_FRESH_MS || (saved && saved.at > listing.sentAt));
        const rightTab = listing && (listing.series ? seriesTab() : fromVendia || document.visibilityState === "visible");
        if (past || !rightTab) {
          if (seriesActive() && (seriesTab() || fromVendia)) seriesPanel(`Série ${series.index + 1} sur ${series.total} : Vendia prépare l'article… Gardez l'onglet Vendia ouvert.`);
          else closePanel();
          return;
        }
      }
      const stamp = listing ? listing.sentAt : null;
      if (host && current && current.listing !== undefined && (current.listing ? current.listing.sentAt : null) === stamp) {
        if (current.series !== JSON.stringify(series)) {
          current.series = JSON.stringify(series);
          render();
        }
        return;
      }
      if (current && current.busy) return;
      // Un article de série n'est jamais rempli par-dessus un autre : il attend une page Vendre neuve.
      if (listing && listing.series && filledHere) return;
      if (nextOfSeries && pauseLeft() > 0) {
        seriesPanel(`Pause : article suivant (${series.index + 1} sur ${series.total}) dans ${clock(pauseLeft())}.`, false, true);
        return;
      }
      current = { listing, report: null, busy: false, series: JSON.stringify(series) };
      render();

      // Envoyé depuis « Poster sur Vinted » il y a moins de 3 minutes, et pas encore rempli : on remplit tout de suite.
      if (listing && listing.autoFill && !listing.claimedAt && Date.now() - listing.sentAt < AUTO_FILL_WINDOW_MS + (listing.series && series ? (series.pauseSec || 0) * 1000 : 0)) {
        await chrome.storage.local.set({ [KEY]: { ...raw, claimedAt: Date.now() } });
        run(true);
      }
    } finally {
      refreshing = false;
    }
  }

  // Vinted change de page sans recharger : on vérifie l'adresse régulièrement.
  refresh();
  setInterval(refresh, 1000);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes[KEY] || changes[SERIES_KEY])) refresh();
  });
})();
