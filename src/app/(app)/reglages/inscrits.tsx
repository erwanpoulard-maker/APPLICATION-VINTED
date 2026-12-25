import { Card, CardTitle } from "@/components/ui/card";
import { getAcces } from "@/lib/acces/acces";
import { joursRestants } from "@/lib/acces/essai";
import { createClient } from "@/lib/supabase/server";
import { plural } from "@/lib/text/plural";
import { changerAcces, arreterLien } from "./inscrits-actions";
import { CopierLien, EssaiForm, NouveauLien } from "./inscrits-forms";

const PETIT = "rv-lien text-sm";

/** Réservé au propriétaire de Vendia : qui a un compte, et les liens de remise à envoyer. */
export async function Inscrits() {
  const supabase = await createClient();
  if (!supabase || !(await getAcces()).interne) return null;
  const [people, links, config] = await Promise.all([supabase.rpc("owner_people"), supabase.rpc("owner_links"), supabase.rpc("owner_config", {})]);
  if (people.error || links.error || config.error || !config.data?.[0]) return null;
  const ouverts = (links.data ?? []).filter((l) => l.active && l.uses < l.max_uses);

  return (
    <>
      <Card id="remises">
        <CardTitle aside="à envoyer vous-même, à qui vous voulez">Liens de remise</CardTitle>
        <div>
          <NouveauLien />
          {ouverts.length ? (
            <ul className="m-0 mt-5 list-none p-0">
              {ouverts.map((l) => (
                <li key={l.code} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3">
                  <span className="min-w-[13rem] flex-1">
                    <b>{l.label || "Sans nom"}</b>
                    <span className="block text-xs text-subtle">
                      {l.percent === 100 ? "Gratuit" : `${l.percent} % de remise`} · utilisé {l.uses} fois sur {l.max_uses}
                    </span>
                  </span>
                  <CopierLien code={l.code} />
                  <form action={arreterLien}>
                    <input type="hidden" name="code" value={l.code} />
                    <button type="submit" className={PETIT}>
                      Arrêter
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Card>

      <Card id="inscrits">
        <CardTitle aside="leurs articles ne se mélangent jamais aux vôtres">Personnes inscrites</CardTitle>
        <div>
          <EssaiForm days={config.data[0].trial_days} max={config.data[0].max_trials} />
          {people.data?.length ? (
            <ul className="m-0 mt-5 list-none p-0">
              {people.data.map((p) => {
                const jours = p.trial_ends_at ? joursRestants(p.trial_ends_at) : 0;
                const etat = p.status === "essai" ? (jours ? `essai, ${plural(jours, "jour(s)")} restant${jours > 1 ? "s" : ""}` : "essai terminé") : p.status === "coupe" ? "accès coupé" : p.status === "paye" ? "abonné" : "accès offert";
                return (
                  <li key={p.user_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3">
                    <span className="min-w-[13rem] flex-1">
                      <b className="break-all">{p.email}</b>
                      <span className="block text-xs text-subtle">
                        {[etat, plural(p.items, "article(s)"), p.link_label ? `lien « ${p.link_label} »` : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {p.status !== "offert" ? <Changer user={p.user_id} status="offert" label="Offrir l’accès" /> : null}
                    {p.status !== "coupe" ? <Changer user={p.user_id} status="coupe" label="Couper l’accès" /> : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="m-0 mt-4 text-sm text-subtle">Personne d’autre que vous pour l’instant.</p>
          )}
        </div>
      </Card>
    </>
  );
}

function Changer({ user, status, label }: { user: string; status: "offert" | "coupe"; label: string }) {
  return (
    <form action={changerAcces}>
      <input type="hidden" name="user" value={user} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={PETIT}>
        {label}
      </button>
    </form>
  );
}
