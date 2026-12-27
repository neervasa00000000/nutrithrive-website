#!/usr/bin/env node
/**
 * Directed internal-link graph of the indexable sitemap pages in site/.
 * Contextual links are anchors inside <main> that are not in nav, header, footer, asides,
 * related-post lists, buy boxes, product cards or shop strips.
 *
 * Usage: node scripts/audit-internal-links.mjs [--json out.json] [--target /products/black-tea/ ...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORIGIN, loadSite, pageMeta, resolvePath } from './lib/site-urls.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = loadSite(path.join(ROOT, 'site'));
const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const TEMPLATE_CLASS = /\b(blog-product-sidebar|article-buy-box|blog-shop-strip|article-related|article-toc|breadcrumbs?|product-card|product-grid|christmas-card|related|author|article-quick-product)\b/;
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');

function anchors(html) {
  const body = html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '');
  const stack = [];
  const out = [];
  let open = null;
  for (const m of body.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>|([^<]+)/g)) {
    if (m[4] !== undefined) {
      if (open) open.text += m[4];
      continue;
    }
    const [, closing, rawTag, attrs] = m;
    const tag = rawTag.toLowerCase();
    if (closing) {
      if (tag === 'a' && open) {
        out.push(open);
        open = null;
      }
      const idx = stack.map((e) => e.tag).lastIndexOf(tag);
      if (idx >= 0) stack.length = idx;
      continue;
    }
    if (tag === 'a') {
      const href = (attrs.match(/\bhref="([^"]*)"/) || [])[1];
      const inMain = stack.some((e) => e.tag === 'main');
      const chrome = stack.some((e) => ['header', 'footer'].includes(e.tag)) || !inMain;
      const template = stack.some((e) => ['nav', 'aside'].includes(e.tag) || TEMPLATE_CLASS.test(e.cls));
      open = href ? { href, text: '', kind: chrome ? 'chrome' : template ? 'template' : 'contextual' } : null;
    }
    if (!VOID.has(tag) && !attrs.trim().endsWith('/')) stack.push({ tag, cls: (attrs.match(/\bclass="([^"]*)"/) || [])[1] || '' });
  }
  return out.map((a) => ({ ...a, text: decode(a.text).replace(/\s+/g, ' ').trim() }));
}

function internalPath(href, fromPath) {
  if (/^(mailto:|tel:|javascript:|#)/i.test(href)) return null;
  let url;
  try {
    url = new URL(href, `${ORIGIN}${fromPath}`);
  } catch {
    return null;
  }
  if (url.origin !== ORIGIN) return null;
  return url.pathname;
}

const pages = [...site.sitemap].map((url) => {
  const p = new URL(url).pathname;
  const resolved = resolvePath(site, p);
  return { url, path: p, file: resolved.file };
});
const pathToUrl = new Map(pages.map((p) => [p.path, p.url]));
const inlinks = new Map(pages.map((p) => [p.url, { total: new Set(), contextual: new Map() }]));
const issues = [];
const statusCache = new Map();
const statusOf = (p) => {
  if (!statusCache.has(p)) {
    const r = resolvePath(site, p);
    statusCache.set(p, { ...r, noindex: r.file && /\.html?$/.test(r.file) ? pageMeta(r.file).noindex : false });
  }
  return statusCache.get(p);
};

for (const page of pages) {
  if (!page.file) continue;
  const seen = new Set();
  for (const a of anchors(fs.readFileSync(page.file, 'utf8'))) {
    const target = internalPath(a.href, page.path);
    if (!target || target.startsWith('/assets/') || target.startsWith('/documents/')) continue;
    const st = statusOf(target);
    const key = `${target}|${a.kind}`;
    if (st.status >= 300 && st.status < 400) issues.push({ type: 'redirect', from: page.url, href: a.href, to: st.location, anchor: a.text, kind: a.kind });
    else if (st.status >= 400) issues.push({ type: `broken ${st.status}`, from: page.url, href: a.href, anchor: a.text, kind: a.kind });
    else if (st.noindex) issues.push({ type: 'noindex target', from: page.url, href: a.href, anchor: a.text, kind: a.kind });
    if (seen.has(key)) continue;
    seen.add(key);
    const targetUrl = pathToUrl.get(target);
    if (!targetUrl || targetUrl === page.url) continue;
    const entry = inlinks.get(targetUrl);
    entry.total.add(page.url);
    if (a.kind === 'contextual' && !entry.contextual.has(page.url)) entry.contextual.set(page.url, a.text);
  }
}

const rows = pages
  .map((p) => ({ url: p.url, total: inlinks.get(p.url).total.size, contextual: inlinks.get(p.url).contextual.size, contextualFrom: Object.fromEntries(inlinks.get(p.url).contextual) }))
  .sort((a, b) => a.contextual - b.contextual || a.total - b.total);

const dedupe = (list) => [...new Map(list.map((i) => [`${i.type}|${i.from}|${i.href}`, i])).values()];
const report = { generatedFrom: 'site/sitemap.xml', pages: rows.length, orphans: rows.filter((r) => r.total === 0), weak: rows.filter((r) => r.total > 0 && r.contextual === 0), issues: dedupe(issues), rows };
if (jsonOut) fs.writeFileSync(jsonOut, `${JSON.stringify(report, null, 2)}\n`);

const targets = args.filter((a, i) => args[i - 1] === '--target');
console.log(`Internal links: ${rows.length} indexable sitemap pages; ${report.orphans.length} with no inlinks; ${report.weak.length} with no contextual inlinks; ${report.issues.length} redirect, broken or noindex link targets.`);
for (const t of targets) {
  const row = rows.find((r) => new URL(r.url).pathname === t);
  if (!row) continue;
  console.log(`\n${t}: ${row.total} linking pages, ${row.contextual} contextual`);
  for (const [from, text] of Object.entries(row.contextualFrom)) console.log(`  ${new URL(from).pathname}  "${text}"`);
}
