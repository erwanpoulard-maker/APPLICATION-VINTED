"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { IconChevronRight } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Chercher : laine, boost, TVA, sèche-linge…"
          aria-label="Chercher dans les conseils"
          className="h-[40px] w-full max-w-md rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-pin focus:shadow-[0_0_0_3px_rgb(14_107_79/0.15)]"
        />
        <div className="flex flex-wrap gap-1.5">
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
        <p className="m-0 text-sm text-subtle">Aucune fiche ne correspond.</p>
      ) : (
        themes
          .filter((t) => visible.some((s) => s.theme === t))
          .map((t) => (
            <section key={t} className="flex flex-col gap-2">
              <h2 className="m-0 text-[13px] font-semibold tracking-wide text-subtle uppercase">{themeLabel(t)}</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-2.5">
                {visible
                  .filter((s) => s.theme === t)
                  .map((s) => (
                    <Link
                      key={s.slug}
                      href={`/conseils/${s.slug}`}
                      className="group flex items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3.5 text-ink no-underline transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-card-hover"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="text-[14.5px] font-semibold">{s.title}</span>
                        <span className="text-[13px] leading-snug text-subtle">{s.summary}</span>
                      </span>
                      <span className="mt-1 text-subtle transition-transform duration-150 group-hover:translate-x-0.5">
                        <IconChevronRight />
                      </span>
                    </Link>
                  ))}
              </div>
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
      className={cn(
        "h-8 rounded-full border px-3 text-[13px] font-[550] transition-colors duration-150",
        on ? "border-pin bg-pin text-white" : "border-line-strong bg-surface text-ink hover:bg-sunken",
      )}
    >
      {children}
    </button>
  );
}
