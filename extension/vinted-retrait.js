// Vendia · « Retirer de Vinted » : Temu n'a plus l'objet, et VOUS avez touché ce bouton dans Vendia.
// Vinted vient de s'ouvrir devant vous. Ce script montre votre annonce dans votre dressing, puis, sur sa page,
// entoure « Masquer » et « Supprimer ». Il n'appuie sur rien : c'est vous qui choisissez et qui confirmez.
// Il lit seulement ce qui est affiché. Sans demande de votre part dans les 15 dernières minutes, il ne fait rien.
(() => {
  if (window.__vendiaRetrait) return;
  window.__vendiaRetrait = true;
  const KEY = "pliRetrait";
  const FRESH_MS = 15 * 60e3;

  const norm = (t) => (t || "").replace(/\s+/g, " ").trim().toLowerCase();
  const idOf = (href) => ((href || "").match(/\/items\/(\d+)/) || [])[1] || null;
  /** Chez Vinted, le titre d'une carte est suivi de sa marque : « Pull, marque: … ». */
  const isIt = (text, titre) => {
    const [a, b] = [norm(text), norm(titre)];
    return !!b && (a === b || a.startsWith(`${b}, marque`) || a.startsWith(`${b}, brand`));
  };

  /** La carte de votre annonce, parmi celles affichées dans le dressing. */
  function card(want) {
    for (const cell of document.querySelectorAll('[data-testid="grid-item"]')) {
      const link = cell.querySelector('a[href*="/items/"]');
      if (!link) continue;
      const texts = [link.getAttribute("title"), link.getAttribute("aria-label"), ...[...cell.querySelectorAll("div[title], img[alt]")].map((x) => x.getAttribute("title") || x.getAttribute("alt"))];
      if (want.id ? idOf(link.getAttribute("href")) === want.id : texts.some((t) => isIt(t, want.titre))) return { cell, id: idOf(link.getAttribute("href")) };
    }
    return null;
  }

  /** Les deux boutons du vendeur sur sa propre annonce. */
  const buttons = () => [...document.querySelectorAll("button, a[role=button]")].filter((b) => /^(masquer|supprimer|hide|delete)\b/i.test((b.innerText || "").trim()) && b.offsetParent);

  let marked = [];
  function mark(list) {
    if (list.length === marked.length && list.every((x, k) => x === marked[k])) return;
    for (const x of marked) x.style.removeProperty("outline");
    for (const x of list) x.style.setProperty("outline", "4px solid #1d33f0", "important");
    marked = list;
    if (list[0]) list[0].scrollIntoView({ block: "center" });
  }

  let started = false;
  async function run() {
    const { [KEY]: want } = await chrome.storage.local.get(KEY);
    if (started || !want || Date.now() - want.at > FRESH_MS) return;
    started = true;
    let timer = 0;
    const end = () => {
      clearInterval(timer);
      mark([]);
      panel.remove();
      chrome.storage.local.remove(KEY);
    };
    const panel = self.VendiaPanneau.create(end, () => marked[0] && marked[0].scrollIntoView({ block: "center", behavior: "smooth" }), "Fermer");
    let told = "";
    const tell = (head, body, label) => {
      if (told === head + body) return;
      told = head + body;
      panel.pause(head, body, label || "");
    };

    const look = () => {
      const here = idOf(location.pathname);
      if (here) {
        // Une autre annonce, pas la vôtre : rien à dire dessus.
        const title = document.querySelector("h1");
        if (want.id ? here !== want.id : !title || !isIt(title.innerText, want.titre)) return;
        const list = buttons();
        mark(list);
        if (list.length) tell("Temu n’en a plus", "Choisissez « Masquer » ou « Supprimer », entourés en bleu, et confirmez. Puis dites-le à Vendia : « C’est retiré ».", "Me montrer");
        else tell("Temu n’en a plus", "C’est votre annonce. Masquez-la ou supprimez-la depuis cette page.");
      } else if (/^\/member\//.test(location.pathname)) {
        const found = card(want);
        if (found) {
          want.id = found.id || want.id;
          chrome.storage.local.set({ [KEY]: want });
          mark([found.cell]);
          tell("Voici l’annonce à retirer", `Ouvrez « ${want.titre} », entourée en bleu.`, "Me montrer");
        } else tell("Cherchez l’annonce à retirer", `Descendez dans votre dressing : Vendia entoure « ${want.titre} » dès qu’elle s’affiche.`);
      } else if (location.pathname === "/") {
        tell("Ouvrez votre dressing", `Votre photo en haut à droite, puis « Mon profil ». Vendia vous montre « ${want.titre} ».`);
      }
    };
    look();
    // Vinted affiche ses pages au fur et à mesure, et change de page sans recharger.
    timer = setInterval(look, 1000);
  }
  run();
  // Vendia ouvre Vinted et note l'annonce au même moment : la note peut arriver juste après cette page.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY] && changes[KEY].newValue && performance.now() < 10_000) run();
  });
})();
