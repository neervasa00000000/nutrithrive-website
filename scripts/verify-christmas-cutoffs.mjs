import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { CHRISTMAS_CUTOFFS, christmasCutoffLabel, christmasOrderByLine, christmasNoticeActive, CHRISTMAS_NOTICE_HIDE_AT } from '../storefront/christmas-delivery.mjs';
assert.deepEqual(CHRISTMAS_CUTOFFS.map(christmasCutoffLabel), ['Mon 21 Dec', 'Fri 18 Dec', 'Thu 17 Dec', 'Tue 15 Dec']);
assert.equal(christmasOrderByLine(), 'Christmas order-by: Vic Mon 21 Dec; metro NSW/ACT/Qld/SA/Tas Fri 18 Dec; WA Thu 17 Dec; NT Tue 15 Dec.');
assert.equal(christmasNoticeActive('2026-11-08'), false);
assert.equal(christmasNoticeActive('2026-12-22'), true);
assert.equal(christmasNoticeActive('2026-12-23'), false);
const cutoff = Date.parse('2026-12-22T13:00:00Z');
assert.equal(Date.parse(CHRISTMAS_NOTICE_HIDE_AT), cutoff, 'Melbourne midnight after 22 December');
const notice = { dataset: { hideAt: CHRISTMAS_NOTICE_HIDE_AT }, hidden: false };
let now = cutoff - 1, scheduled, callback;
const listeners = {};
vm.runInNewContext(fs.readFileSync('site/assets/js/storefront/christmas-notices.js','utf8'), {
  Date: { now: () => now, parse: Date.parse }, Number, Math,
  document: { querySelectorAll: () => [notice], addEventListener: (type, fn) => { listeners[type] = fn; } },
  window: { addEventListener: (type, fn) => { listeners[type] = fn; } },
  clearTimeout() {}, setTimeout(fn, delay) { callback=fn; scheduled=delay; return 1; },
});
assert.equal(notice.hidden, false);
assert.equal(scheduled, 1);
now = cutoff; callback(); assert.equal(notice.hidden, true, 'Open cached tab must expire at the boundary');
notice.hidden=false; listeners.pageshow(); assert.equal(notice.hidden, true, 'Restored cached page must expire');
notice.hidden=false; listeners.visibilitychange(); assert.equal(notice.hidden, true, 'Returning to an old tab must expire');
for (const slug of ['curry-leaves','black-tea']) {
  const html = fs.readFileSync(`site/products/${slug}/index.html`,'utf8');
  assert.ok(html.includes(christmasOrderByLine()));
  assert.ok(html.indexOf('data-christmas-notice') > html.indexOf('pdp-facts-line'));
  assert.match(html, /christmas-notices\.min\.js/);
}
assert.match(fs.readFileSync('site/_redirects','utf8'), /^\/thank-you \/thank-you\.html 301$/m);
assert.match(fs.readFileSync('site/_redirects','utf8'), /^\/thank-you\.html \/pages\/shop\/thank-you\.html 200$/m);
assert.ok(fs.existsSync('site/pages/shop/thank-you.html'));
console.log('Christmas cutoff checks passed: shared labels, Melbourne boundary, cached tab expiry, product placement and thank-you alias.');
