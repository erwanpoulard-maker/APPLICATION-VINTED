import { Suspense } from "react";
import { Topbar } from "@/components/layout/topbar";
import { SetupNotice } from "@/components/layout/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { EnvoiVinted } from "@/components/extension/envoi-vinted";
import { ExtensionBanner } from "@/components/extension/extension-banner";
import { MannequinEnAttente } from "@/components/extension/mannequin-en-attente";
import { LabelInbox } from "@/components/extension/label-inbox";
import { SerieBandeau } from "@/components/extension/serie-bandeau";
import { VintedAccountWatch } from "@/components/extension/vinted-account-watch";
import { EnHaut } from "@/components/layout/en-haut";
import { LiveSync } from "@/components/layout/live-sync";
import { SectionTabs } from "@/components/layout/section-tabs";
import { ShopSwitcher } from "@/components/layout/shop-switcher";
import { ShopBanner } from "@/components/layout/shop-banner";
import { Toasts } from "@/components/ui/toast";
import { StockBanner } from "@/components/stock/stock-banner";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <EnvoiVinted>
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
            <SerieBandeau />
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
          {isSupabaseConfigured ? <MannequinEnAttente /> : null}
        </div>
        <SectionTabs />
        {children}
      </main>
      <Suspense fallback={null}>
        <EnHaut />
      </Suspense>
      <Toasts />
      {isSupabaseConfigured ? (
        <Suspense fallback={null}>
          <LiveSync />
        </Suspense>
      ) : null}
    </EnvoiVinted>
  );
}
