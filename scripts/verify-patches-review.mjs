import assert from 'node:assert/strict';
import fs from 'node:fs';
const slug = 'moringa-patches-australia-review-do-they-work';
const edit = JSON.parse(fs.readFileSync('storefront/content/money-blogs.json', 'utf8'))[slug];
const html = fs.readFileSync(`site/blog/${slug}.html`, 'utf8');
const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)[1];
assert.match(html, /<meta name="robots" content="index, follow">/);
assert.ok(html.includes(`rel="canonical" href="https://nutrithrive.com.au/blog/${slug}"`));
assert.equal((article.match(/id="quick-answer"/g) || []).length, 1);
assert.ok(article.indexOf('id="quick-answer"') < article.indexOf('id="buyer-checklist"'), 'Answer before buyer checks');
assert.ok(article.indexOf('id="buyer-checklist"') < article.indexOf('class="article-toc"'), 'Buyer checks before contents');
assert.doesNotMatch(article, /a patch is a small dose|full dose for less|Many buyer reviews|What reviews mostly say|October 2026/);
assert.doesNotMatch(article, /class="article-hero"/, 'A powder photograph should not imply we tested a patch');
assert.match(article, /not a hands-on patch test/);
assert.match(article, /could not confirm the retailer/);
assert.match(article, /tga.gov.au\/news\/news-articles\/reminder-about-weight-loss-products/);
assert.match(article, /accc.gov.au\/consumers\/buying-products-and-services\/buying-online/);
assert.doesNotMatch(article, /href="\/products\/moringa-powder|What we sell instead|Moringa patches vs powder|Patch or powder/);
assert.match(html, /blog-shop-product/);
assert.match(html, /href="\/products\/moringa-soap\/"/);
assert.match(article, /searching-australian-register-therapeutic-goods-artg/);
for (const id of ['quick-answer','science','tga','berberine-risk','buyer-checklist','glorenda-healrize-reviews','where-to-buy-patches','patch-scams','faq']) {
  assert.equal((article.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, `Preserve unique anchor ${id}`);
}
const nodes = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const posting = nodes.find(n => ['Article','BlogPosting'].includes(n['@type']));
assert.equal(posting.dateModified, edit.modified);
assert.equal(posting.description, edit.description);
const faq = nodes.find(n => n['@type'] === 'FAQPage');
assert.deepEqual(faq.mainEntity.map(q => [q.name, q.acceptedAnswer.text]), edit.faqs);
for (const [question, answer] of edit.faqs) {
  assert.ok(article.includes(`<summary>${question}</summary>`));
  assert.ok(article.includes(answer));
}
console.log('Patches review passed: clear answer, sources, uncertainty, stable anchors and matching FAQ/schema.');
