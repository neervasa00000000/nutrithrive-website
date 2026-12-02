import fs from 'node:fs';
import { applyBlogShop } from './lib/blog-product-sidebar.mjs';
let count = 0;
for (const file of fs.readdirSync('site/blog').filter(file => file.endsWith('.html'))) {
  const path = `site/blog/${file}`;
  const before = fs.readFileSync(path, 'utf8');
  const after = applyBlogShop(before, file.slice(0, -5));
  if (after !== before) fs.writeFileSync(path, after);
  if (after.includes('nt-blog-shop:start')) count++;
}
console.log(`Applied compact product recommendations to ${count} article layouts.`);
