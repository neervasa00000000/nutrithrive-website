import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fg from 'fast-glob';

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'nutrithrive-release-'));
try {
  for (const file of await fg(['site/**/*.html', 'site/sitemap.xml', 'site/_redirects'])) {
    const target = path.join(fixture, file.slice(5));
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(file, target);
  }
  const run = () => spawnSync(process.execPath, ['scripts/verify-release-integrity.mjs', `--root=${fixture}`], { encoding: 'utf8' });
  assert.equal(run().status, 0, 'Unmodified fixture must pass');
  const cases = [
    ['blog/how-to-add-moringa-to-diet.html', html => html.replace('content="index, follow"', 'content="noindex, follow"'), 'noindex URL in sitemap'],
    ['products/curry-leaves/index.html', html => html.replace('rel="canonical" href="https://nutrithrive.com.au/products/curry-leaves/"', 'rel="canonical" href="https://nutrithrive.com.au/"'), 'canonical differs from sitemap'],
    ['sitemap.xml', xml => xml.replace(/<url>\s*<loc>https:\/\/nutrithrive\.com\.au\/blog\/how-to-add-moringa-to-diet<\/loc>[\s\S]*?<\/url>/, ''), 'Important restored/commercial URL missing from sitemap'],
    ['_redirects', rules => '/products/moringa-powder/ v=moringa-400g /products/moringa-powder/ 301!\n' + rules, 'Legacy 400g query must not redirect'],
  ];
  for (const [name, mutate, message] of cases) {
    const file = path.join(fixture, name), original = fs.readFileSync(file, 'utf8'), changed = mutate(original);
    assert.notEqual(changed, original, `Fixture mutation did not apply: ${name}`);
    fs.writeFileSync(file, changed);
    const result = run();
    assert.notEqual(result.status, 0, `Historical regression went undetected: ${message}`);
    assert.ok((result.stdout + result.stderr).includes(message), result.stderr);
    fs.writeFileSync(file, original);
  }
  console.log('Release regression checks passed: accidental noindex, wrong canonical, lost discovery and legacy redirect loop are rejected.');
} finally { fs.rmSync(fixture, { recursive: true, force: true }); }
