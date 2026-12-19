"use client";

import { useEffect, useRef } from "react";

/**
 * Le chiffre défile de 0 à sa valeur quand la carte apparaît.
 * Le texte rendu reste toujours la vraie valeur (lecteurs d'écran, page sans JavaScript) :
 * l'animation n'écrit dans le DOM que pendant son passage, puis remet le texte exact.
 * Elle ne joue que si l'entrée de la carte est encore en cours (sinon le chiffre clignoterait).
 */
export function CountUp({ value }: { value: number | string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = String(value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = /-?\d[\d\s\u202f\u00a0]*(?:[.,]\d+)?/.exec(text);
    if (!m) return;
    const raw = m[0];
    const target = Number(raw.replace(/[\s\u202f\u00a0]/g, "").replace(",", "."));
    if (!Number.isFinite(target) || target === 0) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off") return;
    const host = el.closest(".vd-kpi-num");
    const entering = host?.getAnimations().some((a) => a.playState === "running") ?? false;
    if (!entering) return;

    const decimals = /[.,](\d+)$/.exec(raw)?.[1].length ?? 0;
    const fmt = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const before = text.slice(0, m.index);
    const after = text.slice(m.index + raw.length);
    const trailing = /\s$/.test(raw) ? " " : "";
    const start = performance.now();
    const duration = 1100;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      if (t < 1) {
        el.textContent = before + fmt.format(target * eased) + trailing + after;
        frame = requestAnimationFrame(tick);
      } else {
        el.textContent = text;
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = text;
    };
  }, [text]);

  return <span ref={ref}>{text}</span>;
}
