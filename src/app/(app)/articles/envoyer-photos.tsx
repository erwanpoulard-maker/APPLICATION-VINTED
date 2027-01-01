"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Vignette } from "@/components/revers/photo";
import { Button } from "@/components/ui/button";
import { Trait } from "@/components/ui/icons";
import { dire } from "@/components/ui/toast";
import { chercherArticles } from "@/lib/domain/chercher";
import { designer, direNumero } from "@/lib/domain/numero";
import { plural } from "@/lib/text/plural";
import { articlesPourEnvoi, envoyerPhotos, type Destinataire, type EnvoiFait } from "./envoi-actions";

const COUPE: EnvoiFait = { error: "Connexion perdue : rien n’a bougé. Réessayez." };
/** Au-delà, on tape un numéro ou un mot. */
const MONTRES = 40;

/** Une fenêtre, deux gestes : cocher les photos, toucher l'article où elles vont. */
export function EnvoyerPhotos({
  itemId,
  photos,
  cochee,
  fermer,
  fait,
}: {
  itemId: string;
  photos: { id: string; thumbUrl: string | null }[];
  /** La photo qu'on regardait : déjà cochée. */
  cochee?: string;
  fermer: () => void;
  /** Après l'envoi, et après « Annuler ». */
  fait?: () => void;
}) {
  const boite = useRef<HTMLDialogElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const [coches, setCoches] = useState<ReadonlySet<string>>(() => new Set(cochee ? [cochee] : photos.length === 1 ? [photos[0].id] : []));
  const [articles, setArticles] = useState<Destinataire[] | null>(null);
  const [mot, setMot] = useState("");
  const [vers, setVers] = useState<Destinataire | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, start] = useTransition();

  useEffect(() => {
    boite.current?.showModal();
    // Sur téléphone, le clavier cacherait les photos à cocher.
    if (matchMedia("(pointer: fine)").matches) champ.current?.focus();
  }, []);
  useEffect(() => {
    let parti = false;
    articlesPourEnvoi(itemId).then(
      (a) => !parti && setArticles(a),
      () => !parti && setErreur("Vos articles ne se sont pas chargés. Fermez, puis réessayez."),
    );
    return () => {
      parti = true;
    };
  }, [itemId]);

  const partent = photos.filter((p) => coches.has(p.id)).map((p) => p.id);
  const trouves = chercherArticles(articles ?? [], mot);
  // L'article choisi reste en vue, même si la recherche change.
  const liste = [...(vers && !trouves.slice(0, MONTRES).includes(vers) ? [vers] : []), ...trouves.slice(0, MONTRES)];
  const toutes = photos.length > 1 && partent.length === photos.length;

  const cocher = (id: string) =>
    setCoches((c) => {
      const suite = new Set(c);
      if (!suite.delete(id)) suite.add(id);
      return suite;
    });

  const envoyer = () => {
    if (!vers || !partent.length) return;
    start(async () => {
      setErreur(null);
      const r = await envoyerPhotos(itemId, vers.id, partent).catch(() => COUPE);
      if (r.error || !r.parties) return setErreur(r.error ?? COUPE.error!);
      const { parties, avant } = r;
      // La fenêtre peut déjà avoir disparu avec la dernière photo : on la ferme aussi pour la page.
      boite.current?.close();
      fermer();
      fait?.();
      dire(`${plural(parties.length, "photo(s) envoyée(s)")} vers ${designer(vers)}.`, () => {
        void envoyerPhotos(vers.id, itemId, parties, avant)
          .catch(() => COUPE)
          .then((x) => (x.error ? dire(x.error) : fait?.()));
      });
    });
  };

  return (
    <dialog ref={boite} className="rv-envoi" aria-label="Envoyer des photos vers un autre article" onClose={fermer} onClick={(e) => e.target === e.currentTarget && boite.current?.close()}>
      <header>
        <h2>Envoyer vers un autre article</h2>
        <button type="button" onClick={() => boite.current?.close()} aria-label="Fermer">
          <Trait name="fermer" />
        </button>
      </header>

      <div>
        <div className="rv-envoi-quoi">
          <h3>Quelles photos ?</h3>
          {photos.length > 1 ? (
            <button type="button" className="rv-lien" onClick={() => setCoches(toutes ? new Set() : new Set(photos.map((p) => p.id)))}>
              {toutes ? "Tout décocher" : "Tout cocher"}
            </button>
          ) : null}
        </div>
        <ul className="rv-envoi-photos">
          {photos.map((p, i) => (
            <li key={p.id}>
              <label data-choisie={coches.has(p.id) || undefined}>
                <Vignette src={p.thumbUrl} />
                <input type="checkbox" checked={coches.has(p.id)} onChange={() => cocher(p.id)} aria-label={`Envoyer la photo ${i + 1}`} />
              </label>
            </li>
          ))}
        </ul>

        <h3>Vers quel article ?</h3>
        <div className="rv-envoi-champ">
          <input
            ref={champ}
            className="rv-nu"
            type="search"
            value={mot}
            onChange={(e) => setMot(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (!trouves.length) return;
              setVers(trouves[0]);
              requestAnimationFrame(() => bouton.current?.focus());
            }}
            placeholder="Numéro, marque ou titre"
            aria-label="Chercher l’article"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="search"
          />
        </div>
        <ul className="rv-envoi-articles">
          {liste.map((a) => (
            <li key={a.id}>
              <label data-choisie={vers?.id === a.id || undefined}>
                <input type="radio" name="vers" checked={vers?.id === a.id} onChange={() => setVers(a)} />
                <Vignette src={a.mini} />
                <span>
                  <b>{direNumero(a.numero)}</b>
                  {a.titre}
                </span>
                <small>{a.etat}</small>
              </label>
            </li>
          ))}
        </ul>
        {articles === null ? (
          erreur ? null : <p className="rv-envoi-mot">Chargement de vos articles</p>
        ) : !trouves.length ? (
          <p className="rv-envoi-mot">{mot.trim() ? "Aucun article ne correspond." : "Vous n’avez pas encore d’autre article."}</p>
        ) : trouves.length > MONTRES ? (
          <p className="rv-envoi-mot">Tapez un numéro ou un mot pour trouver les autres.</p>
        ) : null}
      </div>

      <footer>
        <Button ref={bouton} variant="primary" disabled={!vers || !partent.length || enCours} onClick={envoyer}>
          {enCours ? "Un instant" : !partent.length ? "Cochez une photo" : !vers ? "Choisissez l’article" : `Envoyer ${plural(partent.length, "photo(s)")} vers ${designer(vers)}`}
        </Button>
        {erreur ? (
          <p role="alert" className="text-danger">
            {erreur}
          </p>
        ) : partent.length && partent.length === photos.length ? (
          <p>Cet article n’aura plus de photo.</p>
        ) : null}
      </footer>
    </dialog>
  );
}
