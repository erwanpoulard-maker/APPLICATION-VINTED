"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useExtension } from "@/components/extension/use-extension";
import { agoFrom, runStockCheck, stockStatus, useStockChanged, type ExtensionStockStatus } from "@/lib/stock/extension";

const WARN: Record<string, string> = {
  verification: "Temu demande une vérification. Ouvrez Temu dans Chrome et faites-la vous-même : le suivi reprend ensuite (Vendia ne la fait jamais à votre place).",
  connexion: "Temu demande de vous connecter. Connectez-vous à Temu dans Chrome : le suivi reprend ensuite.",
  "vendia-deconnecte": "L’extension n’arrive plus à joindre votre session Vendia dans Chrome : ouvrez Vendia dans Chrome et connectez-vous.",
  "vendia-injoignable": "L’extension n’arrive pas à joindre Vendia (internet ?). Elle réessaie toute seule.",
  "vendia-erreur": "Vendia a refusé le dernier relevé.",
};

/** Le suivi dans l'extension : état, « Vérifier maintenant », diagnostic à copier pour Claude. */
export function ExtensionStock() {
  const ext = useExtension();
  const router = useRouter();
  const [status, setStatus] = useState<ExtensionStockStatus | null | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (ext.kind !== "ok") return;
    let alive = true;
    stockStatus().then((s) => {
      if (!alive) return;
      setNow(Date.now());
      setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, [ext.kind]);

  useStockChanged(() => {
    router.refresh();
    stockStatus().then((s) => {
      setNow(Date.now());
      setStatus(s);
    });
  });

  if (ext.kind === "checking") return <p className="m-0 text-sm text-subtle">Recherche de l’extension Vendia…</p>;
  if (ext.kind === "phone")
    return (
      <p className="m-0 text-sm">
        Les vérifications se font depuis <b>Chrome sur votre PC</b>, avec l’extension Vendia, tant que Chrome est ouvert. Sur le téléphone, vous recevez les alertes : activez-les à côté.
      </p>
    );
  if (ext.kind === "browser")
    return <p className="m-0 text-sm">Les vérifications se font dans Chrome sur votre PC, avec l’extension Vendia. Ouvrez Vendia dans Chrome pour voir où elles en sont.</p>;
  if (ext.kind === "missing")
    return (
      <p className="m-0 text-sm">
        Installez l’extension Vendia dans Chrome pour que le stock soit vérifié :{" "}
        <Link href="/extension" className="font-semibold">
          page Extension
        </Link>
        .
      </p>
    );
  if (ext.kind === "outdated")
    return (
      <p className="m-0 text-sm">
        Votre extension Vendia (version {ext.version}) ne suit pas encore le stock. Installez la version {ext.expected} depuis la{" "}
        <Link href="/extension" className="font-semibold">
          page Extension
        </Link>
        , puis rechargez-la dans chrome://extensions.
      </p>
    );
  if (status === undefined) return <p className="m-0 text-sm text-subtle">Lecture du suivi…</p>;
  if (status === null) return <p className="m-0 text-sm">L’extension ne répond pas : rechargez-la dans chrome://extensions (bouton ⟳), puis rechargez cette page.</p>;

  const warn = WARN[status.status];
  const run = async () => {
    setRunning(true);
    setNote(null);
    const r = await runStockCheck();
    setRunning(false);
    if (!r) {
      setNote("L’extension n’a pas répondu à temps. Réessayez dans un instant.");
      return;
    }
    setNow(Date.now());
    setStatus(r.status);
    setNote(r.total ? `${r.checked} produit(s) vérifié(s)${r.tabs ? `, ${r.tabs} en cours dans un onglet en arrière-plan` : ""}.` : "Aucun produit à vérifier : gardez un produit Temu dans « Trouver des produits ».");
    router.refresh();
  };
  const copy = async () => {
    const fresh = (await stockStatus()) ?? status;
    const text = JSON.stringify({ quoi: "Vendia · diagnostic du suivi du stock", page: location.href, navigateur: navigator.userAgent, ...fresh }, null, 2);
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
  };

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="m-0">
        Sur ce PC : {status.watched} produit(s) suivi(s), dernière vérification {agoFrom(status.lastCheckAt, now)}
        {status.checksToday ? `, ${status.checksToday} aujourd’hui` : ""}.
        {status.pending ? ` ${status.pending} relevé(s) en attente d’envoi.` : ""}
      </p>
      {warn ? (
        <p className="m-0 rounded-md bg-[#fff8e8] px-3 py-2 text-[#7a5300]">
          {warn}
          {status.status === "vendia-erreur" && status.statusDetail ? ` (${status.statusDetail})` : ""}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={running} className="rounded-full bg-pin px-3 py-1.5 font-semibold text-white disabled:opacity-60" onClick={run}>
          {running ? "Vérification en cours…" : "Vérifier maintenant"}
        </button>
        <button type="button" className="rounded-full border border-line-strong px-3 py-1.5 hover:bg-sunken" onClick={copy}>
          {copied ? "Copié : collez-le à Claude" : "Copier le diagnostic"}
        </button>
      </div>
      {note ? <p className="m-0 text-xs text-subtle">{note}</p> : null}
      <p className="m-0 text-xs text-subtle">Automatique toutes les quelques heures tant que Chrome est ouvert. « Vérifier maintenant » relit jusqu’à 6 produits, les moins récents d’abord.</p>
    </div>
  );
}
