import { excluirVantagem, listarEmpresasParaVantagens, listarVantagensAdmin, salvarVantagem } from "../assets/js/services/vantagensService.js";
import { eventDateInput, eventDateToIso } from "../assets/js/eventDateTime.js";
import "./media-upload.js";

let app, moduleStyle, moduleContext = {};
const state = { items: [], companies: [], selected: null, search: "", status: "todos", dirty: false, saving: false };
const types = { cupom: "Cupom", desconto: "Desconto", produto: "Produto", promocao: "Promoção", acao: "Ação", brinde: "Brinde", beneficio: "Benefício" };
const statuses = { ativa: "Ativa", agendada: "Agendada", rascunho: "Rascunho", encerrada: "Encerrada" };
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const value = (data, name) => String(data.get(name) || "").trim() || null;
const dates = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const formatDate = date => date ? dates.format(new Date(date)) : "Sem prazo";
// datetime-local displays minutes. Preserve the original seconds on untouched fields.
const savedDate = (input, original) => original && input === eventDateInput(original) ? original : eventDateToIso(input);
const searchKey = term => term.trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
const notify = (message, type = "success") => moduleContext.toast?.(message, type);

function statusOf(item) {
  const now = Date.now();
  if (!item.ativo) return "rascunho";
  if (item.data_fim && new Date(item.data_fim).getTime() < now) return "encerrada";
  if (item.data_inicio && new Date(item.data_inicio).getTime() > now) return "agendada";
  return "ativa";
}

function row(item) {
  const status = statusOf(item);
  const company = item.estabelecimento?.nome || "Empresa removida";
  const type = types[item.tipo] || item.tipo;
  return `<tr data-select="${esc(item.id)}" data-state="${status}" data-key="${esc(searchKey(`${item.titulo} ${type} ${company}`))}">
    <td><div class="advantages-name">
      ${item.imagem_url ? `<img src="${esc(item.imagem_url)}" alt="" loading="lazy">` : ""}
      <div><strong>${esc(item.titulo)}</strong>
      <small>${item.exclusivo_viva ? "Exclusiva do Viva" : "Benefício público"}${item.destaque ? " · Destaque" : ""}</small></div>
    </div></td>
    <td>${esc(company)}</td>
    <td>${esc(type)}</td>
    <td><small>${formatDate(item.data_inicio)}${item.data_fim ? `<br>até ${formatDate(item.data_fim)}` : ""}</small></td>
    <td><span class="status-pill ${status}">${statuses[status]}</span></td>
    <td><button type="button" class="admin-button secondary" aria-label="Editar ${esc(item.titulo)}">Editar</button></td>
  </tr>`;
}

function applyFilters() {
  const needle = searchKey(state.search);
  const table = app.querySelector(".advantages-table");
  let count = 0;
  for (const row of table.tBodies[0].rows) {
    row.hidden = (state.status !== "todos" && row.dataset.state !== state.status) || !row.dataset.key.includes(needle);
    if (!row.hidden) count++;
  }
  table.hidden = !count;
  app.querySelector("[data-count]").textContent = `${count} de ${state.items.length} ${state.items.length === 1 ? "vantagem" : "vantagens"}`;
  app.querySelector(".advantages-empty").hidden = count > 0;
}

function dashboard() {
  state.selected = null;
  state.dirty = false;
  moduleContext.setTitle?.("Viva Vantagens", "Cupons, ofertas e benefícios dos parceiros no aplicativo.");
  moduleContext.setPrimaryAction?.("Nova vantagem", () => openEditor({ tipo: "cupom", data_inicio: new Date().toISOString() }));
  const active = state.items.filter(item => statusOf(item) === "ativa").length;
  const scheduled = state.items.filter(item => statusOf(item) === "agendada").length;
  const highlighted = state.items.filter(item => item.destaque && statusOf(item) !== "encerrada").length;

  app.innerHTML = `<section class="panel advantages-list-panel" aria-label="Vantagens cadastradas">
    <dl class="advantages-summary">
      <div><dt>Total</dt><dd>${state.items.length}</dd></div>
      <div><dt>Ativas</dt><dd>${active}</dd></div>
      <div><dt>Agendadas</dt><dd>${scheduled}</dd></div>
      <div><dt>Em destaque</dt><dd>${highlighted}</dd></div>
    </dl>
    <div class="advantages-toolbar">
      <label>Buscar<input type="search" data-search value="${esc(state.search)}" placeholder="Título, empresa ou tipo"></label>
      <label>Status<select data-status>
        <option value="todos">Todos os status</option>
        <option value="ativa">Ativas</option><option value="agendada">Agendadas</option>
        <option value="rascunho">Rascunhos</option><option value="encerrada">Encerradas</option>
      </select></label>
      <span data-count role="status"></span>
    </div>
    <div class="table-wrap"><table class="advantages-table" aria-label="Vantagens">
      <thead><tr><th>Vantagem</th><th>Empresa</th><th>Tipo</th><th>Vigência</th><th>Status</th><th>Ação</th></tr></thead>
      <tbody>${state.items.map(row).join("")}</tbody>
    </table></div>
    <div class="advantages-empty empty-state" hidden>
      ${state.items.length ? 'Nenhuma vantagem corresponde aos filtros. <button type="button" class="admin-button secondary" data-clear>Limpar filtros</button>' : 'Nenhuma vantagem cadastrada. Use “Nova vantagem” para adicionar a primeira.'}
    </div>
  </section>`;

  const search = app.querySelector("[data-search]");
  const status = app.querySelector("[data-status]");
  status.value = state.status;
  search.addEventListener("input", () => { state.search = search.value; applyFilters(); });
  status.addEventListener("change", () => { state.status = status.value; applyFilters(); });
  app.querySelector("[data-clear]")?.addEventListener("click", () => {
    state.search = search.value = "";
    state.status = status.value = "todos";
    applyFilters();
    search.focus();
  });
  app.querySelector("tbody").addEventListener("click", event => {
    const row = event.target.closest("[data-select]");
    if (row) openEditor(state.items.find(item => String(item.id) === row.dataset.select));
  });
  applyFilters();
}

function openEditor(item) {
  state.selected = item;
  moduleContext.setTitle?.(item.id ? "Editar vantagem" : "Nova vantagem", "Informe o benefício, as condições e o período da oferta.");
  moduleContext.setPrimaryAction?.(null);
  app.innerHTML = `<form id="advantage-form" class="panel advantages-form">
    <section>
      <h2>Benefício</h2>
      <div class="advantages-form-grid">
        <label>Empresa parceira<select required name="estabelecimento_id">
          <option value="">Selecione uma empresa publicada</option>
          ${state.companies.filter(company => company.status === "publicado").map(company =>
            `<option value="${esc(company.id)}" ${company.id === item.estabelecimento_id ? "selected" : ""}>${esc(company.nome)}${company.recomendado ? " · Parceiro" : ""}</option>`).join("")}
        </select></label>
        <label>Tipo de vantagem<select name="tipo" data-type>
          ${Object.entries(types).map(([key, label]) => `<option value="${key}" ${item.tipo === key ? "selected" : ""}>${label}</option>`).join("")}
        </select></label>
        <label class="full">Título<input required name="titulo" value="${esc(item.titulo)}" placeholder="Ex. 10% de desconto no almoço"></label>
        <label class="full">Descrição<textarea name="descricao" rows="3" placeholder="Explique o benefício em poucas linhas.">${esc(item.descricao)}</textarea></label>
        <div class="full cms-field">
          <label for="advantage-image">Imagem da vantagem</label>
          <input id="advantage-image" name="imagem_url" value="${esc(item.imagem_url)}" placeholder="Escolha na biblioteca ou envie uma imagem" inputmode="url" data-type="image" data-cms-image="true" data-media-folder="vantagens" data-media-preset="card">
        </div>
      </div>
    </section>
    <section>
      <h2>Condições</h2>
      <p>Preencha apenas os campos que ajudam a explicar a oferta.</p>
      <div class="advantages-form-grid">
        <label data-coupon-field>Código do cupom<input name="codigo_cupom" value="${esc(item.codigo_cupom)}" placeholder="Ex. VIVA10"></label>
        <label data-discount-field>Desconto (%)<input type="number" step="0.01" min="0" max="100" name="percentual_desconto" value="${esc(item.percentual_desconto)}"></label>
        <label data-price-field>Preço original<input type="number" step="0.01" min="0" name="preco_original" value="${esc(item.preco_original)}"></label>
        <label data-price-field>Preço promocional<input type="number" step="0.01" min="0" name="preco_promocional" value="${esc(item.preco_promocional)}"></label>
        <label class="full">Regras e condições<textarea name="regras" rows="3" placeholder="Ex. Válido em compras acima de R$ 50.">${esc(item.regras)}</textarea></label>
      </div>
    </section>
    <section>
      <h2>Publicação</h2>
      <p>Defina o período da oferta no horário de Brasília.</p>
      <div class="advantages-form-grid">
        <label>Início<input required type="datetime-local" name="data_inicio" value="${eventDateInput(item.data_inicio)}"></label>
        <label>Fim<input type="datetime-local" name="data_fim" value="${eventDateInput(item.data_fim)}"><small>Deixe vazio quando não houver prazo final.</small></label>
        <div class="advantages-checks full">
          <label><input type="checkbox" name="ativo" ${item.ativo ? "checked" : ""}> Publicar no app</label>
          <label><input type="checkbox" name="exclusivo_viva" ${item.exclusivo_viva ? "checked" : ""}> Exclusiva do Viva</label>
          <label><input type="checkbox" name="destaque" ${item.destaque ? "checked" : ""}> Mostrar em Destaques</label>
        </div>
      </div>
    </section>
    ${item.id ? '<button type="button" class="admin-button secondary danger" data-delete>Excluir vantagem</button>' : ""}
    <footer class="advantages-form-actions">
      <button type="button" class="admin-button secondary" data-back>Cancelar</button>
      <button class="admin-button" type="submit">Salvar vantagem</button>
    </footer>
  </form>`;
  const form = app.querySelector("#advantage-form");
  form.addEventListener("input", () => { state.dirty = true; });
  form.querySelector("[data-type]").addEventListener("change", syncConditionalFields);
  syncConditionalFields();
  form.querySelector("[data-back]").addEventListener("click", () => {
    if (canLeave()) {
      dashboard();
      app.querySelector("[data-search]").focus();
    }
  });
  form.querySelector("[data-delete]")?.addEventListener("click", async () => {
    if (state.saving || !confirm("Excluir esta vantagem?")) return;
    state.saving = true;
    try {
      await excluirVantagem(item.id);
      state.items = state.items.filter(row => row.id !== item.id);
      dashboard();
      notify("Vantagem excluída.");
    } catch {
      notify("Não foi possível excluir a vantagem. Tente novamente.", "error");
    } finally {
      state.saving = false;
    }
  });
  form.addEventListener("submit", save);
  form.elements.estabelecimento_id.focus();
}

function syncConditionalFields() {
  const type = app.querySelector("[data-type]").value;
  app.querySelector("[data-coupon-field]").classList.toggle("is-muted", !["cupom", "desconto", "promocao"].includes(type));
  app.querySelector("[data-discount-field]").classList.toggle("is-muted", !["desconto", "cupom", "promocao"].includes(type));
  app.querySelectorAll("[data-price-field]").forEach(field => field.classList.toggle("is-muted", !["produto", "promocao", "desconto"].includes(type)));
}

async function save(event) {
  event.preventDefault();
  if (state.saving) return;
  const form = event.currentTarget;
  const data = new FormData(form);
  const start = value(data, "data_inicio");
  const end = value(data, "data_fim");
  if (end && end < start) {
    notify("A data final não pode ser anterior à inicial.", "error");
    form.elements.data_fim.focus();
    return;
  }
  const original = Number(data.get("preco_original") || 0);
  const promotional = Number(data.get("preco_promocional") || 0);
  if (original && promotional && promotional > original) {
    notify("O preço promocional não pode ser maior que o original.", "error");
    form.elements.preco_promocional.focus();
    return;
  }
  const button = form.querySelector("button[type=submit]");
  state.saving = true;
  form.inert = true;
  button.textContent = "Salvando…";
  try {
    const { estabelecimento, ...selectedData } = state.selected;
    const saved = await salvarVantagem({
      ...selectedData,
      estabelecimento_id: value(data, "estabelecimento_id"), tipo: value(data, "tipo"),
      titulo: value(data, "titulo"), descricao: value(data, "descricao"), imagem_url: value(data, "imagem_url"),
      preco_original: value(data, "preco_original") ? original : null,
      preco_promocional: value(data, "preco_promocional") ? promotional : null,
      percentual_desconto: value(data, "percentual_desconto") ? Number(data.get("percentual_desconto")) : null,
      codigo_cupom: value(data, "codigo_cupom"), regras: value(data, "regras"),
      data_inicio: savedDate(start, selectedData.data_inicio),
      data_fim: savedDate(end, selectedData.data_fim),
      ativo: data.get("ativo") === "on", exclusivo_viva: data.get("exclusivo_viva") === "on", destaque: data.get("destaque") === "on"
    });
    const company = state.companies.find(item => item.id === saved.estabelecimento_id);
    state.items = [{ ...saved, estabelecimento: company }, ...state.items.filter(item => item.id !== saved.id)];
    dashboard();
    notify("Vantagem salva com sucesso.");
    app.querySelector("[data-search]").focus();
  } catch {
    notify("Não foi possível salvar a vantagem. Confira os campos e tente novamente.", "error");
  } finally {
    form.inert = false;
    state.saving = false;
    button.textContent = "Salvar vantagem";
  }
}

export function canLeave() {
  if (state.saving) {
    notify("Aguarde a conclusão da operação para sair.");
    return false;
  }
  return !state.dirty || confirm("Há alterações não salvas nesta vantagem. Descartar e sair?");
}

function beforeUnload(event) {
  if (state.dirty || state.saving) {
    event.preventDefault();
    event.returnValue = true;
  }
}

export async function mount(container, context = {}) {
  app = container;
  moduleContext = context;
  moduleStyle = document.createElement("link");
  moduleStyle.rel = "stylesheet";
  moduleStyle.href = "/admin/vantagens.css";
  document.head.append(moduleStyle);
  [state.items, state.companies] = await Promise.all([listarVantagensAdmin(), listarEmpresasParaVantagens()]);
  window.addEventListener("beforeunload", beforeUnload);
  dashboard();
}

export function unmount() {
  window.removeEventListener("beforeunload", beforeUnload);
  state.selected = null;
  state.dirty = false;
  moduleContext.setPrimaryAction?.(null);
  moduleStyle?.remove();
  moduleStyle = null;
  moduleContext = {};
  app = null;
}
