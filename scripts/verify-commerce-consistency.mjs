import assert from 'node:assert/strict';
import fs from 'node:fs';
import fg from 'fast-glob';
import vm from 'node:vm';
import { PRODUCTS } from '../storefront/js/data.js';

// Approved catalogue: changing a selling price requires a new explicit user instruction.
const approvedPrices = { 'moringa-powder': 11, 'moringa-200g': 22, 'moringa-400g': 40, 'curry-leaves': 7, 'black-tea': 7.5, 'moringa-soap': 7, 'moringa-soap-combo': 17, 'combo-pack': 17, 'diwali-gift-box': 20, 'gift-pack': 35 };
for (const [id, price] of Object.entries(approvedPrices)) {
  assert.equal(PRODUCTS.find(product => product.id === id)?.price, price, `${id}: approved selling price must stay unchanged`);
}
import { normalizeCommerceHtml } from './lib/storefront-commerce.mjs';

const trial = '<a href="/products/moringa-powder/" data-product="moringa-400g"><strong>Try 100g for $11</strong></a>';
assert.equal(normalizeCommerceHtml(trial), '<a href="/products/moringa-powder/100g/" data-product="moringa-powder"><strong>Try 100g for $11</strong></a>');
for (const label of ['Choose your pouch', '400g for $40', '100g $11, 400g $40', '200g for $22']) {
  const a = `<a href="/products/moringa-powder/">${label}</a>`;
  assert.equal(normalizeCommerceHtml(a), a, 'Keep size-comparison and 400g destinations');
}
assert.equal(normalizeCommerceHtml('$11 per 100g in the 400g pouch'), '$10 per 100g in the 400g pouch');
assert.equal(normalizeCommerceHtml('$11 per 100g in the 200g pouch'), '$11 per 100g in the 200g pouch');
const contextual = '<p>Fresh batch, try 100g for $11. <a href="/products/moringa-powder/">Shop moringa powder</a>.</p>';
assert.ok(normalizeCommerceHtml(contextual).includes('href="/products/moringa-powder/100g/"'));
const mixed = '<p>100g $11 or 400g $40. <a href="/products/moringa-powder/">Compare sizes</a>.</p>';
assert.equal(normalizeCommerceHtml(mixed), mixed);
let pages=0;
for (const file of await fg('site/**/*.html', {ignore:['site/nutrithrive_labs/**']})) {
  const html=fs.readFileSync(file,'utf8');
  if (!html.includes('/assets/css/storefront-system')) continue;
  assert.equal(normalizeCommerceHtml(html), html, `${file}: mismatched trial destination or 400g unit price`);
  pages++;
}
for (const size of ['', '100g/', '200g/']) {
  const html=fs.readFileSync(`site/products/moringa-powder/${size}index.html`,'utf8');
  const nodes=[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  for (const node of nodes) if (['Product','ProductGroup'].includes(node['@type'])) {
    assert.equal(node.aggregateRating, undefined, 'Business ratings must not be labelled as product ratings');
  }
}
const moringaPage = fs.readFileSync('site/products/moringa-powder/index.html', 'utf8');
assert.match(moringaPage, /<h1>Moringa Powder Australia<\/h1>/, 'The heading must not imply the 100g price applies to the selected 400g bundle');
assert.match(moringaPage, /data-pdp-price>\$40\.00/);
assert.match(moringaPage, /\$10 per 100g · Save \$4 vs four 100g pouches/);
assert.match(moringaPage, /value="moringa-400g"[^>]* selected/, 'Keep the existing selected offer');
for (const [route, id, postage] of [['', 'moringa-400g', '11.12'], ['100g/', 'moringa-powder', '9.69'], ['200g/', 'moringa-200g', '9.69']]) {
  const html = fs.readFileSync(`site/products/moringa-powder/${route}index.html`, 'utf8');
  assert.equal((html.match(/data-pdp-pack=/g) || []).length, 3);
  assert.ok(html.includes(`data-pdp-pack="${id}" aria-current="page"`));
  assert.ok(html.includes(`data-pdp-postage>One-pack AU postage $${postage}. Free on orders from $49.`));
  assert.match(html, /for="variant" hidden/);
  assert.match(html, /href="\/products\/moringa-soap\/\?v=moringa-soap-combo"/);
  assert.doesNotMatch(html, /Black tea is my fav product|Prices checked 9 Nov 2026|<h2>Short answer<\/h2>/);
}
const pdpSource = fs.readFileSync('storefront/js/site.js', 'utf8');
const variantCode = pdpSource.slice(pdpSource.indexOf('function applyPdpVariant('), pdpSource.indexOf('function syncStickyAtc('));
const unit = { textContent: '' };
const context = { window: { NT_PRODUCTS: PRODUCTS }, document: { querySelector: selector => selector === '[data-pdp-unit-price]' ? unit : null, querySelectorAll: () => [] }, syncStickyAtc() {} };
vm.runInNewContext(variantCode + '; this.selectVariant = id => applyPdpVariant(id, false);', context);
for (const [id, expected] of [
  ['moringa-400g', '$10 per 100g · Save $4 vs four 100g pouches'],
  ['moringa-powder', '$11 per 100g'],
  ['moringa-200g', '$11 per 100g'],
  ['combo-pack', ''],
]) {
  context.selectVariant(id);
  assert.equal(unit.textContent, expected, `${id}: display only the correct pack comparison`);
}
const women=fs.readFileSync('site/blog/moringa-benefits-for-women-comprehensive-2026.html','utf8');
assert.equal((women.match(/Iron deficiency affects a significant number of Australian women:/g)||[]).length,1);
const effects=fs.readFileSync('site/blog/moringa-side-effects-what-happens-take-too-much-2026.html','utf8');
assert.doesNotMatch(effects, /<p >The most common side effects are mild digestive upset/);
const brands=fs.readFileSync('site/blog/moringa-brands-comparison-australia-2026.html','utf8');
assert.doesNotMatch(brands, /<summary>Which moringa brand is best in Australia\?<\/summary>/);
console.log(`Commerce consistency passed for ${pages} pages: size destinations, unit prices, duplicate copy and review markup.`);
