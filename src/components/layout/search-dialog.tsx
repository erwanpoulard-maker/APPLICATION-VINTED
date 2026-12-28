"use client";

import { useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { NAV_ITEMS } from "./nav-items";
import { cleNumero, comparerNumeros, normaliserNumero } from "@/lib/domain/numero";
import { teinte } from "@/lib/revers/champs";
import { chargerRecherche, type Trouvable } from "./search-actions";

export interface SearchHandle {
  open: () => void;
}

const PAGES: { href: string; label: string }[] = [
  ...NAV_ITEMS.flatMap((n) => n.pages.map((p) => ({ href: p.href as string, label: p.label as string }))),
  { href: "/articles?etape=finir&vue=tableau", label: "Articles à finir" },
  { href: "/articles/nouveau", label: "Nouvel article" },
  { href: "/articles/en-lot", label: "Modifier plusieurs articles" },
];

const simple = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f’']/g, "");

/** Le numéro tapé en entier d'abord, puis ceux qui commencent pareil, puis les titres et les marques. */
function chercher(items: Trouvable[], mot: string): Trouvable[] {
  const numero = normaliserNumero(mot);
  if (!numero) return items;
  const cle = cleNumero(numero);
  const mots = simple(mot).split(/\s+/).filter(Boolean);
  const rang = (i: Trouvable) => {
    const sien = i.numero ? cleNumero(i.numero) : null;
    if (sien === cle || i.code.toLowerCase() === cle) return 0;
    if (sien?.startsWith(cle)) return 1;
    return mots.every((w) => simple(i.mots).includes(w)) ? 2 : 3;
  };
  return items
    .map((i) => ({ i, r: rang(i) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || (a.r === 1 ? comparerNumeros(a.i.numero!, b.i.numero!) : 0))
    .map((x) => x.i);
}

/** Chercher (Ctrl K) : un numéro, une marque, ou le nom d'une page. */
export function SearchDialog({ ref }: { ref: Ref<SearchHandle> }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [items, setItems] = useState<Trouvable[] | null>(null);
  const [mot, setMot] = useState("");
  const [ici, setIci] = useState(0);

  useImperativeHandle(ref, () => ({
    open: () => {
      if (dialog.current?.open) return;
      setMot("");
      setIci(0);
      dialog.current?.showModal();
      void chargerRecherche().then(setItems, () => setItems((v) => v ?? []));
    },
  }));

  const { articles, pages } = useMemo(() => {
    const q = simple(mot.trim());
    const words = q.split(/\s+/).filter(Boolean);
    const ok = (s: string) => words.every((w) => simple(s).includes(w));
    return { articles: chercher(items ?? [], mot.trim()).slice(0, q ? 8 : 4), pages: PAGES.filter((p) => ok(p.label)).slice(0, q ? 8 : 6) };
  }, [items, mot]);
  const hrefs = [...articles.map((a) => `/articles/${encodeURIComponent(a.code)}`), ...pages.map((p) => p.href)];

  const fermer = () => dialog.current?.close();
  const aller = (href: string) => {
    fermer();
    router.push(href);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!hrefs.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const k = (ici + (e.key === "ArrowDown" ? 1 : -1) + hrefs.length) % hrefs.length;
      setIci(k);
      list.current?.querySelectorAll("a")[k]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      aller(hrefs[ici] ?? hrefs[0]);
    }
  };

  return (
    <dialog ref={dialog} className="rv-cherche" aria-label="Chercher" onKeyDown={onKeyDown} onClick={(e) => e.target === e.currentTarget && fermer()}>
      <input
        className="rv-nu"
        value={mot}
        onChange={(e) => {
          setMot(e.target.value);
          setIci(0);
        }}
        placeholder="Numéro, marque, titre"
        aria-label="Chercher un article ou une page"
        autoComplete="off"
        autoFocus
      />
      <ul ref={list}>
        {articles.map((a, i) => (
          <li key={a.code}>
            <Link href={hrefs[i]} onClick={fermer} className={i === ici ? "rv-la" : undefined}>
              <i style={teinte(a.champ)}>
                {a.mini ? (
                  // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire
                  <img src={a.mini} alt="" />
                ) : null}
              </i>
              {a.titre}
              <small>{a.detail}</small>
            </Link>
          </li>
        ))}
        {items === null ? <li className="rv-t">Chargement de vos articles</li> : null}
        {pages.map((p, k) => (
          <li key={p.href}>
            <Link href={p.href} onClick={fermer} className={k + articles.length === ici ? "rv-la" : undefined}>
              {p.label}
            </Link>
          </li>
        ))}
        {items !== null && !hrefs.length ? <li className="rv-t">Aucun résultat</li> : null}
      </ul>
    </dialog>
  );
}
