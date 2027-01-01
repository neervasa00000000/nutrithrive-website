import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { applyBlogShop, blogCardPilot, blogShopProducts, buyBoxArticles, mobileBuyingGuides, moringaBuyingShop } from './lib/blog-product-sidebar.mjs';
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
  const buyBox = buyBoxArticles[slug];
  const boxes = [...html.matchAll(/<aside class="article-buy-box" data-buy-box="(early|mid|end)"[\s\S]*?<\/aside>/g)];
  assert.deepEqual(boxes.map(m => m[1]), buyBox?.[1] === 'early-only' ? ['early'] : buyBox ? (buyBox[1] === 'high' ? ['early', 'mid', 'end'] : ['early', 'end']) : [], `${slug}: buy boxes in reading order`);
  for (const [box] of boxes) {
    const p = PRODUCTS.find(p => p.id === buyBox[0]);
    assert.ok(box.includes(`href="${p.href}"`) && box.includes(`$${p.price.toFixed(2)}`), `${slug}: buy box product and price`);
    assert.ok(box.includes(`One-pack AU postage $${auSoloShippingRate(p.weight).toFixed(2)}. Free shipping on orders from $49.`) && box.includes('Pickup from Truganina by arrangement'), `${slug}: postage, threshold and pickup`);
    assert.equal((box.match(/data-add=/g) || []).length, 1, `${slug}: one Add to cart per box`);
    assert.doesNotMatch(box, /moringa-powder|moringa-200g|moringa-400g|combo-pack|gift-pack|moringa-soap-combo/, `${slug}: no ingestible moringa in buy boxes`);
  }
  if (buyBox) {
    assert.doesNotMatch(html, /class="article-quick-product"|class="article-next-step"/, `${slug}: early buy box replaces the short product prompt`);
    const article = html.slice(html.indexOf('<article'), html.indexOf('</article>'));
    assert.ok(article.indexOf('data-buy-box="early"') < article.indexOf('class="article-toc"'), `${slug}: early box before contents`);
    if (article.includes('class="article-hero"')) assert.ok(article.indexOf('data-buy-box="early"') < article.indexOf('class="article-hero"'), `${slug}: early box above the hero image`);
  }
  const pilot = blogCardPilot.has(slug);
  const moringaShop = moringaBuyingShop.has(slug);
  assert.equal(block.includes('data-blog-card-pilot'), pilot, `${slug}: product card pilot is limited to the listed buyer-intent articles`);
  assert.equal((block.match(/data-add=/g) || []).length, moringaShop ? 1 : pilot ? blogShopProducts(slug).length : 0, `${slug}: one Add to cart per pilot product, none elsewhere`);
  assert.ok(block.includes(pilot || moringaShop ? 'Free on orders from $49' : 'Free AU shipping from $49'), `${slug}: shipping disclosure`);
  if (pilot) {
    for (const id of blogShopProducts(slug)) {
      const p = PRODUCTS.find(p => p.id === id);
      const rate = deliveredCostDetails(p).rate;
      assert.equal(rate, auSoloShippingRate(p.weight), `${slug}: card postage matches the cart calculator`);
      assert.ok(block.includes(`One-pack AU postage $${rate.toFixed(2)}`), `${slug}: one-pack postage`);
      assert.doesNotMatch(block, /moringa-powder|moringa-400g|moringa-200g|combo-pack|gift-pack/, `${slug}: no ingestible moringa in the pilot card`);
    }
  }
  if (moringaShop) {
    assert.ok(block.includes('From our shop') && block.includes('Explore NutriThrive'), `${slug}: keep the neutral shop heading`);
    assert.ok(block.includes('Retailer information, separate from this article. These products are not treatments or pet products.'), `${slug}: keep the shop context line`);
    assert.ok(block.includes('One-pack AU postage $11.12. Free on orders from $49.'), `${slug}: one-pack postage`);
    const panel = block.match(/<aside class="blog-product-sidebar"[\s\S]*?<\/aside>/)?.[0] || '';
    assert.doesNotMatch(panel, /data-product="moringa-soap"|\/products\/moringa-soap\/|\/products\/moringa-shots\/|\/products\/moringa-capsules\//, `${slug}: shop panel offers 100g powder only`);
  }
  for (const [, src] of block.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    assert.ok(src.startsWith('/assets/images/product_webp/'), `${slug}: approved product folder`);
    assert.ok(fs.existsSync(path.join('site', src)), `${slug}: sidebar image missing`);
  }
  if (moringaShop) {
    assert.doesNotMatch(block, /href="\/products\/(?:combo-pack|gift-pack)\/|width="(?:600|900|1254)"/, `${slug}: no oversized image`);
  } else {
    assert.doesNotMatch(block, /href="\/products\/(?:moringa-powder|combo-pack|gift-pack)\/|width="(?:600|900|1254)"/, `${slug}: no new moringa food offer or oversized image`);
  }
  for (const id of (moringaShop ? ['moringa-powder'] : blogShopProducts(slug).length ? blogShopProducts(slug) : ['moringa-soap'])) {
    const p = PRODUCTS.find(p => p.id === id);
    assert.ok(block.includes(`href="${p.href}"`));
    assert.ok(block.includes(pilot || moringaShop ? `$${p.price.toFixed(2)} <span>` : `$${p.price.toFixed(2)} AUD`));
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

for (const [file, ids] of [
  ['site/blog/index.html', ['curry-leaves', 'black-tea', 'moringa-soap', 'diwali-gift-box']],
  ['site/blog/category/curry-leaves/index.html', ['curry-leaves']],
  ['site/blog/category/tea/index.html', ['black-tea', 'diwali-gift-box']],
  ['site/blog/category/soap-skin/index.html', ['moringa-soap']],
  ['site/blog/category/moringa-guides/index.html', []],
  ['site/blog/category/ways-to-use-it/index.html', []],
]) {
  const strip = fs.readFileSync(file, 'utf8').match(/<section class="blog-shop-strip"[\s\S]*?<\/section>/)?.[0] || '';
  assert.deepEqual([...strip.matchAll(/data-add="[^"]*?&quot;id&quot;:&quot;([^&]+)&quot;/g)].map(m => m[1]), ids, `${file}: AU product cards`);
  assert.doesNotMatch(strip, /moringa-powder|moringa-400g|combo-pack|gift-pack/, `${file}: no ingestible moringa`);
}
console.log('Blog buyer boxes passed: 20 curry, tea, soap and gift articles, blog index and categories; no moringa powder offered.');
