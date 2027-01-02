import Link from "next/link";
import { LogoV } from "@/components/ui/icons";
import { getAcces } from "@/lib/acces/acces";
import { joursRestants } from "@/lib/acces/essai";
import { plural } from "@/lib/text/plural";
import { seDeconnecter } from "./actions";
import { RemiseForm } from "./remise-form";

/**
 * Pendant l'essai : le temps qu'il reste, dans les cinq derniers jours.
 * Essai fini ou accès coupé : un écran par-dessus tout (la base, elle, refuse déjà d'écrire).
 */
export async function BandeauEssai() {
  const acces = await getAcces();
  if (acces.ferme) return <Fini coupe={acces.statut === "coupe"} />;
  if (!acces.finEssai) return null;
  const jours = joursRestants(acces.finEssai);
  if (jours > 5) return null;
  return (
    <Link href="/reglages#compte" className="flex flex-wrap items-center gap-x-3 border-2 border-ink bg-warn-soft px-4 py-2.5 text-sm text-warn-ink no-underline">
      <span className="min-w-0 flex-1">
        <b>Votre essai se termine {jours <= 1 ? "bientôt" : `dans ${plural(jours, "jour(s)")}`}.</b> Vos articles restent gardés.
      </span>
      <span className="font-bold underline">J’ai un lien de remise</span>
    </Link>
  );
}

function Fini({ coupe }: { coupe: boolean }) {
  return (
    <section role="dialog" aria-modal="true" aria-label={coupe ? "Accès fermé" : "Essai terminé"} className="fixed inset-0 z-[90] flex flex-col items-start justify-center gap-6 overflow-auto bg-pin px-[max(16px,6vw)] py-10 text-white">
      <LogoV className="pointer-events-none absolute -right-[6vw] -bottom-[14vh] h-[78vh] opacity-20 max-md:h-[44vh]" />
      <h1 className="rv-x relative m-0 text-[clamp(44px,8vw,128px)] leading-[.86]!">{coupe ? "Accès fermé" : "Essai terminé"}</h1>
      <p className="relative m-0 max-w-[32em] text-[20px]">
        {coupe
          ? "Votre accès à Vendia a été fermé. Rien n’est effacé : contactez la personne qui vous a invité."
          : "Vos articles et vos photos sont gardés. L’abonnement arrive bientôt. En attendant, un lien de remise rouvre votre boutique."}
      </p>
      {coupe ? null : (
        <div className="relative w-full max-w-md bg-white p-5 text-ink">
          <RemiseForm />
        </div>
      )}
      <form action={seDeconnecter} className="relative">
        <button type="submit" className="rv-lien">
          Se déconnecter
        </button>
      </form>
    </section>
  );
}
