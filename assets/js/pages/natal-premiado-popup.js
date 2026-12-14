// Chave versionada: visitantes que já fecharam a versão anterior verão o anúncio do 8º prêmio.
const SESSION_KEY = 'viva:natal-premiado:2026:popup_v2_8premios';
const START = Date.parse('2026-12-04T00:00:00-03:00');
const END = Date.parse('2026-12-22T18:00:00-03:00'); // Encerramento das participações
const DRAW = Date.parse('2026-12-22T20:00:00-03:00'); // Sorteio
const PLAY_URL = 'https://play.google.com/store/apps/details?id=br.com.euamourania.app';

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

function isActive(now = Date.now()) {
  return now >= START && now < DRAW;
}

function countdownText(now = Date.now()) {
  if (now >= END) return 'Participações encerradas · Sorteio hoje às 20h';
  const totalMinutes = Math.max(0, Math.ceil((END - now) / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  return `Encerra em ${days}d ${hours}h ${minutes}m · Sorteio 22/12 às 20h`;
}

function showNatalPopup() {
  if (isSuppressedOnPage() || alreadyShown() || !isActive() || document.getElementById('natal-premiado-popup')) return;
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return;
  dialog.id = 'natal-premiado-popup';
  dialog.className = 'natal-popup';
  dialog.setAttribute('aria-labelledby', 'natal-popup-title');
  dialog.innerHTML = `<div class="natal-popup-card"><button class="natal-popup-close" type="button" aria-label="Fechar convite">×</button><div class="natal-popup-media"><img class="natal-popup-image" src="/assets/natal-premiado-popup-8premios.webp" alt="Natal Premiado Viva Urânia: 8 prêmios ilustrativos, incluindo mesa de camping, caixinha de som, combos de açaí e salgados e vale-compras de R$ 50, R$ 150 e R$ 300" width="800" height="600" decoding="async" fetchpriority="high"></div><div class="natal-popup-copy"><span class="natal-popup-badge">NOVO PRÊMIO • AGORA SÃO 8</span><h2 id="natal-popup-title">8º prêmio confirmado: R$ 300 em vale-compras!</h2><p>Participe grátis no app Viva Urânia e concorra a 8 prêmios das empresas vencedoras do Melhores de Urânia 2026.</p><p class="natal-popup-date" aria-live="polite">${countdownText()}</p><a class="natal-popup-button" href="${PLAY_URL}" target="_blank" rel="noopener noreferrer">Participar grátis no app</a><small>Disponível grátis na Google Play · Imagens ilustrativas · Horário de Brasília</small></div></div>`;
  const previousFocus = document.activeElement;
  document.body.append(dialog);
  const dateEl = dialog.querySelector('.natal-popup-date');
  let timer = null;
  const tick = () => {
    if (!dialog.isConnected) return;
    const now = Date.now();
    if (now >= DRAW) { dialog.close?.(); return; }
    if (dateEl) dateEl.textContent = countdownText(now);
    // Re-sincroniza no início de cada minuto.
    timer = setTimeout(tick, 60000 - (now % 60000) + 50);
  };
  timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  dialog.querySelector('.natal-popup-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { clearTimeout(timer); dialog.remove(); previousFocus?.focus?.(); }, { once: true });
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

if (!isSuppressedOnPage() && !alreadyShown() && isActive()) {
  ensureStyles();
  if (document.readyState === 'complete') setTimeout(waitForOtherPopup, 1800);
  else window.addEventListener('load', () => setTimeout(waitForOtherPopup, 1800), { once: true });
}
