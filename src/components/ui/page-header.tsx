import type { CSSProperties, ReactNode } from "react";

/** Titre de page : les mots montent l'un après l'autre, puis un trait bleu se dessine dessous. */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: string; description?: ReactNode; actions?: ReactNode }) {
  const words = title.split(/(\s+)/).filter(Boolean);
  let i = 0;
  return (
    <section className="flex flex-wrap items-end gap-3 sm:gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        {eyebrow ? <span className="vd-rise text-[13px] text-subtle">{eyebrow}</span> : null}
        <h1 className="vd-title m-0 text-[24px] leading-tight font-[650] sm:text-[28px] tracking-[-0.025em]" aria-label={title}>
          <span aria-hidden="true">
            {words.map((w, k) =>
              /^\s+$/.test(w) ? (
                " "
              ) : (
                <span key={k} className="vd-w" style={{ "--i": i++ } as CSSProperties}>
                  {w}
                </span>
              ),
            )}
          </span>
          <span className="vd-title-bar" aria-hidden="true" />
        </h1>
        {description ? (
          <p className="vd-rise m-0 max-w-2xl text-sm text-subtle" style={{ "--i": Math.min(i, 8) } as CSSProperties}>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="vd-rise flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto" style={{ "--i": Math.min(i + 1, 9) } as CSSProperties}>
          {actions}
        </div>
      ) : null}
    </section>
  );
}
