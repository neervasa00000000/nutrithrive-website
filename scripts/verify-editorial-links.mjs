import assert from 'node:assert/strict';
import fs from 'node:fs';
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
console.log(`Editorial links verified: ${pages} blog documents; valid section targets and category connections.`);
