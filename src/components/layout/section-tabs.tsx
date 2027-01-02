"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useInterne } from "@/components/acces/contexte";
import { sectionTabs } from "./nav-items";

function Tabs() {
  const tabs = sectionTabs(usePathname(), useInterne());
  const nav = useRef<HTMLElement>(null);
  const current = tabs?.current;
  // Sur téléphone la rangée défile : l'onglet ouvert doit toujours être visible en entier.
  useEffect(() => {
    const n = nav.current;
    const a = n?.querySelector<HTMLElement>("[aria-current]");
    if (n && a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2;
  }, [current]);
  if (!tabs) return null;
  return (
    <nav ref={nav} aria-label="Pages de cette rubrique" className="rv-onglets">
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
