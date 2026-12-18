import { Suspense } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { listShops } from "@/lib/data/shops";
import { switchShop, unlinkVinted } from "./actions";
import { RenameShopForm } from "./shop-forms";
import { NewShopForm } from "@/components/shops/new-shop-form";

export const metadata = { title: "Boutiques" };

export default function ShopsPage() {
  return (
    <>
      <PageHeader
        title="Boutiques"
        description="Une boutique par compte Vinted : la vôtre, celle de votre frère, celle de votre mère. Chacune a son stock, ses prix, ses statistiques et ses bordereaux."
      />
      <Suspense fallback={<Skeleton className="h-72" />}>
        <ShopsContent />
      </Suspense>
    </>
  );
}

async function ShopsContent() {
  const { shops, ready } = await listShops();
  if (!ready) {
    return (
      <Card>
        <p className="m-0 text-sm">
          Pour avoir plusieurs boutiques, la base de Vendia doit d’abord recevoir la mise à jour « boutiques » (fichier <span className="font-mono">ajout-boutiques.sql</span>). Claude vous guide pour la faire.
        </p>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {shops.map((s) => (
        <Card key={s.id} className={s.active ? "border-pin" : undefined}>
          <CardTitle aside={s.active ? "ouverte en ce moment" : undefined}>{s.name}</CardTitle>
          <div className="flex flex-col gap-3 text-sm">
            <p className="m-0">
              <span className="text-subtle">Numéros des articles : </span>
              <span className="font-mono font-[550]">{s.prefix}-0001, {s.prefix}-0002…</span>
            </p>
            <div className="m-0 flex flex-wrap items-center gap-2">
              <span className="text-subtle">Compte Vinted : </span>
              {s.vintedMemberId ? (
                <>
                  <span className="font-[550]">{s.vintedLogin || `n° ${s.vintedMemberId}`}</span>
                  <form action={unlinkVinted}>
                    <input type="hidden" name="shop" value={s.id} />
                    <button type="submit" className="cursor-pointer border-0 bg-transparent p-0 text-xs text-subtle underline">
                      ce n’est pas le bon compte
                    </button>
                  </form>
                </>
              ) : (
                <span>pas encore relié. Rien à faire : au premier article envoyé, connectez-vous sur Vinted au compte de {s.name}, l’extension vous demandera juste « C’est bien son compte ? ».</span>
              )}
            </div>
            <RenameShopForm id={s.id} name={s.name} />
            {s.active ? null : (
              <form action={switchShop}>
                <input type="hidden" name="shop" value={s.id} />
                <Button type="submit" variant="primary">Ouvrir la boutique {s.name}</Button>
              </form>
            )}
          </div>
        </Card>
      ))}
      <Card id="nouvelle">
        <CardTitle aside="elle s’ouvre tout de suite, vide">Nouvelle boutique</CardTitle>
        <div className="max-w-sm">
          <NewShopForm used={shops.map((s) => s.prefix)} />
        </div>
      </Card>
      <p className="m-0 text-xs text-subtle">
        Vous restez le seul à vous connecter à Vendia. Sur Vinted, rien ne change : Chrome reste connecté à un compte à la fois, et l’extension refuse de remplir un article si le compte Vinted ouvert n’est pas celui de sa boutique.
      </p>
    </div>
  );
}
