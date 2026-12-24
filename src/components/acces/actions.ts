"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lireCode } from "@/lib/acces/essai";
import { createClient } from "@/lib/supabase/server";

export interface RemiseState {
  error?: string;
  percent?: number;
}

/** Utilise un lien de remise reçu, quand on a déjà un compte. */
export async function utiliserRemise(_prev: RemiseState, formData: FormData): Promise<RemiseState> {
  const code = lireCode(String(formData.get("remise") ?? ""));
  if (!code) return { error: "Ce lien n’est pas complet. Copiez-le en entier." };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas encore branchée." };
  const { data, error } = await supabase.rpc("redeem_discount", { p_code: code });
  if (error || !data) return { error: "Ce lien n’est plus valable, ou ne change rien pour vous." };
  revalidatePath("/", "layout");
  return { percent: data };
}

/** Se déconnecte de cet appareil seulement. */
export async function seDeconnecter(): Promise<void> {
  const supabase = await createClient();
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/connexion");
}
