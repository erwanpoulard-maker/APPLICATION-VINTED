import type { ReactNode } from "react";

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="vd-rise flex flex-col items-center gap-3 rounded-lg border border-dashed border-line-strong bg-surface/80 px-6 py-12 text-center">
      {icon ? <span className="vd-float flex size-10 items-center justify-center rounded-lg bg-pin-soft text-pin-ink">{icon}</span> : null}
      <h3 className="m-0 text-[15px] font-semibold">{title}</h3>
      {children ? <div className="max-w-md text-sm text-subtle">{children}</div> : null}
      {action}
    </div>
  );
}

export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div className={`vd-skeleton rounded-lg ${className}`} aria-hidden="true" />;
}
