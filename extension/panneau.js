// Vendia · le petit cadre affiché dans l'onglet que Vendia vient d'ouvrir pour vous (Temu, Gemini ou Vinted).
// Il dit ce que Vendia fait, ou ce que vous avez à faire, et porte toujours un bouton pour l'arrêter ou le fermer.
(function (root) {
  "use strict";

  const CSS = `
    :host { all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; }
    section { width: 330px; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 18px; background: #fff; color: #0a0a14; border: 2px solid #0a0a14; font: 500 15px/1.4 system-ui, sans-serif; }
    section[data-pause] { background: #ffd91a; }
    b { display: block; font-size: 18px; line-height: 1.2; }
    p { margin: 6px 0 0; }
    i { display: block; height: 6px; margin: 14px 0; background: #e6e6ec; }
    i::before { content: ""; display: block; height: 100%; width: var(--part, 0%); background: #1d33f0; }
    section[data-pause] i { height: 0; }
    div { display: flex; gap: 8px; }
    button { min-height: 42px; padding: 0 16px; border: 0; font: 700 15px system-ui, sans-serif; cursor: pointer; background: #e6e6ec; color: #0a0a14; }
    button[data-main] { background: #1d33f0; color: #fff; }
    button:focus-visible { outline: 3px solid #0a0a14; outline-offset: 2px; }
    [hidden] { display: none; }`;

  /** onStop : « Arrêter » (ou stopLabel) ; onGo : le bouton bleu, montré seulement pendant une pause. */
  function create(onStop, onGo, stopLabel) {
    const host = document.createElement("div");
    host.id = "vendia-panneau";
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];
    const el = (tag, parent) => parent.appendChild(document.createElement(tag));
    const box = el("section", shadow);
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    const title = el("b", box);
    const line = el("p", box);
    const bar = el("i", box);
    const row = el("div", box);
    const go = el("button", row);
    const stop = el("button", row);
    go.dataset.main = "";
    go.hidden = true;
    stop.textContent = stopLabel || "Arrêter";
    go.addEventListener("click", onGo);
    stop.addEventListener("click", onStop);

    // Les guillemets et la ponctuation haute ne partent jamais seuls à la ligne.
    const joined = (t) => t.replace(/« /g, "«\u00a0").replace(/ ([»?!:;])/g, "\u00a0$1");
    const tell = (head, body) => {
      if (document.body && !host.isConnected) document.body.appendChild(host);
      title.textContent = joined(head);
      line.textContent = joined(body);
    };
    return {
      /** part : avancement de 0 à 1. */
      show(head, body, part) {
        box.removeAttribute("data-pause");
        go.hidden = true;
        bar.style.setProperty("--part", `${Math.round(part * 100)}%`);
        tell(head, body);
      },
      /** label : le bouton bleu ; rien quand Vendia reprend tout seul. */
      pause(head, body, label) {
        box.setAttribute("data-pause", "");
        go.hidden = !label;
        go.textContent = label || "";
        tell(head, body);
      },
      remove: () => host.remove(),
    };
  }

  root.VendiaPanneau = { create };
})(typeof self !== "undefined" ? self : this);
