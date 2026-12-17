"use client";

import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";

/** Un double-clic dans une case à remplir ou sur un bouton garde son rôle normal. */
function isControl(target: EventTarget | null) {
  return target instanceof Element && !!target.closest("input, textarea, select, button, label, [contenteditable]");
}

/** Adresse de la page de modification, avec le retour vers la liste d'où l'on vient. */
export function editHref(code: string, back?: string) {
  const base = `/articles/${encodeURIComponent(code)}/modifier`;
  return back ? `${base}?retour=${encodeURIComponent(back)}` : base;
}

function useOpenEditor(code: string, back?: string) {
  const router = useRouter();
  return (e: MouseEvent) => {
    if (isControl(e.target)) return;
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    // Sans retour précisé : on revient exactement sur la page où l'on était.
    router.push(editHref(code, back ?? window.location.pathname + window.location.search));
  };
}

/** Ligne de tableau : double-clic n'importe où sur la ligne = modifier l'article. */
export function EditableRow({ code, back, ...props }: ComponentProps<"tr"> & { code: string; back?: string }) {
  const open = useOpenEditor(code, back);
  return <tr {...props} onDoubleClick={open} title={props.title ?? "Double-clic pour modifier"} />;
}

/** Même chose pour une carte (liste, téléphone). */
export function EditableItem({ code, back, ...props }: ComponentProps<"li"> & { code: string; back?: string }) {
  const open = useOpenEditor(code, back);
  return <li {...props} onDoubleClick={open} />;
}
