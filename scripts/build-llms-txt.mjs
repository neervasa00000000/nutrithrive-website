#!/usr/bin/env node
/**
 * Generates site/llms.txt from storefront/content/llms.json, the catalogue (storefront/js/data.js),
 * the cart's shipping calculator, and each listed page's own title and meta description.
 * Usage: node scripts/build-llms-txt.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTS } from '../storefront/js/data.js';
import { deliveredCostDetails } from '../storefront/delivered-cost.mjs';
import { displayName } from '../storefront/display-names.mjs';
import { ORIGIN, indexableUrl, loadSite, pageMeta } from './lib/site-urls.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
export const LLMS_PATH = path.join(SITE, 'llms.txt');

const decode = (s) => s
  .replace(/&amp;/g, '&').replace(/&#39;|&#x27;|&rsquo;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const money = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

function pageText(site, urlPath) {
  const url = `${ORIGIN}${urlPath}`;
  const check = indexableUrl(site, url);
  if (check.problems.length) throw new Error(`llms.txt source lists ${url}: ${check.problems.join('; ')}`);
  const { html } = pageMeta(check.file);
  const title = decode((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '').replace(/\s*\|\s*NutriThrive\s*$/, '').trim();
  const description = decode((html.match(/<meta\s+name="description"\s+content="([^"]*)"/) || [])[1] || '').trim();
  return { url, title, description };
}

function productLine(site, entry, labels) {
  const items = entry.ids.map((id) => {
    const p = PRODUCTS.find((product) => product.id === id);
    if (!p) throw new Error(`llms.txt source lists unknown product ${id}`);
    return p;
  });
  const { url } = pageText(site, entry.path);
  const [main] = items;
  const options = items.map((p) => `${labels[p.id] || p.variant} ${money(p.price)}`).join(', ');
  return `- [${entry.name || displayName(main)}](${url}): ${options}. ${entry.facts}`;
}

function shippingLines(postageLabels) {
  const quotes = Object.keys(postageLabels).map((id) => {
    const p = PRODUCTS.find((product) => product.id === id);
    const { rate } = deliveredCostDetails(p);
    if (rate === null) throw new Error(`No AU postage quote for ${id}`);
    return { p, rate };
  });
  const { threshold } = deliveredCostDetails(quotes[0].p);
  const byRate = new Map();
  for (const { p, rate } of quotes) byRate.set(rate, [...(byRate.get(rate) || []), postageLabels[p.id]]);
  const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]);
  const rates = [...byRate].map(([rate, names]) => `${money(rate)} to post one pack (${list(names)})`).join('; ');
  return [
    `- Free Australian shipping on orders from ${money(threshold)}.`,
    `- Below ${money(threshold)}, Australian postage is calculated in the cart from parcel weight: ${rates}.`,
    '- Pickup from Truganina VIC by arrangement; contact us first.',
    '- International postage is calculated from parcel weight.',
  ];
}

export function renderLlmsTxt() {
  const site = loadSite(SITE);
  const source = JSON.parse(fs.readFileSync(path.join(ROOT, 'storefront/content/llms.json'), 'utf8'));
  const link = (urlPath, label, note) => {
    const page = pageText(site, urlPath);
    const text = note || page.description;
    return `- [${label || page.title}](${page.url})${text ? `: ${text}` : ''}`;
  };
  const out = [
    '# NutriThrive',
    '',
    `> ${source.summary}`,
    '',
    '## Products',
    '',
    ...source.products.map((entry) => productLine(site, entry, source.optionLabels)),
    '',
    '## Shipping and pickup',
    '',
    ...shippingLines(source.postageLabels),
    '',
    '## Key pages',
    '',
    ...source.keyPages.map((p) => link(p.path, p.label, p.note)),
  ];
  for (const section of source.sections) out.push('', `## ${section.title}`, '', ...section.paths.map((p) => (typeof p === 'string' ? link(p) : link(p.path, p.label, p.note))));
  out.push('', '## Business', '', ...source.business.map((line) => `- ${line}`), '');
  return out.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = renderLlmsTxt();
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(LLMS_PATH, 'utf8') !== text) {
      console.error('site/llms.txt is out of date. Run node scripts/build-llms-txt.mjs.');
      process.exit(1);
    }
  } else {
    fs.writeFileSync(LLMS_PATH, text);
    console.log(`Wrote site/llms.txt (${text.split('\n').filter((l) => l.startsWith('- [')).length} links).`);
  }
}
