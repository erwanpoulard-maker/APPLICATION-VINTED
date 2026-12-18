import { createClient } from "@/lib/supabase/server";
import { switchShop } from "@/app/(app)/boutiques/actions";
import { cn } from "@/components/ui/cn";

/** Accueil : ce qui attend dans chaque boutique, d'un coup d'œil, et un clic pour y aller. */
export async function ShopsOverview() {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("shops_overview");
  if (error || !data || data.length < 2) return null;
  return (
    <section aria-label="Vos boutiques" className="grid grid-cols-1 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
      {data.map((s) => {
        const parts = [
          s.a_preparer ? `${s.a_preparer} à préparer` : null,
          s.prets ? `${s.prets} prêt${s.prets > 1 ? "s" : ""} à publier` : null,
          s.en_vente ? `${s.en_vente} en vente` : null,
          s.a_expedier ? `${s.a_expedier} à expédier` : null,
        ].filter(Boolean);
        return (
          <div
            key={s.id}
            className={cn("flex flex-col gap-2 rounded-lg border bg-surface px-4 py-3", s.active ? "border-pin ring-1 ring-pin" : "border-line")}
          >
            <div className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-pin font-mono text-[11px] font-bold text-white">{s.prefix}</span>
              <b className="text-[15px]">{s.name}</b>
              {s.active ? <span className="ml-auto text-xs text-pin-ink">ouverte</span> : null}
            </div>
            <p className="m-0 text-[13px] text-subtle">{parts.length ? parts.join(" · ") : "Rien en cours"}</p>
            {s.a_expedier ? <p className="m-0 text-[13px] font-[600] text-[#a1281b]">📦 {s.a_expedier} colis à envoyer</p> : null}
            {s.active ? null : (
              <form action={switchShop} className="mt-auto">
                <input type="hidden" name="shop" value={s.id} />
                <button type="submit" className="cursor-pointer rounded-full border border-line-strong bg-surface px-3 py-1 text-[13px] font-[600] text-ink hover:bg-sunken">
                  Ouvrir la boutique {s.name}
                </button>
              </form>
            )}
          </div>
        );
      })}
    </section>
  );
}
