import { addPublicationFields, publicationIso } from "./news-publication-fields.js";
import { enhanceNewsForm } from "./news-editor-polish.js";
import { decorateNewsForm, sendForApproval } from "./editorial-audience.js";
import { getSupabase } from "../assets/js/services/supabaseClient.js";
import { gerarSlug } from "../assets/js/utils.js";
import { sanitizeArticleHtml } from "../assets/js/security/sanitize-html.js";
import { obterAcessoAtual } from "./auth.js";

const app=document.getElementById("app-content"),title=document.getElementById("page-title"),db=getSupabase();
const NEWS_PAGE_SIZE=20;
const viewHints={noticias:"Crie, revise, destaque e publique notícias com segurança editorial.",categorias:"Organize categorias por tipo e mantenha a navegação do portal consistente."};
const esc=(v="")=>String(v??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
const date=v=>v?new Date(v).toLocaleDateString("pt-BR"):"—";
const dateTime=v=>v?new Date(v).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"—";
const fmtNumber=value=>Number(value||0).toLocaleString("pt-BR");
const validSiteReference=value=>{const text=String(value||"").trim();if(!text)return true;if(/^javascript:/i.test(text))return false;if(/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|\.{1,2}\/|#)/i.test(text))return true;return /^[\w.-]/u.test(text)&&!text.includes("<")&&!text.includes(">")&&!text.includes('"')};
const urlInput=(name,value="",placeholder="https://... ou assets/imagem.jpg")=>`<input name="${name}" type="text" inputmode="url" data-type="url" placeholder="${esc(placeholder)}" value="${esc(value||"")}">`;
let dirty=false,editor=null,newsPageState=null;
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
function guard(){if(!dirty||confirm("Existem alterações não salvas. Deseja sair mesmo assim?")){dirty=false;return true}return false}

async function categories(){setView("categorias","Categorias");loading();try{const{data,error}=await db.from("categorias_com_contagem").select("*").order("tipo").order("ordem");if(error)throw error;app.innerHTML=`<section class="panel"><div class="cms-section-head"><div><h2>Categorias</h2><p>Organize o conteúdo e acompanhe onde cada categoria está sendo usada.</p></div><button class="admin-button" data-cat-new>Nova categoria</button></div><div class="cms-toolbar-v2"><input id="cat-search" type="search" placeholder="Pesquisar categorias…"><select id="cat-type"><option value="">Todos os tipos</option><option value="noticias">Notícias</option><option value="guia">Guia comercial</option><option value="turismo">Turismo</option><option value="eventos">Eventos</option><option value="publicidade">Publicidade</option></select><select id="cat-status"><option value="">Todos os status</option><option value="ativo">Ativas</option><option value="inativo">Inativas</option></select></div><div class="table-wrap"><table class="cms-table"><thead><tr><th>Categoria</th><th>Tipo</th><th>Ordem</th><th>Status</th><th>Itens</th><th>Ações</th></tr></thead><tbody id="cat-rows">${data.map(c=>catRow(c)).join("")||'<tr><td colspan="6">Nenhuma categoria.</td></tr>'}</tbody></table></div></section>`;const filter=()=>{const q=document.getElementById("cat-search").value.toLowerCase(),type=document.getElementById("cat-type").value,status=document.getElementById("cat-status").value;document.querySelectorAll("#cat-rows tr[data-name]").forEach(r=>r.hidden=!(r.dataset.name.includes(q)&&(!type||r.dataset.type===type)&&(!status||r.dataset.status===status)))};["cat-search","cat-type","cat-status"].forEach(id=>document.getElementById(id).addEventListener("input",filter))}catch(e){fail(e)}}
function catRow(c){return `<tr data-name="${esc(c.nome.toLowerCase())}" data-type="${c.tipo}" data-status="${c.status}"><td class="cms-title-cell"><strong>${esc(c.nome)}</strong><small>${esc(c.slug)}</small></td><td class="category-type">${esc(c.tipo)}</td><td>${c.ordem}</td><td><span class="status-pill ${c.status}">${c.status}</span></td><td><strong>${c.total_itens||0}</strong></td><td><div class="cms-actions"><button data-cat-edit="${c.id}">Editar</button><button class="danger" data-cat-delete="${c.id}" data-count="${c.total_itens||0}">Excluir</button></div></td></tr>`}
async function categoryForm(id){let c={status:"ativo",ordem:0};if(id){const{data,error}=await db.from("categorias").select("*").eq("id",id).single();if(error)return fail(error);c=data}syncShell("categorias",id?"Editar categoria":"Nova categoria","form");title.textContent=id?"Editar categoria":"Nova categoria";app.innerHTML=`<section class="panel"><form id="category-form" class="cms-form"><div class="cms-field"><label>Nome *</label><input name="nome" required value="${esc(c.nome||"")}"></div><div class="cms-field"><label>Slug *</label><input name="slug" required value="${esc(c.slug||"")}"></div><div class="cms-field"><label>Tipo *</label><select name="tipo" required>${[["noticias","Notícias"],["guia","Guia comercial"],["turismo","Turismo"],["eventos","Eventos"],["publicidade","Publicidade"]].map(([v,l])=>`<option value="${v}" ${c.tipo===v?"selected":""}>${l}</option>`).join("")}</select></div><div class="cms-field"><label>Status</label><select name="status"><option value="ativo" ${c.status==="ativo"?"selected":""}>Ativa</option><option value="inativo" ${c.status==="inativo"?"selected":""}>Inativa</option></select></div><div class="cms-field"><label>Ordem</label><input name="ordem" type="number" min="0" value="${c.ordem||0}"></div><div class="cms-sticky-actions"><button type="button" class="admin-button secondary" data-back-categories>Cancelar</button><button class="admin-button">Salvar categoria</button></div></form></section>`;const f=document.getElementById("category-form"),name=f.elements.nome,slug=f.elements.slug;name.addEventListener("input",()=>{if(!slug.dataset.manual)slug.value=gerarSlug(name.value)});slug.addEventListener("input",()=>slug.dataset.manual="1");f.addEventListener("submit",async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;b.textContent="Salvando…";const payload={nome:name.value.trim(),slug:slug.value.trim(),tipo:f.elements.tipo.value,status:f.elements.status.value,ordem:Number(f.elements.ordem.value||0)};const q=id?db.from("categorias").update(payload).eq("id",id):db.from("categorias").insert(payload);const{error}=await q;if(error){toast(error.message,"error");b.disabled=false;b.textContent="Salvar categoria";return}dirty=false;toast("Categoria salva.");categories()})}

async function fetchAllNewsRows() {
  const fields = "id,titulo,slug,status,status_editorial,destaque,categoria_nome,autor,resumo,imagem_url,publicado_em,atualizado_em,visualizacoes";
  const all = [];
  for (let from = 0; ; from += 500) {
    const query = db.from("noticias")
      .select(fields)
      .order("publicado_em", { ascending: false, nullsFirst: false })
      .order("atualizado_em", { ascending: false });
    const { data, error } = typeof query.range === "function"
      ? await query.range(from, from + 499)
      : await query;
    if (error) throw error;
    const chunk = data || [];
    all.push(...chunk);
    if (typeof query.range !== "function" || chunk.length < 500) break;
  }
  return all;
}

function renderNewsPagination() {
  if (!newsPageState) return;
  const { rows, now } = newsPageState;
  const q = (document.getElementById("news-search")?.value || "").toLowerCase();
  const status = document.getElementById("news-status")?.value || "";
  const editorial = document.getElementById("news-editorial")?.value || "";
  const feature = document.getElementById("news-feature")?.value || "";
  const matches = rows.filter(n => {
    const search = `${n.titulo||""} ${n.categoria_nome||""} ${n.autor||""} ${n.slug||""}`.toLowerCase();
    return search.includes(q)
      && (!status || (n.status || "") === status)
      && (!editorial || (n.status_editorial || "") === editorial)
      && (!feature || String(!!n.destaque) === feature);
  });
  const totalPages = Math.max(1, Math.ceil(matches.length / NEWS_PAGE_SIZE));
  newsPageState.page = Math.max(0, Math.min(newsPageState.page, totalPages - 1));
  const slice = matches.slice(newsPageState.page * NEWS_PAGE_SIZE, (newsPageState.page + 1) * NEWS_PAGE_SIZE);
  const container = document.getElementById("news-rows");
  if (container) {
    container.innerHTML = matches.length
      ? slice.map(n => newsRow(n, now)).join("")
      : `<div class="empty-state">${rows.length ? "Nenhuma notícia encontrada para estes filtros." : "Nenhuma notícia cadastrada ainda."}</div>`;
  }
  const pager = document.getElementById("news-pagination");
  if (pager) {
    pager.hidden = totalPages <= 1;
    const info = pager.querySelector("[data-news-page-info]");
    const prev = pager.querySelector("[data-news-page-prev]");
    const next = pager.querySelector("[data-news-page-next]");
    if (info) info.textContent = `Página ${newsPageState.page + 1} de ${totalPages} · ${matches.length} de ${rows.length} matéria(s)`;
    if (prev) prev.disabled = newsPageState.page === 0;
    if (next) next.disabled = newsPageState.page >= totalPages - 1;
  }
}

function bindNewsListControls() {
  ["news-search", "news-status", "news-editorial", "news-feature"].forEach(id => {
    const el = document.getElementById(id);
    if (!el || el.dataset.newsFilterBound) return;
    el.dataset.newsFilterBound = "1";
    el.addEventListener("input", () => {
      if (newsPageState) newsPageState.page = 0;
      renderNewsPagination();
    });
  });
}

async function newsList(){
  setView("noticias","Notícias");
  loading();
  try{
    const rows = await fetchAllNewsRows();
    const now = new Date();
    const totals = { total: rows.length, publicado: 0, rascunho: 0, arquivado: 0, destaque: 0, revisao: 0, agendado: 0 };
    rows.forEach(n => {
      if (totals[n.status] !== undefined) totals[n.status]++;
      if (n.destaque) totals.destaque++;
      if (n.status_editorial === "em_revisao") totals.revisao++;
      if (n.status === "publicado" && n.publicado_em && new Date(n.publicado_em) > now) totals.agendado++;
    });
    const metricCards = [["Total",totals.total,"Matérias cadastradas"],["Publicadas",totals.publicado,"No ar ou agendadas"],["Rascunhos",totals.rascunho,"Ainda não aparecem no site"],["Em revisão",totals.revisao,"Aguardando aprovação"],["Destaques",totals.destaque,"Com evidência no portal"],["Agendadas",totals.agendado,"Publicação futura"]];
    newsPageState = { rows, now, page: 0 };
    app.innerHTML = `<section class="panel news-admin-panel"><div class="cms-section-head news-admin-head"><div><h2>Fila editorial</h2><p>Crie, revise, destaque e publique matérias do portal.</p></div><div class="news-admin-head-actions"><button class="admin-button" data-news-new>Nova notícia</button></div></div><div class="news-admin-metrics editorial">${metricCards.map(([label,value,help])=>`<article><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(help)}</small></article>`).join("")}</div><div class="cms-toolbar-v2 news-admin-toolbar"><input id="news-search" type="search" placeholder="Pesquisar por título, categoria, autor ou slug…"><select id="news-status"><option value="">Todos os status</option><option value="publicado">Publicadas</option><option value="rascunho">Rascunhos</option><option value="arquivado">Arquivadas</option></select><select id="news-editorial"><option value="">Status editorial</option><option value="rascunho">Rascunho editorial</option><option value="em_revisao">Em revisão</option><option value="ajustes_solicitados">Ajustes solicitados</option><option value="aprovado">Aprovadas</option><option value="publicado">Publicadas</option><option value="arquivado">Arquivadas</option></select><select id="news-feature"><option value="">Todas</option><option value="true">Somente destaques</option><option value="false">Sem destaque</option></select></div><div id="news-rows" class="news-editorial-list"></div><div id="news-pagination" class="admin-pagination" hidden><button type="button" class="admin-button secondary" data-news-page-prev>Anterior</button><span data-news-page-info aria-live="polite"></span><button type="button" class="admin-button secondary" data-news-page-next>Próxima</button></div></section>`;
    bindNewsListControls();
    renderNewsPagination();
  }catch(e){fail(e)}
}

const editorialStatusLabels={rascunho:"Rascunho editorial",em_revisao:"Em revisão",ajustes_solicitados:"Ajustes solicitados",aprovado:"Aprovado"};
const editorialStatusLabel=value=>editorialStatusLabels[value]||(value?String(value).replaceAll("_"," "):"—");
function newsRow(n,now){const published=n.publicado_em?new Date(n.publicado_em):null,isScheduled=n.status==="publicado"&&published&&published>now,search=`${n.titulo||""} ${n.categoria_nome||""} ${n.autor||""} ${n.slug||""}`.toLowerCase();const summary=String(n.resumo||"").trim();const editorial=n.status_editorial||"";const editorialClass=editorial?`is-${editorial}`:"";return `<article class="admin-card admin-card--news" data-search="${esc(search)}" data-status="${esc(n.status||"")}" data-editorial="${esc(editorial)}" data-feature="${String(!!n.destaque)}"><div class="news-title-main"><span class="news-thumb">${n.imagem_url?`<img src="${esc(n.imagem_url)}" alt="">`:"EU"}</span><div class="news-card-copy"><small>${esc(n.categoria_nome||"Sem categoria")} · ${esc(n.autor||"Equipe Eu Amo Urânia")}</small><strong>${esc(n.titulo||"Sem título")}</strong>${summary?`<p>${esc(summary.slice(0,150))}${summary.length>150?"…":""}</p>`:""}</div></div><div class="news-card-editorial"><div class="news-card-badges"><span class="status-pill ${esc(n.status||"")}">${esc(n.status||"—")}</span><span class="status-pill editorial ${esc(editorialClass)}">${esc(editorialStatusLabel(editorial))}</span>${n.destaque?'<span class="featured-mark">★ Destaque</span>':""}</div><div class="news-card-meta"><div class="news-date-cell"><span>Publicação</span><strong>${published?dateTime(n.publicado_em):"Sem data"}</strong><small>${isScheduled?"Agendada":n.status==="publicado"?"Publicada":"Não publicada"}</small></div><div class="news-date-cell"><span>Atualização</span><strong>${date(n.atualizado_em)}</strong><small>última edição</small></div><div class="news-date-cell"><span>Leituras</span><strong>${fmtNumber(n.visualizacoes||0)}</strong><small>site + app</small></div></div></div><div class="cms-actions news-actions"><button data-news-feature="${n.id}" data-value="${!n.destaque}">${n.destaque?"Remover destaque":"Destacar"}</button><button data-news-edit="${n.id}">Editar</button><button class="danger" data-generic-delete="noticias" data-id="${n.id}">Excluir</button></div></article>`}
async function newsForm(id){let n={status:"rascunho",autor:"Eu Amo Urânia",destaque:false};if(id){const{data,error}=await db.from("noticias").select("*").eq("id",id).single();if(error)return fail(error);n=data}const{data:cats}=await db.from("categorias").select("id,nome").eq("tipo","noticias").eq("status","ativo").order("ordem");syncShell("noticias",id?"Editar notícia":"Nova notícia","form");title.textContent=id?"Editar notícia":"Nova notícia";app.innerHTML=`<section class="panel"><form id="news-form" class="cms-form"><div class="cms-form-section"><h3>Conteúdo editorial</h3><div class="cms-form"><div class="cms-field full"><label>Título *</label><input name="titulo" required maxlength="180" value="${esc(n.titulo||"")}"></div><div class="cms-field"><label>Slug *</label><input name="slug" required value="${esc(n.slug||"")}"></div><div class="cms-field"><label>Categoria</label><select name="categoria_id"><option value="">Sem categoria</option>${(cats||[]).map(c=>`<option value="${c.id}" ${n.categoria_id===c.id?"selected":""}>${esc(c.nome)}</option>`).join("")}</select></div><div class="cms-field full"><label>Subtítulo</label><input name="subtitulo" value="${esc(n.subtitulo||"")}"></div><div class="cms-field full"><label>Resumo</label><textarea name="resumo" maxlength="300">${esc(n.resumo||"")}</textarea></div><div class="cms-field"><label>Imagem principal</label>${urlInput("imagem_url",n.imagem_url)}<small>Aceita link completo ou caminho interno, como assets/imagem.jpg.</small></div><div class="cms-field"><label>Legenda da imagem</label><input name="legenda_imagem" value="${esc(n.legenda_imagem||"")}"></div><div class="cms-field"><label>Autor</label><input name="autor" value="${esc(n.autor||"Eu Amo Urânia")}"></div><div class="cms-field"><label>Destaque</label><select name="destaque"><option value="false">Não</option><option value="true" ${n.destaque?"selected":""}>Sim, destacar</option></select></div></div></div><div class="cms-form-section"><h3>Texto da matéria</h3><div id="editor"></div></div><div class="cms-form-section"><h3>SEO e compartilhamento</h3><div class="cms-form"><div class="cms-field"><label>Título SEO</label><input name="seo_titulo" maxlength="70" value="${esc(n.seo_titulo||"")}"></div><div class="cms-field"><label>Imagem de compartilhamento</label>${urlInput("seo_imagem",n.seo_imagem)}<small>Aceita link completo ou caminho interno, como assets/imagem.jpg.</small></div><div class="cms-field full"><label>Descrição SEO</label><textarea name="seo_descricao" maxlength="160">${esc(n.seo_descricao||"")}</textarea></div></div></div><div id="news-preview" class="preview-panel hidden"></div><div class="cms-sticky-actions"><button type="button" class="admin-button secondary" data-back-news>Cancelar</button><button type="button" class="admin-button secondary" data-preview>Pré-visualizar</button><button type="submit" class="admin-button secondary" data-save-status="rascunho">Salvar rascunho</button><button type="submit" class="admin-button" data-save-status="publicado">Publicar</button></div></form></section>`;editor=new Quill("#editor",{theme:"snow",modules:{toolbar:[[{header:[2,3,4,false]}],["bold","italic","blockquote"],[{list:"ordered"},{list:"bullet"}],["link","image","video"],["clean"]]}});editor.root.innerHTML=n.conteudo_html||"";editor.on("text-change",markDirty);const f=document.getElementById("news-form"),ti=f.elements.titulo,sl=f.elements.slug;ti.addEventListener("input",()=>{if(!sl.dataset.manual)sl.value=gerarSlug(ti.value)});sl.addEventListener("input",()=>sl.dataset.manual="1");addPublicationFields(f,n.publicado_em);releaseAssistant=enhanceNewsForm(f);f.addEventListener("submit",e=>saveNews(e,id,cats||[],n));await decorateNewsForm(f,id);}
async function saveNews(e,id,cats,existing){e.preventDefault();const f=e.currentTarget,b=e.submitter,requestedStatus=b.dataset.saveStatus||"rascunho",directPublish=obterAcessoAtual()?.admin?.funcao==="super_admin"&&requestedStatus==="publicado";if(!f.reportValidity())return;b.disabled=true;b.textContent="Salvando…";const fd=new FormData(f),cat=cats.find(x=>x.id===fd.get("categoria_id"));const imageFields=["imagem_url","seo_imagem"];for(const field of imageFields){if(!validSiteReference(fd.get(field)||"")){toast("Informe um link completo ou caminho interno válido para imagem.","error");f.elements[field]?.focus();b.disabled=false;b.textContent=requestedStatus==="publicado"?(directPublish?"Publicar agora":"Publicar"):"Salvar rascunho";return}}const payload={titulo:fd.get("titulo").trim(),slug:fd.get("slug").trim(),categoria_id:fd.get("categoria_id")||null,categoria_nome:cat?.nome||null,subtitulo:fd.get("subtitulo")||null,resumo:fd.get("resumo")||null,imagem_url:fd.get("imagem_url")||null,legenda_imagem:fd.get("legenda_imagem")||null,autor:fd.get("autor")||"Eu Amo Urânia",destaque:fd.get("destaque")==="true",seo_titulo:fd.get("seo_titulo")||null,seo_imagem:fd.get("seo_imagem")||null,seo_descricao:fd.get("seo_descricao")||null,conteudo_html:editor.root.innerHTML,status:directPublish?(existing?.status||"rascunho"):requestedStatus};payload.publicado_em=publicationIso(fd.get("publicacao_data"),fd.get("publicacao_hora"));const query=id?db.from("noticias").update(payload).eq("id",id).select("id").single():db.from("noticias").insert(payload).select("id").single();const{data,error}=await query;if(error){toast(error.message,"error");b.disabled=false;b.textContent=requestedStatus==="publicado"?(directPublish?"Publicar agora":"Publicar"):"Salvar rascunho";return}if(directPublish){const date=f.elements.publicacao_data?.value,time=f.elements.publicacao_hora?.value,publication=date&&time?new Date(`${date}T${time}:00-03:00`).toISOString():null;const{error:publishError}=await db.rpc("publicar_noticia_super_admin",{p_noticia:data.id,p_publicado_em:publication});if(publishError){toast(`Conteúdo salvo, mas não foi possível publicar: ${publishError.message}`,"error");b.disabled=false;b.textContent="Publicar agora";return}}dirty=false;toast(directPublish?"Notícia publicada diretamente.":requestedStatus==="publicado"?"Notícia publicada.":"Rascunho salvo.");context?.navigate("noticias")}
function previewNews(){const f=document.getElementById("news-form"),p=document.getElementById("news-preview"),fd=new FormData(f),safeBody=sanitizeArticleHtml(editor.root.innerHTML);p.innerHTML=`<p class="eyebrow">Pré-visualização</p><h2 class="preview-title">${esc(fd.get("titulo")||"Título da notícia")}</h2>${fd.get("subtitulo")?`<p>${esc(fd.get("subtitulo"))}</p>`:""}${fd.get("imagem_url")?`<img src="${esc(fd.get("imagem_url"))}" alt="">`:""}<div>${safeBody}</div>`;p.classList.remove("hidden");p.scrollIntoView({behavior:"smooth"})}
export async function rankingPorEventos(events,tipo,tabela,label,limite=6){const counts=new Map();events.filter(x=>x.tipo===tipo&&x.recurso_id).forEach(x=>counts.set(x.recurso_id,(counts.get(x.recurso_id)||0)+1));const pages={};events.filter(x=>x.tipo==="page_view").forEach(x=>pages[x.pagina]=(pages[x.pagina]||0)+1);const ids=[...counts.keys()].slice(0,100);if(!ids.length)return[];const{data,error}=await db.from(tabela).select(`id,${label},slug`).in("id",ids);if(error)throw error;const names=new Map((data||[]).map(x=>[x.id,x]));return ids.map(id=>({...names.get(id),acessos:counts.get(id)||0})).filter(x=>x.id).sort((a,b)=>b.acessos-a.acessos).slice(0,limite)}

async function click(e){const b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-news-page-prev")&&newsPageState){newsPageState.page=Math.max(0,newsPageState.page-1);renderNewsPagination();return}if(b.hasAttribute("data-news-page-next")&&newsPageState){newsPageState.page+=1;renderNewsPagination();return}if(b.hasAttribute("data-cat-new")){categoryForm();return}if(b.dataset.catEdit){categoryForm(b.dataset.catEdit);return}if(b.dataset.catDelete){if(Number(b.dataset.count)>0){toast("Categoria em uso. Mova os itens antes de excluir.","error");return}if(confirm("Excluir esta categoria?")){const{error}=await db.from("categorias").delete().eq("id",b.dataset.catDelete);error?toast(error.message,"error"):(toast("Categoria excluída."),categories())}return}if(b.hasAttribute("data-back-categories")){if(guard())categories();return}if(b.hasAttribute("data-news-new")){context.navigate("noticia_editor");return}if(b.dataset.newsEdit){context.navigate("noticia_editor",{search:"?id="+encodeURIComponent(b.dataset.newsEdit)});return}if(b.dataset.newsFeature){const{error}=await db.from("noticias").update({destaque:b.dataset.value==="true"}).eq("id",b.dataset.newsFeature);error?toast(error.message,"error"):(toast("Destaque atualizado."),newsList());return}if(b.hasAttribute("data-back-news")){context.navigate("noticias");return}if(b.dataset.sendApproval){await sendForApproval(b.dataset.sendApproval);return}if(b.hasAttribute("data-preview")){previewNews();return}if(b.dataset.genericDelete){if(confirm("Excluir este registro? Esta ação não pode ser desfeita.")){const{error}=await db.from(b.dataset.genericDelete).delete().eq("id",b.dataset.id);error?toast(error.message,"error"):(toast("Registro excluído."),newsList())}return}}
export async function mount(container, options) {
  context = options;
  listeners = new AbortController();
  const signal = listeners.signal;
  container.addEventListener("click", click, {signal});
  container.addEventListener("input", e => { if(e.target.closest("form")) dirty = true; }, {signal});
  window.addEventListener("beforeunload", e => { if(dirty) e.preventDefault(); }, {signal});
  if (options.restored) {
    syncShell(options.view, options.view === "noticias" ? "Notícias" : "Categorias");
    if (options.view === "noticias") bindNewsListControls();
    return;
  }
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
  editor?.disable();
  editor = null;
  window.euamouraniaEditor = null;
  context = null;
  dirty = false;
}
