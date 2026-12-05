import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
import { PRODUCTS, auSoloShippingRate } from '../storefront/js/data.js';

// Public offer identities are stable even when catalogue fields are refreshed.
const identities = {
  'moringa-powder-100g': 'moringa-powder',
  'moringa-powder-200g': 'moringa-200g',
  'moringa-powder-400g': 'moringa-400g',
  'dried-curry-leaves-30g': 'curry-leaves',
  'darjeeling-black-tea-100g': 'black-tea',
  'moringa-soap-95g': 'moringa-soap',
  'moringa-curry-combo-pack': 'combo-pack',
  'nutrithrive-gift-pack': 'gift-pack',
  'diwali-gift-box': 'diwali-gift-box',
};
const main = fs.readFileSync('site/google-merchant-feed.xml', 'utf8');
const soap = fs.readFileSync('site/google-merchant-soap.xml', 'utf8');
const items = [...main.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
const field = (item, name) => item.match(new RegExp(`<g:${name}>([^<]*)</g:${name}>`))?.[1];
assert.deepEqual(items.map(item => field(item, 'id')).sort(), Object.keys(identities).sort());
const photos = new Set();
for (const item of items) {
  const product = PRODUCTS.find(p => p.id === identities[field(item, 'id')]);
  assert.equal(field(item, 'price'), `${Number(product.price).toFixed(2)} AUD`);
  assert.equal(field(item, 'image_link'), `https://nutrithrive.com.au${product.image}`);
  assert.equal(field(item, 'shipping_weight'), `${product.weight} g`);
  assert.ok(item.includes(`<g:country>AU</g:country>`));
  assert.ok(item.includes(`<g:price>${auSoloShippingRate(product.weight).toFixed(2)} AUD</g:price></g:shipping>`));
}
for (const xml of [main, soap]) {
  for (const [, raw] of xml.matchAll(/<g:(?:additional_image_link|image_link)>([^<]*)<\/g:(?:additional_image_link|image_link)>/g)) {
    const url = new URL(raw);
    assert.equal(url.origin, 'https://nutrithrive.com.au');
    assert.match(url.pathname, /^\/assets\/images\/product_webp\/[a-z0-9-]+\.webp$/);
    photos.add(url.pathname);
  }
}
for (const photo of photos) {
  const metadata = await sharp(`site${photo}`).metadata();
  assert.ok(metadata.width >= 500 && metadata.height >= 500, `${photo}: listing image must be at least 500×500`);
}
assert.ok(soap.includes('<g:id>nt-soap-95g</g:id>'));
assert.ok(soap.includes('<g:additional_image_link>https://nutrithrive.com.au/assets/images/product_webp/moringa-soap-texture.webp</g:additional_image_link>'));
console.log(`Merchant feeds verified: 9 stable offers, catalogue prices, AU delivery and ${photos.size} approved full-resolution images.`);

const existingAu = fs.readFileSync('site/google-merchant-existing-au.xml', 'utf8');
const existingItems = [...existingAu.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
const expectedAu = {
  'NT-MOR-100G': 'moringa-powder', 'NT-MOR-200G': 'moringa-200g',
  'NT-MOR-400G': 'moringa-400g', 'NT-CUR-30G': 'curry-leaves',
  'NT-TEA-DAR': 'black-tea', 'NT-COMBO': 'combo-pack',
  'NT-GIFT-325G': 'gift-pack', 'NT-DIWALI-BOX': 'diwali-gift-box',
};
assert.deepEqual(existingItems.map(item => field(item, 'id')).sort(), Object.keys(expectedAu).sort());
for (const item of existingItems) {
  const source = PRODUCTS.find(p => p.id === expectedAu[field(item, 'id')]);
  assert.equal(field(item, 'price'), `${Number(source.price).toFixed(2)} AUD`);
  assert.equal(field(item, 'image_link'), `https://nutrithrive.com.au${source.image}`);
  assert.equal(field(item, 'shipping_weight'), `${source.weight} g`);
  assert.equal(field(item, 'link'), `https://nutrithrive.com.au${source.href}`);
  assert.ok(item.includes('<g:country>AU</g:country>'));
}
assert.doesNotMatch(existingAu, /<g:id>(?:nt-soap|8693541826411914466)/);
console.log('AU compatibility export verified: eight existing IDs, unchanged prices and current product destinations.');
