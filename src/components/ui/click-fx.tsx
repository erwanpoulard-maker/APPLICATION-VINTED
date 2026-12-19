"use client";

import { useEffect } from "react";

/**
 * Petite onde au clic sur les boutons marqués data-fx. Courte (0,55 s), jamais bloquante, coupée si l'utilisateur réduit les animations.
 * Sur ordinateur, les cartes (.vd-glow) reçoivent aussi la position de la souris pour leur lueur.
 */
export function ClickFx() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const onDown = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-fx]");
      if (!el) return;
      const r = el.getBoundingClientRect();
      const s = Math.max(r.width, r.height) * 2.4;
      const d = document.createElement("span");
      d.className = "fx-rip";
      d.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${s}px;height:${s}px`;
      el.appendChild(d);
      setTimeout(() => d.remove(), 600);
    };
    let raf = 0;
    let last: PointerEvent | null = null;
    const paint = () => {
      raf = 0;
      if (!last) return;
      const el = (last.target as HTMLElement | null)?.closest<HTMLElement>(".vd-glow") ?? null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${last.clientX - r.left}px`);
      el.style.setProperty("--my", `${last.clientY - r.top}px`);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      last = e;
      if (!raf) raf = requestAnimationFrame(paint);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
