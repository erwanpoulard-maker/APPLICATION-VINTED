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
              "vd-side-link relative flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-2 text-[13.5px] font-medium no-underline",
              on ? "text-white" : "text-forest-text hover:bg-forest-hover hover:text-[#f2f5f3]",
            )}
          >
            {on ? (
              <span
                aria-hidden="true"
                className="vd-nav-pill absolute inset-0 rounded-md bg-[image:var(--pin-grad)] shadow-[0_8px_22px_-10px_rgb(29_51_240/0.9),inset_0_1px_0_rgb(255_255_255/0.18)]"
              />
            ) : null}
            <span className="relative flex items-center gap-2.5">
              <Icon />
              {item.label}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

export function Sidebar() {
  return (
    <nav
      aria-label="Navigation principale"
      className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col gap-1 bg-forest bg-[radial-gradient(130%_55%_at_0%_100%,rgb(29_51_240/0.32),transparent_62%)] px-3.5 py-5 text-forest-text md:flex"
    >
      <Link href="/" className="group flex items-center gap-2.5 px-2.5 pt-1 pb-5 text-white no-underline">
        <span className="transition-transform duration-500 [transition-timing-function:var(--spring-snap)] group-hover:rotate-[-8deg] group-hover:scale-110">
        <LogoMark />
        </span>
        <span className="text-[24px] leading-none font-extrabold tracking-[-0.01em] [font-stretch:72%]">vendia</span>
        <span className="ml-auto font-mono text-[11px] text-forest-muted">v0.1</span>
      </Link>

      <Suspense fallback={<NavLinks pathname={null} />}>
        <CurrentNavLinks />
      </Suspense>

    </nav>
  );
}
