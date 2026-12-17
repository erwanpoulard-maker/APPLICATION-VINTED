import { LogoMark } from "@/components/ui/icons";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-forest p-6">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-xl bg-surface p-8 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <span className="text-[24px] leading-none font-extrabold tracking-[-0.01em] [font-stretch:72%]">vendia</span>
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[22px] font-[650] tracking-[-0.02em]">Connexion à votre atelier</h1>
          <p className="m-0 text-sm text-subtle">Recevez un lien de connexion par e-mail, sans mot de passe.</p>
        </div>
        {isSupabaseConfigured ? (
          <LoginForm />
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
