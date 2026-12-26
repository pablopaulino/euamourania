import { adminApiFetch } from "./data-cache.js";
import { exigirPermissao, permissoesPorFuncao, rotulosFuncoes, temPermissao } from "./auth.js";
import { getSupabase } from "../assets/js/services/supabaseClient.js";

const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
const roles = Object.keys(rotulosFuncoes);

const EXTRA_MODULES = [
  ["insights", "Audiência & Saúde SEO", ["acessar", "ler"]],
  ["noticias", "Notícias", ["acessar", "ler", "criar", "editar", "publicar", "excluir"]],
  ["categorias", "Categorias", ["acessar", "ler", "criar", "editar", "excluir"]],
  ["eventos", "Agenda & Eventos", ["acessar", "ler", "criar", "editar", "excluir"]],
  ["guia_comercial", "Guia Comercial, Vantagens & Assinaturas Viva", ["acessar", "ler", "criar", "editar", "excluir"]],
  ["turismo", "Turismo", ["acessar", "ler", "criar", "editar", "excluir"]],
  ["servicos_viva", "Serviços Viva (Telefones, Motoristas, Iniciativas, Natal)", ["acessar", "ler", "criar", "editar", "excluir"]],
  ["achados_perdidos", "Achados e Perdidos", ["acessar", "ler", "moderar"]],
  ["publicidade", "Publicidade", ["acessar", "ler", "criar", "editar", "excluir"]],
  ["melhores", "Melhores de Urânia", ["acessar", "ler", "criar", "editar", "excluir", "importar_app", "publicar_app"]],
  ["comunicacao", "Comunicação & Newsletters", ["acessar", "ler", "criar", "editar", "enviar", "excluir"]],
  ["assinantes", "Base de Assinantes (LGPD)", ["gerenciar"]],
  ["notificacoes", "Notificações Push do App", ["acessar", "ler", "criar", "enviar", "excluir"]],
  ["submissoes", "Submissões Públicas", ["acessar", "ler", "editar"]],
  ["colaboradores", "Colaborações Voluntárias", ["acessar", "ler", "criar", "editar"]],
  ["links", "Vitrine de Links", ["acessar", "ler", "criar", "editar", "excluir"]],
  ["configuracoes", "Configurações Globais", ["acessar", "ler", "editar"]],
  ["importacao", "Importar Guia JSON", ["acessar"]]
];

let root = document;
let app = null;
let shellContainer = null;
let moduleContext = {};
let access = null;
let state = { users: [], permissions: [] };
let dirty = false;
let cleanupHandlers = [];
let toastTimers = [];
let mounted = false;
let runId = 0;

const $ = selector => root.querySelector(selector);
const $$ = selector => Array.from(root.querySelectorAll(selector));
const fmt = value => value ? new Date(value).toLocaleString("pt-BR") : "—";

function addCleanup(handler) {
  cleanupHandlers.push(handler);
}

function addListener(target, event, handler, options) {
  target?.addEventListener(event, handler, options);
  addCleanup(() => target?.removeEventListener(event, handler, options));
}

function ensureModuleStyles() {
  if (document.getElementById("admin-users-extra-styles")) return;
  const style = document.createElement("style");
  style.id = "admin-users-extra-styles";
  style.textContent = `
    .users-module-head{margin-bottom:1.1rem}
    .users-module-head h2{margin:0 0 .25rem}
    .users-module-head p{margin:0;color:var(--admin-text-secondary,#5b6b73)}
    .users-extra-details{grid-column:1/-1;border:1px solid var(--admin-border,#dde5e9);border-radius:12px;padding:.85rem 1rem;background:#f9fbfc}
    .users-extra-details summary{cursor:pointer;font-weight:700}
    .users-extra-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:.75rem;margin-top:.85rem}
    .users-extra-card{background:#fff;border:1px solid var(--admin-border,#dde5e9);border-radius:10px;padding:.65rem .8rem}
    .users-extra-card strong{display:block;font-size:.83rem;margin-bottom:.4rem}
    .users-extra-actions{display:flex;flex-wrap:wrap;gap:.35rem .65rem}
    .users-extra-actions label{display:inline-flex;align-items:center;gap:.3rem;font-size:.78rem;cursor:pointer}
    .users-extra-badge{display:inline-block;margin-left:.35rem;padding:.1rem .45rem;border-radius:999px;background:#e8f4f8;color:#0b5d7a;font-size:.7rem;font-weight:700}
  `;
  document.head.append(style);
  addCleanup(() => style.remove());
}

function resetState() {
  state = { users: [], permissions: [] };
  dirty = false;
  toastTimers.forEach(timer => clearTimeout(timer));
  toastTimers = [];
}

function toast(message, type = "success") {
  if (typeof moduleContext.toast === "function") {
    moduleContext.toast(message, type);
    return;
  }
  const stack = document.getElementById("toasts");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.append(el);
  const timer = setTimeout(() => el.remove(), 3800);
  toastTimers.push(timer);
}

function getDb() {
  return moduleContext.db || getSupabase();
}

async function api(method = "GET", body) {
  const { data: { session } } = await getDb().auth.getSession();
  if (!session?.access_token) throw new Error("Sessão administrativa expirada.");
  const response = await adminApiFetch("/api/admin-users", {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir a operação.");
  return data;
}

function roleOptions(selected) {
  return roles.map(role => `<option value="${role}" ${role === selected ? "selected" : ""}>${esc(rotulosFuncoes[role])}</option>`).join("");
}

function roleSummary(role) {
  if (role === "super_admin") return "Acesso total a todos os módulos e usuários.";
  const dbRows = state.permissions.filter(permission => permission.funcao === role);
  const pairs = dbRows.length
    ? dbRows.map(p => [p.modulo, p.acao])
    : (permissoesPorFuncao[role] || []).map(entry => entry.split(":"));
  const byModule = {};
  pairs.forEach(([mod, act]) => (byModule[mod] ??= []).push(act));
  return Object.entries(byModule).map(([module, actions]) => `${module.replaceAll("_", " ")}: ${actions.join(", ")}`).join(" · ") || "Sem permissões configuradas.";
}

function countExtras(extras) {
  if (!extras || typeof extras !== "object") return 0;
  return Object.values(extras).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
}

function renderShell(container) {
  container.classList.add("users-admin-module");
  container.innerHTML = `<div class="users-content"><div class="users-module-head"><h2>Equipe e permissões</h2><p>Crie contas individuais, revise os papéis e conceda permissões extras pontuais quando necessário.</p></div><div id="users-app"><div class="skeleton"></div></div></div>`;
}

function render() {
  dirty = false;
  app.innerHTML = `<section class="admin-card"><div class="cms-toolbar-v2"><input id="user-search" type="search" placeholder="Pesquisar nome ou e-mail…"><select id="role-filter"><option value="">Todas as funções</option>${roleOptions("")}</select><select id="status-filter"><option value="">Todos os status</option><option value="ativo">Ativos</option><option value="inativo">Inativos</option></select></div><div class="table-wrap"><table class="cms-table"><thead><tr><th>Usuário</th><th>Função</th><th>Status</th><th>Último login</th><th>Criação</th><th>Ações</th></tr></thead><tbody id="user-rows">${state.users.map(user => {
    const extraTotal = countExtras(user.permissoes_extra);
    return `<tr data-search="${esc(`${user.nome || ""} ${user.email || ""}`.toLowerCase())}" data-role="${esc(user.funcao)}" data-status="${user.ativo ? "ativo" : "inativo"}"><td class="cms-title-cell"><strong>${esc(user.nome || "Sem nome")}</strong><small>${esc(user.email)}${user.id === access.user.id ? " · você" : ""}</small></td><td><span class="status-pill ativo">${esc(rotulosFuncoes[user.funcao] || user.funcao)}</span>${extraTotal ? `<span class="users-extra-badge" title="Permissões extras individuais">+${extraTotal} extra</span>` : ""}</td><td><span class="status-pill ${user.ativo ? "ativo" : "inativo"}">${user.ativo ? "ativo" : "inativo"}</span></td><td>${fmt(user.ultimo_login)}</td><td>${fmt(user.auth_criado_em || user.criado_em)}</td><td><div class="cms-actions"><button data-edit-user="${esc(user.id)}">Editar</button><button data-toggle-user="${esc(user.id)}" ${user.id === access.user.id ? "disabled" : ""}>${user.ativo ? "Desativar" : "Ativar"}</button><button class="danger" data-delete-user="${esc(user.id)}" ${user.id === access.user.id ? "disabled" : ""}>Excluir</button></div></td></tr>`;
  }).join("") || '<tr><td colspan="6">Nenhum usuário.</td></tr>'}</tbody></table></div></section><section class="admin-card"><h3>Permissões padrão por função</h3><div class="dashboard-grid">${roles.map(role => `<article class="metric-card"><span>${esc(rotulosFuncoes[role])}</span><small>${esc(roleSummary(role))}</small></article>`).join("")}</div></section>`;
  const filter = () => {
    const q = $("#user-search").value.toLowerCase();
    const role = $("#role-filter").value;
    const status = $("#status-filter").value;
    $$("#user-rows tr[data-search]").forEach(row => {
      row.hidden = !(row.dataset.search.includes(q) && (!role || row.dataset.role === role) && (!status || row.dataset.status === status));
    });
  };
  ["user-search", "role-filter", "status-filter"].forEach(id => addListener($("#" + id), "input", filter));
}

function extraPermissionsHtml(extras = {}) {
  const hasAny = countExtras(extras) > 0;
  return `<details class="users-extra-details" ${hasAny ? "open" : ""}>
    <summary>Permissões extras individuais (opcional)</summary>
    <small>Concede ações pontuais além do papel principal sem precisar promover o usuário a Administrador ou Super Admin.</small>
    <div class="users-extra-grid">
      ${EXTRA_MODULES.map(([mod, label, actions]) => {
        const selected = new Set(Array.isArray(extras?.[mod]) ? extras[mod] : []);
        return `<div class="users-extra-card">
          <strong>${esc(label)}</strong>
          <div class="users-extra-actions">
            ${actions.map(act => `<label><input type="checkbox" data-extra-perm="${esc(mod)}:${esc(act)}" ${selected.has(act) ? "checked" : ""}><span>${esc(act)}</span></label>`).join("")}
          </div>
        </div>`;
      }).join("")}
    </div>
  </details>`;
}

function collectExtras(formEl) {
  const out = {};
  formEl.querySelectorAll("input[data-extra-perm]:checked").forEach(input => {
    const [mod, act] = String(input.dataset.extraPerm || "").split(":");
    if (mod && act) (out[mod] ??= []).push(act);
  });
  return out;
}

function form(user = null) {
  const editing = Boolean(user);
  dirty = false;
  app.innerHTML = `<section class="admin-card"><h3>${editing ? "Editar usuário" : "Novo usuário"}</h3><form id="user-form" class="cms-form"><div class="cms-field"><label>Nome *</label><input name="nome" required value="${esc(user?.nome || "")}"></div><div class="cms-field"><label>E-mail *</label><input name="email" type="email" required value="${esc(user?.email || "")}"></div><div class="cms-field"><label>${editing ? "Nova senha (opcional)" : "Senha temporária *"}</label><input name="password" type="password" minlength="8" ${editing ? "" : "required"} autocomplete="new-password"><small>Mínimo de 8 caracteres. A senha nunca é exibida novamente.</small></div><div class="cms-field"><label>Função *</label><select name="funcao" required>${roleOptions(user?.funcao || "visualizador")}</select></div><label class="ads-checkbox"><input name="ativo" type="checkbox" ${user?.ativo !== false ? "checked" : ""}> Usuário ativo</label><div class="cms-field full"><strong id="permission-preview"></strong><p id="permission-description"></p></div>${extraPermissionsHtml(user?.permissoes_extra)}<div class="cms-sticky-actions"><button type="button" class="admin-button secondary" id="cancel-user">Cancelar</button><button class="admin-button">Salvar usuário</button></div></form></section>`;
  const f = $("#user-form");
  const preview = () => {
    const role = f.elements.funcao.value;
    $("#permission-preview").textContent = rotulosFuncoes[role];
    $("#permission-description").textContent = roleSummary(role);
    const details = f.querySelector(".users-extra-details");
    if (details) details.hidden = role === "super_admin";
  };
  addListener(f, "input", () => { dirty = true; });
  addListener(f, "change", () => { dirty = true; });
  addListener(f.elements.funcao, "change", preview);
  addListener($("#cancel-user"), "click", () => {
    if (!canLeave()) return;
    dirty = false;
    render();
  });
  addListener(f, "submit", async event => {
    event.preventDefault();
    const button = event.submitter;
    const fd = new FormData(f);
    const funcao = fd.get("funcao");
    const payload = {
      id: user?.id,
      nome: fd.get("nome"),
      email: fd.get("email"),
      password: fd.get("password") || undefined,
      funcao,
      ativo: fd.get("ativo") === "on",
      permissoes_extra: funcao === "super_admin" ? {} : collectExtras(f)
    };
    button.disabled = true;
    button.textContent = "Salvando…";
    try {
      await api(editing ? "PATCH" : "POST", payload);
      dirty = false;
      toast(editing ? "Usuário atualizado." : "Usuário criado.");
      await load();
    } catch (error) {
      toast(error.message, "error");
      button.disabled = false;
      button.textContent = "Salvar usuário";
    }
  });
  preview();
}

async function load() {
  const requestRun = runId;
  app.innerHTML = '<div class="admin-card"><div class="skeleton"></div><div class="skeleton"></div></div>';
  try {
    state = await api();
    if (!mounted || requestRun !== runId) return;
    render();
  } catch (error) {
    if (!mounted || requestRun !== runId) return;
    app.innerHTML = `<div class="empty-state"><strong>Não foi possível carregar usuários</strong>${esc(error.message)}<br><small>Confirme a variável SUPABASE_SERVICE_ROLE_KEY na Vercel.</small></div>`;
  }
}

async function handleUsersClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.editUser) {
    form(state.users.find(user => user.id === button.dataset.editUser));
  }
  if (button.dataset.toggleUser) {
    const user = state.users.find(item => item.id === button.dataset.toggleUser);
    if (!user) return;
    try {
      await api("PATCH", { id: user.id, nome: user.nome, email: user.email, funcao: user.funcao, ativo: !user.ativo });
      toast(user.ativo ? "Usuário desativado." : "Usuário ativado.");
      await load();
    } catch (error) {
      toast(error.message, "error");
    }
  }
  if (button.dataset.deleteUser && confirm("Excluir este usuário e seu acesso ao CMS?")) {
    try {
      await api("DELETE", { id: button.dataset.deleteUser });
      toast("Usuário excluído.");
      await load();
    } catch (error) {
      toast(error.message, "error");
    }
  }
}

export function canLeave() {
  if (dirty && !confirm("Existem alterações não salvas neste usuário. Deseja sair mesmo assim?")) return false;
  dirty = false;
  return true;
}

async function initModule(context = {}) {
  moduleContext = context;
  access = context.access || await exigirPermissao("usuarios", "acessar");
  if (!access) return;
  if (!temPermissao(access.admin, "usuarios", "acessar")) {
    throw new Error("Usuário sem permissão para acessar Usuários administrativos.");
  }
  mounted = true;
  runId += 1;
  moduleContext.setTitle?.("Usuários administrativos", "Equipe, papéis e permissões de acesso ao CMS.");
  moduleContext.setPrimaryAction?.("Novo usuário", () => {
    if (canLeave()) form();
  });
  document.title = "Usuários administrativos | Eu Amo Urânia";
  const adminUser = document.getElementById("admin-user");
  if (adminUser) adminUser.textContent = access.admin?.nome || access.user?.email || "";
  addListener(app, "click", handleUsersClick);
  addListener(window, "beforeunload", event => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  await load();
}

export async function mount(container, context = {}) {
  unmount();
  shellContainer = container;
  root = container;
  ensureModuleStyles();
  renderShell(container);
  app = $("#users-app");
  await initModule(context);
}

export function unmount() {
  moduleContext.setPrimaryAction?.(null);
  mounted = false;
  cleanupHandlers.splice(0).forEach(handler => {
    try { handler(); } catch (error) { console.warn("Falha ao desmontar Usuários:", error); }
  });
  resetState();
  if (shellContainer) {
    shellContainer.classList.remove("users-admin-module");
    shellContainer.innerHTML = "";
  }
  shellContainer = null;
  moduleContext = {};
  access = null;
  app = null;
  root = document;
}
