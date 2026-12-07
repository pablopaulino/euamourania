import { cachedSummary, invalidateAdminData } from "./data-cache.js";
import { exigirPermissao, sair, temPermissao } from "./auth.js";
import { attachUrlUpload } from "./media-upload.js";
import { gerarSlug } from "../assets/js/utils.js";
import { getDefaultMetodologia, getDefaultRegulamento } from "../assets/js/melhoresOfficialTexts.js";
import {
  obterResumoMelhores,
  obterAudienciaMelhores,
  listarEdicoes,
  edicaoTemHistoricoOficial,
  listarEdicoesParaCopiaCategorias,
  salvarEdicao,
  excluirEdicao,
  listarCategorias,
  salvarCategoria,
  copiarCategoriasEntreEdicoes,
  excluirCategoria,
  listarIndicacoes,
  moderarIndicacao,
  excluirIndicacao,
  listarIndicados,
  salvarIndicado,
  excluirIndicado,
  listarGuiaComercial,
  listarTurismo,
  listarInstagramVotos,
  salvarInstagramCategoria,
  excluirInstagramVoto,
  obterApuracao,
  consultarAgendamentoResultado,
  prepararResultadoAgendado,
  cancelarAgendamentoResultado,
  publicarResultado,
  listarResultados,
  listarVotos,
  contarVotosPorStatus,
  contarVotosPorCanal,
  listarVotosAuditoria,
  confirmarExportacaoVotos,
  listarAuditoria,
  limparVotosManual,
  listarCampanhasApp,
  obterCampanhaApp,
  salvarCampanhaApp,
  listarVencedoresApp,
  salvarVencedorApp,
  arquivarVencedorApp,
  listarResultadosPublicadosEdicao,
  importarVencedoresApp
} from "../assets/js/services/melhoresService.js";

let root = document;
let mountedContainer = null;
let moduleContext = {};
let mounted = false;
let runId = 0;
const cleanupHandlers = [];
const viewCleanupHandlers = [];
const toastTimers = [];

const $ = selector => {
  if (!mounted && document.body?.dataset.adminShell === "true") return null;
  const scoped = root?.querySelector?.(selector);
  if (scoped) return scoped;
  return isShellMode() ? null : document.querySelector(selector);
};
const $$ = selector => {
  if (!mounted && document.body?.dataset.adminShell === "true") return [];
  const scoped = root?.querySelectorAll?.(selector);
  if (scoped?.length) return Array.from(scoped);
  return isShellMode() ? [] : Array.from(document.querySelectorAll(selector));
};
const state = { tab: "dashboard", returnTab: "dashboard", edicoes: [], categorias: [], indicacoes: [], indicados: [], guia: [], turismo: [], votos: [], instagram: [], apuracao: [], resultados: [], auditoria: [], audiencia: null, appCampanhas: [], appVencedores: [], appPreviewResultados: [] };
const editionStatuses = [
  "planejamento",
  "indicacoes_abertas",
  "indicacoes_encerradas",
  "votacao_aberta",
  "votacao_encerrada",
  "apuracao",
  "resultado_publicado",
  "arquivada"
];
const categoryStatuses = ["ativo", "inativo", "arquivado"];
const nomineeStatuses = ["rascunho", "ativo", "inativo", "reprovado", "arquivado"];
const indicationStatuses = ["pendente", "aprovada", "rejeitada", "convertida", "duplicada", "spam"];
const voteStatuses = ["valido", "suspeito", "bloqueado", "anulado"];
const appCampaignStatuses = ["rascunho", "agendada", "ativa", "inativa", "encerrada", "arquivada"];
const appWinnerStatuses = ["ativo", "oculto", "arquivado"];

function escapeHtml(value = "") {
  const el = document.createElement("div");
  el.textContent = String(value ?? "");
  return el.innerHTML;
}

function toast(message, type = "success") {
  if (moduleContext.toast) return moduleContext.toast(message, type);
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  document.querySelector("#toasts")?.append(el);
  const timer = setTimeout(() => el.remove(), 3800);
  toastTimers.push(timer);
}

function addCleanup(handler) {
  cleanupHandlers.push(handler);
}

function clearViewHandlers() {
  viewCleanupHandlers.splice(0).forEach(clean => {
    try { clean(); } catch {}
  });
}

function addViewListener(target, type, handler, options) {
  if (!target) return;
  target.addEventListener(type, handler, options);
  viewCleanupHandlers.push(() => target.removeEventListener(type, handler, options));
}

function addListener(target, type, handler, options) {
  if (!target) return;
  target.addEventListener(type, handler, options);
  addCleanup(() => target.removeEventListener(type, handler, options));
}

function isShellMode() {
  return Boolean(mountedContainer);
}

function isMounted(expectedRun = runId) {
  return mounted && expectedRun === runId;
}

function ensureModuleStyles() {
  [
    ["melhores", "melhores.css"],
    ["melhores-indicacoes", "melhores-indicacoes.css"]
  ].forEach(([key, href]) => {
    if (document.querySelector(`link[data-admin-module-style="${key}"],link[href$="${href}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.adminModuleStyle = key;
    document.head.append(link);
    addCleanup(() => link.remove());
  });
}

function renderShell(container) {
  container.classList.add("melhores-admin-module");
  container.innerHTML = `
    <div class="awards-content">
      <section class="awards-hero">
        <div>
          <span class="awards-signature">Uma realização Eu Amo Urânia</span>
          <h2>Central do Melhores de Urânia</h2>
          <p>
            Controle edições anuais, categorias, indicados, indicações públicas, votação, Instagram,
            apuração, auditoria, resultados e textos oficiais em um só lugar.
          </p>
        </div>
      </section>

      <div class="awards-tabs-stack" aria-label="Áreas do Melhores de Urânia">
        <div class="admin-tabs awards-tabs" role="tablist" aria-label="Operação do prêmio">
          <button class="awards-tab active" data-tab="dashboard" type="button">Visão geral</button>
          <button class="awards-tab" data-tab="editions" type="button">Edições</button>
          <button class="awards-tab" data-tab="categories" type="button">Categorias</button>
          <button class="awards-tab" data-tab="indications" type="button">Indicações</button>
          <button class="awards-tab" data-tab="nominees" type="button">Indicados</button>
          <button class="awards-tab" data-tab="votes" type="button">Votação</button>
          <button class="awards-tab" data-tab="apuration" type="button">Apuração</button>
          <button class="awards-tab" data-tab="results" type="button">Resultados</button>
        </div>
        <div class="admin-tabs awards-tabs" role="tablist" aria-label="Divulgação e administração">
          <button class="awards-tab" data-tab="instagram" type="button">Instagram</button>
          <button class="awards-tab" data-tab="app" type="button">Exibição no aplicativo</button>
          <button class="awards-tab" data-tab="audience" type="button">Audiência</button>
          <button class="awards-tab" data-tab="audit" type="button">Auditoria</button>
          <button class="awards-tab" data-tab="settings" type="button">Configurações</button>
        </div>
      </div>

      <section id="dashboard-view" class="awards-view active"></section>
      <section id="editions-view" class="awards-view"></section>
      <section id="categories-view" class="awards-view"></section>
      <section id="indications-view" class="awards-view"></section>
      <section id="nominees-view" class="awards-view"></section>
      <section id="votes-view" class="awards-view"></section>
      <section id="instagram-view" class="awards-view"></section>
      <section id="apuration-view" class="awards-view"></section>
      <section id="results-view" class="awards-view"></section>
      <section id="app-view" class="awards-view"></section>
      <section id="audience-view" class="awards-view"></section>
      <section id="audit-view" class="awards-view"></section>
      <section id="settings-view" class="awards-view"></section>
      <section id="form-view" class="awards-view"></section>
    </div>`;
}

function resetState() {
  Object.assign(state, {
    tab: "dashboard",
    returnTab: "dashboard",
    edicoes: [],
    categorias: [],
    indicacoes: [],
    indicados: [],
    guia: [],
    votos: [],
    instagram: [],
    apuracao: [],
    resultados: [],
    auditoria: [],
    appCampanhas: [],
    appVencedores: [],
    appPreviewResultados: []
  });
}

function fmtDate(value) {
  return value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : "Não definido";
}

function fmtDivulgacao(value) {
  return value ? `${new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(value))} (horário de Brasília)` : "Não definida";
}

function fmtDateInput(value) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(value));
  const pick = type => parts.find(part => part.type === type)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`;
}

function toIso(value) {
  if (!value) return null;
  const [year, month, day, hour, minute] = value.match(/\d+/g).map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let instant = desired + 3 * 60 * 60 * 1000;
  for (let step = 0; step < 3; step++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date(instant));
    const pick = type => Number(parts.find(part => part.type === type)?.value || 0);
    const shown = Date.UTC(pick("year"), pick("month") - 1, pick("day"), pick("hour"), pick("minute"));
    instant += desired - shown;
  }
  return new Date(instant).toISOString();
}

function validReference(value) {
  return !value || /^(?:https?:\/\/|\/(?!\/)|\.{1,2}\/|assets\/|#)/i.test(value);
}

function optionList(values, selected) {
  return values.map(value => `<option value="${value}" ${value === selected ? "selected" : ""}>${escapeHtml(value.replaceAll("_", " "))}</option>`).join("");
}

function statusText(value = "") {
  return String(value || "não definido").replaceAll("_", " ");
}

function phaseLabel(status = "") {
  const labels = {
    planejamento: "Preparação da edição",
    indicacoes_abertas: "Recebendo indicações",
    indicacoes_encerradas: "Revisão das indicações",
    votacao_aberta: "Votação popular aberta",
    votacao_encerrada: "Votação encerrada",
    apuracao: "Apuração dos resultados",
    resultado_publicado: "Resultado publicado",
    arquivada: "Edição arquivada"
  };
  return labels[status] || "Sem edição ativa";
}

function phaseProgress(status = "") {
  const order = ["planejamento", "indicacoes_abertas", "indicacoes_encerradas", "votacao_aberta", "votacao_encerrada", "apuracao", "resultado_publicado"];
  const index = Math.max(0, order.indexOf(status));
  return Math.round(((index + 1) / order.length) * 100);
}

function dateDistance(value) {
  if (!value) return "";
  const target = new Date(value).getTime();
  const diffDays = Math.ceil((target - Date.now()) / 86400000);
  if (Number.isNaN(diffDays)) return "";
  if (diffDays === 0) return "hoje";
  if (diffDays === 1) return "amanhã";
  if (diffDays > 1) return `em ${diffDays} dias`;
  if (diffDays === -1) return "ontem";
  return `há ${Math.abs(diffDays)} dias`;
}

function dashboardTask({ title, text, action, tab, tone = "" }) {
  return `<button class="awards-dashboard-task ${tone}" type="button" data-dashboard-tab="${escapeHtml(tab)}">
    <span>${escapeHtml(title)}</span>
    <small>${escapeHtml(text)}</small>
    <strong>${escapeHtml(action)} →</strong>
  </button>`;
}

function dashboardListRow({ title, detail, badge = "", tab = "" }) {
  return `<button class="awards-dashboard-row" type="button" ${tab ? `data-dashboard-tab="${escapeHtml(tab)}"` : ""}>
    <span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(detail)}</small></span>
    ${badge ? `<em>${escapeHtml(badge)}</em>` : ""}
  </button>`;
}

const tabLoaders = {
  dashboard: loadDashboardV2,
  editions: loadEditions,
  categories: loadCategories,
  indications: loadIndications,
  nominees: loadNominees,
  votes: loadVotes,
  instagram: loadInstagram,
  apuration: loadApuration,
  results: loadResults,
  app: loadAppDisplay,
  audience: loadAudience,
  audit: loadAudit,
  settings: loadSettings
};

function currentHashTab() {
  const tab = decodeURIComponent(location.hash.replace(/^#/, ""));
  return tabLoaders[tab] ? tab : "dashboard";
}

let lastTab = "dashboard";
function initialTab() {
  if (location.hash) return currentHashTab();
  return history.state?.melhoresTab && tabLoaders[history.state.melhoresTab] ? history.state.melhoresTab : lastTab;
}

function setActiveTab(tab, { persist = true } = {}) {
  state.tab = tab;
  if (tabLoaders[tab]) lastTab = tab;
  $$(".awards-tab").forEach(button => button.classList.toggle("active", button.dataset.tab === tab));
  $$(".awards-view").forEach(view => view.classList.toggle("active", view.id === `${tab}-view`));
  if (persist && tabLoaders[tab]) {
    if (isShellMode()) {
      history.replaceState({ ...(history.state || {}), adminView: "melhores", melhoresTab: tab }, "", "/admin/melhores");
    } else {
      history.replaceState(null, "", `#${tab}`);
    }
  }
}

function loadTab(tab) {
  if (!mounted) return Promise.resolve();
  return (tabLoaders[tab] || loadDashboard)();
}

function showError(error) {
  const message = String(error?.message || error || "Erro inesperado.");
  const hint = message.includes("melhores_")
    ? "A migração inicial do módulo Melhores de Urânia precisa estar executada no Supabase antes de usar este módulo."
    : message;
  const active = $(".awards-view.active");
  if (active) active.innerHTML = `<div class="awards-error"><strong>Não foi possível carregar o módulo.</strong><p>${escapeHtml(hint)}</p></div>`;
}

function retentionLabel(edition) {
  if (!edition) return "30 dias após publicação oficial";
  if (edition.votos_individuais_limpos_em || edition.votos_individuais_removidos_em) {
    return `Limpos em ${fmtDate(edition.votos_individuais_limpos_em || edition.votos_individuais_removidos_em)}`;
  }
  const match = String(edition.votos_individuais_remover_apos || "30 days").match(/(\d+)/);
  const days = match ? Number(match[1]) : 30;
  return `${days} dia${days === 1 ? "" : "s"} após publicação oficial`;
}

function downloadCsvFile(filename, columns, rows) {
  const cell = value => `"${String(value ?? "").replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
  const csv = [columns.join(","), ...rows.map(row => columns.map(key => cell(row[key])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function loadDashboardV2() {
  setActiveTab("dashboard");
  $("#dashboard-view").innerHTML = '<div class="loading">Carregando visão geral…</div>';
  try {
    const [resumo, edicoes] = await cachedSummary("awards-dashboard-core", () => Promise.all([
      obterResumoMelhores(),
      listarEdicoes()
    ]));
    state.edicoes = edicoes;
    const edicao = resumo.edicaoAtiva || resumo.edicaoReferencia;
    const audiencia = await cachedSummary(`awards-dashboard-audience:${edicao?.id || "all"}`, () =>
      obterAudienciaMelhores({ edicaoId: edicao?.id || "", dias: 7 }).catch(() => null)
    );
    const status = edicao?.status || "";
    const progress = edicao ? phaseProgress(status) : 0;
    const recentes = edicoes.slice(0, 4);
    const tasks = [];

    if (!edicao) {
      tasks.push({ title: "Criar edição ativa", text: "Nenhuma edição em andamento aparece para operação.", action: "Nova edição", tab: "editions", tone: "warning" });
    } else {
      if (!resumo.categorias) tasks.push({ title: "Adicionar categorias", text: "A edição em destaque ainda não tem categorias cadastradas.", action: "Abrir categorias", tab: "categories", tone: "warning" });
      if (!edicao.votacao_inicio_site) tasks.push({ title: "Definir abertura do site", text: "A abertura do site não foi configurada. Votos no site permanecem bloqueados.", action: "Ver edição", tab: "editions", tone: "warning" });
      if (!resumo.indicadosAtivos) tasks.push({ title: "Cadastrar indicados", text: "Sem indicados ativos para exibir ou votar nesta edição.", action: "Abrir indicados", tab: "nominees", tone: "warning" });
      if (resumo.indicacoesPendentes) tasks.push({ title: "Revisar indicações", text: `${resumo.indicacoesPendentes} indicação${resumo.indicacoesPendentes === 1 ? "" : "ões"} aguardando moderação.`, action: "Moderar", tab: "indications", tone: "attention" });
      if (status === "votacao_encerrada") tasks.push({ title: "Iniciar apuração", text: "A votação foi encerrada e os resultados podem ser revisados.", action: "Apurar", tab: "apuration", tone: "attention" });
      if (status === "apuracao") tasks.push({ title: "Publicar resultado", text: "Revise a apuração e publique o snapshot oficial.", action: "Publicar", tab: "apuration", tone: "attention" });
      if (status === "resultado_publicado") tasks.push({ title: "Preparar exibição", text: "Resultado publicado. Organize a vitrine do app/site se desejar.", action: "Exibição", tab: "app" });
      if (["resultado_publicado", "arquivada"].includes(status) && edicao.resultado_publicado_em && !edicao.votos_individuais_limpos_em && !edicao.votos_individuais_removidos_em) {
        const matchDays = String(edicao.votos_individuais_remover_apos || "30 days").match(/(\d+)/);
        const retentionMs = (matchDays ? Number(matchDays[1]) : 30) * 86400000;
        if (Date.now() >= new Date(edicao.resultado_publicado_em).getTime() + retentionMs) {
          tasks.push({ title: "Retenção vencida (exportar votos)", text: "O prazo de retenção venceu. Exporte e confirme o CSV na aba Votação para liberar a limpeza LGPD.", action: "Abrir votação", tab: "votes", tone: "warning" });
        }
      }
    }
    if (!tasks.length) tasks.push({ title: "Operação em ordem", text: "Nenhuma pendência crítica encontrada na edição em destaque.", action: "Ver edição", tab: "editions" });

    const timeline = edicao ? [
      ["Indicações", edicao.indicacoes_inicio, edicao.indicacoes_fim],
      ["Votação no app", edicao.votacao_inicio, edicao.votacao_fim],
      ["Votação no site", edicao.votacao_inicio_site, edicao.votacao_fim],
      ["Divulgação", edicao.divulgacao_em || edicao.resultado_publicado_em, ""]
    ].filter(([, start, end]) => start || end) : [];

    $("#dashboard-view").innerHTML = `
      <section class="awards-dashboard-hero">
        <div>
          <p class="eyebrow">Operação do prêmio</p>
          <h2>${escapeHtml(edicao ? edicao.nome : "Melhores de Urânia")}</h2>
          <p>${escapeHtml(edicao ? `Edição ${edicao.ano} em ${phaseLabel(status).toLowerCase()}.` : "Crie ou ative uma edição para iniciar a operação do prêmio.")}</p>
          <div class="awards-phase-track" aria-label="Progresso da edição"><span style="width:${progress}%"></span></div>
        </div>
        <div class="awards-dashboard-status">
          <span class="awards-status ${escapeHtml(status)}">${escapeHtml(statusText(status))}</span>
          <strong>${escapeHtml(phaseLabel(status))}</strong>
          <small>${edicao?.atualizado_em ? `Atualizado ${escapeHtml(dateDistance(edicao.atualizado_em))}` : "Sem edição ativa"}</small>
          <button class="admin-button secondary" type="button" data-refresh-dashboard style="margin-top:.5rem">Atualizar dados</button>
        </div>
      </section>
      <div class="awards-grid awards-dashboard-metrics">
        ${[
          ["Edições", resumo.edicoes, "Total visível"],
          ["Categorias", resumo.categorias, edicao ? `Edição ${edicao.ano}` : ""],
          ["Indicados", resumo.indicados, "Não arquivados"],
          ["Indicados ativos", resumo.indicadosAtivos],
          ["Indicações pendentes", resumo.indicacoesPendentes],
          ["Views 7 dias", audiencia?.views ?? "—", audiencia ? `${audiencia.uniqueSessions || 0} sessões` : ""],
          ["Inícios de voto", audiencia?.voteStart ?? "—"],
          ["Conclusão de voto", audiencia ? `${audiencia.completionRate}%` : "—"]
        ].map(([label, value, hint]) => `<article class="metric-card"><span>${label}</span><strong>${value}</strong>${hint ? `<small>${escapeHtml(hint)}</small>` : ""}</article>`).join("")}
      </div>
      <div class="awards-dashboard-layout">
        <article class="awards-card awards-dashboard-main">
          <div class="awards-panel-head">
            <div><h3>Edição em destaque</h3><p>Resumo da configuração principal da edição em andamento ou mais recente.</p></div>
            <div class="awards-actions">
              <button type="button" data-dashboard-tab="editions">Editar edição</button>
              <button type="button" data-dashboard-tab="settings">Checklist</button>
            </div>
          </div>
          ${edicao ? `
            <div class="awards-name">
              ${edicao.imagem_capa_url ? `<img class="awards-thumb" src="${escapeHtml(edicao.imagem_capa_url)}" alt="">` : '<span class="awards-thumb"></span>'}
              <div>
                <strong>${escapeHtml(edicao.nome)}</strong>
                <small>${escapeHtml(String(edicao.ano))} · <span class="awards-status ${escapeHtml(edicao.status)}">${escapeHtml(statusText(edicao.status))}</span></small>
              </div>
            </div>
            <div class="awards-kv awards-dashboard-kv" style="margin-top:1rem">
              <div><span>Indicações</span><strong>${fmtDate(edicao.indicacoes_inicio)} — ${fmtDate(edicao.indicacoes_fim)}</strong></div>
              <div><span>Votação</span><strong>${fmtDate(edicao.votacao_inicio)} — ${fmtDate(edicao.votacao_fim)}</strong></div>
              <div><span>Pesos</span><strong>Site + app ${edicao.peso_site}% · Instagram ${edicao.peso_instagram}%</strong></div>
              <div><span>Retenção de votos</span><strong>${escapeHtml(retentionLabel(edicao))}</strong></div>
            </div>
          ` : '<div class="awards-empty">Nenhuma edição ativa. Crie uma edição ou altere o status de uma existente.</div>'}
        </article>
        <article class="awards-card awards-dashboard-side">
          <h3>Próximas ações</h3>
          <div class="awards-dashboard-tasks">${tasks.map(dashboardTask).join("")}</div>
        </article>
      </div>
      <div class="awards-dashboard-layout compact">
        <article class="awards-card">
          <h3>Linha do tempo</h3>
          <div class="awards-dashboard-rows">
            ${timeline.length ? timeline.map(([label, start, end]) => dashboardListRow({
              title: label,
              detail: `${start ? fmtDate(start) : "início a definir"}${end ? ` até ${fmtDate(end)}` : ""}`,
              badge: dateDistance(end || start)
            })).join("") : '<div class="awards-empty">Defina datas de indicação, votação e divulgação.</div>'}
          </div>
        </article>
        <article class="awards-card">
          <h3>Últimas edições</h3>
          <div class="awards-dashboard-rows">
            ${recentes.length ? recentes.map(item => dashboardListRow({
              title: item.nome || `Melhores ${item.ano}`,
              detail: `${item.ano} · atualizado em ${fmtDate(item.atualizado_em)}`,
              badge: statusText(item.status),
              tab: "editions"
            })).join("") : '<div class="awards-empty">Nenhuma edição cadastrada.</div>'}
          </div>
        </article>
        <article class="awards-card">
          <h3>Audiência rápida</h3>
          <div class="awards-dashboard-audience">
            ${audiencia ? `
              <div><span>Eventos</span><strong>${audiencia.total}</strong></div>
              <div><span>Visualizações</span><strong>${audiencia.views}</strong></div>
              <div><span>Compartilhamentos</span><strong>${audiencia.shares}</strong></div>
              <button type="button" class="admin-button secondary" data-open-audience>Abrir audiência completa</button>
            ` : '<div class="awards-empty">Audiência indisponível no momento.</div>'}
          </div>
        </article>
      </div>`;
  } catch (error) {
    showError(error);
  }
}

async function loadEditions() {
  setActiveTab("editions");
  $("#editions-view").innerHTML = '<div class="loading">Carregando edições…</div>';
  try {
    state.edicoes = await listarEdicoes();
    $("#editions-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Edições</h3><p>Crie uma edição por ano e configure períodos, pesos e regulamento.</p></div>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Edição</th><th>Status</th><th>Votação</th><th>Pesos</th><th>Ações</th></tr></thead>
            <tbody>${state.edicoes.length ? state.edicoes.map(editionRow).join("") : '<tr><td colspan="5"><div class="awards-empty">Nenhuma edição cadastrada.</div></td></tr>'}</tbody>
          </table>
        </div>
      </article>`;
  } catch (error) {
    showError(error);
  }
}

function editionRow(item) {
  const historical = isHistoricalEdition(item);
  return `<tr>
    <td><div class="awards-name">${item.imagem_capa_url ? `<img class="awards-thumb" src="${escapeHtml(item.imagem_capa_url)}" alt="">` : '<span class="awards-thumb"></span>'}<div><strong>${escapeHtml(item.nome)}</strong><small>${escapeHtml(item.slug)} · ${item.ano}</small></div></div></td>
    <td><span class="awards-status ${escapeHtml(item.status)}">${escapeHtml(item.status.replaceAll("_", " "))}</span></td>
    <td>App: ${fmtDate(item.votacao_inicio)}<br>Site: ${fmtDate(item.votacao_inicio_site)}<br><small>Fim: ${fmtDate(item.votacao_fim)}</small></td>
    <td>Site + app ${item.peso_site}%<br><small>Instagram ${item.peso_instagram}%</small></td>
    <td><div class="awards-actions"><button data-edit-edition="${item.id}">${historical ? "Ver / arquivar" : "Editar"}</button><button class="secondary" data-clone-edition="${item.id}">Nova a partir desta</button>${historical ? '<small>Histórico preservado</small>' : `<button class="danger" data-delete-edition="${item.id}">Excluir</button>`}</div></td>
  </tr>`;
}

function isHistoricalEdition(itemOrId) {
  const item = typeof itemOrId === "string" ? state.edicoes.find(edition => edition.id === itemOrId) : itemOrId;
  return edicaoTemHistoricoOficial(item);
}

async function loadCategories() {
  const category_edition_filter = $("#category-edition-filter")?.value;
  setActiveTab("categories");
  $("#categories-view").innerHTML = '<div class="loading">Carregando categorias…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const selected = category_edition_filter || state.edicoes[0]?.id || "";
    const historical = isHistoricalEdition(selected);
    state.categorias = await listarCategorias(selected);
    $("#categories-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Categorias</h3><p>As categorias não ficam fixas no código: tudo é administrável por edição.</p></div>
          <div class="awards-actions">
            <button class="admin-button secondary" data-copy-categories="${escapeHtml(selected)}" ${selected && !historical ? "" : "disabled"}>Copiar de outra edição</button>
            <button class="admin-button" data-new-category ${historical ? "disabled" : ""}>Nova categoria</button>
          </div>
        </div>
        <div class="awards-toolbar">
          <input id="category-search" type="search" placeholder="Pesquisar categoria…">
          <select id="category-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === selected ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <select id="category-status-filter"><option value="">Todos os status</option>${optionList(categoryStatuses, "")}</select>
          <button class="admin-button secondary" data-refresh-categories>Atualizar</button>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Categoria</th><th>Status</th><th>Ordem</th><th>Regras</th><th>Ações</th></tr></thead>
            <tbody id="category-rows">${state.categorias.length ? state.categorias.map(categoryRow).join("") : '<tr><td colspan="5"><div class="awards-empty">Nenhuma categoria nesta edição.</div></td></tr>'}</tbody>
          </table>
        </div>
      </article>`;
    bindFilter("category");
  } catch (error) {
    showError(error);
  }
}

function categoryRow(item) {
  const historical = isHistoricalEdition(item.edicao_id);
  return `<tr data-search="${escapeHtml(`${item.nome} ${item.slug}`.toLowerCase())}" data-status="${escapeHtml(item.status)}">
    <td><div class="awards-name">${item.imagem_url ? `<img class="awards-thumb" src="${escapeHtml(item.imagem_url)}" alt="">` : '<span class="awards-thumb"></span>'}<div><strong>${escapeHtml(item.nome)}</strong><small>${escapeHtml(item.slug)}</small></div></div></td>
    <td><span class="awards-status ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></td>
    <td>${Number(item.ordem || 0)}</td>
    <td><small>${item.permite_multiplos_votos ? `${item.max_escolhas} escolhas` : "1 voto"} · ${item.permite_indicacao_publica ? "indicação pública" : "sem indicação pública"}</small></td>
    <td><div class="awards-actions">${historical ? '<small>Histórico preservado</small>' : `<button data-edit-category="${item.id}">Editar</button><button class="danger" data-delete-category="${item.id}">Excluir</button>`}</div></td>
  </tr>`;
}

async function loadIndications() {
  const indication_edition_filter = $("#indication-edition-filter")?.value;
  const indication_status_filter = $("#indication-status-filter")?.value;
  setActiveTab("indications");
  $("#indications-view").innerHTML = '<div class="loading">Carregando indicações…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = indication_edition_filter || state.edicoes[0]?.id || "";
    const status = indication_status_filter || "";
    state.indicacoes = await listarIndicacoes({ edicaoId, status });
    $("#indications-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Indicações públicas</h3><p>Analise sugestões enviadas pela comunidade antes de transformar em indicado oficial.</p></div>
          <div class="awards-actions"><button class="admin-button secondary" data-export-indications ${state.indicacoes.length ? "" : "disabled"}>Exportar CSV</button></div>
        </div>
        <div class="awards-toolbar">
          <input id="indication-search" type="search" placeholder="Pesquisar indicação…">
          <select id="indication-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <select id="indication-status-filter"><option value="">Todos os status</option>${optionList(indicationStatuses, status)}</select>
          <button class="admin-button secondary" data-refresh-indications>Atualizar</button>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Indicação</th><th>Categoria</th><th>Responsável</th><th>Status</th><th>Ações</th></tr></thead>
            <tbody id="indication-rows">${state.indicacoes.length ? state.indicacoes.map(indicationRow).join("") : '<tr><td colspan="5"><div class="awards-empty">Nenhuma indicação encontrada.</div></td></tr>'}</tbody>
          </table>
        </div>
      </article>`;
    bindSimpleSearch("indication", "indication-rows");
  } catch (error) {
    showError(error);
  }
}

function indicationRow(item) {
  const historical = isHistoricalEdition(item.edicao_id);
  return `<tr data-search="${escapeHtml(`${item.nome_indicado} ${item.justificativa || ""} ${item.nome_responsavel || ""} ${item.melhores_categorias?.nome || ""}`.toLowerCase())}" data-status="${escapeHtml(item.status)}">
    <td><strong>${escapeHtml(item.nome_indicado)}</strong><br><small>${escapeHtml((item.justificativa || "Sem justificativa").slice(0, 180))}</small>${item.contato_indicado ? `<br><small>Contato indicado: ${escapeHtml(item.contato_indicado)}</small>` : ""}</td>
    <td>${escapeHtml(item.melhores_categorias?.nome || "Categoria")}</td>
    <td>${escapeHtml(item.nome_responsavel || "Não informado")}<br><small>${escapeHtml(item.contato_responsavel || "Sem contato")} · ${fmtDate(item.criado_em)}</small></td>
    <td><span class="awards-status ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>${item.melhores_indicados?.nome ? `<br><small>Gerou: ${escapeHtml(item.melhores_indicados.nome)}</small>` : ""}</td>
    <td><div class="awards-actions">${historical ? '<small>Histórico preservado</small>' : `
      <button data-convert-indication="${item.id}">Converter</button>
      <button data-approve-indication="${item.id}">Aprovar</button>
      <button data-reject-indication="${item.id}">Rejeitar</button>
      <button data-duplicate-indication="${item.id}">Duplicada</button>
      <button class="danger" data-spam-indication="${item.id}">Spam</button>
      <button class="danger" data-delete-indication="${item.id}">Excluir</button>
    `}</div></td>
  </tr>`;
}

async function updateIndicationStatus(id, status) {
  const note = ["rejeitada", "duplicada", "spam"].includes(status)
    ? prompt("Observação interna da moderação:", status === "rejeitada" ? "Não atende aos critérios da edição." : "")
    : "";
  if (note === null) return;
  await moderarIndicacao(id, { status, observacao_interna: note || null });
  toast("Indicação atualizada.");
  state.indicacoes = [];
  await loadIndications();
}

async function convertIndication(id) {
  const item = state.indicacoes.find(indicacao => indicacao.id === id);
  if (!item) return toast("Indicação não encontrada.", "error");
  if (!confirm(`Converter "${item.nome_indicado}" em indicado oficial?`)) return;
  const slugBase = gerarSlug(item.nome_indicado || "indicado");
  const nominee = await salvarIndicado({
    edicao_id: item.edicao_id,
    categoria_id: item.categoria_id,
    nome: item.nome_indicado,
    slug: `${slugBase}-${String(Date.now()).slice(-5)}`,
    status: "rascunho",
    ordem: 0,
    descricao_curta: item.justificativa || null,
    observacao_interna: `Criado a partir da indicação pública ${item.id}. Responsável: ${item.nome_responsavel || "não informado"} (${item.contato_responsavel || "sem contato"}).`,
    aprovado: false,
    consentimento: false
  });
  await moderarIndicacao(item.id, {
    status: "convertida",
    indicado_gerado_id: nominee.id,
    observacao_interna: "Convertida em indicado oficial em rascunho. Revise consentimento, imagem e dados antes de publicar."
  });
  toast("Indicação convertida em indicado rascunho.");
  state.indicacoes = [];
  state.indicados = [];
  await loadIndications();
}

async function loadNominees() {
  const nominee_edition_filter = $("#nominee-edition-filter")?.value;
  const nominee_category_filter = $("#nominee-category-filter")?.value;
  setActiveTab("nominees");
  $("#nominees-view").innerHTML = '<div class="loading">Carregando indicados…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = nominee_edition_filter || state.edicoes[0]?.id || "";
    const historical = isHistoricalEdition(edicaoId);
    if (!state.categorias.length || !state.categorias.some(c => c.edicao_id === edicaoId)) state.categorias = await listarCategorias(edicaoId);
    const categoriaId = nominee_category_filter || "";
    state.indicados = await listarIndicados({ edicaoId, categoriaId });
    $("#nominees-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Indicados</h3><p>Cadastre manualmente ou vincule a uma empresa já existente no Guia Comercial.</p></div>
          <button class="admin-button" data-new-nominee ${historical ? "disabled" : ""}>Novo indicado</button>
        </div>
        <div class="awards-toolbar">
          <input id="nominee-search" type="search" placeholder="Pesquisar indicado…">
          <select id="nominee-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <select id="nominee-category-filter"><option value="">Todas as categorias</option>${state.categorias.map(c => `<option value="${c.id}" ${c.id === categoriaId ? "selected" : ""}>${escapeHtml(c.nome)}</option>`).join("")}</select>
          <button class="admin-button secondary" data-refresh-nominees>Atualizar</button>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Indicado</th><th>Status</th><th>Categoria</th><th>Guia</th><th>Ações</th></tr></thead>
            <tbody id="nominee-rows">${state.indicados.length ? state.indicados.map(nomineeRow).join("") : '<tr><td colspan="5"><div class="awards-empty">Nenhum indicado cadastrado.</div></td></tr>'}</tbody>
          </table>
        </div>
      </article>`;
    bindFilter("nominee");
  } catch (error) {
    showError(error);
  }
}

function nomineeRow(item) {
  const historical = isHistoricalEdition(item.edicao_id);
  return `<tr data-search="${escapeHtml(`${item.nome} ${item.slug} ${item.melhores_categorias?.nome || ""}`.toLowerCase())}" data-status="${escapeHtml(item.status)}">
    <td><div class="awards-name">${item.imagem_url ? `<img class="awards-thumb" src="${escapeHtml(item.imagem_url)}" alt="">` : '<span class="awards-thumb"></span>'}<div><strong>${escapeHtml(item.nome)}</strong><small>${escapeHtml(item.slug)} ${item.aprovado ? "· aprovado" : ""}</small></div></div></td>
    <td><span class="awards-status ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></td>
    <td>${escapeHtml(item.melhores_categorias?.nome || "Sem categoria")}</td>
    <td>${item.guia_comercial?.nome ? escapeHtml(item.guia_comercial.nome) : "—"}</td>
    <td><div class="awards-actions">${historical ? '<small>Histórico preservado</small>' : `<button data-edit-nominee="${item.id}">Editar</button><button class="danger" data-delete-nominee="${item.id}">Excluir</button>`}</div></td>
  </tr>`;
}

async function loadVotes() {
  const votes_edition_filter = $("#votes-edition-filter")?.value;
  const votes_status_filter = $("#votes-status-filter")?.value;
  setActiveTab("votes");
  $("#votes-view").innerHTML = '<div class="loading">Carregando votos…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = votes_edition_filter || state.edicoes[0]?.id || "";
    const status = votes_status_filter || "";
    const [votos, totals, canal] = await Promise.all([
      listarVotos({ edicaoId, status }),
      contarVotosPorStatus(edicaoId, voteStatuses),
      contarVotosPorCanal(edicaoId)
    ]);
    state.votos = votos;
    const edition = state.edicoes.find(item => item.id === edicaoId);
    const cleaned = Boolean(edition?.votos_individuais_limpos_em || edition?.votos_individuais_removidos_em || canal.fonte === "consolidado");
    $("#votes-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Votação</h3><p>Os totais abrangem exclusivamente canais oficiais (Site + App) em toda a edição. A lista mostra até 300 votos recentes do filtro selecionado, durante o período de auditoria. Dados pessoais não são exibidos.</p></div>
          <div class="awards-actions"><button class="admin-button secondary" data-export-votes>Exportar evidência</button><button class="admin-button secondary" data-manual-cleanup-votes>Limpeza manual Super Admin</button></div>
        </div>
        ${cleaned ? '<p class="awards-note">Os votos individuais desta edição já foram limpos pela política de retenção. Os totais abaixo são preservados do snapshot consolidado.</p>' : ""}
        <div class="awards-grid">
          ${totals.map(([label, value]) => `<article class="metric-card"><span>${label}</span><strong>${Number(value || 0).toLocaleString("pt-BR")}</strong></article>`).join("")}
          <article class="metric-card"><span>Site (válidos)</span><strong>${Number(canal.web || 0).toLocaleString("pt-BR")}</strong></article>
          <article class="metric-card"><span>App Viva Urânia (válidos)</span><strong>${Number(canal.app || 0).toLocaleString("pt-BR")}</strong></article>
          ${canal.votantesUnicos ? `<article class="metric-card"><span>Votantes únicos (consolidado)</span><strong>${Number(canal.votantesUnicos).toLocaleString("pt-BR")}</strong></article>` : ""}
          ${canal.testes ? `<article class="metric-card"><span>Testes / importações</span><strong>${Number(canal.testes).toLocaleString("pt-BR")}</strong><small>Fora da apuração oficial</small></article>` : ""}
        </div>
        <div class="awards-toolbar" style="margin-top:1rem">
          <input id="votes-search" type="search" placeholder="Pesquisar voto…">
          <select id="votes-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <select id="votes-status-filter"><option value="">Todos os status</option>${optionList(voteStatuses, status)}</select>
          <button class="admin-button secondary" data-refresh-votes>Atualizar</button>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Voto</th><th>Categoria</th><th>Indicado</th><th>Status</th><th>Data</th></tr></thead>
            <tbody id="votes-rows">${state.votos.length ? state.votos.map(voteRow).join("") : '<tr><td colspan="5"><div class="awards-empty">Nenhum voto encontrado.</div></td></tr>'}</tbody>
          </table>
        </div>
      </article>`;
    bindSimpleSearch("votes", "votes-rows");
  } catch (error) {
    showError(error);
  }
}

function voteRow(item) {
  return `<tr data-search="${escapeHtml(`${item.id} ${item.melhores_categorias?.nome || ""} ${item.melhores_indicados?.nome || ""} ${item.status}`.toLowerCase())}">
    <td><strong>${escapeHtml(item.id.slice(0, 8))}</strong><br><small>${escapeHtml(item.origem || "site")}</small></td>
    <td>${escapeHtml(item.melhores_categorias?.nome || "Categoria")}</td>
    <td>${escapeHtml(item.melhores_indicados?.nome || "Indicado")}</td>
    <td><span class="awards-status ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>${item.motivo_bloqueio ? `<br><small>${escapeHtml(item.motivo_bloqueio)}</small>` : ""}</td>
    <td>${fmtDate(item.criado_em)}</td>
  </tr>`;
}

async function exportVotesEvidence() {
  const edicaoId = $("#votes-edition-filter")?.value || state.edicoes[0]?.id;
  if (!edicaoId) throw new Error("Selecione uma edição.");
  const rows = await listarVotosAuditoria(edicaoId);
  const columns = ["id","edicao_id","categoria_id","indicado_id","origem","status","motivo_bloqueio","criado_em"];
  const cell = value => `"${String(value ?? "").replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
  const csv = [columns.join(","), ...rows.map(row => columns.map(key => cell(row[key])).join(","))].join("\r\n");
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(csv))))
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
  const totals = {};
  for (const row of rows) {
    const key = `${row.categoria_id}|${row.origem}|${row.status}`;
    totals[key] = (totals[key] || 0) + 1;
  }
  const manifest = { edicao_id: edicaoId, exportado_em: new Date().toISOString(),
    total_linhas: rows.length, sha256_csv: hash, totais_por_categoria_origem_status: totals,
    observacao: "Exportação administrativa; conferir totais e resultado antes da limpeza. Não inclui identificadores de navegador." };
  const download = (name, data, mime) => {
    const url = URL.createObjectURL(new Blob([data], { type: mime }));
    const link = document.createElement("a");
    link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const name = `melhores-${edicaoId}-${new Date().toISOString().slice(0,10)}`;
  download(`${name}-votos.csv`, csv, "text/csv;charset=utf-8");
  download(`${name}-manifesto.json`, JSON.stringify(manifest, null, 2), "application/json");
  const edition = (await listarEdicoes()).find(item => item.id === edicaoId);
  if (!["resultado_publicado", "arquivada"].includes(edition?.status)) {
    toast(`${rows.length} votos exportados. Repita e confirme a exportação após publicar os resultados.`);
    return;
  }
  if (confirm(`Confirme que salvou os dois arquivos e conferiu o SHA-256 do CSV:\n${hash}\n\nRegistrar esta exportação para a política de retenção?`)) {
    await confirmarExportacaoVotos(edicaoId, hash, rows.length);
    toast(`${rows.length} votos exportados e manifesto confirmado para a política de retenção.`);
  } else {
    toast("Arquivos gerados. Exportação ainda não confirmada; a limpeza permanece bloqueada.");
  }
}

async function loadInstagram() {
  const instagram_edition_filter = $("#instagram-edition-filter")?.value;
  setActiveTab("instagram");
  $("#instagram-view").innerHTML = '<div class="loading">Carregando votos do Instagram…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = instagram_edition_filter || state.edicoes[0]?.id || "";
    if (!state.categorias.length || !state.categorias.some(c => c.edicao_id === edicaoId)) state.categorias = await listarCategorias(edicaoId);
    state.indicados = await listarIndicados({ edicaoId });
    state.instagram = await listarInstagramVotos(edicaoId);
    $("#instagram-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Votos do Instagram por categoria</h3><p>Abra uma categoria para registrar os votos dos indicados e até dois comprovantes.</p></div>
        </div>
        <div class="awards-toolbar">
          <input id="instagram-search" type="search" placeholder="Pesquisar categoria…">
          <select id="instagram-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <button class="admin-button secondary" data-refresh-instagram>Atualizar</button>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Categoria</th><th>Indicados lançados</th><th>Votos registrados</th><th>Ações</th></tr></thead>
            <tbody id="instagram-rows">${state.categorias.filter(c => c.edicao_id === edicaoId).map(instagramCategoryRow).join("") || '<tr><td colspan="4"><div class="awards-empty">Nenhuma categoria nesta edição.</div></td></tr>'}</tbody>
          </table>
        </div>
      </article>`;
    bindSimpleSearch("instagram", "instagram-rows");
  } catch (error) {
    showError(error);
  }
}

function instagramCategoryRow(category) {
  const rows = state.instagram.filter(item => item.categoria_id === category.id);
  const total = rows.reduce((sum, item) => sum + Number(item.votos || 0), 0);
  const nominees = state.indicados.filter(item => item.categoria_id === category.id);
  const historical = isHistoricalEdition(category.edicao_id);
  return `<tr data-search="${escapeHtml(category.nome.toLowerCase())}" data-category="${escapeHtml(category.id)}">
    <td><strong>${escapeHtml(category.nome)}</strong></td>
    <td>${rows.length} de ${nominees.length}</td>
    <td><strong>${total.toLocaleString("pt-BR")}</strong></td>
    <td><div class="awards-actions">${historical ? '<small>Histórico preservado</small>' : `<button data-edit-instagram-category="${escapeHtml(category.id)}">${rows.length ? "Abrir / editar" : "Lançar votos"}</button>`}</div></td>
  </tr>`;
}

async function loadApuration() {
  const apuration_edition_filter = $("#apuration-edition-filter")?.value;
  setActiveTab("apuration");
  $("#apuration-view").innerHTML = '<div class="loading">Calculando apuração…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = apuration_edition_filter || state.edicoes[0]?.id || "";
    state.apuracao = edicaoId ? await obterApuracao(edicaoId) : [];
    const grouped = groupBy(state.apuracao, "categoria_id");
    const edition = state.edicoes.find(item => item.id === edicaoId);
    const agendamento = ["votacao_encerrada", "apuracao"].includes(edition?.status)
      ? await consultarAgendamentoResultado(edicaoId).catch(() => null) : null;
    const gradual = Boolean(agendamento) && Number(edition?.ano) === 2026 && new Date(edition?.divulgacao_em).getTime() === Date.parse("2026-11-23T13:00:00Z");
    const gradualStarted = gradual && Date.now() >= Date.parse("2026-11-23T13:00:00Z");
    const canPublish = ["votacao_encerrada", "apuracao"].includes(edition?.status) && state.apuracao.some(row => Number(row.votos_site || 0) + Number(row.votos_instagram || 0) > 0);
    const hasFutureRelease = Boolean(edition?.divulgacao_em && new Date(edition.divulgacao_em).getTime() > Date.now());
    $("#apuration-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Apuração parcial</h3><p>Veja a posição atual por categoria. O percentual final combina Site / App e enquetes conforme os pesos da edição.</p></div>
          <div class="awards-actions"><button class="admin-button secondary" data-export-apuration ${state.apuracao.length ? "" : "disabled"}>Exportar CSV</button></div>
        </div>
        <div class="awards-toolbar">
          <input id="apuration-search" type="search" placeholder="Pesquisar categoria ou indicado…">
          <select id="apuration-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <button class="admin-button secondary" data-refresh-apuration>Atualizar</button>
          ${agendamento
            ? (gradualStarted ? '<button class="admin-button secondary" disabled>Divulgação iniciada</button>' : '<button class="admin-button secondary" data-cancel-result-schedule>Cancelar agendamento</button>')
            : `${hasFutureRelease ? `<button class="admin-button secondary" data-schedule-results ${canPublish ? "" : "disabled"}>Preparar e agendar resultado</button>` : ""}<button class="admin-button" data-publish-results ${canPublish ? "" : "disabled"}>Revisar e publicar resultado</button>`}
        </div>
        ${agendamento ? `<p class="awards-note">${gradual ? "Resultado preparado e bloqueado. Divulgação gradual de 23 a 29 de novembro, às 10h, 15h e 20h (horário de Brasília). Após o primeiro anúncio, não é possível cancelar a apuração divulgada." : `Resultado preparado e bloqueado. Divulgação prevista para ${escapeHtml(fmtDivulgacao(agendamento.divulgar_em))}. Para modificar a apuração, cancele o agendamento.`}</p>` : ""}
        <p class="awards-note">${isHistoricalEdition(edition) ? "O resultado desta edição está preservado e não pode ser republicado." : "Esta é uma prévia interna e pode mudar até o fim da votação. A publicação oficial exige votação encerrada, votos em cada categoria pública e desempates resolvidos."}</p>
        ${state.apuracao.length ? [...grouped.entries()].map(([categoriaId, rows]) => apurationGroup(categoriaId, rows)).join("") : '<div class="awards-empty">Sem dados suficientes para apuração.</div>'}
      </article>`;
    bindSimpleSearch("apuration", "apuration-view");
  } catch (error) {
    showError(error);
  }
}

function apurationGroup(_categoriaId, rows) {
  const title = rows[0]?.categoria_nome || "Categoria";
  const hasVotes = rows.some(row => Number(row.votos_site || 0) + Number(row.votos_instagram || 0) > 0);
  const hasSiteApp = rows.some(row => Number(row.votos_site || 0) > 0);
  const hasSocial = rows.some(row => Number(row.votos_instagram || 0) > 0);
  const hasChannelSplit = rows.some(row => row.votos_web != null || row.votos_app != null);
  return `<section class="awards-apuration-group" data-search="${escapeHtml(rows.map(r => `${r.categoria_nome} ${r.indicado_nome}`).join(" ").toLowerCase())}">
    <h4>${escapeHtml(title)}</h4>
    ${hasVotes && (!hasSiteApp || !hasSocial) ? `<p class="awards-note">${!hasSiteApp ? "Site / App" : "Instagram / Facebook"} ainda não tem votos registrados nesta categoria. Esse bloco contribui com zero até haver votos; a soma dos percentuais finais pode ficar abaixo de 100%.</p>` : ""}
    <div class="awards-table-wrap">
      <table class="awards-table">
        <thead><tr><th>Colocação</th><th>Indicado</th><th>Site / App</th><th>Instagram / Facebook</th><th>Percentual final</th><th>Observação</th></tr></thead>
        <tbody>${rows.map(row => `<tr>
          <td><strong>${hasVotes ? `${Number(row.colocacao || 0)}º` : "—"}</strong></td>
          <td>${escapeHtml(row.indicado_nome)}</td>
          <td>${Number(row.votos_site || 0).toLocaleString("pt-BR")} <small>(${Number(row.percentual_site || 0).toFixed(2)}%${hasChannelSplit ? ` · Site ${Number(row.votos_web || 0).toLocaleString("pt-BR")} / App ${Number(row.votos_app || 0).toLocaleString("pt-BR")}` : ""})</small></td>
          <td>${Number(row.votos_instagram || 0).toLocaleString("pt-BR")} <small>(${Number(row.percentual_instagram || 0).toFixed(2)}%)</small></td>
          <td><strong>${Number(row.pontuacao_final || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</strong></td>
          <td>${!hasVotes ? "Sem votos" : row.empate ? '<span class="awards-status planejamento">empate</span>' : Number(row.colocacao) === 1 ? '<span class="awards-status ativo">vencedor prévio</span>' : ""}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>
  </section>`;
}

async function loadResults() {
  const results_edition_filter = $("#results-edition-filter")?.value;
  setActiveTab("results");
  $("#results-view").innerHTML = '<div class="loading">Carregando resultados…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = results_edition_filter || state.edicoes[0]?.id || "";
    state.resultados = edicaoId ? await listarResultados(edicaoId) : [];
    const grouped = groupBy(state.resultados, "categoria_id");
    const totalSiteApp = state.resultados.reduce((sum, row) => sum + Number(row.votos_site || 0), 0);
    const totalInstagram = state.resultados.reduce((sum, row) => sum + Number(row.votos_instagram || 0), 0);
    const totalWinners = state.resultados.filter(row => row.vencedor).length;
    $("#results-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Resultados oficiais</h3><p>Snapshot publicado da edição. Estes dados não são recalculados automaticamente.</p></div>
          <div class="awards-actions"><button class="admin-button secondary" data-export-results ${state.resultados.length ? "" : "disabled"}>Exportar CSV</button></div>
        </div>
        ${state.resultados.length ? `<div class="awards-grid" style="margin-bottom:1rem">
          <article class="metric-card"><span>Categorias publicadas</span><strong>${grouped.size}</strong></article>
          <article class="metric-card"><span>Vencedores</span><strong>${totalWinners}</strong></article>
          <article class="metric-card"><span>Votos Site + App</span><strong>${totalSiteApp.toLocaleString("pt-BR")}</strong></article>
          <article class="metric-card"><span>Votos Instagram / Facebook</span><strong>${totalInstagram.toLocaleString("pt-BR")}</strong></article>
          <article class="metric-card"><span>Total contabilizado</span><strong>${(totalSiteApp + totalInstagram).toLocaleString("pt-BR")}</strong></article>
        </div>` : ""}
        <div class="awards-toolbar">
          <input id="results-search" type="search" placeholder="Pesquisar resultado…">
          <select id="results-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <button class="admin-button secondary" data-refresh-results>Atualizar</button>
        </div>
        ${state.resultados.length ? [...grouped.entries()].map(([, rows]) => resultGroup(rows)).join("") : '<div class="awards-empty">Nenhum resultado oficial publicado ainda.</div>'}
      </article>`;
    bindSimpleSearch("results", "results-view");
  } catch (error) {
    showError(error);
  }
}

function audienceRank(title, rows, labelKey = "label", valueFormatter = item => Number(item.total || 0).toLocaleString("pt-BR")) {
  return `<article class="awards-card"><h3>${escapeHtml(title)}</h3><div class="awards-kv">${
    rows.length
      ? rows.map(item => `<div><span>${escapeHtml(item[labelKey] || "Não informado")}</span><strong>${valueFormatter(item)}</strong></div>`).join("")
      : '<div><span>Nenhum dado no período</span><strong>0</strong></div>'
  }</div></article>`;
}

async function loadAudience() {
  const audience_edition_filter = $("#audience-edition-filter");
  const audience_period_filter = $("#audience-period-filter")?.value;
  const audience_start = $("#audience-start-date")?.value || "";
  const audience_end = $("#audience-end-date")?.value || "";
  setActiveTab("audience");
  $("#audience-view").innerHTML = '<div class="loading">Carregando audiência do Melhores…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = audience_edition_filter ? audience_edition_filter.value : (state.edicoes[0]?.id || "");
    const dias = audience_period_filter || "30";
    const data = await obterAudienciaMelhores({
      edicaoId,
      dias,
      inicio: dias === "custom" ? audience_start : "",
      fim: dias === "custom" ? audience_end : ""
    });
    state.audiencia = { edicaoId, dias, data };
    const official = data.officialVotes && Object.keys(data.officialVotes).length ? data.officialVotes : null;
    const officialTotal = official ? Number(official.votos_validos_site_app || 0) + Number(official.votos_instagram || 0) : 0;
    const periodSummary = data.periodo?.inicio && data.periodo?.fim
      ? `Período consolidado no servidor: ${escapeHtml(data.periodo.inicio.split("-").reverse().join("/"))} até ${escapeHtml(data.periodo.fim.split("-").reverse().join("/"))} (sem limite de 1.000 eventos).`
      : "Agregação completa no servidor (sem limite de 1.000 eventos).";

    $("#audience-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Audiência do Melhores de Urânia</h3><p>${periodSummary}</p></div>
          <div class="awards-actions">
            <button class="admin-button secondary" data-export-audience>Exportar CSV</button>
          </div>
        </div>
        <div class="awards-toolbar">
          <select id="audience-edition-filter">
            <option value="" ${edicaoId === "" ? "selected" : ""}>Todas as edições</option>
            ${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}
          </select>
          <select id="audience-period-filter">
            <option value="7" ${dias === "7" ? "selected" : ""}>Últimos 7 dias</option>
            <option value="30" ${dias === "30" ? "selected" : ""}>Últimos 30 dias</option>
            <option value="90" ${dias === "90" ? "selected" : ""}>Últimos 90 dias</option>
            <option value="all" ${dias === "all" ? "selected" : ""}>Edição inteira</option>
            <option value="custom" ${dias === "custom" ? "selected" : ""}>Período personalizado</option>
          </select>
          ${dias === "custom" ? `<input id="audience-start-date" type="date" value="${escapeHtml(audience_start || data.periodo?.inicio || "")}" aria-label="Data inicial"><input id="audience-end-date" type="date" value="${escapeHtml(audience_end || data.periodo?.fim || "")}" aria-label="Data final">` : ""}
          <button class="admin-button secondary" data-refresh-audience>Atualizar</button>
        </div>
        <div class="awards-grid">
          ${[
            ["Visualizações de página", Number(data.pageViews || 0).toLocaleString("pt-BR"), "Mesmo critério da Audiência do portal"],
            ["Sessões únicas", Number(data.uniqueSessions || 0).toLocaleString("pt-BR")],
            ["Views do módulo", Number(data.moduleViews || 0).toLocaleString("pt-BR"), "Eventos melhores_*_view"],
            ["Impressões de indicados", Number(data.cardImpressions || 0).toLocaleString("pt-BR"), "Separado de visualizações"],
            ["Eventos no aplicativo", Number(data.appEvents || 0).toLocaleString("pt-BR"), "Viva Urânia"],
            ["Inícios de voto (web/app)", Number(data.voteStart || 0).toLocaleString("pt-BR")],
            ["Votos concluídos (evento)", Number(data.voteComplete || 0).toLocaleString("pt-BR"), `${data.completionRate}% de conclusão`],
            ["Abandonos de voto", Number(data.voteAbandon || 0).toLocaleString("pt-BR")],
            ["Erros na votação", Number(data.voteError || 0).toLocaleString("pt-BR")],
            ["Compartilhamentos", Number(data.shares || 0).toLocaleString("pt-BR")],
            ["Cliques em CTAs", Number(data.ctas || 0).toLocaleString("pt-BR")],
            ["Indicações enviadas", Number(data.indications || 0).toLocaleString("pt-BR")]
          ].map(([label, value, hint]) => `<article class="metric-card"><span>${label}</span><strong>${value}</strong>${hint ? `<small>${escapeHtml(hint)}</small>` : ""}</article>`).join("")}
        </div>
        ${official ? `<div style="margin-top:1rem">
          <h4 style="margin:.5rem 0">Conciliação com votos oficiais da edição</h4>
          <p class="awards-note">Os eventos de funil acima medem interações de navegação (sujeitas a bloqueadores de script). Os números abaixo vêm diretamente dos registros oficiais de apuração (fonte: <strong>${escapeHtml(official.fonte || "oficial")}</strong>).</p>
          <div class="awards-grid">
            <article class="metric-card"><span>Total oficial (todos os canais)</span><strong>${officialTotal.toLocaleString("pt-BR")}</strong></article>
            <article class="metric-card"><span>Site + App (válidos)</span><strong>${Number(official.votos_validos_site_app || 0).toLocaleString("pt-BR")}</strong><small>Site ${Number(official.votos_web || 0).toLocaleString("pt-BR")} · App ${Number(official.votos_app || 0).toLocaleString("pt-BR")}</small></article>
            <article class="metric-card"><span>Instagram / Facebook</span><strong>${Number(official.votos_instagram || 0).toLocaleString("pt-BR")}</strong></article>
            <article class="metric-card"><span>Votantes únicos (Site + App)</span><strong>${Number(official.votantes_unicos || 0).toLocaleString("pt-BR")}</strong></article>
          </div>
        </div>` : ""}
      </article>
      <div class="awards-layout">
        ${audienceRank("Acessos por dispositivo", data.byDevice)}
        ${audienceRank("Origem dos acessos", data.byOrigin)}
      </div>
      <div class="awards-layout">
        ${audienceRank("Páginas mais acessadas (até 50)", data.pages, "pagina", item => `${Number(item.visualizacoes || item.total || 0).toLocaleString("pt-BR")} views · ${Number(item.sessoes || 0).toLocaleString("pt-BR")} sessões`)}
        ${audienceRank("Evolução diária (período completo)", data.daily, "dia", item => `${Number(item.pageViews || item.total || 0).toLocaleString("pt-BR")} views${item.votosConcluidos ? ` · ${item.votosConcluidos} votos` : ""}`)}
      </div>`;
  } catch (error) {
    showError(error);
  }
}

async function loadAudit() {
  const audit_edition_filter = $("#audit-edition-filter")?.value;
  setActiveTab("audit");
  $("#audit-view").innerHTML = '<div class="loading">Carregando auditoria…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const edicaoId = audit_edition_filter || state.edicoes[0]?.id || "";
    state.auditoria = await listarAuditoria(edicaoId);
    $("#audit-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Auditoria</h3><p>Histórico interno de mudanças, moderação, apuração, publicação e limpeza de votos.</p></div>
        </div>
        <div class="awards-toolbar">
          <input id="audit-search" type="search" placeholder="Pesquisar auditoria…">
          <select id="audit-edition-filter">${state.edicoes.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join("")}</select>
          <button class="admin-button secondary" data-refresh-audit>Atualizar</button>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Ação</th><th>Entidade</th><th>Usuário</th><th>Data</th><th>Resumo</th></tr></thead>
            <tbody id="audit-rows">${state.auditoria.length ? state.auditoria.map(auditRow).join("") : '<tr><td colspan="5"><div class="awards-empty">Nenhum registro de auditoria.</div></td></tr>'}</tbody>
          </table>
        </div>
      </article>`;
    bindSimpleSearch("audit", "audit-rows");
  } catch (error) {
    showError(error);
  }
}

function auditRow(item) {
  const resumo = JSON.stringify(item.valores_posteriores || item.valores_anteriores || {}).slice(0, 180);
  return `<tr data-search="${escapeHtml(`${item.acao} ${item.entidade} ${resumo}`.toLowerCase())}">
    <td><strong>${escapeHtml(item.acao)}</strong></td>
    <td>${escapeHtml(item.entidade)}<br><small>${escapeHtml(item.entidade_id || "")}</small></td>
    <td>${escapeHtml(item.usuario_id || "sistema")}</td>
    <td>${fmtDate(item.criado_em)}</td>
    <td><small>${escapeHtml(resumo || "Sem detalhes")}</small></td>
  </tr>`;
}

async function loadSettings() {
  setActiveTab("settings");
  $("#settings-view").innerHTML = '<div class="loading">Carregando configurações…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    const rows = state.edicoes;
    $("#settings-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Configurações e operação</h3><p>Checklist operacional por edição. Ajustes finos continuam na aba Edições.</p></div>
        </div>
        <div class="awards-table-wrap">
          <table class="awards-table">
            <thead><tr><th>Edição</th><th>Pesos</th><th>Indicações</th><th>Votação</th><th>Retenção</th></tr></thead>
            <tbody>${rows.length ? rows.map(settingsRow).join("") : '<tr><td colspan="5"><div class="awards-empty">Nenhuma edição cadastrada.</div></td></tr>'}</tbody>
          </table>
        </div>
        <p class="awards-note" style="margin-top:1rem">Subdomínio <strong>melhores.euamourania.com.br</strong> redireciona (301) para <strong>euamourania.com.br/melhores-de-urania/</strong>. Mantenha o domínio na Vercel e o CNAME no DNS para as artes e links antigos continuarem funcionando.</p>
      </article>`;
  } catch (error) {
    showError(error);
  }
}

function settingsRow(item) {
  return `<tr>
    <td><strong>${escapeHtml(item.nome)}</strong><br><small>${item.ano} · ${escapeHtml(item.status)}</small></td>
    <td>Site + app ${Number(item.peso_site || 0)}%<br><small>Instagram ${Number(item.peso_instagram || 0)}%</small></td>
    <td>${fmtDate(item.indicacoes_inicio)}<br><small>${fmtDate(item.indicacoes_fim)}</small></td>
    <td>${fmtDate(item.votacao_inicio)}<br><small>${fmtDate(item.votacao_fim)}</small></td>
    <td>${escapeHtml(retentionLabel(item))}</td>
  </tr>`;
}

function resultGroup(rows) {
  const title = rows[0]?.melhores_categorias?.nome || "Categoria";
  return `<section class="awards-apuration-group" data-search="${escapeHtml(rows.map(r => `${title} ${r.melhores_indicados?.nome || ""}`).join(" ").toLowerCase())}">
    <h4>${escapeHtml(title)}</h4>
    <div class="awards-table-wrap">
      <table class="awards-table">
        <thead><tr><th>Colocação</th><th>Indicado</th><th>Site / App</th><th>Instagram</th><th>Selo</th><th>Pontuação final</th><th>Publicado</th></tr></thead>
        <tbody>${rows.map(row => `<tr>
          <td><strong>${Number(row.colocacao || 0)}º</strong></td>
          <td>${escapeHtml(row.melhores_indicados?.nome || "Indicado")}</td>
          <td>${Number(row.votos_site || 0).toLocaleString("pt-BR")} <small>(${Number(row.percentual_site || 0).toFixed(2)}%)</small></td>
          <td>${Number(row.votos_instagram || 0).toLocaleString("pt-BR")} <small>(${Number(row.percentual_instagram || 0).toFixed(2)}%)</small></td>
          <td><span class="awards-status ${row.vencedor ? "ativo" : ""}">${escapeHtml(row.selo || "indicado")}</span></td>
          <td><strong>${Number(row.pontuacao_final || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</strong></td>
          <td>${fmtDate(row.publicado_em)}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>
  </section>`;
}

function appStatus(campaign) {
  if (!campaign) return "rascunho";
  if (campaign.status === "arquivada") return "arquivada";
  const now = Date.now();
  const start = campaign.exibir_inicio ? new Date(campaign.exibir_inicio).getTime() : null;
  const end = campaign.exibir_fim ? new Date(campaign.exibir_fim).getTime() : null;
  if (!campaign.ativo) return campaign.status || "inativa";
  if (start && start > now) return "agendada";
  if (end && end < now) return "encerrada";
  return "ativa";
}

function appInconsistencias(campaign, winners, categories = []) {
  const alerts = [];
  if (!campaign?.edicao_id) alerts.push("Edição não vinculada.");
  if (!campaign?.exibir_inicio || !campaign?.exibir_fim) alerts.push("Período de exibição incompleto.");
  if (campaign?.exibir_inicio && campaign?.exibir_fim && new Date(campaign.exibir_inicio) >= new Date(campaign.exibir_fim)) alerts.push("Data final precisa ser posterior ao início.");
  const editionStatus = campaign?.melhores_edicoes?.status;
  if (!["resultado_publicado", "arquivada"].includes(editionStatus)) alerts.push("Edição ainda não está com resultado oficialmente publicado.");
  if (!winners.length) alerts.push("Nenhum vencedor cadastrado/importado.");
  const activeWinners = winners.filter(winner => winner.status === "ativo");
  if (activeWinners.some(winner => !winner.categoria_id)) alerts.push("Há vencedor ativo sem categoria.");
  const winnerCategories = new Set(activeWinners.map(winner => winner.categoria_id).filter(Boolean));
  const missingCategories = categories.filter(category => category.status === "ativo" && category.visibilidade_publica !== false && !winnerCategories.has(category.id));
  return { alerts, missingCategories };
}

async function loadAppDisplay() {
  const app_campaign_filter = $("#app-campaign-filter")?.value;
  setActiveTab("app");
  $("#app-view").innerHTML = '<div class="loading">Carregando exibição no aplicativo…</div>';
  try {
    if (!state.edicoes.length) state.edicoes = await listarEdicoes();
    state.appCampanhas = await listarCampanhasApp();
    const selectedId = app_campaign_filter || state.appCampanhas[0]?.id || "";
    const selected = selectedId ? state.appCampanhas.find(item => item.id === selectedId) || await obterCampanhaApp(selectedId) : null;
    state.appVencedores = selected?.id ? await listarVencedoresApp(selected.id) : [];
    const categories = selected?.edicao_id ? await listarCategorias(selected.edicao_id) : [];
    const officialPreview = selected?.edicao_id ? await listarResultadosPublicadosEdicao(selected.edicao_id) : [];
    const inconsistencias = appInconsistencias(selected, state.appVencedores, categories);
    const activeStatus = appStatus(selected);

    $("#app-view").innerHTML = `
      <article class="awards-card">
        <div class="awards-panel-head">
          <div><h3>Exibição no aplicativo</h3><p>Controle a campanha temporária do Viva Urânia sem publicar uma nova versão do app.</p></div>
          <div class="awards-actions">
            <button class="admin-button" data-new-app-campaign>Nova campanha do app</button>
            ${selected ? `<button class="admin-button secondary" data-edit-app-campaign="${selected.id}">Editar campanha</button>` : ""}
          </div>
        </div>
        <div class="awards-toolbar">
          <input id="app-search" type="search" placeholder="Pesquisar vencedor…">
          <select id="app-campaign-filter"><option value="">Selecione uma campanha</option>${state.appCampanhas.map(campaign => `<option value="${campaign.id}" ${campaign.id === selectedId ? "selected" : ""}>${escapeHtml(campaign.titulo)} · ${escapeHtml(campaign.melhores_edicoes?.ano || "")}</option>`).join("")}</select>
          <button class="admin-button secondary" data-refresh-app-display>Atualizar</button>
        </div>
        ${state.appCampanhas.length ? "" : '<div class="awards-note">A migração ainda não foi aplicada ou não existe campanha do app. O aplicativo continuará funcionando e ocultará essa área até a ativação.</div>'}
        ${selected ? `
          <div class="awards-grid app-metrics">
            <article class="metric-card"><span>Status atual</span><strong>${escapeHtml(activeStatus)}</strong></article>
            <article class="metric-card"><span>Vencedores</span><strong>${state.appVencedores.filter(w => w.status === "ativo").length}</strong></article>
            <article class="metric-card"><span>Categorias sem vencedor</span><strong>${inconsistencias.missingCategories.length}</strong></article>
            <article class="metric-card"><span>Inconsistências</span><strong>${inconsistencias.alerts.length}</strong></article>
          </div>
          <div class="app-layout">
            <section class="awards-card app-review-card">
              <h3>Revisão antes da publicação</h3>
              ${inconsistencias.alerts.length ? `<div class="awards-error"><strong>Corrija antes de ativar:</strong><ul>${inconsistencias.alerts.map(alert => `<li>${escapeHtml(alert)}</li>`).join("")}</ul></div>` : '<div class="awards-note">Tudo certo para publicação. A visibilidade final também é protegida por RLS e datas no banco.</div>'}
              ${inconsistencias.missingCategories.length ? `<p class="awards-note"><strong>Categorias sem vencedor:</strong> ${escapeHtml(inconsistencias.missingCategories.map(c => c.nome).join(", "))}</p>` : ""}
              <div class="awards-actions" style="margin-top:1rem">
                <button class="admin-button" data-import-app-winners="${selected.id}">Importar vencedores da edição</button>
                <button class="admin-button secondary" data-new-app-winner="${selected.id}">Adicionar vencedor avulso</button>
                <button class="admin-button secondary" data-app-action="schedule" data-id="${selected.id}">Agendar</button>
                <button class="admin-button" data-app-action="activate" data-id="${selected.id}" ${inconsistencias.alerts.length ? "disabled" : ""}>Ativar agora</button>
                <button class="admin-button secondary" data-app-action="deactivate" data-id="${selected.id}">Desativar</button>
                <button class="admin-button secondary" data-app-action="close" data-id="${selected.id}">Encerrar</button>
                <button class="admin-button secondary danger" data-app-action="archive" data-id="${selected.id}">Arquivar</button>
              </div>
            </section>
            <section class="awards-card app-preview-card"><h3>Preview no app</h3>${appPreview(selected, state.appVencedores)}</section>
          </div>
          <article class="awards-card">
            <div class="awards-panel-head"><div><h3>Vencedores exibidos</h3><p>Vincule ao Guia quando existir. Vencedores sem Guia aparecem apenas na página do prêmio.</p></div></div>
            <div class="awards-table-wrap">
              <table class="awards-table">
                <thead><tr><th>Categoria</th><th>Vencedor</th><th>Guia</th><th>Status</th><th>Alertas</th><th>Ações</th></tr></thead>
                <tbody id="app-winner-rows">${state.appVencedores.length ? state.appVencedores.map(appWinnerRow).join("") : '<tr><td colspan="6"><div class="awards-empty">Nenhum vencedor importado ainda.</div></td></tr>'}</tbody>
              </table>
            </div>
          </article>
          <article class="awards-card">
            <h3>Prévia da importação oficial</h3>
            <p class="awards-note">Somente resultados publicados, vencedores e colocação 1 são considerados.</p>
            <div class="awards-table-wrap">
              <table class="awards-table">
                <thead><tr><th>Categoria</th><th>Vencedor oficial</th><th>Guia detectado</th><th>Imagem</th></tr></thead>
                <tbody>${officialPreview.length ? officialPreview.map(appImportPreviewRow).join("") : '<tr><td colspan="4"><div class="awards-empty">Nenhum resultado oficial publicado para importar.</div></td></tr>'}</tbody>
              </table>
            </div>
          </article>
          <article class="awards-card">
            <h3>Analytics do app</h3>
            <p class="awards-note">O app ainda não envia todos os eventos específicos desta campanha. Futuramente adicionar: app_bestof_banner_view, app_bestof_banner_click, app_bestof_campaign_view, app_bestof_winner_click, app_bestof_whatsapp_click, app_bestof_instagram_click e app_bestof_official_result_click.</p>
          </article>
        ` : '<div class="awards-empty">Crie ou selecione uma campanha para configurar a exibição no aplicativo.</div>'}
      </article>`;
    bindSimpleSearch("app", "app-winner-rows");
  } catch (error) {
    showError(error);
  }
}

function appWinnerRow(item) {
  const alerts = Array.isArray(item.alertas) ? item.alertas : [];
  return `<tr data-search="${escapeHtml(`${item.categoria_nome} ${item.nome_exibido} ${item.guia_comercial?.nome || ""}`.toLowerCase())}">
    <td><strong>${escapeHtml(item.categoria_nome)}</strong><br><small>${escapeHtml(item.selo || "Vencedor")}</small></td>
    <td><div class="awards-name">${item.imagem_url ? `<img class="awards-thumb" src="${escapeHtml(item.imagem_url)}" alt="">` : '<span class="awards-thumb"></span>'}<div><strong>${escapeHtml(item.nome_exibido)}</strong><small>${escapeHtml(item.descricao_curta || "Sem descrição curta")}</small></div></div></td>
    <td>${item.guia_comercial_id ? `<span class="awards-status ativo">vinculado</span><br><small>${escapeHtml(item.guia_comercial?.nome || item.guia_comercial_id)}</small>` : '<span class="awards-status planejamento">avulso</span>'}</td>
    <td><span class="awards-status ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></td>
    <td>${alerts.length ? alerts.map(alert => `<span class="awards-status planejamento">${escapeHtml(alert)}</span>`).join(" ") : '<small>Sem alertas</small>'}</td>
    <td><div class="awards-actions"><button data-edit-app-winner="${item.id}">Editar</button><button class="danger" data-archive-app-winner="${item.id}">Arquivar</button></div></td>
  </tr>`;
}

function appImportPreviewRow(item) {
  const nominee = item.melhores_indicados || {};
  const guide = nominee.guia_comercial;
  return `<tr>
    <td>${escapeHtml(item.melhores_categorias?.nome || "Categoria")}</td>
    <td><strong>${escapeHtml(nominee.nome || "Vencedor")}</strong><br><small>${escapeHtml(nominee.descricao_curta || "")}</small></td>
    <td>${guide?.id ? `<span class="awards-status ativo">detectado</span><br><small>${escapeHtml(guide.nome || "")}</small>` : '<span class="awards-status planejamento">sem correspondência</span>'}</td>
    <td>${nominee.imagem_url || guide?.imagem_url ? "com imagem" : "sem imagem"}</td>
  </tr>`;
}

function appPreview(campaign, winners) {
  const first = winners.find(winner => winner.status === "ativo");
  const year = campaign?.melhores_edicoes?.ano || new Date().getFullYear();
  return `<div class="app-phone-preview">
    <div class="app-home-banner"><span>Melhores do Ano</span><strong>${escapeHtml(campaign.titulo || `Melhores de Urânia ${year}`)}</strong><p>${escapeHtml(campaign.subtitulo || "Conheça os vencedores escolhidos pela comunidade.")}</p><button>${escapeHtml(campaign.texto_botao || "Ver vencedores")}</button></div>
    <div class="app-winner-preview"><small>${escapeHtml(first?.categoria_nome || "Categoria")}</small><strong>${escapeHtml(first?.nome_exibido || "Nome do vencedor")}</strong><span>${escapeHtml(first?.selo || `Vencedor ${year}`)}</span></div>
    <p class="awards-note">Preview textual aproximado para iPhone e Android usando os dados reais. O visual final é renderizado pelo app.</p>
  </div>`;
}

function groupBy(rows, field) {
  const map = new Map();
  rows.forEach(row => {
    const key = row[field] || "sem-chave";
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });
  return map;
}

function bindSimpleSearch(prefix, rootId) {
  const input = $(`#${prefix}-search`);
  const category = $(`#${prefix}-category-filter`);
  const filter = () => {
    const term = (input?.value || "").toLowerCase();
    const cat = category?.value || "";
    $$(`#${rootId} [data-search]`).forEach(row => {
      row.hidden = !row.dataset.search.includes(term) || (cat && row.dataset.category !== cat);
    });
  };
  addViewListener(input, "input", filter);
  addViewListener(category, "change", filter);
}

function bindFilter(type) {
  const input = $(`#${type}-search`);
  const status = $(`#${type}-status-filter`);
  const rowsId = type === "category" ? "category-rows" : "nominee-rows";
  const filter = () => {
    const term = (input?.value || "").toLowerCase();
    const selectedStatus = status?.value || "";
    $$(`#${rowsId} tr[data-search]`).forEach(row => {
      row.hidden = !row.dataset.search.includes(term) || (selectedStatus && row.dataset.status !== selectedStatus);
    });
  };
  addViewListener(input, "input", filter);
  addViewListener(status, "change", filter);
}

function field(name, label, value = "", attrs = "") {
  return `<label class="awards-field"><span>${label}</span><input name="${name}" value="${escapeHtml(value ?? "")}" ${attrs}></label>`;
}

function textarea(name, label, value = "", attrs = "") {
  return `<label class="awards-field full"><span>${label}</span><textarea name="${name}" ${attrs}>${escapeHtml(value ?? "")}</textarea></label>`;
}

function selectField(name, label, html, className = "") {
  return `<label class="awards-field ${className}"><span>${label}</span><select name="${name}">${html}</select></label>`;
}

function showForm(title, html, onSubmit, { submitLabel = "Salvar" } = {}) {
  clearViewHandlers();
  if (state.tab !== "form") state.returnTab = state.tab || "dashboard";
  setActiveTab("form", { persist: false });
  $("#form-view").innerHTML = `<article class="awards-card awards-form-card"><div class="awards-panel-head"><div><h3>${escapeHtml(title)}</h3><p>Preencha com atenção. Slugs, pesos e períodos têm validação no banco.</p></div></div><form class="awards-form" id="awards-form">${html}<div class="awards-form-actions"><button type="button" class="admin-button secondary" data-cancel-form>Cancelar</button><button class="admin-button" type="submit">${escapeHtml(submitLabel)}</button></div></form></article>`;
  const form = $("#awards-form");
  addViewListener(form, "submit", async event => {
    const submitter = event.submitter || form?.querySelector?.("button[type=submit]");
    if (submitter?.dataset.awardsBusy === "1") {
      event.preventDefault();
      return;
    }
    await guardedAction(submitter, () => onSubmit(event));
  });
}

function attachAwardsMedia(fields) {
  const form = $("#awards-form");
  if (!form) return;
  Object.entries(fields).forEach(([name, config]) => {
    const [folder, preset] = Array.isArray(config) ? config : [config, "card"];
    attachUrlUpload(form.elements[name], folder, preset);
  });
}

function wireSlug(form, sourceName = "nome") {
  const source = form.elements[sourceName];
  const slug = form.elements.slug;
  addListener(source, "input", () => {
    if (slug && !slug.dataset.manual) slug.value = gerarSlug(source.value);
  });
  addListener(slug, "input", () => slug.dataset.manual = "1");
}

async function editionForm(id, cloneFromId = null) {
  if (!state.edicoes.length) state.edicoes = await listarEdicoes();
  const baseEdition = cloneFromId ? state.edicoes.find(x => x.id === cloneFromId) : null;
  const nextSuggestedYear = state.edicoes.length
    ? Math.max(new Date().getFullYear(), ...state.edicoes.map(x => Number(x.ano || 0))) + 1
    : new Date().getFullYear();
  const currentYear = baseEdition ? nextSuggestedYear : new Date().getFullYear();
  const item = id
    ? state.edicoes.find(x => x.id === id) || (await listarEdicoes()).find(x => x.id === id)
    : {
      ano: currentYear,
      nome: `Melhores de Urânia ${currentYear}`,
      slug: `melhores-de-urania-${currentYear}`,
      peso_site: baseEdition ? Number(baseEdition.peso_site ?? 60) : 60,
      peso_instagram: baseEdition ? Number(baseEdition.peso_instagram ?? 40) : 40,
      criterio_desempate: baseEdition?.criterio_desempate || "",
      descricao: baseEdition?.descricao || "",
      mostrar_votos_publicamente: baseEdition?.mostrar_votos_publicamente ?? true,
      mostrar_indicados_antes_votacao: baseEdition?.mostrar_indicados_antes_votacao ?? false,
      votos_individuais_remover_apos: baseEdition?.votos_individuais_remover_apos || "30 days",
      status: "planejamento",
      regulamento: getDefaultRegulamento(currentYear, { ano: currentYear, nome: `Melhores de Urânia ${currentYear}`, peso_site: baseEdition?.peso_site ?? 60, peso_instagram: baseEdition?.peso_instagram ?? 40 }),
      metodologia: getDefaultMetodologia(currentYear, { ano: currentYear, nome: `Melhores de Urânia ${currentYear}`, peso_site: baseEdition?.peso_site ?? 60, peso_instagram: baseEdition?.peso_instagram ?? 40 })
    };
  if (id && isHistoricalEdition(item)) {
    const canArchive = item.status === "resultado_publicado";
    showForm("Histórico da edição", `
      <input type="hidden" name="id" value="${escapeHtml(item.id)}">
      <div class="awards-note awards-field full">A edição ${escapeHtml(item.nome)} já faz parte do histórico oficial. Resultados e regras permanecem imutáveis; você pode consultar todos os parâmetros abaixo, ajustar visibilidade pública dos votos/capa ou arquivar a edição mantendo o histórico público.</div>
      ${field("nome", "Edição", item.nome, "readonly")}
      ${field("ano", "Ano", item.ano, "readonly")}
      ${field("status_atual", "Status", item.status.replaceAll("_", " "), "readonly")}
      ${field("pesos_info", "Pesos oficiais", `Site + app ${item.peso_site}% · Instagram ${item.peso_instagram}%`, "readonly")}
      ${field("ind_info", "Indicações", `${fmtDate(item.indicacoes_inicio)} — ${fmtDate(item.indicacoes_fim)}`, "readonly")}
      ${field("vot_info", "Votação", `App ${fmtDate(item.votacao_inicio)} · Site ${fmtDate(item.votacao_inicio_site)} · Fim ${fmtDate(item.votacao_fim)}`, "readonly")}
      ${field("retencao_info", "Retenção de votos", retentionLabel(item), "readonly")}
      ${field("imagem_capa_url", "Imagem de capa", item.imagem_capa_url || "", "placeholder='https://... ou /assets/...'")}
      <div class="awards-checks"><label><input name="mostrar_votos_publicamente" type="checkbox" ${item.mostrar_votos_publicamente ? "checked" : ""}> Mostrar votos publicamente nos resultados e transparência</label></div>
      ${canArchive ? '<div class="awards-checks"><label><input name="arquivar_edicao" type="checkbox"> Arquivar esta edição ao salvar (mantém páginas públicas e vitrine do app)</label></div>' : ""}
      ${textarea("regulamento_view", "Regulamento publicado (somente leitura)", item.regulamento || getDefaultRegulamento(item.ano, item), "rows='10' readonly")}
      ${textarea("metodologia_view", "Metodologia publicada (somente leitura)", item.metodologia || getDefaultMetodologia(item.ano, item), "rows='10' readonly")}
    `, async event => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!validReference(form.elements.imagem_capa_url.value)) return toast("Use URL válida ou caminho interno em imagem de capa.", "error");
      const shouldArchive = Boolean(canArchive && form.elements.arquivar_edicao?.checked);
      if (shouldArchive && !confirm("Arquivar esta edição? O resultado oficial, o Hall e o app continuarão preservados.")) return;
      const patch = {
        id: item.id,
        mostrar_votos_publicamente: form.elements.mostrar_votos_publicamente.checked,
        imagem_capa_url: form.elements.imagem_capa_url.value.trim() || null
      };
      if (shouldArchive) patch.status = "arquivada";
      await salvarEdicao(patch);
      toast(shouldArchive ? "Edição arquivada e configurações atualizadas." : "Configurações de exibição histórica salvas.");
      state.edicoes = [];
      await loadEditions();
    }, { submitLabel: "Salvar ajustes históricos" });
    attachAwardsMedia({ imagem_capa_url: ["melhores/edicoes", "wide"] });
    return;
  }
  const regulamento = item.regulamento || getDefaultRegulamento(item.ano, item);
  const metodologia = item.metodologia || getDefaultMetodologia(item.ano, item);
  showForm(id ? "Editar edição" : baseEdition ? `Nova edição a partir de ${baseEdition.ano}` : "Nova edição", `
    <input type="hidden" name="id" value="${escapeHtml(id || "")}">
    <input type="hidden" name="clone_from_id" value="${escapeHtml(cloneFromId || "")}">
    ${baseEdition ? `<div class="awards-note awards-field full">Criando nova edição com base em <strong>${escapeHtml(baseEdition.nome)}</strong>. Pesos, regras e textos base já foram adaptados para ${currentYear}.</div>` : ""}
    ${field("nome", "Nome *", item.nome || "", "required maxlength='140'")}
    ${field("ano", "Ano *", item.ano || "", "type='number' min='2024' max='2100' required")}
    ${field("slug", "Slug *", item.slug || "", "required")}
    ${selectField("status", "Status", optionList(editionStatuses, item.status || "planejamento"))}
    ${field("imagem_capa_url", "Imagem de capa", item.imagem_capa_url || "", "placeholder='https://... ou /assets/...'")}
    ${field("criterio_desempate", "Critério de desempate", item.criterio_desempate || "")}
    ${field("indicacoes_inicio", "Início das indicações", fmtDateInput(item.indicacoes_inicio), "type='datetime-local'")}
    ${field("indicacoes_fim", "Fim das indicações", fmtDateInput(item.indicacoes_fim), "type='datetime-local'")}
    ${field("votacao_inicio", "Início da votação no app", fmtDateInput(item.votacao_inicio), "type='datetime-local'")}
    ${field("votacao_inicio_site", "Início da votação no site", fmtDateInput(item.votacao_inicio_site), "type='datetime-local'")}
    ${field("votacao_fim", "Fim da votação", fmtDateInput(item.votacao_fim), "type='datetime-local'")}
    ${field("retencao_dias", "Retenção dos votos individuais após a publicação (dias)", parseInt(item.votos_individuais_remover_apos, 10) || 30, "type='number' min='7' max='365' required")}
    <p class="awards-note awards-field full">Horários em America/Sao_Paulo. Confira os instantes salvos antes de abrir a votação. Campo do site vazio mantém o site fechado.</p>
    ${field("divulgacao_em", "Data de divulgação", fmtDateInput(item.divulgacao_em), "type='datetime-local'")}
    ${field("peso_site", "Peso do site + app (%)", item.peso_site ?? 60, "type='number' min='0' max='100' step='0.01' required")}
    ${field("peso_instagram", "Peso do Instagram (%)", item.peso_instagram ?? 40, "type='number' min='0' max='100' step='0.01' required")}
    <div class="awards-checks">
      <label><input name="mostrar_indicados_antes_votacao" type="checkbox" ${item.mostrar_indicados_antes_votacao ? "checked" : ""}> Mostrar indicados aprovados após encerrar indicações, antes da votação</label>
      ${baseEdition ? `<label><input name="copiar_categorias_base" type="checkbox" checked> Copiar automaticamente as categorias ativas de ${baseEdition.ano} para esta nova edição</label>` : ""}
    </div>
    ${textarea("descricao", "Descrição", item.descricao || "")}
    <div class="awards-official-texts">
      <div>
        <strong>Textos oficiais da edição</strong>
        <span>O regulamento e a metodologia abaixo aparecem no site e continuam editáveis pelo painel.</span>
      </div>
      <button class="admin-button secondary" type="button" data-fill-official-texts>Preencher modelo oficial da edição</button>
    </div>
    ${textarea("regulamento", "Regulamento", regulamento, "rows='18'")}
    ${textarea("metodologia", "Metodologia de apuração", metodologia, "rows='16'")}
    <div class="awards-checks"><label><input name="mostrar_votos_publicamente" type="checkbox" ${item.mostrar_votos_publicamente ? "checked" : ""}> Mostrar votos publicamente após publicação</label></div>
  `, async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const pesoSite = Number(form.elements.peso_site.value || 0);
    const pesoInstagram = Number(form.elements.peso_instagram.value || 0);
    if (Math.round((pesoSite + pesoInstagram) * 100) / 100 !== 100) return toast("Os pesos de site + app e Instagram precisam somar 100%.", "error");
    if (!validReference(form.elements.imagem_capa_url.value)) return toast("Use URL válida ou caminho interno em imagem de capa.", "error");
    const nextStatus = form.elements.status.value;
    if (id && item.status && nextStatus !== item.status) {
      if (!confirm(`Confirmar mudança de fase de "${statusText(item.status)}" para "${statusText(nextStatus)}"?`)) return;
    }
    const saved = await salvarEdicao({
      id: form.elements.id.value || undefined,
      nome: form.elements.nome.value.trim(),
      ano: Number(form.elements.ano.value),
      slug: form.elements.slug.value.trim(),
      status: nextStatus,
      imagem_capa_url: form.elements.imagem_capa_url.value.trim() || null,
      criterio_desempate: form.elements.criterio_desempate.value.trim() || null,
      indicacoes_inicio: toIso(form.elements.indicacoes_inicio.value),
      indicacoes_fim: toIso(form.elements.indicacoes_fim.value),
      votacao_inicio: toIso(form.elements.votacao_inicio.value),
      votacao_inicio_site: toIso(form.elements.votacao_inicio_site.value),
      votacao_fim: toIso(form.elements.votacao_fim.value),
      votos_individuais_remover_apos: `${Number(form.elements.retencao_dias.value)} days`,
      divulgacao_em: toIso(form.elements.divulgacao_em.value),
      peso_site: pesoSite,
      peso_instagram: pesoInstagram,
      mostrar_indicados_antes_votacao: form.elements.mostrar_indicados_antes_votacao.checked,
      descricao: form.elements.descricao.value.trim() || null,
      regulamento: form.elements.regulamento.value.trim() || null,
      metodologia: form.elements.metodologia.value.trim() || null,
      mostrar_votos_publicamente: form.elements.mostrar_votos_publicamente.checked
    });
    if (!id && form.elements.clone_from_id?.value && form.elements.copiar_categorias_base?.checked && saved?.id) {
      const copied = await copiarCategoriasEntreEdicoes({
        origemEdicaoId: form.elements.clone_from_id.value,
        destinoEdicaoId: saved.id
      });
      toast(`Edição salva com ${copied.copiadas} categoria(s) copiada(s).`);
    } else {
      toast("Edição salva.");
    }
    state.edicoes = [];
    state.categorias = [];
    await loadEditions();
  });
  attachAwardsMedia({ imagem_capa_url: ["melhores/edicoes", "wide"] });
  wireSlug($("#awards-form"));
}

async function categoryForm(id) {
  if (!state.edicoes.length) state.edicoes = await listarEdicoes();
  const item = id ? state.categorias.find(x => x.id === id) || {} : { status: "ativo", ordem: 0, max_escolhas: 1, permite_indicacao_publica: true };
  if (id && isHistoricalEdition(item.edicao_id)) return toast("Esta categoria faz parte de um resultado publicado e não pode ser alterada.", "error");
  const editableEditions = state.edicoes.filter(edition => !isHistoricalEdition(edition));
  if (!editableEditions.length) return toast("Não há edição editável para cadastrar categorias.", "error");
  const selectedEditionId = item.edicao_id || editableEditions.find(edition => edition.id === $("#category-edition-filter")?.value)?.id || editableEditions[0].id;
  const tieNominees = id ? (await listarIndicados({ edicaoId: item.edicao_id, categoriaId: id })).filter(nominee => nominee.status === "ativo" && nominee.aprovado) : [];
  showForm(id ? "Editar categoria" : "Nova categoria", `
    <input type="hidden" name="id" value="${escapeHtml(id || "")}">
    ${selectField("edicao_id", "Edição *", editableEditions.map(e => `<option value="${e.id}" ${e.id === selectedEditionId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join(""), "")}
    ${field("nome", "Nome *", item.nome || "", "required maxlength='140'")}
    ${field("slug", "Slug *", item.slug || "", "required")}
    ${selectField("status", "Status", optionList(categoryStatuses, item.status || "ativo"))}
    ${field("ordem", "Ordem", item.ordem || 0, "type='number' min='0'")}
    ${field("imagem_url", "Imagem", item.imagem_url || "", "placeholder='https://... ou /assets/...'")}
    ${field("icone", "Ícone opcional", item.icone || "")}
    ${field("limite_indicados", "Limite de indicados", item.limite_indicados || "", "type='number' min='1'")}
    ${textarea("descricao", "Descrição", item.descricao || "")}
    ${textarea("criterios_especificos", "Critérios específicos", item.criterios_especificos || "")}
    ${field("regra_desempate", "Regra de desempate", item.regra_desempate || "")}
    ${id ? `${selectField("desempate_vencedor_id", "Escolha do desempate (somente se houver empate na liderança)", `<option value="">Sem desempate definido</option>${tieNominees.map(nominee => `<option value="${nominee.id}" ${nominee.id === item.desempate_vencedor_id ? "selected" : ""}>${escapeHtml(nominee.nome)}</option>`).join("")}`, "full")}<p class="awards-note awards-field full">Selecione apenas um dos indicados empatados em primeiro lugar e registre acima a regra aplicada. A publicação validará essa escolha sem alterar os votos.</p>` : ""}
    <div class="awards-checks">
      <label><input name="permite_indicacao_publica" type="checkbox" ${item.permite_indicacao_publica !== false ? "checked" : ""}> Permitir indicação pública</label>
      <label><input name="visibilidade_publica" type="checkbox" ${item.visibilidade_publica !== false ? "checked" : ""}> Visível publicamente</label>
    </div>
  `, async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!validReference(form.elements.imagem_url.value)) return toast("Use URL válida ou caminho interno em imagem.", "error");
    if (form.elements.desempate_vencedor_id?.value && !form.elements.regra_desempate.value.trim() && !state.edicoes.find(edition => edition.id === form.elements.edicao_id.value)?.criterio_desempate?.trim()) return toast("Registre a regra de desempate antes de escolher o vencedor.", "error");
    await salvarCategoria({
      id: form.elements.id.value || undefined,
      edicao_id: form.elements.edicao_id.value,
      nome: form.elements.nome.value.trim(),
      slug: form.elements.slug.value.trim(),
      status: form.elements.status.value,
      ordem: Number(form.elements.ordem.value || 0),
      imagem_url: form.elements.imagem_url.value.trim() || null,
      icone: form.elements.icone.value.trim() || null,
      limite_indicados: form.elements.limite_indicados.value ? Number(form.elements.limite_indicados.value) : null,
      max_escolhas: 1,
      descricao: form.elements.descricao.value.trim() || null,
      criterios_especificos: form.elements.criterios_especificos.value.trim() || null,
      regra_desempate: form.elements.regra_desempate.value.trim() || null,
      ...(id ? { desempate_vencedor_id: form.elements.desempate_vencedor_id.value || null } : {}),
      permite_indicacao_publica: form.elements.permite_indicacao_publica.checked,
      permite_multiplos_votos: false,
      visibilidade_publica: form.elements.visibilidade_publica.checked
    });
    toast("Categoria salva.");
    state.categorias = [];
    await loadCategories();
  });
  attachAwardsMedia({ imagem_url: ["melhores/categorias", "card"] });
  wireSlug($("#awards-form"));
}

async function copyCategoriesForm(destinoEdicaoId) {
  if (isHistoricalEdition(destinoEdicaoId)) return toast("Não é possível copiar categorias para uma edição com resultado publicado.", "error");
  const edicoesParaCopia = await listarEdicoesParaCopiaCategorias();
  const destino = edicoesParaCopia.find(item => item.id === destinoEdicaoId);
  const origens = edicoesParaCopia.filter(item => item.id !== destinoEdicaoId);
  if (!destino || !origens.length) return toast("Cadastre outra edição antes de copiar categorias.", "error");

  showForm("Copiar categorias", `
    <input type="hidden" name="destino_edicao_id" value="${escapeHtml(destinoEdicaoId)}">
    ${selectField("origem_edicao_id", "Copiar da edição *", origens.map(item => `<option value="${item.id}">${item.ano} · ${escapeHtml(item.nome)}${item.status === "arquivada" ? " · arquivada" : ""}</option>`).join(""))}
    ${field("destino_edicao", "Para a edição", `${destino.ano} · ${destino.nome}`, "readonly")}
    <div class="awards-note awards-field full">
      Serão copiadas as configurações das categorias, incluindo ordem, regras, imagens e status.
      Indicados, indicações e votos não serão copiados. Categorias já existentes com o mesmo slug serão mantidas sem alterações.
    </div>
  `, async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const origem = edicoesParaCopia.find(item => item.id === form.elements.origem_edicao_id.value);
    if (!confirm(`Copiar as categorias de ${origem?.nome || "outra edição"} para ${destino.nome}?`)) return;
    const resultado = await copiarCategoriasEntreEdicoes({
      origemEdicaoId: form.elements.origem_edicao_id.value,
      destinoEdicaoId: form.elements.destino_edicao_id.value
    });
    const resumoIgnoradas = resultado.ignoradas ? ` ${resultado.ignoradas} já existente(s) foi/foram mantida(s).` : "";
    toast(`${resultado.copiadas} categoria(s) copiada(s).${resumoIgnoradas}`);
    state.categorias = [];
    await loadCategories();
  }, { submitLabel: "Copiar categorias" });
}

async function nomineeForm(id) {
  if (!state.edicoes.length) state.edicoes = await listarEdicoes();
  const item = id ? state.indicados.find(x => x.id === id) || {} : { status: "rascunho", ordem: 0 };
  if (id && isHistoricalEdition(item.edicao_id)) return toast("Este indicado faz parte de um resultado publicado e não pode ser alterado.", "error");
  const editableEditions = state.edicoes.filter(edition => !isHistoricalEdition(edition));
  if (!editableEditions.length) return toast("Não há edição editável para cadastrar indicados.", "error");
  const edicaoId = item.edicao_id || editableEditions.find(edition => edition.id === $("#nominee-edition-filter")?.value)?.id || editableEditions[0].id;
  if (!state.guia.length) state.guia = await listarGuiaComercial();
  if (!state.turismo.length) state.turismo = await listarTurismo();
  const categories = await listarCategorias(edicaoId);
  state.categorias = categories;
  showForm(id ? "Editar indicado" : "Novo indicado", `
    <input type="hidden" name="id" value="${escapeHtml(id || "")}">
    ${selectField("edicao_id", "Edição *", editableEditions.map(e => `<option value="${e.id}" ${e.id === edicaoId ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)}</option>`).join(""))}
    ${selectField("categoria_id", "Categoria *", categories.map(c => `<option value="${c.id}" ${c.id === item.categoria_id ? "selected" : ""}>${escapeHtml(c.nome)}</option>`).join(""))}
    ${selectField("guia_comercial_id", "Vincular ao Guia Comercial", `<option value="">Sem vínculo</option>${state.guia.map(g => `<option value="${g.id}" ${g.id === item.guia_comercial_id ? "selected" : ""}>${escapeHtml(g.nome)}</option>`).join("")}`)}
    ${selectField("turismo_id", "Vincular a Turismo (opcional)", `<option value="">Sem vínculo</option>${state.turismo.map(t => `<option value="${t.id}" ${t.id === item.turismo_id ? "selected" : ""}>${escapeHtml(t.nome)}</option>`).join("")}`)}
    ${field("nome", "Nome *", item.nome || "", "required maxlength='160'")}
    ${field("slug", "Slug *", item.slug || "", "required")}
    ${selectField("status", "Status", optionList(nomineeStatuses, item.status || "rascunho"))}
    ${field("ordem", "Ordem", item.ordem || 0, "type='number' min='0'")}
    ${field("imagem_url", "Imagem", item.imagem_url || "", "placeholder='https://... ou /assets/...'")}
    ${field("instagram", "Instagram", item.instagram || "")}
    ${field("whatsapp", "WhatsApp", item.whatsapp || "")}
    ${field("site", "Site", item.site || "")}
    ${field("endereco", "Endereço", item.endereco || "")}
    ${textarea("descricao_curta", "Descrição curta", item.descricao_curta || "", "maxlength='260'")}
    ${textarea("descricao_completa", "Descrição completa", item.descricao_completa || "")}
    ${textarea("motivo_reprovacao", "Motivo interno de reprovação", item.motivo_reprovacao || "")}
    ${textarea("observacao_interna", "Observação interna", item.observacao_interna || "")}
    <div class="awards-checks">
      <label><input name="aprovado" type="checkbox" ${item.aprovado ? "checked" : ""}> Aprovado para participar</label>
      <label><input name="consentimento" type="checkbox" ${item.consentimento ? "checked" : ""}> Consentimento/autorização registrado</label>
    </div>
  `, async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!validReference(form.elements.imagem_url.value) || !validReference(form.elements.site.value)) return toast("Use URL válida ou caminho interno nos campos de link/imagem.", "error");
    await salvarIndicado({
      id: form.elements.id.value || undefined,
      edicao_id: form.elements.edicao_id.value,
      categoria_id: form.elements.categoria_id.value,
      guia_comercial_id: form.elements.guia_comercial_id.value || null,
      ...(form.elements.turismo_id ? { turismo_id: form.elements.turismo_id.value || null } : {}),
      nome: form.elements.nome.value.trim(),
      slug: form.elements.slug.value.trim(),
      status: form.elements.status.value,
      ordem: Number(form.elements.ordem.value || 0),
      imagem_url: form.elements.imagem_url.value.trim() || null,
      instagram: form.elements.instagram.value.trim() || null,
      whatsapp: form.elements.whatsapp.value.trim() || null,
      site: form.elements.site.value.trim() || null,
      endereco: form.elements.endereco.value.trim() || null,
      descricao_curta: form.elements.descricao_curta.value.trim() || null,
      descricao_completa: form.elements.descricao_completa.value.trim() || null,
      motivo_reprovacao: form.elements.motivo_reprovacao.value.trim() || null,
      observacao_interna: form.elements.observacao_interna.value.trim() || null,
      aprovado: form.elements.aprovado.checked,
      consentimento: form.elements.consentimento.checked
    });
    toast("Indicado salvo.");
    state.indicados = [];
    await loadNominees();
  });
  attachAwardsMedia({ imagem_url: ["melhores/indicados", "square"] });
  const form = $("#awards-form");
  wireSlug(form);
  addListener(form.elements.edicao_id, "change", async () => {
    const cats = await listarCategorias(form.elements.edicao_id.value);
    form.elements.categoria_id.innerHTML = cats.map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join("");
  });
  addListener(form.elements.guia_comercial_id, "change", () => {
    const guide = state.guia.find(g => g.id === form.elements.guia_comercial_id.value);
    if (!guide) return;
    if (!form.elements.nome.value) form.elements.nome.value = guide.nome || "";
    if (!form.elements.slug.value) form.elements.slug.value = gerarSlug(guide.nome || "");
    if (!form.elements.imagem_url.value) form.elements.imagem_url.value = guide.imagem_url || "";
    if (!form.elements.whatsapp.value) form.elements.whatsapp.value = guide.whatsapp || "";
    if (!form.elements.instagram.value) form.elements.instagram.value = guide.instagram || "";
    if (!form.elements.site.value) form.elements.site.value = guide.site || "";
    if (!form.elements.endereco.value) form.elements.endereco.value = guide.endereco || "";
    if (!form.elements.descricao_curta.value) form.elements.descricao_curta.value = guide.descricao || "";
  });
}

async function instagramForm(categoryId) {
  const category = state.categorias.find(item => item.id === categoryId);
  if (!category) throw new Error("Categoria não encontrada. Atualize a lista e tente novamente.");
  const nominees = state.indicados.filter(item => item.categoria_id === category.id && item.edicao_id === category.edicao_id);
  const rows = state.instagram.filter(item => item.categoria_id === category.id && item.edicao_id === category.edicao_id);
  const byNominee = new Map(rows.map(item => [item.indicado_id, item]));
  const proofs = [...new Set(rows.flatMap(item => [item.comprovante_url, item.comprovante_url_2]).filter(Boolean))];
  const initialProofs = [proofs[0] || "", proofs[1] || ""];
  const edition = state.edicoes.find(item => item.id === category.edicao_id);
  const legacyProofs = proofs.length > 2 ? `<p class="awards-note">Há comprovantes antigos diferentes por indicado. Eles serão preservados se você não alterar os campos abaixo.</p><div>${proofs.filter(validReference).map((url, index) => `<a class="awards-link" href="${escapeHtml(url)}" target="_blank" rel="noopener">Comprovante existente ${index + 1}</a>`).join(" · ")}</div>` : "";
  showForm(`Instagram · ${category.nome}`, `
    <p class="awards-note">${escapeHtml(edition?.nome || "Edição")} · Informe os votos de cada indicado. Deixe em branco os que ainda não foram apurados; use 0 para registrar zero votos.</p>
    <div class="awards-table-wrap"><table class="awards-table"><thead><tr><th>Indicado</th><th>Votos no Instagram</th></tr></thead><tbody>
      ${nominees.map(nominee => `<tr><td><strong>${escapeHtml(nominee.nome)}</strong>${byNominee.has(nominee.id) ? `<br><button type="button" class="awards-link" data-delete-instagram="${escapeHtml(byNominee.get(nominee.id).id)}">Excluir este lançamento</button>` : ""}</td><td><label class="awards-field"><span class="sr-only">Votos de ${escapeHtml(nominee.nome)}</span><input type="number" min="0" max="2147483647" step="1" inputmode="numeric" data-instagram-nominee="${escapeHtml(nominee.id)}" value="${byNominee.has(nominee.id) ? escapeHtml(byNominee.get(nominee.id).votos) : ""}" placeholder="Não lançado"></label></td></tr>`).join("") || '<tr><td colspan="2">Não há indicados nesta categoria.</td></tr>'}
    </tbody></table></div>
    ${legacyProofs}
    ${field("comprovante_url", "Comprovante 1 (opcional)", initialProofs[0], "placeholder='Adicione uma imagem ou URL'")}
    ${field("comprovante_url_2", "Comprovante 2 (opcional)", initialProofs[1], "placeholder='Adicione uma imagem ou URL'")}
    <p class="awards-note">Os comprovantes são associados aos lançamentos desta categoria. Para removê-los, limpe os campos correspondentes. Imagens enviadas ficam na biblioteca pública de mídia do site.</p>
  `, async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (form.querySelector(".cms-media-upload .busy")) return toast("Aguarde o envio dos comprovantes antes de salvar.", "error");
    const currentProofs = [form.elements.comprovante_url.value.trim(), form.elements.comprovante_url_2.value.trim()];
    if (!currentProofs.every(validReference)) return toast("Use imagens enviadas ou URLs válidas nos comprovantes.", "error");
    const changedProofs = currentProofs.some((value, index) => value !== initialProofs[index]);
    if (proofs.length > 2 && changedProofs) return toast("Há mais de dois comprovantes antigos diferentes nesta categoria. Mantenha os campos como estão para preservar todos os arquivos.", "error");
    const inputs = [...form.querySelectorAll("[data-instagram-nominee]")];
    const filled = inputs.filter(input => input.value.trim() !== "");
    if (!filled.length) return toast("Informe os votos de pelo menos um indicado.", "error");
    if (filled.some(input => !input.validity.valid)) return toast("Informe apenas números inteiros não negativos.", "error");
    const payloads = filled.map(input => {
      const existing = byNominee.get(input.dataset.instagramNominee);
      return {
        edicao_id: category.edicao_id,
        categoria_id: category.id,
        indicado_id: input.dataset.instagramNominee,
        votos: Number(input.value),
        coletado_em: existing?.coletado_em || new Date().toISOString(),
        observacao: existing?.observacao || null,
        comprovante_url: changedProofs || !existing ? currentProofs[0] || null : existing.comprovante_url || null,
        comprovante_url_2: changedProofs || !existing ? currentProofs[1] || null : existing.comprovante_url_2 || null
      };
    });
    await salvarInstagramCategoria(payloads);
    toast("Votos da categoria salvos.");
    state.instagram = [];
    await loadInstagram();
  }, { submitLabel: "Salvar votos da categoria" });
  attachAwardsMedia({ comprovante_url: ["melhores/comprovantes", "original"], comprovante_url_2: ["melhores/comprovantes", "original"] });
}

async function appCampaignForm(id) {
  if (!state.edicoes.length) state.edicoes = await listarEdicoes();
  const latestEdition = state.edicoes[0];
  const latestYear = latestEdition?.ano || new Date().getFullYear();
  const item = id ? await obterCampanhaApp(id) : {
    titulo: `Melhores de Urânia ${latestYear}`,
    subtitulo: "Conheça os vencedores escolhidos pela comunidade.",
    texto_botao: "Ver vencedores",
    status: "rascunho",
    ativo: false,
    ordem_home: 0,
    exibir_selo_cards: true,
    exibir_bloco_empresa: true,
    exibir_avulsos: true
  };
  showForm(id ? "Editar exibição no aplicativo" : "Nova exibição no aplicativo", `
    <input type="hidden" name="id" value="${escapeHtml(id || "")}">
    ${selectField("edicao_id", "Edição vinculada *", `<option value="">Selecione</option>${state.edicoes.map(e => `<option value="${e.id}" ${e.id === item?.edicao_id ? "selected" : ""}>${e.ano} · ${escapeHtml(e.nome)} · ${escapeHtml(e.status)}</option>`).join("")}`)}
    ${field("titulo", "Título *", item?.titulo || "", "required maxlength='120'")}
    ${field("subtitulo", "Subtítulo", item?.subtitulo || "", "maxlength='180'")}
    ${field("texto_botao", "Texto do botão", item?.texto_botao || "Ver vencedores", "maxlength='40'")}
    ${field("link_oficial", "Link oficial", item?.link_oficial || "", `placeholder='https://... ou /melhores-de-urania/${latestYear}/resultados/'`)}
    ${selectField("status", "Status", optionList(appCampaignStatuses, item?.status || "rascunho"))}
    ${field("exibir_inicio", "Início da exibição", fmtDateInput(item?.exibir_inicio), "type='datetime-local'")}
    ${field("exibir_fim", "Fim da exibição", fmtDateInput(item?.exibir_fim), "type='datetime-local'")}
    ${field("ordem_home", "Ordem na Home", item?.ordem_home || 0, "type='number' min='0'")}
    ${textarea("observacao_interna", "Observação interna", item?.observacao_interna || "")}
    <div class="awards-checks">
      <label><input name="ativo" type="checkbox" ${item?.ativo ? "checked" : ""}> Disponível para o aplicativo quando estiver no período</label>
      <label><input name="exibir_selo_cards" type="checkbox" ${item?.exibir_selo_cards !== false ? "checked" : ""}> Exibir selo nos cards</label>
      <label><input name="exibir_bloco_empresa" type="checkbox" ${item?.exibir_bloco_empresa !== false ? "checked" : ""}> Exibir bloco na página da empresa</label>
      <label><input name="exibir_avulsos" type="checkbox" ${item?.exibir_avulsos !== false ? "checked" : ""}> Exibir vencedores sem Guia</label>
    </div>
  `, async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!validReference(form.elements.link_oficial.value)) return toast("Use URL válida ou caminho interno em link oficial.", "error");
    await salvarCampanhaApp({
      id: form.elements.id.value || undefined,
      edicao_id: form.elements.edicao_id.value || null,
      titulo: form.elements.titulo.value.trim(),
      subtitulo: form.elements.subtitulo.value.trim() || null,
      texto_botao: form.elements.texto_botao.value.trim() || "Ver vencedores",
      link_oficial: form.elements.link_oficial.value.trim() || null,
      status: form.elements.status.value,
      ativo: form.elements.ativo.checked,
      exibir_inicio: toIso(form.elements.exibir_inicio.value),
      exibir_fim: toIso(form.elements.exibir_fim.value),
      ordem_home: Number(form.elements.ordem_home.value || 0),
      exibir_selo_cards: form.elements.exibir_selo_cards.checked,
      exibir_bloco_empresa: form.elements.exibir_bloco_empresa.checked,
      exibir_avulsos: form.elements.exibir_avulsos.checked,
      observacao_interna: form.elements.observacao_interna.value.trim() || null
    });
    toast("Exibição no aplicativo salva.");
    state.appCampanhas = [];
    await loadAppDisplay();
  });
}

async function appWinnerForm(id, campanhaId) {
  const campaign = state.appCampanhas.find(item => item.id === campanhaId) || state.appCampanhas[0] || await obterCampanhaApp(campanhaId);
  if (!campaign) return toast("Selecione uma campanha.", "error");
  const winners = state.appVencedores.length ? state.appVencedores : await listarVencedoresApp(campaign.id);
  const item = id ? winners.find(winner => winner.id === id) || {} : { campanha_id: campaign.id, status: "ativo", selo: `Vencedor ${campaign.melhores_edicoes?.ano || new Date().getFullYear()}`, ordem: 0 };
  const categories = await listarCategorias(campaign.edicao_id);
  if (!state.guia.length) state.guia = await listarGuiaComercial();
  showForm(id ? "Editar vencedor no app" : "Adicionar vencedor avulso", `
    <input type="hidden" name="id" value="${escapeHtml(id || "")}">
    <input type="hidden" name="campanha_id" value="${escapeHtml(campaign.id)}">
    ${selectField("categoria_id", "Categoria *", categories.map(c => `<option value="${c.id}" ${c.id === item.categoria_id ? "selected" : ""}>${escapeHtml(c.nome)}</option>`).join(""))}
    ${selectField("guia_comercial_id", "Vincular ao Guia Comercial", `<option value="">Sem vínculo</option>${state.guia.map(g => `<option value="${g.id}" ${g.id === item.guia_comercial_id ? "selected" : ""}>${escapeHtml(g.nome)} · ${escapeHtml(g.status || "")}</option>`).join("")}`)}
    ${field("nome_exibido", "Nome exibido *", item.nome_exibido || "", "required maxlength='160'")}
    ${field("imagem_url", "Imagem", item.imagem_url || "", "placeholder='https://... ou /assets/...'")}
    ${field("selo", "Selo", item.selo || `Vencedor ${campaign.melhores_edicoes?.ano || new Date().getFullYear()}`, "maxlength='60'")}
    ${field("ordem", "Ordem", item.ordem || 0, "type='number' min='0'")}
    ${selectField("status", "Status", optionList(appWinnerStatuses, item.status || "ativo"))}
    ${field("instagram", "Instagram", item.instagram || "")}
    ${field("whatsapp", "WhatsApp", item.whatsapp || "")}
    ${field("site", "Site", item.site || "")}
    ${field("endereco", "Endereço", item.endereco || "")}
    ${textarea("descricao_curta", "Descrição curta", item.descricao_curta || "", "maxlength='260'")}
  `, async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const category = categories.find(c => c.id === form.elements.categoria_id.value);
    if (!validReference(form.elements.imagem_url.value) || !validReference(form.elements.site.value)) return toast("Use URL válida ou caminho interno nos campos de link/imagem.", "error");
    await salvarVencedorApp({
      id: form.elements.id.value || undefined,
      campanha_id: form.elements.campanha_id.value,
      categoria_id: form.elements.categoria_id.value,
      guia_comercial_id: form.elements.guia_comercial_id.value || null,
      categoria_nome: category?.nome || "Categoria",
      nome_exibido: form.elements.nome_exibido.value.trim(),
      imagem_url: form.elements.imagem_url.value.trim() || null,
      descricao_curta: form.elements.descricao_curta.value.trim() || null,
      selo: form.elements.selo.value.trim() || "Vencedor",
      ordem: Number(form.elements.ordem.value || 0),
      instagram: form.elements.instagram.value.trim() || null,
      whatsapp: form.elements.whatsapp.value.trim() || null,
      site: form.elements.site.value.trim() || null,
      endereco: form.elements.endereco.value.trim() || null,
      status: form.elements.status.value,
      origem: form.elements.guia_comercial_id.value ? "ajuste_admin" : "manual"
    });
    toast("Vencedor do app salvo.");
    state.appVencedores = [];
    await loadAppDisplay();
  });
  attachAwardsMedia({ imagem_url: ["melhores/app-vencedores", "square"] });
  const form = $("#awards-form");
  addListener(form.elements.guia_comercial_id, "change", () => {
    const guide = state.guia.find(g => g.id === form.elements.guia_comercial_id.value);
    if (!guide) return;
    if (!form.elements.nome_exibido.value) form.elements.nome_exibido.value = guide.nome || "";
    if (!form.elements.imagem_url.value) form.elements.imagem_url.value = guide.imagem_url || "";
    if (!form.elements.whatsapp.value) form.elements.whatsapp.value = guide.whatsapp || "";
    if (!form.elements.instagram.value) form.elements.instagram.value = guide.instagram || "";
    if (!form.elements.site.value) form.elements.site.value = guide.site || "";
    if (!form.elements.endereco.value) form.elements.endereco.value = guide.endereco || "";
    if (!form.elements.descricao_curta.value) form.elements.descricao_curta.value = guide.descricao || "";
  });
}

function setButtonBusy(button, busy = true) {
  if (!button) return;
  if (busy) {
    button.dataset.awardsBusy = "1";
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  } else {
    delete button.dataset.awardsBusy;
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

async function guardedAction(button, action) {
  if (button?.dataset.awardsBusy === "1") return;
  setButtonBusy(button, true);
  const actionRun = runId;
  try {
    await action();
  } catch (error) {
    console.error("Melhores de Urânia:", error);
    toast(error?.message || "Não foi possível concluir a ação.", "error");
  } finally {
    if (isMounted(actionRun) || !isShellMode()) setButtonBusy(button, false);
  }
}

async function init(context = {}) {
  const initRun = runId;
  moduleContext = context || {};
  const access = moduleContext.access || await exigirPermissao("melhores", "acessar");
  if (!access || !isMounted(initRun)) return;
  moduleContext.access = access;
  moduleContext.setTitle?.("Melhores de Urânia", "Gerencie edições anuais, categorias e indicados da premiação oficial do portal.");
  if (temPermissao(access.admin, "melhores", "criar")) {
    moduleContext.setPrimaryAction?.("Nova edição", () => editionForm());
  } else {
    moduleContext.setPrimaryAction?.(null);
  }
  document.title = "Melhores de Urânia | Eu Amo Urânia CMS";
  const adminUser = document.querySelector("#admin-user");
  if (adminUser) adminUser.textContent = access.admin.nome || access.user.email;
  if (!isShellMode()) {
    addListener(document.querySelector("#logout"), "click", sair);
    addListener(document.querySelector("#mobile-menu"), "click", () => document.querySelector("#sidebar")?.classList.toggle("open"));
  }

  addListener(root, "click", async event => {
    const button = event.target.closest("button");
    if (!button || !root.contains(button) || !isMounted(initRun)) return;
    await guardedAction(button, async () => {
      if (button.hasAttribute("data-fill-official-texts")) {
        const form = $("#awards-form");
        const ano = Number(form?.elements?.ano?.value || new Date().getFullYear());
        const draftEdition = {
          ano,
          nome: form?.elements?.nome?.value?.trim() || `Melhores de Urânia ${ano}`,
          peso_site: Number(form?.elements?.peso_site?.value ?? 60),
          peso_instagram: Number(form?.elements?.peso_instagram?.value ?? 40),
          indicacoes_inicio: form?.elements?.indicacoes_inicio?.value || null,
          indicacoes_fim: form?.elements?.indicacoes_fim?.value || null,
          votacao_inicio: form?.elements?.votacao_inicio?.value || null,
          votacao_inicio_site: form?.elements?.votacao_inicio_site?.value || null,
          votacao_fim: form?.elements?.votacao_fim?.value || null,
          divulgacao_em: form?.elements?.divulgacao_em?.value || null
        };
        const regulamento = getDefaultRegulamento(ano, draftEdition);
        const metodologia = getDefaultMetodologia(ano, draftEdition);
        const shouldReplace = !form.elements.regulamento.value.trim()
          || confirm("Substituir o regulamento e a metodologia atuais pelo modelo oficial?");
        if (!shouldReplace) return;
        form.elements.regulamento.value = regulamento;
        form.elements.metodologia.value = metodologia;
        toast("Modelo oficial aplicado. Revise e salve a edição.");
        return;
      }
      if (button.dataset.adminView) {
        moduleContext.navigate?.(button.dataset.adminView);
        return;
      }
      if (button.dataset.tab) return loadTab(button.dataset.tab);
      if (button.dataset.dashboardTab) return loadTab(button.dataset.dashboardTab);
      if (button.id === "new-edition" || button.hasAttribute("data-new-edition")) return editionForm();
      if (button.dataset.cloneEdition) return editionForm(null, button.dataset.cloneEdition);
      if (button.dataset.editEdition) return editionForm(button.dataset.editEdition);
      if (button.dataset.deleteEdition && isHistoricalEdition(button.dataset.deleteEdition)) return toast("Esta edição tem histórico oficial e não pode ser excluída.", "error");
      if (button.dataset.deleteEdition && confirm("Excluir esta edição? Categorias e indicados vinculados também serão removidos.")) {
        await excluirEdicao(button.dataset.deleteEdition);
        toast("Edição excluída.");
        state.edicoes = [];
        return loadEditions();
      }
      if (button.hasAttribute("data-new-category")) return categoryForm();
      if (button.dataset.copyCategories) return copyCategoriesForm(button.dataset.copyCategories);
      if (button.dataset.editCategory) return categoryForm(button.dataset.editCategory);
      if (button.dataset.deleteCategory && isHistoricalEdition(state.categorias.find(item => item.id === button.dataset.deleteCategory)?.edicao_id)) return toast("Esta categoria faz parte de um resultado publicado e não pode ser excluída.", "error");
      if (button.dataset.deleteCategory && confirm("Excluir esta categoria? Indicados vinculados também serão removidos.")) {
        await excluirCategoria(button.dataset.deleteCategory);
        toast("Categoria excluída.");
        state.categorias = [];
        return loadCategories();
      }
      if (button.hasAttribute("data-new-nominee")) return nomineeForm();
      if (button.dataset.editNominee) return nomineeForm(button.dataset.editNominee);
      if (button.dataset.deleteNominee && isHistoricalEdition(state.indicados.find(item => item.id === button.dataset.deleteNominee)?.edicao_id)) return toast("Este indicado faz parte de um resultado publicado e não pode ser excluído.", "error");
      if (button.dataset.deleteNominee && confirm("Excluir este indicado?")) {
        await excluirIndicado(button.dataset.deleteNominee);
        toast("Indicado excluído.");
        state.indicados = [];
        return loadNominees();
      }
      if (button.hasAttribute("data-refresh-dashboard")) { invalidateAdminData(); return loadDashboardV2(); }
      if (button.hasAttribute("data-refresh-categories")) { invalidateAdminData(); return loadCategories(); }
      if (button.hasAttribute("data-refresh-indications")) { invalidateAdminData(); return loadIndications(); }
      if (button.hasAttribute("data-export-indications")) {
        if (!state.indicacoes.length) return toast("Nenhuma indicação carregada para exportar.", "error");
        const edicao = state.edicoes.find(item => item.id === ($("#indication-edition-filter")?.value || state.edicoes[0]?.id));
        downloadCsvFile(
          `melhores-${edicao?.ano || "edicao"}-indicacoes.csv`,
          ["categoria", "nome_indicado", "status", "justificativa", "nome_responsavel", "contato_responsavel", "criado_em"],
          state.indicacoes.map(i => ({
            categoria: i.melhores_categorias?.nome || "",
            nome_indicado: i.nome_indicado || "",
            status: i.status || "",
            justificativa: i.justificativa || "",
            nome_responsavel: i.nome_responsavel || "",
            contato_responsavel: i.contato_responsavel || "",
            criado_em: i.criado_em || ""
          }))
        );
        return toast("CSV de indicações exportado.");
      }
      if (button.dataset.convertIndication) return convertIndication(button.dataset.convertIndication);
      if (button.dataset.approveIndication) return updateIndicationStatus(button.dataset.approveIndication, "aprovada");
      if (button.dataset.rejectIndication) return updateIndicationStatus(button.dataset.rejectIndication, "rejeitada");
      if (button.dataset.duplicateIndication) return updateIndicationStatus(button.dataset.duplicateIndication, "duplicada");
      if (button.dataset.spamIndication) return updateIndicationStatus(button.dataset.spamIndication, "spam");
      if (button.dataset.deleteIndication && confirm("Excluir esta indicação?")) {
        await excluirIndicacao(button.dataset.deleteIndication);
        toast("Indicação excluída.");
        state.indicacoes = [];
        return loadIndications();
      }
      if (button.hasAttribute("data-refresh-nominees")) { invalidateAdminData(); return loadNominees(); }
      if (button.hasAttribute("data-refresh-votes")) { invalidateAdminData(); return loadVotes(); }
      if (button.hasAttribute("data-export-votes")) return exportVotesEvidence();
      if (button.hasAttribute("data-manual-cleanup-votes")) {
        const edicaoId = $("#votes-edition-filter")?.value || state.edicoes[0]?.id;
        if (!edicaoId) return toast("Selecione uma edição.", "error");
         if (!confirm("Confirme que exportou e conferiu os votos e o manifesto. A limpeza só é permitida após a publicação e o prazo de retenção. Continuar?")) return;
        const total = await limparVotosManual(edicaoId);
        toast(`${total || 0} voto(s) individual(is) removido(s) após consolidação.`);
        return loadVotes();
      }
      if (button.dataset.editInstagramCategory) return instagramForm(button.dataset.editInstagramCategory);
      if (button.dataset.deleteInstagram && confirm("Excluir este lançamento? Alterações ainda não salvas nesta tela serão perdidas.")) {
        await excluirInstagramVoto(button.dataset.deleteInstagram);
        toast("Lançamento excluído.");
        state.instagram = [];
        return loadInstagram();
      }
      if (button.hasAttribute("data-refresh-instagram")) { invalidateAdminData(); return loadInstagram(); }
      if (button.hasAttribute("data-refresh-apuration")) { invalidateAdminData(); return loadApuration(); }
      if (button.hasAttribute("data-export-apuration")) {
        if (!state.apuracao.length) return toast("Nenhuma apuração carregada para exportar.", "error");
        const edicao = state.edicoes.find(item => item.id === ($("#apuration-edition-filter")?.value || state.edicoes[0]?.id));
        downloadCsvFile(
          `melhores-${edicao?.ano || "edicao"}-apuracao.csv`,
          ["categoria", "colocacao", "indicado", "votos_site_app", "votos_web", "votos_app", "percentual_site_app", "votos_instagram", "percentual_instagram", "pontuacao_final", "empate"],
          state.apuracao.map(r => ({
            categoria: r.categoria_nome || "",
            colocacao: r.colocacao,
            indicado: r.indicado_nome || "",
            votos_site_app: r.votos_site ?? 0,
            votos_web: r.votos_web ?? "",
            votos_app: r.votos_app ?? "",
            percentual_site_app: r.percentual_site ?? 0,
            votos_instagram: r.votos_instagram ?? 0,
            percentual_instagram: r.percentual_instagram ?? 0,
            pontuacao_final: r.pontuacao_final ?? 0,
            empate: r.empate ? "sim" : "nao"
          }))
        );
        return toast("CSV de apuração exportado.");
      }
      if (button.hasAttribute("data-refresh-results")) { invalidateAdminData(); return loadResults(); }
      if (button.hasAttribute("data-export-results")) {
        if (!state.resultados.length) return toast("Nenhum resultado carregado para exportar.", "error");
        const edicao = state.edicoes.find(item => item.id === ($("#results-edition-filter")?.value || state.edicoes[0]?.id));
        downloadCsvFile(
          `melhores-${edicao?.ano || "edicao"}-resultados.csv`,
          ["categoria", "colocacao", "indicado", "vencedor", "selo", "votos_site_app", "percentual_site_app", "votos_instagram", "percentual_instagram", "pontuacao_final", "publicado_em"],
          state.resultados.map(r => ({
            categoria: r.melhores_categorias?.nome || "",
            colocacao: r.colocacao,
            indicado: r.melhores_indicados?.nome || "",
            vencedor: r.vencedor ? "sim" : "nao",
            selo: r.selo || "",
            votos_site_app: r.votos_site ?? 0,
            percentual_site_app: r.percentual_site ?? 0,
            votos_instagram: r.votos_instagram ?? 0,
            percentual_instagram: r.percentual_instagram ?? 0,
            pontuacao_final: r.pontuacao_final ?? 0,
            publicado_em: r.publicado_em || ""
          }))
        );
        return toast("CSV de resultados exportado.");
      }
      if (button.hasAttribute("data-refresh-app-display")) { invalidateAdminData(); return loadAppDisplay(); }
      if (button.hasAttribute("data-new-app-campaign")) return appCampaignForm();
      if (button.dataset.editAppCampaign) return appCampaignForm(button.dataset.editAppCampaign);
      if (button.dataset.newAppWinner) return appWinnerForm(null, button.dataset.newAppWinner);
      if (button.dataset.editAppWinner) return appWinnerForm(button.dataset.editAppWinner, $("#app-campaign-filter")?.value);
      if (button.dataset.archiveAppWinner && confirm("Arquivar este vencedor apenas na exibição do aplicativo?")) {
        await arquivarVencedorApp(button.dataset.archiveAppWinner);
        toast("Vencedor arquivado na exibição do app.");
        state.appVencedores = [];
        return loadAppDisplay();
      }
      if (button.dataset.importAppWinners) {
        if (!confirm("Importar vencedores oficiais publicados desta edição para o aplicativo? Vencedores existentes da mesma categoria serão atualizados.")) return;
        const total = await importarVencedoresApp(button.dataset.importAppWinners);
        toast(`${total || 0} vencedor(es) importado(s) para o aplicativo.`);
        state.appVencedores = [];
        return loadAppDisplay();
      }
      if (button.dataset.appAction) {
        const campaign = state.appCampanhas.find(item => item.id === button.dataset.id) || await obterCampanhaApp(button.dataset.id);
        if (!campaign) return toast("Campanha não encontrada.", "error");
        const now = new Date();
        const payloadByAction = {
          schedule: { status: "agendada", ativo: true },
          activate: { status: "ativa", ativo: true, exibir_inicio: campaign.exibir_inicio || now.toISOString() },
          deactivate: { status: "inativa", ativo: false },
          close: { status: "encerrada", ativo: false, exibir_fim: now.toISOString() },
          archive: { status: "arquivada", ativo: false, arquivado_em: now.toISOString() }
        };
        if (button.dataset.appAction === "archive" && !confirm("Arquivar esta campanha do aplicativo? O histórico será mantido no banco.")) return;
        await salvarCampanhaApp({ id: campaign.id, ...payloadByAction[button.dataset.appAction] });
        toast("Status da exibição no app atualizado.");
        state.appCampanhas = [];
        return loadAppDisplay();
      }
      if (button.hasAttribute("data-refresh-audience")) { invalidateAdminData(); return loadAudience(); }
      if (button.hasAttribute("data-export-audience")) {
        const current = state.audiencia?.data;
        if (!current) return toast("Carregue a audiência antes de exportar.", "error");
        const rows = [
          { secao: "resumo", item: "Visualizações de página", valor: current.pageViews },
          { secao: "resumo", item: "Sessões únicas", valor: current.uniqueSessions },
          { secao: "resumo", item: "Views do módulo", valor: current.moduleViews },
          { secao: "resumo", item: "Impressões de indicados", valor: current.cardImpressions },
          { secao: "resumo", item: "Eventos no aplicativo", valor: current.appEvents },
          { secao: "resumo", item: "Inícios de voto", valor: current.voteStart },
          { secao: "resumo", item: "Votos concluídos (evento)", valor: current.voteComplete },
          { secao: "resumo", item: "Abandonos de voto", valor: current.voteAbandon },
          { secao: "resumo", item: "Erros de voto", valor: current.voteError },
          { secao: "resumo", item: "Taxa de conclusão (%)", valor: current.completionRate },
          { secao: "resumo", item: "Compartilhamentos", valor: current.shares },
          { secao: "resumo", item: "Cliques em CTAs", valor: current.ctas },
          { secao: "resumo", item: "Indicações enviadas", valor: current.indications },
          ...current.pages.map(p => ({ secao: "pagina", item: p.pagina, valor: p.visualizacoes || p.total })),
          ...current.daily.map(d => ({ secao: "dia", item: d.dia, valor: d.pageViews || d.total })),
          ...current.byOrigin.map(o => ({ secao: "origem", item: o.label, valor: o.total })),
          ...current.byDevice.map(d => ({ secao: "dispositivo", item: d.label, valor: d.total }))
        ];
        downloadCsvFile(`melhores-audiencia-${new Date().toISOString().slice(0, 10)}.csv`, ["secao", "item", "valor"], rows);
        return toast("CSV de audiência exportado.");
      }
      if (button.hasAttribute("data-open-audience")) return loadAudience();
      if (button.hasAttribute("data-refresh-audit")) { invalidateAdminData(); return loadAudit(); }
      if (button.hasAttribute("data-schedule-results")) {
        const edicaoId = $("#apuration-edition-filter")?.value;
        const edition = state.edicoes.find(item => item.id === edicaoId);
        if (!edition?.divulgacao_em) return toast("Defina uma data de divulgação na edição.", "error");
        const methodology = prompt("Descreva a metodologia que ficará gravada no resultado oficial:", "Resultado calculado por percentual de votos no site / app e no Instagram, conforme pesos da edição.");
        if (methodology === null) return;
        if (!confirm(`Preparar e bloquear a apuração? A divulgação está prevista para ${fmtDivulgacao(edition.divulgacao_em)}. Confira os votos e desempates antes de confirmar.`)) return;
        const total = await prepararResultadoAgendado(edicaoId, methodology);
        toast(`${total || 0} resultado(s) preparados para divulgação.`);
        return loadApuration();
      }
      if (button.hasAttribute("data-cancel-result-schedule")) {
        const edicaoId = $("#apuration-edition-filter")?.value;
        if (!confirm("Cancelar o agendamento e liberar a apuração para alterações?")) return;
        await cancelarAgendamentoResultado(edicaoId);
        toast("Agendamento cancelado. Revise e prepare novamente quando estiver pronto.");
        return loadApuration();
      }
      if (button.hasAttribute("data-publish-results")) {
        const edicaoId = $("#apuration-edition-filter")?.value || state.edicoes[0]?.id;
        if (!edicaoId) return toast("Selecione uma edição.", "error");
        const edition = state.edicoes.find(item => item.id === edicaoId);
        if (!edition || !["votacao_encerrada", "apuracao"].includes(edition.status)) return toast("Só é possível publicar uma edição com votação encerrada ou em apuração. Resultados já publicados são permanentes.", "error");
        if (!state.apuracao.length) return toast("Não há votos apurados para publicar.", "error");
        const methodology = prompt("Descreva a metodologia resumida que ficará gravada no resultado oficial:", "Resultado calculado por percentual de votos no site / app e no Instagram, conforme pesos da edição.");
        if (methodology === null) return;
        if (!confirm("Publicar resultado oficial agora? Esta ação cria um snapshot histórico da edição.")) return;
        const total = await publicarResultado(edicaoId, methodology);
        toast(`${total || 0} resultado(s) publicado(s).`);
        state.edicoes = [];
        state.resultados = [];
        return loadResults();
      }
      if (button.hasAttribute("data-cancel-form") && state.tab === "form") return loadTab(state.returnTab || "dashboard");
    });
  });

  addListener(root, "change", event => {
    if (!isMounted(initRun)) return;
    if (event.target.id === "category-edition-filter") loadCategories();
    if (event.target.id === "indication-edition-filter" || event.target.id === "indication-status-filter") loadIndications();
    if (event.target.id === "nominee-edition-filter" || event.target.id === "nominee-category-filter") {
      if (event.target.id === "nominee-edition-filter") {
        state.categorias = [];
        const categoryFilter = $("#nominee-category-filter");
        if (categoryFilter) categoryFilter.value = "";
      }
      loadNominees();
    }
    if (event.target.id === "votes-edition-filter" || event.target.id === "votes-status-filter") loadVotes();
    if (event.target.id === "instagram-edition-filter") {
      state.categorias = [];
      loadInstagram();
    }
    if (event.target.id === "apuration-edition-filter") loadApuration();
    if (event.target.id === "results-edition-filter") loadResults();
    if (event.target.id === "app-campaign-filter") loadAppDisplay();
    if (event.target.id === "audience-edition-filter" || event.target.id === "audience-period-filter" || event.target.id === "audience-start-date" || event.target.id === "audience-end-date") loadAudience();
    if (event.target.id === "audit-edition-filter") loadAudit();
  });

  if (!isShellMode()) {
    addListener(window, "hashchange", () => {
      const tab = currentHashTab();
      if (tab !== state.tab) loadTab(tab);
    });
  }

  await loadTab(initialTab());
}

export async function mount(container, context = {}) {
  unmount();
  mountedContainer = container;
  root = container;
  resetState();
  mounted = true;
  runId += 1;
  ensureModuleStyles();
  renderShell(container);
  await init(context);
}

export function unmount() {
  moduleContext.setPrimaryAction?.(null);
  mounted = false;
  runId += 1;
  clearViewHandlers();
  cleanupHandlers.splice(0).forEach(clean => {
    try { clean(); } catch (error) { console.warn("Falha ao desmontar Melhores:", error); }
  });
  toastTimers.splice(0).forEach(timer => clearTimeout(timer));
  resetState();
  moduleContext = {};
  if (mountedContainer) {
    mountedContainer.classList.remove("melhores-admin-module");
    mountedContainer.innerHTML = "";
  }
  mountedContainer = null;
  root = document;
}
