import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Run against both generated site/ and the flattened artifact that will be uploaded.
const root = path.resolve(process.argv.find(arg => arg.startsWith('--root='))?.slice(7) || (process.argv.includes('--published') ? '.netlify-publish' : 'site'));
const domain = 'https://nutrithrive.com.au';
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.ok(urls.length, 'Sitemap must not be empty');
assert.equal(new Set(urls).size, urls.length, 'Duplicate sitemap URLs');
const rules = fs.readFileSync(path.join(root, '_redirects'), 'utf8').split('\n').map(line => {
  const parts = line.replace(/\s+#.*$/, '').trim().split(/\s+/);
  const statusAt = parts.findIndex(part => /^\d{3}!?$/.test(part));
  if (!parts[0].startsWith('/') || statusAt < 2) return null;
  return { from: parts[0], to: parts[statusAt - 1], status: parseInt(parts[statusAt], 10), conditions: parts.slice(1, statusAt - 1) };
}).filter(Boolean);
function ruleFor(url) {
  return rules.find(rule => rule.from === url.pathname && rule.conditions.every(condition => {
    const at = condition.indexOf('=');
    return at > 0 && url.searchParams.get(condition.slice(0, at)) === condition.slice(at + 1);
  }));
}
function fileFor(url) {
  const rule = ruleFor(url);
  if (rule?.status >= 300) throw new Error(`Canonical URL redirects: ${url.pathname} → ${rule.to}`);
  const pathname = rule?.status === 200 ? rule.to : url.pathname;
  const stem = pathname.replace(/^\//, '').replace(/\/$/, '');
  const candidates = stem ? [stem, `${stem}.html`, `${stem}/index.html`] : ['index.html'];
  const file = candidates.map(p => path.join(root, p)).find(p => fs.existsSync(p) && fs.statSync(p).isFile());
  assert.ok(file, `Missing canonical document: ${url.href}`);
  return file;
}
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)\s*=\s*(["'])(.*?)\2/g)].map(m => [m[1].toLowerCase(), m[3]]));
const eligible = new Set(urls);
const inlinks = new Set();
for (const href of urls) {
  const url = new URL(href);
  assert.equal(url.origin, domain, `Foreign sitemap URL: ${href}`);
  const html = fs.readFileSync(fileFor(url), 'utf8');
  const tags = [...html.matchAll(/<(?:meta|link)\b[^>]*>/gi)].map(m => attributes(m[0]));
  for (const tag of tags) {
    if (/^(robots|googlebot)$/i.test(tag.name || '')) assert.doesNotMatch(tag.content || '', /\bnoindex\b/i, `${href}: noindex URL in sitemap`);
  }
  assert.equal(tags.filter(t => t.rel === 'canonical').length, 1, `${href}: exactly one canonical`);
  assert.equal(tags.find(t => t.rel === 'canonical')?.href.replaceAll('&amp;', '&'), href, `${href}: canonical differs from sitemap`);
  assert.equal((html.match(/<h1\b/gi) || []).length, 1, `${href}: one clear H1`);
  for (const [, target] of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)) {
    const link = new URL(target.replaceAll('&amp;', '&'), domain);
    link.hash = ''; link.search = '';
    if (link.href !== href) inlinks.add(link.href);
  }
}
const criticalPaths = ['/', '/products/', '/products/moringa-powder/', '/products/curry-leaves/', '/products/black-tea/', '/products/moringa-soap/', '/blog/how-to-add-moringa-to-diet', '/blog/how-to-make-moringa-tea-recipes-2026', '/blog/high-protein-moringa-recipes-australia-2026', '/blog/what-does-moringa-powder-taste-like-honest-guide-2026', '/blog/dried-curry-leaves-australia-guide', '/blog/darjeeling-black-tea-australia-guide'];
for (const target of criticalPaths) {
  assert.ok(eligible.has(domain + target), `Important restored/commercial URL missing from sitemap: ${target}`);
  if (target !== '/') assert.ok(inlinks.has(domain + target), `No incoming link from other sitemap pages: ${target}`);
}
// Size pages deliberately consolidate indexing on the parent product, but must remain usable.
for (const size of ['100g', '200g']) {
  const target = `/products/moringa-powder/${size}/`;
  const html = fs.readFileSync(fileFor(new URL(target, domain)), 'utf8');
  assert.match(html, /<link rel="canonical" href="https:\/\/nutrithrive\.com\.au\/products\/moringa-powder\/">/);
  assert.doesNotMatch(html, /<meta[^>]*name="robots"[^>]*content="[^"]*noindex/);
  assert.ok(inlinks.has(domain + target), `Size selection missing incoming links: ${size}`);
}
const legacy = new URL('/products/moringa-powder/?v=moringa-400g', domain);
assert.ok(!ruleFor(legacy) || ruleFor(legacy).status === 200, 'Legacy 400g query must not redirect to itself');
for (const [from, to] of [
  ['/products/product-moringa-soap', '/products/moringa-soap/'],
  ['/products/product-combo', '/products/combo-pack/'],
  ['/blog/curry-leaves-health-benefits-science-research-australia-2026', '/blog/curry-leaves-health-benefits-what-the-evidence-says-2026'],
]) {
  const rule = ruleFor(new URL(from, domain));
  assert.equal(rule?.status, 301, `Missing audited alias: ${from}`);
  assert.equal(rule.to, to);
  fileFor(new URL(to, domain));
}
// Catch the historical product-wide response header even when HTML says index.
const config = fs.readFileSync('netlify.toml', 'utf8');
for (const block of config.split('[[headers]]').slice(1)) {
  const route = block.match(/for\s*=\s*"([^"]+)"/)?.[1];
  if (route && /X-Robots-Tag\s*=\s*"[^"]*noindex/i.test(block)) {
    const pattern = new RegExp('^' + route.split('*').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    for (const target of criticalPaths) assert.ok(!pattern.test(target), `Response header blocks ${target}: ${route}`);
  }
}
console.log(`Release integrity passed for ${path.basename(root)}: ${urls.length} canonical sitemap documents, ${criticalPaths.length} linked priority URLs, restored aliases and no product noindex/self-loop.`);
