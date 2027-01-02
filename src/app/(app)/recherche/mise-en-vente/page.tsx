import { Suspense } from "react";
import Link from "next/link";
import { CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { maintenant } from "@/lib/maintenant";
import { formatCents } from "@/lib/money";
import { etapeDe, gesteDe, ORDRE, type EnCours, type Etape } from "@/lib/sourcing/objets";
import { objetsEnCours, STOCK_NOT_READY } from "@/lib/sourcing/store";
import { STATE_LABEL } from "@/lib/stock/evaluate";
import { ago } from "@/lib/text/ago";
import { EnvoiGemini } from "../envoi-gemini";
import { Prochain } from "../gestes";

export const metadata = { title: "Mise en vente" };

export default function MiseEnVentePage() {
  return (
    <>
      <PageHeader title="Mise en vente" description="Chaque objet pris, et la seule chose à faire pour lui maintenant." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Contenu />
      </Suspense>
    </>
  );
}

const GROUPES: { titre: string; note?: string; etapes: Etape[] }[] = [
  { titre: "À retirer de Vinted", note: "Temu n’en a plus. Retirez l’annonce et gardez l’objet, ou laissez-la.", etapes: ["retirer"] },
  { titre: "À recommander", note: "Vendus. Recommandez-les pour garder du stock.", etapes: ["recommander"] },
  { titre: "À préparer", etapes: ["vinted", "completer", "photos"] },
  { titre: "En route", etapes: ["attendre"] },
  { titre: "En vente sur Vinted", etapes: ["en_ligne"] },
  { titre: "Terminés", etapes: ["fini"] },
];

function Rang({ o, dressing, now }: { o: EnCours; dressing: string | null; now: number }) {
  const e = o.exemplaire;
  const mienne = e?.photos[0]?.url;
  const image = mienne ?? o.gemini[0]?.url ?? o.photo;
  const vu = ago(o.stock.verifieLe, now);
  const stock = [`${o.enMain} chez vous`, o.commandes ? `${o.commandes} en route` : null].filter(Boolean).join(", ");
  return (
    <li className="ds-rang">
      <Link href={`/recherche/objet/${o.id}`} className="ds-photo" aria-hidden="true" tabIndex={-1}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}
        {mienne ? null : <b>aperçu</b>}
      </Link>
      <div className="ds-quoi">
        <h3>
          <Link href={`/recherche/objet/${o.id}`}>{e?.titre ?? o.nom}</Link>
        </h3>
        <p>
          {stock}
          {o.cout ? `, vous revient à ${formatCents(o.cout.totalCents, { round: true })}` : ""}
          {e?.prixCents ? `, affiché ${formatCents(e.prixCents, { round: true })}` : ""}
        </p>
        <p className="ds-temu" data-etat={o.stock.etat}>
          Temu : {o.stock.suivi ? (vu ? `${STATE_LABEL[o.stock.etat].toLowerCase()}, vérifié ${vu}` : "pas encore vérifié") : "plus surveillé"}
          {o.vendu && etapeDe(o) !== "recommander" ? (
            <>
              . <Link href={`/recherche/objet/${o.id}#stock`}>Un vendu, à recommander</Link>
            </>
          ) : null}
        </p>
      </div>
      <div className="ds-suite">
        <Prochain g={gesteDe(o, dressing)} />
      </div>
    </li>
  );
}

async function Contenu() {
  const now = await maintenant();
  const { objets, parametres, dressing } = await objetsEnCours();
  if (!objets.length)
    return (
      <p className="ds-vide">
        Rien à vendre pour l’instant. Dans <Link href="/recherche">Objets à mettre en vente</Link>, touchez « Je le prends » : l’objet arrive ici.
      </p>
    );
  const parEtape = Map.groupBy([...objets].sort((a, b) => ORDRE.indexOf(etapeDe(a)) - ORDRE.indexOf(etapeDe(b))), etapeDe);
  const aEnvoyer = objets.filter((o) => !o.image && o.photo && etapeDe(o) !== "fini");
  return (
    <>
      {parametres.pret ? null : <p className="ds-averifier">{STOCK_NOT_READY} En attendant, le stock, les commandes et les rappels ne s’enregistrent pas.</p>}
      {aEnvoyer.length ? (
        <div className="ds-suivi">
          <p>
            {aEnvoyer.length > 1 ? `${aEnvoyer.length} photos Temu attendent` : "Une photo Temu attend"} votre Gemini.
          </p>
          <EnvoiGemini objets={aEnvoyer.map((o) => ({ id: o.id, nom: o.nom }))} prompt={parametres.prompt} variante="secondary" />
        </div>
      ) : null}
      {GROUPES.map((g) => {
        const liste = g.etapes.flatMap((e) => parEtape.get(e) ?? []);
        if (!liste.length) return null;
        const rangs = (
          <ul className="ds-rangs">
            {liste.map((o) => (
              <Rang key={o.id} o={o} dressing={dressing} now={now} />
            ))}
          </ul>
        );
        return g.titre === "Terminés" ? (
          <details key={g.titre}>
            <summary className="rv-lien">Terminés ({liste.length})</summary>
            {rangs}
          </details>
        ) : (
          <section key={g.titre}>
            <CardTitle aside={liste.length}>{g.titre}</CardTitle>
            {g.note ? <p className="ds-note mb-2">{g.note}</p> : null}
            {rangs}
          </section>
        );
      })}
    </>
  );
}
