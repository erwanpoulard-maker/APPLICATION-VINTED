import Link from "next/link";
import { Card, CardTitle, Kpi } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { cleanChoice, optionsOf, PROBLEM_LABEL, type Problem, type StockState } from "@/lib/stock/evaluate";
import { isStockLink } from "@/lib/stock/link";
import { readSnapshotVariants } from "@/lib/stock/page";
import type { StockAlertRow, StockProductRecord } from "@/lib/stock/store";
import { whenFr } from "@/lib/text/when";
import { AlertList, type AlertView } from "./alert-list";
import { ExtensionStock } from "./extension-stock";
import { HoursForm } from "./hours-form";
import { PushSetup } from "./push-setup";
import { StockProduct, WatchButton, type StockProductView } from "./stock-product";

export interface StockPageData {
  accountId: string;
  products: StockProductRecord[];
  alerts: StockAlertRow[];
  hours: number;
}

const SEVERITY: Record<StockState, number> = { retire: 5, epuise: 4, taille_epuisee: 3, stock_faible: 2, inconnu: 1, en_stock: 0 };
const OUT = new Set<StockState>(["retire", "epuise", "taille_epuisee"]);

function ago(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60e3));
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} jours`;
}

function viewOf(p: StockProductRecord, now: number): StockProductView {
  const state = (p.stock_state in SEVERITY ? p.stock_state : "inconnu") as StockState;
  const problem = p.stock_problem && p.stock_problem in PROBLEM_LABEL ? PROBLEM_LABEL[p.stock_problem as Problem] : null;
  return {
    id: p.id,
    title: p.title,
    image: p.image_url,
    url: p.temu_url,
    linked: isStockLink(p.temu_url),
    status: p.status,
    state,
    choice: cleanChoice(p.stock_choice),
    options: optionsOf(readSnapshotVariants(p.stock_snapshot)),
    checked: ago(p.stock_checked_at, now),
    since: p.stock_since && p.stock_checked_at && p.stock_since !== p.stock_checked_at ? ago(p.stock_since, now) : null,
    problem: problem ? `${problem}${p.stock_problem_at ? ` (${ago(p.stock_problem_at, now)})` : ""}` : null,
    price: p.stock_price_cents != null || p.temu_price_cents != null ? formatCents(p.stock_price_cents ?? p.temu_price_cents) : null,
    left: p.stock_left,
  };
}

/** Contenu de la page, à partir des données chargées (séparé pour pouvoir l'essayer avec des exemples). */
export function StockView({ data, now }: { data: StockPageData; now: number }) {
  const watched = data.products.filter((p) => p.stock_watch);
  const linked = watched
    .filter((p) => isStockLink(p.temu_url))
    .map((p) => viewOf(p, now))
    .sort((a, b) => SEVERITY[b.state] - SEVERITY[a.state] || a.title.localeCompare(b.title, "fr"));
  const unlinked = watched.filter((p) => !isStockLink(p.temu_url)).map((p) => viewOf(p, now));
  const notWatched = data.products.filter((p) => !p.stock_watch);
  const alerts: AlertView[] = data.alerts.map((a) => ({
    id: a.id,
    kind: a.kind,
    title: a.title,
    body: a.body,
    when: whenFr(new Date(a.created_at), new Date(now)),
    shop: a.account_id !== data.accountId ? a.shop_name : null,
    isNew: a.seen_at == null,
  }));
  const out = linked.filter((p) => OUT.has(p.state)).length;
  const low = linked.filter((p) => p.state === "stock_faible").length;
  const waiting = linked.filter((p) => p.state === "inconnu").length;

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        <Kpi label="Produits suivis" value={linked.length} hint={waiting ? `${waiting} pas encore vérifié(s)` : `vérifiés toutes les ${data.hours} h`} />
        <Kpi label="En stock" value={linked.filter((p) => p.state === "en_stock").length} hint="dans votre taille" />
        <Kpi label="Presque épuisés" value={low} hint="5 pièces ou moins" />
        <Kpi dark={out > 0} label="Plus en stock" value={out} hint="taille ou produit épuisé" />
      </section>

      <AlertList alerts={alerts} />

      <Card>
        <CardTitle aside="les plus urgents d’abord">Produits suivis</CardTitle>
        {linked.length === 0 && unlinked.length === 0 ? (
          <p className="m-0 text-sm text-subtle">
            Aucun produit suivi. Dans{" "}
            <Link href="/recherche?vue=garde" className="font-semibold">
              Trouver des produits
            </Link>
            , « Garder » un produit le met en suivi : c’est ainsi que vous choisissez ce que vous vendez.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-line">
            {linked.map((p) => (
              <StockProduct key={p.id} p={p} />
            ))}
          </div>
        )}
        {unlinked.length ? (
          <div className="mt-4 flex flex-col gap-2">
            <h3 className="m-0 text-sm font-semibold">Lien Temu à ajouter ({unlinked.length})</h3>
            <p className="m-0 text-xs text-subtle">
              Ces produits viennent d’une capture d’écran ou des tendances : Vendia ne connaît pas encore leur page Temu. Sur Temu, ouvrez le produit, touchez « Partager » puis « Copier le lien », et collez-le ici.
            </p>
            <div className="flex flex-col divide-y divide-line">
              {unlinked.map((p) => (
                <StockProduct key={p.id} p={p} />
              ))}
            </div>
          </div>
        ) : null}
        {notWatched.length ? (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold">Gardés ou achetés, sans suivi ({notWatched.length})</summary>
            <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
              {notWatched.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  <WatchButton id={p.id} />
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Card>

      <section className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardTitle aside="sur le PC">Vérification</CardTitle>
          <ExtensionStock />
        </Card>
        <Card>
          <CardTitle aside="iPhone, PC">Alertes sur vos appareils</CardTitle>
          <PushSetup />
        </Card>
      </section>

      <Card>
        <CardTitle aside="boutique ouverte">Réglages du suivi</CardTitle>
        <HoursForm hours={data.hours} />
        <p className="m-0 mt-3 text-xs text-subtle">
          Comment ça marche : tant que Chrome est ouvert sur votre PC, l’extension Vendia relit la page Temu de chaque produit suivi (au plus une page toutes les 8 minutes, 40 par jour), comme si vous l’ouvriez vous-même, et note la disponibilité de chaque taille. Vendia compare avec la fois
          précédente et vous prévient seulement quand ça change : taille épuisée, produit épuisé ou retiré, presque épuisé (5 pièces ou moins, quand Temu l’indique), retour en stock, et prix qui bouge de 20 % ou plus (dans Vendia seulement). Si Temu demande une vérification
          (robot, connexion), le suivi s’arrête et vous prévient : c’est vous qui la faites, jamais Vendia. PC éteint ou Chrome fermé : pas de vérification, la date de la dernière est affichée sur chaque produit. Vous ouvrez vous-même un produit suivi sur Temu ? Son stock est noté au passage.
        </p>
      </Card>
    </div>
  );
}
