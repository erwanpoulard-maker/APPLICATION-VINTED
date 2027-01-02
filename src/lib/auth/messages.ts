interface AuthProblem {
  code?: string;
  status?: number;
}

/** Dit ce qui s'est vraiment passé, sans accuser le mot de passe quand le problème est ailleurs. */
export function loginErrorMessage({ code, status }: AuthProblem): string {
  if (code === "invalid_credentials") {
    return "Ce mot de passe n’est pas celui enregistré pour cette adresse. Vous l’avez oublié, ou jamais choisi ? Appuyez sur « Choisir un nouveau mot de passe » juste en dessous. Ou, sur l’ordinateur où Vendia est déjà ouvert : Réglages, puis « Mot de passe ».";
  }
  if (status === 429 || code === "over_request_rate_limit") return "Trop d’essais à la suite. Attendez quelques minutes, puis réessayez.";
  if (code === "email_not_confirmed") return "Cette adresse n’est pas encore confirmée. Appuyez sur « Choisir un nouveau mot de passe » pour recevoir un e-mail.";
  return "La connexion n’a pas abouti, mais ce n’est pas votre mot de passe. Réessayez dans un instant.";
}

export type LoginReason = "mdp" | "essais" | "panne";

export function loginReason({ code, status }: AuthProblem): LoginReason {
  if (code === "invalid_credentials" || code === "email_not_confirmed") return "mdp";
  if (status === 429 || code === "over_request_rate_limit") return "essais";
  return "panne";
}

/** Phrase affichée au retour sur /connexion?erreur=… ; une valeur inconnue n'affiche rien. */
export function messageForReason(reason: string | undefined): string | undefined {
  if (reason === "mdp") return loginErrorMessage({ code: "invalid_credentials" });
  if (reason === "essais") return loginErrorMessage({ status: 429 });
  if (reason === "panne") return loginErrorMessage({});
  return undefined;
}

export function resetErrorMessage({ code, status }: AuthProblem): string {
  if (code === "over_email_send_rate_limit" || status === 429) {
    return "Un e-mail vient déjà de partir. Regardez votre boîte (et les indésirables), ou réessayez dans une heure.";
  }
  return "L’e-mail n’est pas parti. Réessayez dans un instant.";
}

export type LinkContent = { ok: true; accessToken: string; refreshToken: string; email: string | null } | { ok: false };

/** Lit ce que le lien de l'e-mail dépose après le # de l'adresse. */
export function readLinkHash(hash: string): LinkContent {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken || !refreshToken) return { ok: false };
  let email: string | null = null;
  try {
    const payload = JSON.parse(atob(accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof payload.email === "string") email = payload.email;
  } catch {
    // Jeton illisible : le serveur le refusera, l'adresse n'est ici que pour l'affichage.
  }
  return { ok: true, accessToken, refreshToken, email };
}
