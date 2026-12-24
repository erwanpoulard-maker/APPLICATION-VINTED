/**
 * Protections données au navigateur avec chaque page de Vendia :
 *   - aucune autre page ne peut afficher Vendia dans un cadre (clics volés) ;
 *   - les scripts viennent seulement de Vendia, les données ne partent que vers Vendia et sa base ;
 *   - l'adresse des pages (numéros d'articles) n'est pas transmise aux autres sites.
 *
 * « unsafe-inline » reste nécessaire pour les scripts : Next.js en écrit dans les pages
 * préparées à l'avance, où un jeton par visite n'est pas possible.
 */
export function securityHeaders(supabaseUrl: string | undefined, dev = false): { key: string; value: string }[] {
  let base = "";
  let live = "";
  if (supabaseUrl) {
    const u = new URL(supabaseUrl);
    base = u.origin;
    live = `${u.protocol === "https:" ? "wss" : "ws"}://${u.host}`;
  }
  const csp = [
    "default-src 'self'",
    // wasm : détourage des photos ; blob : lecture des photos iPhone (HEIC) hors de la page.
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:${dev ? " 'unsafe-eval'" : ""}`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    // Les images des produits suivis viennent de plusieurs adresses Temu.
    `img-src 'self' data: blob: https: ${base}`.trim(),
    `connect-src 'self' data: blob: ${base} ${live}${dev ? " ws:" : ""}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ];
}
