"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { IconBell, IconBox, IconSend, IconDashboard, IconList } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { activeNav, NAV_ITEMS } from "./nav-items";
import { NAV_ICONS } from "./nav-icons";

/** Les quatre pages les plus utiles au téléphone, toujours sous le pouce. */
const TABS = [
  { href: "/", label: "Accueil", Icon: IconDashboard, group: "/" },
  { href: "/rangement", label: "Stock", Icon: IconBox, group: "/articles" },
  { href: "/publication", label: "Publier", Icon: IconSend, group: "/publication" },
  { href: "/rappels", label: "En ligne", Icon: IconBell, group: "/rappels" },
] as const;

const SECTIONS = [...new Set(NAV_ITEMS.map((n) => n.section))];

function Bar({ pathname }: { pathname: string | null }) {
  // Le menu retient la page où il a été ouvert : changer de page le referme tout seul.
  const [openOn, setOpenOn] = useState<string | null | undefined>(undefined);
  const open = openOn !== undefined && openOn === pathname;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenOn((typeof v === "function" ? v(open) : v) ? pathname : undefined);
  const current = pathname == null ? null : activeNav(pathname);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(undefined);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const inTabs = TABS.some((t) => t.group === current?.href);

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-30 md:hidden" role="dialog" aria-modal="true" aria-label="Toutes les pages">
          <button type="button" aria-label="Fermer le menu" className="absolute inset-0 border-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-xl bg-forest px-3 pt-3 pb-[calc(5rem+env(safe-area-inset-bottom))] text-forest-text">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-forest-chip" aria-hidden="true" />
            {SECTIONS.map((section) => (
              <div key={section} className="mb-2">
                <div className="px-2 pt-2 pb-1 text-[11px] font-[550] tracking-[0.06em] text-forest-muted uppercase">{section}</div>
                <div className="grid grid-cols-2 gap-1">
                  {NAV_ITEMS.filter((n) => n.section === section).map((item) => {
                    const Icon = NAV_ICONS[item.icon];
                    const on = item.href === current?.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={on ? "page" : undefined}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex min-h-12 items-center gap-2.5 rounded-md px-3 text-[15px] font-medium no-underline",
                          on ? "bg-forest-active text-white" : "text-[#e3e9e5] active:bg-forest-hover",
                        )}
                      >
                        <Icon size={19} />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <nav
        aria-label="Navigation rapide"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-forest-line bg-forest pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {TABS.map(({ href, label, Icon, group }) => {
          const on = !open && group === current?.href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-[550] no-underline",
                on ? "text-white" : "text-forest-text",
              )}
            >
              <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", on && "bg-forest-active")}>
                <Icon size={21} />
              </span>
              {label}
            </Link>
          );
        })}
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={cn(
            "flex h-16 flex-col items-center justify-center gap-1 border-0 bg-transparent text-[11px] font-[550]",
            open || (!inTabs && current) ? "text-white" : "text-forest-text",
          )}
        >
          <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", (open || (!inTabs && current)) && "bg-forest-active")}>
            <IconList size={21} />
          </span>
          {open ? "Fermer" : "Menu"}
        </button>
      </nav>
    </>
  );
}

function CurrentBar() {
  return <Bar pathname={usePathname()} />;
}

/** Barre du bas, visible seulement sur téléphone (le PC garde la barre latérale). */
export function MobileNav() {
  return (
    <Suspense fallback={<Bar pathname={null} />}>
      <CurrentBar />
    </Suspense>
  );
}
