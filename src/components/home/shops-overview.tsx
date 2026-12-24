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
    <section aria-label="Vos boutiques" className="grid grid-cols-1 gap-8 sm:grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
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
            className={cn("flex flex-col gap-2 border-t-2 pt-4", s.active ? "border-pin" : "border-ink")}
          >
            <div className="flex items-center gap-3">
              <span className="rv-x grid size-9 place-items-center bg-pin text-[20px]! text-white">{s.prefix}</span>
              <b className="text-[20px]">{s.name}</b>
              {s.active ? <span className="ml-auto text-sm font-bold text-pin">ouverte</span> : null}
            </div>
            <p className="m-0">{parts.length ? parts.join(" · ") : "Rien en cours"}</p>
            {s.a_expedier ? <p className="m-0 text-sm font-bold text-danger">{s.a_expedier} colis à envoyer</p> : null}
            {s.active ? null : (
              <form action={switchShop} className="mt-auto">
                <input type="hidden" name="shop" value={s.id} />
                <button type="submit" className="rv-outil">
                  Ouvrir {s.name}
                </button>
              </form>
            )}
          </div>
        );
      })}
    </section>
  );
}
