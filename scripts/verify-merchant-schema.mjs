import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PRODUCTS } from '../storefront/js/data.js';

const SHIPPING_SERVICE_ID = 'https://nutrithrive.com.au/shipping#au-standard-shipping';

// Check the generated JSON-LD that search engines consume, including all purchasable sizes.
const root = path.resolve('site/products');
let count = 0;
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    // This retired product route redirects to the Christmas box and is not served.
    if (entry.isDirectory() && entry.name !== 'diwali-gift-box') walk(file);
    else if (entry.name === 'index.html') verify(file);
  }
}
function offer(product, file) {
  assert.ok(product.description?.trim(), `${file}: missing product description`);
  assert.ok(product.image, `${file}: missing product image`);
  assert.equal(product.offers?.['@type'], 'Offer', `${file}: variants need individual offers`);
  assert.equal(product.offers.priceCurrency, 'AUD');
  assert.ok(Number(product.offers.price) > 0);
  assert.ok(product.offers.url?.startsWith('https://nutrithrive.com.au/'));
  const shipping = product.offers.shippingDetails;
  assert.ok(Array.isArray(shipping) && shipping.length === 1, `${file}: one shipping policy reference expected`);
  assert.deepEqual(shipping[0], { '@type': 'OfferShippingDetails', hasShippingService: { '@id': SHIPPING_SERVICE_ID } }, `${file}: offer must reference the /shipping policy only`);
  const returns = product.offers.hasMerchantReturnPolicy;
  assert.equal(returns?.merchantReturnDays, 7);
  assert.equal(returns?.returnFees, 'https://schema.org/ReturnFeesCustomerResponsibility', file);
  count++;
}
function verify(file) {
  const html = readFileSync(file, 'utf8');
  const nodes = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .flatMap(m => { const value = JSON.parse(m[1]); return Array.isArray(value) ? value : value['@graph'] || [value]; });
  for (const node of nodes) {
    if (node['@type'] === 'ProductGroup') {
      assert.equal(node.productGroupID, 'NT-MORINGA');
      assert.ok(node.variesBy.includes('https://schema.org/size'));
      assert.equal(node.hasVariant.length, 3);
      assert.deepEqual(node.hasVariant.map(v => Number(v.offers.price)), [11, 22, 40]);
      assert.equal(new Set(node.hasVariant.map(v => v.sku)).size, 3);
      assert.equal(new Set(node.hasVariant.map(v => v['@id'])).size, 3);
      for (const variant of node.hasVariant) {
        assert.equal(variant['@type'], 'Product');
        assert.equal(variant.inProductGroupWithID, node.productGroupID);
        assert.ok(variant.size);
        offer(variant, file);
      }
    } else if (node['@type'] === 'Product') {
      assert.equal(node.hasVariant, undefined, `${file}: hasVariant must have a ProductGroup parent`);
      offer(node, file);
      if (file.includes('/moringa-powder/')) {
        assert.equal(node.isVariantOf?.['@type'], 'ProductGroup');
        assert.equal(Number(node.offers.price), file.includes('/100g/') ? 11 : 22);
      }
    }
  }
  if (file === path.join(root, 'moringa-powder/index.html')) {
    assert.ok(nodes.some(n => n['@type'] === 'ProductGroup'), 'Main moringa page must expose its product group');
  }
}
walk(root);
assert.ok(count >= 9, `Expected at least 9 offers, got ${count}`);
console.log(`Merchant schema verified: ${count} offers, moringa variants, prices, shipping and returns.`);

// The published AU shipping policy must quote exactly what the cart charges.
const require = createRequire(import.meta.url);
const log = console.log;
console.log = () => {};
const rates = require('./global/shipping-rates-node.cjs');
console.log = log;
const cartQuote = (grams, subtotal) => {
  console.log = () => {};
  try { return rates.calculate('AU', [{ name: 'parcel', weight: grams, quantity: 1 }], subtotal); }
  finally { console.log = log; }
};
const threshold = rates.getAuFreeShippingProgressTarget();
const shippingHtml = readFileSync('site/pages/shipping/shipping-returns.html', 'utf8');
const policy = [...shippingHtml.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  .map(m => JSON.parse(m[1])).find(node => node.hasShippingService)?.hasShippingService;
assert.equal(policy?.['@type'], 'ShippingService', '/shipping must publish the AU ShippingService');
assert.equal(policy['@id'], SHIPPING_SERVICE_ID);
const conditions = policy.shippingConditions;
assert.ok(conditions.every(c => c.shippingDestination?.addressCountry === 'AU' && c.shippingRate?.currency === 'AUD' && c.orderValue?.currency === 'AUD'));
const free = conditions.filter(c => c.shippingRate.value === 0);
assert.equal(free.length, 1, 'exactly one free-shipping condition');
assert.equal(free[0].orderValue.minValue, threshold, `free shipping must start at $${threshold}`);
assert.equal(free[0].weight, undefined, 'free shipping is not weight-limited in the cart');
const paid = conditions.filter(c => c.shippingRate.value > 0);
assert.ok(paid.length >= 4, 'every AU weight band must be published');
for (const c of paid) {
  assert.ok(c.orderValue.maxValue < threshold && c.orderValue.minValue === 0, 'paid bands apply only below the free threshold');
  assert.equal(c.weight.unitCode, 'KGM');
  const minGrams = Math.round(c.weight.minValue * 1000);
  const probes = [minGrams + 1, c.weight.maxValue === undefined ? minGrams + 5000 : Math.round(c.weight.maxValue * 1000)];
  for (const grams of probes) {
    assert.equal(c.shippingRate.value, cartQuote(grams, 0), `${grams}g policy rate must equal the cart rate`);
    assert.equal(cartQuote(grams, threshold), 0, `${grams}g order at $${threshold} must ship free in the cart`);
  }
}
const covered = paid.map(c => [c.weight.minValue, c.weight.maxValue ?? Infinity]).sort((a, b) => a[0] - b[0]);
assert.equal(covered[0][0], 0, 'weight bands must start at 0kg');
covered.slice(1).forEach(([min], i) => assert.equal(min, covered[i][1], 'weight bands must be contiguous'));
assert.equal(covered.at(-1)[1], Infinity, 'heaviest weight band must be open-ended');
console.log(`AU shipping policy verified: free from $${threshold}, ${paid.length} weight bands match the cart calculator.`);

const soap = PRODUCTS.find(product => product.id === 'moringa-soap');
const soapFeed = readFileSync('site/google-merchant-soap.xml', 'utf8');
assert.equal((soapFeed.match(/<item>/g) || []).length, 1, 'Soap correction must contain only one offer');
for (const field of [
  '<g:id>nt-soap-95g</g:id>',
  `<g:shipping_weight>${soap.weight} g</g:shipping_weight>`,
  `<g:price>${Number(soap.price).toFixed(2)} AUD</g:price>`,
  `<g:link>https://nutrithrive.com.au${soap.href}</g:link>`,
  '<g:country>AU</g:country>',
]) assert.ok(soapFeed.includes(field), `Soap correction missing ${field}`);
assert.ok(soapFeed.includes('/assets/images/product_webp/'), 'Soap feed must use approved product imagery');
console.log('Soap source verified: existing offer ID, catalogue weight/price, approved imagery and AU delivery.');
