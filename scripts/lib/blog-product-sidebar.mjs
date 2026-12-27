import { PRODUCTS } from '../../storefront/js/data.js';

export const BLOG_SHOP_VERSION = '20261223-blog-layout-3';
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

export function renderBlogShop(slug) {
  const ids = blogShopProducts(slug);
  // A neutral shop link serves informational articles where no product is appropriate.
  // It never labels an unrelated soap/tea as a remedy for the article's topic.
  const products = (ids.length ? ids : ['moringa-soap']).map(id => PRODUCTS.find(p => p.id === id));
  const relevant = ids.length > 0;
  return `<aside class="blog-product-sidebar" aria-label="NutriThrive shop"${mobileBuyingGuides.has(slug) ? ' data-mobile-buying-guide' : ''}><div class="blog-product-sidebar-inner">
    <p class="kicker">${relevant ? 'Shop this topic' : 'From our shop'}</p>
    <h2>${relevant ? 'From NutriThrive' : 'Explore NutriThrive'}</h2>
    ${!relevant ? '<p class="blog-shop-context">Retailer information, separate from this article. These products are not treatments or pet products.</p>' : ''}
    ${products.map(p => `<div class="blog-shop-product">
      <a class="blog-shop-image" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}" aria-label="View ${escape(p.name)}"><img src="${escape(p.image.replace(/\.webp$/, '-card-160.webp'))}" alt="${escape(p.id === "diwali-gift-box" ? "Darjeeling tea included in the Christmas Gift Box" : `${p.name} ${p.variant}`)}" width="88" height="88" loading="lazy" decoding="async"></a>
      <div><h3><a href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">${escape(p.name)}</a></h3><p class="blog-shop-price">$${p.price.toFixed(2)} AUD <span>· ${escape(p.variant)}</span></p>${p.id === "diwali-gift-box" ? '<p class="blog-shop-context">Tea pictured; box also includes curry leaves and soap.</p>' : ""}<a class="blog-shop-link" href="${escape(p.href)}" data-funnel-event="article_sidebar_product_click" data-article="${escape(slug)}" data-product="${escape(p.id)}">View product →</a></div>
    </div>`).join('')}
    <p class="blog-shop-postage">Postage applies below $49. Free AU shipping from $49.</p>
    <a class="blog-shop-all" href="/products/">Browse all products →</a>
  </div></aside>`.replace(/^[ \t]+$/gm, "");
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
  html = html.replace(/<nav class="article-related"[\s\S]*?<\/nav>/g, '');
  const block = `<!-- nt-blog-shop:start --><div class="blog-support-rail">${renderBlogShop(slug)}${related}</div><!-- nt-blog-shop:end -->`;
  if (html.includes('<!-- nt-blog-shop:start -->')) {
    html = html.replace(/<!-- nt-blog-shop:start -->[\s\S]*?<!-- nt-blog-shop:end -->/g, block);
  } else {
    const i = html.indexOf('</article>') + '</article>'.length;
    html = html.slice(0, i) + `\n${block}` + html.slice(i);
  }
  return html.replace(/(href="\/assets\/css\/storefront-system(?:\.min)?\.css)(?:\?[^"#]*)?"/g, `$1?v=${BLOG_SHOP_VERSION}"`);
}
