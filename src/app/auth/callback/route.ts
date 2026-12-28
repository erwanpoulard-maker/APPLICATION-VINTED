import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Retour des liens reçus par e-mail.
 * Lien « choisir un mot de passe » : les jetons sont après le #, que le serveur ne voit pas ;
 * le navigateur les garde pendant la redirection et /connexion/nouveau les lit.
 * Ancien lien de connexion : un ?code= à échanger contre une session.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/connexion/nouveau", request.url));
  const supabase = await createClient();
  if (supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.redirect(new URL("/connexion?erreur=lien", request.url));
}
