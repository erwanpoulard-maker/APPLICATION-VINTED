import {
  IconBell,
  IconBook,
  IconBox,
  IconSend,
  IconChat,
  IconPrint,
  IconEuro,
  IconLayers,
  IconChart,
  IconCalendar,
  IconDashboard,
  IconGroups,
  IconImport,
  IconList,
  IconRuler,
  IconSettings,
} from "@/components/ui/icons";
import type { NavIcon } from "./nav-items";

/** Toutes les icônes de pages (le menu n'en utilise qu'une partie). */
export const NAV_ICONS: Record<NavIcon | (string & {}), typeof IconDashboard> = {
  dashboard: IconDashboard,
  import: IconImport,
  groups: IconGroups,
  list: IconList,
  ruler: IconRuler,
  bell: IconBell,
  book: IconBook,
  calendar: IconCalendar,
  settings: IconSettings,
  box: IconBox,
  send: IconSend,
  chat: IconChat,
  print: IconPrint,
  euro: IconEuro,
  layers: IconLayers,
  chart: IconChart,
};
