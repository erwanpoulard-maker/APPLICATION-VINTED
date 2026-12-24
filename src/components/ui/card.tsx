import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import { CountUp } from "./count-up";

/** Une rubrique : un trait d'encre au-dessus, pas de boîte. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rv-carte flex min-w-0 flex-col", className)} {...props} />;
}

export function CardTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="m-0 text-[20px] leading-tight font-bold">{children}</h2>
      {aside ? <span className="text-xs text-subtle">{aside}</span> : null}
    </div>
  );
}

/** Un chiffre, en très grand. `dark` : le chiffre qui compte le plus, en bleu. */
export function Kpi({ label, value, hint, dark = false }: { label: string; value: ReactNode; hint?: ReactNode; dark?: boolean }) {
  return (
    <div className="rv-carte flex min-w-0 flex-col gap-1">
      <span className="text-sm font-bold">{label}</span>
      <span className={cn("rv-x rv-num text-[clamp(38px,4.4vw,68px)] leading-[.95]!", dark && "text-pin")}>
        {typeof value === "number" || typeof value === "string" ? <CountUp value={value} /> : value}
      </span>
      {hint ? <span className="text-xs text-subtle">{hint}</span> : null}
    </div>
  );
}
