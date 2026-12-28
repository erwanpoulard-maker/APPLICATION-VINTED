"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Trait } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { CHAMPS, rgb, teinte } from "@/lib/revers/champs";
import { direManque, ETAPES, type Etape } from "@/lib/revers/etapes";
import type { Piece } from "@/lib/revers/piece";
import { aRepondre } from "@/lib/revers/questions";
import { formatCents } from "@/lib/money";
import { borne, calme, mix, telephone } from "@/lib/ui/mouvement";
import { Tissu, type Etoffe } from "./tissu";

/** Pente du V du logo : tous les biais de Vendia la suivent. */
const PENTE = 0.425;
const MONTREES: Etape[] = ["finir", "pret", "vente"];
/** « Derniers » : les articles ajoutés en dernier, toutes étapes mêlées. */
const DERNIERS = 12;

const estLevis = (p: Piece) => /^levi/i.test(p.marque ?? "");
/** Le mot derrière le vêtement. Chez Levi's, le jean plié prend la place du V. */
function motsDe(p: Piece): string[] {
  if (estLevis(p)) return ["LE", "I’S"];
  const nom = (p.marque ?? p.categorie ?? "Vendia").toUpperCase().replace(/'/g, "’");
  if (/^DENIZEN/.test(nom)) return ["DENIZEN"];
  const mots = nom.split(/\s+/).filter(Boolean);
  return mots.length <= 2 ? mots : [mots.slice(0, Math.ceil(mots.length / 2)).join(" "), mots.slice(Math.ceil(mots.length / 2)).join(" ")];
}

function action(p: Piece): { href: string; label: string } {
  const fiche = `/articles/${encodeURIComponent(p.code)}`;
  // Une photo ou un titre qui manque se règle sur la fiche ; une taille ou un prix, en une question.
  if (p.etape === "finir" && aRepondre(p.manque).length) return { href: `/articles/finir?d=${encodeURIComponent(p.code)}`, label: "Compléter cet article" };
  return { href: fiche, label: "Ouvrir la fiche" };
}
function phrase(p: Piece): string {
  const numero = p.numero ? `N° ${p.numero}. ` : "";
  if (p.etape === "finir") return numero + (p.manque.length ? `Il manque ${direManque(p.manque)}.` : "À relire.");
  if (p.etape === "pret") return `${numero}Prêt, à ${formatCents(p.prix, { round: true })}.`;
  return `${numero}En vente à ${formatCents(p.prix, { round: true })}.`;
}

interface Pose {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** L'accueil : vos vêtements défilent en très grand, un aplat de couleur chacun. `pieces` : les derniers ajoutés d'abord. */
export function Defile({ pieces }: { pieces: Piece[] }) {
  const par = (e: Etape | "derniers") => (e === "derniers" ? pieces.slice(0, DERNIERS) : pieces.filter((p) => p.etape === e));
  const [voulue, setEtape] = useState<Etape | "derniers">("derniers");
  const etape = par(voulue).length ? voulue : "derniers";
  return (
    <section className="rv-defile" aria-roledescription="défilé" aria-label="Vos articles">
      <div className="rv-etapes" role="group" aria-label="Étape">
        <button type="button" aria-pressed={etape === "derniers"} onClick={() => setEtape("derniers")}>
          Derniers
        </button>
        {MONTREES.map((e) => (
          <button key={e} type="button" aria-pressed={e === etape} disabled={!par(e).length} onClick={() => setEtape(e)}>
            {ETAPES.find((x) => x.cle === e)!.tous} <b>{par(e).length}</b>
          </button>
        ))}
      </div>
      <Scene key={etape} pieces={par(etape)} />
    </section>
  );
}

function Scene({ pieces }: { pieces: Piece[] }) {
  const router = useRouter();
  const fond = useRef<HTMLDivElement>(null);
  const compte = useRef<HTMLSpanElement>(null);
  const bouger = useRef<(d: number) => void>(() => {});
  const memoire = useRef<string | null>(null);
  const liste = useRef(pieces);
  useEffect(() => {
    liste.current = pieces;
  }, [pieces]);
  const cle = pieces.map((p) => `${p.code}${p.img ? new URL(p.img, "http://x").pathname : ""}`).join("|");

  const monter = useCallback(() => {
    const L = liste.current;
    const couche = fond.current;
    const sc = couche?.parentElement;
    if (!couche || !sc || !L.length) return;
    // Une toile neuve à chaque montage : celle d'avant a rendu sa mémoire graphique.
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    couche.after(cv);
    const els = [...couche.querySelectorAll<HTMLElement>(".rv-affiche")];
    const tranquille = calme();
    const police = getComputedStyle(couche.querySelector(".rv-mot")!).fontFamily;
    const encre = document.createElement("canvas").getContext("2d")!;
    /** Largeur d'un mot, pour 1 px de corps. */
    const mesure = (t: string) => {
      encre.font = `100px ${police}`;
      return (encre.measureText(t).width - t.length * 3.5) / 100;
    };
    const poses: Pose[] = [];
    let W = 0, H = 0, P = 0, S = 0;
    const reprise = L.findIndex((p) => p.code === memoire.current);
    const debut = Math.max(0, reprise);
    let pos = debut, cible = debut, vit = 0, raf = 0, fin = 0, temps = 0, der = 0, appui = 0, bouge = 0, roue = 0;
    let prise: { x: number; p: number; t: number; lx: number } | null = null;
    let souris: { x: number; y: number } | null = null;
    let mort = false;
    let tissu: Tissu | null = null;
    try {
      tissu = new Tissu(cv);
    } catch {
      cv.remove();
    }

    function placer() {
      const boite = sc!.getBoundingClientRect();
      W = boite.width;
      H = boite.height;
      const mob = telephone();
      P = L.length > 1 ? W * (mob ? 0.9 : 0.8) : W;
      S = L.length > 1 ? H * PENTE * (mob ? 0.3 : 1) : 0;
      L.forEach((p, i) => {
        const e = els[i];
        const g = e.querySelector<HTMLImageElement>(".rv-gar");
        const im = g?.naturalWidth ? g.naturalHeight / g.naturalWidth : 0.9;
        const ms = [...e.querySelectorAll<HTMLElement>(".rv-mot")];
        const pied = e.querySelector<HTMLElement>(".rv-pied")!;
        e.style.width = `${L.length > 1 ? P + S + 1.5 : W}px`;
        e.style.clipPath = L.length > 1 ? `polygon(${S}px 0,100% 0,calc(100% - ${S}px) 100%,0 100%)` : "none";
        const enColonne = mob || W < 1180;
        const bas = mob ? 176 : enColonne ? 150 : 104;
        const haut = 62;
        const hz = H - bas - haut;
        const larg = P - (mob ? 0 : S * 0.55);
        const levi = ms.length === 2 && estLevis(p) && !mob;
        const gh = Math.min(hz * (p.aDetourer ? 1 : 1.2), (mob ? larg * 0.98 : larg * 0.5) * im);
        const gw = gh / im;
        let cx = S + (mob ? P / 2 : larg * 0.5);
        let cy = haut + hz * 0.5;
        if (estLevis(p)) {
          ms[0].textContent = mob ? "LEVI’S" : "LE";
          ms[1].textContent = mob ? "" : "I’S";
        }
        if (levi) {
          const l = [mesure("LE"), mesure("I’S")];
          const trou = gw * 0.77;
          const f = Math.min((larg * 0.95 - trou) / (l[0] + l[1]), gh * 0.74);
          const x = Math.max(S + 14, S + (larg - f * (l[0] + l[1]) - trou) / 2 - S * 0.1);
          const ligne = cy + gh * 0.33;
          ms.forEach((m, k) => {
            m.style.fontSize = `${f}px`;
            m.style.left = `${k ? x + l[0] * f + trou : x}px`;
            m.style.top = `${ligne - f * 0.86}px`;
          });
          cx = x + l[0] * f + trou * 0.5;
        } else {
          const mots = estLevis(p) ? ["LEVI’S"] : ms.map((m) => m.textContent ?? "");
          const lt = larg * (mob ? 0.94 : 0.93);
          const tailles = mots.map((t) => Math.min(lt / mesure(t), hz * (mots.length > 1 ? 0.47 : 0.78)));
          let y = mob ? haut + 2 : mots.length === 1 ? cy - tailles[0] * 0.5 : haut + 8;
          mots.forEach((t, k) => {
            const f = tailles[k];
            ms[k].style.fontSize = `${f}px`;
            ms[k].style.left = `${S + (larg - mesure(t) * f) / 2 + (mob ? 0 : S * 0.02)}px`;
            ms[k].style.top = `${y - f * 0.13}px`;
            y += f * 0.8;
          });
          if (mob) cy = haut + hz * 0.56;
        }
        poses[i] = { x: cx, y: cy, w: gw, h: gh };
        if (g) Object.assign(g.style, { left: `${cx - gw / 2}px`, top: `${cy - gh / 2}px`, width: `${gw}px`, height: `${gh}px` });
        pied.style.left = `${S + (mob ? 16 : 26)}px`;
        pied.style.width = enColonne ? `${P - S - (mob ? 22 : 60)}px` : "";
        pied.classList.toggle("rv-col", enColonne);
      });
      veiller();
    }

    /** Distance d'une affiche au centre, en tournant en rond. */
    function ecart(i: number) {
      const n = L.length;
      if (n < 2) return i - pos;
      let d = (((i - pos) % n) + n) % n;
      if (d > n - 1.25 || (n < 3 && d > 1.2)) d -= n;
      return d;
    }
    const courant = () => ((Math.round(pos) % L.length) + L.length) % L.length;

    function image(t: number) {
      raf = 0;
      if (mort) return;
      const dt = Math.min(0.05, (t - der) / 1000 || 0.016);
      der = t;
      temps += dt;
      if (!prise) {
        vit += ((cible - pos) * 90 - vit * 15) * dt;
        pos += vit * dt;
        if (Math.abs(cible - pos) < 0.0005 && Math.abs(vit) < 0.002) {
          pos = cible;
          vit = 0;
        }
      }
      appui = mix(appui, souris ? 1 : 0, 1 - Math.exp(-dt * 7));
      const etoffes: Etoffe[] = [];
      L.forEach((p, i) => {
        const d = ecart(i);
        const x = d * P - S;
        const e = els[i];
        const vu = x < W + 5 && x > -P - S - 5;
        e.style.visibility = vu ? "visible" : "hidden";
        if (!vu) return;
        e.style.transform = `translateX(${x}px)`;
        e.inert = Math.abs(d) > 0.5;
        e.querySelector<HTMLElement>(".rv-pied")!.style.opacity = String(borne(1.6 - Math.abs(d) * 3, 0, 1));
        const g = poses[i];
        const glisse = d * (telephone() ? 26 : 70);
        const img = e.querySelector<HTMLImageElement>(".rv-gar");
        if (tissu && p.img && tissu.a(p.img)) {
          if (img) img.style.opacity = "0";
          etoffes.push({
            url: p.img,
            x: x + g.x + glisse,
            y: g.y,
            w: g.w,
            h: g.h,
            vit: borne(-vit * 0.16, -1, 1),
            rot: borne(-vit * 0.035, -0.3, 0.3) + d * 0.06,
            souffle: tranquille ? 0 : 0.8,
            appui: Math.abs(d) < 0.5 ? appui : 0,
            px: souris ? souris.x - (x + g.x) : 0,
            py: souris ? souris.y - g.y : 0,
            verso: rgb(CHAMPS[p.champ].verso),
          });
        } else if (img) img.style.transform = `translateX(${glisse}px)`;
      });
      tissu?.dessiner(etoffes, temps);
      const k = courant();
      sc!.dataset.champ = L[k].champ;
      if (compte.current) compte.current.textContent = `${k + 1} sur ${L.length}`;
      if (prise || pos !== cible || vit || appui > 0.01 || t < fin) raf = requestAnimationFrame(image);
    }
    function veiller(ms = 4000) {
      fin = performance.now() + (tranquille ? 0 : ms);
      if (!raf && !mort) {
        der = performance.now();
        raf = requestAnimationFrame(image);
      }
    }
    function va(d: number) {
      if (L.length < 2) return;
      cible = Math.round(cible) + d;
      if (tranquille) {
        pos = cible;
        vit = 0;
      }
      veiller();
    }
    bouger.current = va;

    const ouvrirArticle = () => router.push(`/articles/${encodeURIComponent(L[courant()].code)}`);
    const bas = (e: PointerEvent) => {
      if (e.button || (e.target as Element).closest("button,a")) return;
      prise = { x: e.clientX, p: pos, t: performance.now(), lx: e.clientX };
      bouge = 0;
      vit = 0;
      sc.classList.add("rv-prise");
      try {
        sc.setPointerCapture(e.pointerId);
      } catch {}
      veiller();
    };
    const glisse = (e: PointerEvent) => {
      const r = sc.getBoundingClientRect();
      if (e.pointerType === "mouse") {
        souris = { x: e.clientX - r.left, y: e.clientY - r.top };
        veiller(1500);
      }
      if (!prise) return;
      const t = performance.now();
      const dx = e.clientX - prise.lx;
      bouge += Math.abs(dx);
      if (L.length < 2) return;
      vit = mix(vit, -dx / P / Math.max(0.008, (t - prise.t) / 1000), 0.35);
      prise.lx = e.clientX;
      prise.t = t;
      pos = prise.p - (e.clientX - prise.x) / P;
    };
    const lache = (e: PointerEvent) => {
      if (!prise) return;
      prise = null;
      sc.classList.remove("rv-prise");
      if (bouge < 6) {
        cible = Math.round(cible);
        vit = 0;
        if (e.type === "pointerup") {
          const r = sc.getBoundingClientRect();
          const x = e.clientX - r.left;
          const y = e.clientY - r.top;
          const g = poses[courant()];
          if (L.length > 1 && x > P - S * (y / H)) va(1);
          else if (Math.hypot(x + S - g.x, y - g.y) < g.w * 0.5) ouvrirArticle();
        }
      } else cible = L.length > 1 ? Math.round(pos + borne(vit * 0.22, -1, 1)) : pos;
      veiller();
    };
    const sort = () => {
      souris = null;
      veiller(600);
    };
    const molette = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      const t = performance.now();
      if (Math.abs(e.deltaX) > 12 && t - roue > 480) {
        roue = t;
        va(Math.sign(e.deltaX));
      }
    };
    const touche = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || (e.target as Element).closest?.("input,textarea,select")) return;
      if (e.key === "ArrowRight") va(1);
      else if (e.key === "ArrowLeft") va(-1);
    };
    sc.addEventListener("pointerdown", bas);
    sc.addEventListener("pointermove", glisse);
    sc.addEventListener("pointerup", lache);
    sc.addEventListener("pointercancel", lache);
    sc.addEventListener("pointerleave", sort);
    sc.addEventListener("wheel", molette, { passive: false });
    window.addEventListener("keydown", touche);
    const ro = new ResizeObserver(placer);
    ro.observe(sc);
    const photos = [...couche.querySelectorAll<HTMLImageElement>(".rv-gar")];
    photos.forEach((x) => x.addEventListener("load", placer));
    placer();
    void document.fonts.ready.then(() => !mort && placer());
    for (const p of L)
      if (p.img)
        tissu?.charger(p.img).then(
          () => veiller(),
          () => {},
        );

    return () => {
      mort = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      photos.forEach((x) => x.removeEventListener("load", placer));
      sc.removeEventListener("pointerdown", bas);
      sc.removeEventListener("pointermove", glisse);
      sc.removeEventListener("pointerup", lache);
      sc.removeEventListener("pointercancel", lache);
      sc.removeEventListener("pointerleave", sort);
      sc.removeEventListener("wheel", molette);
      window.removeEventListener("keydown", touche);
      tissu?.fermer();
      cv.remove();
      memoire.current = L[courant()]?.code ?? null;
      photos.forEach((x) => (x.style.opacity = ""));
    };
    // `cle` relance la scène quand les vêtements changent, pas à chaque nouveau lien signé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, router]);
  useEffect(() => monter(), [monter]);

  return (
    <>
      <div ref={fond}>
        {pieces.map((p, i) => {
          const a = action(p);
          return (
            <article key={p.code} className="rv-affiche" style={{ ...teinte(p.champ), background: "var(--c)", color: "var(--ct)", visibility: i ? "hidden" : "visible" }}>
              {motsDe(p).map((m, k) => (
                <span key={k} className="rv-mot" aria-hidden="true">
                  {m}
                </span>
              ))}
              {p.img ? (
                // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
                <img className="rv-gar" src={p.img} alt={p.titre} draggable={false} />
              ) : null}
              <div className="rv-pied">
                <div>
                  <h2>{p.titre}</h2>
                  <p>{phrase(p)}</p>
                </div>
                <Link className={cn("rv-btn rv-revers", p.champ === "klein" && "rv-b")} href={a.href}>
                  {a.label}
                </Link>
              </div>
            </article>
          );
        })}
      </div>
      {pieces.length > 1 ? (
        <div className="rv-fleches">
          <button type="button" aria-label="Article précédent" onClick={() => bouger.current(-1)}>
            <Trait name="gauche" />
          </button>
          <span ref={compte} className="rv-num">
            1 sur {pieces.length}
          </span>
          <button type="button" aria-label="Article suivant" onClick={() => bouger.current(1)}>
            <Trait name="droite" />
          </button>
        </div>
      ) : null}
    </>
  );
}
