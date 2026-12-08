/** Runs before paint so a phone reload cannot restore the previous scroll offset (decision 78). */
export const MOBILE_REFRESH_TOP_SCRIPT = `(function(){
  try {
    var phone = window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 767px)").matches;
    if (!phone) return;
    var nav = performance.getEntriesByType("navigation")[0];
    if (!nav || nav.type !== "reload") return;
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
  } catch (e) {}
})();`;
