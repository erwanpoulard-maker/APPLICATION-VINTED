"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { activeNav, NAV_ITEMS } from "./nav-items";
import { NAV_ICONS as ICONS } from "./nav-icons";

/** Lit l'adresse courante : rendu au moment de la visite (pages dynamiques). */
function CurrentNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  const current = pathname == null ? null : activeNav(pathname);
  return (
    <div className="flex min-h-0 flex-col gap-1 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon];
        const on = item.href === current?.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-2 text-[13.5px] font-medium no-underline transition-colors duration-150",
              on ? "bg-forest-active text-white" : "text-forest-text hover:bg-forest-hover hover:text-[#f2f5f3]",
            )}
          >
            <Icon />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export function Sidebar({ accountName = "Mon atelier" }: { accountName?: string }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col gap-1 bg-forest px-3.5 py-5 text-forest-text md:flex"
    >
      <Link href="/" className="flex items-center gap-2.5 px-2.5 pt-1 pb-5 text-white no-underline">
        <LogoMark />
        <span className="text-[24px] leading-none font-extrabold tracking-[-0.01em] [font-stretch:72%]">vendia</span>
        <span className="ml-auto font-mono text-[11px] text-forest-muted">v0.1</span>
      </Link>

      <Suspense fallback={<NavLinks pathname={null} />}>
        <CurrentNavLinks />
      </Suspense>

      <div className="mt-auto flex items-center gap-2.5 border-t border-forest-line px-2.5 pt-3.5 text-[13px]">
        <span className="flex size-[30px] items-center justify-center rounded-full bg-forest-chip text-xs font-semibold text-[#e6f2ed]">
          {accountName
            .split(/\s+/)
            .map((w) => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()}
        </span>
        <span className="flex flex-col">
          <span className="font-medium text-[#f2f5f3]">{accountName}</span>
          <span className="text-xs text-forest-muted">Compte unique</span>
        </span>
      </div>
    </nav>
  );
}
