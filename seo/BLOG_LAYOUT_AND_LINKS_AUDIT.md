# Blog layout and internal linking

Implemented on a branch based on main commit `875e4935e`, including the six recently published articles. This change does not deploy the website.

## Findings and changes

- The former 720px article and 280px sidebar left unused desktop space. The shared layout now centres a flexible reading column and a wider support rail within a 1240px maximum container.
- Removed 45 duplicate legacy product sidebars. Every article now has one support rail with compact product imagery and its existing related-reading navigation.
- Long contents lists now use a native keyboard-accessible disclosure with plus/minus controls. Breadcrumbs stay on one line; hero images have a 360px maximum height.
- The tablet breakpoint is 960px. Narrower screens use one centred reading column, with the existing early-product placement retained for the four buying guides.
- Related recommendations prefer a contextual editorial link and retain same-topic discovery paths, rather than placing a globally prioritised patches article first on powder-buying guides.
- Replaced unrelated recommendations in the preserved stress article's navigation with a relevant link to the previously orphaned gut-brain guide. Its editorial body remains unchanged.

## Verification

- 125 article layouts share the same shell, including the six new articles.
- 89 sitemap articles: 652 article-to-article links and seven section links checked. No missing destinations, retired redirect destinations, broken fragments or articles without an incoming article link.
- Compared article prose, titles, descriptions, canonicals and robots directives with the current main: no changes beyond related-navigation placement.
- Desktop at 1280px, tablet at 1024px and mobile at 390px: no horizontal overflow in the sampled article layouts. Checked contents activation by pointer and keyboard, related-article navigation, small product images and the updated mobile breadcrumb treatment.
- `npm run build`, the SEO baseline, blog product-click checks, sitemap SEO audit, release integrity/regressions and `git diff --check` passed.
- Catalogue prices, postage rules, checkout and PayPal implementation were not changed. Other pages receive only the shared JavaScript cache-version update.

## Maintenance

Edit `storefront/css/system.css` for the article grid and typography, `scripts/lib/blog-product-sidebar.mjs` for the shared shell, and `storefront/build.mjs` for recommendation selection. `storefront/js/site.js` preserves the existing buying-guide placement across breakpoints.

`scripts/verify-blog-layout-links.mjs` runs during `npm run build`. It checks the generated article shell and the sitemap article link graph, excluding global header/footer navigation so those links cannot mask an orphaned article.
