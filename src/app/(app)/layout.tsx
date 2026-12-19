import { Suspense } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Topbar } from "@/components/layout/topbar";
import { SetupNotice } from "@/components/layout/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ExtensionBanner } from "@/components/extension/extension-banner";
import { LabelInbox } from "@/components/extension/label-inbox";
import { VintedAccountWatch } from "@/components/extension/vinted-account-watch";
import { LiveSync } from "@/components/layout/live-sync";
import { SectionTabs } from "@/components/layout/section-tabs";
import { PostingPath } from "@/components/layout/posting-path";
import { IntroOnce } from "@/components/layout/intro-once";
import { ShopSwitcher } from "@/components/layout/shop-switcher";
import { ShopBanner } from "@/components/layout/shop-banner";
import { StockBanner } from "@/components/stock/stock-banner";
import { Ambient } from "@/components/ui/ambient";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Ambient />
      <Suspense fallback={null}>
        <IntroOnce />
      </Suspense>
      <MobileNav />
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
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
        <div className="flex w-full max-w-[1240px] flex-col gap-6 px-4 pt-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:px-5 md:px-8 md:pt-7 md:pb-12">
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
          <Suspense fallback={null}>
            <PostingPath />
          </Suspense>
          <SectionTabs />
          {children}
        </div>
        {isSupabaseConfigured ? (
          <Suspense fallback={null}>
            <LiveSync />
          </Suspense>
        ) : null}
      </main>
    </div>
  );
}
