import { borne, calme, mix } from "@/lib/ui/mouvement";
import { Tissu } from "./tissu";

/**
 * Un seul vêtement, vivant : il ondule un instant, se creuse sous la souris,
 * se laisse tirer sur le côté et revient. S'endort dès que plus rien ne bouge.
 * Rend la main à l'image fixe si la carte graphique refuse.
 */
export function animerVetement(cv: HTMLCanvasElement, image: HTMLImageElement, verso: [number, number, number], delai: number): () => void {
  const tranquille = calme();
  let t: Tissu;
  try {
    t = new Tissu(cv);
  } catch {
    return () => {};
  }
  let raf = 0, temps = 0, der = 0, fin = 0, x0 = 0, vx = 0, appui = 0, mort = false;
  let souris: { x: number; y: number } | null = null;
  let prise: { x: number; t: number } | null = null;
  let attente: ReturnType<typeof setTimeout>;
  const url = image.src;

  const dessin = (d: number) => {
    raf = 0;
    if (mort) return;
    const dt = Math.min(0.05, (d - der) / 1000 || 0.016);
    der = d;
    temps += dt;
    appui = mix(appui, souris ? 1 : 0, 1 - Math.exp(-dt * 7));
    if (!prise) {
      vx += (-x0 * 120 - vx * 11) * dt;
      x0 += vx * dt;
    }
    // Même boîte que l'image fixe (.rv-gar) : aucun saut au moment du relais.
    const W = cv.clientWidth, H = cv.clientHeight;
    const boite = { x: image.offsetLeft, y: image.offsetTop, w: image.offsetWidth, h: image.offsetHeight };
    const r = image.naturalHeight / image.naturalWidth || 0.9;
    const w = Math.min(boite.w, boite.h / r);
    const x = boite.x + boite.w / 2 + x0;
    const y = boite.y + boite.h / 2;
    if (W && H)
      t.dessiner(
        [
          {
            url,
            x,
            y,
            w,
            h: w * r,
            souffle: tranquille ? 0 : 1,
            appui,
            vit: borne(vx / 1500, -1, 1),
            rot: borne(-vx / 6000, -0.25, 0.25),
            px: souris ? souris.x - x : 0,
            py: souris ? souris.y - y : 0,
            verso,
          },
        ],
        temps,
      );
    if (prise || appui > 0.01 || Math.abs(x0) > 0.3 || Math.abs(vx) > 1 || d < fin) raf = requestAnimationFrame(dessin);
  };
  const veiller = (ms = 5000) => {
    fin = performance.now() + (tranquille ? 0 : ms);
    if (!raf && !mort) {
      der = performance.now();
      raf = requestAnimationFrame(dessin);
    }
  };
  const bouge = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    souris = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (prise) {
      const n = performance.now();
      const dt = Math.max(0.008, (n - prise.t) / 1000);
      vx = mix(vx, (e.clientX - prise.x) / dt, 0.4);
      x0 += (e.clientX - prise.x) * 0.8;
      prise = { x: e.clientX, t: n };
    }
    veiller(1500);
  };
  const prend = (e: PointerEvent) => {
    prise = { x: e.clientX, t: performance.now() };
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {}
    veiller();
  };
  const lache = (e: PointerEvent) => {
    prise = null;
    if (e.pointerType !== "mouse") souris = null;
    veiller();
  };
  const sort = () => {
    souris = null;
    veiller(500);
  };
  cv.addEventListener("pointermove", bouge);
  cv.addEventListener("pointerdown", prend);
  cv.addEventListener("pointerup", lache);
  cv.addEventListener("pointercancel", lache);
  cv.addEventListener("pointerleave", sort);
  const ro = new ResizeObserver(() => veiller());
  t.charger(url).then(
    () => {
      attente = setTimeout(
        () => {
          if (mort) return;
          image.style.opacity = "0";
          ro.observe(cv);
          veiller();
        },
        tranquille ? 0 : delai,
      );
    },
    () => {},
  );
  return () => {
    mort = true;
    clearTimeout(attente);
    cancelAnimationFrame(raf);
    ro.disconnect();
    cv.removeEventListener("pointermove", bouge);
    cv.removeEventListener("pointerdown", prend);
    cv.removeEventListener("pointerup", lache);
    cv.removeEventListener("pointercancel", lache);
    cv.removeEventListener("pointerleave", sort);
    image.style.opacity = "";
    t.fermer();
  };
}
