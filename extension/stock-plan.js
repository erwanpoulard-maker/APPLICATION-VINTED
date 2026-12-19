// Vendia · calendrier du suivi du stock (quel produit vérifier, et quand).
// Chaque produit est revérifié après l'intervalle choisi dans Vendia (6 h par défaut), avancé d'un
// petit décalage propre au produit pour que les vérifications ne tombent pas toutes en même temps.
(function (root) {
  "use strict";
  const HOUR = 3600e3;

  function hash(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  const everyMs = (p) => Math.min(48, Math.max(1, Number(p && p.hours) || 6)) * HOUR;

  /** Dernière vérification connue : celle rangée dans Vendia ou celle faite ici, la plus récente. */
  function lastCheck(p, local) {
    const server = p.checkedAt ? Date.parse(p.checkedAt) || 0 : 0;
    const mine = local && local[p.id] ? Number(local[p.id]) || 0 : 0;
    return Math.max(server, mine);
  }

  /** Moment où le produit doit être revérifié (0 = jamais vérifié : tout de suite). */
  function dueAt(p, last) {
    if (!last) return 0;
    const every = everyMs(p);
    return last + every - (hash(String(p.id)) % Math.round(every * 0.1));
  }

  /** Le produit le plus en retard, ou null si aucun n'est dû. */
  function nextDue(list, local, now) {
    let best = null;
    let bestAt = Infinity;
    for (const p of list || []) {
      if (!p || !p.id || !p.url) continue;
      const at = dueAt(p, lastCheck(p, local));
      if (at <= now && at < bestAt) {
        best = p;
        bestAt = at;
      }
    }
    return best;
  }

  /** Pour réessayer un produit dans `delayMs` (page illisible et onglet impossible maintenant). */
  function retryMark(p, now, delayMs) {
    return now - everyMs(p) + delayMs + (hash(String(p.id)) % Math.round(everyMs(p) * 0.1));
  }

  function dayKey(now) {
    const d = new Date(now);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  root.VendiaStockPlan = { HOUR, everyMs, lastCheck, dueAt, nextDue, retryMark, dayKey };
})(typeof self !== "undefined" ? self : this);
