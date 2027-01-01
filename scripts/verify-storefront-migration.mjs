#!/usr/bin/env node
/**
 * Fail-the-build checks after STOREFRONT_PRODUCTION publishes the new UI onto production paths.
 * Does not deploy. Ranking URLs, cart/PayPal wiring, and noindex rules must hold.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { REPO_ROOT, SITE_ROOT } from "./lib/paths.mjs";
import {
  looksTruncatedMeta,
  metaContent,
  normalizeMetaText,
  sameSeoText,
  visibleLength,
} from "./lib/seo-meta.mjs";

const ROOT = REPO_ROOT;
const LIVE = "https://nutrithrive.com.au";
const errors = [];
const deskSeo = JSON.parse(fs.readFileSync(path.join(ROOT, "storefront/seo-desk-2026-10-15.json"), "utf8"));
const notes = [];
const approvedSeoChanges = {
  // Australia buying-intent refresh, 1 December 2026.
  "blog/curry-leaves-coles-woolworths-australia-2026.html": {
    title: "Curry Leaves at Coles & Woolworths: Fresh vs Dried (AU)",
    description: "Buying curry leaves in Australia? Check Coles and Woolworths local stock, compare fresh and dried leaves, or order whole dried leaves: $7 for 30g.",
  },
  "blog/moringa-powder-hair-growth-australia-2026.html": {
    description: "Moringa powder for hair growth in Australia: food, not a hair-loss treatment. Evidence, nutrition limits and when to see your GP. Leaf powder $11/100g.",
  },
  "blog/stress-weight-gain-cortisol-mechanism-what-to-do-2026.html": {
    title: "Guide moved | NutriThrive",
    description: "This guide has moved to a clearer, consolidated NutriThrive article.",
    canonical: "https://nutrithrive.com.au/blog/moringa-calm-mind-stress-brain-fog-cortisol-science-2026",
  },
  "blog/waking-up-at-3am-every-night-australia-2026.html": {
    description: "Wake at 3am every night? Why early-morning waking is so common, the habits that make it worse, and what gets you back to sleep.",
  },
  "blog/fathers-day-gift-under-40.html": {
    title: "Page moved | NutriThrive",
    description: "This seasonal page now leads to the current NutriThrive product.",
    canonical: "https://nutrithrive.com.au/products/gift-pack/",
  },
  "blog/curry-leaves-substitute-what-to-use-2026.html": {
    title: "Curry Leaf Substitute: What to Use in Australia",
    description: "Curry leaf substitute options in Australia: kaffir lime leaf, lemon zest, and when dried leaves beat every swap. Dried pouch $7. Free AU shipping from $49.",
  },
  "blog/how-to-brew-darjeeling-tea-perfectly-2026.html": {
    title: "How to Brew Darjeeling Tea Perfectly (Temp, Time, Leaf)",
    description: "Water temp, steep time, and leaf ratio for Darjeeling in Australian kitchens. Soft next step: Shop Darjeeling black tea.",
  },
  "blog/is-moringa-safe-for-dogs-benefits-dosage-australia-2026.html": {
    title: "Is Moringa Powder Safe for Dogs? AU Dose Checklist",
    description: "Is moringa safe for dogs in Australia? Usually in moderation. Dosage by weight, mixing tips, a simple vet checklist, and when to skip leaf powder.",
  },
  "blog/moringa-vs-spirulina-vs-matcha-comparison-australia.html": {
    title: "Best Greens Powder Australia? Moringa vs Spirulina vs Matcha",
    description: "Moringa vs spirulina vs matcha for Australians: price, taste, and everyday results compared — which greens powder actually earns a spot in the pantry?",
  },
  "blog/moringa-side-effects-what-happens-take-too-much-2026.html": {
    title: "Moringa Side Effects in Australia: Start-Small Guide",
    description: "Common moringa side effects such as an upset stomach, how much is too much in a day, who should check with a GP first, and how to start with a quarter teaspoon.",
  },
  "blog/moringa-powder-victoria-seniors-joint-health.html": {
    title: "How Victorian Seniors Add Moringa Powder to Everyday Meals",
    description: "How Victorian seniors add moringa powder to everyday meals: gentle food-level doses, joint-health context, and what to expect from Melbourne-packed leaf.",
  },
  "blog/ag1-alternative-australia-moringa-comparison-2026.html": {
    title: "AG1 Alternative Australia: AG1 vs Moringa Compared",
    description: "AG1 is a multi-ingredient greens scoop. NutriThrive is plain farm-grown moringa leaf powder: compare purpose and format, then buy the pouch that fits.",
  },
  "blog/what-does-moringa-powder-taste-like-honest-guide-2026.html": {
    title: "What Does Moringa Powder Taste Like? Honest Guide + How to Hide the Taste",
    description: "Moringa powder tastes earthy and green, a bit like spinach, with a bitter finish. How to hide the taste in smoothies, yoghurt and soup, plus a 100g pouch for $11.",
  },
  "blog/natural-pre-workout-moringa-australia-2026.html": {
    title: "Moringa as a Natural Pre-Workout in Australia (2026)",
  },
  "blog/moringa-vs-coffee-melbourne-energy-hack.html": {
    title: "Does Moringa Have Caffeine? Vs Coffee in Melbourne",
    description: "Does moringa leaf powder contain caffeine? No. Here's why it feels different from coffee, and how to stir a little into your morning cup without clumps.",
  },
  "blog/how-much-caffeine-safe-per-day-australia-fsanz-2026.html": {
    title: "How Much Caffeine Per Day in Australia? FSANZ Guide",
    description: "Compare caffeine in coffee and tea using FSANZ maximum levels, serving context and NutriThrive Darjeeling tea details.",
  },
  "blog/science-shade-drying-vs-sun-drying-moringa.html": {
    title: "Shade-Dried vs Sun-Dried Moringa Powder (Australia)",
    description: "Shade-dried vs sun-dried moringa powder in Australia: colour, aroma and heat clues that mark better leaf. How NutriThrive shade-dries before the $11/100g pack.",
  },
  "blog/moringa-brands-comparison-australia-2026.html": {
    title: "Best Moringa Powder Australia 2026 - Price Per 100g Compared",
    description: "$11/100g vs $217/100g vs $132/100g. Best overall for value: NutriThrive. Price per 100g compared, checked 9 Nov 2026.",
  },
  "blog/moringa-capsules-vs-powder-which-is-better-2026.html": {
    description: "$40 for 60 capsules at 500mg is 30g of leaf, about $1.33/g. NutriThrive at $11/100g is $0.11/g. Compare capsules vs powder in Australia.",
  },
  "blog/how-to-choose-moringa-powder-australia-2026.html": {
    title: "Moringa Powder at Coles, Woolworths & Aldi: None at Coles, $11 Direct",
    description: "Moringa powder Coles and Aldi: none on 9 Nov 2026. Moringa powder Woolworths Everyday Market was $5.86-$18.75 per 100g. NutriThrive leaf powder is $11 for 100g, packed in Truganina.",
  },
  "blog/dried-curry-leaves-australia-guide.html": {
    title: "Curry Leaves at Coles, Woolworths and Aldi: Fresh or Dried?",
    description: "Curry leaves at Coles, Woolworths and Aldi, checked 9 November 2026, plus how to buy whole dried curry leaves in Australia: pack size, colour, storage and delivered cost.",
  },
  "blog/darjeeling-black-tea-australia-guide.html": {
    title: "Darjeeling Tea at Woolworths, Coles & T2: 2026 Prices",
    description: "Where to buy Darjeeling tea in Australia: Woolworths, Coles, T2, Lupicia and Queen Vic Market, with prices per 100g checked 9 Nov 2026.",
  },
  "blog/verify-moringa-quality-premium-buyers-checklist-2026.html": {
    title: "Farm-Grown vs Certified Moringa Powder: What to Check",
    description: "What a certification label does and doesn't tell you, and how to check farm-grown moringa leaf powder: origin, drying, batch date and lab paperwork.",
  },
  "blog/fresh-vs-dried-curry-leaves-cooking-comparison-2026.html": {
    title: "Fresh vs Dried Curry Leaves Australia — Taste, Tempering, Storage",
    description: "Fresh vs dried curry leaves Australia: when dried wins, freeze vs dry, tempering ratios and storage. Shop dried curry leaves for pantry tadka.",
  },
  "blog/how-much-caffeine-in-darjeeling-tea-vs-coffee-green-tea-2026.html": {
    title: "How Much Caffeine in Darjeeling Tea vs Coffee (Australia)",
  },
  "blog/darjeeling-tea-vs-english-breakfast-comparison-2026.html": {
    title: "Darjeeling vs English Breakfast Tea: Flavour, Strength &amp; Caffeine",
  },
  "blog/moringa-before-after-workout-timing-guide-2026.html": {
    title: "Moringa Before or After Workout? Timing Guide (Australia)",
  description: "Moringa before or after workout? Timing is habit, not performance. Leaf powder 100g $11, 200g $22, 400g $40. Free AU shipping from $49.",
  },
  "blog/moringa-vs-whey-protein-comparison-2026.html": {
    title: "Moringa vs Whey Protein: Cost, Protein &amp; Everyday Use (AU)",
    description: "Moringa leaf powder is not a whey replacement. Compare protein per serve, then see how a teaspoon fits into a shake you already make at home.",
  },
  "blog/moringa-vs-ashwagandha-comparison-2026.html": {
    title: "Moringa vs Ashwagandha: Key Differences Explained",
    description: "Compare moringa and ashwagandha, including what they are, common uses, evidence limits, side effects and when to speak with a health professional.",
  },
  "blog/moringa-soap-vs-regular-soap-comparison-2026.html": {
    title: "Moringa Soap vs Regular Soap Australia — Honest Compare",
    description: "Moringa soap vs regular soap in Australia: ingredients, who it&#39;s for, and when supermarket soap is fine. Soft next step: Shop moringa soap.",
  },
  "blog/moringa-soap-benefits-skin-guide.html": {
    title: "Moringa Soap Benefits: Real vs Marketing (AU 2026)",
    description: "Moringa soap, $7 for a 95g bar. Moringa soap benefits for skin mean a plain wash, not a treatment. Free AU shipping from $49.",
  },
  "blog/curry-leaves-tea-how-to-make-benefits-2026.html": {
    title: "How to Make Curry Leaf Tea (Dried Leaves) | Australia",
    description: "Simple curry leaf tea with dried leaves: steep time, flavour tips, and how Aussies brew it. Pair with free AU shipping from $49.",
  },
  "blog/moringa-heavy-metals-lab-testing-australia-what-to-look-for-2026.html": {
    title: "Moringa Heavy Metals Lab Testing Australia | What to Look For",
  },
  "blog/is-moringa-worth-it-cost-value-australia-2026.html": {
    title: "Is Moringa Worth It? Cost-Per-Nutrient Breakdown for Australians",
  },
  "blog/moringa-for-breastfeeding-milk-supply-2026.html": {
    title: "Moringa While Breastfeeding: What Evidence Says (Australia)",
  },
  "blog/how-long-does-moringa-powder-last-storage-shelf-life-2026.html": {
    title: "How Long Does Moringa Powder Last? Shelf Life, Expiry & Storage in Australia",
    description: "Does moringa powder expire? Yes. Use the best-before date unopened, and about a year once opened if you know how to store it cool, dry and dark.",
  },
  "blog/is-moringa-safe-for-children-kids-dosage-2026.html": {
    title: "Is Moringa Safe for Children? Kids Dosage & Safety Guide Australia",
    description: "Is moringa safe for children? Keep it to small amounts of leaf powder in food, and talk to your GP before you give it. A parent guide for Australia.",
  },
  "blog/how-to-add-moringa-to-diet.html": {
    title: "How to Use Moringa Powder Daily (Eat, Mix &amp; Dose)",
    description: "How to use moringa powder daily in Australia — eat, mix and dose tips, taste fixes, and shade-dried leaf from $11/100g.",
  },
  "blog/moringa-and-berberine-australia-what-science-says-2026.html": {
    title: "Moringa and Berberine Together (Australia 2026)",
    description: "Moringa leaf powder and berberine in Australia: what published science covers, product forms, and TGA food context, not medical advice. Ask your GP.",
  },
  "blog/rosabella-moringa-reviews-legit-or-overhyped-2026.html": {
    title: "Rosabella Moringa Australia $52 vs NutriThrive $11 - Price Per 100g Compared",
    description: "Rosabella moringa Australia: $52 a bottle, about $217 per 100g, shipped from Ohio. NutriThrive leaf powder is $11 for 100g, packed in Truganina. Checked 9 Nov 2026.",
  },
  "blog/moringa-chemist-warehouse-vs-nutrithrive-quality-test-2025.html": {
    title: "Moringa Capsules and Powder at Chemist Warehouse: Price per 100g",
    description: "Moringa capsules at Chemist Warehouse were $132 per 100g of leaf, against NutriThrive powder at $11 per 100g. Checked 9 Nov 2026. Capsules, tablets and powder compared.",
  },
  "blog/moringa-wellness-shot-recipe-winter-2026.html": {
    title: "Moringa Shot Recipe: A Small Drink You Mix at Home",
    description: "A short recipe for a small moringa drink you mix at home with lemon and ginger. We sell the leaf powder only: 100g, 200g or 400g pouches.",
  },
  "blog/why-premium-moringa-costs-11-not-25-value-vs-markup-2026.html": {
  description: "NutriThrive moringa powder prices as of 13 Oct 2026: 100g $11, 200g $22, 400g $40, with price per 100g. Free AU shipping from $49.",
  },
  "blog/afl-finals-snacks-curry-leaf-tadka.html": {
    description: "AFL finals snacks without party pies: curry-leaf tadka over nuts or popcorn. Dried kari leaf 30g from Truganina at $7, ready before Week 2 Thursday.",
  },
  "blog/chemist-warehouse-greens-vs-moringa-powder-2026.html": {
    description: "Chemist Warehouse greens powders compared with plain moringa leaf powder: ingredients, format and cost, and when a single-ingredient pouch makes sense.",
  },
  "blog/moringa-avocado-toast-recipe-anti-inflammatory-breakfast-2026.html": {
    title: "Moringa Avocado Toast: A 5-Minute Breakfast Recipe",
    description: "Smashed avocado on toast with half a teaspoon of moringa leaf powder, lemon and salt. Ready in five minutes, with tips to keep the flavour mild.",
  },
  "blog/cold-brew-darjeeling-australian-spring-2026.html": {
    description: "Cold-brew Darjeeling tea for Australian spring: fridge method, brew ratios, Melbourne tap tips, and why hot-brew-then-ice goes bitter ($7.50/100g).",
  },
  "blog/high-protein-moringa-recipes-australia-2026.html": {
    description: "High-protein moringa recipes Australia: ten meals and shakes with exact tsp leaf powder and 15–40g protein per serve.",
  },
  "blog/nutrithrive-dried-curry-leaves-tradition-health.html": {
    title: "Dried Curry Leaves: Health Benefits &amp; Uses in Australia",
    description: "Dried curry leaves for Australian cooks: tradition, everyday uses, storage tips, and what to expect from shade-dried leaves packed in Melbourne (2026).",
  },
  "blog/grow-moringa-tree-australia.html": {
    title: "Grow a Moringa Tree in Australia: Pots &amp; Climate Guide",
    description: "How to grow a moringa tree in Australia: pot size, germination, winter dormancy and climate tips for Melbourne, Perth, Qld and warmer AU zones.",
  },
  "blog/fibre-deficiency-australia-bowel-cancer-risk-2026.html": {
    title: "Fibre Deficiency in Australia and Bowel Cancer Risk",
  },
  "blog/gut-brain-connection-digestion-mood-mental-health-2026.html": {
    title: "The Gut-Brain Connection: How Digestion Affects Mood",
  },
  "blog/how-to-age-well-in-your-40s-healthy-ageing-australia-2026.html": {
    title: "How to Age Well in Your 40s: Habits for Your 60s",
  },
  "blog/how-to-build-balanced-plate-no-calorie-counting-2026.html": {
    title: "Build a Balanced Plate Without Counting Calories",
  },
  "blog/longevity-foods-australia-what-to-eat-live-longer-2026.html": {
    title: "Longevity Foods: What Australians Should Eat Daily",
  },
  "blog/omega-3-deficiency-australia-inflammation-food-sources-2026.html": {
    title: "Omega-3 Deficiency in Australia: Signs and Food Sources",
  },
  "blog/how-to-read-moringa-batch-codes-freshness.html": {
    title: "How to Read Moringa Batch Codes: A Freshness Check",
    description: "How to find the lot stamp on a moringa pouch, match it to the seller's lab paperwork, and spot the freshness red flags before you open it.",
  },
  "blog/what-does-aust-l-mean-supplement-label-australia-2026.html": {
    description: "AUST L marks a listed medicine on the ARTG, not a quality stamp. Here's what it means, what it doesn't, and how food powders are labelled differently.",
  },
  "blog/moringa-with-vitamin-c-iron-absorption-guide-2026.html": {
    description: "How to pair moringa leaf powder with vitamin-C foods for plant iron absorption in Australian kitchens. Food guidance, then Shop moringa powder.",
  },
  "blog/moringa-powder-iron-deficiency-australia-2026.html": {
    description: "Moringa powder for iron deficiency in Australia? Leaf powder adds iron and vitamin C as food. $11 for 100g. Not a treatment. See your GP first.",
  },
  "blog/moringa-tablets-vs-powder-australia-2026.html": {
    description: "Moringa tablets vs powder in Australia, compared on price per 100g. NutriThrive powder is $11 for 100g. See the maths before you buy.",
  },
};

// Explicitly approved metadata changes for the seven-blog CTR cleanup.
const moneyBlogSeo = { ...JSON.parse(fs.readFileSync(path.join(ROOT, "storefront/content/money-blogs.json"), "utf8")), ...JSON.parse(fs.readFileSync(path.join(ROOT, "storefront/content/blog-refresh.json"), "utf8")) };
for (const [slug, { title, description }] of Object.entries(moneyBlogSeo)) {
  approvedSeoChanges[`blog/${slug}.html`] = { ...approvedSeoChanges[`blog/${slug}.html`], title, description };
}

function resolveFile(rel) {
  if (rel.startsWith("netlify/") || rel.startsWith("scripts/")) {
    return path.join(ROOT, rel);
  }
  const siteFile = path.join(SITE_ROOT, rel);
  if (fs.existsSync(siteFile)) return siteFile;
  return path.join(ROOT, rel);
}

function isRedirectedBlog(rel) {
  const slug = String(rel || "").replace(/^blog\//, "").replace(/\.html$/, "");
  if (!slug || slug.includes("/")) return false;
  const redirects = fs.readFileSync(path.join(SITE_ROOT, "_redirects"), "utf8");
  return redirects.split("\n").some((line) => {
    const parts = line.trim().split(/\s+/);
    return parts[0] === `/blog/${slug}` && /^301!?$/.test(parts[2] || "");
  });
}

function read(rel) {
  const file = resolveFile(rel);
  if (!fs.existsSync(file)) {
    errors.push(`missing file ${rel}`);
    return "";
  }
  return fs.readFileSync(file, "utf8");
}

function mustInclude(rel, needle, label = needle) {
  const html = read(rel);
  if (html && !html.includes(needle)) errors.push(`${rel}: missing ${label}`);
}

function mustNotInclude(rel, needle, label = needle) {
  const html = read(rel);
  if (html && html.includes(needle)) errors.push(`${rel}: unexpected ${label}`);
}

function attr(html, re, field) {
  const match = html.match(re);
  return match?.[1] || "";
}

function original(rel) {
  for (const spec of [`HEAD:site/${rel}`, `HEAD:${rel}`]) {
    try {
      return execFileSync("git", ["show", spec], {
        cwd: ROOT,
        encoding: "utf8",
        maxBuffer: 20 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      // Try pre- and post-site/ git paths.
    }
  }
  return "";
}

function seoFields(html) {
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] || "";
  return {
    title: normalizeMetaText(title),
    description: normalizeMetaText(metaContent(html, "description") || ""),
    canonical: attr(html, /<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)/i)
      || attr(html, /<link[^>]*href=["']([^"']*)["'][^>]*rel=["']canonical["']/i),
  };
}

// Changing local folders is harmless to Google; changing established public
// article metadata is not. Compare every tracked article against the pre-migration
// commit and fail if its title, description, or canonical moved.
let trackedBlogs = [];
try {
  for (const prefix of ["site/blog", "blog"]) {
    const listed = execFileSync("git", ["ls-tree", "-r", "--name-only", "HEAD", prefix], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim().split("\n").filter((rel) => rel.endsWith(".html") && !rel.includes("/category/") && !rel.includes("/partials/"));
    if (listed.length) {
      trackedBlogs = listed.map((rel) => rel.replace(/^site\//, ""));
      break;
    }
  }
} catch (error) {
  errors.push(`could not read the SEO baseline from git: ${error.message}`);
}
for (const rel of trackedBlogs) {
  if (!fs.existsSync(resolveFile(rel)) && isRedirectedBlog(rel)) continue;
  const before = seoFields(original(rel));
  const after = seoFields(read(rel));
  for (const field of ["title", "description", "canonical"]) {
    if (sameSeoText(before[field], after[field])) continue;
    const approvedValue = approvedSeoChanges[rel]?.[field];
    if (approvedValue != null && sameSeoText(approvedValue, after[field])) continue;
    const deskPath = rel === "blog/index.html" ? "/blog/" : rel.startsWith("blog/") ? `/${rel.replace(/\.html$/, "")}` : "";
    const deskValue = deskSeo[deskPath]?.[field];
    if (deskValue != null && sameSeoText(deskValue, after[field])) continue;
    const renamedJournal =
      field === "title" &&
      String(before[field] || "").replace(/Journal/g, "Blog") === String(after[field] || "");
    if (renamedJournal) continue;
    if (field === "description") {
      const originalHtml = original(rel);
      const naiveBefore = normalizeMetaText(metaContent(originalHtml, "description") || "");
      const repaired =
        (looksTruncatedMeta(before[field]) || looksTruncatedMeta(naiveBefore) || naiveBefore !== normalizeMetaText(before[field])) &&
        !looksTruncatedMeta(after[field]) &&
        visibleLength(after[field]) >= 110 &&
        visibleLength(after[field]) <= 160;
      if (repaired) continue;
    }
    errors.push(`${rel}: ${field} changed during migration`);
  }
}

const generatedHtml = [
  "index.html",
  "products/index.html",
  "404.html",
  "pages/about/about.html",
  "pages/contact/contact.html",
  "pages/faq/faq.html",
  "pages/shipping/shipping-returns.html",
  "pages/legal/privacy-policy.html",
  "pages/shop/cart.html",
  "pages/shop/payment.html",
  "pages/shop/thank-you.html",
  "pages/shop/order-help.html",
  "pages/shop/reorder.html",
  "pages/newsletter/index.html",
  ...trackedBlogs.filter((rel) => !rel.includes("/partials/")),
];
for (const rel of generatedHtml) {
  if (!fs.existsSync(resolveFile(rel)) && isRedirectedBlog(rel)) continue;
  const html = read(rel);
  if (!html) continue;
  for (const match of html.matchAll(/<(?:img|script|link)\b[^>]*\s(?:src|href)=["'](\/assets\/[^"'?#]+)[^"']*["'][^>]*>/gi)) {
    if (!fs.existsSync(path.join(SITE_ROOT, match[1].slice(1)))) errors.push(`${rel}: broken asset ${match[1]}`);
  }
  for (const match of html.matchAll(/<script type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(match[1]); } catch { errors.push(`${rel}: invalid JSON-LD`); }
  }
  if (rel !== "404.html" && !html.includes('rel="icon"')) errors.push(`${rel}: missing favicon`);
  if (/<img\b(?![^>]*\balt=)[^>]*>/i.test(html)) errors.push(`${rel}: image missing alt text`);
  if (/(?:free (?:AU |Australian )?shipping)[^<\n]{0,16}(?:\$|AUD\s*)80|(?:under|clear(?:s|ing)?)\s+(?:AU)?\$80/i.test(html)) {
    errors.push(`${rel}: stale $80 free-shipping threshold`);
  }
  if (/\$49\.50|\b49\.5\b/.test(html)) {
    errors.push(`${rel}: stale $49.50 free-shipping threshold`);
  }
  if (/^blog\/[^/]+\.html$/.test(rel) && rel !== "blog/index.html" && /content="index,\s*follow"/i.test(html)) {
    if (!html.includes("article-quick-product") && !html.includes("article-next-step") && !html.includes("blog-product-sidebar")) {
      errors.push(`${rel}: missing early article-to-product path`);
    }
    if (moneyBlogSeo[path.basename(rel, ".html")]?.relatedGuides !== false && !html.includes("article-related")) errors.push(`${rel}: missing related article navigation`);
    if (/Compare our moringa|Get moringa for this guide/.test(html)) {
      errors.push(`${rel}: weak moringa CTA label returned`);
    }
  }
}

const home = read("index.html");
if (home) {
  const title = attr(home, /<title>([^<]*)<\/title>/i);
  if (title !== "Moringa Powder Australia from $11 | NutriThrive") {
    errors.push(`homepage title changed: "${title}"`);
  }
  if (!/content="index,\s*follow"/i.test(home)) errors.push("homepage is not index,follow");
  mustInclude("index.html", 'rel="canonical" href="https://nutrithrive.com.au/"', "homepage canonical");
  mustInclude("index.html", "/assets/images/og/nutrithrive-share-1200x630.jpg", "share image");
  mustInclude("index.html", "/assets/css/storefront-system", "new UI CSS");
  mustInclude("index.html", "/assets/js/storefront/runtime-cart", "production cart");
  mustInclude("index.html", 'data-nt-live="1"', "live flag");
  mustNotInclude("index.html", "This is a design preview", "preview footer");
  mustNotInclude("index.html", 'href="/checkout/"', "preview checkout link");
  mustNotInclude("index.html", 'href="/journal/"', "homepage still linking to /journal/");
  if (!home.includes('href="/blog/">Blog')) errors.push("homepage missing Blog nav link to /blog/");
}

const startHere = [
  ["blog/curry-leaves-substitute-what-to-use-2026.html", "The best curry leaves substitute, and what to use in each dish", "$49"],
  ["blog/is-moringa-safe-for-dogs-benefits-dosage-australia-2026.html", "Is moringa safe for dogs? What Australian owners should know", null],
  ["blog/moringa-vs-spirulina-vs-matcha-comparison-australia.html", "Three green powders side by side", "$49"],
  ["blog/moringa-side-effects-what-happens-take-too-much-2026.html", "Moringa side effects: what happens if you take too much", null],
  ["blog/moringa-powder-victoria-seniors-joint-health.html", "How older Victorians add moringa to everyday meals", "$49"],
  ["blog/ag1-alternative-australia-moringa-comparison-2026.html", "AG1 or plain moringa powder? A side-by-side", "$49"],
];
for (const [rel, expected, postage] of startHere) {
  if (!fs.existsSync(resolveFile(rel)) && isRedirectedBlog(rel)) continue;
  const html = read(rel);
  if (!html) continue;
  const h1 = html.match(/<h1[^>]*>([^<]*)<\/h1>/i)?.[1]?.replaceAll("&amp;", "&");
  if (h1 !== (moneyBlogSeo[rel.replace(/^blog\//, "").replace(/\.html$/, "")]?.h1 || expected)) errors.push(`${rel}: H1 is "${h1}"`);
  if (postage && !html.includes(postage)) errors.push(`${rel}: missing ${postage}`);
}

function articleHasSubstantialProse(html) {
  const prose = html.split('<div class="prose">')[1]?.split("</article>")[0] || "";
  const words = prose.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean);
  return words.length >= 200 && (prose.match(/<h2\b/g) || []).length >= 3;
}
for (const rel of [
  "blog/grow-moringa-tree-australia.html",
  "blog/how-long-does-moringa-powder-last-storage-shelf-life-2026.html",
  "blog/moringa-wellness-shot-recipe-winter-2026.html",
]) {
  const html = read(rel);
  if (html && !articleHasSubstantialProse(html)) errors.push(`${rel}: article prose is missing or too short`);
}
const teaHtml = read("products/black-tea/index.html");
if (teaHtml && !teaHtml.includes("<title>Darjeeling Loose Leaf Black Tea 100g | $7.50 Australia</title>")) {
  errors.push("products/black-tea/index.html: title not updated");
}
const curryHtml = read("products/curry-leaves/index.html");
if (curryHtml && !curryHtml.includes("<title>Dried Curry Leaves 30g, $7 | Buy Online Australia</title>")) {
  errors.push("products/curry-leaves/index.html: title not updated");
}

const articleRel = "blog/how-to-add-moringa-to-diet.html";
const article = read(articleRel);
if (article) {
  const canonical = attr(article, /<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)/i)
    || attr(article, /<link[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
  if (canonical !== `${LIVE}/blog/how-to-add-moringa-to-diet`) {
    errors.push(`${articleRel}: canonical is "${canonical}"`);
  }
  const title = normalizeMetaText(attr(article, /<title>([^<]*)<\/title>/i));
  if (title !== "How to Add Moringa Powder to Your Diet: 12 Easy Ways") {
    errors.push(`${articleRel}: title changed to "${title}"`);
  }
  if (!/content="(?:index|noindex),\s*follow"/i.test(article)) {
    errors.push(`${articleRel}: missing robots follow directive`);
  }
  mustInclude(articleRel, "/assets/css/storefront-system", "article new UI");
  mustNotInclude(articleRel, 'href="/journal/how-to-add-moringa-to-diet/', "journal slug link on ranking article");
  if (!articleHasSubstantialProse(article)) errors.push(`${articleRel}: article prose is missing or too short`);
}

const blogIndex = read("blog/index.html");
if (blogIndex) {
  mustInclude("blog/index.html", 'rel="canonical" href="https://nutrithrive.com.au/blog/"', "blog index canonical");
  if (!blogIndex.includes('href="/blog/">Blog') && !blogIndex.includes("aria-current=\"page\">Blog")) {
    errors.push("blog index missing Blog nav label");
  }
  mustNotInclude("blog/index.html", 'href="/journal/"', "blog index still linking to /journal/");
  const blogH1 = blogIndex.match(/<h1>([^<]*)<\/h1>/i)?.[1];
  if (blogH1 !== "Notes from the farm and the kitchen") errors.push(`blog/index.html H1 is "${blogH1}"`);
  mustInclude("blog/index.html", "journal-grid--preview", "blog index topic previews");
  mustInclude("blog/index.html", "Explore all", "blog index explore-more links");
  mustInclude("blog/index.html", "data-journal-extra hidden", "extra blog cards stay collapsed");
}

const moringaGuides = read("blog/category/moringa-guides/index.html");
if (moringaGuides) {
  mustInclude("blog/category/moringa-guides/index.html", "<h1>Moringa guides</h1>", "moringa guides category heading");
  mustInclude("blog/category/moringa-guides/index.html", 'rel="canonical" href="https://nutrithrive.com.au/blog/category/moringa-guides/"', "moringa guides canonical");
}

const pdp = read("products/moringa-powder/index.html");
if (pdp) {
  mustInclude("products/moringa-powder/index.html", 'rel="canonical" href="https://nutrithrive.com.au/products/moringa-powder/"', "PDP canonical");
  mustInclude("products/moringa-powder/index.html", "&quot;id&quot;:&quot;moringa-400g&quot;", "default variant catalog id");
  mustInclude("products/moringa-powder/index.html", "data-add=", "add to cart");
  mustInclude("products/moringa-powder/index.html", "pdp-facts-line", "single PDP facts line");
  mustNotInclude("products/moringa-powder/index.html", "data-buy-now=", "buy now removed");
  if (pdp.includes("&quot;id&quot;:&quot;moringa-powder-100g&quot;")) {
    errors.push("products/moringa-powder/index.html: unexpected preview-only product id");
  }
}

const cart = read("pages/shop/cart.html");
if (cart) {
  if (!/noindex/i.test(cart)) errors.push("cart page must stay noindex");
  mustInclude("pages/shop/cart.html", "/assets/js/storefront/cart-page", "new cart UI script");
  mustInclude("pages/shop/cart.html", "/assets/js/storefront/runtime-cart", "production cart");
  mustInclude("pages/shop/cart.html", "/assets/js/storefront/retention", "retention config");
  mustNotInclude("pages/shop/cart.html", 'href="/checkout/"', "preview checkout on live cart");
}

const newsletter = read("pages/newsletter/index.html");
if (newsletter) {
  mustInclude("pages/newsletter/index.html", "/assets/css/storefront-system", "newsletter new UI CSS");
  mustInclude("pages/newsletter/index.html", 'data-nt-live="1"', "live flag");
  mustInclude("pages/newsletter/index.html", 'name="newsletter"', "Netlify newsletter form");
  mustNotInclude("pages/newsletter/index.html", "design-system.min.css", "old design system CSS");
  mustNotInclude("pages/newsletter/index.html", "Join thousands", "old newsletter pitch");
}

const payment = read("pages/shop/payment.html");
if (payment) {
  if (!/noindex/i.test(payment)) errors.push("payment page must stay noindex");
  mustInclude("pages/shop/payment.html", "/assets/css/storefront-system", "new UI CSS");
  mustInclude("pages/shop/payment.html", 'data-nt-live="1"', "live flag");
  mustInclude("pages/shop/payment.html", "/assets/js/storefront/runtime-cart", "production cart");
  mustInclude("pages/shop/payment.html", "paypal-client-config", "PayPal client config");
  mustInclude("pages/shop/payment.html", "paypal-sdk-loader", "PayPal SDK loader");
  mustInclude("pages/shop/payment.html", "/assets/js/storefront/payment-page", "new payment UI script");
  mustInclude("pages/shop/payment.html", 'id="paypal-button-container"', "PayPal buttons mount");
  mustInclude("pages/shop/payment.html", 'id="applepay-container"', "Apple Pay button mount");
  mustInclude("pages/shop/payment.html", 'id="shipping-country"', "shipping country select");
  mustNotInclude("pages/shop/payment.html", "design-system.min.css", "old design system CSS");
  mustNotInclude("pages/shop/payment.html", "footer-v2", "old footer");
  mustNotInclude("pages/shop/payment.html", 'href="/checkout/"', "preview checkout on payment");
}
const paymentJs = read("assets/js/storefront/payment-page.js");
if (paymentJs) {
  if (!paymentJs.includes("paypal-create-order")) errors.push("payment page script lost PayPal create-order");
  if (!paymentJs.includes("paypal-capture-order")) errors.push("payment page script lost PayPal capture-order");
  if (!paymentJs.includes("ntLoadPayPalSdk")) errors.push("payment page script lost PayPal SDK loader");
  for (const eventName of ["begin_checkout", "add_shipping_info", "add_payment_info"]) {
    if (!paymentJs.includes(eventName)) errors.push(`payment page script lost GA ${eventName} event`);
  }
}

const thanks = read("pages/shop/thank-you.html");
if (thanks) {
  if (!/noindex/i.test(thanks)) errors.push("order thank-you page must stay noindex");
  mustInclude("pages/shop/thank-you.html", "/assets/css/storefront-system", "new UI CSS");
  mustInclude("pages/shop/thank-you.html", 'data-nt-live="1"', "live flag");
  mustInclude("pages/shop/thank-you.html", "/assets/js/storefront/thank-you-page", "order thank-you script");
  mustInclude("pages/shop/thank-you.html", "/assets/js/storefront/retention", "retention config");
  mustInclude("pages/shop/thank-you.html", 'id="order-id"', "order reference");
  mustInclude("pages/shop/thank-you.html", "What happens next", "post-purchase next steps");
  mustNotInclude("pages/shop/thank-you.html", "googletagmanager.com/gtag", "inline analytics tag");
  mustNotInclude("pages/shop/thank-you.html", "design-system.min.css", "old design system CSS");
  mustNotInclude("pages/shop/thank-you.html", "footer-v2", "old footer");
  mustNotInclude("pages/shop/thank-you.html", "thank-you-icon", "old checkmark block");
}

const orderHelp = read("pages/shop/order-help.html");
if (orderHelp) {
  if (!/noindex/i.test(orderHelp)) errors.push("order-help page must stay noindex");
  mustInclude("pages/shop/order-help.html", "/assets/js/storefront/retention", "retention config");
  mustInclude("pages/shop/order-help.html", 'id="order-help-app"', "order-help app");
  mustNotInclude("pages/shop/order-help.html", "googletagmanager.com/gtag", "inline analytics tag");
}
const reorderPage = read("pages/shop/reorder.html");
if (reorderPage) {
  if (!/noindex/i.test(reorderPage)) errors.push("reorder page must stay noindex");
  mustInclude("pages/shop/reorder.html", "/assets/js/storefront/retention", "retention config");
  mustInclude("pages/shop/reorder.html", 'id="reorder-app"', "reorder app");
  mustNotInclude("pages/shop/reorder.html", "googletagmanager.com/gtag", "inline analytics tag");
}

const thanksJs = read("assets/js/storefront/thank-you-page.js");
if (thanksJs) {
  if (!thanksJs.includes('gtag("event", "purchase"') && !thanksJs.includes("gtag('event', 'purchase'")) {
    errors.push("thank-you page script lost GA purchase event");
  }
  if (!thanksJs.includes('track", "Purchase') && !thanksJs.includes("track', 'Purchase")) {
    errors.push("thank-you page script lost Reddit Purchase event");
  }
}

const redirects = read("_redirects");
if (redirects) {
  // Netlify carries query parameters into a redirect destination by default.
  // A query-conditioned redirect to the same path therefore loops forever.
  for (const line of redirects.split("\n")) {
    const parts = line.trim().split(/\s+/);
    if (parts[0]?.startsWith("#") || parts.length < 4) continue;
    const destination = parts.at(-2);
    if (/^30[1278]!?$/.test(parts.at(-1)) && parts.slice(1, -2).some(part => part.includes("=")) && destination === parts[0]) {
      errors.push(`_redirects query redirect loops on itself: ${line.trim()}`);
    }
  }
  if (!redirects.includes("/shop /products/ 301")) errors.push("_redirects missing /shop → /products/");
  if (!redirects.includes("/journal/:slug /blog/:slug 301")) errors.push("_redirects missing /journal/:slug → /blog/:slug");
  if (!redirects.includes("/journal /blog/ 301")) errors.push("_redirects missing /journal → /blog/");
  if (!redirects.includes("/journal/ /blog/ 301")) errors.push("_redirects missing /journal/ → /blog/");
  if (redirects.includes("/journal /journal/index.html 200")) errors.push("_redirects still serve /journal as a duplicate index");
  if (redirects.includes("/blog/ /journal/")) errors.push("_redirects must not send /blog/ to /journal/");
  if (!redirects.includes("/cart /pages/shop/cart.html 200")) errors.push("_redirects lost /cart rewrite");
  if (!redirects.includes("/payment /pages/shop/payment.html 200")) errors.push("_redirects lost /payment rewrite");
  if (!redirects.includes("/thank-you.html /pages/shop/thank-you.html 200")) errors.push("_redirects lost /thank-you.html rewrite");
  if (!redirects.includes("/order-help /pages/shop/order-help.html 200")) errors.push("_redirects lost /order-help rewrite");
  if (!redirects.includes("/reorder /pages/shop/reorder.html 200")) errors.push("_redirects lost /reorder rewrite");
  if (!redirects.includes("/newsletter /pages/newsletter/ 301")) errors.push("_redirects missing /newsletter → /pages/newsletter/");
  if (redirects.includes("/shipping /shipping 200")) errors.push("_redirects /shipping is a self-loop 404");
  if (!redirects.includes("/shipping /pages/shipping/shipping-returns.html 200")) {
    errors.push("_redirects lost /shipping rewrite");
  }
  if (redirects.includes("/privacy /privacy-policy 301")) errors.push("_redirects still 301 /privacy to /privacy-policy");
  if (!redirects.includes("/privacy-policy /privacy 301")) {
    errors.push("_redirects lost /privacy-policy 301 to /privacy");
  }
  if (!redirects.includes("/pages/legal/privacy-policy /privacy 301")) {
    errors.push("_redirects lost /pages/legal/privacy-policy 301 to /privacy");
  }
  if (!redirects.includes("/privacy /pages/legal/privacy-policy.html 200")) {
    errors.push("_redirects lost /privacy rewrite");
  }
  if (redirects.includes("/privacy-policy /404.html 404")) {
    errors.push("_redirects still 404s /privacy-policy; must 301 to /privacy");
  }
  const privacyHtml = read("pages/legal/privacy-policy.html");
  if (privacyHtml) {
    const privacyCanon = attr(privacyHtml, /<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)/i)
      || attr(privacyHtml, /<link[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
    if (privacyCanon !== `${LIVE}/privacy`) errors.push(`privacy canonical is "${privacyCanon}"`);
    if (!privacyHtml.includes('property="og:url" content="https://nutrithrive.com.au/privacy"')) {
      errors.push("privacy og:url is not /privacy");
    }
    if (privacyHtml.includes("/privacy-policy")) errors.push("privacy page still references /privacy-policy");
  }
  if (!redirects.includes("/blog/moringa-powder-complete-buyers-guide-australia-2026 /products/moringa-powder/ 301")) {
    errors.push("_redirects missing D1 buyers-guide → powder PDP");
  }
  if (!redirects.includes("/products/darjeeling-tea/ /products/black-tea/ 301")) errors.push("_redirects missing D4 darjeeling-tea → black-tea");
  if (!redirects.includes("/checkout /payment 301")) errors.push("_redirects missing D5 /checkout → /payment");
  if (!redirects.includes("/blog/nutri-thrive-clean-moringa-protein-2026-guide /blog/moringa-brands-comparison-australia-2026 301")) {
    errors.push("_redirects missing D6 protein guide → indexable brands comparison");
  }
  if (!redirects.includes("/blog/gut-health-meal-plan-australia-7-day-guide-2026 /blog/how-to-add-moringa-to-diet 301")) {
    errors.push("_redirects missing D7 gut-plan → how-to-add");
  }
  if (!redirects.includes("/blog/is-moringa-banned-australia-truth-2026 /404.html 410")) {
    errors.push("_redirects lost D2 banned-truth 410 HOLD");
  }
  if (!redirects.includes("/blog/is-moringa-banned-in-australia /404.html 410")) {
    errors.push("_redirects lost D3 banned-in-australia 410 HOLD");
  }
  if (!redirects.includes("/blog/moringa-eyesight-better-than-carrots /404.html 410")) {
    errors.push("_redirects lost eyesight 410");
  }
  if (redirects.includes("/products/patches/") && /\/products\/patches\/\s+\S+\s+301/.test(redirects)) {
    errors.push("_redirects must not 301 /products/patches/");
  }
  if (/edible-beauty[^\n]*301/.test(redirects)) errors.push("_redirects must not 301 edible-beauty");
}

for (const asset of [
  "assets/css/storefront-system.css",
  "assets/js/storefront/site.js",
  "assets/js/storefront/catalog.js",
  "assets/js/storefront/search-index.js",
  "assets/js/storefront/cart-page.js",
  "assets/js/storefront/payment-page.js",
  "assets/js/storefront/thank-you-page.js",
  "assets/js/storefront/retention.js",
  "assets/js/storefront/retention-pages.js",
  "assets/js/storefront/runtime-cart.js",
  "assets/js/storefront/runtime-paypal-client-config.js",
  "assets/js/storefront/runtime-paypal-sdk-loader.js",
  "netlify/functions/paypal-create-order.js",
  "netlify/functions/paypal-capture-order.js",
]) {
  if (!fs.existsSync(resolveFile(asset))) errors.push(`missing ${asset}`);
}

const catalog = read("assets/js/storefront/catalog.js");
const paypalIds = [
  "moringa-powder",
  "moringa-200g",
  "moringa-400g",
  "curry-leaves",
  "black-tea",
  "moringa-soap",
  "combo-pack",
  "gift-pack",
];
for (const id of paypalIds) {
  if (catalog && !catalog.includes(`"id":"${id}"`)) errors.push(`catalog missing PayPal id ${id}`);
}

const storefrontSiteJs = read("assets/js/storefront/site.js");
if (!storefrontSiteJs.includes("G-WH21SW75WP") || !storefrontSiteJs.includes("loadGoogleAnalytics")) {
  errors.push("GA loader is missing from storefront site script");
}
if (storefrontSiteJs.includes("bindCookieChoices") || storefrontSiteJs.includes("applyOptionalConsent")) {
  errors.push("cookie consent gate is still in the storefront site script");
}
if (!storefrontSiteJs.includes("googletagmanager.com/gtag/js")) {
  errors.push("storefront site script no longer loads the Google tag");
}
for (const eventName of ["view_item_list", "select_item", "view_item", "add_to_cart", "remove_from_cart"]) {
  if (!storefrontSiteJs.includes(eventName)) errors.push(`storefront site script lost GA ${eventName} event`);
}
const cartJs = read("assets/js/storefront/cart-page.js");
if (!cartJs.includes("view_cart")) errors.push("cart page script lost GA view_cart event");
if (!cartJs.includes("cart-shipping-note")) errors.push("cart page script lost its shipping-threshold note");
mustNotInclude("pages/shop/cart.html", "data-ship-bar", "removed floating shipping-progress banner");
mustNotInclude("index.html", "googletagmanager.com/gtag", "inline analytics tag");
mustNotInclude("index.html", "data-cookie-banner", "cookie banner");
mustNotInclude("index.html", "data-cookie-settings", "cookie settings");
mustNotInclude("pages/shop/payment.html", "storefront-checkout", "preview checkout on payment");
mustNotInclude("pages/shop/payment.html", "PayPal may open a new tab", "frozen PayPal handoff copy");

if (fs.existsSync(path.join(SITE_ROOT, "journal/how-to-add-moringa-to-diet/index.html"))) {
  notes.push("preview journal article folders still exist under /journal/; Netlify ignore should keep storefront unpublished, and /journal/:slug 301s to /blog/:slug");
}

for (const rel of trackedBlogs) {
  if (!/^blog\/[^/]+\.html$/.test(rel) || rel === "blog/index.html") continue;
  if (!fs.existsSync(resolveFile(rel)) && isRedirectedBlog(rel)) continue;
  const html = read(rel);
  if (!html || /http-equiv=["']refresh["']/i.test(html) || /content=["']noindex/i.test(html)) continue;
  const description = normalizeMetaText(metaContent(html, "description") || "");
  if (looksTruncatedMeta(description)) {
    errors.push(`${rel}: meta description truncates at an apostrophe or mid-sentence ("${description}")`);
  }
  const length = visibleLength(description);
  // Google does not prescribe a fixed length. Catch only descriptions that
  // are too short to explain a page or unusually long, while the truncation
  // checks above catch cut-off sentences and apostrophe errors.
  if (length && (length < 70 || length > 200)) {
    errors.push(`${rel}: description length ${length}`);
  }
}

if (errors.length) {
  console.error(`storefront live verify failed (${errors.length}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`storefront migration verify: ${trackedBlogs.length} ranking article metadata records preserved; assets, structured data, cart and PayPal wiring look intact.`);
for (const note of notes) console.log(`note: ${note}`);
