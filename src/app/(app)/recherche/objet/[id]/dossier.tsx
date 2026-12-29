import { formatCents } from "@/lib/money";
import { VERDICTS, type Dossier as Etude, type Jugement } from "@/lib/sourcing/equipe";

const eur = (e: number) => formatCents(Math.round(e * 100), { round: true });
const CAS = { prudent: "Prudent", normal: "Normal", favorable: "Favorable" } as const;
const GRAVITES = { bloquante: "Bloquant", serieuse: "Sérieux", mineure: "Mineur" } as const;
const hote = (lien: string) => {
  try {
    return new URL(lien).hostname.replace(/^www\./, "");
  } catch {
    return "voir";
  }
};
const Lien = ({ href, children }: { href: string; children?: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children ?? hote(href)}
  </a>
);

/** L'avis de l'équipe : le verdict d'abord, ses raisons, puis chaque preuve à ouvrir. */
export function Dossier({ dossier, jugement: j }: { dossier: Etude; jugement: Jugement }) {
  const e = dossier.expertise;
  return (
    <div className="ds-dossier">
      <p className="ds-verdict" data-avis={j.verdict}>
        <b>{VERDICTS[j.verdict]}</b> {j.phrase}
      </p>
      <p>{e.resume}</p>
      {j.cas.length ? (
        <table>
          <caption>Ce qu’il vous reste sur une vente</caption>
          <tbody>
            {j.cas.map((c) => (
              <tr key={c.nom}>
                <th scope="row">{CAS[c.nom]}</th>
                <td>vendu {formatCents(c.venteCents, { round: true })}</td>
                <td data-perte={c.resteCents <= 0 || undefined}>{c.resteCents > 0 ? `il reste ${formatCents(c.resteCents, { round: true })}` : `à perte de ${formatCents(-c.resteCents, { round: true })}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <ul className="ds-portes">
        {j.portes.map((p) => (
          <li key={p.nom} data-ok={p.ok == null ? "?" : p.ok ? "oui" : "non"}>
            <b>{p.nom}</b> {p.pourquoi}
          </li>
        ))}
      </ul>
      {j.objections.length ? (
        <div>
          <h3>Ce que dit le contre-expert</h3>
          <ul className="ds-points">
            {j.objections.map((o) => (
              <li key={o.texte}>
                <b>{GRAVITES[o.gravite]} :</b> {o.texte}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <details>
        <summary className="rv-lien">Tous les chiffres et leurs sources</summary>
        <div className="ds-points">
          <p>
            Notes sur 5 : {j.notes.map((n) => `${n.nom.toLowerCase()} ${n.note}`).join(", ")}. Total {j.total} sur 30.
          </p>
          {dossier.contre?.leader ? <p>Pourquoi chez vous plutôt qu’ailleurs : {dossier.contre.leader}</p> : null}
          {e.prix.length ? (
            <ul>
              {e.prix.map((p, i) => (
                <li key={`${p.lien}-${i}`}>
                  {eur(p.prix_eur)} {p.occasion ? "d’occasion" : "neuf"}, <Lien href={p.lien}>{p.site}</Lien>
                </li>
              ))}
            </ul>
          ) : null}
          {e.plancher ? (
            <p>
              Neuf le moins cher en magasin : {eur(e.plancher.prix_eur)} chez <Lien href={e.plancher.lien}>{e.plancher.enseigne}</Lien>.
            </p>
          ) : null}
          {e.preuves.length ? (
            <ul>
              {e.preuves.map((p, i) => (
                <li key={`${p.lien}-${i}`}>
                  {p.fait} (<Lien href={p.lien} />)
                </li>
              ))}
            </ul>
          ) : null}
          {e.secours.length ? (
            <p>
              Fournisseurs de secours :{" "}
              {e.secours.map((s, i) => (
                <span key={`${s.lien}-${i}`}>
                  {i ? ", " : ""}
                  <Lien href={s.lien}>{s.nom}</Lien>
                  {s.prix_eur != null ? ` ${eur(s.prix_eur)}` : ""}
                </span>
              ))}
              .
            </p>
          ) : null}
        </div>
      </details>
      <p className="ds-note">
        Étude du {new Date(dossier.at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" })}, environ {formatCents(Math.max(1, Math.round(dossier.iaCents)))} d’IA.
        {dossier.controle ? "" : " Les pages lues n’ont pas pu être recoupées : ouvrez les liens avant de vous y fier."}
      </p>
    </div>
  );
}
