# Medium-led cooking release — 30 November 2026

Reviewed the account's published-story ranking and the detailed lifetime stats for the strongest relevant curry-leaf and Indian-cooking stories. These are early signals from small samples, not evidence of sales or a promise of search growth. Medium's reads mean at least 30 seconds of reading, not completed articles. Presentations and all-source views are not a valid click-through-rate denominator pair.

The winter curry-leaf story was already adapted at `/blog/curry-leaf-plant-yellow-winter-australia`. Kept that URL and added source attribution and contextual discovery. Adapted the six Indian cooking ideas into `/blog/how-to-use-moringa-powder-indian-cooking`, with product links, existing recipe/taste/storage guides, accurate prices and food-safety notes. Added discovery from the smoothie source. Medium referral destinations use `utm_source=medium`, `utm_medium=referral`, `utm_campaign=medium_winners_20261130` and a per-story `utm_content` value. These measure referral traffic; they do not guarantee search ranking credit.

Necessary publication repairs found in the preceding main commit:

- Restored 18 object keys accidentally removed from the builder; retained the intended noindex/discovery choices.
- Updated the stale redirect assertion to the already-approved indexable brands destination.
- Preserved custom routes appended after the generated routes block, so blog rebuilds retain the latest waking-at-3am and Christmas routing decisions.
- Generated the existing Christmas gift-box URL with the matching canonical, retaining the cart's diwali-gift-box ID. Corrected the source product href. No prices or cart IDs changed.
- Removed stale hardcoded Meta Pixel injection from the generator, preserving the user's prior no-new-Meta-Pixel instruction and the current published-page behaviour.
- Corrected legacy links to the newly retired destinations; no health prose was rewritten.
- Kept edited article dates in schema aligned with editorial metadata and added a check for that field.

The homepage, cart and payment visible text remain unchanged. The checkout source and PayPal fixes remain intact. Checks cover the production build, checkout, SEO, sitemap, ItemList, duplicate scan, editorial sources, previous seven money blogs and performance. No purchase was performed.
