import { Suspense } from "react";
import { AccesProvider } from "@/components/acces/contexte";
import { BandeauEssai } from "@/components/acces/bandeau-essai";
import { getAcces } from "@/lib/acces/acces";
import { Topbar } from "@/components/layout/topbar";
import { SetupNotice } from "@/components/layout/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ExtensionBanner } from "@/components/extension/extension-banner";
import { LabelInbox } from "@/components/extension/label-inbox";
import { VintedAccountWatch } from "@/components/extension/vinted-account-watch";
import { LiveSync } from "@/components/layout/live-sync";
import { SectionTabs } from "@/components/layout/section-tabs";
import { ShopSwitcher } from "@/components/layout/shop-switcher";
import { ShopBanner } from "@/components/layout/shop-banner";
import { Toasts } from "@/components/ui/toast";
import { StockBanner } from "@/components/stock/stock-banner";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AccesProvider interne={getAcces().then((a) => a.interne)}>
      <Topbar
        notice={isSupabaseConfigured ? null : <SetupNotice />}
        shop={
          isSupabaseConfigured ? (
            <Suspense fallback={null}>
              <ShopSwitcher />
            </Suspense>
          ) : null
        }
      />
      <main>
        <div className="rv-bandeaux">
          <Suspense fallback={null}>
            <BandeauEssai />
          </Suspense>
          {isSupabaseConfigured ? (
            <Suspense fallback={null}>
              <ShopBanner />
            </Suspense>
          ) : null}
          {isSupabaseConfigured ? (
            <Suspense fallback={null}>
              <StockBanner />
            </Suspense>
          ) : null}
          <Suspense fallback={null}>
            <ExtensionBanner />
          </Suspense>
          <VintedAccountWatch />
          <LabelInbox />
        </div>
        <SectionTabs />
        {children}
      </main>
      <Toasts />
      {isSupabaseConfigured ? (
        <Suspense fallback={null}>
          <LiveSync />
        </Suspense>
      ) : null}
    </AccesProvider>
  );
}
