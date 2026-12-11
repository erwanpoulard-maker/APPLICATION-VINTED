import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="flex flex-wrap items-end gap-3 sm:gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        {eyebrow ? <span className="text-[13px] text-subtle">{eyebrow}</span> : null}
        <h1 className="m-0 text-[24px] leading-tight font-[650] sm:text-[28px] tracking-[-0.025em]">{title}</h1>
        {description ? <p className="m-0 max-w-2xl text-sm text-subtle">{description}</p> : null}
      </div>
      {actions ? <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">{actions}</div> : null}
    </section>
  );
}
