import Link from "next/link";
import { connection } from "next/server";
import { Card, CardTitle } from "@/components/ui/card";
import { adviceForItem, type ItemAdviceInput } from "@/lib/advice/for-item";
import { currentMonth, seasonHint } from "@/lib/advice/seasons";
import { getAdviceSheets } from "@/lib/data/advice";

/** Conseils utiles pour cet article : saison du moment et fiches liées. */
export async function ItemAdvice({ input }: { input: ItemAdviceInput }) {
  await connection();
  const links = adviceForItem(input);
  const hint = seasonHint(input, currentMonth());
  const sheets = await getAdviceSheets(links.map((l) => l.slug));
  const titles = new Map(sheets.map((s) => [s.slug, s.title]));
  if (!hint && links.length === 0) return null;

  return (
    <Card>
      <CardTitle aside={<Link href="/conseils">tous les conseils</Link>}>Conseils pour cet article</CardTitle>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm">
        {hint ? (
          <li className="flex gap-2">
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${hint.inSeason ? "bg-pin" : "bg-[#d39a2c]"}`} />
            <span>
              {hint.text} <Link href="/saisons">Calendrier</Link>
            </span>
          </li>
        ) : null}
        {links.map((l) => (
          <li key={l.slug} className="flex gap-2">
            <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-line-strong" />
            <span>
              {l.reason} <Link href={`/conseils/${l.slug}`}>{titles.get(l.slug) ?? "Voir la fiche"}</Link>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
