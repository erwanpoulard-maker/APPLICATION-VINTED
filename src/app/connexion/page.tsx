import { Suspense } from "react";
import { LogoMark } from "@/components/ui/icons";
import { Ambient } from "@/components/ui/ambient";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion" };

type SearchParams = Promise<{ erreur?: string }>;

async function LoginFormWithError({ searchParams }: { searchParams: SearchParams }) {
  const { erreur } = await searchParams;
  return <LoginForm linkFailed={erreur === "lien"} />;
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center bg-forest p-6">
      <Ambient dark />
      <div className="vd-rise flex w-full max-w-sm flex-col gap-6 rounded-[28px] border border-white/60 bg-white/90 p-8 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)] backdrop-blur-xl">
        <div className="vd-rise flex items-center gap-2.5" style={{ "--i": 2 } as React.CSSProperties}>
          <LogoMark />
          <span className="text-[24px] leading-none font-extrabold tracking-[-0.01em] [font-stretch:72%]">vendia</span>
        </div>
        <div className="vd-rise flex flex-col gap-1" style={{ "--i": 3 } as React.CSSProperties}>
          <h1 className="m-0 text-[22px] font-[650] tracking-[-0.02em]">Connexion à votre atelier</h1>
          <p className="m-0 text-sm text-subtle">Recevez un code de connexion par e-mail, sans mot de passe.</p>
        </div>
        {isSupabaseConfigured ? (
          <Suspense fallback={<LoginForm />}>
            <LoginFormWithError searchParams={searchParams} />
          </Suspense>
        ) : (
          <p className="m-0 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">
            La base de données n’est pas encore branchée. Voir le README pour la configuration.
          </p>
        )}
        <a href="/bienvenue#revoir" className="text-center text-sm font-semibold text-pin-ink">Découvrir Vendia en 30 secondes →</a>
      </div>
    </main>
  );
}
