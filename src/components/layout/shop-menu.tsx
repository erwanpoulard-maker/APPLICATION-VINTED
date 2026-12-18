"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { switchShop } from "@/app/(app)/boutiques/actions";
import { cn } from "@/components/ui/cn";
import { NewShopForm } from "@/components/shops/new-shop-form";

type MenuShop = { id: string; name: string; prefix: string; active: boolean };

/**
 * « Boutique : Maman ▾ ». Toujours visible : on sait à tout moment dans quelle boutique on travaille.
 * Avec une seule boutique, le menu propose d'en créer une autre.
 */
export function ShopMenu({ shops }: { shops: MenuShop[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const current = shops.find((s) => s.active) ?? shops[0];
  const several = shops.length > 1;
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !e.composedPath().includes(ref.current)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  return (
    <details ref={ref} className="relative shrink-0">
      <summary
        className={cn(
          "flex cursor-pointer list-none items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] select-none [&::-webkit-details-marker]:hidden max-md:h-9",
          several ? "border-pin bg-pin/10 text-ink" : "border-line text-subtle",
        )}
        title="Changer de boutique"
      >
        <span className="flex size-5 items-center justify-center rounded-full bg-pin font-mono text-[10.5px] font-bold text-white">{current.prefix}</span>
        <span className="max-w-[11rem] truncate">
          <span className="text-subtle max-sm:hidden">Boutique : </span>
          <span className="font-[600]">{current.name}</span>
        </span>
        <span aria-hidden="true" className="text-[10px]">▾</span>
      </summary>
      <div className="absolute left-0 z-50 mt-1.5 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-0.5 rounded-lg border border-line bg-surface p-1.5 shadow-lg">
        <p className="m-0 px-2.5 pt-1 pb-1.5 text-[11.5px] text-subtle">Boutique ouverte : tout Vendia ne montre qu’elle.</p>
        {shops.map((s) =>
          s.active ? (
            <span key={s.id} className="flex items-center gap-2 rounded-md bg-sunken px-2.5 py-2 text-[13.5px] font-[600]">
              <span className="w-6 font-mono text-xs text-subtle">{s.prefix}</span>
              {s.name}
              <span className="ml-auto text-pin-ink">✓</span>
            </span>
          ) : (
            <form key={s.id} action={switchShop}>
              <input type="hidden" name="shop" value={s.id} />
              <input type="hidden" name="back" value={pathname} />
              <button type="submit" className="flex w-full cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-2.5 py-2 text-left text-[13.5px] text-ink hover:bg-sunken">
                <span className="w-6 font-mono text-xs text-subtle">{s.prefix}</span>
                {s.name}
              </button>
            </form>
          ),
        )}
        <div className="my-1 border-t border-line" />
        {adding ? (
          <div className="px-2.5 pt-1 pb-2">
            <NewShopForm used={shops.map((s) => s.prefix)} autoFocus />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="cursor-pointer rounded-md border-0 bg-transparent px-2.5 py-2 text-left text-[13.5px] font-[600] text-pin-ink hover:bg-sunken"
          >
            ＋ Nouvelle boutique{several ? "" : " (frère, mère…)"}
          </button>
        )}
        {several ? (
          <Link href="/boutiques" className="rounded-md px-2.5 py-1.5 text-xs text-subtle no-underline hover:bg-sunken" onClick={() => ref.current && (ref.current.open = false)}>
            Renommer, voir les comptes Vinted reliés
          </Link>
        ) : null}
      </div>
    </details>
  );
}
