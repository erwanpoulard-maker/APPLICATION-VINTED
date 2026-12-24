"use client";

import { useEffect, useRef, useState } from "react";
import { LogoV } from "@/components/ui/icons";
import { CHAMPS, type Champ } from "@/lib/revers/champs";
import { calme } from "@/lib/ui/mouvement";

const VUE = "vendia-ouverture-vue";
const FONDS: Champ[] = ["klein", "jaune", "rose", "rouge", "ciel", "jaune", "lilas", "rouge", "rose", "klein"];

/**
 * L'ouverture : le mot VENDIA, où vos vêtements pliés se relaient à la place du V.
 * Une seule fois par appareil, et seulement en arrivant sur l'accueil ;
 * « Revoir l'ouverture » (Réglages) la rejoue. Un clic la passe.
 */
export function Ouverture({ images }: { images: string[] }) {
  const boite = useRef<HTMLDivElement>(null);
  const [montree, setMontree] = useState(false);

  useEffect(() => {
    const rejouer = new URLSearchParams(location.search).has("ouverture");
    let vue = true;
    try {
      vue = !!localStorage.getItem(VUE);
    } catch {}
    if ((vue && !rejouer) || calme()) return;
    // Notée comme vue seulement quand elle part vraiment : un montage annulé ne la fait pas perdre.
    const f = requestAnimationFrame(() => {
      try {
        localStorage.setItem(VUE, "1");
      } catch {}
      if (rejouer) history.replaceState(history.state, "", "/");
      setMontree(true);
    });
    return () => cancelAnimationFrame(f);
  }, []);

  useEffect(() => {
    const o = boite.current;
    if (!montree || !o) return;
    const jeans = [...o.querySelectorAll<HTMLElement>("[data-v]")];
    let fini = false;
    let minuterie: ReturnType<typeof setTimeout>;
    const partir = () => {
      if (fini) return;
      fini = true;
      clearTimeout(minuterie);
      o.animate([{ clipPath: "polygon(0 0,140% 0,100% 100%,0 100%)" }, { clipPath: "polygon(0 0,0 0,-40% 100%,0 100%)" }], {
        duration: 640,
        easing: "cubic-bezier(.7,0,.15,1)",
        fill: "forwards",
      }).onfinish = () => setMontree(false);
    };
    o.addEventListener("click", partir);
    window.addEventListener("keydown", partir);
    const secours = setTimeout(partir, 7000);
    void Promise.all([...o.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))).then(() => {
      const total = Math.max(jeans.length, 6);
      const pas = (k: number) => {
        if (fini) return;
        jeans.forEach((x, j) => (x.style.visibility = j === k % jeans.length ? "visible" : "hidden"));
        const c = CHAMPS[FONDS[(k + FONDS.length - (total % FONDS.length)) % FONDS.length]];
        o.style.background = c.fond;
        o.style.color = c.texte;
        minuterie = k < total - 1 ? setTimeout(() => pas(k + 1), 100 + k * 11) : setTimeout(partir, 680);
      };
      pas(0);
    });
    return () => {
      fini = true;
      clearTimeout(minuterie);
      clearTimeout(secours);
      o.removeEventListener("click", partir);
      window.removeEventListener("keydown", partir);
    };
  }, [montree]);

  if (!montree) return null;
  return (
    <div ref={boite} className="rv-ouverture" role="presentation">
      <div className="rv-m">
        <span className="rv-v">
          {images.length >= 3 ? (
            images.slice(0, 10).map((src) => (
              // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
              <img key={src} data-v src={src} alt="" style={{ visibility: "hidden" }} />
            ))
          ) : (
            <span data-v>
              <LogoV />
            </span>
          )}
        </span>
        ENDIA
      </div>
    </div>
  );
}
