import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { improveEditorialLinks } from './lib/editorial-links.mjs';

let pages = 0;
for (const file of fs.readdirSync('site/blog').filter(f => f.endsWith('.html'))) {
  const html = fs.readFileSync(`site/blog/${file}`, 'utf8');
  assert.equal(improveEditorialLinks(html), html, `Unapplied or non-idempotent repair: ${file}`);
  if (!html.includes('rel="canonical"')) continue;
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] || '';
  for (const [, target] of main.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(html.includes(`id="${target}"`), `Missing section ${target} in ${file}`);
  }
  pages++;
}
const links = {
  'darjeeling-black-tea-australia-guide': '/blog/category/tea/',
  'handmade-soap-australia-melt-and-pour-guide': '/blog/category/soap-skin/',
  'dried-curry-leaves-australia-guide': '/blog/curry-leaves-coles-woolworths-australia-2026',
  'curry-leaves-recipes-beyond-dal': '/blog/curry-leaves-coles-woolworths-australia-2026',
};
for (const [slug, destination] of Object.entries(links)) {
  assert.ok(fs.readFileSync(`site/blog/${slug}.html`, 'utf8').includes(`href="${destination}"`));
}
const index = fs.readFileSync('site/blog/index.html', 'utf8');
for (const category of ['tea', 'soap-skin']) assert.ok(index.includes(`href="/blog/category/${category}/"`));
const tea = fs.readFileSync('site/blog/darjeeling-black-tea-australia-guide.html', 'utf8');
assert.equal((tea.match(/class="answer-box"/g) || []).length, 1, 'Tea buying guide repeats its opening answer');
assert.ok(tea.includes('9 November 2026'), 'Historical supermarket checks must stay dated');
assert.ok(tea.includes('Postage applies below $49'), 'Single-pack prices must not imply free delivery');
const curry = fs.readFileSync('site/blog/dried-curry-leaves-australia-guide.html', 'utf8');
assert.equal((curry.match(/class="answer-box"/g) || []).length, 1, 'Curry buying guide repeats its opening answer');
assert.ok(curry.includes('id="compare-dried-packs"'), 'Dried-pack comparison checklist missing');
assert.ok(curry.includes('9 November 2026'), 'Historical curry retailer checks must stay dated');
assert.ok(curry.includes('Postage applies below $49'), 'Curry pack price must disclose postage');
for (const file of ['dried-curry-leaves-australia-guide', 'darjeeling-black-tea-australia-guide']) {
  const html = fs.readFileSync(`site/blog/${file}.html`, 'utf8');
  const related = html.match(/<nav class="article-related"[\s\S]*?<\/nav>/)?.[0] || '';
  assert.ok(related, `Missing recommendations: ${file}`);
  assert.ok(!related.includes('moringa-patches'), `Unrelated patch recommendation: ${file}`);
  assert.ok(!related.includes(`href="/blog/${file}"`), `Self recommendation after merge: ${file}`);
}
// Inspect the links readers actually follow, including cross-page fragments.
const sitemap = fs.readFileSync('site/sitemap.xml', 'utf8');
for (const file of fs.readdirSync('site/blog').filter(f => f.endsWith('.html'))) {
  if (!sitemap.includes(`/blog/${file.slice(0, -5)}</loc>`)) continue;
  const html = fs.readFileSync(`site/blog/${file}`, 'utf8');
  for (const [, href] of html.matchAll(/href="([^"#]*\/blog\/[^"#]+#[^"]+)"/g)) {
    const url = new URL(href, 'https://nutrithrive.com.au');
    if (url.hostname !== 'nutrithrive.com.au') continue;
    const target = path.join('site', `${url.pathname.replace(/\/$/, '')}.html`);
    if (!fs.existsSync(target)) continue;
    assert.ok(fs.readFileSync(target, 'utf8').includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), `${file}: broken destination ${href}`);
  }
}
console.log(`Editorial links verified: ${pages} blog documents; valid section targets and category connections.`);
