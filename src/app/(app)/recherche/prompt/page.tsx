import { Suspense } from "react";
import Link from "next/link";
import { CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { objetsEnCours } from "@/lib/sourcing/store";
import { ALaMain } from "../a-la-main";
import { EnvoiGemini } from "../envoi-gemini";
import { MonPrompt } from "./prompt";

export const metadata = { title: "Prompt Gemini" };

export default function PromptPage() {
  return (
    <>
      <PageHeader title="Prompt Gemini" description="Un seul prompt, le vôtre. Il part dans votre Gemini avec la photo de chaque objet pris, et l’image créée revient ici." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Contenu />
      </Suspense>
    </>
  );
}

async function Contenu() {
  const { objets, parametres } = await objetsEnCours();
  const avecPhoto = objets.filter((o) => o.photo);
  const attente = avecPhoto.filter((o) => !o.image);
  const rendus = avecPhoto.filter((o) => o.gemini.length);
  return (
    <>
      <MonPrompt depart={parametres.prompt} />

      <section>
        <CardTitle aside={attente.length ? `${attente.length} en attente` : undefined}>À envoyer</CardTitle>
        {attente.length ? (
          <div className="grid gap-5">
            <ul className="ds-vignettes">
              {attente.map((o) => (
                <li key={o.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.photo!} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  <span>{o.nom}</span>
                </li>
              ))}
            </ul>
            <EnvoiGemini objets={attente.map((o) => ({ id: o.id, nom: o.nom }))} prompt={parametres.prompt} />
          </div>
        ) : (
          <p className="ds-vide">
            Aucune photo à envoyer. Prenez des objets dans <Link href="/recherche">Objets à mettre en vente</Link>.
          </p>
        )}
      </section>

      {rendus.length ? (
        <section>
          <CardTitle aside="aperçu, jamais mis dans l’annonce">Images de Gemini</CardTitle>
          <ul className="ds-paires">
            {rendus.map((o) => (
              <li key={o.id}>
                <Link href={`/recherche/objet/${o.id}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.photo!} alt="Photo Temu" loading="lazy" referrerPolicy="no-referrer" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.gemini[0].url} alt="Image de Gemini" loading="lazy" />
                  <span>{o.nom}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {avecPhoto.length ? (
        <section id="a-la-main">
          <CardTitle>À la main</CardTitle>
          <p className="ds-note mb-4">Sur le téléphone, ou si l’envoi automatique ne passe pas : copiez, collez dans Gemini, puis rapportez l’image.</p>
          <div className="ds-plis">
            {[...attente, ...rendus].map((o) => (
              <details key={o.id}>
                <summary>{o.nom}</summary>
                <ALaMain objet={{ id: o.id, nom: o.nom }} prompt={parametres.prompt} />
              </details>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
