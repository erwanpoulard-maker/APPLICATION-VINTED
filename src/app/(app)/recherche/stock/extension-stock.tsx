"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BesoinExtension } from "@/components/extension/besoin";
import { useExtension } from "@/components/extension/use-extension";
import { Button } from "@/components/ui/button";
import type { Veille } from "@/lib/stock/evaluate";
import { runStockCheck, stockStatus, useStockChanged, type ExtensionStockStatus } from "@/lib/stock/extension";
import { plural } from "@/lib/text/plural";

/** Ce que seule l'extension sait : elle lit Temu, mais n'arrive pas jusqu'à Vendia. */
const LIAISON: Record<string, string> = {
  "vendia-deconnecte": "L’extension ne trouve plus votre connexion à Vendia. Rechargez cette page dans Chrome : elle reprend ensuite.",
  "vendia-injoignable": "L’extension n’arrive pas à joindre Vendia. Elle réessaie toute seule.",
  "vendia-erreur": "Vendia a refusé la dernière lecture. Elle réessaie toute seule.",
};

/** Sur le PC : lire Temu tout de suite, et de quoi expliquer un souci à Claude. Ailleurs : où ça se passe. */
export function ExtensionStock({ etat }: { etat: Veille }) {
  const ext = useExtension();
  const router = useRouter();
  const [status, setStatus] = useState<ExtensionStockStatus | null>(null);
  const [travail, setTravail] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    if (ext.kind !== "ok") return;
    let ici = true;
    void stockStatus().then((s) => ici && setStatus(s));
    return () => {
      ici = false;
    };
  }, [ext.kind]);
  useStockChanged(() => {
    router.refresh();
    void stockStatus().then(setStatus);
  });

  if (ext.kind === "checking") return null;
  if (ext.kind === "phone") return <p className="ds-note">La lecture se fait dans Chrome sur votre PC. Ici, vous recevez les alertes.</p>;
  if (ext.kind !== "ok") return <BesoinExtension ext={ext} geste="La surveillance de Temu" />;

  const verifier = async () => {
    setTravail(true);
    setNote(null);
    const r = await runStockCheck();
    setTravail(false);
    if (!r) return setNote("L’extension n’a pas répondu à temps. Réessayez dans un instant.");
    setStatus(r.status);
    const lus = r.checked ? `${plural(r.checked, "objet(s) relu(s)")}.` : "";
    const enCours = r.tabs ? `${plural(r.tabs, "page(s) encore en lecture")} dans un onglet à côté.` : "";
    setNote([lus, enCours].filter(Boolean).join(" ") || "Rien n’a pu être relu.");
    router.refresh();
  };
  const copier = async () => {
    const frais = (await stockStatus()) ?? status;
    await navigator.clipboard.writeText(JSON.stringify({ quoi: "Vendia · diagnostic du suivi du stock", page: location.href, navigateur: navigator.userAgent, ...frais }, null, 2)).catch(() => {});
    setCopie(true);
  };
  const lent = status?.slowUntil && status.slowUntil > 0 ? new Date(status.slowUntil).toLocaleString("fr-FR", { weekday: "long", hour: "numeric" }) : null;

  return (
    <>
      <div className="ds-boutons">
        {etat === "connexion" || etat === "verification" ? (
          <a href="https://www.temu.com/fr" target="_blank" rel="noreferrer" className="rv-btn rv-k rv-revers">
            Ouvrir Temu
          </a>
        ) : null}
        {etat === "vide" ? null : (
          <Button variant={etat === "marche" ? "secondary" : etat === "connexion" || etat === "verification" ? "secondary" : "primary"} disabled={travail} onClick={() => void verifier()}>
            {travail ? "Lecture de Temu…" : "Tout vérifier maintenant"}
          </Button>
        )}
        <button type="button" className="rv-lien" onClick={() => void copier()}>
          {copie ? "Copié, collez-le à Claude" : "Copier le diagnostic"}
        </button>
      </div>
      {status && LIAISON[status.status] ? <p className="ds-note text-danger">{LIAISON[status.status]}</p> : null}
      {lent ? <p className="ds-note">Temu a demandé une vérification il y a peu : Vendia lit deux fois moins vite jusqu’à {lent}.</p> : null}
      {note ? (
        <p className="ds-note" role="status">
          {note}
        </p>
      ) : null}
    </>
  );
}
