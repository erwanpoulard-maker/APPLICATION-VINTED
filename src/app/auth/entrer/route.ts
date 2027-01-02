import { NextResponse, type NextRequest } from "next/server";
import { saveNewPassword, sendPasswordEmail, signInWithPassword, type AuthResult } from "@/lib/auth/service";

/**
 * Connexion, e-mail « choisir un mot de passe » et nouveau mot de passe.
 * Une adresse fixe plutôt que des actions serveur : celles-ci changent de nom à chaque mise en ligne,
 * et une page restée ouverte sur le téléphone affichait alors « This page couldn't load » sans se connecter.
 */
export async function POST(request: NextRequest) {
  // Un autre site ne doit pas pouvoir envoyer ce formulaire à la place de la personne.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let sameSite = false;
  try {
    sameSite = origin != null && new URL(origin).host === host;
  } catch {
    // « null » ou adresse illisible : refusé.
  }
  if (!origin || !sameSite) return NextResponse.json({ error: "Rechargez la page, puis réessayez." }, { status: 403 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Rechargez la page, puis réessayez." }, { status: 400 });
  }
  const intent = formData.get("intent");
  let result: AuthResult;
  if (intent === "email") result = await sendPasswordEmail(formData, origin);
  else if (intent === "nouveau") result = await saveNewPassword(formData);
  else result = await signInWithPassword(formData);

  // Bouton touché avant la fin du chargement : le navigateur envoie le formulaire lui-même et attend une page.
  if (request.headers.get("accept")?.includes("text/html")) {
    const path = result.done ? "/" : `/connexion?erreur=${result.reason ?? "panne"}`;
    return NextResponse.redirect(new URL(path, origin), 303);
  }
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
