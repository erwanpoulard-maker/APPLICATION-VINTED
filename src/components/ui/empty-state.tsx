import type { ReactNode } from "react";

/** Rien à montrer : une phrase, une action, sans aplat de couleur. */
export function EmptyState({ title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 bg-sunken px-6 py-7 text-ink sm:px-8">
      <h3 className="m-0 text-[22px] leading-tight font-bold text-balance">{title}</h3>
      {children ? <div className="max-w-[36em] text-base">{children}</div> : null}
      {action ? <div className="pt-3">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div className={`vd-skeleton ${className}`} aria-hidden="true" />;
}
