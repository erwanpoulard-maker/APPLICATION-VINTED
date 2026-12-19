import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import { CountUp } from "./count-up";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "vd-card vd-glow flex min-w-0 flex-col rounded-lg border border-transparent bg-surface shadow-[0_1px_0_#e4dfd6,0_10px_30px_-24px_rgb(11_11_12/0.25)] px-4 py-4 sm:px-5 sm:py-[18px] hover:border-line-strong hover:shadow-card-hover",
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
        "vd-card vd-glow flex min-w-0 flex-col gap-1.5 rounded-lg border px-3.5 py-3 sm:gap-2 sm:px-[18px] sm:py-4",
        dark ? "vd-kpi-dark border-pin bg-pin text-white" : "border-line bg-surface hover:border-line-strong hover:shadow-card-hover",
      )}
    >
      <span className={cn("text-[13px]", dark ? "text-[#dfe3fe]" : "text-subtle")}>{label}</span>
      <span className={cn("text-[40px] leading-[.9] font-extrabold [font-stretch:62%] sm:text-[52px] tracking-[-0.02em] tabular-nums", dark && "text-white")}>
        <span className="vd-kpi-num">{typeof value === "number" || typeof value === "string" ? <CountUp value={value} /> : value}</span>
      </span>
      {hint ? <span className={cn("text-xs", dark ? "text-[#dfe3fe]" : "text-subtle")}>{hint}</span> : null}
    </div>
  );
}
