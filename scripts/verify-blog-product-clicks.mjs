import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { PRODUCTS } from '../storefront/js/data.js';

const source = fs.readFileSync('storefront/js/site.js', 'utf8');
const start = source.indexOf('  function productIdFromHref(');
const end = source.indexOf('  bindBlogProductClicks();', start);
assert.ok(start > 0 && end > start, 'Blog click handler must exist');
const code = source.slice(start, end) + '\n bindBlogProductClicks();';
function setup(pathname = '/blog/handmade-soap-australia-melt-and-pour-guide') {
  const events = [], handlers = [];
  const context = {
    URL,
    location: { pathname, origin: 'https://nutrithrive.com.au' },
    window: { NT_PRODUCTS: PRODUCTS },
    document: { addEventListener(type, handler) { assert.equal(type, 'click'); handlers.push(handler); } },
    trackEvent(name, params) { events.push({ name, ...params }); },
  };
  vm.runInNewContext(code, context);
  const click = (href, { placement = 'article_body', tagged = false, excluded = false, main = true } = {}) => {
    const link = {
      textContent: 'View product', dataset: tagged ? { funnelEvent: 'article_sidebar_product_click' } : {},
      hasAttribute: name => tagged && name === 'data-funnel-event',
      getAttribute: name => name === 'href' ? href : null,
      classList: { contains: () => false },
      closest(selector) {
        if (selector === 'main') return main ? {} : null;
        if (selector.includes('footer')) return excluded ? {} : null;
        if (selector === '.blog-product-sidebar') return placement === 'article_sidebar' ? {} : null;
        if (selector.includes('.article-quick-product')) return placement === 'article_early' ? {} : null;
        return null;
      },
    };
    handlers.forEach(handler => handler({ target: { closest: () => link } }));
  };
  return { events, handlers, click };
}
const s = setup();
for (const p of PRODUCTS) {
  const before = s.events.length;
  s.click(p.href + '?utm_source=blog#details', { tagged: true, placement: 'article_sidebar' });
  assert.equal(s.events.length, before + 1, `${p.id}: one unified event for tagged card`);
  assert.equal(s.events.at(-1).name, 'blog_product_click');
  assert.equal(s.events.at(-1).destination_url, p.href, 'No query strings or fragments in destination');
  assert.equal(s.events.at(-1).cta_location, 'article_sidebar');
}
s.click('/products/moringa-powder/100g/', { placement: 'article_early' });
assert.equal(s.events.at(-1).destination_product, 'moringa-powder');
assert.equal(s.events.at(-1).cta_location, 'article_early');
s.click('/products/moringa-powder/200g/');
assert.equal(s.events.at(-1).destination_product, 'moringa-200g');
s.click('/products/curry-leaves/#details');
assert.equal(s.events.at(-1).destination_url, '/products/curry-leaves/');
const before = s.events.length;
for (const href of ['https://elsewhere.example/products/moringa-soap/', '/products/unknown/', '#faq', '/shipping']) s.click(href);
s.click('/products/moringa-soap/', { excluded: true });
s.click('/products/moringa-soap/', { main: false });
assert.equal(s.events.length, before, 'Ignore external, unknown, navigation and non-product links');
assert.equal(setup('/products/curry-leaves/').handlers.length, 0, 'Only blog pages bind this listener');
console.log('Blog product click checks passed: tagged cards, body links, pack sizes, placement and exclusions.');
