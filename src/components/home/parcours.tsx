import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { plural } from "@/lib/text/plural";

export type ParcoursCounts = {
  /** Articles qui existent dans Vendia (hors vendus/archivés). */
  inStock: number;
  /** Photos importées pas encore rattachées à un article. */
  photosToSort: number;
  /** Articles en création, où il manque encore quelque chose. */
  toComplete: number;
  /** Articles prêts à partir en brouillon sur Vinted. */
  ready: number;
  /** Articles déjà en vente. */
  onSale: number;
};

type Step = { n: number; title: string; what: string; count: number; countLabel: string; href: string; action: string };

/** La prochaine chose utile à faire, en donnant toujours la priorité à « poster ». */
function nextStep(c: ParcoursCounts): { href: string; label: string; why: string } {
  if (c.ready > 0)
    return { href: "/publication", label: `Envoyer ${plural(c.ready, "article(s)")} sur Vinted`, why: "Ils sont prêts : Vendia remplit les brouillons sur Vinted, vous n’avez plus qu’à publier." };
  if (c.toComplete > 0)
    return { href: "/articles/a-completer", label: `Compléter ${plural(c.toComplete, "article(s)")}`, why: "Il leur manque quelques infos avant de pouvoir partir sur Vinted. L’IA peut en remplir une bonne partie." };
  if (c.photosToSort > 0)
    return { href: "/regroupement", label: `Trier ${plural(c.photosToSort, "photo(s)")}`, why: "Ces photos n’ont pas encore trouvé leur article." };
  return { href: "/importer", label: "Importer une séance photo", why: "Tout est à jour. Prochaine étape : de nouvelles photos." };
}

/**
 * Le fil conducteur de Vendia : photos → articles → Vinted.
 * Trois étapes numérotées, ce qu'il reste à chacune, et un seul grand bouton : la prochaine chose à faire.
 */
export function Parcours({ counts }: { counts: ParcoursCounts }) {
  const next = nextStep(counts);
  const steps: Step[] = [
    {
      n: 1,
      title: "Photos",
      what: "Glissez les photos d’une séance : Vendia reconnaît chaque vêtement et crée les articles.",
      count: counts.photosToSort,
      countLabel: counts.photosToSort ? `${plural(counts.photosToSort, "photo(s)")} à trier` : "rien en attente",
      href: counts.photosToSort ? "/regroupement" : "/importer",
      action: counts.photosToSort ? "Trier" : "Importer",
    },
    {
      n: 2,
      title: "Articles",
      what: "Vérifiez taille, marque, prix et bac. L’IA remplit ce qu’elle voit sur les photos.",
      count: counts.toComplete,
      countLabel: counts.toComplete ? `${plural(counts.toComplete, "article(s)")} à compléter` : "tout est complet",
      href: "/articles/a-completer",
      action: "Compléter",
    },
    {
      n: 3,
      title: "Sur Vinted",
      what: "Vendia remplit les brouillons sur Vinted à votre place. Vous relisez et cliquez « Publier ».",
      count: counts.ready,
      countLabel: counts.ready ? `${plural(counts.ready, "article(s)")} prêt(s) à envoyer` : `${plural(counts.onSale, "article(s)")} en vente`,
      href: "/publication",
      action: "Envoyer",
    },
  ];

  return (
    <section aria-label="Votre parcours" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-[550] tracking-[0.06em] text-subtle uppercase">Prochaine étape</span>
          <p className="m-0 max-w-[560px] text-sm text-muted">{next.why}</p>
        </div>
        <ButtonLink href={next.href} variant="primary" className="h-12! px-5! text-[15px]!">
          {next.label} →
        </ButtonLink>
      </div>

      <ol className="m-0 grid list-none gap-2.5 p-0 md:grid-cols-3">
        {steps.map((s) => {
          const current = s.href.split("?")[0] === next.href || (s.n === 1 && next.href === "/importer");
          return (
            <li key={s.n}>
              <Link
                href={s.href}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex h-full flex-col gap-2 rounded-lg border p-3.5 no-underline transition-colors hover:bg-sunken",
                  current ? "border-pin bg-pin-soft" : "border-line",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-[650]",
                      current ? "bg-pin text-white" : "bg-sunken text-muted",
                    )}
                  >
                    {s.n}
                  </span>
                  <span className="text-[15px] font-[650] text-ink">{s.title}</span>
                  <span className="ml-auto text-xs font-[550] text-pin-ink">{s.action} →</span>
                </span>
                <span className="text-[13px] leading-snug text-muted">{s.what}</span>
                <span className={cn("mt-auto text-[13px] font-[600] tabular-nums", s.count ? "text-ink" : "text-subtle")}>{s.countLabel}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Premier passage : rien dans Vendia. On explique en trois phrases, et un seul bouton. */
export function Bienvenue() {
  return (
    <section aria-label="Bienvenue" className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 md:p-8">
      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-[22px] font-[650] tracking-[-0.02em] md:text-[26px]">Bienvenue sur Vendia</h2>
        <p className="m-0 max-w-[620px] text-[15px] text-muted">
          Vendia sert à une chose : mettre vos vêtements en vente sur Vinted beaucoup plus vite. Vous prenez les photos, Vendia prépare les annonces, vous
          cliquez « Publier ».
        </p>
      </div>
      <ol className="m-0 grid list-none gap-3 p-0 md:grid-cols-3">
        {[
          ["Importez vos photos", "Toutes les photos d’une séance d’un coup. Vendia reconnaît chaque vêtement et crée un article par vêtement."],
          ["Vérifiez les articles", "Taille, marque, prix : l’IA lit les étiquettes, vous corrigez ce qui ne va pas."],
          ["Envoyez sur Vinted", "Vendia remplit les brouillons sur Vinted (il faut l’extension Chrome, installée une seule fois). Vous publiez."],
        ].map(([title, text], i) => (
          <li key={title} className="flex gap-3 rounded-lg bg-sunken p-3.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-pin text-sm font-[650] text-white">{i + 1}</span>
            <span className="flex flex-col gap-1">
              <span className="text-[15px] font-[650]">{title}</span>
              <span className="text-[13px] leading-snug text-muted">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <ButtonLink href="/importer" variant="primary" className="h-12! px-5! text-[15px]!">
          Commencer : importer mes photos →
        </ButtonLink>
        <Link href="/extension" className="text-sm text-muted">
          Installer l’extension Vinted d’abord
        </Link>
      </div>
    </section>
  );
}
