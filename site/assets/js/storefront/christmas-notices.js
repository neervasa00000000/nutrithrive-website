// Expire cached notices at midnight after 22 December in Melbourne, even without a rebuild.
(() => {
  let timer;
  function refresh() {
    clearTimeout(timer);
    let next = Infinity;
    const now = Date.now();
    document.querySelectorAll("[data-christmas-notice]").forEach(notice => {
      const expires = Date.parse(notice.dataset.hideAt);
      if (!Number.isFinite(expires)) return;
      notice.hidden = now >= expires;
      if (!notice.hidden) next = Math.min(next, expires - now);
    });
    if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next, 2147483647));
  }
  refresh();
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
})();
