import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { AllShopsMoney } from "@/components/shops/all-shops-money";
import { CountUp } from "@/components/ui/count-up";
import { ButtonLink } from "@/components/ui/button";
import { ChampMontant } from "@/components/revers/montant";
import { EmptyState } from "@/components/ui/empty-state";
import { DetourageAuto } from "@/components/revers/detourage-auto";
import { listSales } from "@/lib/data/books";
import { listItems } from "@/lib/data/queries";
import { beneficeNet } from "@/lib/domain/benefice";
import { DAC7, dac7Progress, dayKey, monthKey, totalsByMonth } from "@/lib/domain/books";
import { currentMonth, monthName } from "@/lib/advice/seasons";
import { formatCents } from "@/lib/money";
import { pieceDe } from "@/lib/revers/piece";
import { plural } from "@/lib/text/plural";
import { Valeur } from "./valeur";

export const metadata = { title: "Argent" };

const jour = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });

export default function ArgentPage() {
  return (
    <Suspense fallback={<div className="rv-valeur rv-plein bg-placeholder!" aria-hidden="true" />}>
      <Argent />
    </Suspense>
  );
}

async function Argent() {
  const auj = dayKey(await heure());
  const [annee, mois] = [auj.slice(0, 4), auj.slice(0, 7)];
  const [rows, ventesAnnee] = await Promise.all([listItems(), listSales(Number(annee))]);
  if (!rows) return <EmptyState title="Base de données non branchée" />;
  const pieces = rows.map(pieceDe);
  const lignes = (ventesAnnee?.rows ?? []).map((r, i) => ({ ...r, id: ventesAnnee!.itemIds[i], net: beneficeNet({ ...r, saleCents: r.amountCents }) }));
  const ventes = lignes.filter((r) => monthKey(r.soldAt) === mois);
  const an = dac7Progress(lignes);
  const beneficeAn = lignes.reduce((s, r) => s + (r.net ?? 0), 0);
  // Les ventes sans prix d'achat d'abord : c'est la seule chose à compléter.
  const montrees = [...ventes.filter((v) => v.net == null), ...ventes.filter((v) => v.net != null)].slice(0, 60);
  const total = totalsByMonth(ventes)[0];
  const nomMois = monthName(currentMonth());
  const encaisse = new Map(ventes.map((v) => [v.code, v.amountCents]));

  const vitrine = pieces.filter((p) => p.etape === "vente");
  const stock = pieces.filter((p) => p.etape !== "vendu");
  const sansAchat = stock.filter((p) => p.achat == null).length;
  const cases = [
    ...vitrine.filter((p) => p.prix).map((p) => ({ ...p, valeur: p.prix!, vendu: false })),
    ...pieces.filter((p) => p.etape === "vendu" && encaisse.get(p.code)).map((p) => ({ ...p, valeur: encaisse.get(p.code)!, vendu: true })),
  ]
    .sort((a, b) => b.valeur - a.valeur)
    .slice(0, 60)
    .map(({ code, titre, champ, img, aDetourer, valeur, vendu }) => ({ code, titre, champ, img, aDetourer, valeur, vendu }));
  const de = /^[aeiouyàâéèêîôû]/i.test(nomMois) ? "d’" : "de ";

  return (
    <>
      <div className="rv-sous rv-plein">
        <h1 className="rv-num">
          <small>Encaissé en {nomMois}</small>
          <span>
            <CountUp value={formatCents(total?.revenue ?? 0, { round: true })} />
          </span>
        </h1>
        <dl>
          <div>
            <dt>Il vous reste</dt>
            <dd className="rv-num">{formatCents(total?.profit ?? 0, { round: true })}</dd>
            {total ? <dd className="rv-note">achats et frais retirés</dd> : null}
            {total?.missingPurchase ? <dd className="rv-note">sans {plural(total.missingPurchase, "vente(s)")} au prix d’achat inconnu</dd> : null}
          </div>
          <div>
            <dt>En vitrine</dt>
            <dd className="rv-num">{formatCents(vitrine.reduce((s, p) => s + (p.prix ?? 0), 0), { round: true })}</dd>
          </div>
          <div>
            <dt>Achats en stock</dt>
            <dd className="rv-num">{formatCents(stock.reduce((s, p) => s + (p.achat ?? 0), 0), { round: true })}</dd>
            {sansAchat ? <dd className="rv-note">{plural(sansAchat, "article(s)")} sans prix d’achat</dd> : null}
          </div>
        </dl>
      </div>

      {cases.length ? (
        <Valeur pieces={cases} />
      ) : (
        <div className="rv-plein">
          <EmptyState title="Rien en vitrine pour l’instant" action={<ButtonLink href="/publication" variant="primary">Préparer les annonces</ButtonLink>}>
            Dès qu’un article est en vente, il prend ici la place de son prix.
          </EmptyState>
        </div>
      )}

      <section className="rv-ventes rv-plein">
        {ventes.length ? (
          <>
            {total ? (
              <>
                <h2>Le compte {de}{nomMois}</h2>
                <dl className="rv-soustraction">
                  <Ligne nom="Encaissé" cents={total.revenue} />
                  {total.missingPurchase ? <Ligne nom="Ventes au prix d’achat inconnu" note="mises de côté" cents={-total.missingRevenue} /> : null}
                  <Ligne nom="Achat de ces articles" cents={-total.purchases} />
                  <Ligne nom="Frais" note="emballage, mise en avant" cents={-total.fees} />
                  {total.shipping ? <Ligne nom="Envois payés par vous" cents={-total.shipping} /> : null}
                  <div className="rv-reste">
                    <dt>
                      {total.profit < 0 ? "Vous perdez" : "Il vous reste"} <small>avant impôts et cotisations</small>
                    </dt>
                    <dd className="rv-num" data-perte={total.profit < 0 || undefined}>
                      {formatCents(Math.abs(total.profit), { round: true })}
                    </dd>
                  </div>
                </dl>
              </>
            ) : null}
            <h2 className="mt-12!">
              {plural(ventes.length, "vente(s)")} en {nomMois}
            </h2>
            <ul className="rv-nets">
              {montrees.map((v) => (
                <li key={v.id}>
                  <Link href={`/articles/${v.code}`}>{v.title ?? v.code}</Link>
                  <span className="rv-quand">{jour.format(new Date(v.soldAt))}</span>
                  <span className="rv-num rv-vendua">vendu {formatCents(v.amountCents, { round: true })}</span>
                  {v.net == null ? (
                    <span className="rv-acheter">
                      Acheté <ChampMontant itemId={v.id} champ="achat" cents={null} label={`Prix d’achat de ${v.title ?? v.code}`} />
                    </span>
                  ) : (
                    <b className="rv-num" data-perte={v.net < 0 || undefined}>
                      {v.net > 0 ? "+" : ""}
                      {formatCents(v.net, { round: true })}
                    </b>
                  )}
                </li>
              ))}
            </ul>
            {ventes.length > montrees.length ? <p>Les autres ventes du mois sont dans le livre des recettes.</p> : null}
          </>
        ) : (
          <>
            <h2>Chaque article occupe la place de son prix</h2>
            <p>Une fois vendu, il passe au noir et sa somme rejoint le total du mois. Quand une vente tombe, ouvrez l’article et touchez « C’est vendu ».</p>
          </>
        )}
        {an.count ? (
          <p className="rv-seuil">
            En {annee} : <b>{plural(an.count, "vente(s)")}</b> sur {DAC7.sales} et <b>{formatCents(an.amount, { round: true })}</b> encaissés sur {formatCents(DAC7.amountCents, { round: true })}, pour{" "}
            <b>{formatCents(beneficeAn, { round: true })}</b> de bénéfice.{" "}
            {an.reached
              ? "Un des deux seuils est atteint : Vinted transmet vos ventes de l’année aux impôts."
              : "Au premier des deux seuils atteint, Vinted transmet vos ventes de l’année aux impôts."}{" "}
            C’est une information, pas un conseil fiscal.
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-x-7 gap-y-3">
          <Link href="/recettes" className="rv-lien">
            Le livre des recettes, prêt pour Excel
          </Link>
          <Link href="/performance" className="rv-lien">
            Ce qui se vend le mieux
          </Link>
        </div>
      </section>
      <AllShopsMoney period={`en ${nomMois}`} from={`${mois}-01T00:00:00+01:00`} />
      <DetourageAuto photos={vitrine.map((p) => p.aDetourer)} />
    </>
  );
}

function Ligne({ nom, note, cents }: { nom: string; note?: string; cents: number }) {
  return (
    <div>
      <dt>
        {nom} {note ? <small>{note}</small> : null}
      </dt>
      <dd className="rv-num">{formatCents(cents || 0, { round: true })}</dd>
    </div>
  );
}

/** L'heure de la visite (la page est rendue à chaque passage). */
async function heure(): Promise<number> {
  await connection();
  return Date.now();
}
