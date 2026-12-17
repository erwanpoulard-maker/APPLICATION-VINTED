"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";

const STEPS = [
  { n: 1, label: "Importer", href: "/importer", match: ["/importer", "/regroupement"] },
  { n: 2, label: "Compléter", href: "/articles/a-completer", match: ["/articles", "/mesures", "/rangement"] },
  { n: 3, label: "Publier sur Vinted", href: "/publication", match: ["/publication"] },
] as const;

/** Le chemin qui compte le plus : importer, compléter, publier. Visible sur chaque page de travail (l'accueil a déjà le sien). */
export function PostingPath() {
  const path = usePathname();
  if (path === "/") return null;
  const cur = STEPS.find((s) => s.match.some((m) => path === m || path.startsWith(m + "/")))?.n ?? 0;
  return (
    <nav aria-label="Pour publier un article" className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 text-sm">
      {STEPS.map((s, i) => (
        <span key={s.n} className="flex shrink-0 items-center gap-1">
          {i > 0 ? <span aria-hidden className="px-1 text-subtle">→</span> : null}
          <Link
            data-fx
            href={s.href}
            aria-current={cur === s.n ? "step" : undefined}
            className={cn(
              "relative inline-flex h-9 items-center gap-2 overflow-hidden rounded-full pr-3.5 pl-1.5 font-semibold no-underline transition-colors",
              cur === s.n ? "bg-pin text-white" : s.n < cur ? "bg-surface text-ink" : "bg-surface text-subtle hover:text-ink",
            )}
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full text-xs",
                cur === s.n ? "bg-white text-pin" : s.n < cur ? "bg-ink text-white" : "bg-sunken text-ink",
              )}
            >
              {s.n < cur ? "✓" : s.n}
            </span>
            {s.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}
