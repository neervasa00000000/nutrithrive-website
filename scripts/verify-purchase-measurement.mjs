import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const item = { id: 'curry-leaves', name: 'Dried Curry Leaves', price: 7, quantity: 1 };
const payment = fs.readFileSync('storefront/js/payment-page.js', 'utf8');
const thanks = fs.readFileSync('storefront/js/thank-you-page.js', 'utf8');
const captured = { transactionId: 'CAPTURED-ORDER', value: 16.69, shipping: 9.69, items: [item] };

function storage(throws = false) {
  const data = new Map();
  return {
    getItem(k) { if (throws) throw new Error('Storage blocked'); return data.get(k) || null; },
    setItem(k, v) { if (throws) throw new Error('Storage blocked'); data.set(k, v); },
  };
}

for (const blocked of [false, true]) {
  const events = [];
  const local = storage(blocked);
  const context = {
    localStorage: local,
    document: { readyState: 'loading', addEventListener() {} },
    window: { NT: { trackEcommerce(...args) { events.push(args); return true; } } },
  };
  vm.runInNewContext(payment.replace(/\}\)\(\);\s*$/, '\nwindow.sendForTest = sendPurchaseFromApproval;\n})();'), context);
  context.window.sendForTest('CAPTURED-ORDER', 16.69, 9.69, [item]);
  assert.equal(events[0][2].value, 7, 'Postage must not inflate GA4 merchandise revenue');
  assert.equal(events[0][2].shipping, 9.69);
  context.window.sendForTest('FREE-SHIPPING', 49, 0, [{ ...item, price: 49 }]);
  assert.equal(events[1][2].value, 49, 'Free-shipping purchases retain their full merchandise value');
  if (!blocked) {
    context.window.sendForTest('CAPTURED-ORDER', 16.69, 9.69, [item]);
    assert.equal(events.length, 2, 'Approval path deduplicates the same transaction');
  }
}

function runReceipt(snapshot, { blocked = false, sent = false } = {}) {
  const events = [];
  const local = storage(blocked);
  if (sent) local.setItem('nt-purchase-sent-CAPTURED-ORDER', 'sent');
  const callbacks = [];
  const context = {
    URLSearchParams,
    localStorage: local,
    sessionStorage: { getItem: () => JSON.stringify(snapshot) },
    document: { getElementById: () => null },
    window: {
      location: { search: '?orderId=CAPTURED-ORDER&value=9999' },
      NT: { trackEcommerce(...args) { events.push(args); return true; } },
      addEventListener(_name, cb) { callbacks.push(cb); },
      setTimeout(cb) { cb(); },
    },
  };
  vm.runInNewContext(thanks, context);
  callbacks.forEach(cb => cb());
  return events;
}

assert.equal(runReceipt(null).length, 0, 'A thank-you URL alone must never generate a purchase');
assert.equal(runReceipt({ ...captured, transactionId: 'OTHER-ORDER' }).length, 0, 'Snapshot must match this receipt');
assert.equal(runReceipt(captured, { sent: true }).length, 0, 'Thank-you recovery must not duplicate approval events');
for (const blocked of [false, true]) {
  const events = runReceipt(captured, { blocked });
  assert.equal(events.length, 1, 'Recovery runs once, including when persistent storage is blocked');
  assert.equal(events[0][2].value, 7);
  assert.equal(events[0][2].shipping, 9.69);
}
console.log('Purchase measurement passed: merchandise revenue, postage, snapshot validation, deduplication and blocked storage.');
