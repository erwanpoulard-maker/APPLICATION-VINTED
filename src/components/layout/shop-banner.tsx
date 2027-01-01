import { listShops } from "@/lib/data/shops";
import { switchShop } from "@/app/(app)/boutiques/actions";

/**
 * Dans une autre boutique que la première, un bandeau de couleur sur chaque page :
 * impossible d'oublier où l'on travaille. Il rappelle aussi quel compte Vinted ouvrir.
 */
export async function ShopBanner() {
  const { shops } = await listShops();
  if (shops.length < 2) return null;
  const active = shops.find((s) => s.active);
  const home = shops[0];
  if (!active || active.id === home.id) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-2 border-ink bg-warn-soft px-4 py-2.5 text-sm text-warn-ink">
      <span className="flex size-7 shrink-0 items-center justify-center bg-ink font-mono text-xs font-bold text-white">{active.prefix}</span>
      <span className="min-w-0 flex-1">
        Vous êtes dans <b>{active.name}</b><span className="max-sm:hidden"> : les articles que vous voyez et créez ici sont rangés dans {active.name}</span>.{" "}
        <span className="text-warn-ink max-sm:hidden">
          {active.vintedLogin ? `Son compte Vinted : « ${active.vintedLogin} ».` : "Sur Vinted, connectez-vous au compte de cette boutique avant d’envoyer un article."}
        </span>
      </span>
      <form action={switchShop}>
        <input type="hidden" name="shop" value={home.id} />
        <button type="submit" className="cursor-pointer border border-ink bg-surface px-3 py-1.5 text-sm font-bold text-warn-ink hover:bg-warn-soft">
          Revenir à {home.name}
        </button>
      </form>
    </div>
  );
}
