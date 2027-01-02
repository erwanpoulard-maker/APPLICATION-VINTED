// Vendia · l'onglet Gemini ouvert par « Envoyer à Gemini » (dans Vendia), sur VOTRE compte Gemini.
// Pose la photo de l'objet (ou l'avant et l'arrière du vêtement) et votre prompt dans une nouvelle discussion, l'envoie, attend l'image créée
// et la range dans Vendia. Dans tous vos autres onglets Gemini, ce script ne fait rien et ne lit rien.
// Si Gemini demande une connexion ou une vérification, il s'arrête : c'est vous qui la faites.
(() => {
  if (window.__vendiaEnvoi) return;
  window.__vendiaEnvoi = true;

  const ask = (m) => chrome.runtime.sendMessage(m).catch(() => null);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let stopped = false;

  /** Attend qu'une chose apparaisse dans la page, au plus `ms`. */
  async function until(test, ms) {
    for (const end = Date.now() + ms; !stopped && Date.now() < end; await wait(400)) {
      const hit = test();
      if (hit) return hit;
    }
    return null;
  }

  // --- La page Gemini (relevée le 29 décembre 2026) ---
  const newChat = () => /^(\/u\/\d+)?\/app\/?$/.test(location.pathname);
  const composer = () => document.querySelector('rich-textarea [contenteditable="true"][role="textbox"], rich-textarea .ql-editor[contenteditable="true"]');
  /** Les `n` photos collées sont là, et finies de charger. */
  const preview = (n) => document.querySelectorAll("uploader-file-preview img").length >= n && !document.querySelector('uploader-file-preview [role="progressbar"]');
  const sendButton = () =>
    [...document.querySelectorAll("button")].find((b) => /^(envoyer un message|send message)$/i.test(b.getAttribute("aria-label") || "") && !b.disabled && b.getAttribute("aria-disabled") !== "true");
  const question = () => document.querySelector("user-query");
  const signedOut = () => !!document.querySelector('a[href*="ServiceLogin"]');
  /** La réponse à la dernière demande est finie. */
  const answered = () => {
    const replies = document.querySelectorAll("model-response");
    return replies.length >= document.querySelectorAll("user-query").length && !!replies[replies.length - 1]?.querySelector("message-actions button");
  };
  /** Les images créées, dans l'ordre : la face, puis le dos pour une photo mannequin. */
  const pictures = () => {
    const seen = new Set();
    return [...document.querySelectorAll("model-response img")].filter((i) => i.complete && Math.min(i.naturalWidth, i.naturalHeight) >= 256 && !seen.has(i.src) && seen.add(i.src));
  };
  const picture = () => pictures()[0];
  const SUITE = "Crée maintenant la deuxième photo : la vue de dos du même mannequin, avec le même vêtement et dans le même décor. Montre l'arrière exact du vêtement.";

  const TELL = {
    connexion: ["Connectez-vous à Gemini", "Connectez-vous dans cet onglet, puis cliquez sur « Réessayer »."],
    illisible: ["Vendia ne reconnaît pas cette page", "Si Gemini vous demande quelque chose, faites-le, puis cliquez sur « Réessayer »."],
    photo: ["La photo n’est pas passée", "Gemini n’a pas pris la photo. Réessayez."],
    prompt: ["Votre prompt n’est pas passé", "Gemini ne l’a pas pris. Réessayez."],
    sans_image: ["Gemini a répondu sans image", "Lisez sa réponse ici. Votre prompt doit lui demander de créer une image."],
    lent: ["Gemini met trop de temps", "Réessayez, ou revenez plus tard."],
    vendia: ["Vendia ne répond pas", "Vérifiez que vous êtes connecté à Vendia, puis réessayez."],
  };

  const canvasOf = (source, w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(source, 0, 0, w, h);
    return c;
  };

  /** La vraie photo de l'objet, en JPEG, comme si vous l'aviez copiée. */
  async function photoFile(dataUrl, name) {
    const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes]));
    const blob = await new Promise((r) => canvasOf(bitmap, bitmap.width, bitmap.height).toBlob(r, "image/jpeg", 0.92));
    return new File([blob], name, { type: "image/jpeg" });
  }

  /** Colle dans la zone de texte, comme avec Ctrl+V. */
  function paste(box, data) {
    box.focus();
    box.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }

  /** Le texte sans ses espaces ni ses débuts de liste (« - », « 1. ») : Gemini en fait de vraies listes, sans rien perdre du reste. */
  const letters = (t) => t.replace(/^[ \t]*([-*+•]|\d+[.)])[ \t]+/gm, "").replace(/\s+/g, "");
  const written = (prompt) => !!composer() && letters(composer().innerText) === letters(prompt);

  /** Pose le prompt et vérifie qu'il est bien là, entier : juste après la photo, Gemini efface parfois le premier essai. */
  async function write(prompt) {
    for (let k = 0; k < 6 && !stopped; k++) {
      const box = composer();
      if (box && letters(box.innerText)) {
        box.focus();
        document.execCommand("selectAll");
        document.execCommand("delete");
        await wait(200);
      }
      const words = new DataTransfer();
      words.setData("text/plain", prompt);
      if (box) paste(box, words);
      await wait(1000);
      if (written(prompt)) return true;
    }
    return false;
  }

  /** Gemini ne rend parfois que la face : Vendia lui demande le dos une fois, dans la même discussion. Sans réponse, la face suffit. */
  async function backView() {
    await until(() => pictures().length > 1 || answered(), 180_000);
    if (await until(() => pictures().length > 1, 6_000)) return;
    const asked = document.querySelectorAll("user-query").length;
    if (stopped || !(await write(SUITE))) return;
    const button = await until(() => written(SUITE) && sendButton(), 10_000);
    if (!button) return;
    button.click();
    if (!(await until(() => document.querySelectorAll("user-query").length > asked, 8_000))) return;
    await until(() => pictures().length > 1 || answered(), 240_000);
    await until(() => pictures().length > 1, 6_000);
  }

  async function run() {
    const hello = await ask({ type: "gemini-hello" });
    if (!hello || !hello.active) return;
    const { i, objets } = hello.envoi;
    const panel = self.VendiaPanneau.create(
      () => {
        stopped = true;
        ask({ type: "gemini-stop" });
        panel.remove();
      },
      () => ask({ type: "gemini-reprendre" }),
    );
    const head = `« ${objets[i].nom} »`;
    const count = objets.length > 1 ? `Objet ${i + 1} sur ${objets.length}. ` : "";
    const show = (line, step) => panel.show(head, count + line, (i + step) / objets.length);
    const trouble = async (raison) => {
      if (stopped) return null;
      const r = await ask({ type: "gemini-probleme", i, raison });
      if (r && r.envoi && r.envoi.etat === "en_cours") return r.envoi;
      const [title, line] = TELL[raison];
      panel.pause(title, line, "Réessayer");
      return null;
    };

    show("Vendia ouvre une nouvelle discussion…", 0.05);
    const photos = hello.photos;
    if (!photos || !photos.length) return trouble("vendia");
    // Toujours une discussion neuve : rien n'est ajouté à vos discussions existantes.
    const box = newChat() && (await until(composer, 25_000));
    if (!box) return trouble(signedOut() ? "connexion" : "illisible");
    await wait(600);

    show(photos.length > 1 ? "Les photos se posent…" : "La photo se pose…", 0.15);
    // Une par une : l'avant d'abord, puis l'arrière.
    for (const [k, photo] of photos.entries()) {
      const image = new DataTransfer();
      image.items.add(await photoFile(photo, photos.length > 1 ? ["avant.jpg", "arriere.jpg"][k] : "objet.jpg"));
      paste(composer() || box, image);
      if (!(await until(() => preview(k + 1), 20_000))) return trouble(signedOut() ? "connexion" : "photo");
    }
    if (!(await write(hello.prompt))) return trouble("prompt");

    show("Votre prompt part avec la photo…", 0.3);
    // Jamais l'un sans l'autre : la photo et le prompt entier sont là, ou rien ne part.
    const button = await until(() => preview(photos.length) && written(hello.prompt) && sendButton(), 20_000);
    if (button) button.click();
    // Le clic n'a rien fait : vous pouvez appuyer sur « Envoyer » vous-même, Vendia attend la réponse.
    if (!(await until(question, 8_000))) {
      show("Appuyez sur Envoyer dans Gemini.", 0.3);
      if (!(await until(question, 120_000))) return trouble("illisible");
    }

    show("Gemini crée l’image, en général en moins d’une minute.", 0.5);
    let envoi = null;
    if (await until(() => picture() || answered(), 240_000)) {
      // La réponse est là : l'image peut arriver un instant après le texte.
      const created = await until(picture, 6_000);
      if (created) {
        if (photos.length > 1) {
          show("La face est prête, Gemini crée le dos…", 0.7);
          await backView();
        }
        if (stopped) return;
        await wait(1200);
        const jpeg = (shot) => shot && canvasOf(shot, shot.naturalWidth, shot.naturalHeight).toDataURL("image/jpeg", 0.92);
        const [face = created, dos] = pictures();
        const r = await ask({ type: "gemini-image", i, image: jpeg(face), dos: photos.length > 1 ? jpeg(dos) : undefined });
        envoi = r && r.range ? r.envoi : await trouble("vendia");
      } else envoi = await trouble("sans_image");
    } else envoi = await trouble("lent");
    if (!envoi) return;

    const last = i + 1 >= objets.length;
    for (let s = last ? 3 : hello.pauseSec; s > 0 && !stopped; s--) {
      const etat = envoi.objets[i].etat;
      const bilan = etat === "fait" ? "Image rangée dans Vendia." : etat === "refusee" ? "L’article a changé sur cette image : Vendia garde votre photo." : "Pas d’image cette fois.";
      show(`${bilan} ${last ? "Retour" : "Suite"} dans ${s} s.`, 1);
      await wait(1000);
    }
    if (!stopped) await ask({ type: "gemini-suivant", i });
  }
  run();
})();
