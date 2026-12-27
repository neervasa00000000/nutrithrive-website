import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { applyBlogShop, blogCardPilot, blogShopProducts, mobileBuyingGuides } from './lib/blog-product-sidebar.mjs';
import { PRODUCTS, auSoloShippingRate } from '../storefront/js/data.js';
import { deliveredCostDetails } from '../storefront/delivered-cost.mjs';
let count = 0;
for (const file of fs.readdirSync('site/blog').filter(f => f.endsWith('.html'))) {
  const html = fs.readFileSync(`site/blog/${file}`, 'utf8');
  if (!html.includes('class="wrap article-layout"')) continue;
  const slug = file.slice(0, -5);
  const block = html.match(/<!-- nt-blog-shop:start -->([\s\S]*?)<!-- nt-blog-shop:end -->/)?.[1];
  assert.ok(block, `${slug}: shop sidebar missing`);
  assert.equal(block.includes('data-mobile-buying-guide'), mobileBuyingGuides.has(slug), `${slug}: compact early placement must be limited to the four buying guides`);
  if (mobileBuyingGuides.has(slug)) {
    assert.ok(html.includes('class="article-toc"'), `${slug}: mobile placement anchor missing`);
    assert.equal(blogShopProducts(slug).length, 1, `${slug}: keep one relevant product`);
  }
  assert.equal((html.match(/nt-blog-shop:start/g) || []).length, 1, `${slug}: repeated sidebar`);
  assert.equal(applyBlogShop(html, slug), html, `${slug}: sidebar must survive repeated builds without accumulating markup`);
  const pilot = blogCardPilot.has(slug);
  assert.equal(block.includes('data-blog-card-pilot'), pilot, `${slug}: product card pilot is limited to the listed buyer-intent articles`);
  assert.equal((block.match(/data-add=/g) || []).length, pilot ? blogShopProducts(slug).length : 0, `${slug}: one Add to cart per pilot product, none elsewhere`);
  assert.ok(block.includes(pilot ? 'Free on orders from $49' : 'Free AU shipping from $49'), `${slug}: shipping disclosure`);
  if (pilot) {
    for (const id of blogShopProducts(slug)) {
      const p = PRODUCTS.find(p => p.id === id);
      const rate = deliveredCostDetails(p).rate;
      assert.equal(rate, auSoloShippingRate(p.weight), `${slug}: card postage matches the cart calculator`);
      assert.ok(block.includes(`One-pack AU postage $${rate.toFixed(2)}`), `${slug}: one-pack postage`);
      assert.doesNotMatch(block, /moringa-powder|moringa-400g|moringa-200g|combo-pack|gift-pack/, `${slug}: no ingestible moringa in the pilot card`);
    }
  }
  for (const [, src] of block.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    assert.ok(src.startsWith('/assets/images/product_webp/'), `${slug}: approved product folder`);
    assert.ok(fs.existsSync(path.join('site', src)), `${slug}: sidebar image missing`);
  }
  assert.doesNotMatch(block, /href="\/products\/(?:moringa-powder|combo-pack|gift-pack)\/|width="(?:600|900|1254)"/, `${slug}: no new moringa food offer or oversized image`);
  for (const id of (blogShopProducts(slug).length ? blogShopProducts(slug) : ['moringa-soap'])) {
    const p = PRODUCTS.find(p => p.id === id);
    assert.ok(block.includes(`href="${p.href}"`));
    assert.ok(block.includes(pilot ? `$${p.price.toFixed(2)} <span>` : `$${p.price.toFixed(2)} AUD`));
  }
  count++;
}
assert.equal(count, 125, 'All existing article layouts, including protected snapshots, need the shared shop component');
for (const slug of ['ultra-processed-food-australia-what-it-means-how-much-you-eat-2026', 'eye-twitching-causes-magnesium-australia-2026', 'can-you-eat-green-sprouting-potatoes-australia-2026']) {
  const html = fs.readFileSync(`site/blog/${slug}.html`, 'utf8');
  assert.match(html, /<meta name="robots" content="noindex,\s*follow">/, `${slug}: keep existing noindex`);
}
const refresh = JSON.parse(fs.readFileSync('storefront/content/blog-refresh.json', 'utf8'));
assert.equal(Object.keys(refresh).length, 20);
for (const slug of Object.keys(refresh)) {
  const html = fs.readFileSync(`site/blog/${slug}.html`, 'utf8');
  if (slug === 'handmade-soap-australia-melt-and-pour-guide') {
    assert.ok(html.indexOf('id="quick-answer"') < html.indexOf('class="article-hero"'), `${slug}: answer before product photo`);
    assert.match(html, /Melt-and-pour process · AI-generated illustration/);
    assert.match(html, /Bar and label concept · AI-generated illustration/);
    assert.match(html, /href="\/products\/christmas-gift-box\/"/);
    assert.match(html, /href="\/shipping">arrange pickup in Truganina/);
    assert.doesNotMatch(html, /For Diwali/);
  } else {
    assert.doesNotMatch(html, /class="article-hero"/, `${slug}: avoid repeating a large product picture before the answer`);
  }
  assert.match(html, /id="quick-answer"/);
}
console.log(`Blog growth checks passed: ${count} compact sidebars, ${Object.keys(refresh).length} answer-led refreshes, preserved noindex decisions and catalogue prices.`);

const gardening = fs.readFileSync('site/blog/grow-moringa-tree-australia.html', 'utf8');
const gardenArticle = gardening.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)[1];
assert.ok(gardenArticle.indexOf('id="quick-answer"') < gardenArticle.indexOf('id="city-planting-guide"'));
assert.ok(gardenArticle.indexOf('id="city-planting-guide"') < gardenArticle.indexOf('class="article-toc"'));
assert.equal((gardenArticle.match(/id="city-planting-guide"/g) || []).length, 1);
assert.doesNotMatch(gardenArticle, /href="\/products\/|id="climate-zones"|id="grow-by-city"/);
assert.match(gardenArticle, /This is not our farm or a Melbourne winter-growing trial/);
assert.match(gardenArticle, /We don’t sell trees or seeds/);
