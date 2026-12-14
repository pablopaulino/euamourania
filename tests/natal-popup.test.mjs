import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const KEY = 'viva:natal-premiado:2026:popup_v2_8premios';
const source = readFileSync(new URL('../assets/js/pages/natal-premiado-popup.js', import.meta.url), 'utf8');
function visit({ now = '2026-12-05T12:00:00-03:00', already = false, pathname = '/', disableNatalPopup = false } = {}) {
  const values = new Map(already ? [[KEY, '1']] : []);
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
  assert.equal(result.values.get(KEY), '1');
  assert.match(result.dialog.innerHTML, /Participar grátis no app/);
  assert.match(result.dialog.innerHTML, /NOVO PRÊMIO • AGORA SÃO 8/);
  assert.match(result.dialog.innerHTML, /natal-premiado-popup-8premios\.webp" [^>]*width="800" height="600" decoding="async"/);
  assert.match(result.dialog.innerHTML, /https:\/\/play\.google\.com\/store\/apps\/details\?id=br\.com\.euamourania\.app/);
  assert.equal(visit({ already: true }).shown, 0);
});
test('mostra contador regressivo até o encerramento', () => {
  assert.match(visit({ now: '2026-12-14T11:16:28-03:00' }).dialog.innerHTML, /Encerra em 8d 6h 44m · Sorteio 22\/12 às 20h/);
});
test('entre 18h e 20h do dia 22 informa participações encerradas', () => {
  const result = visit({ now: '2026-12-22T18:00:00-03:00' });
  assert.equal(result.shown, 1);
  assert.match(result.dialog.innerHTML, /Participações encerradas · Sorteio hoje às 20h/);
});
test('não aparece após o sorteio', () => {
  assert.equal(visit({ now: '2026-12-22T20:00:00-03:00' }).shown, 0);
});
test('chave antiga não impede a reexibição', () => {
  const values = visit({ now: '2026-12-05T12:00:00-03:00' });
  assert.equal(values.values.get('viva:natal-premiado:2026:popup'), undefined);
});
test('não aparece na página /links e preserva a sessão para outras páginas', () => {
  const byPath = visit({ pathname: '/links' });
  assert.equal(byPath.shown, 0);
  assert.equal(byPath.values.get(KEY), undefined);
  const byAttr = visit({ pathname: '/outra', disableNatalPopup: true });
  assert.equal(byAttr.shown, 0);
  assert.equal(byAttr.values.get(KEY), undefined);
});
