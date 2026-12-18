/**
 * Plusieurs boutiques : un bordereau gardé sur Vinted porte le compte Vinted où vous l'avez
 * téléchargé. Il n'est rangé que dans la boutique reliée à ce compte ; s'il appartient à une
 * autre boutique, il attend qu'elle soit ouverte. Sans compte connu, on cherche l'article dans
 * la boutique ouverte seulement (la base ne montre qu'elle).
 */
export type ShopRef = { id: string; name: string; vintedMemberId: string | null; active: boolean };

export function splitLabelsByShop<T extends { vintedMemberId?: string }>(labels: T[], shops: ShopRef[]): { here: T[]; elsewhere: Record<string, number> } {
  if (shops.length <= 1) return { here: labels, elsewhere: {} };
  const here: T[] = [];
  const elsewhere: Record<string, number> = {};
  for (const l of labels) {
    const owner = l.vintedMemberId ? shops.find((s) => s.vintedMemberId === l.vintedMemberId) : undefined;
    if (owner && !owner.active) elsewhere[owner.name] = (elsewhere[owner.name] ?? 0) + 1;
    else here.push(l);
  }
  return { here, elsewhere };
}
