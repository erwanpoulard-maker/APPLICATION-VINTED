"use client";

import { useEffect } from "react";

/** Petite onde au clic sur les boutons marqués data-fx. Courte (0,55 s), jamais bloquante, coupée si l'utilisateur réduit les animations. */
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
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return null;
}
