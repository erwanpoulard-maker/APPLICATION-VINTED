/** Services de notification des navigateurs (Apple, Google, Mozilla, Microsoft) : aucune autre adresse n'est acceptée. */
const PUSH_HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

/**
 * Vérifiée à l'abonnement ET à l'envoi : la table des abonnements se remplit aussi sans passer
 * par Vendia, et le serveur ne doit jamais appeler une adresse choisie par quelqu'un.
 */
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && PUSH_HOSTS.some((re) => re.test(u.hostname.toLowerCase()));
  } catch {
    return false;
  }
}
