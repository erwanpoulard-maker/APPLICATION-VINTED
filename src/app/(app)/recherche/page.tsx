import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState, Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listerObjets, NOT_READY } from "@/lib/sourcing/store";
import { moisDeVente, pistesPour } from "@/lib/sourcing/vetements";
import { Atelier } from "./atelier";

export const metadata = { title: "Objets à mettre en vente" };

export default function ObjetsPage() {
  return (
    <>
      <PageHeader title="Objets à mettre en vente" description="Cherchez un objet sur Temu, prenez ceux qui se vendront. Leur vraie photo part ensuite dans votre Gemini, avec votre prompt." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Objets />
      </Suspense>
    </>
  );
}

async function Objets() {
  await connection();
  const { objets, horsSujet, anciennes, parametres, pret } = await listerObjets();
  if (!pret) return <EmptyState title="Il manque une mise à jour de la base">{NOT_READY}</EmptyState>;
  const mois = moisDeVente(new Date());
  const idees = (["femme", "homme"] as const).map((pour) => ({ pour, liste: pistesPour(pour, mois).map(({ nom, mots, enSaison }) => ({ nom, mots, enSaison })) }));
  return <Atelier objets={objets} prompt={parametres.prompt} idees={idees} horsSujet={horsSujet} anciennes={anciennes} />;
}
