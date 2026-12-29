import { Suspense } from "react";
import Link from "next/link";
import { CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatCentsShort } from "@/lib/money";
import { SOURCE_DOUANE } from "@/lib/sourcing/margin";
import { lireParametres, STOCK_NOT_READY } from "@/lib/sourcing/store";
import { PushSetup } from "../stock/push-setup";
import { Formulaire } from "./formulaire";

export const metadata = { title: "Paramétrage de la mise en vente" };

export default function ParametragePage() {
  return (
    <>
      <PageHeader title="Paramétrage de la mise en vente" description="Vos critères, vos frais et vos alertes. Tout le Dropshipping s’en sert." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Contenu />
      </Suspense>
    </>
  );
}

async function Contenu() {
  const { reglages: r, marge, heures, pret } = await lireParametres();
  return (
    <>
      {pret ? null : <p className="ds-averifier">{STOCK_NOT_READY}</p>}
      <Formulaire
        source={SOURCE_DOUANE}
        v={{
          criteres: r.criteres, offre: r.offrePct, port: formatCentsShort(r.portCents), douane: formatCentsShort(r.importCents),
          mini: formatCentsShort(marge.minProfitCents), frais: formatCentsShort(marge.costPerSaleCents), heures, alerteArret: r.alerteArret, eveil: r.eveil,
        }}
      />
      <section>
        <CardTitle aside="à faire sur votre téléphone">Alertes sur cet appareil</CardTitle>
        <PushSetup />
      </section>
      <section>
        <CardTitle>Le texte de vos annonces</CardTitle>
        <p className="m-0">
          Titre et description suivent vos <Link href="/publication/modeles">Modèles d’annonce</Link>, comme pour vos autres articles. Le prompt se change dans <Link href="/recherche/prompt">Prompt Gemini</Link>.
        </p>
      </section>
    </>
  );
}
