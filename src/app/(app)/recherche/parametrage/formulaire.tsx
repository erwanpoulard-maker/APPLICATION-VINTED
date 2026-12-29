"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { saveParametres, type EtatParametres } from "../actions";

export interface Valeurs {
  criteres: string;
  offre: number;
  port: string;
  douane: string;
  mini: string;
  frais: string;
  heures: number;
  alerteArret: boolean;
  eveil: boolean;
}

const FREQUENCES: [number, string][] = [
  [1, "Toutes les heures"],
  [2, "Toutes les 2 heures"],
  [3, "Toutes les 3 heures"],
  [6, "Toutes les 6 heures"],
  [12, "Deux fois par jour"],
  [24, "Une fois par jour"],
];

export function Formulaire({ v, source }: { v: Valeurs; source: string }) {
  const [etat, action, pending] = useActionState<EtatParametres, FormData>(saveParametres, {});
  return (
    <form action={action} className="ds-reglages">
      <fieldset>
        <legend>Ce que vous cherchez</legend>
        <label className="ds-champ">
          Vos critères, dans vos mots
          <textarea name="criteres" rows={5} maxLength={3000} defaultValue={v.criteres} placeholder="Exemple : pas de pièce fragile, tailles S à L, moins de 25 € tout compris." />
        </label>
        <p className="ds-note">Lus par vos agents et par le tri des objets trouvés.</p>
      </fieldset>

      <fieldset>
        <legend>Prix d’achat</legend>
        <div className="ds-champs">
          <label className="ds-champ">
            Port par objet, en €
            <input name="port" inputMode="decimal" defaultValue={v.port} />
          </label>
          <label className="ds-champ">
            Douane par objet, en €
            <input name="douane" inputMode="decimal" defaultValue={v.douane} />
          </label>
        </div>
        <p className="ds-note">
          Ajoutés au prix Temu, en attendant le vrai total payé. La douane compte pour les colis venus de hors d’Europe : 5 € par type d’article, plus la TVA (
          <a href={source} target="_blank" rel="noreferrer">
            douane.gouv.fr
          </a>
          ).
        </p>
      </fieldset>

      <fieldset>
        <legend>Prix de vente</legend>
        <div className="ds-champs">
          <label className="ds-champ">
            Place pour les offres, en %
            <input name="offre" inputMode="numeric" defaultValue={v.offre} />
          </label>
          <label className="ds-champ">
            Bénéfice minimum, en €
            <input name="mini" inputMode="decimal" defaultValue={v.mini} />
          </label>
          <label className="ds-champ">
            Emballage par vente, en €
            <input name="frais" inputMode="decimal" defaultValue={v.frais} />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Surveillance de Temu</legend>
        <label className="ds-champ">
          Vérifier chaque objet
          <select name="heures" defaultValue={v.heures}>
            {FREQUENCES.map(([h, nom]) => (
              <option key={h} value={h}>
                {nom}
              </option>
            ))}
          </select>
        </label>
        <p className="ds-note">Elle tourne dans Chrome, sur votre PC, même quand sa fenêtre est fermée.</p>
        <label className="ds-coche">
          <input type="checkbox" name="alerteArret" defaultChecked={v.alerteArret} />
          <span>
            Me prévenir quand la surveillance s’arrête
            <small>PC éteint ou en veille, ou Temu qui demande quelque chose.</small>
          </span>
        </label>
        <label className="ds-coche">
          <input type="checkbox" name="eveil" defaultChecked={v.eveil} />
          <span>
            Empêcher le PC de se mettre en veille
            <small>L’écran peut s’éteindre. Le PC consomme un peu plus.</small>
          </span>
        </label>
      </fieldset>

      <div className="ds-boutons">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Un instant" : "Enregistrer"}
        </Button>
        <span role="status" className="ds-note">
          {etat.saved && !pending ? "Enregistré." : ""}
        </span>
      </div>
      {etat.error ? (
        <p role="alert" className="ds-note text-danger">
          {etat.error}
        </p>
      ) : null}
    </form>
  );
}
