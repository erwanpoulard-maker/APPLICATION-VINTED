import Link from "next/link";
import { CardTitle } from "@/components/ui/card";
import { Chiffres } from "@/components/ui/chiffres";
import { formatCents } from "@/lib/money";
import { cleanChoice, lienAlerte, optionsOf, PROBLEM_LABEL, rythme, veilleDe, type Problem, type StockState, type Veille } from "@/lib/stock/evaluate";
import { isStockLink } from "@/lib/stock/link";
import { readSnapshotVariants } from "@/lib/stock/page";
import type { StockAlertRow, StockProductRecord } from "@/lib/stock/store";
import { ago } from "@/lib/text/ago";
import { plural } from "@/lib/text/plural";
import { whenFr } from "@/lib/text/when";
import { AlertList, type AlertView } from "./alert-list";
import { ExtensionStock } from "./extension-stock";
import { PushSetup } from "./push-setup";
import { StockProduct, WatchButton, type StockProductView } from "./stock-product";

export interface StockPageData {
  accountId: string;
  products: StockProductRecord[];
  /** Objets dont une annonce est en ligne sur Vinted. */
  enVente: string[];
  alerts: StockAlertRow[];
  hours: number;
}

const SEVERITY: Record<StockState, number> = { retire: 5, epuise: 4, taille_epuisee: 3, stock_faible: 2, inconnu: 1, en_stock: 0 };
const OUT = new Set<StockState>(["retire", "epuise", "taille_epuisee"]);

const VEILLES: Record<Veille, { titre: string; phrase: string }> = {
  marche: { titre: "La surveillance tourne", phrase: "" },
  attente: { titre: "La surveillance va commencer", phrase: "La première lecture se fait dans Chrome, sur votre PC." },
  arretee: { titre: "La surveillance est arrêtée", phrase: "Votre PC ou Chrome est éteint. Allumez-le et ouvrez Chrome : elle repart toute seule." },
  connexion: { titre: "Temu vous demande de vous connecter", phrase: "Faites-le dans Chrome, sur votre PC. La surveillance reprend ensuite." },
  verification: { titre: "Temu demande une vérification", phrase: "Faites-la vous-même dans Chrome, sur votre PC. Vendia ne la fait jamais à votre place. La surveillance reprend ensuite." },
  illisible: { titre: "Vendia n’arrive plus à lire Temu", phrase: "Regardez vos objets vous-même en attendant, et envoyez le diagnostic à Claude." },
  vide: { titre: "Rien à surveiller", phrase: "Un objet est surveillé dès que vous touchez « Je le prends »." },
};

function viewOf(p: StockProductRecord, enVente: ReadonlySet<string>, now: number): StockProductView {
  const state = (p.stock_state in SEVERITY ? p.stock_state : "inconnu") as StockState;
  const problem = p.stock_problem && p.stock_problem in PROBLEM_LABEL ? PROBLEM_LABEL[p.stock_problem as Problem] : null;
  const depuis = p.stock_since && p.stock_checked_at && p.stock_since !== p.stock_checked_at ? ago(p.stock_since, now) : null;
  return {
    id: p.id,
    title: p.title,
    image: p.image_url,
    url: p.temu_url,
    linked: isStockLink(p.temu_url),
    state,
    choice: cleanChoice(p.stock_choice),
    options: optionsOf(readSnapshotVariants(p.stock_snapshot)),
    checked: ago(p.stock_checked_at, now),
    since: depuis?.startsWith("il y a ") ? depuis.slice(7) : null,
    problem,
    price: p.stock_price_cents != null || p.temu_price_cents != null ? formatCents(p.stock_price_cents ?? p.temu_price_cents) : null,
    left: p.stock_left,
    enVente: enVente.has(p.id),
  };
}

/** Contenu de la page, à partir des données chargées (séparé pour pouvoir l'essayer avec des exemples). */
export function StockView({ data, now }: { data: StockPageData; now: number }) {
  const enVente = new Set(data.enVente);
  const watched = data.products.filter((p) => p.stock_watch);
  const lisibles = watched.filter((p) => isStockLink(p.temu_url));
  const linked = lisibles.map((p) => viewOf(p, enVente, now)).sort((a, b) => SEVERITY[b.state] - SEVERITY[a.state] || a.title.localeCompare(b.title, "fr"));
  const unlinked = watched.filter((p) => !isStockLink(p.temu_url)).map((p) => viewOf(p, enVente, now));
  const notWatched = data.products.filter((p) => !p.stock_watch);
  const alerts: AlertView[] = data.alerts.map((a) => ({
    id: a.id,
    kind: a.kind,
    title: a.title,
    body: a.body,
    when: whenFr(new Date(a.created_at), new Date(now)),
    shop: a.account_id !== data.accountId ? a.shop_name : null,
    isNew: a.seen_at == null,
    href: a.product_id ? lienAlerte(a.kind, a.product_id) : null,
  }));
  const combien = (test: (s: StockState) => boolean) => linked.filter((p) => test(p.state)).length;
  const { etat, vu } = veilleDe(lisibles, data.hours, now);
  const heures = rythme(data.hours, linked.length);

  return (
    <>
      <section className="ds-veille" data-etat={etat}>
        <h2>{VEILLES[etat].titre}</h2>
        <p>
          {vu ? `Dernière page Temu lue ${ago(vu, now)}. ` : ""}
          {etat === "marche" ? `${linked.length > 1 ? `${linked.length} objets, chacun relu` : "Un objet, relu"} ${heures === 1 ? "toutes les heures" : `toutes les ${heures} heures`}.` : VEILLES[etat].phrase}
        </p>
        <ExtensionStock etat={etat} />
      </section>

      <AlertList alerts={alerts} />

      {linked.length ? (
        <section>
          <CardTitle aside="les plus urgents d’abord">Objets surveillés</CardTitle>
          <Chiffres
            liste={[
              { nom: "En stock", valeur: combien((s) => s === "en_stock") },
              { nom: "Presque épuisés", valeur: combien((s) => s === "stock_faible"), note: "5 pièces ou moins" },
              { nom: "Plus en stock", valeur: combien((s) => OUT.has(s)), note: "votre taille, ou tout" },
              ...(combien((s) => s === "inconnu") ? [{ nom: "Pas encore vus", valeur: combien((s) => s === "inconnu") }] : []),
            ]}
          />
          <ul className="ds-rangs mt-5">
            {linked.map((p) => (
              <StockProduct key={p.id} p={p} />
            ))}
          </ul>
        </section>
      ) : unlinked.length ? null : (
        <p className="ds-vide">
          Dans <Link href="/recherche">Objets à mettre en vente</Link>, touchez « Je le prends » : l’objet est surveillé tout de suite.
        </p>
      )}

      {unlinked.length ? (
        <section>
          <CardTitle aside={unlinked.length}>Lien Temu à ajouter</CardTitle>
          <p className="ds-note mb-2">Sur Temu, ouvrez l’objet, touchez « Partager », puis « Copier le lien », et collez-le ici.</p>
          <ul className="ds-rangs">
            {unlinked.map((p) => (
              <StockProduct key={p.id} p={p} />
            ))}
          </ul>
        </section>
      ) : null}

      {notWatched.length ? (
        <details>
          <summary className="rv-lien">{plural(notWatched.length, "objet(s) pris sans surveillance")}</summary>
          <ul className="ds-points mt-3">
            {notWatched.map((p) => (
              <li key={p.id}>
                {p.title} <WatchButton id={p.id} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <section>
        <CardTitle aside="iPhone, PC">Alertes sur cet appareil</CardTitle>
        <PushSetup />
      </section>

      <details>
        <summary className="rv-lien">Comment ça marche</summary>
        <div className="mt-4 grid max-w-[46em] gap-3 leading-relaxed">
          <p className="m-0">
            Tant que Chrome tourne sur votre PC, même fenêtre fermée, l’extension relit la page Temu de chaque objet : une page à la fois, au plus une toutes les 3 minutes. Vendia vous prévient quand ça change : votre taille épuisée, l’objet épuisé ou retiré, presque épuisé, ou de retour.
          </p>
          <p className="m-0">Si Temu demande une vérification ou une connexion, la surveillance s’arrête et vous prévient. Elle reprend ensuite, deux fois moins vite pendant deux jours.</p>
          <p className="m-0">PC éteint : rien n’est lu, et votre téléphone vous le dit.</p>
          <p className="m-0">
            Le rythme et les alertes se règlent dans <Link href="/recherche/parametrage">Paramétrage</Link>.
          </p>
        </div>
      </details>
    </>
  );
}
