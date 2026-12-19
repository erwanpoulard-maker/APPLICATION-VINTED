import { Suspense } from "react";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { listShops } from "@/lib/data/shops";
import { switchShop, unlinkVinted } from "./actions";
import { RenameShopForm } from "./shop-forms";
import { NewShopForm } from "@/components/shops/new-shop-form";
import { nextShopName } from "@/lib/shops/prefix";

export const metadata = { title: "Boutiques" };

export default function ShopsPage() {
  return (
    <>
      <PageHeader
        title="Boutiques"
        description="Une boutique par compte Vinted, numérotées Boutique 1, Boutique 2… Chacune a ses articles et ses bordereaux ; l’argent, lui, s’additionne dans votre bénéfice (Livre des recettes et Performance)."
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
                <span>pas encore relié. Rien à faire : ouvrez Vinted connecté à ce compte, puis revenez dans Vendia, qui vous demandera « C’est bien {s.name} ? ».</span>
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
        <CardTitle>Nouvelle boutique</CardTitle>
        <p className="m-0 mb-3 text-sm text-muted">
          Rien à faire d’habitude : connectez-vous sur Vinted à un autre compte, ouvrez une page Vinted, puis revenez dans Vendia. La boutique suivante se crée toute seule et ce compte y est relié.
        </p>
        <div className="max-w-sm">
          <NewShopForm nextName={nextShopName(shops.map((s) => s.name))} />
        </div>
      </Card>
      <p className="m-0 text-xs text-subtle">
        Vous restez le seul à vous connecter à Vendia. Sur Vinted, rien ne change : Chrome reste connecté à un compte à la fois, et l’extension refuse de remplir un article si le compte Vinted ouvert n’est pas celui de sa boutique.
      </p>
    </div>
  );
}
