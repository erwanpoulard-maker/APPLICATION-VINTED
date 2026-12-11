chrome.storage.local.get("pliListing").then(({ pliListing: l }) => {
  const el = document.getElementById("state");
  if (!l) {
    el.textContent = "Aucune annonce reçue. Dans Pli, ouvrez une fiche et cliquez « Envoyer vers Vinted ».";
    return;
  }
  const when = new Date(l.sentAt).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  el.textContent = `Annonce prête : ${l.code} · ${l.title || "sans titre"} (${l.photos.length} photo(s), reçue le ${when}).`;
});
