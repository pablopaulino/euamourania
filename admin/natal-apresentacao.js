export function openDrawPresentation({ prize, company, existingResult, draw, onClose }) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const modal = document.createElement('div');
  modal.className = 'natal-draw-overlay';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Apresentação do prêmio');
  modal.innerHTML = `<div class="natal-draw-stage"><div class="natal-draw-top"><span>NATAL PREMIADO · VIVA URÂNIA</span><button type="button" class="natal-draw-close" aria-label="Fechar apresentação">×</button></div><div class="natal-draw-content"><p class="natal-draw-kicker">SORTEIO DE 2026</p><h2>${esc(prize.name)}</h2><p class="natal-draw-company">Prêmio de ${esc(company)}</p><div class="natal-draw-number" aria-live="polite">— — — — —</div><p class="natal-draw-status">Prepare a gravação e inicie quando estiver pronto.</p><p class="natal-draw-winner" aria-live="polite"></p><button type="button" class="natal-draw-start">${existingResult ? 'Reproduzir apresentação' : 'Iniciar apuração'}</button><p class="natal-draw-note">${existingResult ? 'Reprodução do resultado já registrado; nenhum novo sorteio será feito.' : 'Ao iniciar, um resultado será registrado como rascunho. A divulgação no app é feita separadamente.'}</p></div></div>`;
  document.body.append(modal);
  const close = modal.querySelector('.natal-draw-close');
  const start = modal.querySelector('.natal-draw-start');
  const number = modal.querySelector('.natal-draw-number');
  const status = modal.querySelector('.natal-draw-status');
  const winner = modal.querySelector('.natal-draw-winner');
  const note = modal.querySelector('.natal-draw-note');
  let interval;
  let timer;
  let disposed = false;
  const dispose = () => { disposed = true; clearInterval(interval); clearTimeout(timer); modal.remove(); onClose(); };
  close.addEventListener('click', dispose);
  start.focus();
  start.addEventListener('click', async () => {
    start.disabled = true; close.disabled = true;
    status.textContent = existingResult ? 'Preparando apresentação…' : 'Registrando apuração…';
    try {
      const result = existingResult || await draw();
      if (disposed) return;
      if (!result?.ticket_number || !result?.winner_name) throw new Error('Não foi possível confirmar o resultado.');
      status.textContent = 'Animação de apresentação · preparando resultado…';
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      interval = setInterval(() => {
        const digits = new Uint32Array(5); crypto.getRandomValues(digits);
        number.textContent = Array.from(digits, digit => digit % 10).join(' ');
      }, 100);
      timer = setTimeout(() => {
        clearInterval(interval);
        number.textContent = '# ' + result.ticket_number.split('').join(' ');
        status.textContent = 'NÚMERO CONTEMPLADO';
        winner.textContent = result.winner_name;
        note.textContent = 'Resultado registrado. Confira e publique no painel quando estiver pronto.';
        close.disabled = false; close.focus();
      }, reduced ? 100 : 3600);
    } catch (error) {
      if (disposed) return;
      status.textContent = 'Não foi possível confirmar a apuração. Feche e atualize os resultados antes de tentar novamente.';
      note.textContent = error.message || 'Verifique sua conexão.';
      close.disabled = false;
    }
  });
  return dispose;
}
