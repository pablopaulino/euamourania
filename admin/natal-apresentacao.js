const TEST_NAMES = [
  'Maria da Silva (Simulação)',
  'João Pedro Oliveira (Simulação)',
  'Ana Clara Santos (Simulação)',
  'Carlos Eduardo Lima (Simulação)',
  'Beatriz Ferreira (Simulação)',
];

function randomDigits(count = 5) {
  const values = new Uint32Array(count);
  crypto.getRandomValues(values);
  return Array.from(values, digit => String(digit % 10));
}

function buildTestResult() {
  const pick = new Uint32Array(1);
  crypto.getRandomValues(pick);
  return {
    ticket_number: randomDigits(5).join(''),
    winner_name: TEST_NAMES[pick[0] % TEST_NAMES.length],
  };
}

function ornamentMarkup() {
  return `
    <svg class="natal-draw-ornaments" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="#FFF6EA" stroke-width="2.5" stroke-linecap="round" opacity="0.55">
        <path d="M96 0V116" />
        <path d="M188 0V68" />
        <path d="M1018 0V92" />
        <path d="M1112 0V152" />
      </g>
      <g transform="translate(96 122) scale(0.32)">
        <path fill="#FF8900" d="M0 -100Q7 -8 90 0Q7 8 0 100Q-7 8 -90 0Q-7 -8 0 -100" />
      </g>
      <g transform="translate(188 76) scale(0.18)">
        <path fill="#FFF6EA" d="M0 -100Q7 -8 90 0Q7 8 0 100Q-7 8 -90 0Q-7 -8 0 -100" />
      </g>
      <g transform="translate(1018 100) scale(0.24)">
        <path fill="#F50019" d="M0 -100Q7 -8 90 0Q7 8 0 100Q-7 8 -90 0Q-7 -8 0 -100" />
      </g>
      <g transform="translate(1112 158) scale(0.30)">
        <path fill="#FFF6EA" d="M0 -100Q7 -8 90 0Q7 8 0 100Q-7 8 -90 0Q-7 -8 0 -100" />
      </g>
      <g transform="translate(74 520) scale(0.20)" opacity="0.85">
        <path fill="#FFF6EA" d="M0 -100Q7 -8 90 0Q7 8 0 100Q-7 8 -90 0Q-7 -8 0 -100" />
      </g>
      <g transform="translate(1126 545) scale(0.26)" opacity="0.9">
        <path fill="#FF8900" d="M0 -100Q7 -8 90 0Q7 8 0 100Q-7 8 -90 0Q-7 -8 0 -100" />
      </g>
      <g transform="translate(168 628) scale(0.15)" opacity="0.65">
        <path fill="#FFF6EA" d="M0 -100Q7 -8 90 0Q7 8 0 100Q-7 8 -90 0Q-7 -8 0 -100" />
      </g>
      <circle cx="148" cy="186" r="5" fill="#FF8900" opacity="0.85" />
      <circle cx="1062" cy="246" r="6" fill="#FF8900" opacity="0.75" />
      <circle cx="92" cy="368" r="5.5" fill="#F50019" opacity="0.75" />
      <circle cx="1044" cy="616" r="7" fill="#F50019" opacity="0.7" />
      <circle cx="244" cy="112" r="3.5" fill="#FFF6EA" opacity="0.65" />
      <circle cx="948" cy="638" r="4" fill="#FFF6EA" opacity="0.6" />
    </svg>
  `;
}

function createSoundEngine() {
  let ctx = null;
  let enabled = true;

  const ensureContext = () => {
    if (!enabled) return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) ctx = new AudioCtx();
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (freq, { endFreq = freq, duration = 0.08, type = 'sine', gain = 0.06, delay = 0 } = {}) => {
    const audio = ensureContext();
    if (!audio) return;
    try {
      const start = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(gain, start + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(amp);
      amp.connect(audio.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // Ignore audio failures so the draw presentation never breaks.
    }
  };

  const lockScale = [523.25, 587.33, 659.25, 783.99, 880.0];

  return {
    isEnabled: () => enabled,
    toggle: () => {
      enabled = !enabled;
      if (enabled) ensureContext();
      return enabled;
    },
    unlock: () => { ensureContext(); },
    playTick: () => tone(760, { endFreq: 420, duration: 0.032, type: 'triangle', gain: 0.028 }),
    playLock: index => {
      const f = lockScale[index] || 659.25;
      tone(f, { duration: 0.22, type: 'triangle', gain: 0.075 });
      tone(f * 2, { duration: 0.14, type: 'sine', gain: 0.025, delay: 0.01 });
    },
    playWin: () => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        tone(freq, { duration: 0.62, type: 'triangle', gain: 0.075, delay: i * 0.085 });
      });
      tone(1318.5, { duration: 0.85, type: 'sine', gain: 0.035, delay: 0.34 });
    },
    close: () => {
      if (ctx) {
        try { void ctx.close(); } catch { /* noop */ }
        ctx = null;
      }
    },
  };
}

function soundIconMarkup(on) {
  return on
    ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>'
    : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';
}

function burstMarkup() {
  const pieces = [
    ['--tx:-180px;--ty:-95px;--c:#FF8900;--d:0ms', '0'],
    ['--tx:-130px;--ty:-135px;--c:#FFF6EA;--d:40ms', '1'],
    ['--tx:-75px;--ty:-150px;--c:#F50019;--d:80ms', '0'],
    ['--tx:0px;--ty:-165px;--c:#FF8900;--d:20ms', '1'],
    ['--tx:75px;--ty:-150px;--c:#FFF6EA;--d:60ms', '0'],
    ['--tx:130px;--ty:-135px;--c:#F50019;--d:100ms', '1'],
    ['--tx:185px;--ty:-92px;--c:#FF8900;--d:30ms', '0'],
    ['--tx:-205px;--ty:15px;--c:#FFF6EA;--d:70ms', '1'],
    ['--tx:205px;--ty:15px;--c:#F50019;--d:50ms', '1'],
    ['--tx:-150px;--ty:88px;--c:#F50019;--d:90ms', '0'],
    ['--tx:150px;--ty:88px;--c:#FF8900;--d:110ms', '0'],
    ['--tx:-65px;--ty:105px;--c:#FFF6EA;--d:35ms', '1'],
    ['--tx:65px;--ty:105px;--c:#FF8900;--d:75ms', '1'],
  ];
  return `<div class="natal-draw-burst" aria-hidden="true">${pieces.map(([style, isStar]) => `<span class="natal-burst-piece${isStar === '1' ? ' is-star' : ''}" style="${style}"></span>`).join('')}</div>`;
}

export function openDrawPresentation({ prize, company, existingResult = null, draw = null, isTest = false, onClose = () => {} }) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const modal = document.createElement('div');
  modal.className = `natal-draw-overlay${isTest ? ' is-test-mode' : ''}`;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', isTest ? 'Simulação do sorteio' : 'Apresentação do prêmio');

  const safeImageUrl = prize?.image_url && /^https?:\/\//i.test(String(prize.image_url).trim())
    ? String(prize.image_url).trim()
    : '';
  const initialLabel = isTest
    ? 'Iniciar simulação'
    : existingResult
      ? 'Reproduzir apresentação'
      : 'Iniciar apuração';
  const initialStatus = isTest
    ? 'Modo de teste pronto. Clique para ver como será o sorteio.'
    : 'Prepare a gravação e inicie quando estiver pronto.';
  const initialNote = isTest
    ? 'Simulação com bilhetes reais ativos (apenas leitura). Nenhum resultado é gravado no sistema.'
    : existingResult
      ? 'Reprodução do resultado já registrado; nenhum novo sorteio será feito.'
      : 'Ao iniciar, um resultado será registrado como rascunho. A divulgação no app é feita separadamente.';

  modal.innerHTML = `
    <div class="natal-draw-stage">
      ${ornamentMarkup()}
      <header class="natal-draw-top">
        <div class="natal-draw-brand">
          <img class="natal-draw-logo" src="/assets/viva-urania/viva-inversa.svg" alt="Viva">
          <span class="natal-draw-divider" aria-hidden="true"></span>
          <span class="natal-draw-campaign"><em>Natal Premiado</em> <span class="natal-draw-year">2026</span></span>
        </div>
        <div class="natal-draw-top-actions">
          ${isTest ? '<span class="natal-draw-test-pill">MODO TESTE · SIMULAÇÃO</span>' : ''}
          <button type="button" class="natal-draw-sound" aria-pressed="true" aria-label="Desativar som" title="Som ligado">${soundIconMarkup(true)}</button>
          <button type="button" class="natal-draw-close" aria-label="Fechar apresentação">×</button>
        </div>
      </header>
      <main class="natal-draw-content">
        <p class="natal-draw-kicker">${isTest ? 'SIMULAÇÃO DE SORTEIO' : 'SORTEIO OFICIAL · 2026'}</p>
        ${safeImageUrl ? `<div class="natal-draw-prize-media"><img src="${esc(safeImageUrl)}" alt="${esc(prize.name)}" loading="eager"></div>` : ''}
        <h2 class="natal-draw-prize">${esc(prize?.name || 'Prêmio')}</h2>
        <p class="natal-draw-company">
          <span class="natal-draw-company-dot" aria-hidden="true"></span>
          <span>Oferecimento <strong>${esc(company || 'Empresa parceira')}</strong></span>
        </p>
        <div class="natal-draw-machine">
          ${burstMarkup()}
          <div class="natal-draw-digits" role="img" aria-label="Número sorteado" aria-live="polite">
            <span class="natal-draw-hash" aria-hidden="true">#</span>
            ${Array.from({ length: 5 }, (_, index) => `<span class="natal-draw-digit" data-digit="${index}">—</span>`).join('')}
          </div>
        </div>
        <p class="natal-draw-status">${esc(initialStatus)}</p>
        <p class="natal-draw-winner" aria-live="polite"></p>
        <div class="natal-draw-controls">
          <button type="button" class="natal-draw-start">${esc(initialLabel)}</button>
        </div>
        <p class="natal-draw-note">${esc(initialNote)}</p>
      </main>
    </div>
  `;

  document.body.append(modal);

  const stage = modal.querySelector('.natal-draw-stage');
  const soundBtn = modal.querySelector('.natal-draw-sound');
  const close = modal.querySelector('.natal-draw-close');
  const start = modal.querySelector('.natal-draw-start');
  const digitsWrap = modal.querySelector('.natal-draw-digits');
  const digitEls = Array.from(modal.querySelectorAll('.natal-draw-digit'));
  const status = modal.querySelector('.natal-draw-status');
  const winner = modal.querySelector('.natal-draw-winner');
  const note = modal.querySelector('.natal-draw-note');
  const prizeMedia = modal.querySelector('.natal-draw-prize-media');
  const prizeImg = prizeMedia?.querySelector('img');
  const sound = createSoundEngine();

  if (prizeImg) {
    prizeImg.addEventListener('error', () => prizeMedia.remove());
  }

  soundBtn.addEventListener('click', () => {
    const on = sound.toggle();
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', on ? 'Desativar som' : 'Ativar som');
    soundBtn.title = on ? 'Som ligado' : 'Som desligado';
    soundBtn.innerHTML = soundIconMarkup(on);
    soundBtn.classList.toggle('is-muted', !on);
  });

  let interval;
  let tickCount = 0;
  const timers = [];
  let disposed = false;

  const clearAnimation = () => {
    clearInterval(interval);
    while (timers.length) clearTimeout(timers.pop());
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearAnimation();
    sound.close();
    document.removeEventListener('keydown', onKeyDown);
    modal.remove();
    onClose();
  };

  const onKeyDown = event => {
    if (event.key === 'Escape' && !close.disabled) dispose();
  };

  document.addEventListener('keydown', onKeyDown);
  close.addEventListener('click', dispose);
  start.focus();

  const runReveal = result => {
    const target = String(result.ticket_number).padStart(5, '0').slice(0, 5).split('');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const locked = [false, false, false, false, false];

    stage.classList.remove('is-revealed');
    winner.textContent = '';
    digitEls.forEach(el => {
      el.classList.remove('is-locked');
      el.classList.add('is-rolling');
    });

    if (reduced) {
      timers.push(setTimeout(() => {
        if (disposed) return;
        target.forEach((char, i) => {
          digitEls[i].textContent = char;
          digitEls[i].classList.remove('is-rolling');
          digitEls[i].classList.add('is-locked');
        });
        finishReveal(result);
      }, 150));
      return;
    }

    tickCount = 0;
    interval = setInterval(() => {
      const spin = randomDigits(5);
      digitEls.forEach((el, i) => {
        if (!locked[i]) el.textContent = spin[i];
      });
      tickCount += 1;
      if (tickCount % 2 === 0) sound.playTick();
    }, 65);

    const stopAt = [1100, 1650, 2200, 2750, 3400];
    stopAt.forEach((delay, index) => {
      timers.push(setTimeout(() => {
        if (disposed) return;
        locked[index] = true;
        digitEls[index].textContent = target[index];
        digitEls[index].classList.remove('is-rolling');
        digitEls[index].classList.add('is-locked');
        sound.playLock(index);
        if (index === stopAt.length - 1) {
          clearInterval(interval);
          finishReveal(result);
        }
      }, delay));
    });
  };

  const finishReveal = result => {
    digitsWrap.setAttribute('aria-label', `Número sorteado ${result.ticket_number}`);
    stage.classList.add('is-revealed');
    sound.playWin();
    status.textContent = isTest ? 'NÚMERO SIMULADO' : 'NÚMERO CONTEMPLADO';
    winner.textContent = result.winner_name;

    if (isTest) {
      note.textContent = 'Simulação concluída com bilhete real ativo. Nenhum dado foi registrado no banco de dados.';
      start.textContent = 'Simular novamente';
      start.disabled = false;
      close.disabled = false;
      start.focus();
      return;
    }

    note.textContent = 'Resultado registrado. Confira e publique no painel quando estiver pronto.';
    close.disabled = false;
    close.focus();
  };

  start.addEventListener('click', async () => {
    sound.unlock();
    clearAnimation();
    stage.classList.remove('is-revealed');
    start.disabled = true;
    close.disabled = true;
    winner.textContent = '';
    status.textContent = isTest
      ? 'Sorteando número de simulação…'
      : existingResult
        ? 'Preparando apresentação…'
        : 'Registrando apuração…';

    try {
      const result = isTest
        ? (draw ? await draw() : buildTestResult())
        : existingResult || await draw();
      if (disposed) return;
      if (!result?.ticket_number || !result?.winner_name) {
        throw new Error('Não foi possível confirmar o resultado.');
      }
      status.textContent = isTest ? 'Simulação em andamento…' : 'Apurando número contemplado…';
      runReveal(result);
    } catch (error) {
      if (disposed) return;
      status.textContent = 'Não foi possível confirmar a apuração. Feche e atualize os resultados antes de tentar novamente.';
      note.textContent = error?.message || 'Verifique sua conexão.';
      close.disabled = false;
      if (isTest) start.disabled = false;
    }
  });

  return dispose;
}
