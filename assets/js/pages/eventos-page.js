import { fetchPublicRows, publicSupabaseConfigured } from "../services/publicDataService.js";
import { responsiveImage } from "../image-tools.js";

const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));

const safeImage = value => /^https?:\/\//i.test(value || "") || /^\/?(?:assets|media)\//i.test(value || "") ? responsiveImage(value) : "";
const strip = value => String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const clamp = (value, length = 150) => {
  const text = strip(value);
  return text.length > length ? `${text.slice(0, length).trim()}…` : text;
};

const dateParts = value => {
  if (!value) return { data: "Data a confirmar", hora: "" };
  const date = new Date(value);
  return {
    data: new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }).format(date),
    hora: new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(date)
  };
};

async function safeRows(table, params, options) {
  try { return await fetchPublicRows(table, params, options); }
  catch (error) {
    console.warn(`Eventos 2.0: ${table} indisponível`, error);
    return [];
  }
}

async function fetchSimpleEvents() {
  try {
    return await fetchPublicRows("eventos", {
      select: "id,titulo,slug,descricao,imagem_url,data_inicio,data_fim,local,destaque,recorrencia_tipo,recorrencia_ate",
      status: "eq.publicado",
      order: "data_inicio.asc"
    });
  } catch (error) {
    console.warn("Eventos: campos de recorrência ainda não disponíveis, usando agenda simples.", error);
    return safeRows("eventos", {
      select: "id,titulo,slug,descricao,imagem_url,data_inicio,data_fim,local,destaque",
      status: "eq.publicado",
      order: "data_inicio.asc"
    });
  }
}

function addRecurrenceDate(date, type) {
  const next = new Date(date);
  if (type === "semanal") next.setDate(next.getDate() + 7);
  else if (type === "mensal") next.setMonth(next.getMonth() + 1);
  else if (type === "anual") next.setFullYear(next.getFullYear() + 1);
  return next;
}

function recurrenceLabel(type) {
  return ({ semanal: "Semanal", mensal: "Mensal", anual: "Anual" })[type] || "";
}

function expandRecurringEvents(events, now = new Date()) {
  const horizon = new Date(now);
  horizon.setMonth(horizon.getMonth() + 12);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  return events.map(evento => {
    const type = evento.recorrencia_tipo;
    const originalStart = evento.data_inicio ? new Date(evento.data_inicio) : null;
    if (!originalStart || Number.isNaN(originalStart.getTime())) return evento;

    const originalEnd = evento.data_fim ? new Date(evento.data_fim) : null;
    const duration = originalEnd && !Number.isNaN(originalEnd.getTime()) ? originalEnd.getTime() - originalStart.getTime() : null;

    if (!["semanal", "mensal", "anual"].includes(type)) return evento;

    const recurrenceEnd = evento.recorrencia_ate ? new Date(evento.recorrencia_ate) : horizon;
    const limit = recurrenceEnd < horizon ? recurrenceEnd : horizon;
    let current = new Date(originalStart);
    let guard = 0;

    while (current <= limit && guard < 80) {
      if (current >= startOfToday) {
        const end = duration ? new Date(current.getTime() + duration) : null;
        return {
          ...evento,
          id: `${evento.id}-${current.toISOString()}`,
          original_id: evento.id,
          data_inicio: current.toISOString(),
          data_fim: end ? end.toISOString() : evento.data_fim,
          recorrencia_label: recurrenceLabel(type)
        };
      }
      current = addRecurrenceDate(current, type);
      guard += 1;
    }

    return evento;
  }).sort((a, b) => new Date(a.data_inicio || 0) - new Date(b.data_inicio || 0));
}

function agendaCard(evento) {
  const quando = dateParts(evento.data_inicio);
  const imagem = safeImage(evento.imagem_url);
  const url = `/eventos/agenda/${encodeURIComponent(evento.slug)}`;
  return `<article class="event-card event-card-simple" data-event-id="${esc(evento.original_id || evento.id)}">
    ${imagem ? `<a class="event-card-media" href="${url}"><img src="${esc(imagem)}" alt="${esc(evento.titulo)}" width="640" height="360" loading="lazy" decoding="async"></a>` : '<a class="event-card-media media-placeholder" href="' + url + '">Eu Amo Urânia</a>'}
    <div class="event-card-body">
      <div class="event-card-meta">
        <span class="event-date">${esc(quando.data)}${quando.hora ? ` · ${esc(quando.hora)}` : ""}</span>
        ${evento.recorrencia_label ? `<span class="event-recurring">${esc(evento.recorrencia_label)}</span>` : ""}
      </div>
      <h3><a href="${url}">${esc(evento.titulo)}</a></h3>
      ${evento.local ? `<p class="event-local"><strong>Local:</strong> ${esc(evento.local)}</p>` : ""}
      <p class="event-description">${esc(clamp(evento.descricao, 130))}</p>
      <a class="event-cta" href="${url}">Saiba mais <span aria-hidden="true">→</span></a>
    </div>
  </article>`;
}

function acervoCard(evento, edicoes = []) {
  const imagem = safeImage(evento.imagem_capa_url);
  const url = `/eventos/${encodeURIComponent(evento.slug)}`;
  const proxima = edicoes.find(item => ["anunciado", "confirmado", "acontecendo"].includes(item.status));
  return `<article class="event-archive-card" data-event-principal-id="${esc(evento.id)}">
    ${imagem ? `<a href="${url}"><img src="${esc(imagem)}" alt="${esc(evento.nome)}" width="640" height="360" loading="lazy" decoding="async"></a>` : '<a class="event-archive-placeholder" href="' + url + '">Eu Amo Urânia</a>'}
    <div class="event-archive-body">
      <p class="eyebrow">${esc(evento.categoria || "Evento de Urânia")}</p>
      <h3><a href="${url}">${esc(evento.nome)}</a></h3>
      <p>${esc(clamp(evento.descricao_curta || evento.historia_html, 180))}</p>
      <div class="event-facts-row">
        ${evento.recorrencia ? `<span>${esc(evento.recorrencia)}</span>` : ""}
        ${evento.periodo_aproximado ? `<span>${esc(evento.periodo_aproximado)}</span>` : ""}
        ${edicoes.length ? `<span>${edicoes.length} edição${edicoes.length > 1 ? "s" : ""}</span>` : ""}
      </div>
      <div class="event-card-actions">
        <a class="event-card-action" href="${url}">Abrir evento</a>
        ${proxima ? `<a class="event-mini-link" href="${url}/${proxima.ano}">Edição ${esc(proxima.ano)}</a>` : `<a class="event-mini-link" href="${url}#edicoes">Ver edições</a>`}
      </div>
    </div>
  </article>`;
}

function renderHomeEvents(eventos, principais, edicoes) {
  if (!(location.pathname === "/" || location.pathname === "/index.html")) return;
  const anchor = document.querySelector(".about") || document.querySelector(".community");
  if (!anchor) return;
  const proximos = eventos.filter(e => e.destaque).slice(0, 2);
  const destaques = principais.filter(e => e.destaque).slice(0, 2);
  const byEvent = new Map(edicoes.map(item => [item.evento_id, [...(edicoes.filter(e => e.evento_id === item.evento_id))]]));
  const section = document.createElement("section");
  section.className = "events-section";
  section.setAttribute("aria-labelledby", "eventos-home-title");
  const cards = [...proximos.map(agendaCard), ...destaques.map(item => acervoCard(item, byEvent.get(item.id) || []))].slice(0, 3);
  section.innerHTML = `<div class="container">
    <div class="section-heading">
      <p class="eyebrow">Agenda e tradição</p>
      <h2 id="eventos-home-title">Eventos de Urânia</h2>
      <p>Programação atual e acervo dos eventos que fazem parte da cidade.</p>
    </div>
    ${cards.length ? `<div class="events-grid">${cards.join("")}</div>` : '<div class="empty-state">Novos eventos serão publicados aqui em breve.</div>'}
    <p style="margin-top:1.5rem"><a class="button button-secondary" href="/eventos/">Ver eventos</a></p>
  </div>`;
  anchor.before(section);
}

async function init() {
  if (!publicSupabaseConfigured()) return;
  const now = new Date();
  const [eventos, principais, edicoes] = await Promise.all([
    fetchSimpleEvents(),
    safeRows("eventos_principais", { select: "*", ativo: "eq.true", order: "destaque.desc,atualizado_em.desc" }),
    safeRows("eventos_edicoes", { select: "*", order: "ano.desc,data_inicio.desc" })
  ]);
  const ativos = expandRecurringEvents(eventos, now).filter(e => !e.data_fim || new Date(e.data_fim) >= now);
  const edicoesPorEvento = new Map();
  edicoes.forEach(edicao => edicoesPorEvento.set(edicao.evento_id, [...(edicoesPorEvento.get(edicao.evento_id) || []), edicao]));

  const list = document.getElementById("eventos-list");
  if (list) {
    const acervo = principais.map(evento => acervoCard(evento, edicoesPorEvento.get(evento.id) || []));
    list.className = "container eventos-landing";
    list.innerHTML = `
      <section class="eventos-featured eventos-current">
        <div class="eventos-section-heading">
          <p class="eyebrow">Agenda atual</p>
          <h2>Próximos eventos</h2>
          <p>Eventos com data marcada, programação vigente e atividades abertas à comunidade.</p>
        </div>
        ${ativos.length ? `<div class="events-grid">${ativos.slice(0, 6).map(agendaCard).join("")}</div>` : '<div class="empty-state">Nenhum evento com data futura publicado no momento.</div>'}
      </section>
      <section class="eventos-featured eventos-archive">
        <div class="eventos-section-heading">
          <p class="eyebrow">Acervo permanente</p>
          <h2>Eventos tradicionais e anuais</h2>
          <p>Páginas especiais com história, edições, cartazes, programação e registros dos eventos de Urânia.</p>
        </div>
        ${acervo.length ? `<div class="event-archive-grid">${acervo.join("")}</div>` : '<div class="empty-state">Cadastre eventos principais no painel para montar o acervo permanente.</div>'}
      </section>`;
    document.getElementById("eventos-status")?.setAttribute("hidden", "");
  }

  renderHomeEvents(ativos, principais, edicoes);
}

init().catch(error => console.error("Eventos:", error));
