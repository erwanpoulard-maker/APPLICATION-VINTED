"use client";

import { Suspense, useEffect, useRef } from "react";
import Form from "next/form";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { IconSearch, LogoMark } from "@/components/ui/icons";
import { breadcrumbFor } from "./nav-items";

/** Pages sous « Articles » qui ne sont pas une fiche (sinon le fil affiche le numéro). */
const SUB_PAGES: Record<string, string> = {
  "/articles/nouveau": "Nouvel article",
  "/articles/en-lot": "Modifier plusieurs",
  "/articles/a-completer": "À compléter",
};

function Breadcrumb() {
  const pathname = usePathname();
  const current = breadcrumbFor(pathname);
  const isSheet = current.href === "/articles" && pathname !== "/articles";
  return (
      <div className="flex min-w-0 items-center gap-2 text-[13px] text-subtle">
        <span className="hidden sm:inline">{current.section}</span>
        <span aria-hidden="true" className="hidden sm:inline">/</span>
        <span className="font-[550] text-ink">{current.label}</span>
        {isSheet ? (
          <>
            <span aria-hidden="true">/</span>
            {pathname in SUB_PAGES ? (
              <span className="font-[550] text-ink">{SUB_PAGES[pathname]}</span>
            ) : (
              <span className="font-mono font-[550] text-ink">{decodeURIComponent(pathname.split("/")[2] ?? "")}</span>
            )}
          </>
        ) : null}
      </div>
  );
}

export function Topbar({ notice, shop }: { notice?: React.ReactNode; shop?: React.ReactNode }) {
  return (
    <header className="vd-glass z-20 flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-line/80 px-4 md:sticky md:top-0 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 sm:px-5 md:gap-x-4 md:px-8 md:py-3.5">
      <Link href="/" aria-label="Vendia, tableau de bord" className="shrink-0 md:hidden">
        <LogoMark size={26} />
      </Link>
      {shop}
      <Suspense fallback={<div className="h-5 w-40" />}>
        <Breadcrumb />
      </Suspense>
      {notice}
      <SearchBox />
    </header>
  );
}

/** Recherche rapide (Ctrl K) : numéro d'article, bac, marque… ouvre la page Rangement. */
function SearchBox() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
        ref.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <Form action="/rangement" className="w-full md:ml-auto md:w-[300px]">
      <label className="vd-field flex items-center gap-2 rounded-full border border-line bg-sunken/80 px-3.5 py-[7px] text-[13px] text-subtle transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-pin focus-within:bg-surface max-md:h-11">
        <IconSearch />
        <span className="sr-only">Retrouver un article</span>
        <input
          ref={ref}
          name="q"
          autoComplete="off"
          placeholder="N° d’article, bac, marque…"
          className="min-w-0 flex-1 border-0 bg-transparent text-ink outline-none"
        />
        <kbd className="hidden rounded border border-line-strong bg-surface px-[5px] font-mono text-[11px] md:inline">Ctrl K</kbd>
      </label>
    </Form>
  );
}
