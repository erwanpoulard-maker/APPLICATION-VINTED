// Vendia · réponse prête dans une conversation Vinted.
//
// Ce que fait ce script, et rien d'autre :
// - sur une conversation Vinted que VOUS avez ouverte, il affiche un petit bouton « Vendia » ;
// - quand VOUS cliquez dessus, il prend le texte que vous avez sélectionné (le message de
//   l'acheteur) et le nom de l'article de la conversation, et ouvre Vendia avec ;
// - quand VOUS cliquez « Mettre dans Vinted » dans Vendia, il écrit la réponse dans la case
//   de message de cette conversation ;
// - il n'appuie JAMAIS sur Envoyer : c'est vous qui relisez et envoyez ;
// - il ne lit pas vos conversations tout seul, ne garde rien d'elles, ne tourne pas en arrière-plan.
(() => {
  if (window.__pliReply) return;
  window.__pliReply = true;

  const KEY = "pliReply";
  const PLI_URL = "https://application-vinted.vercel.app/messages";
  const FRESH_MS = 10 * 60 * 1000;
  const conversationId = () => (location.pathname.match(/\/inbox\/(\d+)/) || [])[1] || null;

  const inPanel = (el) => !!(el && el.closest && el.closest("#pli-reply-panel"));
  const visible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none";
  };

  // La case où l'on écrit son message (une zone de texte, ou un champ éditable).
  function messageBox() {
    const cands = [
      ...document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"], input[type="text"]'),
    ].filter((el) => !inPanel(el) && visible(el) && !el.disabled && !el.readOnly);
    const score = (el) => {
      const t = `${el.getAttribute("placeholder") || ""} ${el.getAttribute("aria-label") || ""} ${el.name || ""} ${el.id || ""} ${el.dataset?.testid || ""}`.toLowerCase();
      let s = el.tagName === "TEXTAREA" ? 2 : 0;
      if (/message|écri|ecri|repon|répon|reply|conversation/.test(t)) s += 3;
      if (/search|recherch/.test(t)) s -= 5;
      return s + el.getBoundingClientRect().top / 10000; // plus bas dans la page = plus probable
    };
    return cands.sort((a, b) => score(b) - score(a))[0] || null;
  }

  // Les cases React ignorent « el.value = … » : setter natif puis événement input.
  function writeInto(el, text) {
    el.focus();
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      if (!document.execCommand("insertText", false, text)) {
        el.textContent = text;
        el.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
      }
    }
    return (el.value ?? el.textContent ?? "").trim().length > 0;
  }

  const boxValue = (el) => String(el ? (el.value ?? el.textContent ?? "") : "").trim();

  // Nom de l'article de la conversation (lien vers l'annonce), et son numéro Vinted.
  function conversationItem() {
    const links = [...document.querySelectorAll('a[href*="/items/"]')].filter((a) => !inPanel(a) && visible(a) && /\/items\/\d+/.test(a.getAttribute("href")));
    const a = links[0];
    if (!a) return { title: "", id: "" };
    const id = (a.getAttribute("href").match(/\/items\/(\d+)/) || [])[1] || "";
    const title = (a.getAttribute("title") || a.textContent || a.querySelector("img")?.getAttribute("alt") || "").replace(/\s+/g, " ").trim().slice(0, 160);
    return { title, id };
  }

  // ---------- Petit cadre Vendia ----------

  let host = null;
  let shadow = null;
  function panel() {
    if (host && document.body.contains(host)) return shadow;
    host = document.createElement("div");
    host.id = "pli-reply-panel";
    host.style.cssText = "position:fixed;right:16px;bottom:96px;z-index:2147483646;";
    shadow = host.attachShadow({ mode: "open" });
    document.body.appendChild(host);
    return shadow;
  }
  function removePanel() {
    if (host) host.remove();
    host = null;
    shadow = null;
  }
  const CSS = `
    .box{font:13px/1.4 system-ui,sans-serif;color:#1d1d1b;background:#fff;border:1px solid #d9d6cf;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.14);padding:10px 12px;max-width:320px}
    .t{font-weight:650;margin:0 0 6px;display:flex;gap:6px;align-items:center}
    .dot{width:8px;height:8px;border-radius:50%;background:#0e6b4f}
    p{margin:0 0 8px;color:#55534d}
    .q{white-space:pre-line;max-height:120px;overflow:auto;background:#f6f5f2;border-radius:6px;padding:6px 8px;color:#1d1d1b}
    .row{display:flex;gap:6px;flex-wrap:wrap}
    button{font:inherit;font-weight:600;border-radius:7px;padding:6px 10px;cursor:pointer;border:1px solid #d9d6cf;background:#fff;color:#1d1d1b}
    button.p{background:#0e6b4f;border-color:#0e6b4f;color:#fff}
    .x{margin-left:auto;border:0;padding:0 4px;background:none;color:#8a877f}
  `;
  function show(html, actions) {
    const root = panel();
    root.innerHTML = `<style>${CSS}</style><div class="box">${html}</div>`;
    for (const [sel, fn] of Object.entries(actions || {})) {
      const el = root.querySelector(sel);
      if (!el) continue;
      el.addEventListener("mousedown", (e) => e.preventDefault()); // garde la sélection de la page
      el.addEventListener("click", fn);
    }
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Repos : juste le bouton « Vendia · Répondre ».
  function showIdle() {
    show(
      `<div class="t"><span class="dot"></span>Vendia<button class="x" data-a="x" title="Masquer">×</button></div>
       <p>Sélectionnez le message de l’acheteur, puis :</p>
       <div class="row"><button class="p" data-a="go">Préparer la réponse dans Vendia</button></div>`,
      { '[data-a="go"]': openPli, '[data-a="x"]': () => { hidden = conversationId(); removePanel(); } },
    );
  }

  // Le texte que VOUS sélectionnez (cliquer sur le bouton peut effacer la sélection : on garde la dernière).
  let lastPicked = "";
  document.addEventListener("selectionchange", () => {
    const sel = window.getSelection();
    const t = String(sel || "").trim();
    if (t && !inPanel(sel.anchorNode && sel.anchorNode.parentElement)) lastPicked = t;
  });

  function openPli() {
    const now = String(window.getSelection() || "").trim();
    const picked = (now || lastPicked).replace(/[ \t]+\n/g, "\n").trim().slice(0, 2000);
    lastPicked = "";
    const item = conversationItem();
    const url = new URL(PLI_URL);
    url.searchParams.set("depuis", "vinted");
    if (picked) url.searchParams.set("message", picked);
    if (item.title) url.searchParams.set("article", item.title);
    if (item.id) url.searchParams.set("vinted", item.id);
    const conv = conversationId();
    if (conv) url.searchParams.set("conversation", conv);
    url.hash = "repondre";
    window.open(url.toString(), "_blank");
    show(
      `<div class="t"><span class="dot"></span>Vendia<button class="x" data-a="x">×</button></div>
       <p>${picked ? "Vendia s’est ouvert avec ce message." : "Vendia s’est ouvert : collez-y le message de l’acheteur."} Cliquez « Mettre dans Vinted » là-bas, la réponse arrivera ici.</p>`,
      { '[data-a="x"]': showIdle },
    );
  }

  // Une réponse est arrivée de Vendia.
  async function onReply(r) {
    if (!r || typeof r.text !== "string" || !r.text.trim() || Date.now() - (r.at || 0) > FRESH_MS) return;
    const conv = conversationId();
    if (!conv) return;
    const sameConv = r.conversation && r.conversation === conv;
    const box = messageBox();
    // Cette conversation-ci, case vide : on place directement (c'est vous qui l'avez demandé dans Vendia).
    if (sameConv && box && !boxValue(box)) {
      writeInto(box, r.text);
      await chrome.storage.local.remove(KEY);
      show(
        `<div class="t"><span class="dot"></span>Réponse placée<button class="x" data-a="x">×</button></div>
         <p>Relisez-la dans la case, puis appuyez vous-même sur Envoyer.</p>
         <div class="row"><button data-a="undo">Retirer</button></div>`,
        { '[data-a="x"]': showIdle, '[data-a="undo"]': () => { const b = messageBox(); if (b) writeInto(b, ""); showIdle(); } },
      );
      return;
    }
    // Autre conversation, ou la case contient déjà du texte : on demande.
    show(
      `<div class="t"><span class="dot"></span>Réponse prête${r.code ? ` · ${esc(r.code)}` : ""}<button class="x" data-a="x">×</button></div>
       ${r.conversation && !sameConv ? "<p>Préparée pour une autre conversation. Vérifiez que c’est bien la bonne.</p>" : ""}
       <div class="q">${esc(r.text)}</div>
       <div class="row" style="margin-top:8px"><button class="p" data-a="put">Mettre dans la case</button><button data-a="drop">Ignorer</button></div>`,
      {
        '[data-a="put"]': async () => {
          const b = messageBox();
          if (!b) {
            show(`<div class="t"><span class="dot"></span>Vendia</div><p>Case de message introuvable. Copiez la réponse depuis Vendia.</p>`, {});
            return;
          }
          writeInto(b, r.text);
          await chrome.storage.local.remove(KEY);
          show(`<div class="t"><span class="dot"></span>Réponse placée<button class="x" data-a="x">×</button></div><p>Relisez-la, puis appuyez vous-même sur Envoyer.</p>`, { '[data-a="x"]': showIdle });
        },
        '[data-a="drop"]': async () => {
          await chrome.storage.local.remove(KEY);
          showIdle();
        },
        '[data-a="x"]': showIdle,
      },
    );
  }

  // ---------- Suivre la page ----------
  // Vinted change de page sans recharger : on regarde seulement l'adresse, rien d'autre.
  let lastConv = undefined;
  let hidden = null;
  function sync() {
    const conv = conversationId();
    if (conv === lastConv) return;
    lastConv = conv;
    if (!conv) return removePanel();
    if (hidden === conv) return;
    showIdle();
    chrome.storage.local.get(KEY).then((o) => onReply(o[KEY]));
  }
  sync();
  setInterval(sync, 1000);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY] && changes[KEY].newValue) onReply(changes[KEY].newValue);
  });
})();
