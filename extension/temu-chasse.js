// Vendia · l'onglet Temu ouvert par « Chercher sur Temu » (dans Vendia).
// Note les articles de la page, attend quelques secondes (pause fixe, affichée), puis passe à la recherche
// suivante. Dans tous vos autres onglets Temu, ce script ne fait rien.
// Si Temu demande une vérification ou une connexion, il attend : c'est vous qui la faites.
(() => {
  if (window.__vendiaChasse) return;
  window.__vendiaChasse = true;
  const S = self.VendiaTemuScan;
  if (!S) return;

  const ask = (m) => chrome.runtime.sendMessage(m).catch(() => null);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
  const onSearch = () => location.pathname.includes("search_result");

  const TELL = {
    verification: ["Temu vous demande une vérification", "Faites-la vous-même dans cette page. Vendia continue ensuite."],
    connexion: ["Temu vous demande de vous connecter", "Connectez-vous à Temu. Vendia continue ensuite."],
    ailleurs: ["Vendia vous attend", "Vous avez quitté les résultats. Cliquez sur « Continuer » pour y revenir."],
    vide: ["Temu n’a rien montré", "Réessayez, ou arrêtez : ce qui est déjà trouvé est gardé."],
  };

  let stopped = false;

  async function run() {
    const hello = await ask({ type: "chasse-hello" });
    if (!hello || !hello.active) return;
    document.documentElement.dataset.vendiaChasse = "1";
    const panel = self.VendiaPanneau.create(
      () => {
        stopped = true;
        ask({ type: "chasse-stop" });
        panel.remove();
      },
      () => ask({ type: "chasse-reprendre" }),
    );
    const show = (c, note) => {
      const r = c.recherches[c.i];
      const line = `Recherche ${c.i + 1} sur ${c.recherches.length}, ${plural(c.total, "article")} noté${c.total > 1 ? "s" : ""}. ${note}`;
      panel.show(`Vendia cherche « ${r.mots} »`, line, (c.i + (r.trouves != null ? 1 : 0.4)) / c.recherches.length);
    };
    // La vérification se termine toute seule : Vendia le voit et reprend, sans bouton.
    const hold = (problem) => {
      const [head, body] = TELL[problem] || TELL.vide;
      panel.pause(head, body, problem === "verification" ? "" : problem === "vide" ? "Réessayer" : "Continuer");
    };
    const i = hello.chasse.i;
    let told = null;
    let blank = 0;
    show(hello.chasse, "Lecture de la page…");
    await wait(1200);

    while (!stopped) {
      const problem = S.problemOf(document, location) || (onSearch() ? null : "ailleurs");
      if (problem) {
        if (problem !== told) {
          told = problem;
          hold(problem);
          const r = await ask({ type: "chasse-page", i, probleme: problem });
          if (!r || !r.active) return panel.remove();
        }
        await wait(2500);
        continue;
      }
      const products = S.scan(document, location);
      if (!products.length && ++blank < 10) {
        await wait(1000);
        continue;
      }
      const r = await ask({ type: "chasse-page", i, products });
      if (!r || !r.active || r.chasse.i !== i) return panel.remove();
      if (r.chasse.etat === "pause") return hold(r.chasse.raison);
      const last = i + 1 >= r.chasse.recherches.length;
      for (let s = hello.pauseSec; s > 0 && !stopped; s--) {
        show(r.chasse, last ? `Retour à Vendia dans ${s} s.` : `Suite dans ${s} s.`);
        await wait(1000);
      }
      if (stopped) return;
      told = null;
      // Une vérification apparue pendant la pause : on ne passe pas à la suite par-dessus.
      if (S.problemOf(document, location)) continue;
      await ask({ type: "chasse-suivante", i });
      return;
    }
  }
  run();
})();
