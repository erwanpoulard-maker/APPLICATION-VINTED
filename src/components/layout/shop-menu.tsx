"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { switchShop } from "@/app/(app)/boutiques/actions";
import { cn } from "@/components/ui/cn";
import { NewShopForm } from "@/components/shops/new-shop-form";
import { nextShopName } from "@/lib/shops/prefix";

type MenuShop = { id: string; name: string; prefix: string; active: boolean };

/**
 * « Boutique : Boutique 2 ▾ ». Toujours visible : on sait à tout moment dans quelle boutique on travaille.
 * Les boutiques se créent toutes seules (un compte Vinted = une boutique) ; le bouton reste en secours.
 */
export function ShopMenu({ shops }: { shops: MenuShop[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const current = shops.find((s) => s.active) ?? shops[0];
  const several = shops.length > 1;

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
          "flex cursor-pointer list-none items-center gap-2 border px-3 py-1.5 text-sm select-none [&::-webkit-details-marker]:hidden max-md:h-9",
          several ? "border-pin bg-pin/10 text-ink" : "border-line text-subtle",
        )}
        title="Changer de boutique"
      >
        <span className="flex size-5 items-center justify-center bg-pin font-mono text-xs font-bold text-white">{current.prefix}</span>
        <span className="max-w-[11rem] truncate">
          <span className="text-subtle max-md:hidden">Boutique : </span>
          <span className="font-bold">{current.name}</span>
        </span>
        <span aria-hidden="true" className="text-xs">▾</span>
      </summary>
      <div className="absolute left-0 z-50 mt-1.5 flex w-72 flex-col max-md:fixed max-md:inset-x-4 max-md:top-(--bar) max-md:w-auto gap-0.5 border border-line bg-surface p-1.5">
        <p className="m-0 px-2.5 pt-1 pb-1.5 text-xs text-subtle">Boutique ouverte : tout Vendia ne montre qu’elle.</p>
        {shops.map((s) =>
          s.active ? (
            <span key={s.id} className="flex items-center gap-2 bg-sunken px-2.5 py-2 text-sm font-bold">
              <span className="w-6 font-mono text-xs text-subtle">{s.prefix}</span>
              {s.name}
              <span className="ml-auto text-sm text-pin">ouverte</span>
            </span>
          ) : (
            <form key={s.id} action={switchShop}>
              <input type="hidden" name="shop" value={s.id} />
              <input type="hidden" name="back" value={pathname} />
              <button type="submit" className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-2.5 py-2 text-left text-sm text-ink hover:bg-sunken">
                <span className="w-6 font-mono text-xs text-subtle">{s.prefix}</span>
                {s.name}
              </button>
            </form>
          ),
        )}
        <div className="my-1 border-t border-line" />
        <p className="m-0 px-2.5 pt-1 text-xs text-subtle">
          Un autre compte Vinted ? Connectez-vous-y sur Vinted : sa boutique se crée toute seule.
        </p>
        <div className="px-2.5 pt-1.5 pb-2">
          <NewShopForm nextName={nextShopName(shops.map((s) => s.name))} />
        </div>
        {several ? (
          <Link href="/boutiques" className="px-2.5 py-1.5 text-xs text-subtle no-underline hover:bg-sunken" onClick={() => ref.current && (ref.current.open = false)}>
            Renommer, voir les comptes Vinted reliés
          </Link>
        ) : null}
      </div>
    </details>
  );
}
