"use client";

import { Suspense, useEffect, useRef } from "react";
import Form from "next/form";
import { usePathname } from "next/navigation";
import { IconSearch } from "@/components/ui/icons";
import { activeNav } from "./nav-items";

function Breadcrumb() {
  const pathname = usePathname();
  const current = activeNav(pathname);
  const isSheet = current.href === "/articles" && pathname !== "/articles";
  return (
      <div className="flex items-center gap-2 text-[13px] text-subtle">
        <span>{current.section}</span>
        <span aria-hidden="true">/</span>
        <span className="font-[550] text-ink">{current.label}</span>
        {isSheet ? (
          <>
            <span aria-hidden="true">/</span>
            {pathname === "/articles/nouveau" ? (
              <span className="font-[550] text-ink">Nouvel article</span>
            ) : (
              <span className="font-mono font-[550] text-ink">{decodeURIComponent(pathname.split("/")[2] ?? "")}</span>
            )}
          </>
        ) : null}
      </div>
  );
}

export function Topbar({ notice }: { notice?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line bg-surface px-5 py-3.5 md:px-8">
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
    <Form action="/rangement" className="w-[300px] max-w-full md:ml-auto">
      <label className="flex items-center gap-2 rounded-md border border-line bg-sunken px-2.5 py-[7px] text-[13px] text-subtle focus-within:border-pin">
        <IconSearch />
        <span className="sr-only">Retrouver un article</span>
        <input
          ref={ref}
          name="q"
          autoComplete="off"
          placeholder="N° d’article, bac, marque…"
          className="min-w-0 flex-1 border-0 bg-transparent text-ink outline-none"
        />
        <kbd className="rounded border border-line-strong bg-surface px-[5px] font-mono text-[11px]">Ctrl K</kbd>
      </label>
    </Form>
  );
}
