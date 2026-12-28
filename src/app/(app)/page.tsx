import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { Bienvenue } from "@/components/home/bienvenue";
import { DerniereSeance } from "@/components/home/derniere-seance";
import { ShopsOverview } from "@/components/home/shops-overview";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Defile } from "@/components/revers/defile";
import { DetourageAuto } from "@/components/revers/detourage-auto";
import { Ouverture } from "@/components/revers/ouverture";
import { currentMonth, monthName, monthPlan, seasonGroupFor } from "@/lib/advice/seasons";
import { getDashboardStats, listItems } from "@/lib/data/queries";
import { getPublishingSummary } from "@/lib/data/publishing";
import { jourCourant, parJour } from "@/lib/revers/jours";
import { pieceDe, type Piece } from "@/lib/revers/piece";
import { teinte, type Champ } from "@/lib/revers/champs";
import { formatCents } from "@/lib/money";
import { plural } from "@/lib/text/plural";

export const metadata = { title: "Accueil" };

export default function HomePage() {
  return (
    <>
      <h1 className="sr-only">Accueil</h1>
      <Suspense fallback={<div className="rv-accueil rv-plein bg-placeholder" aria-hidden="true"><div className="rv-defile bg-placeholder!" /></div>}>
        <Home />
      </Suspense>
    </>
  );
}

async function Home() {
  const [rows, stats, pub] = await Promise.all([listItems(), getDashboardStats(), getPublishingSummary()]);
  const pieces = (rows ?? []).map(pieceDe);
  const photosToSort = stats?.photosToSort ?? 0;

  // Premier passage : rien dans Vendia. Une seule chose à montrer, par où commencer.
  if (!pieces.some((p) => p.etape !== "vendu"))
    return (
      <>
        <Bienvenue photosToSort={photosToSort} />
        <Shops />
      </>
    );

  // La dernière séance d'abord : c'est sur elle qu'on travaille.
  const jours = parJour(pieces.filter((p) => p.etape !== "vendu"));
  const enVente = pieces.filter((p) => p.etape === "vente");
  // Un article proposé par le cycle de vie ET par le rappel ne compte qu'une fois.
  const aRevoir = new Set([...pub.lifecycleItemIds, ...(stats?.dueReminderItemIds ?? [])]);
  const month = currentMonth();
  // On met en avant la famille de saison la mieux représentée dans le stock : le nombre annoncé est le sien.
  const parFamille = monthPlan(month).publish.map((g) => ({
    g,
    miens: pieces.filter((p) => p.etape !== "vendu" && g.key === seasonGroupFor({ category: p.categorie, title: p.titre })?.key),
  }));
  const { g: vedette, miens: deSaison } = parFamille.reduce((a, b) => (b.miens.length > a.miens.length ? b : a));
  const autres = parFamille.filter((f) => f.g !== vedette).map((f) => f.g.label.toLowerCase());
  const revoir = pieces.filter((p) => aRevoir.has(p.id));
  const prets = pieces.filter((p) => p.etape === "pret");

  const blocs: ReactNode[] = [];
  if (photosToSort)
    blocs.push(
      <Bloc key="photos" champ="rose" titre={`${plural(photosToSort, "photo(s)")} à trier`} texte="Elles n’ont pas encore trouvé leur article.">
        <ButtonLink href="/regroupement" variant="primary" className="rv-noir">
          Les trier
        </ButtonLink>
      </Bloc>,
    );
  if (aRevoir.size)
    blocs.push(
      <Bloc
        key="revoir"
        champ="jaune"
        titre={`${plural(aRevoir.size, "annonce(s)")} à réexaminer`}
        texte={pub.lifecycle ? "En ligne depuis un moment. C’est le moment de revoir leur prix ou de les republier." : "Un rappel est arrivé à son jour."}
        deco={revoir.slice(0, 1)}
      >
        <ButtonLink href="/rappels" variant="primary" className="rv-noir">
          Les revoir
        </ButtonLink>
      </Bloc>,
    );
  else if (prets.length)
    blocs.push(
      <Bloc key="publier" champ="jaune" titre={`${plural(prets.length, "article(s) prêt(s)")}`} texte="Vous les publiez quand vous voulez. Vendia remplit Vinted, vous relisez et vous validez." deco={prets.slice(0, 1)}>
        <ButtonLink href="/publication" variant="primary" className="rv-noir">
          Choisir lesquels publier
        </ButtonLink>
      </Bloc>,
    );
  blocs.push(
    <Bloc
      key="saison"
      champ="klein"
      titre={`En ${monthName(month)}, ${vedette.label.toLowerCase()}`}
      texte={
        deSaison.length
          ? `Ça se vend très bien en ce moment, et vous en avez ${deSaison.length}. ${autres.length ? `Aussi : ${autres.slice(0, 2).join(", ")}.` : ""}`
          : `C’est ce qui se vend le mieux en ce moment. Vous n’en avez pas encore en stock.`
      }
      deco={deSaison.filter((p) => !revoir.slice(0, 1).includes(p)).slice(0, 2)}
    >
      <ButtonLink href="/saisons" className="rv-b">
        Voir la saison
      </ButtonLink>
    </Bloc>,
  );

  return (
    <>
      <Ouverture images={pieces.filter((p) => !p.aDetourer && p.img && /jean|pantalon/i.test(`${p.categorie} ${p.titre}`)).map((p) => p.img!)} />
      <div className="rv-accueil rv-plein">
        <Defile pieces={jours.flatMap((j) => j.pieces)} />
        <DerniereSeance {...jours[0]} aujourdhui={jourCourant()} />
      </div>
      <div className="rv-suite rv-plein">
        <span>
          <b>{formatCents(enVente.reduce((s, p) => s + (p.prix ?? 0), 0), { round: true })}</b> en vitrine
        </span>
        <span>
          <b>{formatCents(stats?.revenueThisMonthCents ?? 0, { round: true })}</b> gagnés ce mois
        </span>
        <span>
          <b>{enVente.length}</b> {enVente.length > 1 ? "annonces" : "annonce"} en ligne
        </span>
        <Link href="/argent" className="rv-lien">
          Voir l’argent
        </Link>
      </div>
      <Shops />
      <div className={cn("rv-rangees rv-plein", blocs.length === 1 && "rv-une", blocs.length === 3 && "rv-trois")}>{blocs}</div>
      <DetourageAuto photos={pieces.map((p) => p.aDetourer)} />
    </>
  );
}

function Shops() {
  return (
    <Suspense fallback={null}>
      <ShopsOverview />
    </Suspense>
  );
}

function Bloc({ champ, titre, texte, deco = [], children }: { champ: Champ; titre: string; texte: string; deco?: Piece[]; children: ReactNode }) {
  return (
    <section className="rv-bloc" style={teinte(champ)}>
      <h2>{titre}</h2>
      <p>{texte}</p>
      <div className="rv-act">{children}</div>
      {deco.map((p, i) =>
        p.img ? (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
          <img key={p.code} className="rv-deco" src={p.img} alt="" data-i={i} />
        ) : null,
      )}
    </section>
  );
}
