import { STATUS_STYLES, type DisplayStatus } from "@/lib/domain/status";
import { cn } from "./cn";

/** À plat tant que l'article est à préparer ; le coin se replie dès qu'il avance. */
const FLAT: DisplayStatus[] = ["brouillon", "photos_a_valider", "termine", "retire"];

export function StatusBadge({ status, className }: { status: DisplayStatus; className?: string }) {
  const s = STATUS_STYLES[status];
  return <span className={cn("rv-etat whitespace-nowrap", !FLAT.includes(status) && "rv-revers rv-plie", `tone-${s.tone}`, className)}>{s.label}</span>;
}
