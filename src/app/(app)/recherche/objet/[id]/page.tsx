import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CardTitle } from "@/components/ui/card";
import { Chiffres } from "@/components/ui/chiffres";
import { Skeleton } from "@/components/ui/empty-state";
import { maintenant } from "@/lib/maintenant";
import { formatCents, formatCentsInput } from "@/lib/money";
import { readCaptures, readGemini } from "@/lib/sourcing/listing";
import { ETAPES, etapeDe, gesteDe } from "@/lib/sourcing/objets";
import { dossierDe, objetsEnCours, STOCK_NOT_READY } from "@/lib/sourcing/store";
import { STATE_LABEL } from "@/lib/stock/evaluate";
import { ago } from "@/lib/text/ago";
import { plural } from "@/lib/text/plural";
import { ALaMain } from "../../a-la-main";
import { EnvoiGemini } from "../../envoi-gemini";
import { LancerEtude } from "../../etude";
import { ChangerChoix, Commande, Compteur, Effacer, Prochain, PrixPaye, RetirerImage } from "../../gestes";
import { RelevePrix, VoirPrix } from "../../prix-vinted";
import { VosPhotos } from "../../vos-photos";
import { Dossier } from "./dossier";

export const metadata = { title: "Objet" };
const prix = (c: number) => formatCents(c, { round: true });

export default function ObjetPage({ params }: PageProps<"/recherche/objet/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Fiche params={params} />
    </Suspense>
  );
}

async function Fiche({ params }: { params: PageProps<"/recherche/objet/[id]">["params"] }) {
  const { id } = await params;
  const now = await maintenant();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { objets, lignes, parametres, dressing } = await objetsEnCours(id);
  const [o, ligne] = [objets[0], lignes[0]];
  if (!o || !ligne) notFound();

  const pris = o.statut === "garde" || o.statut === "achete";
  const etape = etapeDe(o);
  const e = o.exemplaire;
  const etude = dossierDe(ligne, parametres);
  const vu = ago(o.stock.verifieLe, now);
  const aRefaire = (e?.photos ?? []).flatMap((p, i) => (p.fond === "a_refaire" ? [{ id: p.id, nom: `Photo ${i + 1}`, source: "photo" as const }] : []));

  // Avant de le prendre, c'est l'avis qui aide à décider : il est en haut. Ensuite, il passe en bas de page.
  const avis = (
    <section>
      <CardTitle>L’avis de l’équipe</CardTitle>
      <div className="grid gap-5">
        {etude ? <Dossier dossier={etude.dossier} jugement={etude.jugement} /> : <p className="ds-note">Sourceur, analyste prix, contrôleur et contre-expert cherchent les vrais prix en France, avec un lien pour chaque chiffre.</p>}
        <LancerEtude id={o.id} dejaFaite={!!etude} />
      </div>
    </section>
  );

  return (
    <>
      <RelevePrix />
      <article className="ds-fiche">
        <div className="ds-images">
          {o.photo ? (
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={o.photo} alt={o.nom} referrerPolicy="no-referrer" />
              <figcaption>Photo Temu</figcaption>
            </figure>
          ) : null}
          {o.gemini.map((g) => (
            <figure key={g.path}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.url} alt="Image de Gemini" />
              <figcaption>
                Aperçu Gemini <RetirerImage id={o.id} path={g.path} />
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="ds-corps">
          <p className="ds-retour">
            <Link href={pris ? "/recherche/mise-en-vente" : "/recherche"}>{pris ? "Mise en vente" : "Objets à mettre en vente"}</Link>
          </p>
          <h1>{e?.titre ?? o.nom}</h1>
          <Chiffres
            liste={[
              { nom: "Vous revient à", valeur: o.cout ? prix(o.cout.totalCents) : "—", note: ligne.bought_price_cents != null ? "prix payé" : o.cout?.importCents ? `Temu ${prix(o.cout.prixCents)}, douane ${prix(o.cout.importCents)}` : "estimé" },
              {
                nom: "Se revend vers",
                valeur: o.vente ? prix(o.vente.cents) : "—",
                note: o.vente ? o.vente.source === "vinted" ? "prix lus sur Vinted" : "estimation" : <VoirPrix mots={o.recherche ?? o.nom}>Regarder sur Vinted</VoirPrix>,
              },
              ...(o.resteCents != null ? [{ nom: o.resteCents > 0 ? "Il vous reste" : "À perte de", valeur: prix(Math.abs(o.resteCents)), note: "par vente" }] : []),
              ...(pris ? [{ nom: "Chez vous", valeur: o.enMain, note: o.commandes ? `${o.commandes} en route` : undefined }] : []),
            ]}
          />
          {o.interdit ? (
            <p className="ds-interdit">{o.raison ?? "Interdit sur Vinted."}</p>
          ) : pris ? (
            <div className="ds-maintenant" data-etape={etape}>
              <h2>{ETAPES[etape]}</h2>
              {e && etape === "vinted" ? (
                <p className="ds-note">
                  {[e.prixCents != null ? prix(e.prixCents) : null, plural(e.photos.length, "photo(s)")].filter(Boolean).join(", ")}, titre et description écrits. <Link href={`/articles/${e.code}`}>Relire l’annonce</Link>
                </p>
              ) : null}
              <Prochain g={gesteDe(o, dressing)} />
            </div>
          ) : null}
          <div className="ds-boutons">
            {pris || o.interdit ? null : (
              <ChangerChoix id={o.id} statut="garde" bouton>
                Je le prends
              </ChangerChoix>
            )}
            {o.lien ? (
              <a href={o.lien} target="_blank" rel="noreferrer" className="rv-lien">
                Voir sur Temu
              </a>
            ) : null}
          </div>
          {pris ? null : <div className="mt-4">{avis}</div>}
        </div>
      </article>

      {pris && !o.interdit ? (
        <section id="photos">
          <CardTitle aside={e ? <Link href={`/articles/${e.code}`}>Ouvrir l’annonce</Link> : undefined}>Vos photos</CardTitle>
          {e?.photos.length ? (
            <ul className="ds-vignettes mb-5">
              {e.photos.map((p, i) => (
                <li key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.url ? <img src={p.url} alt={`Votre photo ${i + 1}`} loading="lazy" /> : null}
                  {p.fond === "a_refaire" ? null : <span>{p.fond === "refait" ? "Fond refait" : "Gardée telle quelle"}</span>}
                </li>
              ))}
            </ul>
          ) : null}
          <VosPhotos id={o.id} itemId={e?.id ?? null} photos={e?.photos.length ?? 0} suivant={o.dejaVendus > 0} refusees={[...readCaptures(ligne.captures), ...readGemini(ligne.captures)].map((c) => c.sha)} />
          {e?.photos.length ? (
            <div className="mt-5 grid gap-2">
              <EnvoiGemini objets={aRefaire} prompt={parametres.prompt} libelle="Refaire le fond avec Gemini" geste="Refaire le fond avec Gemini" variante="secondary" aLaMain={null} pour={e.photos.map((p) => p.id)} />
              {aRefaire.length ? (
                <>
                  <p className="ds-note">Vos photos, votre prompt. Vendia garde l’image seulement si l’objet est resté le même, et votre original n’est jamais perdu.</p>
                  <details>
                    <summary className="rv-lien">Le faire à la main</summary>
                    {aRefaire.map((p) => (
                      <div key={p.id}>
                        <h3 className="m-0 mt-4 text-base font-bold">{p.nom}</h3>
                        <ALaMain objet={p} prompt={parametres.prompt} />
                      </div>
                    ))}
                  </details>
                </>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {pris ? (
        <section id="stock">
          <CardTitle aside={<Link href={`/recherche/stock#p-${o.id}`}>Choisir la taille suivie</Link>}>Stock et commandes</CardTitle>
          {parametres.pret ? null : <p className="ds-averifier mb-4">{STOCK_NOT_READY}</p>}
          <div className="ds-stock">
            <div>
              <h3>Chez vous</h3>
              <Compteur id={o.id} nombre={o.enMain} />
            </div>
            <div>
              <h3>Prix d’achat</h3>
              <PrixPaye id={o.id} paye={formatCentsInput(ligne.bought_price_cents) ?? ""} estime={o.cout ? `estimé ${formatCentsInput(o.cout.totalCents)}` : ""} />
            </div>
            <div>
              <h3>Sur Temu</h3>
              <p className="ds-temu" data-etat={o.stock.etat}>
                {STATE_LABEL[o.stock.etat]}
                {o.stock.choix ? `, ${o.stock.choix}` : ""}
                {vu ? `, vérifié ${vu}` : ""}
                {o.stock.suivi ? "" : ". Plus surveillé"}
              </p>
            </div>
          </div>
          {etape === "recommander" || etape === "fini" ? null : (
            <details className="mt-5" open={!!o.vendu}>
              <summary className="rv-lien">{o.vendu ? "Un exemplaire vendu, à recommander" : "J’en commande"}</summary>
              <div className="mt-4">
                <Commande id={o.id} lien={o.lien} enPlus={!o.vendu} />
              </div>
            </details>
          )}
        </section>
      ) : null}

      {pris && o.photo ? (
        <section>
          <CardTitle aside="aperçu, jamais mis dans l’annonce">Image de Gemini</CardTitle>
          <div className="grid gap-4">
            <EnvoiGemini objets={[{ id: o.id, nom: o.nom }]} prompt={parametres.prompt} libelle={o.image ? "En demander une autre" : "Envoyer la photo Temu à Gemini"} variante="secondary" aLaMain={null} pour={[o.id]} />
            <details>
              <summary className="rv-lien">Le faire à la main</summary>
              <ALaMain objet={{ id: o.id, nom: o.nom }} prompt={parametres.prompt} />
            </details>
          </div>
        </section>
      ) : null}

      {pris ? avis : null}

      <div className="ds-apart">
        {pris ? (
          <ChangerChoix id={o.id} statut="ecarte">
            Ne plus le vendre
          </ChangerChoix>
        ) : null}
        <Effacer id={o.id} />
        <Link href={pris ? "/recherche/mise-en-vente" : "/recherche"} className="rv-lien">
          {pris ? "Retour à la mise en vente" : "Retour aux objets"}
        </Link>
      </div>
    </>
  );
}
