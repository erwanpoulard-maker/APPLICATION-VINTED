import type { ReactNode } from "react";

/** Rien à montrer : un aplat de couleur, une phrase, une action. */
export function EmptyState({ title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-[260px] flex-col items-start gap-3 bg-lilas px-6 py-7 text-ink sm:px-8">
      <h3 className="rv-x m-0 max-w-[14em] text-[clamp(28px,3.4vw,48px)] leading-[.96]! text-balance">{title}</h3>
      {children ? <div className="max-w-[36em] text-base">{children}</div> : null}
      {action ? <div className="mt-auto pt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div className={`vd-skeleton ${className}`} aria-hidden="true" />;
}
