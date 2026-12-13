// Hide the dated gift suggestion on cached pages after 22 December in Melbourne.
(() => {
  let timer;
  function refresh() {
    clearTimeout(timer);
    let next = Infinity;
    const now = Date.now();
    document.querySelectorAll("[data-delivery-gift-until]").forEach(suggestion => {
      const expires = Date.parse(suggestion.dataset.deliveryGiftUntil);
      if (!Number.isFinite(expires)) return;
      suggestion.hidden = now >= expires;
      if (!suggestion.hidden) next = Math.min(next, expires - now);
    });
    if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next, 2147483647));
  }
  refresh();
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
})();
