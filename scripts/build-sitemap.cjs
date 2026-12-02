#!/usr/bin/env node
/**
 * Regenerates /sitemap.xml from the repo filesystem.
 * Run from repo root: node scripts/build-sitemap.cjs
 *
 * lastmod uses the last git commit date per file (with git-index path normalisation and
 * HEAD-date fallback before mtime). Final mtime fallback uses Australia/Melbourne calendar
 * dates so CI (UTC) matches local regeneration for.au — runner-local getDate() caused
 * off-by-one lastmod and flaky `git diff` vs committed sitemap.xml.
 * PR builds must use the PR head checkout (see.github/workflows/sitemap.yml), not the
 * merge commit, or git history for lastmod can differ from what authors regenerate locally.
 *
 * Excludes: noindex pages (set INCLUDE_NOINDEX=1 to list them anyway), blocklisted paths,
 * thank-you flows. Run: node scripts/build-sitemap.js
 */

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { REPO_ROOT, SITE_ROOT } = require("./lib/paths.cjs");

const BASE = "https://nutrithrive.com.au";
const articleRefresh = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "storefront/content/blog-refresh.json"), "utf8"));

/** Paths that must never appear in the sitemap (relative to repo root, posix). */
const PATH_BLOCKLIST = new Set([
  "tools/check-paypal-buttons.html",
  "scripts/moringa-melbourne-report-head.inc.html",
  "pages/shop/cart.html",
  "pages/contact/thank-you.html",
  "pages/newsletter/thank-you.html",
  "pages/shop/thank-you.html",
  "pages/contact/index.html",
  "pages/products/index.html",
  "pages/homepage/index.html",
  "pages/benefits/moringa-benefits.html",
  "pages/melbourne-page.html",
  "scripts/quit-sugar-article-body.html",
  "scripts/templates/v2/pages/moringa-powder-test.html",
  "pages/shop/payment.html",
  "journal/index.html",
  "buy-moringa-powder-australia/index.html",
  "shared/components/author-bio.html",
  "assets/includes/header.html",
  "assets/includes/footer.html",
  "arcade/japan.html",
  "teleprompter-recorder-extension/popup.html",
  "teleprompter-recorder-extension/recorder.html",
  "teleprompter-recorder-extension/teleprompter.html",
  "blog/partials/blog-sidebar.html",
]);

const REDIRECT_SOURCE_BLOCKLIST = new Set([
  'blog/fathers-day-gift-under-40.html',
  'blog/iron-deficiency-australian-women-abs-real-numbers-2026.html',
  'blog/vitamin-d-deficiency-australia-sunny-country-paradox-2026.html',
  'blog/best-superfoods-australia-comparison-health-conscious-adults.html',
  'blog/where-to-buy-moringa-in-australia-online-vs-stores-2026-guide.html',
  'blog/moringa-brands-reviewed-australia-2025-verdict.html',
  'blog/best-rated-moringa-capsules-powders-australia-2026-ultimate-guide.html',
  'blog/is-moringa-banned-australia-truth-2026.html',
  'blog/is-moringa-safe-during-pregnancy-2026.html',
  'blog/stress-weight-gain-cortisol-mechanism-what-to-do-2026.html',
]);

const INCLUDE_NOINDEX = process.env.INCLUDE_NOINDEX === "1" || process.argv.includes("--include-noindex");

/** HTML paths included in the sitemap even when the page has noindex (strategic exceptions). */
const INCLUDE_DESPITE_NOINDEX = new Set(["blog/index.html"]);

function redirectSources() {
  const file = path.join(SITE_ROOT, "_redirects");
  if (!fs.existsSync(file)) return new Set();
  const sources = new Set();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const [from,, rawStatus] = line.replace(/#.*/, "").trim().split(/\s+/);
    const status = Number.parseInt(rawStatus, 10);
    if (from?.startsWith("/") && !from.includes("*") && status >= 300 && status < 400) {
      sources.add(from);
    }
  }
  return sources;
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function walkHtml(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    if (name.isDirectory()) {
      if (
        name.name === ".git" ||
        name.name === "node_modules" ||
        name.name === ".firecrawl" ||
        name.name === ".netlify" ||
        name.name === ".netlify-publish" ||
        name.name === ".build" ||
        name.name === "audit" ||
        name.name === "nutrithrive_labs" ||
        name.name === "gas-guardian" ||
        name.name === "arkive" ||
        name.name === "private" ||
        name.name === "scripts" ||
        name.name === "storefront"
      ) {
        continue;
      }
      walkHtml(full, out);
    } else if (
      name.isFile() &&
      name.name.toLowerCase().endsWith(".html") &&
      !name.name.toLowerCase().includes(".partial.")
    ) {
      out.push(full);
    }
  }
  return out;
}

function hasNoindex(html) {
  const head = html.slice(0, 12000).toLowerCase();
  return (
    /name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(head) ||
    /content=["'][^"']*noindex[^"']*["'][^>]*name=["']robots["']/i.test(head)
  );
}

function fileToUrl(relPosix) {
  if (relPosix === "index.html") return `${BASE}/`;

  if (relPosix === "blog/index.html") return `${BASE}/blog/`;

  // Category hubs: /blog/category/{name}/index.html → /blog/category/{name}/
  const blogCat = /^blog\/category\/([^/]+)\/index\.html$/.exec(relPosix);
  if (blogCat) return `${BASE}/blog/category/${blogCat[1]}/`;

  if (relPosix.startsWith("blog/") && relPosix.endsWith(".html")) {
    const slug = relPosix.slice("blog/".length, -".html".length);
    return `${BASE}/blog/${slug}`;
  }

  if (relPosix === "products/index.html") return `${BASE}/products/`;

  const prodSizeIdx = /^products\/([^/]+)\/(100g|200g|400g)\/index\.html$/.exec(relPosix);
  if (prodSizeIdx) return `${BASE}/products/${prodSizeIdx[1]}/${prodSizeIdx[2]}/`;

  const prodIdx = /^products\/([^/]+)\/index\.html$/.exec(relPosix);
  if (prodIdx) return `${BASE}/products/${prodIdx[1]}/`;

  if (relPosix === "pages/about/about.html") return `${BASE}/about`;
  if (relPosix === "pages/contact/contact.html") return `${BASE}/contact`;
  if (relPosix === "pages/faq/faq.html") return `${BASE}/faq`;
  if (relPosix === "pages/legal/privacy-policy.html") return `${BASE}/privacy`;
  if (relPosix === "pages/shop/cart.html") return `${BASE}/cart`;
  if (relPosix === "pages/shipping/shipping-returns.html")
    return `${BASE}/shipping`;

  if (relPosix === "pages/newsletter/index.html") return `${BASE}/pages/newsletter/`;

  if (relPosix === "pages/homepage/melbourne.html") return `${BASE}/melbourne/`;

  const cityIdx = /^moringa-(sydney|brisbane|perth|adelaide)\/index\.html$/.exec(relPosix);
  if (cityIdx) return `${BASE}/moringa-${cityIdx[1]}/`;

  if (relPosix === "nutrithrive_labs/index.html") return `${BASE}/nutrithrive_labs/`;

  if (relPosix.startsWith("nutrithrive_labs/") && relPosix.endsWith(".html")) {
    return `${BASE}/${relPosix}`;
  }

  // Default: served under same path as in repo (e.g. pages/melbourne-page — blocklisted)
  return `${BASE}/${relPosix}`;
}

function priorityAndFreq(urlPath) {
  if (urlPath === `${BASE}/`) return { priority: "1.0", changefreq: "weekly" };
  if (urlPath.includes("/products/")) return { priority: "0.9", changefreq: "weekly" };
  if (urlPath.includes("/blog/")) return { priority: "0.8", changefreq: "weekly" };
  if (urlPath.includes("/nutrithrive_labs/")) return { priority: "0.3", changefreq: "monthly" };
  return { priority: "0.6", changefreq: "monthly" };
}

let gitLsFilesLowerToExact = null;

/** Map filesystem rel path to the path git tracks (case/spelling), for stable `git log -- path`. */
function gitTrackedRel(relPosix) {
  if (!gitLsFilesLowerToExact) {
    gitLsFilesLowerToExact = new Map();
    const r = spawnSync("git", ["ls-files", "-z"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
    });
    if (r.status === 0) {
      for (const p of String(r.stdout || "").split("\0")) {
        if (!p) continue;
        gitLsFilesLowerToExact.set(p.toLowerCase(), p);
      }
    }
  }
  for (const candidate of [`site/${relPosix}`, relPosix]) {
    const exact = gitLsFilesLowerToExact.get(candidate.toLowerCase());
    if (exact) return exact;
  }
  return `site/${relPosix}`;
}

/** ISO date (YYYY-MM-DD) of last git commit touching relPosix, or null if unavailable. */
function lastmodFromGit(relPosix) {
  const tracked = gitTrackedRel(relPosix);
  const r = spawnSync("git", ["log", "-1", "--format=%cs", "--", tracked], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
  });
  if (r.error || r.status !== 0) return null;
  const out = String(r.stdout || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
}

let lastmodHeadCommitCache;

/** Commit date (short ISO) of HEAD — stable fallback when per-file log is empty. */
function lastmodFromHeadCommit() {
  if (lastmodHeadCommitCache !== undefined) return lastmodHeadCommitCache;
  const r = spawnSync("git", ["show", "-s", "--format=%cs", "HEAD"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 65536,
  });
  if (r.error || r.status !== 0) {
    lastmodHeadCommitCache = null;
    return null;
  }
  const out = String(r.stdout || "").trim();
  lastmodHeadCommitCache = /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
  return lastmodHeadCommitCache;
}

/** Calendar date YYYY-MM-DD in Australia/Melbourne — formatToParts avoids ICU `.format()` differences (Mac/Linux, Node versions). */
function formatDateInMelbourne(epochMs) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Melbourne",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(epochMs));
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const d = parts.find((p) => p.type === "day")?.value;
  if (!y || !m || !d) return "";
  return `${y}-${m}-${d}`;
}

function lastmodFromMtime(fileAbs) {
  const st = fs.statSync(fileAbs);
  return formatDateInMelbourne(st.mtimeMs);
}

/** Prefer git commit date so CI and local runs match; never prefer flaky runner mtime before HEAD. */
function lastmodDate(fileAbs, relPosix) {
  const slug = /^blog\/([^/]+)\.html$/.exec(relPosix)?.[1];
  const editorialDate = articleRefresh[slug]?.modified;
  if (editorialDate && /^\d{4}-\d{2}-\d{2}$/.test(editorialDate)) return editorialDate;
  const fromGit = lastmodFromGit(relPosix);
  const fromHead = lastmodFromHeadCommit();
  const fromMtime = lastmodFromMtime(fileAbs);
  const fallback = [fromGit, fromHead, fromMtime].find(Boolean) || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fallback)) {
    console.error(`Invalid lastmod for ${relPosix}: "${fallback}"`);
    process.exit(1);
  }
  return fallback;
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function main() {
  const files = walkHtml(SITE_ROOT);
  const redirected = redirectSources();
  const entries = [];
  const skippedNoindex = [];

  for (const abs of files) {
    const rel = toPosix(path.relative(SITE_ROOT, abs));
    if (PATH_BLOCKLIST.has(rel)) continue;
    if (REDIRECT_SOURCE_BLOCKLIST.has(rel)) continue;

    let html;
    try {
      html = fs.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    if (hasNoindex(html) && !INCLUDE_DESPITE_NOINDEX.has(rel)) {
      if (!INCLUDE_NOINDEX) {
        skippedNoindex.push(rel);
        continue;
      }
    }

    if (rel === "products/moringa-powder/100g/index.html" || rel === "products/moringa-powder/200g/index.html") continue;
    const loc = fileToUrl(rel);
    if (redirected.has(new URL(loc).pathname)) continue;
    if (loc.includes("/.firecrawl/") || loc.includes("/.netlify/")) continue;
    if (loc.includes("/gas-guardian/") || loc.includes("/arkive/") || loc.includes("/private/")) continue;
    if (loc.includes("/nutrithrive_labs/")) continue;
    if (loc.includes("/shared/")) continue;
    if (rel.startsWith("shared/")) continue;
    if (rel.includes(".partial.")) continue;
    const { priority, changefreq } = priorityAndFreq(loc);
    entries.push({
      loc,
      lastmod: lastmodDate(abs, rel),
      priority,
      changefreq,
    });
  }

  // Christmas gift box is served via 200 rewrite from products/diwali-gift-box/;
  // the diwali path is a 301 source so walk skips it — publish the live Christmas URL.
  const christmasAbs = path.join(SITE_ROOT, "products/diwali-gift-box/index.html");
  if (fs.existsSync(christmasAbs)) {
    entries.push({
      loc: `${BASE}/products/christmas-gift-box/`,
      lastmod: lastmodDate(christmasAbs, "products/diwali-gift-box/index.html"),
      priority: "0.9",
      changefreq: "weekly",
    });
  }

  const seen = new Set();
  const unique = [];
  for (const e of entries.sort((a, b) => a.loc.localeCompare(b.loc))) {
    if (seen.has(e.loc)) continue;
    seen.add(e.loc);
    unique.push(e);
  }

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<!-- Auto-generated by scripts/build-sitemap.js, run from repo root: node scripts/build-sitemap.js -->",
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const e of unique) {
    lines.push("  <url>");
    lines.push(`    <loc>${escapeXml(e.loc)}</loc>`);
    lines.push(`    <lastmod>${e.lastmod}</lastmod>`);
    lines.push(`    <changefreq>${e.changefreq}</changefreq>`);
    lines.push(`    <priority>${e.priority}</priority>`);
    lines.push("  </url>");
  }
  lines.push("</urlset>");
  lines.push("");

  const outPath = path.join(SITE_ROOT, "sitemap.xml");
  fs.writeFileSync(outPath, lines.join("\n"), "utf8");
  console.log(`Wrote ${unique.length} URLs to site/sitemap.xml`);
  if (skippedNoindex.length && !INCLUDE_NOINDEX) {
    console.log(
      `Skipped ${skippedNoindex.length} noindex file(s) (re-run with INCLUDE_NOINDEX=1 to include):`,
    );
    skippedNoindex.sort().forEach((r) => console.log(`  - ${r}`));
  }
  if (INCLUDE_NOINDEX) {
    console.log("Note: noindex URLs are included in the sitemap; crawlers will still respect page robots tags.");
  }
}

main();
