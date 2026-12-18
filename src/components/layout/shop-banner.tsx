import { listShops } from "@/lib/data/shops";
import { switchShop } from "@/app/(app)/boutiques/actions";

/**
 * Dans la boutique de quelqu'un d'autre (frère, mère), un bandeau de couleur sur chaque page :
 * impossible d'oublier où l'on travaille. Il rappelle aussi quel compte Vinted ouvrir.
 */
export async function ShopBanner() {
  const { shops } = await listShops();
  if (shops.length < 2) return null;
  const active = shops.find((s) => s.active);
  const home = shops[0];
  if (!active || active.id === home.id) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border-2 border-[#c2410c] bg-[#fff4ec] px-4 py-2.5 text-sm text-[#5a2508]">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#c2410c] font-mono text-xs font-bold text-white">{active.prefix}</span>
      <span className="min-w-0 flex-1">
        Vous êtes dans la boutique de <b>{active.name}</b><span className="max-sm:hidden"> : tout ce que vous voyez et créez ici est à {active.name}</span>.{" "}
        <span className="text-[#7a3a12] max-sm:hidden">
          {active.vintedLogin ? `Sur Vinted, connectez-vous à son compte « ${active.vintedLogin} ».` : "Sur Vinted, connectez-vous à son compte avant d’envoyer un article."}
        </span>
      </span>
      <form action={switchShop}>
        <input type="hidden" name="shop" value={home.id} />
        <button type="submit" className="cursor-pointer rounded-full border border-[#c2410c] bg-white px-3 py-1.5 text-[13px] font-[600] text-[#7a2e0b] hover:bg-[#fff8f3]">
          Revenir à {home.name}
        </button>
      </form>
    </div>
  );
}
