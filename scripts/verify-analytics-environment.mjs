import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync('storefront/js/site.js', 'utf8');
const initialise = source.slice(0, source.indexOf('function freshAsset'));
const eventFunctions = source.slice(source.indexOf('function analyticsItem('), source.indexOf('function trackCurrentCommercePage'));
for (const hostname of ['nutrithrive.com.au', 'www.nutrithrive.com.au', 'localhost', '127.0.0.1', 'deploy-preview-40--steady-horse-f9ae3e.netlify.app']) {
  const scripts = [], events = [];
  const context = {
    URLSearchParams, CustomEvent: class { constructor(type) { this.type = type; } },
    window: { location: { hostname, search: '' }, dispatchEvent(event) { events.push(event.type); } },
    document: { getElementById: () => null, createElement: () => ({}), head: { appendChild(node) { scripts.push(node); } } },
  };
  vm.runInNewContext(initialise + eventFunctions + ';window.trackForTest = trackEcommerce;', context);
  const production = hostname === 'nutrithrive.com.au' || hostname === 'www.nutrithrive.com.au';
  assert.equal(scripts.length, production ? 1 : 0, `${hostname}: production tag loading`);
  assert.equal(events.includes('nt-analytics-ready'), production);
  assert.equal(context.window.trackForTest('add_to_cart', [{ id: 'curry-leaves', name: 'Curry Leaves', price: 7, quantity: 2 }]), production);
  const queued = context.window.dataLayer.filter(args => args[0] === 'event');
  assert.equal(queued.length, production ? 1 : 0, `${hostname}: preview events must not enter the production queue`);
  if (production) { assert.equal(queued[0][2].value, 14); assert.equal(queued[0][2].items[0].item_id, 'curry-leaves'); }
}
console.log('Analytics environments passed: production hosts track; localhost and deployment previews do not load the tag or queue ecommerce events.');
