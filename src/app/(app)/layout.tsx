import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { SetupNotice } from "@/components/layout/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <Topbar notice={isSupabaseConfigured ? null : <SetupNotice />} />
        <div className="flex w-full max-w-[1240px] flex-col gap-6 px-5 pt-7 pb-12 md:px-8">{children}</div>
      </main>
    </div>
  );
}
