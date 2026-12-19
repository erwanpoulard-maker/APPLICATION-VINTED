// Vendia · données de la page produit Temu, côté page (monde « MAIN »).
// Certaines pages Temu construisent leurs données après le chargement : ce petit script les lit
// dans « window.rawData » et les passe à temu-stock.js (même onglet). Il ne change rien sur la page.
(() => {
  if (!/-g-\d{6,20}\.html|[?&]goods_id=\d{6,20}/.test(location.href)) return;
  let tries = 0;
  const send = () => {
    try {
      const store = window.rawData && window.rawData.store;
      if (!store) return false;
      const price = store.moduleMap && store.moduleMap.priceModule && store.moduleMap.priceModule.data;
      const pick = JSON.parse(
        JSON.stringify({
          error: store.error || null,
          goods: store.goods || null,
          sku: Array.isArray(store.sku) ? store.sku : null,
          moduleMap: price ? { priceModule: { data: { skuTrackInfo: price.skuTrackInfo || null } } } : null,
        }),
      );
      window.postMessage({ source: "vendia-temu-main", store: pick }, location.origin);
      return true;
    } catch {
      return false;
    }
  };
  const loop = () => {
    if (send() || ++tries > 10) return;
    setTimeout(loop, 1000);
  };
  loop();
})();
