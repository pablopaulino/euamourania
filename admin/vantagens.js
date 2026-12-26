import { excluirVantagem, listarEmpresasParaVantagens, listarVantagensAdmin, salvarVantagem } from "../assets/js/services/vantagensService.js";
import "./media-upload.js";

let app, moduleStyle, moduleContext = {}, dirty = false;
export function canLeave() { if (dirty && !confirm("Existem alterações não salvas nesta vantagem. Deseja sair mesmo assim?")) return false; dirty = false; return true; }
const onBeforeUnload = event => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
const state = { items: [], companies: [], selected: null, creating: false, draftSeed: null, message: "", search: "", status: "todos" };
const types = ["cupom", "desconto", "produto", "promocao", "acao", "brinde", "beneficio"];

// Modelos prontos para preparação rápida de campanhas — sempre criados como RASCUNHO (ativo: false).
export const ADVANTAGE_DRAFT_TEMPLATES = [
  {
    key: "cupom_viva10",
    badge: "Cupom %",
    label: "10% OFF Exclusivo Viva",
    summary: "Cupom clássico com código VIVA10 para parceiros do Guia.",
    values: {
      tipo: "cupom",
      titulo: "10% OFF apresentando o app Viva Urânia",
      descricao: "Apresente este cupom no atendimento ou informe o código pelo WhatsApp para garantir 10% de desconto.",
      percentual_desconto: "10",
      codigo_cupom: "VIVA10",
      regras: "Válido para usuários do aplicativo Viva Urânia. Não cumulativo com outras promoções.",
      ativo: false,
      exclusivo_viva: true,
      destaque: true
    }
  },
  {
    key: "combo_especial",
    badge: "Oferta / Preço",
    label: "Combo ou Preço Especial",
    summary: "Destaca preço original vs. promocional para produtos ou refeições.",
    values: {
      tipo: "promocao",
      titulo: "Combo especial com preço exclusivo no Viva",
      descricao: "Aproveite o valor promocional preparado especialmente para moradores e visitantes pelo Viva Urânia.",
      preco_original: "49.90",
      preco_promocional: "39.90",
      codigo_cupom: "VIVACOMBO",
      regras: "Sujeito à disponibilidade diária do estabelecimento. Apresente o cupom antes de fechar o pedido.",
      ativo: false,
      exclusivo_viva: true,
      destaque: false
    }
  },
  {
    key: "brinde_parceiro",
    badge: "Brinde",
    label: "Brinde na Compra",
    summary: "Ideal para mimos, sobremesas ou cortesia em compras acima de um valor.",
    values: {
      tipo: "brinde",
      titulo: "Brinde especial em compras pelo Viva Urânia",
      descricao: "Ganhe um brinde exclusivo ao realizar sua compra e apresentar o benefício ativo no aplicativo.",
      codigo_cupom: "VIVABRINDE",
      regras: "Válido para 1 brinde por cliente em compras no estabelecimento parceiro.",
      ativo: false,
      exclusivo_viva: true,
      destaque: false
    }
  },
  {
    key: "boas_vindas",
    badge: "1ª Compra",
    label: "15% OFF Primeira Compra",
    summary: "Atrai novos clientes do aplicativo para conhecer a empresa.",
    values: {
      tipo: "desconto",
      titulo: "15% de desconto na primeira compra pelo Viva",
      descricao: "Ainda não conhece nosso atendimento? Use o benefício de boas-vindas do Viva Urânia.",
      percentual_desconto: "15",
      codigo_cupom: "BEMVINDO15",
      regras: "Válido na primeira compra mediante apresentação do aplicativo Viva Urânia.",
      ativo: false,
      exclusivo_viva: true,
      destaque: false
    }
  }
];

const esc = value => String(value ?? "").replace(/[&<>\"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));
const value = (data, name) => String(data.get(name) || "").trim() || null;
const formatDate = date => date ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(date)) : "Sem prazo";
const formatBrl = num => Number.isFinite(Number(num)) && Number(num) > 0
  ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(num))
  : "";
const blank = (overrides = {}) => ({
  estabelecimento_id: "",
  tipo: "cupom",
  titulo: "",
  descricao: "",
  imagem_url: "",
  preco_original: "",
  preco_promocional: "",
  percentual_desconto: "",
  codigo_cupom: "",
  regras: "",
  data_inicio: new Date().toISOString().slice(0, 16),
  data_fim: "",
  ...overrides,
  ativo: false
});
function notify(message, type = "success") { if (typeof moduleContext.toast === "function") moduleContext.toast(message, type); else state.message = message; }

function ensureStyle() { if (document.querySelector('[data-admin-module-style="vantagens"]')) return; moduleStyle = document.createElement("link"); moduleStyle.rel = "stylesheet"; moduleStyle.href = "/admin/vantagens.css?v=20261225-templates-preview"; moduleStyle.dataset.adminModuleStyle = "vantagens"; document.head.append(moduleStyle); }
async function load() { [state.items, state.companies] = await Promise.all([listarVantagensAdmin(), listarEmpresasParaVantagens()]); if (state.selected?.id) state.selected = state.items.find(item => item.id === state.selected.id) || null; render(); }
function statusOf(item) { const now = Date.now(); if (!item.ativo) return "rascunho"; if (item.data_fim && new Date(item.data_fim).getTime() < now) return "encerrada"; if (item.data_inicio && new Date(item.data_inicio).getTime() > now) return "agendada"; return "ativa"; }
function filteredItems() { const needle = state.search.trim().toLocaleLowerCase("pt-BR"); return state.items.filter(item => (state.status === "todos" || statusOf(item) === state.status) && (!needle || `${item.titulo} ${item.tipo} ${item.estabelecimento?.nome || ""}`.toLocaleLowerCase("pt-BR").includes(needle))); }
function metric(label, count, detail) { return `<article class="dashboard-kpi advantages-kpi"><span>${label}</span><strong>${count}</strong><p>${detail}</p></article>`; }

function templatesSection(compact = false) {
  return `<section class="panel advantages-templates-panel${compact ? " is-compact" : ""}" data-advantage-templates>
    <div class="advantages-templates-head">
      <div>
        <p class="eyebrow">Preparação assistida · Sem publicação automática</p>
        <h3>${compact ? "Preencher com modelo rápido (rascunho)" : "Modelos prontos para ativar cupons de parceiros"}</h3>
        <p>Escolha uma estrutura para preparar a campanha em rascunho. Nada é publicado no aplicativo enquanto a opção <strong>Publicar no app</strong> estiver desmarcada.</p>
      </div>
    </div>
    <div class="advantages-templates-grid">
      ${ADVANTAGE_DRAFT_TEMPLATES.map(tpl => `<button type="button" class="advantages-template-card" data-template="${esc(tpl.key)}">
        <span class="advantages-template-badge">${esc(tpl.badge)}</span>
        <strong>${esc(tpl.label)}</strong>
        <small>${esc(tpl.summary)}</small>
        <span class="advantages-template-cta">Usar como rascunho →</span>
      </button>`).join("")}
    </div>
  </section>`;
}

function previewCardMarkup(item) {
  const company = state.companies.find(c => c.id === item.estabelecimento_id)?.nome
    || item.estabelecimento?.nome
    || "Empresa parceira";
  const pct = Number(item.percentual_desconto || 0);
  const orig = formatBrl(item.preco_original);
  const promo = formatBrl(item.preco_promocional);
  const status = statusOf(item);
  return `<aside class="panel advantages-preview-panel" data-advantage-preview aria-label="Prévia do cartão no aplicativo">
    <div class="advantages-preview-head">
      <div>
        <p class="eyebrow">Prévia no aplicativo Viva Urânia</p>
        <h3>Como o usuário verá este benefício</h3>
      </div>
      <span class="status-pill ${status}">${status === "rascunho" ? "Rascunho privado (não publicado)" : status}</span>
    </div>
    <article class="advantages-app-card">
      ${item.imagem_url ? `<img class="advantages-app-media" src="${esc(item.imagem_url)}" alt="">` : `<div class="advantages-app-media is-placeholder"><span>${esc(item.exclusivo_viva ? "Exclusivo Viva Urânia" : "Viva Vantagens")}</span></div>`}
      <div class="advantages-app-body">
        <div class="advantages-app-tags">
          <span class="advantages-type">${esc(item.tipo || "cupom")}</span>
          ${item.exclusivo_viva ? `<span class="advantages-app-exclusive">Exclusivo no App</span>` : ""}
          ${pct > 0 ? `<span class="advantages-app-discount">-${esc(pct)}%</span>` : ""}
        </div>
        <small class="advantages-app-company">${esc(company)}</small>
        <h4>${esc(item.titulo || "Título do benefício ou cupom")}</h4>
        ${item.descricao ? `<p>${esc(item.descricao)}</p>` : `<p class="is-placeholder">A descrição curta da oferta aparecerá aqui para orientar o cliente.</p>`}
        ${(orig || promo) ? `<div class="advantages-app-prices">${orig ? `<s>${esc(orig)}</s>` : ""}<strong>${esc(promo || orig)}</strong></div>` : ""}
        ${item.codigo_cupom ? `<div class="advantages-app-coupon"><span>Código</span><strong>${esc(item.codigo_cupom)}</strong></div>` : ""}
        ${item.regras ? `<small class="advantages-app-rules">Regras: ${esc(item.regras)}</small>` : ""}
      </div>
    </article>
  </aside>`;
}

function row(item) { const status = statusOf(item); return `<tr data-select="${item.id}" tabindex="0"><td><div class="advantages-name">${item.imagem_url ? `<img src="${esc(item.imagem_url)}" alt="">` : `<span aria-hidden="true">★</span>`}<div><strong>${esc(item.titulo)}</strong><small>${item.exclusivo_viva ? "Exclusiva do Viva" : "Benefício público"}${item.destaque ? " · Destaque" : ""}</small></div></div></td><td>${esc(item.estabelecimento?.nome || "Empresa removida")}</td><td><span class="advantages-type">${esc(item.tipo)}</span></td><td><small>${formatDate(item.data_inicio)}${item.data_fim ? `<br>até ${formatDate(item.data_fim)}` : ""}</small></td><td><span class="status-pill ${status}">${status}</span></td><td><button class="advantages-edit" data-select="${item.id}">Editar</button></td></tr>`; }
function dashboard() { const active = state.items.filter(item => statusOf(item) === "ativa").length, drafts = state.items.filter(item => statusOf(item) === "rascunho").length, scheduled = state.items.filter(item => statusOf(item) === "agendada").length, highlighted = state.items.filter(item => item.destaque && statusOf(item) !== "encerrada").length, visible = filteredItems(); return `<section class="advantages-dashboard"><header class="dashboard-hero dashboard-hero-pro advantages-hero"><div><p class="eyebrow">Guia Comercial · Parceiros</p><h2>Viva Vantagens</h2><p>Organize cupons, ofertas e benefícios exibidos para a comunidade no aplicativo.</p></div><div class="dashboard-hero-status"><span>Benefícios ativos</span><strong>${active}</strong><small>${drafts ? `${drafts} rascunho(s) em preparo` : "publicados no app"}</small></div><div class="dashboard-hero-actions"><button class="admin-button" data-new>Nova vantagem</button></div></header>${state.message ? `<p class="form-message advantages-message">${esc(state.message)}</p>` : ""}<section class="dashboard-primary-grid advantages-metrics">${metric("Total cadastrado", state.items.length, `${drafts} em rascunho privado`)}${metric("Ativas agora", active, "visíveis para o público")}${metric("Agendadas", scheduled, "com início programado")}${metric("Em destaque", highlighted, "priorizadas no app")}</section>${templatesSection(false)}<section class="panel advantages-list-panel"><div class="panel-header advantages-panel-head"><div><p class="eyebrow">Catálogo</p><h2>Vantagens cadastradas</h2><p>Selecione uma vantagem para editar ou prepare um novo rascunho para uma empresa parceira.</p></div><button class="admin-button secondary" data-new>Adicionar vantagem</button></div><div class="advantages-toolbar"><label><span>Buscar</span><input data-search value="${esc(state.search)}" placeholder="Título ou empresa"></label><label><span>Status</span><select data-status><option value="todos">Todos os status</option><option value="ativa" ${state.status === "ativa" ? "selected" : ""}>Ativas</option><option value="agendada" ${state.status === "agendada" ? "selected" : ""}>Agendadas</option><option value="rascunho" ${state.status === "rascunho" ? "selected" : ""}>Rascunhos</option><option value="encerrada" ${state.status === "encerrada" ? "selected" : ""}>Encerradas</option></select></label></div><div class="table-wrap"><table class="advantages-table"><thead><tr><th>Vantagem</th><th>Empresa</th><th>Tipo</th><th>Vigência</th><th>Status</th><th></th></tr></thead><tbody>${visible.map(row).join("") || `<tr><td colspan="6" class="advantages-empty">Nenhuma vantagem encontrada com estes filtros. Use um dos modelos acima para preparar um rascunho sem publicar.</td></tr>`}</tbody></table></div></section></section>`; }

function form(item) { const title = item.id ? "Editar vantagem" : "Nova vantagem (rascunho)"; return `<section class="advantages-editor-page"><header class="advantages-editor-head"><div><button class="advantages-back" data-back>← Voltar ao catálogo</button><p class="eyebrow">Viva Vantagens</p><h2>${title}</h2><p>Defina somente as informações que fazem sentido para esta campanha. Por segurança, novos cadastros iniciam desmarcados de publicação.</p></div>${item.id ? `<button class="admin-button danger" data-delete>Excluir vantagem</button>` : ""}</header>${state.message ? `<p class="form-message advantages-message">${esc(state.message)}</p>` : ""}${!item.id ? templatesSection(true) : ""}<div class="advantages-editor-layout"><form id="advantage-form" class="advantages-form"><section class="panel advantages-form-section"><header><span>01</span><div><h3>Benefício</h3><p>Vincule a vantagem à empresa e apresente a oferta de forma objetiva.</p></div></header><div class="advantages-form-grid"><label>Empresa parceira<select required name="estabelecimento_id"><option value="">Selecione uma empresa publicada</option>${state.companies.filter(company => company.status === "publicado").map(company => `<option value="${company.id}" ${company.id === item.estabelecimento_id ? "selected" : ""}>${esc(company.nome)}${company.recomendado ? " · Parceiro" : ""}</option>`).join("")}</select></label><label>Tipo de vantagem<select name="tipo" data-type>${types.map(type => `<option value="${type}" ${item.tipo === type ? "selected" : ""}>${type}</option>`).join("")}</select></label><label class="full">Título<input required name="titulo" value="${esc(item.titulo)}" placeholder="Ex.: 10% OFF no almoço"></label><label class="full">Descrição<textarea name="descricao" rows="3" placeholder="Explique o benefício em poucas linhas.">${esc(item.descricao)}</textarea></label><label class="full">Imagem da vantagem<input name="imagem_url" value="${esc(item.imagem_url)}" placeholder="Escolha na biblioteca ou envie uma imagem" inputmode="url" data-type="image" data-cms-image="true" data-media-folder="vantagens" data-media-preset="card"><small>Use a biblioteca para escolher, enviar ou recortar uma imagem da campanha.</small></label></div></section><section class="panel advantages-form-section"><header><span>02</span><div><h3>Condições</h3><p>Preencha apenas os campos que ajudam a explicar a oferta.</p></div></header><div class="advantages-form-grid"><label data-coupon-field>Código do cupom<input name="codigo_cupom" value="${esc(item.codigo_cupom)}" placeholder="Ex.: VIVA10"></label><label data-discount-field>Desconto (%)<input type="number" step="0.01" min="0" max="100" name="percentual_desconto" value="${esc(item.percentual_desconto)}"></label><label data-price-field>Preço original<input type="number" step="0.01" min="0" name="preco_original" value="${esc(item.preco_original)}"></label><label data-price-field>Preço promocional<input type="number" step="0.01" min="0" name="preco_promocional" value="${esc(item.preco_promocional)}"></label><label class="full">Regras e condições<textarea name="regras" rows="3" placeholder="Ex.: válido em compras acima de R$ 50.">${esc(item.regras)}</textarea></label></div></section><section class="panel advantages-form-section"><header><span>03</span><div><h3>Publicação</h3><p>Mantenha desmarcado para salvar apenas como rascunho interno.</p></div></header><div class="advantages-form-grid"><label>Início<input required type="datetime-local" name="data_inicio" value="${String(item.data_inicio || "").slice(0, 16)}"></label><label>Fim<input type="datetime-local" name="data_fim" value="${String(item.data_fim || "").slice(0, 16)}"><small>Deixe vazio quando não houver prazo final.</small></label><div class="advantages-checks full"><label><input type="checkbox" name="ativo" ${item.ativo ? "checked" : ""}> Publicar no app</label><label><input type="checkbox" name="exclusivo_viva" ${item.exclusivo_viva ? "checked" : ""}> Exclusiva do Viva</label><label><input type="checkbox" name="destaque" ${item.destaque ? "checked" : ""}> Mostrar em Destaques</label></div><p class="advantages-publish-hint full" data-publish-hint>${item.ativo ? "Atenção: ao salvar com “Publicar no app” marcado, este cupom ficará visível aos usuários na vigência definida." : "Modo seguro: esta vantagem será salva como rascunho privado e não aparecerá publicamente no aplicativo."}</p></div></section><footer class="advantages-form-actions"><button type="button" class="admin-button secondary" data-back>Cancelar</button><button class="admin-button" type="submit" data-submit-advantage>${item.ativo ? "Salvar e publicar vantagem" : "Salvar rascunho"}</button></footer></form><div data-advantage-preview-slot>${previewCardMarkup(item)}</div></div></section>`; }

function readFormDraft(formEl) {
  const data = new FormData(formEl);
  return {
    ...(state.selected || {}),
    estabelecimento_id: String(data.get("estabelecimento_id") || ""),
    tipo: String(data.get("tipo") || "cupom"),
    titulo: String(data.get("titulo") || ""),
    descricao: String(data.get("descricao") || ""),
    imagem_url: String(data.get("imagem_url") || ""),
    preco_original: String(data.get("preco_original") || ""),
    preco_promocional: String(data.get("preco_promocional") || ""),
    percentual_desconto: String(data.get("percentual_desconto") || ""),
    codigo_cupom: String(data.get("codigo_cupom") || ""),
    regras: String(data.get("regras") || ""),
    data_inicio: String(data.get("data_inicio") || ""),
    data_fim: String(data.get("data_fim") || ""),
    ativo: data.get("ativo") === "on",
    exclusivo_viva: data.get("exclusivo_viva") === "on",
    destaque: data.get("destaque") === "on"
  };
}

function render() { if (app) { app.innerHTML = state.creating || state.selected ? form(state.creating ? blank(state.draftSeed || {}) : state.selected) : dashboard(); bind(); } }
function syncConditionalFields() { const type = app.querySelector("[data-type]")?.value, coupon = app.querySelector("[data-coupon-field]"), discount = app.querySelector("[data-discount-field]"); coupon?.classList.toggle("is-muted", !["cupom", "desconto", "promocao"].includes(type)); discount?.classList.toggle("is-muted", !["desconto", "cupom", "promocao"].includes(type)); app.querySelectorAll("[data-price-field]").forEach(field => field.classList.toggle("is-muted", !["produto", "promocao", "desconto"].includes(type))); }

function applyTemplate(templateKey) {
  const tpl = ADVANTAGE_DRAFT_TEMPLATES.find(item => item.key === templateKey);
  if (!tpl) return;
  const currentForm = app.querySelector("#advantage-form");
  const preservedCompany = currentForm ? String(new FormData(currentForm).get("estabelecimento_id") || "") : "";
  if (!state.creating && !state.selected && !canLeave()) return;
  state.selected = null;
  state.creating = true;
  state.draftSeed = { ...tpl.values, estabelecimento_id: preservedCompany, ativo: false };
  state.message = `Modelo “${tpl.label}” aplicado em modo rascunho. Escolha a empresa parceira e revise antes de salvar.`;
  dirty = true;
  render();
}

function syncLivePreview() {
  const advForm = app?.querySelector("#advantage-form");
  if (!advForm) return;
  const snapshot = readFormDraft(advForm);
  const slot = app.querySelector("[data-advantage-preview-slot]");
  if (slot) slot.innerHTML = previewCardMarkup(snapshot);
  const hint = app.querySelector("[data-publish-hint]");
  if (hint) {
    hint.textContent = snapshot.ativo
      ? "Atenção: ao salvar com “Publicar no app” marcado, este cupom ficará visível aos usuários na vigência definida."
      : "Modo seguro: esta vantagem será salva como rascunho privado e não aparecerá publicamente no aplicativo.";
  }
  const submitBtn = app.querySelector("[data-submit-advantage]");
  if (submitBtn) submitBtn.textContent = snapshot.ativo ? "Salvar e publicar vantagem" : "Salvar rascunho";
}

function bind() {
  app.querySelectorAll("[data-new]").forEach(button => button.onclick = () => { if (!canLeave()) return; state.selected = null; state.draftSeed = null; state.creating = true; state.message = ""; render(); });
  app.querySelectorAll("[data-back]").forEach(button => button.onclick = () => { if (!canLeave()) return; state.selected = null; state.draftSeed = null; state.creating = false; state.message = ""; render(); });
  app.querySelectorAll("[data-select]").forEach(element => element.onclick = () => { if (!canLeave()) return; state.selected = state.items.find(item => item.id === element.dataset.select); state.draftSeed = null; state.creating = false; state.message = ""; render(); });
  app.querySelectorAll("[data-template]").forEach(button => button.addEventListener("click", () => applyTemplate(button.dataset.template)));
  app.querySelector("[data-search]")?.addEventListener("input", event => { state.search = event.target.value; render(); });
  app.querySelector("[data-status]")?.addEventListener("change", event => { state.status = event.target.value; render(); });
  app.querySelector("[data-type]")?.addEventListener("change", syncConditionalFields);
  syncConditionalFields();
  app.querySelector("[data-delete]")?.addEventListener("click", async () => { if (state.selected && confirm("Excluir esta vantagem?")) { dirty = false; await excluirVantagem(state.selected.id); state.selected = null; state.message = "Vantagem excluída."; await load(); } });
  const advForm = app.querySelector("#advantage-form");
  advForm?.addEventListener("input", () => { dirty = true; syncLivePreview(); });
  advForm?.addEventListener("change", () => { dirty = true; syncLivePreview(); });
  advForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget), start = value(data, "data_inicio"), end = value(data, "data_fim");
    if (end && end < start) { notify("A data final não pode ser anterior à inicial.", "error"); return; }
    const original = Number(data.get("preco_original") || 0), promotional = Number(data.get("preco_promocional") || 0);
    if (original && promotional && promotional > original) { notify("O preço promocional não pode ser maior que o original.", "error"); return; }
    const wantsPublish = data.get("ativo") === "on";
    const wasPublished = Boolean(state.selected?.ativo);
    if (wantsPublish && !wasPublished && !confirm("Publicar esta vantagem agora no aplicativo Viva Urânia? Para apenas deixar pronta sem exibir ao público, cancele e desmarque “Publicar no app”.")) return;
    try {
      const { estabelecimento, ...selectedData } = state.selected || {};
      await salvarVantagem({
        ...selectedData,
        id: state.selected?.id,
        estabelecimento_id: value(data, "estabelecimento_id"),
        tipo: value(data, "tipo"),
        titulo: value(data, "titulo"),
        descricao: value(data, "descricao"),
        imagem_url: value(data, "imagem_url"),
        preco_original: value(data, "preco_original") ? original : null,
        preco_promocional: value(data, "preco_promocional") ? promotional : null,
        percentual_desconto: value(data, "percentual_desconto") ? Number(data.get("percentual_desconto")) : null,
        codigo_cupom: value(data, "codigo_cupom"),
        regras: value(data, "regras"),
        data_inicio: new Date(start).toISOString(),
        data_fim: end ? new Date(end).toISOString() : null,
        ativo: wantsPublish,
        exclusivo_viva: data.get("exclusivo_viva") === "on",
        destaque: data.get("destaque") === "on"
      });
      dirty = false;
      state.creating = false;
      state.draftSeed = null;
      state.message = wantsPublish ? "Vantagem publicada com sucesso." : "Rascunho de vantagem salvo com sucesso (não publicado no app).";
      await load();
    } catch (error) {
      state.message = `Não foi possível salvar: ${error.message || "verifique os campos e tente novamente."}`;
      render();
    }
  });
}
export async function mount(container, context = {}) { app = container; moduleContext = context; dirty = false; window.addEventListener("beforeunload", onBeforeUnload); context.setTitle?.("Viva Vantagens", "Cupons, ofertas e benefícios dos parceiros no aplicativo."); context.setPrimaryAction?.("Nova vantagem", () => { if (!canLeave()) return; state.selected = null; state.draftSeed = null; state.creating = true; state.message = ""; render(); }); ensureStyle(); await load(); }
export function unmount() { window.removeEventListener("beforeunload", onBeforeUnload); dirty = false; moduleContext.setPrimaryAction?.(null); moduleStyle?.remove(); moduleStyle = null; moduleContext = {}; app = null; }
