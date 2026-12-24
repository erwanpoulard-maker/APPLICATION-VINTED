import type { ReactNode } from "react";

/** Titre de page : un mot immense, une phrase, et les actions à droite. */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="flex flex-wrap items-end gap-x-8 gap-y-5">
      <div className="flex min-w-0 flex-[1_1_420px] flex-col">
        {eyebrow ? <span className="mb-2 text-sm font-bold">{eyebrow}</span> : null}
        <h1 className="rv-titre">{title}</h1>
        {description ? <p className="m-0 mt-4 max-w-[44em] text-base text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{actions}</div> : null}
    </section>
  );
}
