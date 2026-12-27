import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { applyBlogShop } from './lib/blog-product-sidebar.mjs';

const origin = 'https://nutrithrive.com.au';
const sitemap = fs.readFileSync('site/sitemap.xml', 'utf8');
const indexed = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(([, loc]) => new URL(loc).pathname.replace(/\/$/, ''))
  .filter(url => url.startsWith('/blog/') && !url.includes('/category/')));
const incoming = new Map([...indexed].map(url => [url, new Set()]));
const errors = [];
let layouts = 0;
let links = 0;
let fragments = 0;

function documentFor(url) {
  const base = path.join('site', decodeURIComponent(url.pathname));
  return [base + '.html', path.join(base, 'index.html')].find(file => fs.existsSync(file));
}

for (const file of fs.readdirSync('site/blog').filter(file => file.endsWith('.html'))) {
  const html = fs.readFileSync(`site/blog/${file}`, 'utf8');
  if (!html.includes('class="wrap article-layout"')) continue;
  const slug = file.slice(0, -5);
  const current = `/blog/${slug}`;
  assert.equal((html.match(/class="blog-support-rail"/g) || []).length, 1, `${slug}: one shared support rail`);
  assert.ok(!html.includes('class="article-sidebar"'), `${slug}: no duplicate legacy product sidebar`);
  if (html.includes('class="article-toc"')) assert.ok(html.includes('class="article-contents"'), `${slug}: contents use the shared disclosure`);
  assert.equal(applyBlogShop(html, slug), html, `${slug}: layout must be idempotent`);
  const article = html.match(/<article\b[\s\S]*?<\/article>/)?.[0] || '';
  assert.ok(!article.includes('class="article-related"'), `${slug}: shared recommendations belong in the support rail`);
  layouts++;
  if (!indexed.has(current)) continue;
  // Check article and rail links, excluding global header/footer navigation.
  const content = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] || '';
  for (const [, href] of content.matchAll(/href="([^"]+)"/g)) {
    const url = new URL(href.replaceAll('&amp;', '&'), origin);
    if (url.origin !== origin || !url.pathname.startsWith('/blog/')) continue;
    const targetFile = documentFor(url);
    if (!targetFile) { errors.push(`${current}: missing destination ${href}`); continue; }
    const target = fs.readFileSync(targetFile, 'utf8');
    if (/http-equiv="refresh"/i.test(target)) errors.push(`${current}: link goes through a retired URL ${href}`);
    if (url.hash) {
      fragments++;
      const id = decodeURIComponent(url.hash.slice(1));
      if (!target.includes(`id="${id}"`) && !target.includes(`id='${id}'`)) errors.push(`${current}: missing section ${href}`);
    }
    const destination = url.pathname.replace(/\/$/, '');
    if (incoming.has(destination) && destination !== current) {
      incoming.get(destination).add(current);
      links++;
    }
  }
}
const orphans = [...incoming].filter(([, sources]) => !sources.size).map(([url]) => url);
assert.ok(layouts > 0, 'Blog article layouts must be present');
assert.deepEqual(errors, [], 'Blog links must reach existing pages and sections directly');
assert.deepEqual(orphans, [], 'Every sitemap article needs an incoming link from another article');
const buyingGuide = fs.readFileSync('site/blog/buy-moringa-powder-online-australia.html', 'utf8');
const buyingRecommendations = buyingGuide.match(/<nav class="article-related"[\s\S]*?<\/nav>/)?.[0] || '';
assert.ok(buyingRecommendations.includes('/blog/pure-moringa-powder-100-percent-moringa-leaf'), 'Powder buyers should find the connected label guide');
assert.ok(!buyingRecommendations.includes('/blog/moringa-patches-'), 'Patch popularity must not override the powder buying context');
console.log(`Blog layout and links verified: ${layouts} shared layouts; ${indexed.size} sitemap articles, ${links} article links, ${fragments} section links; no broken links, retired destinations or orphan articles.`);
