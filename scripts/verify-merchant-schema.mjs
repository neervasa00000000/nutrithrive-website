import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { PRODUCTS } from '../storefront/js/data.js';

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
  assert.ok(shipping?.some(s => Number(s.shippingRate.value) === 0 && s.eligibleTransactionVolume.minPrice === 49), `${file}: free shipping must start at $49`);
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
