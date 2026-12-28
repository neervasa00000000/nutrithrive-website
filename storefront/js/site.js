const CART_KEY = "nt-storefront-cart";
const VIEWED_KEY = "nt-storefront-viewed";
const ASSET_VERSION = "20260831-2";
const GOOGLE_MEASUREMENT_ID = "G-WH21SW75WP";
const ANALYTICS_ENABLED = ["nutrithrive.com.au", "www.nutrithrive.com.au"].includes(window.location?.hostname);

window.dataLayer = window.dataLayer || [];
window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };

function loadOptionalScript(src, id) {
  if (document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.src = src;
  script.async = true;
  document.head.appendChild(script);
}

function loadGoogleAnalytics() {
  if (!ANALYTICS_ENABLED || document.getElementById("nt-google-analytics")) return;
  const debugMode = new URLSearchParams(window.location.search).get("debug_mode") === "1";
  window.gtag("js", new Date());
  window.gtag("config", GOOGLE_MEASUREMENT_ID, {
    anonymize_ip: true,
    allow_google_signals: false,
    ...(debugMode ? { debug_mode: true } : {}),
  });
  loadOptionalScript(`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_MEASUREMENT_ID}`, "nt-google-analytics");
  window.dispatchEvent(new CustomEvent("nt-analytics-ready"));
}

loadGoogleAnalytics();

function freshAsset(url) {
  if (!url || !url.startsWith("/assets/") || url.includes("?v=")) return url;
  return `${url}?v=${ASSET_VERSION}`;
}

function productThumbnail(image) {
  if (typeof image !== "string" || !image.includes("/assets/images/product_webp/") || /-card-\d+\.webp/.test(image)) return image;
  return image.replace(/\.webp(?=\?|$)/, "-card-320.webp");
}

const icons = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 7h15l-1.4 8.2a2 2 0 0 1-2 1.6H9.2a2 2 0 0 1-2-1.6L6 7Z"/><path d="M6 7 5 4H2"/><circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

function money(n) {
  return `$${Number(n).toFixed(2)}`;
}

function analyticsItem(item, quantity) {
  if (!item) return null;
  const qty = Number(quantity || item.qty || item.quantity || 1);
  return {
    item_id: String(item.sku || item.id || "nutrithrive-product").slice(0, 100),
    item_name: String(item.name || "NutriThrive product").slice(0, 100),
    item_brand: "NutriThrive",
    item_variant: String(item.variant || "").slice(0, 100),
    price: Number(item.price || 0),
    quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
  };
}

function analyticsItems(items) {
  return (Array.isArray(items) ? items : [])
    .map((item) => analyticsItem(item))
    .filter(Boolean);
}

function trackEvent(name, params = {}) {
  if (!ANALYTICS_ENABLED || typeof window.gtag !== "function") return false;
  window.gtag("event", name, params);
  return true;
}

function trackEcommerce(name, items, extra = {}) {
  const rows = analyticsItems(items);
  const value = rows.reduce((total, item) => total + item.price * item.quantity, 0);
  // GA4 (G-WH21SW75WP) already sends view_item, add_to_cart, begin_checkout and purchase.
  // TODO: Meta Pixel is not installed. The privacy page says we do not use advertising pixels.
  // Do not add a pixel ID here. If one is approved later, map those same four events only.
  return trackEvent(name, {
    currency: "AUD",
    value: Number(value.toFixed(2)),
    items: rows,
    ...extra,
  });
}

function trackCurrentCommercePage() {
  const listedProducts = [];
  const listedIds = new Set();
  document.querySelectorAll(".product-card [data-add]").forEach((button) => {
    try {
      const product = JSON.parse(button.getAttribute("data-add") || "null");
      if (product?.id && !listedIds.has(product.id)) {
        listedIds.add(product.id);
        listedProducts.push(product);
      }
    } catch {
      /* ignore malformed product data */
    }
  });
  if (listedProducts.length && !window._ntItemListViewSent) {
    const sent = trackEcommerce("view_item_list", listedProducts, {
      item_list_id: location.pathname === "/" ? "homepage-products" : "product-list",
      item_list_name: location.pathname === "/" ? "Homepage products" : "Products",
    });
    if (sent) window._ntItemListViewSent = true;
  }

  if (location.pathname.includes("/products/")) {
    const addBtn = document.querySelector(".pdp [data-add]");
    if (!addBtn) return;
    try {
      const product = JSON.parse(addBtn.getAttribute("data-add") || "null");
      const key = product?.id || "product";
      if (window._ntItemViewSent !== key && trackEcommerce("view_item", [product])) {
        window._ntItemViewSent = key;
      }
    } catch {
      /* ignore malformed product data */
    }
  }
}

function readCart() {
  if (window.Cart?.get) {
    const cart = window.Cart.get() || { items: [] };
    return (cart.items || []).map((item) => ({...item, qty: Number(item.quantity || 1) }));
  }
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || "[]");
  } catch {
    return [];
  }
}

function emitCartChange() {
  window.dispatchEvent(new CustomEvent("nt-cart-change"));
}

function writeCart(items) {
  if (window.Cart?.get && window.Cart?.add) {
    const current = window.Cart.get()?.items || [];
    const nextIds = new Set(items.map((item) => item.id));
    current.forEach((item) => {
      if (!nextIds.has(item.id)) window.Cart.remove(item.id);
    });
    items.forEach((item) => {
      const qty = Number(item.qty || item.quantity || 1);
      const existing = (window.Cart.get()?.items || []).find((row) => row.id === item.id);
      if (existing) window.Cart.updateQuantity(item.id, qty);
      else {
        window.Cart.add({
          ...item,
          quantity: qty,
          weight: Number(item.weight || 0),
        });
      }
    });
    updateCartCount();
    emitCartChange();
    return;
  }
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  updateCartCount();
  emitCartChange();
}

function cartCount() {
  if (window.Cart?.getItemCount) return Number(window.Cart.getItemCount()) || 0;
  return readCart().reduce((n, i) => n + (i.qty || 1), 0);
}

function adoptPreviewCart() {
  if (!window.Cart?.get || !window.Cart?.add) return;
  let preview = [];
  try {
    preview = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
  } catch {
    preview = [];
  }
  localStorage.removeItem(CART_KEY);
  if (!Array.isArray(preview) || !preview.length) return;
  const liveItems = window.Cart.get()?.items || [];
  if (liveItems.length) return;
  preview.forEach((item) => {
    window.Cart.add({
      ...item,
      quantity: Number(item.qty || item.quantity || 1),
      weight: Number(item.weight || 0),
    });
  });
}

function updateCartCount() {
  document.querySelectorAll("[data-cart-count]").forEach((el) => {
    const n = cartCount();
    el.textContent = String(n);
    el.setAttribute("data-empty", n === 0 ? "true" : "false");
  });
}

window.NT = {
  productThumbnail,
  money,
  analyticsItem,
  trackEvent,
  trackEcommerce,
  readCart,
  writeCart,
  addToCart(product, qty = 1) {
    product = {...product, image: freshAsset(product.image) };
    if (window.Cart?.add) {
      window.Cart.add({
        ...product,
        quantity: qty,
        weight: Number(product.weight || 0),
        variant: product.variant || "",
        href: product.href || "",
      });
      updateCartCount();
      emitCartChange();
      announce(`${product.name} added to cart`);
      trackEcommerce("add_to_cart", [{...product, quantity: qty }]);
      return;
    }
    const items = readCart();
    const found = items.find((i) => i.id === product.id);
    if (found) found.qty += qty;
    else items.push({...product, qty });
    writeCart(items);
    announce(`${product.name} added to cart`);
    trackEcommerce("add_to_cart", [{...product, quantity: qty }]);
  },
  setQty(id, qty) {
    if (window.Cart?.updateQuantity) {
      window.Cart.updateQuantity(id, Math.max(1, qty));
      updateCartCount();
      emitCartChange();
      return;
    }
    const items = readCart()
      .map((i) => (i.id === id ? {...i, qty: Math.max(1, qty) } : i))
      .filter((i) => i.qty > 0);
    writeCart(items);
  },
  remove(id) {
    const existing = readCart().find((item) => item.id === id);
    if (window.Cart?.remove) {
      window.Cart.remove(id);
      updateCartCount();
      emitCartChange();
      if (existing) trackEcommerce("remove_from_cart", [existing]);
      return;
    }
    writeCart(readCart().filter((i) => i.id !== id));
    if (existing) trackEcommerce("remove_from_cart", [existing]);
  },
  subtotal() {
    return readCart().reduce((n, i) => n + i.price * i.qty, 0);
  },
};

function recordViewed(product) {
  if (!product?.id) return;
  let ids = [];
  try {
    ids = JSON.parse(localStorage.getItem(VIEWED_KEY) || "[]");
  } catch {
    ids = [];
  }
  ids = [product.id,...ids.filter((id) => id !== product.id)].slice(0, 8);
  localStorage.setItem(VIEWED_KEY, JSON.stringify(ids));
}

function announce(text) {
  const live = document.getElementById("nt-live");
  if (!live) return;
  live.textContent = "";
  requestAnimationFrame(() => {
    live.textContent = text;
  });
}

let searchIndexPromise = null;
function loadSearchIndex(panel) {
  if (Array.isArray(window.NT_SEARCH)) return Promise.resolve();
  if (searchIndexPromise) return searchIndexPromise;
  searchIndexPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = panel.dataset.searchIndex;
    script.async = true;
    script.onload = () => {
      if (Array.isArray(window.NT_SEARCH)) resolve();
      else { script.remove(); searchIndexPromise = null; reject(new Error("Search data unavailable")); }
    };
    script.onerror = () => { script.remove(); searchIndexPromise = null; reject(new Error("Search could not load")); };
    document.head.appendChild(script);
  });
  return searchIndexPromise;
}

function bindHeader() {
  const menuBtn = document.querySelector("[data-menu]");
  const mobile = document.getElementById("nav-mobile");
  if (menuBtn && mobile) {
    const setMenuOpen = (open) => {
      mobile.hidden = !open;
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      menuBtn.innerHTML = open ? icons.close : icons.menu;
    };
    menuBtn.addEventListener("click", () => setMenuOpen(mobile.hidden));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !mobile.hidden) {
        setMenuOpen(false);
        menuBtn.focus();
      }
    });
    window.matchMedia("(max-width: 1100px)").addEventListener("change", () => {
      if (!mobile.hidden) setMenuOpen(false);
    });
    document.querySelector("[data-search]")?.addEventListener("click", () => {
      if (!mobile.hidden) setMenuOpen(false);
    });
  }

  const searchBtn = document.querySelector("[data-search]");
  const panel = document.getElementById("search-panel");
  const input = document.getElementById("search-input");
  const results = document.getElementById("search-results");
  if (searchBtn && panel) {
    const sheet = panel.querySelector(".search-sheet");
    let previouslyFocused = null;
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const close = () => {
      if (panel.hidden) return;
      panel.hidden = true;
      searchBtn.setAttribute("aria-expanded", "false");
      document.body.classList.remove("dialog-open");
      (previouslyFocused || searchBtn).focus();
    };
    searchBtn.addEventListener("click", () => {
      if (!panel.hidden) {
        close();
        return;
      }
      previouslyFocused = document.activeElement;
      panel.hidden = false;
      searchBtn.setAttribute("aria-expanded", "true");
      document.body.classList.add("dialog-open");
      input?.focus();
      if (results && !Array.isArray(window.NT_SEARCH)) results.textContent = "Loading search…";
      loadSearchIndex(panel).then(() => {
        input?.dispatchEvent(new Event("input"));
      }).catch(() => {
        if (results) results.textContent = "Search couldn't load. Close and reopen search to try again.";
      });
    });
    panel.addEventListener("click", (e) => {
      if (e.target === panel) close();
    });
    panel.querySelector("[data-search-close]")?.addEventListener("click", close);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab" || panel.hidden || !sheet) return;
      const focusable = [...sheet.querySelectorAll(focusableSelector)].filter(
        (el) => !el.hidden && el.getAttribute("aria-hidden") !== "true"
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
    input?.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      if (!results) return;
      if (q.length < 2) {
        results.innerHTML = "";
        return;
      }
      const extraNeedle =
        q === "curry" || q === "karipatta" || q.includes("curry leaf")
          ? "dried curry leaves"
          : q === "darjeeling" || q.includes("darjeeling")
            ? "darjeeling black tea"
            : "";
      if (!Array.isArray(window.NT_SEARCH)) { results.textContent = "Loading search…"; return; }
      const hits = window.NT_SEARCH.filter((item) => {
        const hay = `${item.title} ${item.blurb || ""}`.toLowerCase();
        return hay.includes(q) || (extraNeedle && hay.includes(extraNeedle));
      });
      results.replaceChildren();
      if (hits.length) {
        hits.slice(0, 8).forEach((item) => {
          const link = document.createElement("a");
          link.href = item.href;
          const title = document.createElement("strong");
          title.textContent = item.title;
          const kind = document.createElement("span");
          kind.textContent = item.kind;
          link.append(title, kind);
          results.append(link);
        });
      } else {
        const message = document.createElement("p");
        message.textContent = `No matches for “${input.value}”.`;
        results.append(message);
      }
    });
  }

  document.querySelectorAll("[data-add-bundle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.getAttribute("data-add-bundle");
      if (!raw) return;
      try {
        const items = JSON.parse(raw);
        if (!Array.isArray(items) || !items.length) return;
        items.forEach((product) => window.NT.addToCart(product, 1));
        btn.textContent = "Added";
        setTimeout(() => {
          btn.textContent = btn.getAttribute("data-label") || "Add bundle · $57";
        }, 1400);
      } catch (err) {
        console.error("Could not add bundle", err);
      }
    });
  });

  document.querySelectorAll("[data-select-variant]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const select = document.getElementById("variant");
      const id = btn.getAttribute("data-select-variant");
      if (!select || !id) return;
      select.value = id;
      select.dispatchEvent(new Event("change"));
    });
  });

  document.querySelectorAll("[data-subscribe-form]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      if (document.documentElement.dataset.ntLive === "1") return;
      event.preventDefault();
      const email = form.querySelector('input[name="email"]');
      const status = form.querySelector("[data-subscribe-status]");
      if (!email?.checkValidity()) {
        if (status) status.textContent = "Enter a valid email address.";
        email?.focus();
        return;
      }
      const record = {
        email: email.value.trim(),
        offer: "400g every 60 days at $36",
        source: "subscription-waitlist",
        joinedAt: new Date().toISOString(),
        previewOnly: true,
      };
      try {
        const existing = JSON.parse(localStorage.getItem("nt-subscription-waitlist") || "[]");
        existing.push(record);
        localStorage.setItem("nt-subscription-waitlist", JSON.stringify(existing));
      } catch {
        /* storage can be disabled */
      }
      if (status) status.textContent = "You're on the waitlist. This does not start a subscription or take payment.";
      form.reset();
    });
  });

  document.querySelectorAll("[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.getAttribute("data-add");
      if (!raw) return;
      try {
        const product = JSON.parse(raw);
        const qtyEl = document.querySelector("input[data-qty]");
        const qty = qtyEl ? Math.max(1, parseInt(qtyEl.value, 10) || 1) : 1;
        window.NT.addToCart(product, qty);
        recordViewed(product);
        btn.textContent = "Added";
        setTimeout(() => {
          btn.textContent = btn.getAttribute("data-label") || "Add to cart";
        }, 1400);
      } catch (err) {
        console.error("Could not add to cart", err);
      }
    });
  });

  trackCurrentCommercePage();
  window.addEventListener("nt-analytics-ready", trackCurrentCommercePage);
  document.querySelectorAll(".product-card a[href]").forEach((link) => {
    link.addEventListener("click", () => {
      const button = link.closest(".product-card")?.querySelector("[data-add]");
      if (!button) return;
      try {
        const product = JSON.parse(button.getAttribute("data-add") || "null");
        trackEcommerce("select_item", [product], {
          item_list_id: location.pathname === "/" ? "homepage-products" : "product-list",
          item_list_name: location.pathname === "/" ? "Homepage products" : "Products",
        });
      } catch {
        /* ignore malformed product data */
      }
    });
  });

  document.querySelectorAll("[data-select-item]").forEach((link) => {
    link.addEventListener("click", () => {
      const id = link.getAttribute("data-select-item");
      const product = (window.NT_PRODUCTS || []).find((item) => item.id === id);
      if (!product) return;
      trackEcommerce("select_item", [product], {
        item_list_id: "homepage-range",
        item_list_name: "Homepage range",
      });
    });
  });

  document.querySelectorAll("[data-funnel-event]").forEach((element) => {
    element.addEventListener("click", () => {
      trackEvent(element.dataset.funnelEvent, {
        article_slug: element.dataset.article || undefined,
        product_id: element.dataset.product || undefined,
        link_url: element.getAttribute("href") || undefined,
      });
    });
  });

  function productIdFromHref(href) {
    try {
      const url = new URL(href, location.origin);
      if (url.origin !== location.origin) return "";
      const path = url.pathname.replace(/\/+$/, "") || "/";
      const map = {
        "/products/moringa-powder": "moringa-powder",
        "/products/curry-leaves": "curry-leaves",
        "/products/black-tea": "black-tea",
        "/products/moringa-soap": "moringa-soap",
        "/products/gift-pack": "gift-pack",
        "/products/combo-pack": "combo-pack",
        "/products": "shop",
      };
      return map[path] || (window.NT_PRODUCTS || []).find(product =>
        new URL(product.href, location.origin).pathname.replace(/\/+$/, "") === path
      )?.id || "";
    } catch {
      return "";
    }
  }

  function bindBlogProductClicks() {
    if (!location.pathname.includes("/blog/")) return;
    document.addEventListener("click", (event) => {
      const link = event.target?.closest?.("a[href]");
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (!/\/products(\/|$|\?)/.test(href)) return;
      if (link.closest("footer, header,.nav-mobile,.announce,.nav-primary")) return;
      if (!link.closest("main")) return;
      const destination_product = productIdFromHref(href);
      if (!destination_product) return;
      const text = (link.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
      let anchor_text_category = "contextual";
      if (/shop|buy|get |try |order/.test(text)) anchor_text_category = "commercial";
      else if (/review/.test(text)) anchor_text_category = "review";
      else if (/storage|store|brew|recipe|guide/.test(text)) anchor_text_category = "informational";
      trackEvent("blog_product_click", {
        source_page: location.pathname.slice(0, 200),
        destination_url: new URL(href, location.origin).pathname.slice(0, 200),
        destination_product,
        cta_location: link.closest(".blog-product-sidebar") ? "article_sidebar"
          : link.closest(".article-quick-product,.article-next-step") ? "article_early"
          : "article_body",
        cta_type: link.classList.contains("btn") ? "button" : "text_link",
        anchor_text_category,
      });
    });
  }
  bindBlogProductClicks();

  document.querySelectorAll("[data-buy-now]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.getAttribute("data-buy-now");
      if (!raw) return;
      try {
        const product = JSON.parse(raw);
        const qtyEl = document.querySelector("input[data-qty]");
        const qty = qtyEl ? Math.max(1, parseInt(qtyEl.value, 10) || 1) : 1;
        window.NT.addToCart(product, qty);
        location.href = document.documentElement.dataset.ntLive === "1" ? "/payment" : "/cart";
      } catch (err) {
        console.error("Could not buy now", err);
      }
    });
  });

  bindProductGallery();

  document.querySelectorAll("[data-qty-minus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inputEl = document.querySelector("input[data-qty]");
      if (!inputEl) return;
      inputEl.value = String(Math.max(1, (parseInt(inputEl.value, 10) || 1) - 1));
    });
  });
  document.querySelectorAll("[data-qty-plus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inputEl = document.querySelector("input[data-qty]");
      if (!inputEl) return;
      inputEl.value = String(Math.min(20, (parseInt(inputEl.value, 10) || 1) + 1));
    });
  });

  adoptPreviewCart();
  updateCartCount();
  emitCartChange();

  if (location.pathname.includes("/products/")) {
    const addBtn = document.querySelector("[data-add]");
    if (addBtn) {
      try {
        const product = JSON.parse(addBtn.getAttribute("data-add"));
        recordViewed(product);
      } catch {
        /* ignore */
      }
    }
  }
}

function bindProductGallery() {
  const image = document.querySelector("[data-pdp-image]");
  const thumbs = [...document.querySelectorAll("[data-gallery-thumb]")];
  const dialog = document.querySelector("[data-gallery-dialog]");
  if (!image || !thumbs.length || !dialog) return;
  let index = 0;
  const enlarged = dialog.querySelector("[data-gallery-enlarged]");
  function show(next) {
    index = (next + thumbs.length) % thumbs.length;
    const thumb = thumbs[index];
    const src = thumb.dataset.src;
    const alt = thumb.dataset.alt || "Product photograph";
    image.removeAttribute("srcset");
    image.src = src;
    image.alt = alt;
    enlarged.src = src;
    enlarged.alt = alt;
    thumbs.forEach((item, i) => item.setAttribute("aria-pressed", String(i === index)));
    const count = `${index + 1} / ${thumbs.length}`;
    document.querySelector("[data-gallery-position]").textContent = count;
    dialog.querySelector("[data-gallery-dialog-count]").textContent = count;
  }
  thumbs.forEach((thumb, i) => thumb.addEventListener("click", () => show(i)));
  document.querySelector("[data-gallery-open]").addEventListener("click", () => {
    const active = thumbs.findIndex(thumb => new URL(thumb.dataset.src, location.href).pathname === new URL(image.src, location.href).pathname);
    show(active < 0 ? 0 : active);
    dialog.showModal();
  });
  dialog.querySelector("[data-gallery-close]").addEventListener("click", () => dialog.close());
  dialog.querySelector("[data-gallery-prev]").addEventListener("click", () => show(index - 1));
  dialog.querySelector("[data-gallery-next]").addEventListener("click", () => show(index + 1));
  dialog.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      show(index + (event.key === "ArrowLeft" ? -1 : 1));
    }
  });
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  document.addEventListener("nt-gallery-select", event => {
    const selected = thumbs.findIndex(thumb => new URL(thumb.dataset.src, location.href).pathname === new URL(event.detail.src, location.href).pathname);
    if (selected >= 0) show(selected);
  });
}

function pdpMoney(p) {
  const unit = p.unit
    ? ` <span style="font-weight:400;color:var(--color-text-secondary);font-size:14px">${p.unit}</span>`
    : "";
  const strike = p.was && p.was > p.price ? ` <s>${money(p.was)}</s>` : "";
  return `${money(p.price)}${unit}${strike}`;
}

function powderCleanPath(id) {
  if (id === "moringa-powder") return "/products/moringa-powder/100g/";
  if (id === "moringa-200g") return "/products/moringa-powder/200g/";
  if (id === "moringa-400g") return "/products/moringa-powder/";
  if (id === "combo-pack") return "/products/combo-pack/";
  if (id === "moringa-soap-combo") return "/products/moringa-soap/?v=moringa-soap-combo";
  if (id === "moringa-soap") return "/products/moringa-soap/";
  return null;
}

function variantIdFromPath() {
  const path = String(location.pathname || "").replace(/\/+$/, "");
  if (path.endsWith("/100g")) return "moringa-powder";
  if (path.endsWith("/200g")) return "moringa-200g";
  if (path.endsWith("/400g")) return "moringa-400g";
  return null;
}

function samePath(a, b) {
  const norm = (value) => String(value || "").replace(/\/+$/, "") || "/";
  return norm(a) === norm(b);
}

function applyPdpVariant(id, writeUrl) {
  const p = (window.NT_PRODUCTS || []).find((item) => item.id === id);
  if (!p) return;
  if (writeUrl) {
    const clean = powderCleanPath(id);
    if (clean) {
      const target = new URL(clean, location.origin);
      const here = (location.pathname.replace(/\/+$/, "") || "/");
      const there = (target.pathname.replace(/\/+$/, "") || "/");
      if (here !== there) {
        location.assign(clean);
        return;
      }
      if (target.search !== location.search) {
        history.replaceState(null, "", `${target.pathname}${target.search}`);
      }
    }
  }
  const img = document.querySelector("[data-pdp-image]");
  const title = document.querySelector("[data-pdp-title]");
  const price = document.querySelector("[data-pdp-price]");
  const intro = document.querySelector("[data-pdp-intro]");
  const cost = document.querySelector("[data-pdp-cost]");
  const crumb = document.querySelector("[data-pdp-crumb]");
  const addBtn = document.querySelector(".pdp [data-add]");
  const buyBtn = document.querySelector(".pdp [data-buy-now]");
  const gallery = document.querySelector(".pdp-gallery");
  const bestValue = document.querySelector("[data-best-value-badge]");
  if (img) {
    // Keep the server-rendered responsive source on initial setup. Only a real
    // variant change needs a different source and gallery selection.
    if (new URL(img.src, location.href).pathname !== new URL(p.image, location.href).pathname) {
      img.removeAttribute("srcset");
      img.src = p.image;
      document.dispatchEvent(new CustomEvent("nt-gallery-select", { detail: { src: p.image } }));
    }
    img.alt = `${p.name} ${p.variant}`;
  }
  if (title) title.textContent = p.name;
  if (price) price.innerHTML = pdpMoney(p);
  if (intro) intro.textContent = p.detail || p.benefit;
  if (cost) cost.textContent = p.costNote || "";
  if (crumb) crumb.textContent = p.name;
  if (gallery) {
    gallery.classList.toggle("is-wide", id === "moringa-400g" || id === "combo-pack" || id === "moringa-soap-combo");
  }
  if (bestValue) {
    const products = window.NT_PRODUCTS || [];
    const powder100 = products.find((item) => item.id === "moringa-powder");
    const powder400 = products.find((item) => item.id === "moringa-400g");
    const unitOf = (item) => (item && Number(item.weight) ? Number(item.price) / Number(item.weight) : 0);
    bestValue.hidden = !(id === "moringa-400g" && unitOf(powder400) > 0 && unitOf(powder400) < unitOf(powder100));
  }
  const unit = document.querySelector("[data-pdp-unit-price]");
  if (unit) {
    const grams = Number(p.weight) || 0;
    const per100 = grams ? (Number(p.price) / grams) * 100 : 0;
    const per100Text = Number.isInteger(per100) ? String(per100) : per100.toFixed(2);
    const single = (window.NT_PRODUCTS || []).find((item) => item.id === "moringa-powder");
    const saving = id === "moringa-400g" && single ? Number(single.price) * 4 - Number(p.price) : 0;
    const savingsLabel = saving > 0
      ? ` · Save $${Number.isInteger(saving) ? saving : saving.toFixed(2)} vs four 100g pouches`
      : "";
    unit.textContent =
      grams && ["moringa-400g", "moringa-powder", "moringa-200g"].includes(id) ? `$${per100Text} per 100g${savingsLabel}` : "";
  }
  document.querySelectorAll("[data-select-variant]").forEach((button) => {
    button.classList.toggle("is-selected", button.getAttribute("data-select-variant") === id);
  });
  document.querySelectorAll("[data-pdp-pack]").forEach((link) => {
    if (link.getAttribute("data-pdp-pack") === id) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const postage = document.querySelector("[data-pdp-postage]");
  const option = document.querySelector(`#variant option[value="${id}"]`);
  if (postage && option?.dataset.auPostage) {
    postage.textContent = `One-pack AU postage $${Number(option.dataset.auPostage).toFixed(2)}. Free on orders from $49.`;
  }
  const subscribe = document.querySelector("[data-subscribe-waitlist]");
  if (subscribe) subscribe.hidden = id !== "moringa-400g";
  if (addBtn) {
    addBtn.setAttribute(
      "data-add",
      JSON.stringify({
        id: p.id,
        name: p.name,
        price: p.price,
        image: p.image,
        href: p.href,
        variant: p.variant,
        weight: p.weight || 0,
      })
    );
  }
  if (buyBtn) {
    buyBtn.setAttribute(
      "data-buy-now",
      JSON.stringify({
        id: p.id,
        name: p.name,
        price: p.price,
        image: p.image,
        href: p.href,
        variant: p.variant,
        weight: p.weight || 0,
      })
    );
  }
  syncStickyAtc(p);
  if (writeUrl) trackEcommerce("view_item", [p]);
}

function syncStickyAtc(product) {
  const bar = document.querySelector("[data-pdp-sticky-atc]");
  if (!bar) return;
  const nameEl = bar.querySelector("[data-pdp-sticky-name]");
  const priceEl = bar.querySelector("[data-pdp-sticky-price]");
  const keepName = nameEl && nameEl.hasAttribute("data-display-name");
  if (product) {
    if (nameEl && !keepName) nameEl.textContent = product.name || "";
    if (priceEl) priceEl.textContent = money(product.price);
    return;
  }
  const addBtn = document.querySelector(".pdp [data-add]");
  if (!addBtn) return;
  try {
    const current = JSON.parse(addBtn.getAttribute("data-add") || "null");
    if (current) {
      if (nameEl && !keepName) nameEl.textContent = current.name || "";
      if (priceEl) priceEl.textContent = money(current.price);
    }
  } catch {
    /* ignore */
  }
}

function bindStickyAtc() {
  const bar = document.querySelector("[data-pdp-sticky-atc]");
  const mainBtn = document.querySelector(".pdp [data-add]");
  if (!bar || !mainBtn) return;

  const stickyBtn = bar.querySelector("[data-pdp-sticky-add]");
  stickyBtn?.addEventListener("click", () => {
    mainBtn.click();
  });

  const mq = window.matchMedia("(max-width: 768px)");
  const setVisible = (visible) => {
    const show = visible && mq.matches;
    bar.classList.toggle("is-visible", show);
    bar.hidden = !show;
    document.body.classList.toggle("has-pdp-sticky-atc", show);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      // Treat the main button as "in view" only when it is fully on screen.
      setVisible(!(entry && entry.isIntersecting && entry.intersectionRatio >= 0.99));
    },
    { threshold: [0, 0.99, 1] }
  );
  observer.observe(mainBtn);

  const onMq = () => {
    if (!mq.matches) setVisible(false);
    else {
      const rect = mainBtn.getBoundingClientRect();
      const inView = rect.top >= 0 && rect.bottom <= window.innerHeight;
      setVisible(!inView);
    }
  };
  mq.addEventListener?.("change", onMq);
  syncStickyAtc();
  onMq();
}

function bindPdpVariant() {
  const select = document.getElementById("variant");
  if (!select) return;
  const requested =
    variantIdFromPath() || new URLSearchParams(location.search).get("v");
  const hasRequestedVariant = requested && [...select.options].some((opt) => opt.value === requested);
  if (hasRequestedVariant) {
    select.value = requested;
  }
  select.addEventListener("change", () => {
    applyPdpVariant(select.value, true);
    const addBtn = document.querySelector(".pdp [data-add]");
    if (addBtn) {
      try {
        recordViewed(JSON.parse(addBtn.getAttribute("data-add")));
      } catch {
        /* ignore */
      }
    }
  });
  // The server-rendered default is already complete. Rewriting the same hero
  // image during startup creates a second LCP candidate on mobile, delaying
  // the product image even though the asset has already downloaded.
  // Only hydrate from legacy ?v= query params; clean size paths are SSR'd.
  if (hasRequestedVariant && !variantIdFromPath() && new URLSearchParams(location.search).get("v")) {
    applyPdpVariant(select.value, false);
  }
}

const SIGNUP_KEY = "nt-storefront-newsletter-signup";

function bindNewsletterForms() {
  document.querySelectorAll("[data-newsletter-form]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const email = form.querySelector('input[name="email"]');
      const consent = form.querySelector('input[name="marketingConsent"]');
      const status = form.querySelector("[data-newsletter-status]");
      if (!email?.checkValidity()) {
        if (status) status.textContent = "Enter a valid email address.";
        email?.focus();
        return;
      }
      if (!consent?.checked) {
        if (status) status.textContent = "Please confirm that you want to receive these emails.";
        consent?.focus();
        return;
      }
      const record = {
        email: email.value.trim(),
        marketingConsent: true,
        source: form.dataset.source || "website",
        consentVersion: "2026-08-31-v1",
        consentedAt: new Date().toISOString(),
        previewOnly: true,
      };
      localStorage.setItem(SIGNUP_KEY, JSON.stringify(record));
      if (status) status.textContent = "Thanks, you are on the list. No email is actually sent from this local preview.";
      form.querySelector('button[type="submit"]')?.setAttribute("disabled", "");
      announce("Signed up");
    });
  });
}

function bindUnsubscribeForm() {
  const form = document.querySelector("[data-unsubscribe-form]");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = form.querySelector('input[name="email"]');
    const status = form.querySelector("[data-unsubscribe-status]");
    if (!email?.checkValidity()) {
      status.textContent = "Enter a valid email address.";
      email?.focus();
      return;
    }
    const existing = localStorage.getItem(SIGNUP_KEY);
    localStorage.removeItem(SIGNUP_KEY);
    localStorage.setItem("nt-storefront-unsubscribe", JSON.stringify({ email: email.value.trim(), requestedAt: new Date().toISOString(), previewOnly: true }));
    status.textContent = existing ? "Unsubscribed in this local preview. No further preview marketing consent is stored." : "Request recorded in this local preview. No live email system is connected.";
    announce("Unsubscribe request recorded");
  });
}

function isLiveSite() {
  return document.documentElement.dataset.ntLive === "1";
}

function bindGrowthFeatures() {
  if (!isLiveSite()) {
    bindNewsletterForms();
    bindUnsubscribeForm();
  }
}

function bindJournalSearch() {
  const input = document.querySelector("[data-journal-search]");
  if (!input) return;
  const form = document.querySelector("[data-journal-search-form]");
  const clear = document.querySelector("[data-journal-search-clear]");
  const status = document.querySelector("[data-journal-search-status]");
  const cards = [...document.querySelectorAll("[data-journal-card]")];
  const feature = document.querySelector("[data-journal-feature]");
  const empty = document.querySelector("[data-journal-empty]");
  const sections = [...document.querySelectorAll(".journal-section")];
  const stopWords = new Set(["a", "an", "and", "are", "can", "do", "does", "for", "how", "i", "in", "is", "it", "my", "of", "on", "the", "to", "what", "when", "where", "which", "with"]);
  const aliases = { dosage: "dose take amount serving", dose: "dosage take amount serving", expiry: "storage shelf life last", expire: "storage shelf life last", kids: "children child", tea: "brew drink caffeine darjeeling", skin: "soap face", buy: "choose brands comparison", safe: "safety side effects" };
  const termsFor = (query) => query.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((term) => term.length > 1 && !stopWords.has(term)).flatMap((term) => [term,...(aliases[term] || "").split(" ").filter(Boolean)]);
  const update = () => {
    const query = input.value.trim();
    const terms = termsFor(query);
    const searching = query.length > 0;
    document.body.classList.toggle("journal-searching", searching);
    let count = 0;
    cards.forEach((card) => {
      const text = card.dataset.searchText || "";
      const extra = card.hasAttribute("data-journal-extra");
      const match = !terms.length || terms.some((term) => text.includes(term));
      const visible = searching ? match : !extra;
      card.hidden = !visible;
      if (visible) count += 1;
    });
    sections.forEach((section) => { section.hidden = searching && !section.querySelector("[data-journal-card]:not([hidden])"); });
    if (feature) feature.hidden = searching;
    if (empty) empty.hidden = !searching || count > 0;
    clear.hidden = !searching;
    status.textContent = searching ? `${count} ${count === 1 ? "guide" : "guides"} found for “${query}”.` : `Search all ${cards.length + (feature ? 1 : 0)} NutriThrive guides by question, topic or ingredient.`;
    const url = new URL(location.href);
    if (query) url.searchParams.set("q", query); else url.searchParams.delete("q");
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };
  form?.addEventListener("submit", (event) => event.preventDefault());
  input.addEventListener("input", update);
  clear?.addEventListener("click", () => { input.value = ""; update(); input.focus(); });
  document.querySelector("[data-journal-empty-clear]")?.addEventListener("click", () => { input.value = ""; update(); input.focus(); });
  const initial = new URLSearchParams(location.search).get("q");
  if (initial) { input.value = initial; update(); }
}

function bindArticleReadingDepth() {
  const article = document.querySelector("article[data-article-slug]");
  if (!article) return;
  const slug = article.dataset.articleSlug || location.pathname.split("/").filter(Boolean).at(-1) || "article";
  const sent = new Set();
  const measure = () => {
    const rect = article.getBoundingClientRect();
    const articleTop = window.scrollY + rect.top;
    const readable = Math.max(1, article.offsetHeight - window.innerHeight);
    const depth = Math.max(0, Math.min(100, ((window.scrollY - articleTop + window.innerHeight) / readable) * 100));
    [50, 90].forEach((percent) => {
      if (depth < percent || sent.has(percent)) return;
      sent.add(percent);
      trackEvent("article_read_depth", { article_slug: slug, percent_scrolled: percent });
    });
    if (sent.size === 2) window.removeEventListener("scroll", measure);
  };
  window.addEventListener("scroll", measure, { passive: true });
  measure();
}

// Reuse one shopping panel: beside the article on desktop, before contents on
// narrow screens. Readers keep the answer first without scrolling to the footer.
function bindArticleShopPlacement() {
  const panel = document.querySelector('[data-mobile-buying-guide]');
  const contents = document.querySelector('article[data-article-slug] .article-toc');
  if (!panel || !contents) return;
  // Existing articles already have a short product prompt above their contents.
  // Keep those layouts intact rather than stacking two offers together.
  if (contents.closest('article').querySelector('.article-quick-product, .article-next-step')) return;
  const anchor = document.createComment('article-shop-desktop-position');
  panel.before(anchor);
  const compact = window.matchMedia('(max-width: 960px)');
  const sync = () => {
    // Do not move a keyboard user's focused link while resizing.
    if (panel.contains(document.activeElement)) return;
    if (compact.matches) (contents.closest('.article-contents') || contents).before(panel);
    else anchor.after(panel);
  };
  sync();
  compact.addEventListener('change', sync);
  panel.addEventListener('focusout', () => queueMicrotask(sync));
}

// Keep footer navigation immediately available on desktop and concise on mobile.
// Native details remain usable with all links visible if JavaScript is unavailable.
function bindHomeFooter() {
  const groups = [...document.querySelectorAll("[data-home-footer-group]")];
  if (!groups.length) return;
  const mobile = window.matchMedia("(max-width: 760px)");
  const sync = () => groups.forEach(group => { group.open = !mobile.matches; });
  sync();
  mobile.addEventListener("change", sync);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    bindHomeFooter();
    bindArticleShopPlacement();
    bindPdpVariant();
    bindStickyAtc();
    bindHeader();
    bindGrowthFeatures();
    bindJournalSearch();
    bindArticleReadingDepth();
    setTimeout(() => emitCartChange(), 0);
  });
} else {
  bindHomeFooter();
  bindArticleShopPlacement();
  bindPdpVariant();
  bindStickyAtc();
  bindHeader();
  bindGrowthFeatures();
  bindJournalSearch();
  bindArticleReadingDepth();
  setTimeout(() => emitCartChange(), 0);
}
