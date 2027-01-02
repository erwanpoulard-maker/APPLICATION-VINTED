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
  return NextResponse.json(await creerCompte(formData), { headers: { "Cache-Control": "no-store" } });
}
