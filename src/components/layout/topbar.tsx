"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { LogoMark, Trait } from "@/components/ui/icons";
import { Menu } from "@/components/ui/menu";
import { useInterne } from "@/components/acces/contexte";
import { activeNav, navFor } from "./nav-items";
import { SearchDialog, type SearchHandle } from "./search-dialog";

type Page = { href: string; label: string };
const pagesOf = (n: { pages: readonly Page[] }): readonly Page[] => n.pages;

/** La barre du haut : le logo, les cinq rubriques, la recherche, et un seul bouton bleu. */
export function Topbar({ notice, shop }: { notice?: ReactNode; shop?: ReactNode }) {
  return (
    <Suspense fallback={<Bar pathname={null} interne={false} notice={notice} shop={shop} />}>
      <CurrentBar notice={notice} shop={shop} />
    </Suspense>
  );
}

function CurrentBar(props: { notice?: ReactNode; shop?: ReactNode }) {
  return <Bar pathname={usePathname()} interne={useInterne()} {...props} />;
}

function Bar({ pathname, interne, notice, shop }: { pathname: string | null; interne: boolean; notice?: ReactNode; shop?: ReactNode }) {
  const nav = navFor(interne);
  const aide = nav.filter((n) => n.menu === "aide");
  const current = pathname == null ? undefined : activeNav(pathname)?.href;
  const search = useRef<SearchHandle>(null);
  // Le menu du téléphone retient la page où il a été ouvert : changer de page le referme tout seul.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn !== null && openOn === pathname;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.open();
      } else if (e.key === "Escape") {
        setOpenOn(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [open]);

  return (
    <>
      <header className="rv-barre">
        <Link href="/" aria-label="Vendia, accueil" className="rv-logo">
          <LogoMark size={38} />
        </Link>
        <nav aria-label="Principal">
          {nav.filter((n) => n.menu === "barre").map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.href === current ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
          <Menu nom="Conseils et aide" ici={aide.some((n) => n.href === current)}>
            {aide.map((n) => (
              <div key={n.href} role="group" aria-label={n.label}>
                <p>{n.label}</p>
                {pagesOf(n).map((p) => (
                  <Link key={p.href} href={p.href}>
                    {p.label}
                  </Link>
                ))}
              </div>
            ))}
          </Menu>
        </nav>
        <div className="rv-bout">
          {notice}
          {shop}
          <button type="button" className="rv-loupe" aria-label="Chercher un article ou une page" onClick={() => search.current?.open()}>
            <Trait name="loupe" size={19} />
            <span>Chercher</span>
            <kbd>Ctrl K</kbd>
          </button>
          <Link href="/importer" className="rv-btn rv-k rv-revers" aria-current={current === "/importer" ? "page" : undefined}>
            <span>
              Importer<span className="rv-court"> des photos</span>
            </span>
          </Link>
          <button type="button" className="rv-loupe md:hidden!" aria-expanded={open} aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} onClick={() => setOpenOn(open ? null : pathname)}>
            <Trait name={open ? "fermer" : "menu"} size={22} />
          </button>
        </div>
      </header>

      {open ? (
        <div className="rv-tiroir md:hidden" role="dialog" aria-modal="true" aria-label="Toutes les pages">
          {nav.filter((n) => n.pages.length > 1).map((n) => (
            <section key={n.href}>
              <h2>{n.label}</h2>
              {pagesOf(n).map((p) => (
                <Link key={p.href} href={p.href} aria-current={p.href === pathname ? "page" : undefined} onClick={() => setOpenOn(null)}>
                  {p.label}
                </Link>
              ))}
            </section>
          ))}
        </div>
      ) : null}

      <nav aria-label="Navigation rapide" className="rv-dock">
        {DOCK.filter((d) => interne || d.href !== "/argent").map((d) => (
          <Link
            key={d.href}
            href={d.href}
            onClick={() => setOpenOn(null)}
            className={d.href === "/importer" ? "rv-plus" : undefined}
            aria-current={d.href === current ? "page" : undefined}
          >
            <Trait name={d.icon} size={23} />
            {d.label}
          </Link>
        ))}
      </nav>

      <SearchDialog ref={search} interne={interne} />
    </>
  );
}

const DOCK = [
  { href: "/", label: "Accueil", icon: "maison" },
  { href: "/articles", label: "Articles", icon: "mur" },
  { href: "/importer", label: "Importer", icon: "plus" },
  { href: "/publication", label: "Vinted", icon: "envoi" },
  { href: "/argent", label: "Argent", icon: "euro" },
] as const;
