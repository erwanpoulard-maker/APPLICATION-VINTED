import { listShops } from "@/lib/data/shops";
import { MoveToShop } from "./move-to-shop";

/** Boutique de l'article (seulement s'il y en a plusieurs), avec « pas la bonne boutique ? ». */
export async function ItemShop({ itemId }: { itemId: string }) {
  const { shops } = await listShops();
  if (shops.length < 2) return null;
  const current = shops.find((s) => s.active);
  if (!current) return null;
  return (
    <MoveToShop
      itemId={itemId}
      current={current.name}
      others={shops.filter((s) => !s.active).map(({ id, name, prefix }) => ({ id, name, prefix }))}
    />
  );
}
