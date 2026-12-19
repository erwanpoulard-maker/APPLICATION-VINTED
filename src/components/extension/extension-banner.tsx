"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useExtension } from "./use-extension";

const LATER_KEY = "pli-extension-plus-tard";
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Bandeau en haut de Vendia tant que l'extension manque ou est trop ancienne.
 * Insistant mais jamais bloquant : « Plus tard » le cache jusqu'au lendemain.
 */
export function ExtensionBanner() {
  const pathname = usePathname();
  const state = useExtension();
  const [dismissed, setDismissed] = useState(false);

  if (pathname.startsWith("/extension")) return null;
  if (state.kind === "checking" || state.kind === "phone" || state.kind === "ok") return null;
  const key = `${state.kind}:${state.kind === "outdated" ? state.expected : ""}:${today()}`;
  // On ne lit le stockage qu'ici : ce rendu n'arrive que dans le navigateur, après la vérification.
  if (dismissed || localStorage.getItem(LATER_KEY) === key) return null;

  const text =
    state.kind === "missing" ? (
      <>
        <b>Installez l’extension Vendia</b> pour envoyer vos annonces vers Vinted en un clic. Une seule fois, environ 5 minutes, guidé pas à pas.
      </>
    ) : state.kind === "outdated" ? (
      <>
        <b>Mettez à jour l’extension Vendia</b> : vous avez la version {state.version}, Vendia attend la {state.expected}. 2 minutes.
      </>
    ) : (
      <>
        <b>L’envoi vers Vinted demande Google Chrome ou Microsoft Edge</b> sur ordinateur. Ce navigateur ne peut pas accueillir l’extension Vendia.
      </>
    );

  return (
    <div role="status" className="flex flex-wrap items-center gap-3 vd-rise rounded-2xl border border-[#f0c48a] bg-[#fdf1e2]/95 px-4 py-3 text-sm text-[#5a3405]">
      <span className="min-w-0 flex-1 basis-full sm:basis-0">{text}</span>
      <Link
        href="/extension"
        className="vd-btn vd-btn-primary relative inline-flex h-[38px] items-center overflow-hidden rounded-full bg-pin px-4 text-sm font-[550] text-white no-underline"
      >
        {state.kind === "outdated" ? "Mettre à jour" : state.kind === "missing" ? "Installer maintenant" : "Voir comment faire"}
      </Link>
      <button
        type="button"
        className="cursor-pointer bg-transparent p-1 text-sm text-[#5a3405] underline"
        onClick={() => {
          localStorage.setItem(LATER_KEY, key);
          setDismissed(true);
        }}
      >
        Plus tard
      </button>
    </div>
  );
}
