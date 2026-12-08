import fs from 'node:fs';
import fg from 'fast-glob';
import { BLOG_SHOP_VERSION } from './lib/blog-product-sidebar.mjs';

// Keep article prose and metadata untouched; share only the browsing shell.
const home = fs.readFileSync('site/index.html', 'utf8');
const footer = home.match(/<footer\b[^>]*class="[^"]*home-footer[^"]*"[^>]*>[\s\S]*?<\/footer>/)?.[0];
if (!footer) throw new Error('Shared footer missing from generated homepage');
const source = fs.readFileSync('storefront/build.mjs', 'utf8');
const version = name => {
  const value = source.match(new RegExp(`const ${name} = "([^"]+)";`))?.[1];
  if (!value) throw new Error(`Missing asset version: ${name}`);
  return value;
};
const versions = [
  [/\/assets\/css\/storefront-system(?:\.min)?\.css/, version('CSS_ASSET_VERSION')],
  [/\/assets\/js\/storefront\/site(?:\.min)?\.js/, version('SITE_ASSET_VERSION')],
  [/\/assets\/js\/storefront\/payment-page(?:\.min)?\.js/, version('PAYMENT_ASSET_VERSION')],
  [/\/assets\/js\/storefront\/thank-you-page(?:\.min)?\.js/, version('THANK_YOU_ASSET_VERSION')],
];
let count = 0;
for (const file of await fg('site/**/*.html')) {
  const original = fs.readFileSync(file, 'utf8');
  if (!original.includes('/assets/css/storefront-system')) continue;
  let html = original.replace(/<footer\b[^>]*class="site-footer(?:\s[^"]*)?"[^>]*>[\s\S]*?<\/footer>/, () => footer);
  html = html.replace(/(src|href)="(\/assets\/[^"?#]+)(?:\?[^"#]*)?"/g, (tag, attr, asset) => {
    const match = versions.find(([pattern]) => pattern.test(asset));
    const assetVersion = file.startsWith('site/blog/') && asset.includes('/css/storefront-system') ? BLOG_SHOP_VERSION : match?.[1];
    return match ? `${attr}="${asset}?v=${assetVersion}"` : tag;
  });
  html = html.replace(/(<a\b[^>]*class="logo"[^>]*>\s*<img\b[^>]*\balt=)"NutriThrive"/g, '$1""');
  html = html.replace(/^[ \t]+$/gm, '');
  if (html !== original) { fs.writeFileSync(file, html); count++; }
}
console.log(`Shared structure applied to ${count} pages: compact footer and current shared assets.`);
