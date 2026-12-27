import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { PRODUCTS, auSoloShippingRate } from '../storefront/js/data.js';
import { deliveredCostDetails } from '../storefront/delivered-cost.mjs';

const shippingContext = { module: { exports: {} }, console: { log() {}, warn() {} } };
vm.runInNewContext(fs.readFileSync('scripts/global/shipping-rates.js', 'utf8'), shippingContext);
const rates = shippingContext.module.exports;
const cartSource = fs.readFileSync('storefront/js/cart-page.js', 'utf8');
const cartContext = { window: { ShippingRates: rates } };
vm.runInNewContext(
  cartSource.slice(cartSource.indexOf('function auFreeShip()'), cartSource.indexOf('const PAIRS')) +
  cartSource.slice(cartSource.indexOf('function shipAwayLabel('), cartSource.indexOf('function esc(')) +
  cartSource.slice(cartSource.indexOf('function shippingFor('), cartSource.indexOf('function pickRecs(')) +
  ';this.shippingFor=shippingFor;this.auFreeShip=auFreeShip;this.shipAwayLabel=shipAwayLabel;', cartContext);

const paymentElements = new Map([
  ['shipping-country', { value: 'AU' }], ['subtotal', { textContent: '' }], ['shipping', { textContent: '' }], ['total', { textContent: '' }],
]);
let items = [];
const paymentContext = {
  window: { Cart: { get: () => ({ items }) }, ShippingRates: rates, setTimeout: () => 1, clearTimeout() {} },
  document: { readyState: 'loading', addEventListener() {}, getElementById: id => paymentElements.get(id) || null },
  localStorage: { setItem() {} },
};
vm.runInNewContext(fs.readFileSync('storefront/js/payment-page.js', 'utf8').replace(/\}\)\(\);\s*$/, '\nwindow.__deliveryTest = { updateShippingAndTotal };\n})();'), paymentContext);
const money = n => `$${n.toFixed(2)}`;

for (const [id, slug, unit, showsTotal] of [
  ['curry-leaves', 'curry-leaves', 'pouch', true],
  ['black-tea', 'black-tea', 'pack', true],
  ['moringa-soap', 'moringa-soap', 'bar', false],
  ['diwali-gift-box', 'christmas-gift-box', 'box', true],
]) {
  const product = PRODUCTS.find(p => p.id === id);
  const details = deliveredCostDetails(product);
  items = [{ ...product, qty: 1, quantity: 1 }];
  assert.equal(details.rate, cartContext.shippingFor(items, product.price), `${id}: cart postage`);
  assert.equal(details.rate, auSoloShippingRate(product.weight), `${id}: variant option postage`);
  paymentContext.window.__deliveryTest.updateShippingAndTotal();
  assert.equal(paymentElements.get('shipping').textContent, money(details.rate), `${id}: checkout postage`);
  assert.equal(paymentElements.get('total').textContent, money(product.price + details.rate), `${id}: checkout total`);
  const html = fs.readFileSync(`site/products/${slug}/index.html`, 'utf8');
  const postage = `data-pdp-postage>One-pack AU postage ${money(details.rate)}. Free on orders from $49.</p>`;
  assert.ok(html.includes(postage), `${slug}: postage line`);
  assert.ok(html.indexOf('data-pdp-postage') > html.indexOf('data-label="Add to cart"'), `${slug}: postage follows Add to cart`);
  assert.ok(html.indexOf('data-pdp-postage') < html.indexOf('pdp-facts-line'), `${slug}: postage precedes the facts line`);
  const total = `One ${unit} delivered in Australia: ${money(product.price + details.rate)}. Add $${Number.isInteger(49 - product.price) ? 49 - product.price : (49 - product.price).toFixed(2)} more to your cart for free shipping. Your cart shows the exact total.`;
  assert.equal(html.includes(total), showsTotal, `${slug}: one-pack delivered total`);
  assert.doesNotMatch(html.slice(html.indexOf('data-pdp-postage') - 200, html.indexOf('pdp-facts-line')), /moringa powder|Christmas|by \d+ Dec/i, `${slug}: no moringa food or dated seasonal offer near Add to cart`);
  console.log(`${slug}: page, cart and checkout agree on ${money(details.rate)} postage; one-pack total ${money(product.price + details.rate)}`);
}

// Weight bands and the free-shipping boundary match the cart and checkout.
const curry = PRODUCTS.find(p => p.id === 'curry-leaves');
for (const [qty, expected] of [[8, 9.69], [9, 11.12], [16, 11.12], [17, 15.2]]) {
  items = [{ ...curry, price: 1, qty, quantity: qty }];
  assert.equal(cartContext.shippingFor(items, qty), expected, `${qty * curry.weight}g parcel`);
}
items = [{ ...curry, qty: 7, quantity: 7 }];
assert.equal(cartContext.shippingFor(items, 49), 0);
paymentContext.window.__deliveryTest.updateShippingAndTotal();
assert.equal(paymentElements.get('shipping').textContent, 'Free');
assert.equal(paymentElements.get('total').textContent, '$49.00');
items = [{ ...curry, price: 48.99, qty: 1, quantity: 1 }];
assert.ok(cartContext.shippingFor(items, 48.99) > 0, '$48.99 still pays postage');

// Cart note: remaining amount comes from the actual subtotal.
const remaining = sub => Math.max(0, Math.round((cartContext.auFreeShip() - sub) * 100) / 100);
assert.equal(cartContext.shipAwayLabel(remaining(7)), '$42');
assert.equal(cartContext.shipAwayLabel(remaining(41.5)), '$7.50');
assert.equal(cartContext.shipAwayLabel(remaining(48.99)), '$0.01');
assert.equal(remaining(49), 0);
assert.equal(remaining(60), 0);
assert.match(cartSource, /freeShipRemaining > 0 \? `Add \$\{shipAwayLabel\(freeShipRemaining\)\} more for free Australian shipping/);

assert.equal(deliveredCostDetails(curry, null).rate, null, 'Unavailable calculator falls back to calculated-in-cart text');
assert.equal(deliveredCostDetails({ ...curry, price: 49 }).underThreshold, false);
console.log('Delivered-cost checks passed: page postage, cart and checkout agree; weight bands, $49 boundary and cart remaining amount. No network or real payment used.');
