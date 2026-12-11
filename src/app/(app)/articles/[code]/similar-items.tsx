import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { getSimilarItems } from "@/lib/data/publishing";
import { similarMessage } from "@/lib/domain/similar";
import { formatCents } from "@/lib/money";
import { CopyBlock } from "./copy-block";

const RELATION: Record<string, string> = { plus_grand: "plus grand", plus_petit: "plus petit", meme: "même taille", autre: "" };

/**
 * Quand un acheteur écrit « trop petit » ou « vous l'avez en bleu ? » :
 * les articles proches du stock, et un message prêt à coller.
 */
export async function SimilarItems({ itemId }: { itemId: string }) {
  const items = await getSimilarItems(itemId);
  if (!items.length) return null;
  const message = similarMessage(items);
  return (
    <Card>
      <CardTitle aside="si l’acheteur cherche une autre taille ou couleur">Articles semblables dans votre stock</CardTitle>
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line py-2 text-sm last:border-0">
            <Link href={`/articles/${i.code}`} className="min-w-0 flex-1 truncate font-[550] no-underline">
              {i.title ?? i.code}
            </Link>
            <span className="text-xs text-subtle">
              {[i.size, RELATION[i.sizeRelation], formatCents(i.priceCents)].filter(Boolean).join(" · ")}
            </span>
            <span className={`rounded-full px-2 text-[11px] ${i.online ? "tone-green" : "bg-sunken text-subtle"}`}>{i.online ? "en vente" : "pas encore en ligne"}</span>
          </li>
        ))}
      </ul>
      {message ? (
        <div className="mt-3">
          <CopyBlock label="Message pour l’acheteur" text={message} multiline />
          <p className="m-0 mt-1 text-xs text-subtle">Vous le collez vous-même dans la conversation Vinted ; l’acheteur les retrouve dans votre dressing. Seuls les articles en vente y figurent.</p>
        </div>
      ) : null}
    </Card>
  );
}
