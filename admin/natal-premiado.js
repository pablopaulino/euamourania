import { getSupabase } from '../assets/js/services/supabaseClient.js';
import { openDrawPresentation } from './natal-apresentacao.js';

let root;
let stylesheet;
let disposePresentation;
let dirty = false;
export function canLeave() { if (dirty && !confirm('Existem alterações não salvas em Natal Premiado. Deseja sair mesmo assim?')) return false; dirty = false; return true; }
const onBeforeUnload = event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } };
const state = { year: 2026, prizes: [], supporters: [], results: [], companies: [], edit: null, message: '' };
const tickets = { rows: [], page: 0, search: '', loading: true, error: '', request: 0, yearPartitioned: null };
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const checked = value => value ? 'checked' : '';
const companyName = id => state.companies.find(company => company.id === id)?.nome || 'Empresa indisponível';
const prizeName = id => state.prizes.find(prize => prize.id === id)?.name || 'Prêmio indisponível';

async function fetchRows(table, year) {
  let query = getSupabase().from(table).select('*');
  if (year) query = query.eq('year', year);
  const { data, error } = await query.order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}
async function load() {
  const [prizes, supporters, results, companies] = await Promise.all([
    fetchRows('natal_premiado_prizes', state.year), fetchRows('natal_premiado_supporters', state.year), fetchRows('natal_premiado_results'),
    getSupabase().from('guia_comercial').select('id,nome,status').order('nome')
  ]);
  if (companies.error) throw companies.error;
  state.prizes = prizes; state.supporters = supporters; state.results = results.filter(result => prizes.some(prize => prize.id === result.prize_id)); state.companies = companies.data || [];
  render();
}
function companyOptions(selected = '') {
  return '<option value="">Selecione uma empresa</option>' + state.companies.filter(company => company.status === 'publicado' || company.id === selected).map(company => `<option value="${esc(company.id)}" ${company.id === selected ? 'selected' : ''}>${esc(company.nome)}${company.status === 'publicado' ? '' : ' (não publicada)'}</option>`).join('');
}
function prizeOptions(selected = '') {
  return '<option value="">Selecione um prêmio</option>' + state.prizes.map(prize => `<option value="${esc(prize.id)}" ${prize.id === selected ? 'selected' : ''}>${esc(prize.name)} · ${esc(companyName(prize.company_id))}</option>`).join('');
}
function form() {
  if (!state.edit) return '';
  const { type, item = {} } = state.edit;
  const fields = type === 'prizes' ? `<label>Nome do prêmio<input name="name" required maxlength="160" value="${esc(item.name)}"></label><label>Empresa responsável<select name="company_id" required>${companyOptions(item.company_id)}</select></label><label>Descrição<textarea name="description">${esc(item.description)}</textarea></label><label class="full">Imagem do prêmio<input name="image_url" type="text" inputmode="url" data-type="image" data-cms-image="true" data-media-folder="natal-premiado/premios" data-media-preset="card" placeholder="Escolha da biblioteca ou envie uma imagem WebP" value="${esc(item.image_url)}"></label><label>Ordem<input name="display_order" type="number" value="${Number(item.display_order || 0)}"></label>` : type === 'supporters' ? `<label>Empresa apoiadora<select name="company_id" required>${companyOptions(item.company_id)}</select></label><label>Ordem<input name="display_order" type="number" value="${Number(item.display_order || 0)}"></label>` : `<label>Prêmio<select name="prize_id" required>${prizeOptions(item.prize_id)}</select></label><label>Número sorteado<input name="ticket_number" required inputmode="numeric" pattern="[0-9]{5}" maxlength="5" value="${esc(item.ticket_number)}" placeholder="00001"><small>Informe exatamente os cinco dígitos.</small></label><div><button class="admin-button secondary" type="button" data-lookup>Consultar bilhete</button><p class="natal-lookup" role="status"></p></div><label>Nome público do ganhador<input name="winner_name" required maxlength="160" value="${esc(item.winner_name)}"><small>Publique apenas o nome autorizado para divulgação.</small></label><p class="natal-note">Confira o número ativo, a elegibilidade e o nome antes de publicar.</p>`;
  const label = { prizes: 'prêmio', supporters: 'apoiador', results: 'resultado' }[type];
  return `<section class="panel natal-editor"><h3>${item.id ? 'Editar' : 'Novo'} ${label} · ${state.year}</h3><form id="natal-form">${fields}<label class="natal-check"><input type="checkbox" name="published" ${checked(item.published)}> Publicar no aplicativo</label><div class="natal-actions"><button class="admin-button" type="submit">Salvar ${label}</button><button class="admin-button secondary" type="button" data-cancel>Cancelar</button></div></form></section>`;
}
function renderList(type, title, description, rows, itemMarkup) {
  const drawAction = type === 'prizes' ? (item) => `<button type="button" class="admin-button secondary" data-test-draw="${esc(item.id)}">Testar</button>${!state.results.some(result => result.prize_id === item.id) && item.published ? `<button type="button" class="admin-button" data-draw="${esc(item.id)}">Apurar prêmio</button>` : ''}` : type === 'results' ? (item) => `<button type="button" class="admin-button secondary" data-replay="${esc(item.id)}">Ver apresentação</button>` : () => '';
  return `<section class="panel natal-list"><div class="natal-list-head"><div><h3>${title}</h3><p>${description}</p></div><button class="admin-button secondary" data-new="${type}">Adicionar</button></div><div>${rows.map(item => `<div class="natal-row"><div>${itemMarkup(item)}<small>${item.published ? 'Publicado' : 'Rascunho'}</small></div><div class="natal-actions">${drawAction(item)}<button type="button" class="admin-button secondary" data-edit="${type}" data-id="${esc(item.id)}">Editar</button><button type="button" class="admin-button secondary" data-delete="${type}" data-id="${esc(item.id)}">Excluir</button></div></div>`).join('') || '<p class="natal-empty">Nenhum cadastro nesta edição.</p>'}</div></section>`;
}
function renderTickets() {
  const total = Number(tickets.rows[0]?.total || 0);
  const body = tickets.loading ? '<p class="natal-empty">Carregando números…</p>' : tickets.error ? `<p class="natal-empty" role="alert">${esc(tickets.error)}</p>` : tickets.rows.length ? `<div class="natal-tickets-scroll"><table class="natal-tickets-table"><thead><tr><th>Número</th><th>Edição</th><th>Participante</th><th>Origem</th><th>Situação</th><th>Gerado em</th></tr></thead><tbody>${tickets.rows.map(ticket => `<tr><td><strong>#${esc(ticket.ticket_number)}</strong></td><td>${esc(ticket.edition_year || state.year)}</td><td>${esc(ticket.participant_name || 'Nome não informado')}</td><td>${ticket.source === 'referral' ? `Indicação${ticket.referred_name ? `: ${esc(ticket.referred_name)}` : ''}` : 'Cadastro'}</td><td>${ticket.status === 'active' ? 'Ativo' : 'Pendente de verificação'}</td><td>${esc(new Date(ticket.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }))}</td></tr>`).join('')}</tbody></table></div><div class="natal-ticket-pages"><span>${total} ${total === 1 ? 'número encontrado' : 'números encontrados'} · Página ${tickets.page + 1}</span><div class="natal-actions"><button type="button" class="admin-button secondary" data-ticket-page="previous" ${tickets.page === 0 ? 'disabled' : ''}>Anterior</button><button type="button" class="admin-button secondary" data-ticket-page="next" ${(tickets.page + 1) * 50 >= total ? 'disabled' : ''}>Próxima</button></div></div>` : `<p class="natal-empty">Nenhum número encontrado para a edição ${state.year}.</p>`;
  const partitionNote = tickets.yearPartitioned === false
    ? 'Modo compatível ativo: aplique a migration de edição anual para isolar bilhetes de 2027+.'
    : `Exibindo bilhetes vinculados à edição ${state.year}.`;
  return `<section class="panel natal-tickets"><div class="natal-list-head"><div><h3>Números da sorte · ${state.year}</h3><p>Consulte os números gerados, seus participantes e a situação de cada bilhete.</p></div><button type="button" class="admin-button secondary" data-ticket-refresh>Atualizar</button></div><p class="natal-note">${esc(partitionNote)}</p><form class="natal-ticket-search" id="natal-ticket-search"><label>Buscar por número ou participante<input name="search" maxlength="100" value="${esc(tickets.search)}" placeholder="Ex.: 00142 ou nome"></label><button class="admin-button secondary" type="submit">Buscar</button></form>${body}</section>`;
}
async function rpcListarBilhetes(busca, pagina, ano) {
  const first = await getSupabase().rpc('natal_listar_bilhetes_admin', { p_busca: busca, p_pagina: pagina, p_ano: ano });
  if (!first.error) { tickets.yearPartitioned = true; return first; }
  if (first.error.code === 'PGRST202' || /p_ano|function/i.test(first.error.message || '')) {
    tickets.yearPartitioned = false;
    return getSupabase().rpc('natal_listar_bilhetes_admin', { p_busca: busca, p_pagina: pagina });
  }
  return first;
}
async function rpcConsultarBilhete(numero, ano) {
  const first = await getSupabase().rpc('natal_consultar_bilhete', { p_numero: numero, p_ano: ano });
  if (!first.error) return first;
  if (first.error.code === 'PGRST202' || /p_ano|function/i.test(first.error.message || '')) {
    return getSupabase().rpc('natal_consultar_bilhete', { p_numero: numero });
  }
  return first;
}
async function loadTickets() {
  const request = ++tickets.request;
  tickets.loading = true; tickets.error = ''; render();
  try {
    const { data, error } = await rpcListarBilhetes(tickets.search, tickets.page, state.year);
    if (error) throw error;
    if (request !== tickets.request) return;
    if ((!data || data.length === 0) && tickets.page > 0) { tickets.page--; return loadTickets(); }
    tickets.rows = data || [];
  } catch (error) {
    if (request !== tickets.request) return;
    tickets.rows = []; tickets.error = `Não foi possível carregar os números: ${error.message || 'tente novamente.'}`;
  } finally {
    if (request === tickets.request) { tickets.loading = false; render(); }
  }
}
function render() {
  if (!root) return;
  root.innerHTML = `<section class="admin-page natal-admin"><header class="admin-page-header"><div><p class="eyebrow">Viva Urânia</p><h2>Natal Premiado</h2><p>Organize os prêmios, os apoiadores e a divulgação dos resultados de cada edição.</p></div><div class="natal-period-actions"><label>Ano da edição<input id="natal-year" type="number" min="2026" max="2100" value="${state.year}"></label><button type="button" class="admin-button secondary" data-test-sample>Testar tela do sorteio</button></div></header>${state.message ? `<p class="form-message" role="status">${esc(state.message)}</p>` : ''}${form()}${renderList('prizes', 'Prêmios', 'Cadastre cada presente e a empresa responsável.', state.prizes, item => `<strong>${esc(item.name)}</strong><span>${esc(companyName(item.company_id))}</span>`)}${renderList('supporters', 'Lojas apoiadoras', 'Apoios são independentes dos prêmios.', state.supporters, item => `<strong>${esc(companyName(item.company_id))}</strong>`)}${renderList('results', 'Resultados do sorteio', 'Divulgue um ganhador por prêmio após conferir o sorteio.', state.results, item => `<strong>${esc(prizeName(item.prize_id))}</strong><span>#${esc(item.ticket_number)} · ${esc(item.winner_name)}</span>`)}</section>`;
  root.querySelector('.natal-admin').insertAdjacentHTML('beforeend', renderTickets());
  bind();
}
function bind() {
  root.querySelector('#natal-ticket-search')?.addEventListener('submit', event => { event.preventDefault(); tickets.search = event.currentTarget.elements.namedItem('search').value.trim(); tickets.page = 0; void loadTickets(); });
  root.querySelector('[data-ticket-refresh]')?.addEventListener('click', () => { void loadTickets(); });
  root.querySelectorAll('[data-ticket-page]').forEach(button => button.addEventListener('click', () => { tickets.page += button.dataset.ticketPage === 'next' ? 1 : -1; void loadTickets(); }));
  root.querySelector('#natal-year').addEventListener('change', async event => { const year = Number(event.target.value); if (!Number.isInteger(year) || year < 2026 || year > 2100) { event.target.value = state.year; return; } if (!canLeave()) { event.target.value = state.year; return; } state.year = year; state.edit = null; state.message = ''; tickets.page = 0; await Promise.all([safeLoad(), loadTickets()]); });
  root.querySelectorAll('[data-new]').forEach(button => button.addEventListener('click', () => { if (!canLeave()) return; state.edit = { type: button.dataset.new }; state.message = ''; render(); root.querySelector('.natal-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  root.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => { if (!canLeave()) return; state.edit = { type: button.dataset.edit, item: state[button.dataset.edit].find(item => item.id === button.dataset.id) }; state.message = ''; render(); root.querySelector('.natal-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  root.querySelector('[data-cancel]')?.addEventListener('click', () => { if (!canLeave()) return; state.edit = null; render(); });
  const simulateRealTicket = () => {
    let cachedActive = null;
    const usedNames = new Set();
    const usedTickets = new Set();
    return async () => {
      if (!cachedActive) {
        const active = [];
        for (let page = 0; page < 40; page++) {
          const { data, error } = await rpcListarBilhetes('', page, state.year);
          if (error) throw error;
          const rows = data || [];
          for (const ticket of rows) {
            const name = String(ticket?.participant_name || '').trim();
            if (ticket?.status === 'active' && ticket?.ticket_number && name) {
              active.push({ ticket_number: String(ticket.ticket_number), winner_name: name });
            }
          }
          const total = Number(rows[0]?.total || 0);
          if (rows.length < 50 || (page + 1) * 50 >= total) break;
        }
        if (!active.length) {
          throw new Error('Nenhum bilhete ativo com nome de exibição encontrado para simulação.');
        }
        cachedActive = active;
      }
      let pool = cachedActive.filter(t => !usedTickets.has(t.ticket_number) && !usedNames.has(t.winner_name.toLowerCase()));
      if (!pool.length) {
        usedTickets.clear();
        usedNames.clear();
        pool = cachedActive;
      }
      const pick = new Uint32Array(1);
      crypto.getRandomValues(pick);
      const chosen = pool[pick[0] % pool.length];
      usedTickets.add(chosen.ticket_number);
      usedNames.add(chosen.winner_name.toLowerCase());
      return chosen;
    };
  };
  const present = (prize, existingResult = null, { isTest = false, company = null } = {}) => {
    if (disposePresentation) return;
    disposePresentation = openDrawPresentation({
      prize,
      company: company || companyName(prize.company_id),
      existingResult,
      isTest,
      draw: isTest
        ? simulateRealTicket()
        : async () => { const { data, error } = await getSupabase().rpc('natal_sortear_premio', { p_prize_id: prize.id }); if (error) throw error; return data?.[0]; },
      onClose: () => { disposePresentation = null; if (!isTest) void safeLoad(); },
    });
  };
  root.querySelector('[data-test-sample]')?.addEventListener('click', () => {
    const firstPrize = state.prizes[0];
    if (firstPrize) {
      present(firstPrize, null, { isTest: true });
      return;
    }
    present({ name: 'Vale-compras R$ 500 (Exemplo)', image_url: '' }, null, { isTest: true, company: 'Empresa Parceira (Exemplo)' });
  });
  root.querySelectorAll('[data-test-draw]').forEach(button => button.addEventListener('click', () => { const prize = state.prizes.find(item => item.id === button.dataset.testDraw); if (prize) present(prize, null, { isTest: true }); }));
  root.querySelectorAll('[data-draw]').forEach(button => button.addEventListener('click', () => { const prize = state.prizes.find(item => item.id === button.dataset.draw); if (prize) present(prize); }));
  root.querySelectorAll('[data-replay]').forEach(button => button.addEventListener('click', () => { const result = state.results.find(item => item.id === button.dataset.replay); const prize = state.prizes.find(item => item.id === result?.prize_id); if (result && prize) present(prize, result); }));
  root.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
    if (!confirm('Excluir este registro?')) return;
    button.disabled = true;
    const { error } = await getSupabase().from(tableName(button.dataset.delete)).delete().eq('id', button.dataset.id);
    state.message = error ? `Não foi possível excluir: ${error.message}` : 'Registro excluído.';
    if (!error) state.edit = null;
    await safeLoad();
  }));
  root.querySelector('[data-lookup]')?.addEventListener('click', async event => {
    const form = root.querySelector('#natal-form');
    const number = form.elements.namedItem('ticket_number').value.trim();
    const message = form.querySelector('.natal-lookup');
    if (!/^[0-9]{5}$/.test(number)) { message.textContent = 'Informe um número com cinco dígitos.'; return; }
    const button = event.currentTarget; button.disabled = true; message.textContent = 'Consultando…';
    try {
      const { data, error } = await rpcConsultarBilhete(number, state.year);
      if (error) throw error;
      const ticket = data?.[0];
      if (!ticket) { message.textContent = 'Número não encontrado.'; return; }
      if (ticket.status !== 'active') { message.textContent = 'Este número não está ativo.'; return; }
      if (ticket.participant_name) form.elements.namedItem('winner_name').value = ticket.participant_name;
      message.textContent = ticket.participant_name ? 'Bilhete ativo. Confira o nome antes de publicar.' : 'Bilhete ativo. Informe o nome autorizado para divulgação.';
    } catch (error) { message.textContent = 'Não foi possível consultar: ' + (error.message || 'tente novamente.'); }
    finally { button.disabled = false; }
  });
  const natalForm = root.querySelector('#natal-form');
  natalForm?.addEventListener('input', () => { dirty = true; });
  natalForm?.addEventListener('change', () => { dirty = true; });
  natalForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('[type="submit"]'); button.disabled = true;
    const data = new FormData(event.currentTarget), type = state.edit.type, item = state.edit.item || {};
    const val = name => String(data.get(name) || '').trim();
    const payload = type === 'prizes' ? { year: state.year, name: val('name'), company_id: val('company_id'), description: val('description') || null, image_url: val('image_url') || null, display_order: Number(val('display_order') || 0), published: data.has('published') } : type === 'supporters' ? { year: state.year, company_id: val('company_id'), display_order: Number(val('display_order') || 0), published: data.has('published') } : { prize_id: val('prize_id'), ticket_number: val('ticket_number'), winner_name: val('winner_name'), published: data.has('published') };
    const table = getSupabase().from(tableName(type));
    const { error } = await (item.id ? table.update(payload).eq('id', item.id) : table.insert(payload));
    if (error) { state.message = `Não foi possível salvar: ${error.message}`; button.disabled = false; render(); return; }
    dirty = false; state.edit = null; state.message = 'Registro salvo.'; await safeLoad();
  });
}
function tableName(type) { return ({ prizes: 'natal_premiado_prizes', supporters: 'natal_premiado_supporters', results: 'natal_premiado_results' })[type]; }
async function safeLoad() { try { await load(); } catch (error) { state.message = `Não foi possível carregar o módulo: ${error.message || 'verifique sua conexão.'}`; render(); } }
export async function mount(container) {
  root = container; dirty = false;
  window.addEventListener('beforeunload', onBeforeUnload);
  stylesheet = document.createElement('link'); stylesheet.rel = 'stylesheet'; stylesheet.href = '/admin/natal-premiado.css'; document.head.append(stylesheet);
  await Promise.all([safeLoad(), loadTickets()]);
}
export function unmount() { window.removeEventListener('beforeunload', onBeforeUnload); dirty = false; tickets.request++; disposePresentation?.(); disposePresentation = null; stylesheet?.remove(); stylesheet = null; root = null; }
