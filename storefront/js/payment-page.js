(function () {
function getCart() {
  return window.Cart && window.Cart.get ? window.Cart.get() : { items: [] };
}

function money(n) {
  return `$${Number(n || 0).toFixed(2)}`;
}

function computeSubtotal(items) {
  return Number(
    (items || [])
      .reduce((sum, item) => {
        const qty = Number.parseInt(item.quantity || 1, 10);
        const price = Number.parseFloat(item.price);
        if (!Number.isFinite(qty) || qty <= 0) return sum;
        if (!Number.isFinite(price) || price < 0) return sum;
        return sum + qty * price;
      }, 0)
      .toFixed(2)
  );
}

function getSelectedCountryCode() {
  const select = document.getElementById("shipping-country");
  return select && select.value ? select.value.toUpperCase() : "AU";
}

function setStatus(message, isError) {
  const status = document.getElementById("pay-status");
  if (!status) return;
  status.textContent = message || "";
  status.classList.toggle("is-error", Boolean(isError && message));
}

function trackBeginCheckout() {
  if (window._ntBeginCheckoutSent) return;
  const cart = getCart();
  if (!cart.items || cart.items.length === 0) return;
  try {
    const pending = JSON.parse(sessionStorage.getItem("nt-begin-checkout") || "null");
    sessionStorage.removeItem("nt-begin-checkout");
    const signature = JSON.stringify(cart.items.map(i => [i.id, Number(i.qty || i.quantity || 1), Number(i.price)]).sort());
    if (pending && pending.signature === signature && Date.now() - pending.at >= 0 && Date.now() - pending.at < 300000) {
      window._ntBeginCheckoutSent = true;
      return;
    }
  } catch { /* retain the payment-load fallback when storage is unavailable */ }

  if (window.NT && typeof window.NT.trackEcommerce === "function") {
    if (window.NT.trackEcommerce("begin_checkout", cart.items)) {
      window._ntBeginCheckoutSent = true;
    }
    return;
  }
  if (typeof gtag !== "function") return;
  gtag("event", "begin_checkout", {
    currency: "AUD",
    value: computeSubtotal(cart.items),
    items: cart.items,
  });
  window._ntBeginCheckoutSent = true;
}

const trackedShippingCountries = new Set();

function trackShippingInfo() {
  const country = getSelectedCountryCode();
  if (!country || trackedShippingCountries.has(country)) return;
  const cart = getCart();
  if (!cart.items || !cart.items.length) return;
  const subtotal = computeSubtotal(cart.items);
  const shipping = window.ShippingRates?.calculate(country, cart.items, subtotal);
  if (window.NT?.trackEcommerce?.("add_shipping_info", cart.items, {
    shipping_tier: country === "AU" ? "Australia standard" : "International standard",
    shipping_cost: Number(shipping || 0),
  })) {
    trackedShippingCountries.add(country);
  }
}

const pendingPurchases = new Set();

function purchaseSentKey(transactionId) {
  return "nt-purchase-sent-" + String(transactionId || "");
}

function purchaseAlreadySent(transactionId) {
  if (!transactionId) return true;
  try {
    if (localStorage.getItem(purchaseSentKey(transactionId))) return true;
  } catch (err) { /* try tab storage below */ }
  try { return Boolean(sessionStorage.getItem(purchaseSentKey(transactionId))); } catch { return false; }
}

function markPurchaseSent(transactionId) {
  try {
    localStorage.setItem(purchaseSentKey(transactionId), new Date().toISOString());
  } catch (err) {
    /* Persistent storage may be blocked; retain a same-tab acknowledgement below. */
  }
  try { sessionStorage.setItem(purchaseSentKey(transactionId), new Date().toISOString()); } catch { /* storage may be unavailable */ }
}

function sendPurchaseFromApproval(transactionId, orderValue, shippingValue, items) {
  if (!transactionId || purchaseAlreadySent(transactionId) || pendingPurchases.has(transactionId)) return false;
  const shipping = Number.isFinite(Number(shippingValue)) ? Number(shippingValue) : 0;
  // GA4 purchase value excludes delivery; the captured payment total still includes it.
  const value = Math.max(0, Number((Number(orderValue) - shipping).toFixed(2)));
  const rows = (items || []).map(function (item) {
    return {
      id: item.id || item.sku,
      name: item.name,
      price: Number(item.price || 0),
      quantity: Number(item.quantity || item.qty || 1),
      variant: item.variant || "",
    };
  });
  const acknowledge = () => markPurchaseSent(transactionId);
  const extra = {
    event_callback: acknowledge,
    transaction_id: String(transactionId),
    currency: "AUD",
    tax: 0,
    shipping: Number(shipping.toFixed(2)),
    transport_type: "beacon",
  };
  if (Number.isFinite(value) && value > 0) extra.value = Number(value.toFixed(2));
  pendingPurchases.add(transactionId);
  let sent = false;
  try {
    if (window.NT && typeof window.NT.trackEcommerce === "function") {
      sent = window.NT.trackEcommerce("purchase", rows, extra) === true;
    } else if (typeof window.gtag === "function") {
      const payload = {
        transaction_id: extra.transaction_id,
        currency: "AUD",
        tax: 0,
        shipping: extra.shipping,
        transport_type: "beacon",
        items: rows.map(item => ({ item_id: String(item.id || ""), item_name: item.name, price: item.price, quantity: item.quantity, item_variant: item.variant })),
        event_callback: acknowledge,
      };
      if (extra.value) payload.value = extra.value;
      window.gtag("event", "purchase", payload);
      sent = true;
    }
  } catch (error) {
    pendingPurchases.delete(transactionId);
    throw error;
  }
  // Queued is not processed: an interrupted tag must be recoverable on the receipt.
  if (!sent) pendingPurchases.delete(transactionId);
  return sent;
}

function trackPaymentInfo(items, paymentType) {
  if (window._ntPaymentInfoSent) return;
  if (window.NT?.trackEcommerce?.("add_payment_info", items, { payment_type: paymentType || "PayPal" })) {
    window._ntPaymentInfoSent = true;
  }
}

function paypalSdkParams() {
  return {
    currency: "AUD",
    locale: "en_AU",
    components: "buttons,funding-eligibility,applepay",
    "enable-funding": "paylater,card,applepay",
  };
}

let applePaySdkPromise = null;

function loadApplePaySdk() {
  if (window.ApplePaySession) return Promise.resolve();
  if (applePaySdkPromise) return applePaySdkPromise;
  applePaySdkPromise = new Promise(function (resolve, reject) {
    const existing = document.querySelector('script[data-nt-apple-pay-sdk]');
    if (existing) {
      // The preloaded script can finish before checkout starts. In browsers where
      // ApplePaySession is unavailable, waiting for its old load event hangs.
      if (window.ApplePaySession || existing.dataset.ntLoaded === "1") {
        resolve();
        return;
      }
      if (existing.dataset.ntError === "1") {
        reject(new Error("Apple Pay SDK failed to load"));
        return;
      }
      const timer = window.setTimeout(function () {
        reject(new Error("Apple Pay SDK timed out"));
      }, 5000);
      existing.addEventListener("load", function () {
        window.clearTimeout(timer);
        resolve();
      }, { once: true });
      existing.addEventListener("error", function () {
        window.clearTimeout(timer);
        reject(new Error("Apple Pay SDK failed to load"));
      }, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://applepay.cdn-apple.com/jsapi/1.latest/apple-pay-sdk.js";
    script.async = true;
    script.setAttribute("data-nt-apple-pay-sdk", "1");
    script.crossOrigin = "anonymous";
    script.onload = function () {
      resolve();
    };
    script.onerror = function () {
      reject(new Error("Failed to load Apple Pay SDK"));
    };
    (document.head || document.documentElement).appendChild(script);
  }).catch(function (err) {
    applePaySdkPromise = null;
    throw err;
  });
  return applePaySdkPromise;
}

function loadPayPalSdkForCheckout() {
  if (typeof window.ntLoadPayPalSdk !== "function") {
    return Promise.reject(new Error("PayPal SDK loader is missing"));
  }
  return window.ntLoadPayPalSdk(paypalSdkParams());
}

function knownProductIds() {
  const catalog = Array.isArray(window.NT_PRODUCTS) ? window.NT_PRODUCTS : [];
  const ids = new Set(catalog.map(function (product) {
    return String(product && product.id || "").trim();
  }).filter(Boolean));
  // Legacy variation ids still accepted by paypal-create-order.
  for (let i = 1; i <= 6; i += 1) ids.add("moringa-variation-" + i);
  return ids;
}

function sanitizeCheckoutCart(cart) {
  const source = cart && Array.isArray(cart.items) ? cart.items : [];
  const allowed = knownProductIds();
  const items = source.filter(function (item) {
    const id = String(item && item.id || "").trim();
    return id && (allowed.size === 0 || allowed.has(id));
  });
  return { items: items };
}

function buildOrderItems(cart) {
  return (cart.items || [])
    .map(function (item) {
      const id = String(item.id || "").trim();
      const quantity = parseInt(item.quantity || item.qty || 1, 10);
      if (!id || !Number.isFinite(quantity) || quantity < 1) return null;
      return { id: id, quantity: quantity };
    })
    .filter(Boolean);
}

function currentCheckoutTotal(cart) {
  const items = cart.items || [];
  let orderValue = computeSubtotal(items);
  const totalText = document.getElementById("total");
  if (totalText && totalText.textContent) {
    const parsedTotal = parseFloat(String(totalText.textContent).replace(/[^0-9.]/g, ""));
    if (Number.isFinite(parsedTotal) && parsedTotal > 0) {
      orderValue = parsedTotal;
    }
  }
  return orderValue;
}

function formatApplePayAmount(cart) {
  return Number(currentCheckoutTotal(cart)).toFixed(2);
}

function mapAppleShippingContact(contact) {
  if (!contact) return null;
  const nameParts = [contact.givenName, contact.familyName].filter(Boolean);
  const lines = Array.isArray(contact.addressLines) ? contact.addressLines : [];
  const mapped = {
    fullName: nameParts.join(" ").trim(),
    addressLine1: String(lines[0] || "").trim(),
    addressLine2: String(lines[1] || "").trim(),
    city: String(contact.locality || "").trim(),
    state: String(contact.administrativeArea || "").trim(),
    postalCode: String(contact.postalCode || "").trim(),
    countryCode: String(contact.countryCode || "").toUpperCase(),
    email: String(contact.emailAddress || "").trim(),
    phone: String(contact.phoneNumber || "").trim(),
  };
  if (
    !mapped.fullName ||
    !mapped.addressLine1 ||
    !mapped.city ||
    !mapped.postalCode ||
    !/^[A-Z]{2}$/.test(mapped.countryCode)
  ) {
    return null;
  }
  return mapped;
}

function readJsonResponse(res) {
  return res.text().then(function (text) {
    if (!text) return { ok: res.ok, data: {} };
    try {
      return { ok: res.ok, data: JSON.parse(text) };
    } catch (err) {
      throw new Error(
        res.ok
          ? "Payment response was invalid. Please try again."
          : "Payment is temporarily unavailable. Please try again."
      );
    }
  });
}

function createPayPalOrder(options) {
  options = options || {};
  const liveCart = sanitizeCheckoutCart(getCart());
  const liveCountry = options.countryCode || getSelectedCountryCode();
  const orderItems = buildOrderItems(liveCart);
  if (!orderItems.length) {
    return Promise.reject(
      new Error("Your cart has no valid products. Clear the cart and add items again.")
    );
  }
  if (!liveCountry) {
    return Promise.reject(new Error("Select a shipping country to continue."));
  }
  trackPaymentInfo(liveCart.items, options.paymentType || "PayPal");
  const body = {
    countryCode: liveCountry,
    items: orderItems,
  };
  if (options.shipping) body.shipping = options.shipping;
  if (options.email) body.email = options.email;
  if (options.requireShipping) body.requireShipping = true;
  return fetch("/.netlify/functions/paypal-create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then(readJsonResponse)
    .then(function (result) {
      if (!result.ok) throw new Error(result.data.error || "Failed to create order");
      if (!result.data.orderID && !result.data.id) {
        throw new Error("PayPal did not return an order ID.");
      }
      if (!result.data.captureToken) {
        throw new Error("Payment could not be secured. Please try again.");
      }
      return {
        orderID: result.data.orderID || result.data.id,
        captureToken: result.data.captureToken,
        cart: liveCart,
      };
    });
}

function finishApprovedPayment(data, captureToken, liveCart, options) {
  options = options || {};
  const orderID = data && (data.orderID || data.id);
  if (!orderID) {
    return Promise.reject(new Error("Missing PayPal order ID."));
  }
  if (!captureToken || typeof captureToken !== "string") {
    return Promise.reject(
      new Error("Payment session expired. Close PayPal and tap the button again.")
    );
  }
  return fetch("/.netlify/functions/paypal-capture-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderID: orderID, captureToken: captureToken }),
  })
    .then(readJsonResponse)
    .then(function (result) {
      if (!result.ok) throw new Error(result.data.error || "Payment failed");
      const items = (liveCart && liveCart.items) || [];
      const qty =
        items.reduce(function (sum, item) {
          return sum + (parseInt(item.quantity || item.qty || 1, 10) || 1);
        }, 0) || 1;
      const itemName =
        items.length === 1
          ? String(items[0].name || "NutriThrive Moringa Powder")
          : items
              .map(function (i) {
                return i.name;
              })
              .join(", ")
              .slice(0, 120);
      let orderValue = computeSubtotal(items);
      const totalText = document.getElementById("total");
      if (totalText && totalText.textContent) {
        const parsedTotal = parseFloat(String(totalText.textContent).replace(/[^0-9.]/g, ""));
        if (Number.isFinite(parsedTotal) && parsedTotal > 0) {
          orderValue = parsedTotal;
        }
      }
      const capture = result.data || {};
      let captureAmount =
        capture.purchase_units &&
        capture.purchase_units[0] &&
        capture.purchase_units[0].payments &&
        capture.purchase_units[0].payments.captures &&
        capture.purchase_units[0].payments.captures[0] &&
        capture.purchase_units[0].payments.captures[0].amount &&
        capture.purchase_units[0].payments.captures[0].amount.value;
      if (
        !captureAmount &&
        capture.purchase_units &&
        capture.purchase_units[0] &&
        capture.purchase_units[0].amount
      ) {
        captureAmount = capture.purchase_units[0].amount.value;
      }
      if (captureAmount) {
        orderValue = parseFloat(captureAmount) || orderValue;
      }
      const transactionId = String(orderID || "");
      const subtotalValue = computeSubtotal(items);
      const shippingValue = Math.max(0, Number((orderValue - subtotalValue).toFixed(2)));
      // Capture already succeeded — never turn fulfilment/analytics failures into a payment error.
      try {
        sessionStorage.setItem(
          "nt-purchase-snapshot",
          JSON.stringify({
            transactionId: transactionId,
            currency: "AUD",
            value: orderValue,
            shipping: shippingValue,
            items: items,
            savedAt: new Date().toISOString(),
          })
        );
      } catch (err) {
        console.warn("Purchase analytics snapshot could not be stored", err);
      }
      try {
        sendPurchaseFromApproval(transactionId, orderValue, shippingValue, items);
      } catch (err) {
        console.warn("Purchase analytics could not be sent", err);
      }
      try {
        if (window.Cart && typeof window.Cart.clear === "function") window.Cart.clear();
      } catch (err) {
        console.warn("Cart could not be cleared after payment", err);
      }
      const thankYouParams = new URLSearchParams({
        orderId: transactionId,
        value: String(orderValue),
        item: itemName,
        qty: String(qty),
      });
      const thankYouUrl = "/thank-you.html?" + thankYouParams.toString();
      if (options.deferRedirect) {
        return thankYouUrl;
      }
      window.location.href = thankYouUrl;
      return thankYouUrl;
    });
}

function hideApplePayButton() {
  const appleContainer = document.getElementById("applepay-container");
  if (!appleContainer) return;
  appleContainer.hidden = true;
  appleContainer.replaceChildren();
}

function setApplePayNote(message) {
  const note = document.getElementById("applepay-availability");
  if (!note) return;
  note.textContent = message || "";
  note.hidden = !message;
}

function tryPayPalApplePayButton(seq, appleContainer) {
  if (!appleContainer || typeof paypal === "undefined" || !paypal.FUNDING || !paypal.FUNDING.APPLEPAY) {
    setApplePayNote("Apple Pay is unavailable on this device. You can pay with PayPal or card below.");
    return Promise.resolve(false);
  }
  try {
    const buttons = paypal.Buttons({
      fundingSource: paypal.FUNDING.APPLEPAY,
      style: { color: "black", label: "pay", height: 44 },
      createOrder: function () {
        return createPayPalOrder({
          countryCode: getSelectedCountryCode() || "AU",
          requireShipping: false,
          paymentType: "Apple Pay",
        }).then(function (created) {
          window.__ntApplePayCaptureToken = created.captureToken;
          window.__ntApplePayCart = created.cart;
          return created.orderID;
        });
      },
      onApprove: function (data) {
        return finishApprovedPayment(
          data,
          window.__ntApplePayCaptureToken,
          window.__ntApplePayCart || getCart()
        ).catch(function (err) {
          console.error("Apple Pay capture failed:", err);
          setStatus("Apple Pay couldn't confirm your order. Check your Wallet or PayPal activity before trying again, or use PayPal or card below.", true);
        });
      },
      onError: function (err) {
        console.error("Apple Pay button error:", err);
        setStatus("Apple Pay couldn't complete. Check your Wallet details, or use PayPal or card below.", true);
      },
    });
    paypalInstances.push(buttons);
    if (typeof buttons.isEligible === "function" && !buttons.isEligible()) {
      setApplePayNote("Apple Pay is unavailable on this device. You can pay with PayPal or card below.");
      return Promise.resolve(false);
    }
    appleContainer.hidden = false;
    setApplePayNote("");
    return buttons
      .render(appleContainer)
      .then(function () {
        if (seq !== paypalMountSeq) {
          try {
            buttons.close();
          } catch (err) {
            /* ignore */
          }
          return false;
        }
        return true;
      })
      .catch(function (err) {
        console.warn("PayPal Apple Pay button skipped:", err && err.message);
        hideApplePayButton();
        setApplePayNote("Apple Pay is unavailable on this device. You can pay with PayPal or card below.");
        return false;
      });
  } catch (err) {
    console.warn("PayPal Apple Pay init skipped:", err && err.message);
    setApplePayNote("Apple Pay is unavailable on this device. You can pay with PayPal or card below.");
    return Promise.resolve(false);
  }
}

function setupApplePay(seq) {
  const appleContainer = document.getElementById("applepay-container");
  if (!appleContainer) return Promise.resolve(false);
  hideApplePayButton();
  setApplePayNote("");
  if (typeof paypal === "undefined" || typeof paypal.Applepay !== "function") {
    console.info("[Apple Pay] PayPal Applepay component not available on this SDK load.");
    return tryPayPalApplePayButton(seq, appleContainer);
  }

  return loadApplePaySdk()
    .then(function () {
      if (seq !== paypalMountSeq) return false;

      const applepay = paypal.Applepay();
      return applepay.config().then(function (applepayConfig) {
        if (seq !== paypalMountSeq) return false;
        if (!applepayConfig || !applepayConfig.isEligible) {
          console.info("[Apple Pay] PayPal reports merchant/buyer not eligible.", applepayConfig || {});
          return tryPayPalApplePayButton(seq, appleContainer);
        }

        // Prefer native Apple Pay sheet when the browser supports it.
        const canNative =
          window.ApplePaySession &&
          (!ApplePaySession.supportsVersion || ApplePaySession.supportsVersion(4)) &&
          ApplePaySession.canMakePayments();
        if (!canNative) {
          return tryPayPalApplePayButton(seq, appleContainer);
        }

        setApplePayNote("");
        appleContainer.hidden = false;
        appleContainer.innerHTML =
          '<apple-pay-button id="btn-apple-pay" buttonstyle="black" type="buy" locale="en-AU"></apple-pay-button>';
        const button = document.getElementById("btn-apple-pay");
        if (!button) return tryPayPalApplePayButton(seq, appleContainer);

        button.addEventListener("click", function () {
          const cart = getCart();
          if (!cart.items || !cart.items.length) {
            setStatus("Your cart is empty.", true);
            return;
          }
          const countryCode = getSelectedCountryCode();
          if (!countryCode) {
            setStatus("Select a shipping country to continue.", true);
            return;
          }

          const paymentRequest = {
            countryCode: applepayConfig.countryCode || "AU",
            currencyCode: "AUD",
            merchantCapabilities: applepayConfig.merchantCapabilities,
            supportedNetworks: applepayConfig.supportedNetworks,
            requiredBillingContactFields: ["postalAddress"],
            requiredShippingContactFields: ["name", "email", "postalAddress"],
            total: {
              label: "NutriThrive",
              type: "final",
              amount: formatApplePayAmount(cart),
            },
          };

          let session;
          try {
            session = new ApplePaySession(4, paymentRequest);
          } catch (err) {
            console.error("Apple Pay session error:", err);
            setStatus("Apple Pay couldn't start. You can pay with PayPal or card below.", true);
            return;
          }

          session.onvalidatemerchant = function (event) {
            applepay
              .validateMerchant({
                validationUrl: event.validationURL,
                displayName: "NutriThrive",
              })
              .then(function (validateResult) {
                session.completeMerchantValidation(validateResult.merchantSession);
              })
              .catch(function (validateError) {
                console.error("Apple Pay merchant validation failed:", validateError);
                session.abort();
                setStatus("Apple Pay is unavailable right now. You can pay with PayPal or card below.", true);
              });
          };

          session.onpaymentmethodselected = function () {
            session.completePaymentMethodSelection({
              newTotal: paymentRequest.total,
            });
          };

          session.onshippingcontactselected = function (event) {
            const contactCountry = String(
              (event.shippingContact && event.shippingContact.countryCode) || countryCode
            ).toUpperCase();
            const liveCart = getCart();
            const subtotal = computeSubtotal(liveCart.items);
            let shippingCost = 0;
            if (window.ShippingRates && typeof window.ShippingRates.calculate === "function") {
              const raw = window.ShippingRates.calculate(contactCountry, liveCart.items, subtotal);
              shippingCost = raw === null || raw === undefined ? 0 : Number(raw) || 0;
            }
            const amount = Number((subtotal + shippingCost).toFixed(2)).toFixed(2);
            paymentRequest.total = {
              label: "NutriThrive",
              type: "final",
              amount: amount,
            };
            session.completeShippingContactSelection({
              newTotal: paymentRequest.total,
            });
          };

          session.onpaymentauthorized = function (event) {
            const shipping = mapAppleShippingContact(event.payment && event.payment.shippingContact);
            if (!shipping) {
              console.error("Apple Pay shipping contact incomplete");
              try {
                session.completePayment(ApplePaySession.STATUS_FAILURE);
              } catch (completeErr) {
                /* ignore */
              }
              setStatus(
                "Apple Pay needs a complete delivery address. Update it in Wallet, then try again, or use PayPal or card below.",
                true
              );
              return;
            }
            if (!shipping.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(shipping.email)) {
              try {
                session.completePayment(ApplePaySession.STATUS_FAILURE);
              } catch (completeErr) {
                /* ignore */
              }
              setStatus(
                "Apple Pay needs an email address for your order. Add it in Wallet, then try again, or use PayPal or card below.",
                true
              );
              return;
            }

            const orderCountry = shipping.countryCode || getSelectedCountryCode() || countryCode;

            createPayPalOrder({
              countryCode: orderCountry,
              shipping: shipping,
              email: shipping.email,
              requireShipping: true,
              paymentType: "Apple Pay",
            })
              .then(function (created) {
                if (!created.orderID) {
                  throw new Error("PayPal did not return an order ID.");
                }
                return applepay
                  .confirmOrder({
                    orderId: created.orderID,
                    token: event.payment.token,
                    billingContact: event.payment.billingContact,
                  })
                  .then(function () {
                    return finishApprovedPayment(
                      { orderID: created.orderID },
                      created.captureToken,
                      created.cart,
                      { deferRedirect: true }
                    );
                  });
              })
              .then(function (thankYouUrl) {
                session.completePayment(ApplePaySession.STATUS_SUCCESS);
                window.location.href = thankYouUrl;
              })
              .catch(function (err) {
                console.error("Apple Pay payment failed:", err);
                try {
                  session.completePayment(ApplePaySession.STATUS_FAILURE);
                } catch (completeErr) {
                  /* ignore */
                }
                setStatus("Apple Pay couldn't complete. Check your Wallet or PayPal activity before trying again. You can also pay with PayPal or card below.", true);
              });
          };

          session.oncancel = function () {
            setStatus("");
          };

          session.begin();
        });

        return true;
      });
    })
    .catch(function (err) {
      console.warn("Apple Pay unavailable:", err && err.message);
      return tryPayPalApplePayButton(seq, appleContainer);
    });
}

function populateCountryDropdown() {
  const select = document.getElementById("shipping-country");
  if (!select || !window.ShippingRates || !window.ShippingRates.getCountryList) return;
  const countries = window.ShippingRates.getCountryList();
  const previous = select.value;
  select.innerHTML = "";
  countries.forEach((country) => {
    const option = document.createElement("option");
    option.value = country.code;
    option.textContent = country.name;
    select.appendChild(option);
  });
  const saved =
    localStorage.getItem("nutrithrive_shipping_country") ||
    localStorage.getItem("nutrithrive_country") ||
    previous ||
    "AU";
  if ([...select.options].some((option) => option.value === saved)) {
    select.value = saved;
  } else if ([...select.options].some((option) => option.value === "AU")) {
    select.value = "AU";
  }
  localStorage.setItem("nutrithrive_shipping_country", select.value);
  localStorage.setItem("nutrithrive_country", select.value);
}

function setEmpty(empty) {
  document.getElementById("pay-layout")?.classList.toggle("is-empty", empty);
  const form = document.getElementById("pay-form");
  const summary = document.getElementById("pay-summary");
  if (form) form.hidden = empty;
  if (summary) summary.hidden = empty;
}

function renderOrderReview() {
  const cart = getCart();
  const wrap = document.getElementById("order-items");
  const empty = document.getElementById("pay-empty");
  if (!wrap) return;
  if (!cart.items || cart.items.length === 0) {
    setEmpty(true);
    if (empty) empty.hidden = false;
    wrap.replaceChildren();
    const subtotal = document.getElementById("subtotal");
    const total = document.getElementById("total");
    const shipping = document.getElementById("shipping");
    if (subtotal) subtotal.textContent = "$0.00";
    if (total) total.textContent = "$0.00";
    if (shipping) shipping.textContent = "Select country";
    return;
  }

  setEmpty(false);
  if (empty) empty.hidden = true;
  wrap.replaceChildren();
  cart.items.forEach((item) => {
    const row = document.createElement("div");
    row.className = "summary-row";
    const left = document.createElement("span");
    const qty = parseInt(item.quantity || 1, 10) || 1;
    const variant = item.variant ? ` · ${item.variant}` : "";
    left.textContent = `${String(item.name || "").slice(0, 80)}${variant} × ${qty}`;
    const right = document.createElement("span");
    right.textContent = money((parseFloat(item.price) || 0) * qty);
    row.append(left, right);
    wrap.appendChild(row);
  });
  const subtotal = computeSubtotal(cart.items);
  const subtotalEl = document.getElementById("subtotal");
  if (subtotalEl) subtotalEl.textContent = money(subtotal);
}

function updateShippingAndTotal() {
  const cart = getCart();
  const country = getSelectedCountryCode();
  if (country) {
    localStorage.setItem("nutrithrive_shipping_country", country);
    localStorage.setItem("nutrithrive_country", country);
  }
  const subtotal = computeSubtotal(cart.items);
  const shipping =
    country && window.ShippingRates
      ? window.ShippingRates.calculate(country, cart.items, subtotal)
      : null;
  const shippingValue = shipping === null ? null : Number.parseFloat(shipping) || 0;
  const shippingEl = document.getElementById("shipping");
  const totalEl = document.getElementById("total");
  if (shippingEl) {
    shippingEl.textContent =
      shippingValue === null ? "Select country" : shippingValue === 0 ? "Free" : money(shippingValue);
  }
  if (totalEl) totalEl.textContent = money(subtotal + (shippingValue || 0));
  schedulePayPalInit();
}

let paypalMountSeq = 0;
let paypalInstances = [];
let paypalInitTimer = 0;
let lastPayPalMountKey = "";

function paypalMountKey() {
  const cart = getCart();
  const items = (cart.items || [])
    .map(function (item) {
      return String(item.id || "") + ":" + String(item.quantity || 1);
    })
    .join(",");
  return getSelectedCountryCode() + "|" + items;
}

function closePayPalButtons() {
  paypalInstances.forEach(function (instance) {
    try {
      if (instance && typeof instance.close === "function") instance.close();
    } catch (err) {
      /* ignore */
    }
  });
  paypalInstances = [];
}

function schedulePayPalInit() {
  window.clearTimeout(paypalInitTimer);
  paypalInitTimer = window.setTimeout(function () {
    loadPayPalSdkForCheckout()
      .then(initPayPal)
      .catch(function (err) {
        console.error("PayPal SDK load failed:", err);
        initPayPal();
      });
  }, 50);
}

function initPayPal() {
  const container = document.getElementById("paypal-button-container");
  const cardContainer = document.getElementById("paypal-card-container");
  if (!container) return;
  const key = paypalMountKey();
  if (key === lastPayPalMountKey && container.childElementCount > 0 && typeof paypal !== "undefined") {
    return;
  }
  const seq = ++paypalMountSeq;
  closePayPalButtons();
  container.replaceChildren();
  if (cardContainer) cardContainer.replaceChildren();
  lastPayPalMountKey = "";
  const setPlaceholder = function (message) {
    container.replaceChildren();
    const p = document.createElement("p");
    p.className = "payment-placeholder";
    p.textContent = message;
    container.appendChild(p);
  };
  const showCheckoutError = function (err) {
    const message = err && err.message ? err.message : "Unable to load payment options right now.";
    console.error("Checkout initialization error:", err);
    setPlaceholder(message);
    setStatus(message, true);
  };

  if (typeof paypal === "undefined") {
    setPlaceholder("PayPal is unavailable right now. Refresh the page or try again shortly.");
    return;
  }

  const cart = getCart();
  if (!cart.items || cart.items.length === 0) {
    setPlaceholder("Your cart is empty.");
    return;
  }

  const countryCode = getSelectedCountryCode();
  if (!countryCode) {
    setPlaceholder("Select a shipping country to continue.");
    return;
  }

  setStatus("");
  hideApplePayButton();
  // Per-order tokens: PayPal + card buttons share this config; a single
  // `let captureToken` can be overwritten if both funding sources create orders.
  const captureTokensByOrder = Object.create(null);
  const checkoutCartsByOrder = Object.create(null);
  const config = {
    createOrder: function () {
      return createPayPalOrder({
        countryCode: getSelectedCountryCode() || countryCode,
        paymentType: "PayPal",
      }).then(function (created) {
        captureTokensByOrder[created.orderID] = created.captureToken;
        checkoutCartsByOrder[created.orderID] = created.cart;
        return created.orderID;
      });
    },
    onApprove: function (data) {
      const orderID = data && (data.orderID || data.id);
      const token = orderID ? captureTokensByOrder[orderID] : null;
      const approvedCart = (orderID && checkoutCartsByOrder[orderID]) || sanitizeCheckoutCart(getCart());
      return finishApprovedPayment(data, token, approvedCart).catch(function (err) {
        setStatus("Payment error: " + err.message, true);
      });
    },
    onError: function (err) {
      setStatus("Payment error: " + (err.message || "Unknown error"), true);
    },
  };

  function renderFunding(funding, selector) {
    try {
      const buttons = paypal.Buttons(Object.assign({ fundingSource: funding }, config));
      paypalInstances.push(buttons);
      if (typeof buttons.isEligible === "function" && !buttons.isEligible()) {
        return Promise.resolve(false);
      }
      return buttons
        .render(selector)
        .then(function () {
          if (seq !== paypalMountSeq) {
            try {
              buttons.close();
            } catch (err) {
              /* ignore */
            }
            return false;
          }
          return true;
        })
        .catch(function (err) {
          console.warn("PayPal funding render skipped:", funding, err && err.message);
          return false;
        });
    } catch (err) {
      console.warn("PayPal funding init skipped:", funding, err && err.message);
      return Promise.resolve(false);
    }
  }

  Promise.all([
    setupApplePay(seq),
    renderFunding(paypal.FUNDING.PAYPAL, "#paypal-button-container"),
    cardContainer ? renderFunding(paypal.FUNDING.CARD, "#paypal-card-container") : Promise.resolve(false),
  ]).then(function (results) {
    if (seq !== paypalMountSeq) return;
    const appleReady = results[0];
    const paypalReady = results[1];
    const cardReady = results[2];
    const anyRendered = appleReady || paypalReady || cardReady;
    if (anyRendered) {
      lastPayPalMountKey = key;
      return;
    }
    const fallback = paypal.Buttons(config);
    paypalInstances.push(fallback);
    fallback
      .render("#paypal-button-container")
      .then(function () {
        if (seq !== paypalMountSeq) {
          try {
            fallback.close();
          } catch (err) {
            /* ignore */
          }
          return;
        }
        lastPayPalMountKey = key;
      })
      .catch(showCheckoutError);
  });
}

function bootCheckout() {
  populateCountryDropdown();
  renderOrderReview();
  updateShippingAndTotal();
  trackShippingInfo();
  if (document.readyState === "complete" && typeof trackBeginCheckout === "function") {
    trackBeginCheckout();
  }
}

function startCheckout() {
  // Order details must not wait for a third-party SDK. updateShippingAndTotal
  // schedules the existing PayPal loader and mount independently.
  bootCheckout();
  loadApplePaySdk().catch(function () {});
}

function bindPaymentPage() {
  document.getElementById("shipping-country")?.addEventListener("change", function () {
    updateShippingAndTotal();
    trackShippingInfo();
  });
  window.addEventListener("nt-analytics-ready", function () {
    trackBeginCheckout();
    trackShippingInfo();
  });
  window.addEventListener("nt-cart-change", function () {
    renderOrderReview();
    updateShippingAndTotal();
  });
  if (typeof window.ntLoadPayPalSdk !== "function") {
    console.error("PayPal SDK loader is missing (paypal-sdk-loader.js).");
    bootCheckout();
    return;
  }
  startCheckout();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindPaymentPage);
} else {
  bindPaymentPage();
}
})();
