import { addPublicationFields, publicationIso } from "./news-publication-fields.js";
import { enhanceNewsForm } from "./news-editor-polish.js";
import { decorateNewsForm, sendForApproval } from "./editorial-audience.js";
import { getSupabase } from "../assets/js/services/supabaseClient.js";
import { gerarSlug } from "../assets/js/utils.js";
import { obterInsights } from "../assets/js/services/analyticsService.js";
import { obterAcessoAtual } from "./auth.js";
import { adminPathForView } from "./admin-routes.js";

const app=document.getElementById("app-content"),db=getSupabase();
const viewHints={dashboard:"Acompanhe indicadores, alertas e atividades recentes antes de editar o portal.",noticias:"Crie, revise, destaque e publique notícias com segurança editorial.",categorias:"Organize categorias por tipo e mantenha a navegação do portal consistente.",configuracoes_site:"Atualize identidade, contatos, SEO e informações globais exibidas no site.",insights:"Acompanhe audiência, cliques e conteúdos com melhor desempenho."};
const esc=(v="")=>String(v??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
const date=v=>v?new Date(v).toLocaleDateString("pt-BR"):"—";
const dateTime=v=>v?new Date(v).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"—";
const fmtNumber=value=>Number(value||0).toLocaleString("pt-BR");
const validSiteReference=value=>{const text=String(value||"").trim();if(!text)return true;if(/^javascript:/i.test(text))return false;if(/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|\.{1,2}\/|#)/i.test(text))return true;return /^[\w.-]/u.test(text)&&!text.includes("<")&&!text.includes(">")&&!text.includes('"')};
const urlInput=(name,value="",placeholder="https://... ou assets/imagem.jpg")=>`<input id="cms-${name}" name="${name}" type="text" inputmode="url" data-type="url" placeholder="${esc(placeholder)}" value="${esc(value||"")}">`;
let dirty=false,editor=null;
function toast(message,type="success"){const stack=document.getElementById("toasts"),el=document.createElement("div");el.className=`toast ${type}`;el.textContent=message;stack.append(el);setTimeout(()=>el.remove(),3600)}
function loading(){app.innerHTML='<div class="admin-card"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>'}
function fail(error){app.innerHTML=`<div class="admin-card empty-state"><strong>Não foi possível carregar</strong>${esc(error.message)}</div>`;toast(error.message,"error")}
let context;
let listeners;
let releaseAssistant;
const markDirty = () => { dirty = true; };
function syncShell(name,label,layout="module") {
  if (!context) return;
  app.dataset.layout = layout;
  context?.setTitle(label, viewHints[name]);
  if (layout === "module") {
    if (name === "noticias" && context.can("noticias","criar")) context.setPrimaryAction("Nova notícia", () => context.navigate("noticia_editor"));
    if (name === "categorias" && context.can("categorias","criar")) context.setPrimaryAction("Nova categoria", () => categoryForm());
  }
}
const setView = syncShell;
function guard(){if(app.querySelector("form[data-saving]"))return false;if(!dirty||confirm("Existem alterações não salvas. Deseja sair mesmo assim?")){dirty=false;return true}return false}
function slugNoticiaPagina(pagina=""){const text=String(pagina||"");let match=text.match(/^\/noticias\/([^/?#]+)/);if(match)return decodeURIComponent(match[1]);match=text.match(/[?&]slug=([^&#]+)/);return match?decodeURIComponent(match[1]):null}
function acessosNoticias(events=[],rows=[]){const porSlug=new Map(),porId=new Map();events.forEach(x=>{if(x.tipo==="page_view"){const slug=slugNoticiaPagina(x.pagina);if(slug)porSlug.set(slug,(porSlug.get(slug)||0)+1)}if(x.tipo==="noticia_view"&&x.recurso_id)porId.set(x.recurso_id,(porId.get(x.recurso_id)||0)+1)});return new Map(rows.map(row=>[row.id,Math.max(porSlug.get(row.slug)||0,porId.get(row.id)||0)]))}

async function count(table,filters={}){let q=db.from(table).select("*",{count:"exact",head:true});Object.entries(filters).forEach(([k,v])=>q=q.eq(k,v));const{count,error}=await q;if(error)throw error;return count||0}
async function dashboard(){setView("dashboard","Visão geral");loading();try{const now=new Date().toISOString(),soon=new Date(Date.now()+7*864e5).toISOString();const [published,drafts,companies,events,campaigns,tourism,links,recent,activities,expiring]=await Promise.all([count("noticias",{status:"publicado"}),count("noticias",{status:"rascunho"}),count("guia_comercial"),count("eventos",{status:"publicado"}),count("campanhas_publicitarias",{status:"ativo"}),count("turismo"),count("links",{status:"ativo"}),db.from("noticias").select("titulo,status,destaque,atualizado_em").order("atualizado_em",{ascending:false}).limit(5),db.from("cms_atividades").select("tabela,acao,titulo,criado_em").order("criado_em",{ascending:false}).limit(6),db.from("campanhas_publicitarias").select("nome,data_fim").eq("status","ativo").gte("data_fim",now).lte("data_fim",soon)]);const metrics=[["Notícias publicadas",published],["Rascunhos",drafts],["Empresas",companies],["Eventos ativos",events],["Campanhas ativas",campaigns],["Pontos turísticos",tourism],["Links ativos",links]];const alerts=[];if(drafts)alerts.push(`${drafts} notícia(s) aguardando publicação.`);if(expiring.data?.length)alerts.push(`${expiring.data.length} campanha(s) vencem nos próximos 7 dias.`);app.innerHTML=`<div class="dashboard-grid">${metrics.map(([l,v])=>`<article class="metric-card"><span>${l}</span><strong>${v}</strong></article>`).join("")}</div><div class="cms-alerts">${alerts.length?alerts.map(a=>`<div class="cms-alert">${esc(a)}</div>`).join(""):'<div class="cms-alert ok">Tudo em ordem. Nenhum alerta importante.</div>'}</div><div class="insight-layout"><section class="panel"><header class="panel-header"><h2>Notícias recentes</h2></header><div class="rank-list">${(recent.data||[]).map((x,i)=>`<div class="rank-item"><span>${i+1}</span><div><strong>${esc(x.titulo)}</strong><small>${x.destaque?"★ Destaque · ":""}${esc(x.status)}</small></div><small>${date(x.atualizado_em)}</small></div>`).join("")}</div></section><section class="panel"><header class="panel-header"><h2>Últimas atividades</h2></header><div class="rank-list">${(activities.data||[]).map((x,i)=>`<div class="rank-item"><span>${i+1}</span><div><strong>${esc(x.titulo||"Registro")}</strong><small>${esc(x.acao)} em ${esc(x.tabela.replaceAll("_"," "))}</small></div><small>${date(x.criado_em)}</small></div>`).join("")}</div></section></div>`}catch(e){fail(e)}}


function bindListing(panel, selector, matches, noun) {
  const rows = [...panel.querySelectorAll(selector)];
  const filters = panel.querySelector(".cms-toolbar-v2");
  const controls = [...filters.querySelectorAll("input,select")];
  const output = panel.querySelector("[data-list-count]");
  const clear = panel.querySelector("[data-clear-filters]");
  const empty = panel.querySelector("[data-list-empty]");
  const update = () => {
    const values = controls.map(control => control.value.trim().toLocaleLowerCase("pt-BR"));
    let count = 0;
    for (const row of rows) {
      row.hidden = !matches(row.dataset, ...values);
      if (!row.hidden) count++;
    }
    clear.hidden = !values.some(Boolean);
    output.textContent = `${fmtNumber(count)} de ${fmtNumber(rows.length)} ${noun}${rows.length === 1 ? "" : "s"}`;
    empty.hidden = count > 0;
    const table = panel.querySelector(".table-wrap");
    if (table) table.hidden = !count;
  };
  filters.addEventListener("input", update);
  clear.addEventListener("click", () => {
    controls.forEach(control => { control.value = ""; });
    update();
    controls[0].focus();
  });
  update();
}

function listFeedback(emptyText) {
  return `<div class="cms-list-feedback">
    <span role="status" data-list-count></span>
    <button type="button" data-clear-filters hidden>Limpar filtros</button>
  </div>
  <div class="empty-state" data-list-empty hidden>${emptyText || "Nenhum resultado encontrado. Revise a busca ou limpe os filtros."}</div>`;
}

async function categories() {
  setView("categorias", "Categorias");
  loading();
  try {
    const {data, error} = await db.from("categorias_com_contagem").select("*").order("tipo").order("ordem");
    if (error) throw error;
    app.innerHTML = `<section class="panel cms-list-panel" aria-label="Lista de categorias">
      <div class="cms-toolbar-v2">
        <label>Buscar<input id="cat-search" type="search" placeholder="Nome da categoria"></label>
        <label>Tipo<select id="cat-type"><option value="">Todos os tipos</option><option value="noticias">Notícias</option><option value="guia">Guia comercial</option><option value="turismo">Turismo</option><option value="eventos">Eventos</option><option value="publicidade">Publicidade</option></select></label>
        <label>Status<select id="cat-status"><option value="">Todos os status</option><option value="ativo">Ativas</option><option value="inativo">Inativas</option></select></label>
      </div>
      ${listFeedback(data.length ? "" : "Nenhuma categoria cadastrada.")}
      <div class="table-wrap"><table class="cms-table"><thead><tr><th>Categoria</th><th>Tipo</th><th>Ordem</th><th>Status</th><th>Itens</th><th>Ações</th></tr></thead><tbody id="cat-rows">${data.map(catRow).join("")}</tbody></table></div>
    </section>`;
    bindListing(app.querySelector(".cms-list-panel"), "#cat-rows tr[data-name]", (row, query, type, status) =>
      row.name.includes(query) && (!type || row.type === type) && (!status || row.status === status), "categoria");
  } catch (error) { fail(error); }
}

function catRow(c) {
  return `<tr data-name="${esc(c.nome.toLocaleLowerCase("pt-BR"))}" data-type="${esc(c.tipo)}" data-status="${esc(c.status)}">
    <td class="cms-title-cell"><strong>${esc(c.nome)}</strong><small>${esc(c.slug)}</small></td>
    <td class="category-type">${esc(c.tipo)}</td><td>${esc(c.ordem)}</td>
    <td><span class="status-pill ${esc(c.status)}">${c.status === "ativo" ? "Ativa" : "Inativa"}</span></td>
    <td><strong>${fmtNumber(c.total_itens)}</strong></td>
    <td><div class="cms-actions"><button data-cat-edit="${esc(c.id)}" aria-label="Editar ${esc(c.nome)}">Editar</button>
    <button class="danger" data-cat-delete="${esc(c.id)}" data-count="${Number(c.total_itens || 0)}" aria-label="Excluir ${esc(c.nome)}">Excluir</button></div></td>
  </tr>`;
}

async function categoryForm(id) {
  let category = {status:"ativo", ordem:0};
  if (id) {
    const {data, error} = await db.from("categorias").select("*").eq("id", id).single();
    if (error) return fail(error);
    category = data;
  }
  syncShell("categorias", id ? "Editar categoria" : "Nova categoria", "form");
  const types = [["noticias","Notícias"],["guia","Guia comercial"],["turismo","Turismo"],["eventos","Eventos"],["publicidade","Publicidade"]];
  app.innerHTML = `<section class="panel">
    <form id="category-form" class="cms-form">
      <div class="cms-field"><label for="category-nome">Nome *</label>
        <input id="category-nome" name="nome" required value="${esc(category.nome)}"></div>
      <div class="cms-field"><label for="category-slug">Endereço (slug) *</label>
        <input id="category-slug" name="slug" required value="${esc(category.slug)}"></div>
      <div class="cms-field"><label for="category-tipo">Tipo *</label>
        <select id="category-tipo" name="tipo" required>
          ${types.map(([value,label]) => `<option value="${value}" ${category.tipo === value ? "selected" : ""}>${label}</option>`).join("")}
        </select></div>
      <div class="cms-field"><label for="category-status">Status</label>
        <select id="category-status" name="status">
          <option value="ativo" ${category.status === "ativo" ? "selected" : ""}>Ativa</option>
          <option value="inativo" ${category.status === "inativo" ? "selected" : ""}>Inativa</option>
        </select></div>
      <div class="cms-field"><label for="category-ordem">Ordem</label>
        <input id="category-ordem" name="ordem" type="number" min="0" value="${esc(category.ordem || 0)}"></div>
      <div class="cms-sticky-actions">
        <button type="button" class="admin-button secondary" data-back-categories>Cancelar</button>
        <button type="submit" class="admin-button">Salvar categoria</button>
      </div>
    </form>
  </section>`;
  const form = document.getElementById("category-form");
  const {nome, slug, tipo, status, ordem} = form.elements;
  if (id && category.slug) slug.dataset.manual = "1";
  nome.addEventListener("input", () => { if (!slug.dataset.manual) slug.value = gerarSlug(nome.value); });
  slug.addEventListener("input", () => { slug.dataset.manual = "1"; });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (form.dataset.saving) return;
    const button = form.querySelector('[type="submit"]');
    const payload = {
      nome:nome.value.trim(), slug:slug.value.trim(), tipo:tipo.value, status:status.value, ordem:Number(ordem.value || 0)
    };
    form.dataset.saving = "true";
    form.inert = true;
    button.disabled = true;
    button.textContent = "Salvando…";
    try {
      const {error} = await (id ? db.from("categorias").update(payload).eq("id", id) : db.from("categorias").insert(payload));
      if (error) throw error;
      if (!form.isConnected) return;
      dirty = false;
      toast("Categoria salva.");
      categories();
    } catch (error) {
      toast(error.message || "Não foi possível salvar a categoria.", "error");
    } finally {
      delete form.dataset.saving;
      form.inert = false;
      button.disabled = false;
      button.textContent = "Salvar categoria";
    }
  });
}


const isScheduled = (item, now) => item.status === "publicado" && item.publicado_em && new Date(item.publicado_em) > now;

async function newsList() {
  setView("noticias", "Notícias");
  loading();
  try {
    const {data: rows, error} = await db.from("noticias")
      .select("id,titulo,slug,status,status_editorial,destaque,categoria_nome,autor,resumo,imagem_url,publicado_em,atualizado_em,visualizacoes")
      .order("publicado_em", {ascending:false, nullsFirst:false}).order("atualizado_em", {ascending:false});
    if (error) throw error;
    const now = new Date();
    const totals = {publicado:0, rascunho:0, arquivado:0, destaque:0, revisao:0, agendado:0};
    rows.forEach(item => {
      if (Object.hasOwn(totals, item.status)) totals[item.status]++;
      if (item.destaque) totals.destaque++;
      if (item.status_editorial === "em_revisao") totals.revisao++;
      if (isScheduled(item, now)) totals.agendado++;
    });
    app.innerHTML = `<section class="panel cms-list-panel news-admin-panel" aria-label="Lista de notícias">
      <div class="cms-toolbar-v2 news-admin-toolbar">
        <label>Buscar<input id="news-search" type="search" placeholder="Título, autor, categoria ou URL"></label>
        <label>Publicação<select id="news-status">
          <option value="">Todos os status</option>
          <option value="publicado">Publicadas e agendadas (${fmtNumber(totals.publicado)})</option>
          <option value="agendado">Agendadas (${fmtNumber(totals.agendado)})</option>
          <option value="rascunho">Rascunhos (${fmtNumber(totals.rascunho)})</option>
          <option value="arquivado">Arquivadas (${fmtNumber(totals.arquivado)})</option>
        </select></label>
        <label>Fluxo editorial<select id="news-editorial">
          <option value="">Todas as etapas</option>
          <option value="rascunho">Rascunho editorial</option>
          <option value="em_revisao">Em revisão (${fmtNumber(totals.revisao)})</option>
          <option value="ajustes_solicitados">Ajustes solicitados</option>
          <option value="aprovado">Aprovadas</option>
          <option value="publicado">Publicadas</option>
          <option value="arquivado">Arquivadas</option>
        </select></label>
        <label>Destaque<select id="news-feature">
          <option value="">Todas</option>
          <option value="true">Em destaque (${fmtNumber(totals.destaque)})</option>
          <option value="false">Sem destaque</option>
        </select></label>
      </div>
      ${listFeedback(rows.length ? "" : "Nenhuma notícia cadastrada.")}
      <div id="news-rows" class="news-editorial-list">${rows.map(item => newsRow(item, now)).join("")}</div>
    </section>`;
    bindListing(app.querySelector(".news-admin-panel"), "#news-rows [data-search]", (row, query, status, editorial, feature) =>
      row.search.includes(query) && (!status || row.status === status || (status === "agendado" && row.scheduled === "true")) &&
      (!editorial || row.editorial === editorial) && (!feature || row.feature === feature), "matéria");
  } catch (error) { fail(error); }
}

const editorialStatusLabels = {rascunho:"Rascunho editorial", em_revisao:"Em revisão", ajustes_solicitados:"Ajustes solicitados", aprovado:"Aprovado"};
const publicationLabels = {rascunho:"Rascunho", publicado:"Publicada", arquivado:"Arquivada", agendado:"Agendada"};

function newsRow(n, now) {
  const scheduled = Boolean(isScheduled(n, now));
  const state = scheduled ? "agendado" : n.status;
  const search = [n.titulo, n.categoria_nome, n.autor, n.slug].join(" ").toLocaleLowerCase("pt-BR");
  const editorial = n.status_editorial || "";
  const title = esc(n.titulo || "Sem título");
  const summary = String(n.resumo || "").trim();
  const id = esc(n.id);
  return `<article class="admin-card--news" data-search="${esc(search)}" data-status="${esc(n.status)}" data-scheduled="${scheduled}" data-editorial="${esc(editorial)}" data-feature="${Boolean(n.destaque)}">
    <div class="news-copy">
      ${n.imagem_url ? `<img class="news-cover" loading="lazy" src="${esc(n.imagem_url)}" alt="">` : ""}
      <div>
        <h2>${title}</h2>
        <span>${esc(n.categoria_nome || "Sem categoria")} · ${esc(n.autor || "Equipe Eu Amo Urânia")}</span>
        ${summary ? `<p>${esc(summary.slice(0,150))}${summary.length > 150 ? "…" : ""}</p>` : ""}
      </div>
    </div>
    <div class="news-info">
      <div class="news-card-badges">
        <span class="status-pill ${esc(state)}">${esc(publicationLabels[state] || state)}</span>
        ${editorial && editorial !== n.status ? `<span class="status-pill editorial is-${esc(editorial)}">${esc(editorialStatusLabels[editorial] || editorial)}</span>` : ""}
        ${n.destaque ? '<span class="status-pill">Destaque</span>' : ""}
      </div>
      ${n.publicado_em ? `<span>${scheduled ? "Agendada para" : "Publicação"} ${dateTime(n.publicado_em)}</span>` : ""}
      <span>${n.atualizado_em ? `Atualizada em ${date(n.atualizado_em)} · ` : ""}${fmtNumber(n.visualizacoes)} leituras (site + app)</span>
    </div>
    <div class="cms-actions news-actions">
      <button data-news-edit="${id}" aria-label="Editar ${title}">Editar</button>
      <button data-news-feature="${id}" data-value="${!n.destaque}" aria-label="${n.destaque ? "Remover destaque de" : "Destacar"} ${title}">${n.destaque ? "Remover destaque" : "Destacar"}</button>
      <button class="danger" data-generic-delete="noticias" data-id="${id}" aria-label="Excluir ${title}">Excluir</button>
    </div>
  </article>`;
}


async function newsForm(id) {
  let n = {status:"rascunho", autor:"Eu Amo Urânia", destaque:false};
  if (id) {
    const {data, error} = await db.from("noticias").select("*").eq("id", id).single();
    if (error) return fail(error);
    n = data;
  }
  const {data:cats, error} = await db.from("categorias").select("id,nome").eq("tipo","noticias").eq("status","ativo").order("ordem");
  if (error) return fail(error);
  syncShell("noticias", id ? "Editar notícia" : "Nova notícia", "form");
  app.innerHTML = `<section class="panel news-editor-panel">
    <form id="news-form" class="cms-form">
      <div class="cms-form-section news-editor-content-section">
        <div class="cms-field">
          <label for="news-title">Título *</label>
          <input id="news-title" name="titulo" required maxlength="180" value="${esc(n.titulo)}" placeholder="Título da notícia">
        </div>
        <h2 id="article-label">Texto da matéria</h2>
        <div id="editor"></div>
      </div>
      <div class="cms-form-section">
        <h3>Detalhes da notícia</h3>
        <div class="cms-form">
          <div class="cms-field full"><label for="news-subtitle">Subtítulo</label><input id="news-subtitle" name="subtitulo" value="${esc(n.subtitulo)}"></div>
          <div class="cms-field full"><label for="news-summary">Resumo</label><textarea id="news-summary" name="resumo" maxlength="300">${esc(n.resumo)}</textarea></div>
          <div class="cms-field"><label for="news-category">Categoria</label><select id="news-category" name="categoria_id">
            <option value="">Sem categoria</option>
            ${cats.map(c => `<option value="${esc(c.id)}" ${n.categoria_id === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}
          </select></div>
          <div class="cms-field"><label for="news-author">Autor</label><input id="news-author" name="autor" value="${esc(n.autor || "Eu Amo Urânia")}"></div>
          <div class="cms-field"><label for="news-slug">Endereço da notícia (slug) *</label><input id="news-slug" name="slug" required value="${esc(n.slug)}"></div>
          <div class="cms-field"><label for="news-highlight">Destaque</label><select id="news-highlight" name="destaque"><option value="false">Não</option><option value="true" ${n.destaque ? "selected" : ""}>Sim, destacar</option></select></div>
        </div>
      </div>
      <div class="cms-form-section">
        <h3>Imagem principal</h3>
        <div class="cms-form">
          <div class="cms-field full"><label for="cms-imagem_url">Arquivo ou endereço da imagem</label>${urlInput("imagem_url",n.imagem_url)}</div>
          <div class="cms-field full"><label for="news-caption">Legenda da imagem</label><input id="news-caption" name="legenda_imagem" value="${esc(n.legenda_imagem)}"></div>
        </div>
      </div>
      <details class="cms-form-section">
        <summary><h3>SEO e compartilhamento</h3></summary>
        <div class="cms-form">
          <div class="cms-field"><label for="news-seo-title">Título para buscas</label><input id="news-seo-title" name="seo_titulo" maxlength="70" value="${esc(n.seo_titulo)}"></div>
          <div class="cms-field"><label for="cms-seo_imagem">Imagem de compartilhamento</label>${urlInput("seo_imagem",n.seo_imagem)}</div>
          <div class="cms-field full"><label for="news-seo-description">Descrição para buscas</label><textarea id="news-seo-description" name="seo_descricao" maxlength="160">${esc(n.seo_descricao)}</textarea></div>
        </div>
      </details>
      <details class="news-review">
        <summary>Revisão editorial e prévia rápida</summary>
        <aside class="news-editor-assistant" data-news-editor-assistant></aside>
      </details>
      <div id="news-preview" class="preview-panel hidden" tabindex="-1" aria-label="Pré-visualização da notícia"></div>
      <div class="cms-sticky-actions">
        <button type="button" class="admin-button secondary" data-back-news>Cancelar</button>
        <button type="button" class="admin-button secondary" data-preview aria-controls="news-preview" aria-expanded="false">Pré-visualizar</button>
        <button type="submit" class="admin-button secondary" data-save-status="rascunho">Salvar rascunho</button>
        <button type="submit" class="admin-button" data-save-status="publicado" hidden>Publicar</button>
      </div>
    </form>
  </section>`;
  editor = new Quill("#editor", {
    theme:"snow",
    modules:{toolbar:[[{header:[2,3,4,false]}],["bold","italic","blockquote"],[{list:"ordered"},{list:"bullet"}],["link","image","video"],["clean"]]}
  });
  editor.root.innerHTML = n.conteudo_html || "";
  editor.root.setAttribute("role","textbox");
  editor.root.setAttribute("aria-multiline","true");
  editor.root.setAttribute("aria-labelledby","article-label");
  editor.on("text-change", markDirty);
  const form = document.getElementById("news-form");
  const {titulo, slug} = form.elements;
  if (id && n.slug) slug.dataset.manual = "1";
  titulo.addEventListener("input", () => { if (!slug.dataset.manual) slug.value = gerarSlug(titulo.value); });
  slug.addEventListener("input", () => { slug.dataset.manual = "1"; });
  addPublicationFields(form, n.publicado_em);
  releaseAssistant = enhanceNewsForm(form, editor);
  form.addEventListener("submit", event => saveNews(event, id, cats, n));
  await decorateNewsForm(form, id, n);
}

async function saveNews(event, id, cats, existing) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = event.submitter || form.querySelector('[data-save-status="rascunho"]');
  if (submit.disabled || form.dataset.saving || form.dataset.locked || !form.reportValidity()) return;
  const requestedStatus = submit.dataset.saveStatus || "rascunho";
  const directPublish = obterAcessoAtual()?.admin?.funcao === "super_admin" && requestedStatus === "publicado";
  const review = submit.hasAttribute("data-send-approval");
  const fd = new FormData(form);
  const cat = cats.find(x => x.id === fd.get("categoria_id"));
  for (const field of ["titulo", "slug"]) {
    if (!fd.get(field).trim()) {
      toast(field === "titulo" ? "Preencha o título." : "Preencha o endereço da notícia.", "error");
      form.elements[field].focus();
      return;
    }
  }
  for (const field of ["imagem_url", "seo_imagem"]) {
    if (!validSiteReference(fd.get(field))) {
      toast("Informe um link completo ou caminho interno válido para a imagem.", "error");
      const input = form.elements[field];
      const details = input.closest("details");
      if (details) details.open = true;
      input.focus();
      return;
    }
  }
  if ((review || requestedStatus === "publicado") && !editor.root.textContent.trim() && !editor.root.querySelector("img,video,iframe")) {
    toast("Preencha o texto da matéria antes de enviar ou publicar.", "error");
    editor.root.focus();
    return;
  }
  const payload = {
    titulo:fd.get("titulo").trim(), slug:fd.get("slug").trim(),
    categoria_id:fd.get("categoria_id") || null, categoria_nome:cat?.nome || null,
    subtitulo:fd.get("subtitulo") || null, resumo:fd.get("resumo") || null,
    imagem_url:fd.get("imagem_url") || null, legenda_imagem:fd.get("legenda_imagem") || null,
    autor:fd.get("autor") || "Eu Amo Urânia", destaque:fd.get("destaque") === "true",
    seo_titulo:fd.get("seo_titulo") || null, seo_imagem:fd.get("seo_imagem") || null, seo_descricao:fd.get("seo_descricao") || null,
    conteudo_html:editor.root.innerHTML, status:directPublish ? (existing?.status || "rascunho") : requestedStatus,
    publicado_em:publicationIso(fd.get("publicacao_data"), fd.get("publicacao_hora"))
  };
  const previousLabel = submit.textContent;
  const buttons = [...form.querySelectorAll('.cms-sticky-actions button:not(:disabled)')];
  const articleId = form.dataset.savedId || id;
  form.dataset.saving = "true";
  form.inert = true;
  buttons.forEach(button => { button.disabled = true; });
  submit.textContent = "Salvando…";
  try {
    const query = articleId ? db.from("noticias").update(payload).eq("id",articleId) : db.from("noticias").insert(payload);
    const {data,error} = await query.select("id").single();
    if (error) throw error;
    // A failed second step must retry the saved draft, never insert a duplicate.
    form.dataset.savedId = data.id;
    if (directPublish) {
      const {error:publishError} = await db.rpc("publicar_noticia_super_admin", {p_noticia:data.id,p_publicado_em:payload.publicado_em});
      if (publishError) {
        toast(`Conteúdo salvo, mas não foi possível publicar. ${publishError.message}`,"error");
        return;
      }
    }
    if (review && !await sendForApproval(data.id, {afterSave:true})) return;
    if (!form.isConnected) return;
    dirty = false;
    const scheduled = requestedStatus === "publicado" && new Date(payload.publicado_em) > new Date();
    if (!review) toast(scheduled ? "Notícia agendada." : directPublish ? "Notícia publicada diretamente." : requestedStatus === "publicado" ? "Notícia publicada." : "Rascunho salvo.");
    delete form.dataset.saving;
    context?.navigate("noticias");
  } catch (error) {
    toast(error.message || "Não foi possível salvar a notícia. Tente novamente.", "error");
  } finally {
    delete form.dataset.saving;
    form.inert = false;
    buttons.forEach(button => { button.disabled = false; });
    submit.textContent = previousLabel;
  }
}

function previewNews() {
  const form = document.getElementById("news-form");
  const preview = document.getElementById("news-preview");
  const trigger = form.querySelector("[data-preview]");
  const open = preview.classList.toggle("hidden") === false;
  trigger.setAttribute("aria-expanded", String(open));
  trigger.textContent = open ? "Fechar prévia" : "Pré-visualizar";
  if (!open) return;
  const {subtitulo, imagem_url} = form.elements;
  preview.innerHTML = `<h2 class="preview-title">${esc(form.elements.titulo.value || "Título da notícia")}</h2>
    ${subtitulo.value ? `<p>${esc(subtitulo.value)}</p>` : ""}
    ${imagem_url.value ? `<img src="${esc(imagem_url.value)}" alt="">` : ""}
    <div>${editor.root.innerHTML}</div>`;
  preview.focus({preventScroll:true});
  preview.scrollIntoView({block:"start"});
}

async function rankingPorEventos(events,tipo,tabela,label,limite=6){const counts=new Map();events.filter(x=>x.tipo===tipo&&x.recurso_id).forEach(x=>counts.set(x.recurso_id,(counts.get(x.recurso_id)||0)+1));const ids=[...counts.keys()].slice(0,100);if(!ids.length)return[];const{data,error}=await db.from(tabela).select(`id,${label},slug`).in("id",ids);if(error)throw error;const names=new Map((data||[]).map(x=>[x.id,x]));return ids.map(id=>({...names.get(id),acessos:counts.get(id)||0})).filter(x=>x.id).sort((a,b)=>b.acessos-a.acessos).slice(0,limite)}
async function insights(){setView("insights","Estatísticas");loading();try{const [events,ads]=await Promise.all([obterInsights(30),db.from("publicidade_resumo").select("nome,impressoes,cliques,ctr").order("impressoes",{ascending:false}).limit(6)]);const [news,guide]=await Promise.all([rankingPorEventos(events,"noticia_view","noticias","titulo"),rankingPorEventos(events,"guia_view","guia_comercial","nome")]);const total=t=>events.filter(x=>x.tipo===t).length;const pages={};events.filter(x=>x.tipo==="page_view").forEach(x=>pages[x.pagina]=(pages[x.pagina]||0)+1);const ranking=Object.entries(pages).sort((a,b)=>b[1]-a[1]).slice(0,8);app.innerHTML=`<div class="insight-grid">${[["Visualizações",total("page_view")],["Notícias lidas",total("noticia_view")],["Cliques WhatsApp",total("whatsapp_click")],["Links externos",total("external_click")]].map(([l,v])=>`<article class="metric-card"><span>${l} · 30 dias</span><strong>${v}</strong></article>`).join("")}</div><div class="insight-layout"><section class="panel"><header class="panel-header"><h2>Notícias mais acessadas</h2></header>${rank(news,"titulo")}</section><section class="panel"><header class="panel-header"><h2>Empresas mais acessadas</h2></header>${rank(guide,"nome")}</section><section class="panel"><header class="panel-header"><h2>Páginas mais acessadas</h2></header>${ranking.map((x,i)=>`<div class="rank-item"><span>${i+1}</span><strong>${esc(x[0])}</strong><small>${x[1]} acessos</small></div>`).join("")}</section><section class="panel"><header class="panel-header"><h2>Campanhas publicitárias</h2></header>${(ads.data||[]).map((x,i)=>`<div class="rank-item"><span>${i+1}</span><div><strong>${esc(x.nome)}</strong><small>${x.cliques} cliques · CTR ${x.ctr}%</small></div><small>${x.impressoes} impressões</small></div>`).join("")||'<div class="empty-state">Sem campanhas.</div>'}</section></div>`}catch(e){fail(e)}}
function rank(rows,label){return rows.map((x,i)=>`<div class="rank-item"><span>${i+1}</span><strong>${esc(x[label])}</strong><small>${x.acessos||0} acessos</small></div>`).join("")||'<div class="empty-state">Sem dados no período.</div>'}

async function settings(){setView("configuracoes_site","Configurações");loading();try{const{data,error}=await db.from("configuracoes_site").select("*");if(error)throw error;const map=Object.fromEntries(data.map(x=>[x.chave,x.valor||""]));const fields=[["nome_site","Nome do site"],["descricao_site","Descrição do site","textarea"],["email_contato","E-mail de contato","email"],["whatsapp","WhatsApp"],["instagram","Instagram","url"],["facebook","Facebook","url"],["youtube","YouTube","url"],["imagem_compartilhamento","Imagem padrão de compartilhamento","url"],["logo_site","Logo do site","url"],["texto_rodape","Texto do rodapé","textarea"],["link_quem_somos","Link Quem somos","url"],["link_privacidade","Link Privacidade","url"],["link_termos","Link Termos","url"],["link_google_play","Link do app na Google Play","url"],["link_app_store","Link do app na App Store","url"]];app.innerHTML=`<section class="panel"><div class="cms-section-head"><div><h2>Configurações do site</h2><p>Identidade, contatos, redes e links institucionais.</p></div></div><form id="settings-form" class="config-grid cms-form">${fields.map(([k,l,t="text"])=>`<div class="cms-field ${t==="textarea"?"full":""}"><label>${l}</label>${t==="textarea"?`<textarea name="${k}">${esc(map[k]||"")}</textarea>`:t==="url"?urlInput(k,map[k]):`<input name="${k}" type="${t}" value="${esc(map[k]||"")}">`}</div>`).join("")}<div class="cms-sticky-actions"><button class="admin-button">Salvar configurações</button></div></form></section>`;document.getElementById("settings-form").addEventListener("submit",async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;b.textContent="Salvando…";const fd=new FormData(e.currentTarget);for(const [chave,,tipo="text"] of fields){if(tipo==="url"&&!validSiteReference(fd.get(chave)||"")){toast(`Link ou caminho inválido no campo: ${chave}`,"error");e.currentTarget.elements[chave]?.focus();b.disabled=false;b.textContent="Salvar configurações";return}}const rows=fields.map(([chave,,tipo="text"])=>({chave,valor:fd.get(chave)||"",tipo}));const{error}=await db.from("configuracoes_site").upsert(rows,{onConflict:"chave"});if(error){toast(error.message,"error");b.disabled=false;b.textContent="Salvar configurações";return}dirty=false;toast("Configurações salvas.");b.disabled=false;b.textContent="Salvar configurações"})}catch(e){fail(e)}}

async function click(e){const b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-cat-new")){categoryForm();return}if(b.dataset.catEdit){categoryForm(b.dataset.catEdit);return}if(b.dataset.catDelete){if(Number(b.dataset.count)>0){toast("Categoria em uso. Mova os itens antes de excluir.","error");return}if(confirm("Excluir esta categoria?")){const{error}=await db.from("categorias").delete().eq("id",b.dataset.catDelete);error?toast(error.message,"error"):(toast("Categoria excluída."),categories())}return}if(b.hasAttribute("data-back-categories")){if(guard())categories();return}if(b.hasAttribute("data-news-new")){context.navigate("noticia_editor");return}if(b.dataset.newsEdit){context.navigate("noticia_editor",{search:"?id="+encodeURIComponent(b.dataset.newsEdit)});return}if(b.dataset.newsFeature){const{error}=await db.from("noticias").update({destaque:b.dataset.value==="true"}).eq("id",b.dataset.newsFeature);error?toast(error.message,"error"):(toast("Destaque atualizado."),newsList());return}if(b.hasAttribute("data-back-news")){context.navigate("noticias");return}if(b.hasAttribute("data-preview")){previewNews();return}if(b.dataset.genericDelete){if(confirm("Excluir este registro? Esta ação não pode ser desfeita.")){const{error}=await db.from(b.dataset.genericDelete).delete().eq("id",b.dataset.id);error?toast(error.message,"error"):(toast("Registro excluído."),newsList())}return}}
export async function mount(container, options) {
  context = options;
  listeners = new AbortController();
  const signal = listeners.signal;
  container.addEventListener("click", click, {signal});
  container.addEventListener("input", e => { if(e.target.closest("form")) dirty = true; }, {signal});
  window.addEventListener("beforeunload", e => { if(dirty) e.preventDefault(); }, {signal});
  if (options.restored) { syncShell(options.view, options.view === "noticias" ? "Notícias" : "Categorias"); return; }
  if (options.view === "noticia_editor") await newsForm(new URLSearchParams(location.search).get("id"));
  else if (options.view === "categorias") await categories();
  else await newsList();
}
export const canLeave = guard;
export function unmount() {
  listeners?.abort();
  releaseAssistant?.();
  releaseAssistant = null;
  editor?.off?.("text-change",markDirty);
  editor?.disable?.();
  editor = null;
  window.euamouraniaEditor = null;
  context = null;
  dirty = false;
}
