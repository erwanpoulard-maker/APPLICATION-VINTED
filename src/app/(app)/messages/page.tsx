import { plural } from "@/lib/text/plural";
import { Suspense } from "react";
import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getAftersaleToDo, getMessagingSettings, listDueFollowups, listItemsForBundle, listReplies } from "@/lib/data/messages";
import { extraReplyValues, isAftersaleKey, REPLY_FIELDS } from "@/lib/domain/replies";
import { renderTemplate, TEMPLATE_FIELDS } from "@/lib/text/templates";
import { formatEuroShort } from "@/lib/domain/pricing";
import { FollowupRow, AftersaleItem } from "./todo-rows";
import { BundleCalculator } from "./bundle-calculator";
import { ReplyEditor } from "./reply-editor";
import { MessagingSettingsForm } from "./messaging-settings-form";
import { QuickReply } from "./quick-reply";
import { listItemsForReplies } from "@/lib/data/reply-context";

export const metadata = { title: "Messages acheteurs" };

export default function MessagesPage() {
  return (
    <>
      <PageHeader
        title="Messages acheteurs"
        description="Collez le message d’un acheteur : Vendia reconnaît la question et écrit la réponse avec les infos de l’article. Vous la copiez et l’envoyez vous-même sur Vinted."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Messages />
      </Suspense>
    </>
  );
}

async function Messages() {
  const [settings, { due, laterCount: later, now }, aftersale, bundleItems, replies, pickable] = await Promise.all([
    getMessagingSettings(),
    listDueFollowups(),
    getAftersaleToDo(),
    listItemsForBundle(),
    listReplies(),
    listItemsForReplies(),
  ]);
  const extra = extraReplyValues({ nowMs: now, shippingDays: settings.shippingDays, cutoff: settings.cutoff, priceLabel: null, conditionLabel: null, hasDefects: true, similar: null, discounts: settings.discounts });
  const relance = replies.find((r) => r.key === "relance")!;
  const fields = [...TEMPLATE_FIELDS, ...REPLY_FIELDS];

  return (
    <div className="flex flex-col gap-4">
      <Card id="repondre">
        <CardTitle aside="vous copiez, vous envoyez vous-même sur Vinted">Répondre à un message</CardTitle>
        <QuickReply items={pickable} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle aside={later ? `${plural(later, "autre(s)")} plus tard` : undefined}>À relancer</CardTitle>
          {due.length === 0 ? (
            <p className="m-0 text-sm text-subtle">
              Personne à relancer. Après une offre envoyée sur Vinted, notez-la depuis la fiche de l’article (« J’ai fait une offre ») : elle revient ici au bout de 24 h.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {due.map((f) => (
                <FollowupRow
                  key={f.id}
                  id={f.id}
                  code={f.items?.code ?? null}
                  title={f.items?.title ?? null}
                  buyer={f.buyer}
                  offer={f.offer_cents != null ? formatEuroShort(f.offer_cents) : null}
                  message={renderTemplate(relance.body, extra)}
                />
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle aside="vendus et expédiés récemment">Après-vente</CardTitle>
          {aftersale.length === 0 ? (
            <p className="m-0 text-sm text-subtle">Rien à envoyer. Un article marqué « Vendu » ou « Expédié » apparaît ici avec le message qui va bien.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {aftersale.map((a) => {
                const body = replies.find((r) => r.key === `apres_${a.step.key}`)?.body ?? a.step.body;
                return <AftersaleItem key={`${a.itemId}:${a.step.key}`} itemId={a.itemId} code={a.code} title={a.title} step={a.step.key} label={a.step.label} message={renderTemplate(body, extra)} />;
              })}
            </ul>
          )}
          <p className="m-0 mt-2 text-xs text-subtle">La demande d’avis vient 3 jours après l’envoi, et jamais si vous avez signalé un litige.</p>
        </Card>
      </div>

      <Card id="lot">
        <CardTitle aside="la remise lot de Vinted d’abord, jamais sous vos planchers">Négocier un lot</CardTitle>
        <BundleCalculator items={bundleItems} discounts={settings.discounts} />
      </Card>

      <Card id="reponses">
        <CardTitle aside="copiées depuis la fiche de chaque article, remplies avec ses informations">Réponses toutes prêtes</CardTitle>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {replies.map((r) => (
            <li key={r.key}>
              <ReplyEditor reply={{ key: r.key, label: r.label, body: r.body }} uses={r.uses ?? 0} sales={r.sales ?? 0} custom={r.key.startsWith("perso_")} aftersale={isAftersaleKey(r.key)} />
            </li>
          ))}
          <li>
            <ReplyEditor reply={{ key: "", label: "", body: "" }} uses={0} sales={0} custom aftersale={false} />
          </li>
        </ul>
        <details className="mt-3 text-xs text-subtle">
          <summary className="cursor-pointer font-[550]">Trous disponibles</summary>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
            {fields.map((f) => (
              <li key={f.key}>
                <code className="text-ink">{`{${f.key}}`}</code> · {f.label}
              </li>
            ))}
            <li className="mt-1">
              <code className="text-ink">{"{mesures?…}"}</code> écrit le texte si le champ est rempli ; <code className="text-ink">{"{!mesures?…}"}</code> seulement s’il est vide.
            </li>
          </ul>
        </details>
      </Card>

      <Card>
        <CardTitle aside="pour « je peux l’envoyer demain » et les lots">Envoi et remises lot</CardTitle>
        <MessagingSettingsForm initial={settings} />
      </Card>

      <p className="m-0 text-xs text-subtle">
        Vendia ne lit pas vos conversations Vinted et n’envoie rien : pas de réponse automatique, pas d’offre acceptée à votre place. Les compteurs « copiée » et « a mené à
        une vente » vous montrent quelles réponses marchent. Les offres se font toujours dans Vinted ; voir aussi la <Link href="/rappels">page Rappels</Link>.
      </p>
    </div>
  );
}
