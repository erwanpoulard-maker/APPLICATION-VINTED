import "server-only";

import type { getItemByCode } from "./queries";
import { getMessagingSettings, listReplies } from "./messages";
import { CONDITION_LABELS } from "@/lib/domain/status";
import { extraReplyValues, isAftersaleKey } from "@/lib/domain/replies";
import { itemTemplateValues, renderTemplate } from "@/lib/text/templates";
import { formatEuroShort } from "@/lib/domain/pricing";

type ItemData = Extract<NonNullable<Awaited<ReturnType<typeof getItemByCode>>>, { photos: unknown }>;

export interface FilledReply {
  key: string;
  label: string;
  text: string;
  uses: number;
  sales: number;
}

/** Les réponses toutes prêtes, remplies avec cette fiche. */
export async function fillReplies(data: ItemData, similarText: string | null): Promise<FilledReply[]> {
  const [replies, settings] = await Promise.all([listReplies(), getMessagingSettings()]);
  const { item, defects, measures } = data;
  const condition = item.condition ? CONDITION_LABELS[item.condition] : null;
  const values = {
    ...itemTemplateValues({
      numero: item.numero,
      title: item.title,
      type: item.categories?.name ?? null,
      brand: item.brands?.name,
      color: item.color,
      size: item.size_label,
      material: item.material,
      conditionLabel: condition,
      defects,
      measures,
    }),
    ...extraReplyValues({
      nowMs: Date.now(),
      shippingDays: settings.shippingDays,
      cutoff: settings.cutoff,
      priceLabel: item.current_price_cents != null ? formatEuroShort(item.current_price_cents) : null,
      conditionLabel: condition,
      hasDefects: defects.length > 0,
      similar: similarText,
      discounts: settings.discounts,
    }),
  };
  return replies
    .filter((r) => !isAftersaleKey(r.key))
    .map((r) => ({ key: r.key, label: r.label, text: renderTemplate(r.body, values), uses: r.uses ?? 0, sales: r.sales ?? 0 }));
}
