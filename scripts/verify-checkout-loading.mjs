import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('storefront/js/payment-page.js','utf8');
const items=[{id:'moringa-powder',name:'Moringa Powder',variant:'100g',price:11,quantity:1,weight:100}];
const rows=[];
const elements=new Map([
 ['shipping-country',{value:'AU'}],['subtotal',{textContent:'$0.00'}],['shipping',{textContent:'Select country'}],['total',{textContent:'$0.00'}],
 ['order-items',{replaceChildren(){rows.length=0;},appendChild(row){rows.push(row);}}],
 ['pay-form',{hidden:false}],['pay-summary',{hidden:false}],['pay-empty',{hidden:true}],
]);
let pendingSdkLoads=0;
const timers=[];
const context={
 document:{readyState:'loading',addEventListener(){},getElementById:id=>elements.get(id)||null,createElement:()=>({textContent:'',append(){}})},
 localStorage:{getItem:()=>null,setItem(){}},
 window:{Cart:{get:()=>({items})},ShippingRates:{calculate:()=>9.69},ApplePaySession:{},
 ntLoadPayPalSdk(){pendingSdkLoads++;return new Promise(()=>{});},setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){}},
};
vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, '\nwindow.startForTest = startCheckout;\n})();'),context);
context.window.startForTest();
assert.equal(elements.get('subtotal').textContent,'$11.00','Show subtotal before a pending third-party SDK resolves');
assert.equal(elements.get('shipping').textContent,'$9.69');
assert.equal(elements.get('total').textContent,'$20.69');
assert.equal(rows.length,1);
assert.ok(timers.length,'Payment mounting is still scheduled');
timers.forEach(fn=>fn());
assert.equal(pendingSdkLoads,1,'PayPal still loads independently of the summary');
console.log('Checkout loading passed: correct order and delivery total while PayPal SDK remains pending.');
