import fs from 'node:fs';
import path from 'node:path';

export const ORIGIN = 'https://nutrithrive.com.au';

export function loadSite(siteDir) {
  const rules = fs.readFileSync(path.join(siteDir, '_redirects'), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(/\s+/))
    .filter((parts) => parts.length === 3)
    .map(([from, to, code]) => ({ from, to, status: Number.parseInt(code, 10), force: code.endsWith('!') }));
  const sitemap = new Set(
    [...fs.readFileSync(path.join(siteDir, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
  );
  return { siteDir, rules, sitemap };
}

function staticFile(siteDir, urlPath) {
  const clean = decodeURIComponent(urlPath);
  const candidates = clean.endsWith('/')
    ? [path.join(siteDir, clean, 'index.html')]
    : [path.join(siteDir, clean), path.join(siteDir, `${clean}.html`), path.join(siteDir, clean, 'index.html')];
  return candidates.find((file) => fs.existsSync(file) && fs.statSync(file).isFile()) || null;
}

function matchRule(rule, urlPath) {
  if (rule.from.endsWith('/*')) {
    const base = rule.from.slice(0, -1);
    return urlPath.startsWith(base) ? rule.to.replace(':splat', urlPath.slice(base.length)) : null;
  }
  return rule.from === urlPath ? rule.to : null;
}

/** Resolve a site path the way Netlify serves it: forced rules first, files shadow unforced rules, rewrites serve files directly. */
export function resolvePath(site, urlPath) {
  const file = staticFile(site.siteDir, urlPath);
  for (const rule of site.rules) {
    const to = matchRule(rule, urlPath);
    if (to === null || (!rule.force && file)) continue;
    if (rule.status === 200) {
      const target = staticFile(site.siteDir, to);
      return target ? { path: urlPath, status: 200, file: target, rewrite: to } : { path: urlPath, status: 404, rewrite: to };
    }
    if (rule.status >= 300 && rule.status < 400) return { path: urlPath, status: rule.status, location: to };
    if (rule.status >= 400) return { path: urlPath, status: rule.status };
  }
  return file ? { path: urlPath, status: 200, file } : { path: urlPath, status: 404 };
}

export function pageMeta(file) {
  const html = fs.readFileSync(file, 'utf8');
  const robots = (html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i) || [])[1] || '';
  const canonical = (html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) || [])[1] || '';
  return { html, robots, canonical, noindex: /noindex/i.test(robots) };
}

/** An absolute nutrithrive.com.au URL is listable only when it serves 200, is indexable, self-canonical and in the sitemap. */
export function indexableUrl(site, url) {
  const { pathname, search, hash } = new URL(url);
  const resolved = resolvePath(site, pathname);
  const problems = [];
  if (search || hash) problems.push('has query or fragment');
  if (resolved.status !== 200) problems.push(`HTTP ${resolved.status}${resolved.location ? ` -> ${resolved.location}` : ''}`);
  if (resolved.file) {
    const meta = pageMeta(resolved.file);
    if (meta.noindex) problems.push('noindex');
    if (meta.canonical && meta.canonical !== url) problems.push(`canonical is ${meta.canonical}`);
  }
  if (!site.sitemap.has(url)) problems.push('not in sitemap');
  return { url, ...resolved, problems };
}
