chrome.storage.local.get("pliListing").then(({ pliListing: l }) => {
  const el = document.getElementById("state");
  if (!l) {
    el.textContent = "Aucune annonce reçue. Dans Vendia, ouvrez une fiche et cliquez « Poster sur Vinted ».";
    return;
  }
  const when = new Date(l.sentAt).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  el.textContent = `Annonce prête : ${l.code} · ${l.title || "sans titre"} (${l.photos.length} photo(s), reçue le ${when}).`;
});

// --- Suivi du stock Temu (background.js) ---
/** « 1 objet suivi », « 3 objets suivis ». */
const plural = (n, words) => `${n} ${n > 1 ? words.replace(/(\p{L}+)/gu, "$1s") : words}`;
const ago = (t) => {
  if (!t) return "jamais";
  const min = Math.round((Date.now() - t) / 60e3);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} jours`;
};
const WARN = {
  verification: "Temu demande une vérification. Ouvrez Temu dans Chrome et faites-la vous-même : le suivi reprend ensuite.",
  connexion: "Temu demande de vous connecter. Connectez-vous à Temu dans Chrome : le suivi reprend ensuite.",
  "vendia-deconnecte": "Vous n'êtes plus connecté à Vendia dans Chrome. Ouvrez Vendia et connectez-vous.",
  "vendia-injoignable": "Vendia ne répond pas (internet ?). Nouvel essai dans quelques minutes.",
  "vendia-erreur": "Vendia a refusé le relevé.",
};

let last = null;
function show(st) {
  last = st;
  const el = document.getElementById("stock");
  const warn = document.getElementById("stock-warn");
  if (!st) {
    el.textContent = "Suivi indisponible : rechargez l'extension dans chrome://extensions.";
    return;
  }
  el.textContent = st.watched
    ? `${plural(st.watched, "objet suivi")}. Dernière vérification : ${ago(st.lastCheckAt)}.${st.unseen ? ` ${plural(st.unseen, "alerte")} à voir dans Vendia.` : ""}`
    : "Aucun objet suivi pour l'instant. Dans Vendia, « Je le prends » le met en suivi (ou ouvrez Vendia une fois pour charger la liste).";
  const w = WARN[st.status];
  warn.hidden = !w;
  warn.textContent = w ? `${w}${st.status === "vendia-erreur" && st.statusDetail ? ` (${st.statusDetail})` : ""}` : "";
}

const ask = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);
ask({ type: "stock-status" }).then(show);

document.getElementById("run").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = "Vérification…";
  const r = await ask({ type: "stock-run" });
  btn.disabled = false;
  btn.textContent = "Vérifier maintenant";
  if (r && r.status) show(r.status);
  const note = document.getElementById("stock-note");
  if (r) note.textContent = `${plural(r.checked, "objet vérifié")}${r.tabs ? `, ${r.tabs} en cours dans un onglet` : ""}. Les alertes arrivent dans Vendia.`;
});

document.getElementById("diag").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const st = last || (await ask({ type: "stock-status" }));
  const text = JSON.stringify({ quoi: "Vendia · diagnostic du suivi du stock", navigateur: navigator.userAgent, ...st }, null, 2);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  btn.textContent = "Copié : collez-le à Claude";
});
