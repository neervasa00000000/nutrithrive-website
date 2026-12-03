import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const item = { id: 'curry-leaves', name: 'Dried Curry Leaves', price: 7, quantity: 1 };
const payment = fs.readFileSync('storefront/js/payment-page.js', 'utf8');
const thanks = fs.readFileSync('storefront/js/thank-you-page.js', 'utf8');
const captured = { transactionId: 'CAPTURED-ORDER', value: 16.69, shipping: 9.69, items: [item] };
const key = 'nt-purchase-sent-CAPTURED-ORDER';

function storage(throws = false) {
  const data = new Map();
  return {
    getItem(k) { if (throws) throw new Error('Storage blocked'); return data.get(k) || null; },
    setItem(k, v) { if (throws) throw new Error('Storage blocked'); data.set(k, v); },
  };
}
function approval({ local = storage(), session = storage(), mode = 'queued', native = false } = {}) {
  const events = [];
  const track = (...args) => {
    events.push(args);
    if (mode === 'throws') throw new Error('Tag unavailable');
    if (mode === 'processed') args[2].event_callback();
    return mode !== 'unavailable';
  };
  const context = {
    localStorage: local, sessionStorage: session,
    document: { readyState: 'loading', addEventListener() {} },
    window: native ? { gtag: track } : { NT: { trackEcommerce: track } },
  };
  vm.runInNewContext(payment.replace(/\}\)\(\);\s*$/, '\nwindow.sendForTest = sendPurchaseFromApproval;\n})();'), context);
  return { events, send: (...args) => context.window.sendForTest(...args) };
}
function receipt(snapshot, { local = storage(), session = storage(), processed = true, native = false } = {}) {
  const events = [];
  if (snapshot) session.setItem('nt-purchase-snapshot', JSON.stringify(snapshot));
  const callbacks = [];
  const track = (...args) => { events.push(args); if (processed) args[2].event_callback(); return true; };
  const context = {
    URLSearchParams, localStorage: local, sessionStorage: session,
    document: { getElementById: () => null },
    window: {
      location: { search: '?orderId=CAPTURED-ORDER&value=9999' },
      ...(native ? { gtag: track } : { NT: { trackEcommerce: track } }),
      addEventListener(_name, cb) { callbacks.push(cb); },
    },
  };
  vm.runInNewContext(thanks, context);
  callbacks.forEach(cb => cb());
  return events;
}

for (const blocked of [false, true]) {
  const local = storage(blocked), session = storage();
  const a = approval({ local, session });
  a.send('CAPTURED-ORDER', 16.69, 9.69, [item]);
  assert.equal(a.events[0][2].value, 7, 'Postage must not inflate merchandise revenue');
  assert.equal(a.events[0][2].shipping, 9.69);
  assert.equal(session.getItem(key), null, 'Queuing must not suppress receipt recovery');
  a.send('CAPTURED-ORDER', 16.69, 9.69, [item]);
  assert.equal(a.events.length, 1, 'Pending event is deduplicated in the approval document');
  a.events[0][2].event_callback();
  assert.ok(session.getItem(key), 'Acknowledgement survives navigation when persistent storage is blocked');
  assert.equal(receipt(captured, { local, session }).length, 0, 'Processed approval must not duplicate on receipt');
  a.send('FREE-SHIPPING', 49, 0, [{ ...item, price: 49 }]);
  assert.equal(a.events[1][2].value, 49);
}

// Reproduce the historical failure: leave the approval page before the tag processes.
{
  const local = storage(), session = storage();
  const a = approval({ local, session });
  a.send('CAPTURED-ORDER', 16.69, 9.69, [item]);
  const recovered = receipt(captured, { local, session });
  assert.equal(recovered.length, 1, 'An interrupted queued purchase must recover on receipt');
  assert.equal(recovered[0][2].transaction_id, a.events[0][2].transaction_id, 'GA4 can dedupe the same real transaction');
  assert.equal(recovered[0][2].value, 7);
  assert.equal(receipt(captured, { local, session }).length, 0, 'Processed receipt must survive refresh');
}
assert.equal(receipt(null).length, 0, 'A receipt URL alone is not payment evidence');
assert.equal(receipt({ ...captured, transactionId: 'OTHER-ORDER' }).length, 0, 'Snapshot must match the receipt');
for (const blocked of [false, true]) {
  const recovered = receipt(captured, { local: storage(blocked), processed: false });
  assert.equal(recovered.length, 1, 'Repeated readiness events must not resend the same in-flight purchase');
}
for (const native of [false, true]) {
  const a = approval({ native });
  a.send('CAPTURED-ORDER', 16.69, 9.69, [item]);
  if (native) {
    assert.equal(a.events[0][2].items[0].item_id, item.id);
    assert.equal(a.events[0][2].items[0].item_name, item.name);
    const events = receipt(captured, { native });
    assert.equal(events[0][2].items[0].item_id, item.id, 'Direct gtag fallback needs GA4 item fields');
  }
}
{
  const a = approval({ mode: 'unavailable' });
  a.send('RETRY', 7, 0, [item]); a.send('RETRY', 7, 0, [item]);
  assert.equal(a.events.length, 2, 'Unavailable tracking must not lock out retries');
  const failed = approval({ mode: 'throws' });
  assert.throws(() => failed.send('RETRY', 7, 0, [item]));
  assert.throws(() => failed.send('RETRY', 7, 0, [item]));
  assert.equal(failed.events.length, 2);
}
console.log('Purchase measurement passed: interrupted navigation recovery, acknowledgement, tab-storage fallback, deduplication, revenue and GA4 item fields.');
