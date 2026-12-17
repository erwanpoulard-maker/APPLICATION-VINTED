"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { sectionTabs } from "./nav-items";

function Tabs() {
  const tabs = sectionTabs(usePathname());
  if (!tabs) return null;
  return (
    <nav aria-label="Pages de cette rubrique" className="-mx-4 -mb-2 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      {tabs.pages.map((p) => {
        const on = p.href === tabs.current;
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2.5 text-[14px] font-[550] whitespace-nowrap no-underline transition-colors",
              on ? "border-pin text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Onglets de la rubrique : les pages qui vont ensemble, à un clic l'une de l'autre. */
export function SectionTabs() {
  return (
    <Suspense fallback={null}>
      <Tabs />
    </Suspense>
  );
}
