import { PRODUCTS } from '../../storefront/js/data.js';
import { deliveredCostDetails } from '../../storefront/delivered-cost.mjs';
import { displayName } from '../../storefront/display-names.mjs';

export const BLOG_SHOP_VERSION = '20261229-shared-ui';
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function blogShopProducts(slug) {
  // No therapeutic implication, pet recommendation or new moringa food promotion.
  if (/dog|children|pregnan|breast|blood|diabet|side-effects|berberine|eye-twitch|ultra-processed|potato|rosabella|capsules|moringa-vs-coffee|health|hair|weight-loss|menopaus|thyroid|pcos|fatigue|anxiety/.test(slug)) return [];
  if (/gift|diwali|hamper/.test(slug)) return ['diwali-gift-box', 'black-tea'];
  if (/curry|karipatta|tadka|dahl/.test(slug)) return ['curry-leaves'];
  if (/darjeeling|black-tea|brew.*tea|caffeine/.test(slug)) return ['black-tea'];
  if (/soap|skin|face-mask/.test(slug)) return ['moringa-soap'];
  return [];
}

export const mobileBuyingGuides = new Set([
  'curry-leaves-coles-woolworths-australia-2026',
  'dried-curry-leaves-australia-guide',
  'darjeeling-black-tea-australia-guide',
  'handmade-soap-australia-melt-and-pour-guide',
]);

// Pilot: Add to cart and one-pack postage on buyer-intent articles only.
export const blogCardPilot = new Set([
  'dried-curry-leaves-australia-guide',
  'curry-leaves-coles-woolworths-australia-2026',
  'darjeeling-tea-vs-english-breakfast-comparison-2026',
  'darjeeling-black-tea-australia-guide',
]);

// Moringa buying blogs keep the neutral shop heading, but offer 100g powder.
export const moringaBuyingShop = new Set([
  'moringa-chemist-warehouse-vs-nutrithrive-quality-test-2025',
  'how-to-choose-moringa-powder-australia-2026',
  'moringa-brands-comparison-australia-2026',
  'buy-moringa-powder-online-australia',
  'where-to-buy-moringa-powder-australia-2026',
  'moringa-capsules-vs-powder-which-is-better-2026',
  'moringa-powder-100g-200g-400g-which-pack-size',
  'why-premium-moringa-costs-11-not-25-value-vs-markup-2026',
]);

const cartPayload = p => escape(JSON.stringify({ id: p.id, name: p.name, price: p.price, image: p.image, href: p.href, variant: p.variant, weight: p.weight || 0 }));

function pilotPostage(p) {
  const { rate, threshold } = deliveredCostDetails(p);
  return rate === null ? '' : `<p class="blog-shop-postage" data-blog-card-postage>One-pack AU postage $${rate.toFixed(2)}. Free on orders from $${threshold}.</p>`;
}

export function renderBlogShop(slug) {
  if (moringaBuyingShop.has(slug)) {
    const p = PRODUCTS.find(product => product.id === 'moringa-powder');
    return `<aside class="blog-product-sidebar" aria-label="NutriThrive shop"><div class="blog-product-sidebar-inner">
    <p class="kicker">From our shop</p>
    <h2>Explore NutriThrive</h2>
    <p class="blog-shop-context">Retailer information, separate from this article. These products are not treatments or pet products.</p>
    <div class="blog-shop-product">
      <a class="blog-shop-image" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}" aria-label="View ${escape(p.name)}"><img src="${escape(p.image.replace(/\.webp$/, '-card-160.webp'))}" alt="${escape(`${p.name} ${p.variant}`)}" width="88" height="88" loading="lazy" decoding="async"></a>
      <div><h3><a href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">${escape(p.name)}</a></h3><p class="blog-shop-price">$${p.price.toFixed(2)} <span>· ${escape(p.variant)}</span></p><p class="blog-shop-postage" data-blog-card-postage>One-pack AU postage $11.12. Free on orders from $49.</p><button class="btn btn-primary blog-shop-add" type="button" data-add="${cartPayload(p)}" data-label="Add to cart">Add to cart</button><a class="blog-shop-link" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">View product →</a></div>
    </div>
    <a class="blog-shop-all" href="/products/">Browse all products →</a>
  </div></aside>`.replace(/^[ \t]+$/gm, "");
  }
  const ids = blogShopProducts(slug);
  // A neutral shop link serves informational articles where no product is appropriate.
  // It never labels an unrelated soap/tea as a remedy for the article's topic.
  const products = (ids.length ? ids : ['moringa-soap']).map(id => PRODUCTS.find(p => p.id === id));
  const relevant = ids.length > 0;
  const pilot = relevant && blogCardPilot.has(slug);
  if (pilot) {
    return `<aside class="blog-product-sidebar" aria-label="NutriThrive shop"${mobileBuyingGuides.has(slug) ? ' data-mobile-buying-guide' : ''} data-blog-card-pilot><div class="blog-product-sidebar-inner">
    <p class="kicker">Shop this topic</p>
    <h2>From NutriThrive</h2>
    ${products.map(p => `<div class="blog-shop-product">
      <a class="blog-shop-image" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}" aria-label="View ${escape(p.name)}"><img src="${escape(p.image.replace(/\.webp$/, '-card-160.webp'))}" alt="${escape(`${p.name} ${p.variant}`)}" width="88" height="88" loading="lazy" decoding="async"></a>
      <div><h3><a href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">${escape(p.name)}</a></h3><p class="blog-shop-price">$${p.price.toFixed(2)} <span>· ${escape(p.variant)}</span></p>${pilotPostage(p)}<button class="btn btn-primary blog-shop-add" type="button" data-add="${cartPayload(p)}" data-label="Add to cart">Add to cart</button><a class="blog-shop-link" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">View product →</a></div>
    </div>`).join('')}
    <a class="blog-shop-all" href="/products/">Browse all products →</a>
  </div></aside>`.replace(/^[ \t]+$/gm, "");
  }
  return `<aside class="blog-product-sidebar" aria-label="NutriThrive shop"${mobileBuyingGuides.has(slug) ? ' data-mobile-buying-guide' : ''}><div class="blog-product-sidebar-inner">
    <p class="kicker">${relevant ? 'Shop this topic' : 'From our shop'}</p>
    <h2>${relevant ? 'From NutriThrive' : 'Explore NutriThrive'}</h2>
    ${!relevant ? '<p class="blog-shop-context">Retailer information, separate from this article. These products are not treatments or pet products.</p>' : ''}
    ${products.map(p => `<div class="blog-shop-product">
      <a class="blog-shop-image" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}" aria-label="View ${escape(p.name)}"><img src="${escape(p.image.replace(/\.webp$/, '-card-160.webp'))}" alt="${escape(p.id === "diwali-gift-box" ? "Darjeeling tea included in the Tea, Curry Leaf & Soap Gift Box" : `${p.name} ${p.variant}`)}" width="88" height="88" loading="lazy" decoding="async"></a>
      <div><h3><a href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">${escape(p.name)}</a></h3><p class="blog-shop-price">$${p.price.toFixed(2)} AUD <span>· ${escape(p.variant)}</span></p>${p.id === "diwali-gift-box" ? '<p class="blog-shop-context">Tea pictured; box also includes curry leaves and soap.</p>' : ""}<a class="blog-shop-link" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">View product →</a></div>
    </div>`).join('')}
    <p class="blog-shop-postage">Postage applies below $49. Free AU shipping from $49.</p>
    <a class="blog-shop-all" href="/products/">Browse all products →</a>
  </div></aside>`.replace(/^[ \t]+$/gm, "");
}

// Australian buyer boxes on curry leaf, tea, soap and gift articles. "high" adds a mid-article box.
// Ingestible moringa is never offered here, and health articles are not listed.
export const buyBoxArticles = {
  'curry-leaves-coles-woolworths-australia-2026': ['curry-leaves', 'early-only'],
  'dried-curry-leaves-australia-guide': ['curry-leaves', 'early-only'],
  'darjeeling-black-tea-australia-guide': ['black-tea', 'high'],
  'diwali-hampers-australia': ['diwali-gift-box', 'high'],
  'gifts-for-tea-lovers-australia': ['black-tea', 'high'],
  'handmade-soap-australia-melt-and-pour-guide': ['moringa-soap', 'high'],
  'curry-leaf-butter-recipe-dried-curry-leaves': ['curry-leaves', 'med'],
  'curry-leaf-podi-recipe-dried-curry-leaves': ['curry-leaves', 'med'],
  'curry-leaves-dahl-recipe-30-minutes-australia-2026': ['curry-leaves', 'med'],
  'curry-leaves-recipes-beyond-dal': ['curry-leaves', 'med'],
  'curry-leaves-substitute-what-to-use-2026': ['curry-leaves', 'med'],
  'curry-leaves-tea-how-to-make-benefits-2026': ['curry-leaves', 'med'],
  'curry-leaves-vs-curry-powder-difference-explained-2026': ['curry-leaves', 'med'],
  'darjeeling-tea-vs-english-breakfast-comparison-2026': ['black-tea', 'med'],
  'diwali-gift-guide-curry-leaves-tea-australia': ['diwali-gift-box', 'med'],
  'diwali-gifts-for-friends-curry-leaf-snacks': ['curry-leaves', 'med'],
  'dried-curry-leaves-quality-guide-how-to-use': ['curry-leaves', 'med'],
  'how-much-caffeine-in-darjeeling-tea-vs-coffee-green-tea-2026': ['black-tea', 'med'],
  'how-to-brew-darjeeling-tea-perfectly-2026': ['black-tea', 'med'],
  'moringa-vs-curry-leaves-difference-australia': ['curry-leaves', 'med'],
};

const BUY_BOX_EVENTS = { early: 'article_early_product_click', mid: 'article_mid_product_click', end: 'article_end_product_click' };

export function renderBuyBox(p, slug, placement) {
  const { rate, threshold } = deliveredCostDetails(p);
  const event = `data-funnel-event="${BUY_BOX_EVENTS[placement]}" data-article="${escape(slug)}" data-product="${escape(p.id)}"`;
  const postage = rate === null ? 'AU postage is calculated in your cart.' : `One-pack AU postage $${rate.toFixed(2)}.`;
  return `<!-- nt-buy-box:${placement} --><aside class="article-buy-box" data-buy-box="${placement}" aria-label="Buy ${escape(displayName(p))}">
<a class="article-buy-box__media" href="${escape(p.href)}" ${event} tabindex="-1" aria-hidden="true"><img src="${escape(p.image.replace(/\.webp$/, '-card-160.webp'))}" alt="" width="80" height="80" loading="lazy" decoding="async"></a>
<div class="article-buy-box__body">
<p class="article-buy-box__title"><a href="${escape(p.href)}" ${event}>${escape(displayName(p))}</a> <span>${escape(p.variant)}</span></p>
<p class="article-buy-box__price">$${p.price.toFixed(2)}</p>
<p class="article-buy-box__facts">${postage} Free shipping on orders from $${threshold}. <a href="/contact">Pickup from Truganina by arrangement</a>.</p>
</div>
<button class="btn btn-primary article-buy-box__add" type="button" data-add="${cartPayload(p)}" data-label="Add to cart">Add to cart</button>
</aside><!-- /nt-buy-box:${placement} -->`;
}

function midArticleIndex(html, from, to) {
  const heads = [...html.slice(from, to).matchAll(/<h2[\s>]/g)].map(m => from + m.index);
  if (heads.length < 4) return -1;
  const middle = from + (to - from) / 2;
  const inner = heads.slice(1, -1);
  return inner.reduce((best, i) => Math.abs(i - middle) < Math.abs(best - middle) ? i : best, inner[0]);
}

export function applyBuyBoxes(html, slug) {
  html = html.replace(/<!-- nt-buy-box:(early|mid|end) -->[\s\S]*?<!-- \/nt-buy-box:\1 -->\n?/g, '');
  const entry = buyBoxArticles[slug];
  if (!entry) return html;
  const p = PRODUCTS.find(product => product.id === entry[0]);
  // The early box replaces the short first-screen product prompt.
  html = html.replace(/<aside class="article-quick-product"[\s\S]*?<\/aside>\s*/, '').replace(/<p class="article-next-step">[\s\S]*?<\/p>\s*/, '');
  const articleStart = html.indexOf('<article');
  const articleEnd = html.indexOf('</article>');
  let early = html.indexOf('<details class="article-contents"', articleStart);
  if (early < 0) early = html.indexOf('<nav class="article-toc"', articleStart);
  if (early < 0 || early > articleEnd) early = html.indexOf('<h2', articleStart);
  // Large hero images push the box below the first screen, so it sits above them.
  const hero = html.indexOf('<div class="article-hero"', articleStart);
  if (hero > 0 && hero < early) early = hero;
  const author = html.lastIndexOf('<aside class="article-author"', articleEnd);
  const related = html.lastIndexOf('<nav class="article-related"', articleEnd);
  const faq = html.indexOf('id="faq"', early);
  let end = related > early && (faq < 0 || related > faq) ? related : author > early ? author : articleEnd;
  const tocClose = html.indexOf('</nav>', early);
  const mid = entry[1] === 'high' ? midArticleIndex(html, tocClose > 0 && tocClose < end ? tocClose : early, faq > early && faq < end ? faq : end) : -1;
  const endIndex = entry[1] === 'early-only' ? -1 : end;
  const inserts = [[endIndex, renderBuyBox(p, slug, 'end')], [mid, renderBuyBox(p, slug, 'mid')], [early, renderBuyBox(p, slug, 'early')]]
    .filter(([i]) => i > 0).sort((a, b) => b[0] - a[0]);
  for (const [i, box] of inserts) html = `${html.slice(0, i)}${box}\n${html.slice(i)}`;
  return html;
}

export function applyBlogShop(html, slug) {
  if (!html.includes('class="wrap article-layout"') || !html.includes('</article>')) return html;
  html = html.replace(/<aside class="article-sidebar"[\s\S]*?<\/aside>/g, '');
  // Native disclosure keeps long contents lists available without delaying the answer.
  if (!html.includes('class="article-contents"')) {
    html = html.replace(/<nav class="article-toc"[\s\S]*?<\/nav>/,
      nav => `<details class="article-contents"><summary>On this page</summary>${nav}</details>`);
  }
  // Reuse the curated navigation rather than adding a second set of recommendations.
  // The asset pass also applies this shell to preserved articles, without rewriting prose.
  let related = html.match(/<nav class="article-related"[\s\S]*?<\/nav>/)?.[0] || '';
  // This preserved article's old recommendations were unrelated buying guides.
  // Update its navigation only; leave its protected editorial content intact.
  if (slug === 'moringa-calm-mind-stress-brain-fog-cortisol-science-2026') {
    related = `<nav class="article-related" aria-labelledby="related-${slug}"><p class="kicker">Continue with</p><h2 id="related-${slug}">Related reading</h2><ul><li><a href="/blog/gut-brain-connection-digestion-mood-mental-health-2026" data-funnel-event="article_context_link_click" data-article="${slug}">The gut-brain connection: digestion and mood</a></li></ul></nav>`;
  }
  html = html.replace(/\s*<nav class="article-related"[\s\S]*?<\/nav>/g, '');
  html = applyBuyBoxes(html, slug);
  const block = `<!-- nt-blog-shop:start --><div class="blog-support-rail">${renderBlogShop(slug)}${related}</div><!-- nt-blog-shop:end -->`;
  if (html.includes('<!-- nt-blog-shop:start -->')) {
    html = html.replace(/<!-- nt-blog-shop:start -->[\s\S]*?<!-- nt-blog-shop:end -->/g, block);
  } else {
    const i = html.indexOf('</article>') + '</article>'.length;
    html = html.slice(0, i) + `\n${block}` + html.slice(i);
  }
  return html.replace(/(href="\/assets\/css\/storefront-system(?:\.min)?\.css)(?:\?[^"#]*)?"/g, `$1?v=${BLOG_SHOP_VERSION}"`);
}
