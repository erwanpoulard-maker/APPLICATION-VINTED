"use client";

import { Suspense } from "react";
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
      <label className="flex w-[300px] max-w-full items-center gap-2 rounded-md border border-line bg-sunken px-2.5 py-[7px] text-[13px] text-subtle md:ml-auto">
        <IconSearch />
        <span className="sr-only">Rechercher</span>
        <input
          placeholder="Rechercher un article, une marque, un n°…"
          className="min-w-0 flex-1 border-0 bg-transparent text-ink outline-none"
        />
        <kbd className="rounded border border-line-strong bg-surface px-[5px] font-mono text-[11px]">Ctrl K</kbd>
      </label>
    </header>
  );
}
