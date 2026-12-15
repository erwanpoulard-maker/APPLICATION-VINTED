import type { PriceLevels } from "./pricing";

/** Un article prêt pour répondre : ses réponses toutes prêtes déjà remplies et ses prix. */
export interface ReplyContext {
  itemId: string;
  code: string;
  title: string | null;
  /** Null tant que l'article n'a pas de prix. */
  levels: PriceLevels | null;
  replies: { key: string; label: string; text: string }[];
}
