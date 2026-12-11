"use client";

import { useEffect, useState } from "react";

/** Indique si l'extension Pli répond dans ce navigateur. */
export function ExtensionStatus() {
  const [version, setVersion] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const read = () => document.documentElement.dataset.pliExtension ?? null;
    // Le pont de l'extension marque la page dès son chargement ; on laisse un court délai par sécurité.
    const t = setTimeout(() => setVersion(read()), 300);
    return () => clearTimeout(t);
  }, []);
  if (version === undefined) return <span className="text-sm text-subtle">Vérification…</span>;
  return version ? (
    <span className="tone-green rounded-sm px-2 py-1 text-sm font-[550]">Installée sur ce navigateur (version {version})</span>
  ) : (
    <span className="rounded-sm border border-line-strong px-2 py-1 text-sm text-muted">Pas encore installée sur ce navigateur</span>
  );
}
