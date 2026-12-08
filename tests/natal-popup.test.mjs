import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../assets/js/pages/natal-premiado-popup.js', import.meta.url), 'utf8');
function visit({ now = '2026-12-05T12:00:00-03:00', already = false, pathname = '/', disableNatalPopup = false } = {}) {
  const values = new Map(already ? [['viva:natal-premiado:2026:popup', '1']] : []);
  const timers = [];
  let shown = 0;
  let dialog;
  const button = { addEventListener() {} };
  const document = {
    readyState: 'complete', activeElement: null, head: { append() {} }, body: { dataset: disableNatalPopup ? { disableNatalPopup: 'true' } : {}, append(element) { dialog = element; } },
    getElementById() { return null; }, querySelector() { return null; },
    createElement() { return { setAttribute() {}, addEventListener() {}, querySelector() { return button; }, showModal() { shown++; } }; },
  };
  vm.runInNewContext(source, { document, window: {}, location: { pathname }, sessionStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }, Date: { parse: Date.parse, now: () => Date.parse(now) }, setTimeout: callback => timers.push(callback) });
  while (timers.length) timers.shift()();
  return { shown, dialog, values };
}
test('abre uma vez por sessão e oferece a Google Play', () => {
  const result = visit();
  assert.equal(result.shown, 1);
  assert.equal(result.values.get('viva:natal-premiado:2026:popup'), '1');
  assert.match(result.dialog.innerHTML, /https:\/\/play\.google\.com\/store\/apps\/details\?id=br\.com\.euamourania\.app/);
  assert.equal(visit({ already: true }).shown, 0);
});
test('não aparece após o encerramento da participação', () => {
  assert.equal(visit({ now: '2026-12-22T18:00:00-03:00' }).shown, 0);
});
test('não aparece na página /links e preserva a sessão para outras páginas', () => {
  const byPath = visit({ pathname: '/links' });
  assert.equal(byPath.shown, 0);
  assert.equal(byPath.values.get('viva:natal-premiado:2026:popup'), undefined);
  const byAttr = visit({ pathname: '/outra', disableNatalPopup: true });
  assert.equal(byAttr.shown, 0);
  assert.equal(byAttr.values.get('viva:natal-premiado:2026:popup'), undefined);
});
