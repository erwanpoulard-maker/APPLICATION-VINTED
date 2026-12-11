// Pli · remplissage de la page « Vendre » de Vinted.
//
// Ce que fait ce script, et rien d'autre :
// - il n'agit que lorsque VOUS cliquez sur « Remplir l'annonce » ;
// - il pose les photos et tape le titre, la description, le prix (et la marque) dans le formulaire ;
// - il ne clique JAMAIS sur le bouton de publication : c'est vous qui relisez et publiez ;
// - il n'envoie rien à Vinted lui-même, ne lit pas vos cookies, ne tourne pas en arrière-plan.
(() => {
  if (window.__pliFill) return;
  window.__pliFill = true;

  const KEY = "pliListing";
  const isSellPage = () => /\/items\/new\b/.test(location.pathname);

  // ---------- Trouver les champs du formulaire ----------

  const tagOk = (el, tags) => el && tags.includes(el.tagName.toLowerCase());

  function byLabel(re, tags) {
    for (const lab of document.querySelectorAll("label")) {
      if (!re.test(lab.textContent.trim())) continue;
      if (lab.htmlFor) {
        const target = document.getElementById(lab.htmlFor);
        if (tagOk(target, tags)) return target;
      }
      let scope = lab;
      for (let i = 0; i < 4 && scope; i++, scope = scope.parentElement) {
        const c = scope.querySelector(tags.join(","));
        if (c) return c;
      }
    }
    return null;
  }

  function findField(selectors, re, tags) {
    for (const s of selectors) {
      const el = document.querySelector(s);
      if (tagOk(el, tags)) return el;
    }
    const labelled = byLabel(re, tags);
    if (labelled) return labelled;
    for (const c of document.querySelectorAll(tags.join(","))) {
      if (c.type === "file" || c.type === "hidden") continue;
      const hint = [c.placeholder, c.getAttribute("aria-label"), c.name, c.id].filter(Boolean).join(" ");
      if (re.test(hint)) return c;
    }
    return null;
  }

  const FIELDS = {
    title: () => findField(["#title", 'input[name="title"]', '[data-testid="title--input"]'], /^titre\b|\btitle\b/i, ["input"]),
    description: () =>
      findField(["#description", 'textarea[name="description"]', '[data-testid="description--input"]'], /d[ée]cri|description/i, ["textarea"]),
    price: () => findField(["#price", 'input[name="price"]', '[data-testid="price-input--input"]'], /^prix\b|\bprice\b/i, ["input"]),
    brand: () => findField(["#brand", 'input[name="brand"]', '[data-testid*="brand"] input'], /marque|\bbrand\b/i, ["input"]),
  };

  function photoInput() {
    const inputs = [...document.querySelectorAll('input[type="file"]')];
    return inputs.find((i) => /image|jpe?g|png/i.test(i.accept || "")) || inputs[0] || null;
  }

  // Les formulaires React ignorent « el.value = … » : on passe par le setter natif puis un événement input.
  function typeInto(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    el.focus();
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.blur();
  }

  async function dataUrlToFile(dataUrl, name) {
    const blob = await (await fetch(dataUrl)).blob();
    const ext = blob.type === "image/png" ? "png" : "jpg";
    return new File([blob], `${name}.${ext}`, { type: blob.type || "image/jpeg" });
  }


  // Diagnostic : décrit les champs de la page (jamais leur contenu) pour corriger un champ non trouvé.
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
    const fields = [...document.querySelectorAll('input, textarea, select, [role="combobox"], [contenteditable="true"]')]
      .filter((el) => !el.closest("#pli-fill-panel"))
      .slice(0, 80)
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute("type") || "",
        id: el.id || "",
        name: el.getAttribute("name") || "",
        placeholder: (el.getAttribute("placeholder") || "").slice(0, 60),
        aria: (el.getAttribute("aria-label") || "").slice(0, 60),
        testid: el.getAttribute("data-testid") || (el.closest("[data-testid]") || { getAttribute: () => "" }).getAttribute("data-testid") || "",
        label: labelOf(el),
        accept: el.getAttribute("accept") || "",
      }));
    return JSON.stringify({ page: location.pathname, extension: chrome.runtime.getManifest().version, fields });
  }

  // ---------- Remplissage ----------

  async function fill(listing) {
    const report = [];

    const input = photoInput();
    if (!listing.photos.length) {
      report.push({ ok: false, label: "Photos", note: "aucune photo envoyée depuis Pli" });
    } else if (!input) {
      report.push({ ok: false, label: "Photos", note: "zone photos introuvable : ajoutez-les à la main" });
    } else {
      const files = await Promise.all(listing.photos.map((p, i) => dataUrlToFile(p, `${listing.code || "pli"}-${i + 1}`)));
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      input.files = dt.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      report.push({ ok: true, label: "Photos", note: `${files.length} photo(s), dans l'ordre de Pli` });
    }

    const text = [
      ["title", "Titre", listing.title],
      ["description", "Description", listing.description],
      ["price", "Prix", listing.price],
      ["brand", "Marque", listing.brand],
    ];
    for (const [key, label, value] of text) {
      if (!value) continue;
      const el = FIELDS[key]();
      if (!el) {
        report.push({ ok: false, label, note: "champ introuvable : utilisez le bouton Copier" });
        continue;
      }
      typeInto(el, value);
      report.push({ ok: true, label, note: key === "brand" ? "tapée : choisissez-la dans la liste de Vinted" : "rempli" });
    }
    return report;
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

  // ---------- Panneau Pli (en bas à droite) ----------

  let host = null;
  let shadow = null;
  let collapsed = false;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const CSS = `
    :host { all: initial; }
    .box { position: fixed; right: 18px; bottom: 18px; z-index: 2147483000; width: 330px; max-height: calc(100vh - 36px); overflow: auto;
      background: #fff; color: #1c2321; border: 1px solid #d7dedb; border-radius: 12px; box-shadow: 0 12px 32px rgba(15,30,25,.18);
      font: 13.5px/1.45 "Segoe UI", system-ui, -apple-system, sans-serif; }
    .head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; background: #1f5a44; color: #fff; border-radius: 11px 11px 0 0; }
    .head b { font-size: 14px; }
    .head span { opacity: .85; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .head button { all: unset; cursor: pointer; padding: 2px 6px; border-radius: 6px; font-size: 13px; }
    .head button:hover { background: rgba(255,255,255,.15); }
    .body { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
    .main { all: unset; box-sizing: border-box; text-align: center; cursor: pointer; background: #1f5a44; color: #fff; font-weight: 600;
      border-radius: 8px; padding: 10px 12px; }
    .main:hover { background: #18493a; }
    .main:focus-visible, .copy:focus-visible { outline: 2px solid #1f5a44; outline-offset: 2px; }
    .main[disabled] { opacity: .6; cursor: default; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    .ok { color: #1f5a44; } .ko { color: #a1281b; }
    h4 { margin: 4px 0 0; font-size: 12px; font-weight: 600; color: #5d6a66; }
    .row { display: grid; grid-template-columns: 78px 1fr auto; gap: 8px; align-items: center; padding: 4px 0; border-top: 1px solid #eef2f0; }
    .row .k { color: #5d6a66; font-size: 12.5px; } .row .v { font-weight: 600; overflow-wrap: anywhere; }
    .copy { all: unset; cursor: pointer; font-size: 12px; border: 1px solid #c9d3cf; border-radius: 6px; padding: 2px 8px; }
    .copy:hover { background: #f2f5f4; }
    .note { margin: 0; font-size: 12.5px; color: #1c2321; background: #f2f7f4; border-radius: 8px; padding: 8px 10px; }
    .muted { margin: 0; color: #5d6a66; font-size: 12.5px; }
  `;

  function render(listing, report) {
    if (!host) {
      host = document.createElement("div");
      host.id = "pli-fill-panel";
      shadow = host.attachShadow({ mode: "open" });
      document.documentElement.appendChild(host);
    }
    const head = `<div class="head"><b>Pli</b><span>${listing ? esc(listing.code + " · " + (listing.title || "")) : "aucune annonce"}</span>
      <button type="button" data-act="toggle" title="Réduire ou ouvrir">${collapsed ? "▴" : "▾"}</button></div>`;
    if (collapsed) {
      shadow.innerHTML = `<style>${CSS}</style><div class="box">${head}</div>`;
    } else if (!listing) {
      shadow.innerHTML = `<style>${CSS}</style><div class="box">${head}<div class="body">
        <p class="muted">Aucune annonce reçue. Dans Pli, ouvrez une fiche article et cliquez « Envoyer vers Vinted ».</p></div></div>`;
    } else {
      const manual = [
        ["Catégorie", listing.category],
        ["Marque", listing.brand],
        ["Taille", listing.size],
        ["État", listing.condition],
        ["Couleur", listing.color],
        ["Matière", listing.material],
        ["Titre", listing.title],
        ["Prix", listing.price],
      ].filter(([, v]) => v);
      const done = report
        ? `<ul>${report.map((r) => `<li class="${r.ok ? "ok" : "ko"}">${r.ok ? "✓" : "✗"} ${esc(r.label)} · <span class="muted">${esc(r.note)}</span></li>`).join("")}</ul>`
        : "";
      shadow.innerHTML = `<style>${CSS}</style><div class="box">${head}<div class="body">
        <button type="button" class="main" data-act="fill">${report ? "Remplir à nouveau" : "Remplir l'annonce"}</button>
        ${done}
        <h4>À choisir vous-même dans les listes de Vinted</h4>
        <div>${manual.map(([k, v], i) => `<div class="row"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span>
          <button type="button" class="copy" data-copy="${i}">Copier</button></div>`).join("")}</div>
        <p class="note">Relisez tout, puis cliquez vous-même sur « Ajouter ». Pli ne publie jamais à votre place.</p>
        <p class="muted">Un champ reste vide ? <button type="button" class="copy" data-act="diag">Copier le diagnostic</button> puis collez-le à Claude.</p>
      </div></div>`;
      shadow.querySelectorAll("[data-copy]").forEach((b) =>
        b.addEventListener("click", async () => {
          const ok = await copyText(manual[Number(b.dataset.copy)][1]);
          b.textContent = ok ? "Copié" : "Échec";
          setTimeout(() => (b.textContent = "Copier"), 1400);
        }),
      );
      const diagBtn = shadow.querySelector('[data-act="diag"]');
      diagBtn.addEventListener("click", async () => {
        let text;
        try {
          text = diagnostic();
        } catch (e) {
          text = JSON.stringify({ erreur: String((e && e.message) || e) });
        }
        diagBtn.textContent = (await copyText(text)) ? "Copié" : "Échec";
      });
      const btn = shadow.querySelector('[data-act="fill"]');
      btn.addEventListener("click", async () => {
        btn.setAttribute("disabled", "");
        btn.textContent = "Remplissage…";
        let result;
        try {
          result = await fill(listing);
        } catch (e) {
          result = [{ ok: false, label: "Erreur", note: String((e && e.message) || e) }];
        }
        render(listing, result);
      });
    }
    shadow.querySelector('[data-act="toggle"]').addEventListener("click", () => {
      collapsed = !collapsed;
      render(listing, report);
    });
  }

  let shownFor = null;
  async function refresh() {
    if (!isSellPage()) {
      if (host) {
        host.remove();
        host = null;
        shownFor = null;
      }
      return;
    }
    const { [KEY]: listing } = await chrome.storage.local.get(KEY);
    const stamp = listing ? listing.sentAt : "none";
    if (host && shownFor === stamp) return;
    shownFor = stamp;
    render(listing || null, null);
  }

  // Vinted change de page sans recharger : on vérifie l'adresse régulièrement.
  refresh();
  setInterval(refresh, 1000);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) {
      shownFor = null;
      refresh();
    }
  });
})();
