"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Trait } from "@/components/ui/icons";
import { couleurs } from "@/lib/revers/champs";
import { plainText } from "@/lib/advice/blocks";
import { ADVICE_THEMES, themeLabel } from "@/lib/advice/themes";

interface SheetCard {
  slug: string;
  theme: string;
  title: string;
  summary: string;
  body: string;
  tags: string[];
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Liste des fiches : recherche instantanée et filtre par thème. */
export function AdviceIndex({ sheets }: { sheets: SheetCard[] }) {
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<string | null>(null);

  const haystacks = useMemo(
    () => new Map(sheets.map((s) => [s.slug, fold([s.title, s.summary, plainText(s.body), s.tags.join(" ")].join(" "))])),
    [sheets],
  );

  const words = fold(query).split(/\s+/).filter(Boolean);
  const visible = sheets.filter((s) => (!theme || s.theme === theme) && words.every((w) => haystacks.get(s.slug)!.includes(w)));

  const themes = [...ADVICE_THEMES.map((t) => t.key as string), ...new Set(sheets.map((s) => s.theme))].filter(
    (t, i, all) => all.indexOf(t) === i && sheets.some((s) => s.theme === t),
  );

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-4">
        <label className="rv-chercher">
          <Trait name="loupe" />
          <input
            type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Chercher : laine, boost, TVA, sèche-linge…"
          aria-label="Chercher dans les conseils"
          className="rv-nu"
          />
        </label>
        <div className="rv-puces">
          <Chip on={theme === null} onClick={() => setTheme(null)}>
            Tout
          </Chip>
          {themes.map((t) => (
            <Chip key={t} on={theme === t} onClick={() => setTheme(theme === t ? null : t)}>
              {themeLabel(t)}
            </Chip>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rv-h2">Aucune fiche ne correspond.</p>
      ) : (
        themes
          .filter((t) => visible.some((s) => s.theme === t))
          .map((t) => (
            <section key={t} className="rv-rayon" style={couleurs(themes.indexOf(t))}>
              <h2>{themeLabel(t)}</h2>
              <ul>
                {visible
                  .filter((s) => s.theme === t)
                  .map((s) => (
                    <li key={s.slug}>
                      <Link href={`/conseils/${s.slug}`}>
                        <b>{s.title}</b>
                        <span>{s.summary}</span>
                        <Trait name="droite" />
                      </Link>
                    </li>
                  ))}
              </ul>
            </section>
          ))
      )}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="rv-puce"
      data-on={on || undefined}
    >
      {children}
    </button>
  );
}
