import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-lg border border-line bg-surface px-5 py-[18px] transition-[box-shadow,border-color] duration-200 hover:border-line-strong hover:shadow-card-hover",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3.5 flex flex-wrap items-baseline gap-2">
      <h2 className="m-0 text-[15px] font-semibold">{children}</h2>
      {aside ? <span className="text-xs text-subtle">{aside}</span> : null}
    </div>
  );
}

export function Kpi({ label, value, hint, dark = false }: { label: string; value: ReactNode; hint?: ReactNode; dark?: boolean }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border px-[18px] py-4",
        dark ? "border-forest bg-forest text-[#e6f2ed]" : "border-line bg-surface",
      )}
    >
      <span className={cn("text-[13px]", dark ? "text-[#a9bbb1]" : "text-subtle")}>{label}</span>
      <span className={cn("text-[30px] font-[650] tracking-[-0.03em] tabular-nums", dark && "text-white")}>{value}</span>
      {hint ? <span className={cn("text-xs", dark ? "text-[#a9bbb1]" : "text-subtle")}>{hint}</span> : null}
    </div>
  );
}
