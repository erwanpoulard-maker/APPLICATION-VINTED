// Vendia · vues et favoris de VOTRE dressing Vinted.
// Quand vous ouvrez votre propre profil Vinted, note les vues et les favoris écrits sous chaque
// annonce AFFICHÉE (Vinted en montre d'autres quand vous descendez). Vendia les range ensuite
// dans la page Performance. Lecture seule : aucun clic, aucun appel à Vinted, aucune page chargée.
(() => {
  if (window.__vendiaCloset) return;
  window.__vendiaCloset = true;
  const KEY = "pliCloset";
  const MAX = 1000;

  /** « 1 234 vues » → 1234. Un format inattendu (« 1,2 k ») est ignoré plutôt que deviné. */
  function count(text, word) {
    const m = String(text || "").trim().match(/^(\d[\d\s.\u00a0\u202f]*)\s*([a-zé]+)$/i);
    if (!m || !word.test(m[2])) return null;
    const digits = m[1].replace(/\D/g, "");
    return digits.length > 7 ? null : Number(digits);
  }

  /** Titre seul : Vinted y ajoute la marque, l'état, la taille et le prix. */
  const cleanTitle = (t) =>
    String(t || "")
      .replace(/,\s*(marque|état|taille|brand|condition|size)\s*:.*$/is, "")
      .replace(/,\s*\d[\d\s.,\u00a0\u202f]*€.*$/s, "")
      .trim()
      .slice(0, 200);

  function readCard(card) {
    const link = card.querySelector('a[href*="/items/"]');
    const id = link && ((link.getAttribute("href") || "").match(/\/items\/(\d{1,20})/) || [])[1];
    if (!id) return null;
    const text = (end) => {
      const el = card.querySelector(`[data-testid$="${end}"]`);
      return el ? el.innerText : "";
    };
    // Seul le propriétaire voit les vues : sans elles, ce n'est pas votre annonce en ligne.
    const views = count(text("--description-title"), /^(vues?|views?)$/i);
    if (views == null) return null;
    const favorites = count(text("--description-subtitle"), /^(favoris?|favou?rites?)$/i);
    const titled = link.querySelector("[title]") || card.querySelector("[title]");
    // Mention posée sur la photo (« Vendu », « Réservé »…), s'il y en a une.
    const label = (card.innerText || "")
      .split("\n")
      .map((s) => s.trim())
      .find((s) => /^(vendue?|réservée?|masquée?|brouillon|en attente|sold|reserved|hidden|draft)(?!\p{L})/iu.test(s));
    return { id, title: cleanTitle(titled ? titled.getAttribute("title") : link.getAttribute("title")), views, favorites, label: (label || "").slice(0, 40) };
  }

  /** Numéro du compte connecté si la page ouverte est son propre dressing, sinon null. */
  function ownCloset() {
    const m = location.pathname.match(/^\/member\/(\d{1,20})(?:[-/]|$)/);
    if (!m) return null;
    const me = window.__vendiaVintedMe ? window.__vendiaVintedMe() : null;
    return me && me.id === m[1] ? me : null;
  }

  const total = () => {
    for (const el of document.querySelectorAll("h1, h2, h3, h4, p, span")) {
      const m = !el.children.length && (el.textContent || "").trim().match(/^(\d[\d\s\u00a0\u202f]*)\s*(articles?|items?)$/i);
      if (m) return Number(m[1].replace(/\D/g, ""));
    }
    return 0;
  };

  let known = new Map(); // ce que cette visite a déjà lu : numéro → chiffres
  let owner = "";
  let where = "";
  let busy = false;

  async function scan() {
    if (busy) return;
    if (location.pathname !== where) {
      // Vinted change de page sans recharger : nouvelle visite, nouveau relevé.
      where = location.pathname;
      known = new Map();
      owner = "";
    }
    if (!/^\/member\/\d/.test(where)) return;
    const cards = document.querySelectorAll('[data-testid="grid-item"]');
    if (!cards.length) return;
    const me = ownCloset();
    if (!me) return;
    owner = me.id;
    const fresh = [];
    const before = known.size;
    for (const card of cards) {
      const it = readCard(card);
      if (!it) continue;
      const mark = JSON.stringify(it);
      if (known.get(it.id) === mark) continue;
      known.set(it.id, mark);
      fresh.push(it);
    }
    if (!fresh.length) return;
    busy = true;
    try {
      const at = Date.now();
      const { [KEY]: all = {} } = await chrome.storage.local.get(KEY);
      const old = all[owner] && all[owner].items ? all[owner].items : {};
      const items = { ...old };
      for (const it of fresh) items[it.id] = { ...it, at };
      const kept = Object.values(items).sort((a, b) => b.at - a.at).slice(0, MAX);
      all[owner] = { login: me.login || "", at, items: Object.fromEntries(kept.map((i) => [i.id, i])) };
      await chrome.storage.local.set({ [KEY]: all });
      if (known.size > before) toast();
    } catch {
      // extension en cours de rechargement : la page suivante relira tout
      for (const it of fresh) known.delete(it.id);
    } finally {
      busy = false;
    }
  }

  let box = null;
  let hide = null;
  function toast() {
    const n = known.size;
    const all = total();
    if (!box) {
      box = document.createElement("div");
      box.setAttribute("role", "status");
      box.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483646;background:#1D33F0;color:#fff;font:600 14px/1.4 system-ui,sans-serif;padding:12px 16px;max-width:320px;pointer-events:none";
    }
    box.textContent =
      all > n
        ? `Vendia : vues et favoris notés pour ${n} annonces sur ${all}. Descendez dans la page pour les suivantes.`
        : `Vendia : vues et favoris notés pour ${n} annonce${n > 1 ? "s" : ""}.`;
    if (!box.isConnected) document.body.appendChild(box);
    clearTimeout(hide);
    hide = setTimeout(() => box.remove(), 6000);
  }

  let timer = null;
  const soon = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      void scan();
    }, 800);
  };
  soon();
  new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
})();
