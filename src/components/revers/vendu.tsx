"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { moveItem } from "@/app/(app)/articles/status-actions";
import { LogoMark } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { CHAMPS, rgb, teinte, type Champ } from "@/lib/revers/champs";
import { formatCents, formatCentsShort, parseEurosToCents } from "@/lib/money";
import { borne, calme } from "@/lib/ui/mouvement";
import { imageDe, Tissu } from "./tissu";

export interface AVendre {
  id: string;
  titre: string;
  prix: number | null;
  champ: Champ;
  img: string | null;
}

const court = (c: number) => formatCents(c, { round: c % 100 === 0 });

/**
 * « C'est vendu » : on confirme le prix de vente, puis le vêtement se plie
 * jusqu'à devenir le logo, et la somme s'affiche en très grand.
 */
export function Vendu({ article: a, onClose }: { article: AVendre; onClose: () => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"prix" | "plie">("prix");
  const [texte, setTexte] = useState(formatCentsShort(a.prix));
  const [somme, setSomme] = useState(0);
  const [reste, setReste] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fond = useRef<HTMLDivElement>(null);
  const champPrix = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!calme())
      fond.current?.animate(
        [{ clipPath: "polygon(100% 0,140% 0,140% 100%,100% 100%)" }, { clipPath: "polygon(-40% 0,100% 0,100% 100%,-60% 100%)" }],
        { duration: 480, easing: "cubic-bezier(.7,0,.15,1)" },
      );
    champPrix.current?.focus({ preventScroll: true });
    champPrix.current?.select();
    const avant = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = avant;
    };
  }, []);

  const fermer = useCallback(() => {
    router.refresh();
    onClose();
  }, [router, onClose]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [fermer]);

  const vendre = () => {
    const cents = parseEurosToCents(texte.replace("€", ""));
    if (cents == null || cents <= 0) {
      setErreur("Tapez la somme reçue, par exemple 16 ou 12,50.");
      return;
    }
    start(async () => {
      const r = await moveItem(a.id, "vendu", cents);
      if (r.error) return setErreur(r.error);
      setSomme(cents);
      setReste(r.reste ?? null);
      setPhase("plie");
    });
  };
  const annuler = () =>
    start(async () => {
      const r = await moveItem(a.id, "publie");
      if (r.error) return setErreur(r.error);
      fermer();
    });

  return createPortal(
    <div ref={fond} className="rv-vendu" role="dialog" aria-modal="true" aria-label="Article vendu" style={teinte(a.champ)}>
      {phase === "prix" ? (
        <form
          className="rv-combien"
          onSubmit={(e) => {
            e.preventDefault();
            vendre();
          }}
        >
          {a.img ? (
            // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire vers le stockage privé
            <img src={a.img} alt="" />
          ) : null}
          <label htmlFor="vendu-prix">Vendu combien ?</label>
          <div className="rv-montant rv-num">
            <input
              id="vendu-prix"
              ref={champPrix}
              className="rv-nu"
              inputMode="decimal"
              autoComplete="off"
              value={texte}
              onChange={(e) => {
                setTexte(e.target.value);
                setErreur(null);
              }}
              style={{ width: `${Math.max(1, texte.replace(/[,.]/g, "").length) * 0.74 + (/[,.]/.test(texte) ? 0.34 : 0) + 0.06}em` }}
            />
            <span aria-hidden="true">€</span>
          </div>
          <p role="alert">{erreur ?? a.titre}</p>
          <div className="rv-choisir">
            <button className={cn("rv-btn rv-revers", a.champ === "klein" && "rv-b")} disabled={pending}>
              {pending ? "Un instant" : "C’est vendu"}
            </button>
            <button type="button" className="rv-lien" onClick={fermer}>
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <Pliage a={a} somme={somme} reste={reste} pending={pending} erreur={erreur} annuler={annuler} suite={() => { onClose(); router.push("/argent"); }} />
      )}
    </div>,
    document.body,
  );
}

function Pliage({ a, somme, reste, pending, erreur, annuler, suite }: { a: AVendre; somme: number; reste: number | null; pending: boolean; erreur: string | null; annuler: () => void; suite: () => void }) {
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = boite.current!;
    const so = b.querySelector<HTMLElement>(".rv-somme")!;
    const co = b.querySelector<HTMLElement>(".rv-colis")!;
    const tx = b.querySelector<HTMLElement>(".rv-txt")!;
    let raf = 0, mort = false;
    let t: Tissu | null = null;
    const montrer = () => {
      for (const e of [so, co, tx]) e.style.opacity = "1";
      tx.querySelector("button")?.focus({ preventScroll: true });
    };
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    so.after(cv);
    const plier = async () => {
      if (calme() || !a.img) return montrer();
      try {
        t = new Tissu(cv);
        await t.charger(a.img);
        const image = await imageDe(a.img);
        if (mort) return;
        const r = image.height / image.width;
        const t0 = performance.now();
        const e = (x: number) => {
          const v = borne(x, 0, 1);
          return v * v * (3 - 2 * v);
        };
        let jete = false;
        const dessin = (d: number) => {
          if (mort) return;
          const s = (d - t0) / 1000;
          const W = cv.clientWidth, H = cv.clientHeight;
          const w = Math.min(W * 0.6, (H * 0.7) / r);
          const h = w * r;
          t!.dessiner(
            s > 1.72
              ? []
              : [
                  {
                    url: a.img!,
                    x: W / 2,
                    y: H * 0.46 + e((s - 0.95) / 0.42) * h * 0.24,
                    w,
                    h,
                    souffle: 1 - e(s / 0.4),
                    pli: [e((s - 0.25) / 0.42), e((s - 0.6) / 0.42), e((s - 0.95) / 0.42)],
                    rot: -0.06 * e((s - 0.2) / 1),
                    verso: rgb(CHAMPS[a.champ].verso),
                  },
                ],
            s,
          );
          if (s > 1.48 && !jete) {
            jete = true;
            montrer();
            const chute = H * 0.31;
            co.animate(
              [
                { transform: `translateY(${chute}px) scale(1.5) rotate(-9deg)`, opacity: 0 },
                { transform: `translateY(${chute}px) scale(1.5)`, opacity: 1, offset: 0.28 },
                { transform: `translateY(${chute}px) scale(1.6)`, offset: 0.5, easing: "cubic-bezier(.6,0,.2,1)" },
                { transform: "none" },
              ],
              { duration: 900 },
            );
            so.animate(
              [
                { transform: "translateY(-50%) scale(.2)", opacity: 0 },
                { transform: "translateY(-50%) scale(1.05)", opacity: 1, offset: 0.6 },
                { transform: "translateY(-50%)" },
              ],
              { duration: 700, delay: 560, fill: "backwards", easing: "cubic-bezier(.2,.9,.2,1)" },
            );
            tx.animate([{ opacity: 0, transform: "translateY(20px)" }, { opacity: 1, transform: "none" }], { duration: 400, delay: 1000, fill: "backwards" });
          }
          if (s < 1.9) raf = requestAnimationFrame(dessin);
        };
        raf = requestAnimationFrame(dessin);
      } catch {
        if (!mort) montrer();
      }
    };
    void plier();
    return () => {
      mort = true;
      cancelAnimationFrame(raf);
      t?.fermer();
      cv.remove();
    };
  }, [a.img, a.champ]);

  return (
    <div ref={boite}>
      <div className="rv-somme rv-num" style={{ opacity: 0 }} data-long={somme % 100 !== 0 || somme >= 100_00 ? "" : undefined}>
        +{court(somme)}
      </div>
      <div className="rv-colis">
        <LogoMark />
      </div>
      <div className="rv-txt" style={{ opacity: 0 }}>
        <span>{erreur ?? `${a.titre}, vendu.${reste == null ? "" : reste >= 0 ? ` Il vous reste ${court(reste)}, achat et frais retirés.` : ` Vous perdez ${court(-reste)} avec l’achat et les frais.`}`}</span>
        <div>
          <button type="button" className={cn("rv-btn rv-revers", a.champ === "klein" && "rv-b")} onClick={suite}>
            Continuer
          </button>
          <button type="button" className="rv-lien" disabled={pending} onClick={annuler}>
            Annuler la vente
          </button>
        </div>
      </div>
    </div>
  );
}
