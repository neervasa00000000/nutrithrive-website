#!/usr/bin/env node
/**
 * site/llms.txt must match its generator, list only canonical indexable sitemap URLs,
 * and avoid unsupported product attributes and expired campaign wording.
 * Usage: node scripts/verify-llms-txt.mjs [--live]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LLMS_PATH, renderLlmsTxt } from './build-llms-txt.mjs';
import { indexableUrl, loadSite } from './lib/site-urls.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const text = fs.readFileSync(LLMS_PATH, 'utf8');

if (text !== renderLlmsTxt()) failures.push('site/llms.txt differs from scripts/build-llms-txt.mjs output; regenerate it instead of editing by hand.');

const urls = [...text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1]);
if (urls.length < 20) failures.push(`Only ${urls.length} links found.`);
const duplicates = urls.filter((u, i) => urls.indexOf(u) !== i);
if (duplicates.length) failures.push(`Duplicate URLs: ${[...new Set(duplicates)].join(', ')}`);

const site = loadSite(path.join(ROOT, 'site'));
for (const url of new Set(urls)) {
  if (!url.startsWith('https://nutrithrive.com.au/')) {
    failures.push(`Not a canonical nutrithrive.com.au URL: ${url}`);
    continue;
  }
  const { problems } = indexableUrl(site, url);
  if (problems.length) failures.push(`${url}: ${problems.join('; ')}`);
}

const prose = text.replace(/\]\([^)]+\)/g, ']').replace('Shown in the cart as "Christmas Gift Box"', '');
const banned = [
  [/first[- ]flush|second[- ]flush|muscatel/i, 'Darjeeling flush or tasting attribute not substantiated for our tea'],
  [/\bdiwali\b|\bchristmas\b|order[- ]by|order before|last post|\blaunches\b/i, 'seasonal deadline or campaign wording'],
  [/lab[- ]tested|heavy metals? tested|pesticide[- ]free/i, 'testing claim beyond the NMI nutrition summary'],
  [/(?<!not certified )organic/i, 'organic claim'],
  [/\b(cures?|treats?|heals?|detox|boosts?)\b/i, 'therapeutic wording'],
  [/—/, 'em dash'],
];
for (const [pattern, reason] of banned) {
  const line = prose.split('\n').find((l) => pattern.test(l));
  if (line) failures.push(`${reason}: ${line.slice(0, 160)}`);
}

if (process.argv.includes('--live')) {
  for (const url of new Set(urls)) {
    const res = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'NutriThrive llms.txt check' } });
    const html = res.status === 200 ? await res.text() : '';
    const robots = (html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i) || [])[1] || '';
    const canonical = (html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) || [])[1] || '';
    if (res.status !== 200) failures.push(`live ${url}: HTTP ${res.status} ${res.headers.get('location') || ''}`);
    else if (/noindex/i.test(robots)) failures.push(`live ${url}: noindex`);
    else if (canonical && canonical !== url) failures.push(`live ${url}: canonical ${canonical}`);
  }
}

if (failures.length) {
  console.error(`llms.txt check failed:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`llms.txt passed: ${new Set(urls).size} unique URLs, all canonical, indexable and in the sitemap${process.argv.includes('--live') ? ', and live with HTTP 200' : ''}.`);
