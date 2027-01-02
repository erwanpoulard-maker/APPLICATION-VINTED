import type { AuthResult } from "./service";

/** Envoie un formulaire de connexion. Répond toujours par une phrase claire, même sans réseau. */
export async function sendAuth(intent: "connexion" | "email" | "nouveau", fields: Record<string, string>): Promise<AuthResult> {
  const body = new FormData();
  body.set("intent", intent);
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  try {
    const response = await fetch("/auth/entrer", { method: "POST", body, cache: "no-store" });
    return (await response.json()) as AuthResult;
  } catch {
    return { error: "Vendia ne répond pas. Vérifiez votre connexion internet, puis réessayez." };
  }
}
