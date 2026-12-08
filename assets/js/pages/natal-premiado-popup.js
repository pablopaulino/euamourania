const SESSION_KEY = 'viva:natal-premiado:2026:popup';
const END = Date.parse('2026-12-22T18:00:00-03:00');
const START = Date.parse('2026-12-04T00:00:00-03:00');

function alreadyShown() {
  try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch { return false; }
}
function rememberShown() {
  try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* Session storage is optional. */ }
}
function ensureStyles() {
  if (!document.querySelector('link[href="/assets/css/natal-premiado-popup.css"]')) {
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '/assets/css/natal-premiado-popup.css';
    document.head.append(stylesheet);
  }
}

function isSuppressedOnPage() {
  if (document.body?.dataset?.disableNatalPopup === 'true') return true;
  const path = typeof location !== 'undefined' ? String(location.pathname || '') : '';
  return /^\/(?:preview\/)?links(?:\/index\.html|\/)?$/i.test(path);
}

function showNatalPopup() {
  if (isSuppressedOnPage() || alreadyShown() || Date.now() < START || Date.now() >= END || document.getElementById('natal-premiado-popup')) return;
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return;
  dialog.id = 'natal-premiado-popup';
  dialog.className = 'natal-popup';
  dialog.setAttribute('aria-labelledby', 'natal-popup-title');
  dialog.innerHTML = `<div class="natal-popup-card"><button class="natal-popup-close" type="button" aria-label="Fechar convite">×</button><img class="natal-popup-image" src="/assets/natal-premiado-popup.jpg" alt="Prêmios ilustrativos: mesa de camping, caixinha de som, vales e combo de açaí" width="1536" height="1024"><div class="natal-popup-copy"><h2 id="natal-popup-title">Seu Natal pode ser premiado!</h2><p>Participe grátis no Viva Urânia e concorra a prêmios de empresas vencedoras do Melhores de Urânia 2026.</p><p class="natal-popup-date">Participação até 22/12 às 18h · Sorteio às 20h</p><a class="natal-popup-button" href="https://play.google.com/store/apps/details?id=br.com.euamourania.app" target="_blank" rel="noopener noreferrer">Baixar grátis na Google Play</a><small>Imagens ilustrativas · Horários de Brasília</small></div></div>`;
  const previousFocus = document.activeElement;
  document.body.append(dialog);
  dialog.querySelector('.natal-popup-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { dialog.remove(); previousFocus?.focus?.(); }, { once: true });
  dialog.showModal();
  rememberShown();
}

function waitForOtherPopup(attempt = 0) {
  if (document.querySelector('.ad-popup, dialog[open]')) {
    if (attempt < 120) setTimeout(() => waitForOtherPopup(attempt + 1), 1000);
    return;
  }
  showNatalPopup();
}

if (!isSuppressedOnPage() && !alreadyShown() && Date.now() >= START && Date.now() < END) {
  ensureStyles();
  if (document.readyState === 'complete') setTimeout(waitForOtherPopup, 1800);
  else window.addEventListener('load', () => setTimeout(waitForOtherPopup, 1800), { once: true });
}
