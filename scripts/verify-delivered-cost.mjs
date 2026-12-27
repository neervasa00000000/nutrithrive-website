import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { PRODUCTS } from '../storefront/js/data.js';
import { deliveredCostDetails } from '../storefront/delivered-cost.mjs';

const shippingContext = { module: { exports: {} }, console: { log() {}, warn() {} } };
vm.runInNewContext(fs.readFileSync('scripts/global/shipping-rates.js','utf8'), shippingContext);
const rates = shippingContext.module.exports;
const cartSource = fs.readFileSync('storefront/js/cart-page.js','utf8');
const cartContext = { window: { ShippingRates: rates } };
vm.runInNewContext(
  cartSource.slice(cartSource.indexOf('function auFreeShip()'), cartSource.indexOf('const PAIRS')) +
  cartSource.slice(cartSource.indexOf('function shippingFor('), cartSource.indexOf('function pickRecs(')) + ';this.shippingFor=shippingFor;', cartContext);

const paymentElements = new Map([
  ['shipping-country',{value:'AU'}], ['subtotal',{textContent:''}], ['shipping',{textContent:''}], ['total',{textContent:''}],
]);
let items = [];
const paymentContext = {
  window: { Cart: { get:()=>({items}) }, ShippingRates: rates, setTimeout:()=>1, clearTimeout(){} },
  document: { readyState:'loading', addEventListener(){}, getElementById:id=>paymentElements.get(id)||null },
  localStorage: { setItem(){} },
};
vm.runInNewContext(fs.readFileSync('storefront/js/payment-page.js','utf8').replace(/\}\)\(\);\s*$/, '\nwindow.__deliveryTest = { updateShippingAndTotal };\n})();'),paymentContext);
const money=n=>`$${n.toFixed(2)}`;
for (const [id, slug, expected] of [['curry-leaves','curry-leaves',9.69],['black-tea','black-tea',9.69],['diwali-gift-box','christmas-gift-box',9.69],['gift-pack','gift-pack',11.12]]) {
  const product=PRODUCTS.find(p=>p.id===id);
  const details=deliveredCostDetails(product);
  items=[{...product,qty:1,quantity:1}];
  assert.equal(details.rate,expected);
  assert.equal(details.rate,cartContext.shippingFor(items,product.price));
  paymentContext.window.__deliveryTest.updateShippingAndTotal();
  assert.equal(paymentElements.get('shipping').textContent,money(details.rate));
  assert.equal(paymentElements.get('total').textContent,money(product.price+details.rate));
  const html=fs.readFileSync(`site/products/${slug}/index.html`,'utf8');
  assert.ok(html.includes(`data-delivery-cost>AU postage from ${money(details.rate)} on orders under $49. Free from $49.`));
  assert.ok(html.indexOf('data-delivery-cost')>html.indexOf('data-label="Add to cart"'));
  assert.ok(html.indexOf('data-delivery-cost')<html.indexOf('data-delivery-bundle'));
  assert.ok(html.indexOf('data-delivery-bundle')<html.indexOf('pdp-facts-line'));
  console.log(`${slug}: product note, cart and local checkout agree on ${money(details.rate)}; total ${money(product.price+details.rate)}`);
}
const curry=PRODUCTS.find(p=>p.id==='curry-leaves');
assert.equal(deliveredCostDetails(curry).quantity,7);
assert.equal(deliveredCostDetails(curry).qualifyingTotal,49);
for(const price of [7.5,8,10]) {
  const details=deliveredCostDetails({...curry,price});
  assert.ok(details.qualifyingTotal>=details.threshold);
  assert.ok((details.quantity-1)*price<details.threshold);
}
assert.equal(deliveredCostDetails({...curry,price:49}).underThreshold,false);
assert.equal(deliveredCostDetails(curry,null).rate,null,'Unavailable calculator uses the calculated-in-cart fallback');
items=[{...curry,qty:7,quantity:7}];
assert.equal(cartContext.shippingFor(items,49),0);
paymentContext.window.__deliveryTest.updateShippingAndTotal();
assert.equal(paymentElements.get('shipping').textContent,'Free');
assert.equal(paymentElements.get('total').textContent,'$49.00');

const expiry=Date.parse('2026-12-23T00:00:00+11:00');
const suggestion={dataset:{deliveryGiftUntil:'2026-12-23T00:00:00+11:00'},hidden:false};
let now=expiry-1,callback;
const listeners={};
vm.runInNewContext(fs.readFileSync('site/assets/js/storefront/delivery-gift-expiry.js','utf8'),{
  Date:{now:()=>now,parse:Date.parse},Number,Math,clearTimeout(){},setTimeout(fn){callback=fn;return 1;},
  window:{addEventListener:(name,fn)=>{listeners[name]=fn;}},
  document:{querySelectorAll:()=>[suggestion],addEventListener:(name,fn)=>{listeners[name]=fn;}},
});
assert.equal(suggestion.hidden,false);now=expiry;callback();assert.equal(suggestion.hidden,true);
suggestion.hidden=false;listeners.pageshow();assert.equal(suggestion.hidden,true);
suggestion.hidden=false;listeners.visibilitychange();assert.equal(suggestion.hidden,true);
const buildSource=fs.readFileSync('storefront/build.mjs','utf8');
let day='2026-12-22';
const renderContext={PRODUCTS,deliveredCostDetails,shortMoney:n=>`$${Number.isInteger(n)?n:n.toFixed(2)}`,money,esc:s=>String(s),melbourneBuildDate:()=>day};
vm.runInNewContext(buildSource.slice(buildSource.indexOf('function pdpDeliveredCostHtml('),buildSource.indexOf('function pdpPage('))+';this.render=pdpDeliveredCostHtml;',renderContext);
assert.match(renderContext.render('curry-leaves',curry),/\$20 Christmas Gift Box/);
day='2026-12-23';
assert.doesNotMatch(renderContext.render('curry-leaves',curry),/Christmas Gift Box|delivery-gift-expiry/);
assert.match(renderContext.render('curry-leaves',curry),/7 x 30g pouches/);
assert.equal(renderContext.render('moringa-powder',PRODUCTS[0]),'');
console.log('Delivered-cost checks passed: live-rate source, one-unit cart/payment totals, free-shipping boundary, dynamic quantities, fallback and cached gift expiry. No network or real payment used.');
