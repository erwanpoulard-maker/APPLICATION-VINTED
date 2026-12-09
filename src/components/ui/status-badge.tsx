import { STATUS_STYLES, type DisplayStatus, type StatusIcon } from "@/lib/domain/status";
import { cn } from "./cn";

function StatusGlyph({ icon }: { icon: StatusIcon }) {
  const p = {
    width: 13,
    height: 13,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (icon) {
    case "dashed":
      return <svg {...p}><circle cx="12" cy="12" r="8" strokeDasharray="3 3" /></svg>;
    case "photos":
      return <svg {...p}><rect x="4" y="6" width="13" height="13" rx="2" /><path d="M8 3h12v12" /></svg>;
    case "check":
      return <svg {...p}><circle cx="12" cy="12" r="8" /><path d="M8.5 12.5l2.5 2.5 4.5-5" /></svg>;
    case "dot":
      return <svg {...p}><circle cx="12" cy="12" r="4" fill="currentColor" /><circle cx="12" cy="12" r="8" /></svg>;
    case "clock":
      return <svg {...p}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>;
    case "bookmark":
      return <svg {...p}><path d="M7 4h10v16l-5-4-5 4z" /></svg>;
    case "pause":
      return <svg {...p}><path d="M9 7v10M15 7v10" /></svg>;
    case "sold":
      return <svg {...p}><path d="M4 12l5 5L20 6" /></svg>;
    case "truck":
      return <svg {...p}><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.5" /><circle cx="17" cy="18" r="1.5" /></svg>;
    case "box":
      return <svg {...p}><path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4" /></svg>;
  }
}

export function StatusBadge({ status, className }: { status: DisplayStatus; className?: string }) {
  const s = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        `tone-${s.tone} inline-flex items-center gap-[5px] rounded-sm border py-0.5 pr-2 pl-1.5 text-xs font-[550] whitespace-nowrap`,
        className,
      )}
    >
      <StatusGlyph icon={s.icon} />
      {s.label}
    </span>
  );
}
