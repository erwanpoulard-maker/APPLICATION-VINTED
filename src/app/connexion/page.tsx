import Link from "next/link";
import { Suspense } from "react";
import { LogoV } from "@/components/ui/icons";
import { messageForReason } from "@/lib/auth/messages";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion" };

type SearchParams = Promise<{ erreur?: string }>;

async function LoginFormWithError({ searchParams }: { searchParams: SearchParams }) {
  const { erreur } = await searchParams;
  return <LoginForm linkFailed={erreur === "lien"} initialError={messageForReason(erreur)} />;
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="rv-porte">
      <h1 aria-label="Vendia">
        <LogoV />
        <span aria-hidden="true">ENDIA</span>
      </h1>
      <div className="rv-porte-papier">
        <h2 className="m-0 mb-5 text-[26px] leading-tight font-bold">Ouvrir votre boutique</h2>
        {isSupabaseConfigured ? (
          <Suspense fallback={<LoginForm />}>
            <LoginFormWithError searchParams={searchParams} />
          </Suspense>
        ) : (
          <p className="m-0 bg-warn-soft px-3 py-2 text-sm text-warn-ink">La base de données n’est pas encore branchée. Voir le README pour la configuration.</p>
        )}
        <p className="m-0 mt-6 border-t-2 border-ink pt-4">
          Pas encore de compte ?{" "}
          <Link href="/inscription" className="rv-lien">
            Créer un compte
          </Link>
        </p>
      </div>
    </main>
  );
}
