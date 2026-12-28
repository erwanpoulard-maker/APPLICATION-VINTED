"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaseNumero } from "@/components/revers/numero";
import { dire } from "@/components/ui/toast";
import { saisir } from "../saisie-actions";

/** En haut de la fiche : le numéro écrit sur le vêtement, à taper ou à corriger sur place. */
export function NumeroDeLaFiche({
  itemId,
  titre,
  numero,
  idee,
  deja,
}: {
  itemId: string;
  titre: string;
  numero: string | null;
  idee: string | null;
  /** L'autre article en stock qui porte le même numéro. */
  deja: { code: string; titre: string } | null;
}) {
  const router = useRouter();
  const [valeur, setValeur] = useState(numero);
  const [connu, setConnu] = useState(numero);
  if (numero !== connu) {
    setConnu(numero);
    setValeur(numero);
  }
  const garder = async (nouveau: string | null) => {
    const avant = valeur;
    setValeur(nouveau);
    const r = await saisir(itemId, "numero", nouveau ?? "").catch(() => ({ error: "Connexion perdue : ce n’est pas enregistré." }));
    if (r.error) {
      setValeur(avant);
      return dire(r.error);
    }
    dire(nouveau ? `N° ${nouveau} noté` : "Numéro effacé");
    router.refresh();
  };
  return (
    <>
      <span className="rv-son-numero">
        <span aria-hidden="true">N°</span>
        <CaseNumero valeur={valeur} nom={titre} proposer={() => idee} garder={(n) => void garder(n)} />
      </span>
      {deja && valeur === numero ? (
        <span className="text-sm">
          Aussi sur <Link href={`/articles/${encodeURIComponent(deja.code)}`}>{deja.titre}</Link>
        </span>
      ) : null}
    </>
  );
}
