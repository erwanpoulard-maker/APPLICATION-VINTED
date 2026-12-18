import { listShops } from "@/lib/data/shops";
import { ShopMenu } from "./shop-menu";

/** Boutique ouverte, en haut de chaque page, avec la bascule vers les autres. */
export async function ShopSwitcher() {
  const { shops, ready } = await listShops();
  if (!ready || !shops.length) return null;
  return <ShopMenu shops={shops.map(({ id, name, prefix, active }) => ({ id, name, prefix, active }))} />;
}
