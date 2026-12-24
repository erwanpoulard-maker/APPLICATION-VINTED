import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { listShops } from "@/lib/data/shops";
import { switchShop, unlinkVinted } from "./actions";
import { RenameShopForm } from "./shop-forms";
import { NewShopForm } from "@/components/shops/new-shop-form";
import { couleurs } from "@/lib/revers/champs";
import { nextShopName } from "@/lib/shops/prefix";

export const metadata = { title: "Boutiques" };

export default function ShopsPage() {
  return (
    <>
      <PageHeader
        title="Boutiques"
        description="Une boutique par compte Vinted. Chacune a ses articles et ses bordereaux ; l’argent, lui, s’additionne dans votre bénéfice."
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
          Pour avoir plusieurs boutiques, la base de Vendia doit d’abord recevoir la mise à jour « boutiques » (fichier <span className="font-mono">ajout-boutiques.sql</span>). Claude vous guide pour la faire.
        </p>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-12">
      <ul className="rv-boutiques">
        {shops.map((s, i) => (
          <li key={s.id}>
            <span className="rv-lettre rv-revers" style={couleurs(i)}>
              {s.prefix}
            </span>
            <div className="flex flex-col gap-4">
              <h2 className="rv-h2">
                {s.name}
                {s.active ? <small>ouverte en ce moment</small> : null}
              </h2>
              <p className="m-0">
                Articles numérotés <b>{s.prefix}-0001</b>, <b>{s.prefix}-0002</b>…
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {s.vintedMemberId ? (
                  <>
                    <span>
                      Compte Vinted <b>{s.vintedLogin || `n° ${s.vintedMemberId}`}</b>
                    </span>
                    <form action={unlinkVinted}>
                      <input type="hidden" name="shop" value={s.id} />
                      <button type="submit" className="rv-lien">
                        Ce n’est pas le bon compte
                      </button>
                    </form>
                  </>
                ) : (
                  <span className="max-w-[44em]">
                    Pas encore reliée à Vinted. Rien à faire ici : ouvrez Vinted connecté à ce compte, puis revenez dans Vendia, qui vous demandera « C’est bien {s.name} ? ».
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {s.active ? null : (
                  <form action={switchShop}>
                    <input type="hidden" name="shop" value={s.id} />
                    <Button type="submit" variant="primary">
                      Ouvrir {s.name}
                    </Button>
                  </form>
                )}
                <RenameShopForm id={s.id} name={s.name} />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <section id="nouvelle" className="rv-appel bg-sunken">
        <div>
          <h2>Un autre compte Vinted ?</h2>
          <p>Connectez-vous à ce compte sur Vinted, ouvrez une page Vinted, puis revenez dans Vendia : la boutique suivante se crée toute seule et le compte y est relié.</p>
        </div>
        <NewShopForm nextName={nextShopName(shops.map((s) => s.name))} />
      </section>
      <p className="m-0 max-w-[60em] text-sm text-subtle">
        Vous restez le seul à vous connecter à Vendia. Sur Vinted, rien ne change : Chrome reste connecté à un compte à la fois, et l’extension refuse de remplir un article si le compte Vinted ouvert n’est pas celui de sa boutique.
      </p>
    </div>
  );
}
