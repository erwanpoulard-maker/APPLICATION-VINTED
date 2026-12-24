"use client";

import { useEffect, useRef } from "react";
import { calme } from "@/lib/ui/mouvement";

const NUMBER = /-?\d[\d\s\u202f\u00a0]*(?:[.,]\d+)?/;
const toNumber = (raw: string) => Number(raw.replace(/[\s\u202f\u00a0]/g, "").replace(",", "."));

/**
 * Un montant qui change sous les yeux défile de l'ancienne valeur à la nouvelle.
 * À l'arrivée sur la page, il est simplement là : pas de compteur qui part de zéro.
 */
export function CountUp({ value }: { value: number | string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = String(value);
  const before = useRef(text);

  useEffect(() => {
    const el = ref.current;
    const from = NUMBER.exec(before.current);
    const to = NUMBER.exec(text);
    const changed = before.current !== text;
    before.current = text;
    if (!el || !changed || !from || !to || calme()) return;
    const a = toNumber(from[0]);
    const b = toNumber(to[0]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    const decimals = /[.,](\d+)\s*$/.exec(to[0])?.[1].length ?? 0;
    const fmt = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const head = text.slice(0, to.index);
    const tail = (/\s$/.test(to[0]) ? "\u00a0" : "") + text.slice(to.index + to[0].length);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 800);
      el.textContent = t < 1 ? head + fmt.format(a + (b - a) * (1 - (1 - t) ** 4)) + tail : text;
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = text;
    };
  }, [text]);

  return <span ref={ref}>{text}</span>;
}
