"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { sectionTabs } from "./nav-items";

function Tabs() {
  const tabs = sectionTabs(usePathname());
  if (!tabs) return null;
  return (
    <nav aria-label="Pages de cette rubrique" className="rv-onglets">
      {tabs.pages.map((p) => (
        <Link key={p.href} href={p.href} aria-current={p.href === tabs.current ? "page" : undefined}>
          {p.label}
        </Link>
      ))}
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
