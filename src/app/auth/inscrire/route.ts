import { NextResponse, type NextRequest } from "next/server";
import { creerCompte } from "@/lib/acces/inscription";

/**
 * Création de compte. Une adresse fixe plutôt qu'une action serveur : celle-ci change de nom
 * à chaque mise en ligne, et une page restée ouverte ne marcherait plus.
 */
export async function POST(request: NextRequest) {
  const refus = (status: number) => NextResponse.json({ error: "Rechargez la page, puis réessayez." }, { status });
  // Un autre site ne doit pas pouvoir envoyer ce formulaire à la place de la personne.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return refus(403);

  const formData = await request.formData().catch(() => null);
  if (!formData) return refus(400);
  const resultat = await creerCompte(formData);

  // Bouton touché avant la fin du chargement : le navigateur envoie le formulaire lui-même et attend une page.
  if (request.headers.get("accept")?.includes("text/html")) {
    const suite = new URL(resultat.done ? "/" : "/inscription", origin);
    if (!resultat.done) {
      const remise = formData.get("remise");
      if (typeof remise === "string" && remise) suite.searchParams.set("remise", remise);
      suite.searchParams.set("suite", resultat.existe ? "existe" : resultat.confirmer ? "confirmer" : "echec");
    }
    return NextResponse.redirect(suite, { status: 303, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(resultat, { headers: { "Cache-Control": "no-store" } });
}
