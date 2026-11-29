// === SOS ECONOMIE – BOOT SEQUENCE v2 ===
// Auteur : THE DROWNED LANDS
//
// RÔLE : attendre le menu du thème (sj-*), puis lancer EcoUI.coreInit.
// Chargé en DERNIER, après eco-config, eco-core, eco-ui et eco-gain.
// [v2] préfixe de log [SOS] ; comportement inchangé.

(function(){

  const { warn, err, createErrorBanner, MENU_SELECTOR, RETRY_INTERVAL_MS, RETRY_MAX } = window.EcoCore;
  const { coreInit } = window.EcoUI;

  // ---------- BOOT (wait menu) ----------
  let tries = 0;
  const timer = setInterval(async () => {
    tries++;
    const menu = document.querySelector(MENU_SELECTOR);
    if (menu) {
      clearInterval(timer);
      try { await coreInit(); } catch (e) { err("coreInit", e); }
    } else if (tries >= RETRY_MAX) {
      clearInterval(timer);
      warn("menu not found");
      document.body.prepend(createErrorBanner(window.EcoConfig.TEXTES.ui.menuIntrouvable));
    }
  }, RETRY_INTERVAL_MS);

  console.log("[SOS] eco-boot prêt");

})();
