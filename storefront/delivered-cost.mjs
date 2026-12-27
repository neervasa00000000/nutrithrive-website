import fs from "node:fs";
import vm from "node:vm";

// Read the actual browser calculator used by the cart, without editing or copying its rates.
function readCartShippingRates() {
  try {
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(new URL("../scripts/global/shipping-rates.js", import.meta.url), "utf8"), {
      module, console: { log() {}, warn() {} },
    }, { timeout: 1000 });
    return module.exports;
  } catch {
    return null;
  }
}
const cartShippingRates = readCartShippingRates();
export function deliveredCostDetails(product, rates = cartShippingRates) {
  const sourceThreshold = Number(rates?.getAuFreeShippingProgressTarget?.());
  const threshold = Number.isFinite(sourceThreshold) && sourceThreshold > 0 ? sourceThreshold : 49;
  const price = Number(product.price);
  const weight = Number(product.weight);
  let rate = null;
  if (rates?.calculate && Number.isFinite(price) && Number.isFinite(weight) && weight > 0) {
    const calculated = rates.calculate("AU", [{ name: product.name, weight, quantity: 1 }], price);
    if (typeof calculated === "number" && Number.isFinite(calculated) && calculated >= 0) rate = calculated;
  }
  const priceCents = Math.round(price * 100);
  const thresholdCents = Math.round(threshold * 100);
  const quantity = priceCents > 0 ? Math.ceil(thresholdCents / priceCents) : null;
  return { rate, threshold, underThreshold: price > 0 && price < threshold,
    remaining: priceCents < thresholdCents ? (thresholdCents - priceCents) / 100 : 0,
    quantity, qualifyingTotal: quantity ? quantity * priceCents / 100 : null };
}
