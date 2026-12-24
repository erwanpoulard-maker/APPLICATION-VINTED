import type { SVGProps } from "react";

/** Icônes au trait de la maquette (24 × 24, trait 1,7). */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 17, strokeWidth = 1.7, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    ...rest,
  };
}

export const IconDashboard = (p: IconProps) => (
  <svg {...base(p)}><path d="M3 13h7V3H3zM14 21h7V11h-7zM3 21h7v-4H3zM14 7h7V3h-7z" /></svg>
);
export const IconImport = (p: IconProps) => (
  <svg {...base(p)}><path d="M12 3v12M7 10l5 5 5-5M4 19h16" /></svg>
);
export const IconGroups = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </svg>
);
export const IconList = (p: IconProps) => (
  <svg {...base(p)}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
);
export const IconSheet = (p: IconProps) => (
  <svg {...base(p)}><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
);
export const IconRuler = (p: IconProps) => (
  <svg {...base(p)}><path d="M3 17L17 3l4 4L7 21z" /><path d="M7 13l2 2M10 10l2 2M13 7l2 2" /></svg>
);
export const IconBell = (p: IconProps) => (
  <svg {...base(p)}><path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 004 0" /></svg>
);
export const IconPalette = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="8.5" cy="10" r="1.2" />
    <circle cx="12" cy="7.5" r="1.2" />
    <circle cx="15.5" cy="10" r="1.2" />
  </svg>
);
export const IconSettings = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" />
  </svg>
);
export const IconSearch = (p: IconProps) => (
  <svg {...base({ size: 15, strokeWidth: 1.8, ...p })}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
);
export const IconPlus = (p: IconProps) => (
  <svg {...base({ size: 16, strokeWidth: 1.8, ...p })}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconClock = (p: IconProps) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>
);
export const IconCheckCircle = (p: IconProps) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8" /><path d="M8.5 12.5l2.5 2.5 4.5-5" /></svg>
);
export const IconAlert = (p: IconProps) => (
  <svg {...base({ size: 12, strokeWidth: 2, ...p })}><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>
);
export const IconTrash = (p: IconProps) => (
  <svg {...base(p)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
);
export const IconFile = (p: IconProps) => (
  <svg {...base(p)}><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /></svg>
);
export const IconBook = (p: IconProps) => (
  <svg {...base(p)}><path d="M5 6a2 2 0 0 1 2-2h12v13H7a2 2 0 0 0-2 2z" /><path d="M5 19a2 2 0 0 0 2 2h12v-4M9 8h6" /></svg>
);
export const IconCalendar = (p: IconProps) => (
  <svg {...base(p)}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);
export const IconChevronRight = (p: IconProps) => (
  <svg {...base({ size: 14, ...p })}><path d="M9 6l6 6-6 6" /></svg>
);

/** Logo Vendia : le V au coin replié (revers), sur tuile bleu Klein. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" rx="22" fill="#1D33F0" />
      <g transform="translate(17 18) scale(.66)">
        <polygon points="35.0,14.0 50,57 65,14 90,14 59,87 41,87 20.5,38.8" fill="#FFFFFF" />
        <polygon points="35.0,14.0 20.5,38.8 47.3,35.7" fill="#0B0B0C" />
      </g>
    </svg>
  );
}
export const IconBox = (p: IconProps) => (
  <svg {...base(p)}><path d="M3 8l9-5 9 5v8l-9 5-9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></svg>
);
export const IconSend = (p: IconProps) => (
  <svg {...base(p)}><path d="M21 3L10 14" /><path d="M21 3l-7 18-4-7-7-4z" /></svg>
);
export const IconChat = (p: IconProps) => (
  <svg {...base(p)}><path d="M4 5h16v11H9l-5 4z" /></svg>
);
export const IconPrint = (p: IconProps) => (
  <svg {...base(p)}><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></svg>
);
export const IconEuro = (p: IconProps) => (
  <svg {...base(p)}><path d="M18 6.5A7 7 0 1 0 18 17.5" /><path d="M4 10h10M4 14h10" /></svg>
);
export const IconChart = (p: IconProps) => (
  <svg {...base(p)}><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></svg>
);
export const IconLayers = (p: IconProps) => (
  <svg {...base(p)}><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></svg>
);

/** Icônes de la charte « Le revers » : traits épais, bouts carrés. */
const TRAITS = {
  gauche: "M15 4l-8 8 8 8",
  droite: "M9 4l8 8-8 8",
  loupe: "M11 4a7 7 0 100 14 7 7 0 000-14zM16.5 16.5L21 21",
  plus: "M12 4v16M4 12h16",
  maison: "M4 11l8-7 8 7v9H4z",
  mur: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  envoi: "M3 12L21 4l-6 17-4-7z",
  euro: "M19 6a8 8 0 100 12M3 10h11M3 14h11",
  menu: "M4 6h16M4 12h16M4 18h16",
  fermer: "M5 5l14 14M19 5L5 19",
  deplacer: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4",
  couper: "M12 3v18M4 7v10M20 7v10",
  etoile: "M12 4l2.4 5.4 5.9.6-4.4 3.9 1.3 5.8L12 16.7l-5.2 3 1.3-5.8L3.7 10l5.9-.6z",
  corbeille: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  tourner: "M19 12a7 7 0 11-2.2-5.1M19 4v4h-4",
} as const;
export type TraitName = keyof typeof TRAITS;

export function Trait({ name, size = 22, className }: { name: TraitName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="square" aria-hidden="true" className={className}>
      <path d={TRAITS[name]} />
    </svg>
  );
}

/** Le V du logo seul, sans sa tuile : il remplace la lettre dans le mot VENDIA. */
export function LogoV({ className, fill = "#FFFFFF", fold = "#0A0A14" }: { className?: string; fill?: string; fold?: string }) {
  return (
    <svg viewBox="20.5 14 69.5 73" aria-hidden="true" className={className}>
      <polygon points="35,14 50,57 65,14 90,14 59,87 41,87 20.5,38.8" fill={fill} />
      <polygon points="35,14 20.5,38.8 47.3,35.7" fill={fold} />
    </svg>
  );
}
