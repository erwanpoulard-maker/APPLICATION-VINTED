import { connection } from "next/server";

/** L'heure du calcul : la page est alors rendue à chaque visite. */
export async function maintenant(): Promise<number> {
  await connection();
  return Date.now();
}
