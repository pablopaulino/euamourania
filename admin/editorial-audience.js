import { getSupabase } from "../assets/js/services/supabaseClient.js";
import { obterAudienciaAvancada } from "../assets/js/services/analyticsService.js";
import { exigirAdministrador, obterAcessoAtual, temPermissao } from "./auth.js";
import { adminPathForView, adminViewFromLocation } from "./admin-routes.js";
import { ICONS, renderInteractiveChart, renderChannelDonut, renderPlatformBar, bindChartInteractions } from "./audience-charts.js";
import { addCivilDays, diffCivilDays, editorialDateRange } from "./admin-dates.js";
import { publicationIso } from "./news-publication-fields.js";

const db=getSupabase();
const app=document.getElementById("app-content");
const pageTitle=document.getElementById("page-title");
const esc=(value="")=>String(value??"").replace(/[&<>'"]/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[char]));
const fmtDate=value=>value?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(value)):"—";
const isoDate=date=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);

let audienceData=null;
let audienceRequest=0;
function safeArticleHtml(html=""){
 const template=document.createElement("template");template.innerHTML=html;
 template.content.querySelectorAll("script,style,object,embed,form").forEach(node=>node.remove());
 template.content.querySelectorAll("*").forEach(node=>[...node.attributes].forEach(attribute=>{
  if(attribute.name.startsWith("on")||/^\s*javascript:/i.test(attribute.value))node.removeAttribute(attribute.name);
 }));
 return template.innerHTML;
}

function toast(message,type="success"){
 const stack=document.getElementById("toasts"),item=document.createElement("div");
 item.className=`toast ${type}`;item.textContent=message;stack.append(item);
 setTimeout(()=>item.remove(),4000);
}
function loading(){
 app.innerHTML='<div class="admin-card"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
}
function access(){
 return obterAcessoAtual();
}
function canReview(){
 return temPermissao(access()?.admin,"noticias","publicar");
}
function isSuperAdmin(){
 return access()?.admin?.funcao==="super_admin";
}
function editorialLabel(status){
 return({rascunho:"Rascunho editorial",em_revisao:"Em revisão",ajustes_solicitados:"Ajustes solicitados",aprovado:"Aprovado"})[status]||status||"Rascunho editorial";
}
function requestLabel(status){
 return({pendente:"Aguardando revisão",ajustes_solicitados:"Ajustes solicitados",aprovado:"Aprovada",cancelado:"Cancelada"})[status]||status;
}

async function fetchApprovalRows(){
 const {data:requests,error}=await db.from("solicitacoes_aprovacao").select("*").order("enviado_em",{ascending:false}).limit(500);
 if(error)throw error;
 const ids=[...new Set((requests||[]).map(item=>item.noticia_id))];
 if(!ids.length)return[];
 const {data:news,error:newsError}=await db.from("noticias")
  .select("id,titulo,slug,autor,status,status_editorial,publicado_em,criado_por,conteudo_html,resumo,imagem_url,enviado_revisao_em")
  .in("id",ids);
 if(newsError)throw newsError;
 const byId=new Map((news||[]).map(item=>[item.id,item]));
 return(requests||[]).map(request=>({...request,noticia:byId.get(request.noticia_id)})).filter(item=>item.noticia);
}

async function renderApprovals(){
 const owner = listeners;
 if(!canReview()){toast("Seu perfil não possui permissão para revisar notícias.","error");return}
 loading();
 try{
  const rows=await fetchApprovalRows();
  if (owner?.signal.aborted) return;
  const pending=rows.filter(item=>item.status==="pendente").length;
  const authors=[...new Set(rows.map(item=>item.noticia.autor||"Sem autor"))].sort();
  app.innerHTML=`<section class="panel editorial-panel" aria-label="Fila de aprovação">
   <div class="cms-toolbar-v2">
    <label>Buscar<input id="approval-search" type="search" placeholder="Título da matéria"></label>
    <label>Status<select id="approval-status"><option value="">Todos os status</option><option value="pendente">Aguardando revisão</option><option value="ajustes_solicitados">Ajustes solicitados</option><option value="aprovado">Aprovadas</option><option value="cancelado">Canceladas</option></select></label>
    <label>Autor<select id="approval-author"><option value="">Todos os autores</option>${authors.map(author=>`<option>${esc(author)}</option>`).join("")}</select></label>
    <label>Data de envio<input id="approval-date" type="date"></label>
   </div>
   <div class="approval-summary"><span id="approval-count" role="status"></span>
    ${pending ? `<span class="status-pill pendente">${pending} aguardando revisão</span>` : ""}
   </div>
   <div class="table-wrap"><table class="cms-table"><thead><tr><th>Matéria</th><th>Autor</th><th>Status</th><th>Enviada em</th><th>Revisão</th></tr></thead>
   <tbody id="approval-rows">${rows.map(item=>`<tr data-search="${esc(item.noticia.titulo.toLowerCase())}" data-author="${esc(item.noticia.autor||"Sem autor")}" data-status="${item.status}" data-date="${item.enviado_em.slice(0,10)}">
    <td class="cms-title-cell"><strong>${esc(item.noticia.titulo)}</strong><small>${esc(item.noticia.slug)}</small></td>
    <td>${esc(item.noticia.autor||"Sem autor")}</td>
    <td><span class="status-pill ${esc(item.status)}">${esc(requestLabel(item.status))}</span></td>
    <td>${fmtDate(item.enviado_em)}</td>
    <td><div class="cms-actions"><button data-approval-preview="${item.noticia.id}">Prévia</button>${item.status==="pendente"?`<button class="primary-action" data-approval-review="${item.noticia.id}" ${item.enviado_por===access()?.user?.id&&!isSuperAdmin()?'disabled title="Sua matéria deve ser revisada por outra pessoa"':""}>${item.enviado_por===access()?.user?.id&&!isSuperAdmin()?"Aguardando outro revisor":"Revisar"}</button>`:""}${item.comentario?`<button data-approval-comment="${item.id}">Comentário</button>`:""}</div></td>
   </tr>`).join("")}</tbody></table></div>
  </section><div id="editorial-dialog"></div>`;
  const filter=()=>{
   const term=document.getElementById("approval-search").value.toLowerCase(),status=document.getElementById("approval-status").value;
   const author=document.getElementById("approval-author").value,date=document.getElementById("approval-date").value;
   let matches=0;
   app.querySelectorAll("#approval-rows tr[data-search]").forEach(row=>{
    row.hidden=!(row.dataset.search.includes(term)&&(!status||row.dataset.status===status)&&(!author||row.dataset.author===author)&&(!date||row.dataset.date===date));
    if(!row.hidden) matches++;
   });
   app.querySelector(".table-wrap").hidden=!matches;
   app.querySelector("#approval-count").textContent=matches
    ? `${matches} de ${rows.length} ${rows.length===1?"solicitação":"solicitações"}`
    : rows.length?"Nenhum resultado. Revise a busca ou os filtros.":"Nenhuma solicitação de aprovação.";
  };
  filter();
  ["approval-search","approval-status","approval-author","approval-date"].forEach(id=>document.getElementById(id).addEventListener("input",filter));
  app._approvalRows=rows;
 }catch(error){
  app.innerHTML=`<div class="admin-card empty-state"><strong>Não foi possível carregar aprovações</strong><p>${esc(error.message)}</p></div>`;
 }
}

function approvalItem(newsId){
 return(app._approvalRows||[]).find(item=>item.noticia.id===newsId&&item.status==="pendente")
  ||(app._approvalRows||[]).find(item=>item.noticia.id===newsId);
}
function openPreview(newsId){
 const item=approvalItem(newsId);if(!item)return;
 const news=item.noticia,dialog=document.getElementById("editorial-dialog");
 dialog.innerHTML=`<div class="cms-dialog-backdrop"><section class="cms-dialog editorial-preview" role="dialog" aria-modal="true" aria-label="Prévia da notícia">
  <button class="dialog-close" data-dialog-close aria-label="Fechar">&times;</button>
  <p class="eyebrow">Pré-visualização editorial</p><h2>${esc(news.titulo)}</h2>
  ${news.resumo?`<p class="article-subtitle">${esc(news.resumo)}</p>`:""}
  ${news.imagem_url?`<img src="${esc(news.imagem_url)}" alt="">`:""}
  <div class="editorial-copy">${safeArticleHtml(news.conteudo_html)||"<p>Sem conteúdo.</p>"}</div>
 </section></div>`;
}
function localDateTime(value){
 if(!value)return"";
 const date=new Date(value),offset=date.getTimezoneOffset();
 return new Date(date.getTime()-offset*60000).toISOString().slice(0,16);
}
function openReview(newsId){
 const item=approvalItem(newsId);if(!item)return;
 const dialog=document.getElementById("editorial-dialog");
 dialog.innerHTML=`<div class="cms-dialog-backdrop"><section class="cms-dialog" role="dialog" aria-modal="true" aria-label="Revisar notícia">
  <button class="dialog-close" data-dialog-close aria-label="Fechar">&times;</button>
  <p class="eyebrow">Revisão editorial</p><h2>${esc(item.noticia.titulo)}</h2>
  <label class="cms-field full"><span>Comentário para o redator</span><textarea id="review-comment" rows="5" placeholder="Obrigatório ao solicitar ajustes. Opcional na aprovação."></textarea></label>
  <label class="cms-field"><span>Data e horário de publicação</span><input id="review-published-at" type="datetime-local" value="${localDateTime(item.noticia.publicado_em)}"></label>
  <div class="dialog-actions">
   <button class="admin-button secondary" data-request-changes="${newsId}">Solicitar ajustes</button>
   <button class="admin-button secondary" data-approve-news="${newsId}">Aprovar</button>
   <button class="admin-button" data-publish-news="${newsId}">Aprovar e publicar</button>
  </div>
 </section></div>`;
}
async function reviewNews(newsId,decision,publish=false){
 const comment=document.getElementById("review-comment")?.value.trim()||null;
 if(decision==="solicitar_ajustes"&&!comment){toast("Informe quais ajustes o redator deve fazer.","error");return}
 const publication=document.getElementById("review-published-at")?.value;
 const {error}=await db.rpc("revisar_noticia",{
  p_noticia:newsId,p_decisao:decision,p_comentario:comment,p_publicar:publish,
  p_publicado_em:publication?new Date(publication).toISOString():null
 });
 if(error){toast(error.message,"error");return}
 document.getElementById("editorial-dialog").innerHTML="";
 toast(decision==="solicitar_ajustes"?"Matéria devolvida para ajustes.":publish?"Matéria aprovada e publicada.":"Matéria aprovada.");
 renderApprovals();
}

async function decorateNews(){
 const rows=[...document.querySelectorAll("#news-rows tr")];if(!rows.length)return;
 const ids=rows.map(row=>row.querySelector("[data-news-edit]")?.dataset.newsEdit).filter(Boolean);
 if(!ids.length)return;
 const {data}=await db.from("noticias").select("id,status_editorial,criado_por").in("id",ids);
 const states=new Map((data||[]).map(item=>[item.id,item]));
 rows.forEach(row=>{
  const edit=row.querySelector("[data-news-edit]"),item=states.get(edit?.dataset.newsEdit),status=item?.status_editorial;
  if(!status||row.querySelector(".editorial-status"))return;
  row.querySelector(".cms-title-cell small")?.insertAdjacentHTML("afterend",`<span class="editorial-status ${status}">${esc(editorialLabel(status))}</span>`);
  if(!isSuperAdmin()&&item.criado_por===access()?.user?.id&&status==="em_revisao"){
   edit.disabled=true;edit.title="A matéria está bloqueada durante a revisão";
  }
 });
}

export async function decorateNewsForm(form, currentNewsId, news){
 if(!form||form.dataset.editorialReady)return;
 form.dataset.editorialReady="1";
 const actions=form.querySelector(".cms-sticky-actions");
 const state=news?.status_editorial||"rascunho";
 const publishButton=actions.querySelector('[data-save-status="publicado"]');
 const directPublish=isSuperAdmin();
 if(publishButton){
  publishButton.hidden=!directPublish&&(!canReview()||state!=="aprovado");
  const updateAction=()=>{
   const {publicacao_data,publicacao_hora}=form.elements;
   const when=publicationIso(publicacao_data.value,publicacao_hora.value);
   publishButton.textContent=when&&Date.parse(when)>Date.now()?"Agendar publicação":directPublish?"Publicar agora":"Publicar";
  };
  form.elements.publicacao_data.addEventListener("input",updateAction);
  form.elements.publicacao_hora.addEventListener("input",updateAction);
  updateAction();
 }
 const info=document.createElement("div");info.className="editorial-form-state";
 info.innerHTML=`<div><span>Fluxo editorial</span><strong>${esc(editorialLabel(state))}</strong></div>`;
 actions.before(info);
 const maySubmit=temPermissao(access()?.admin,"noticias","editar")&&
  (!currentNewsId||access()?.admin?.funcao!=="redator"||news?.criado_por===access()?.user?.id);
 if(!directPublish&&maySubmit&&["rascunho","ajustes_solicitados"].includes(state)&&news?.status==="rascunho"){
  const send=document.createElement("button");send.type="submit";send.className="admin-button";send.dataset.sendApproval=currentNewsId||"new";send.textContent="Enviar para aprovação";
  actions.insertBefore(send,actions.querySelector('[data-save-status="publicado"]'));
  info.insertAdjacentHTML("beforeend","<p>O envio para aprovação também salva suas alterações.</p>");
 }
 if(!directPublish&&news?.criado_por===access()?.user?.id&&state==="em_revisao"){
  form.dataset.locked="true";
  form.querySelectorAll("input,textarea,select,button").forEach(field=>{if(!field.hasAttribute("data-back-news")&&!field.hasAttribute("data-preview"))field.disabled=true});
  form.querySelector("#editor")?.classList.add("editor-locked");
  window.euamouraniaEditor?.disable?.();
  form.querySelector("[data-back-news]").textContent="Voltar à lista";
  form.prepend(info);
  info.insertAdjacentHTML("beforeend","<p>A edição está bloqueada enquanto a matéria estiver em revisão.</p>");
 }
 if(currentNewsId){
  const {data:latest}=await db.from("solicitacoes_aprovacao").select("status,comentario,revisado_em").eq("noticia_id",currentNewsId).order("enviado_em",{ascending:false}).limit(1).maybeSingle();
  if(latest?.comentario)info.insertAdjacentHTML("beforeend",`<p><strong>Comentário da revisão</strong> ${esc(latest.comentario)}</p>`);
 }
}

async function sendForApproval(newsId,{afterSave=false}={}){
 const {error}=await db.rpc("enviar_noticia_revisao",{p_noticia:newsId});
 if(error){toast((afterSave?"Rascunho salvo. Não foi possível enviar para aprovação. ":"")+error.message,"error");return false}
 toast("Matéria enviada para aprovação.");
 if(!afterSave)document.querySelector("[data-back-news]")?.click();
 return true;
}

function variation(current,previous){
 if(!previous)return current?"+100%":"0%";
 const value=((current-previous)/previous)*100;
 return`${value>=0?"+":""}${value.toFixed(1)}%`;
}
function rankList(rows,label,value="total"){
 return(rows||[]).map((row,index)=>`<div class="rank-item"><span>${index+1}</span><strong>${esc(row[label]||"Não identificado")}</strong><small>${Number(row[value]||0).toLocaleString("pt-BR")}</small></div>`).join("")||'<div class="empty-state">Sem dados no período.</div>';
}
function slugNoticiaPagina(pagina=""){const match=String(pagina||"").match(/^\/noticias\/([^/?#]+)/);return match?decodeURIComponent(match[1]):null}
async function mergeNewsPageViews(resources=[],pages=[]){
 const grouped=new Map((resources||[]).map(item=>[`${item.tipo}:${item.id}`,{...item,total:Number(item.total||0)}]));
 const counts=new Map();
 (pages||[]).forEach(page=>{const slug=slugNoticiaPagina(page.pagina);if(slug)counts.set(slug,(counts.get(slug)||0)+Number(page.total||0))});
 const slugs=[...counts.keys()];
 if(!slugs.length)return[...grouped.values()].sort((a,b)=>b.total-a.total);
 const {data,error}=await db.from("noticias").select("id,slug").in("slug",slugs);
 if(error)throw error;
 (data||[]).forEach(news=>{
  const key=`noticia:${news.id}`,current=grouped.get(key)||{tipo:"noticia",id:news.id,evento:"page_view",total:0};
  current.total=Math.max(Number(current.total||0),counts.get(news.slug)||0);
  current.evento="page_view";
  grouped.set(key,current);
 });
 return[...grouped.values()].sort((a,b)=>b.total-a.total);
}
async function consolidatedNewsAudience(startString,endString){
 const startIso=`${startString}T00:00:00-03:00`,endDate=new Date(`${endString}T00:00:00-03:00`);
 endDate.setDate(endDate.getDate()+1);
 const {data,error}=await db.from("analytics_eventos")
  .select("tipo,pagina,recurso_tipo,recurso_id")
  .in("tipo",["page_view","noticia_view"])
  .gte("criado_em",startIso).lt("criado_em",endDate.toISOString()).limit(10000);
 if(error)throw error;
 const byId=new Map(),bySlug=new Map();
 (data||[]).forEach(item=>{
  if(item.tipo==="noticia_view"&&item.recurso_id){
   byId.set(item.recurso_id,(byId.get(item.recurso_id)||0)+1);
   return;
  }
  if(item.tipo==="page_view"){
   const slug=slugNoticiaPagina(item.pagina);
   if(slug)bySlug.set(slug,(bySlug.get(slug)||0)+1);
  }
 });
 const ids=[...byId.keys()],slugs=[...bySlug.keys()],newsById=new Map(),newsBySlug=new Map();
 if(ids.length){
  const {data:rows}=await db.from("noticias").select("id,titulo,slug").in("id",ids);
  (rows||[]).forEach(item=>newsById.set(item.id,item));
 }
 if(slugs.length){
  const {data:rows}=await db.from("noticias").select("id,titulo,slug").in("slug",slugs);
  (rows||[]).forEach(item=>{newsById.set(item.id,item);newsBySlug.set(item.slug,item)});
 }
 bySlug.forEach((total,slug)=>{
  const news=newsBySlug.get(slug);
  if(news)byId.set(news.id,Math.max(byId.get(news.id)||0,total));
 });
 const ranking=[...byId.entries()].map(([id,total])=>{
  const news=newsById.get(id);
  return{tipo:"noticia",id,nome:news?.titulo||"Noticia removida",slug:news?.slug,total};
 }).filter(item=>item.total>0).sort((a,b)=>b.total-a.total);
 return{total:ranking.reduce((sum,item)=>sum+Number(item.total||0),0),ranking};
}
async function resourceNames(resources=[]){
 const config={noticia:["noticias","titulo"],guia:["guia_comercial","nome"],evento:["eventos","titulo"],evento_principal:["eventos_principais","nome"],evento_edicao:["eventos_edicoes","titulo"],turismo:["turismo","nome"],iniciativa:["iniciativas_comunitarias","titulo"],link:["links","titulo"]};
 const map=new Map();
 await Promise.all(Object.entries(config).map(async([type,[table,label]])=>{
  const ids=[...new Set(resources.filter(item=>item.tipo===type).map(item=>item.id).filter(Boolean))];
  if(!ids.length)return;
  const select = type === "evento_edicao" ? `id,${label},slug,ano,eventos_principais(slug,nome)` : `id,${label},slug`;
  const {data}=await db.from(table).select(select).in("id",ids);
  (data||[]).forEach(item=>map.set(`${type}:${item.id}`,{nome:item[label],slug:item.slug,ano:item.ano,eventoSlug:item.eventos_principais?.slug,eventoNome:item.eventos_principais?.nome}));
 }));
 return resources.map(item=>({...item,...(map.get(`${item.tipo}:${item.id}`)||{nome:"Conteúdo removido"})}));
}
function completeDailySeries(start,end,series=[],field="visualizacoes"){
 const values=new Map((series||[]).map(item=>[item.dia,Number(item[field]??item.visualizacoes??0)]));
 const result=[],cursor=new Date(`${start}T12:00:00Z`),last=new Date(`${end}T12:00:00Z`);
 while(cursor<=last){
  const day=cursor.toISOString().slice(0,10);
  result.push({dia:day,visualizacoes:values.get(day)||0});
  cursor.setUTCDate(cursor.getUTCDate()+1);
 }
 return result;
}
function fmtDuration(seconds){
 const s=Math.round(Number(seconds||0));
 if(!s||s<1)return"—";
 if(s<60)return`${s}s`;
 const m=Math.floor(s/60),rem=s%60;
 return rem?`${m}m ${String(rem).padStart(2,"0")}s`:`${m}m`;
}
function fmtShortDay(iso=""){
 const p=String(iso||"").split("-");
 return p.length===3?`${p[2]}/${p[1]}`:String(iso||"");
}
function fmtFullDay(iso=""){
 const p=String(iso||"").split("-");
 return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:String(iso||"");
}
function getAudienceScope(){
 const val=sessionStorage.getItem("audience-scope")||"all";
 return["all","site","app"].includes(val)?val:"all";
}
function getChartType(key,fallback="area"){
 const val=sessionStorage.getItem(`audience-chart-type-${key}`)||fallback;
 return["area","line","bar"].includes(val)?val:fallback;
}
function getChartShowAvg(){
 return sessionStorage.getItem("audience-chart-avg")!=="0";
}
function getChartShowValues(periodDays=30){
 const raw=sessionStorage.getItem("audience-chart-values");
 return raw===null?periodDays<=10:raw==="1";
}
function getAppMetric(){
 const val=sessionStorage.getItem("audience-app-metric")||"views";
 return["views","opens","actions"].includes(val)?val:"views";
}
function buildDailySeries(start,end,series=[]){
 const map=new Map((series||[]).map(item=>[item.dia,{
  site:Number(item.visualizacoes||0),
  app:Number(item.app||0),
  total:Number(item.total??(Number(item.visualizacoes||0)+Number(item.app||0)))
 }]));
 const result=[],cursor=new Date(`${start}T12:00:00Z`),last=new Date(`${end}T12:00:00Z`);
 while(cursor<=last){
  const dia=cursor.toISOString().slice(0,10),entry=map.get(dia)||{site:0,app:0,total:0};
  result.push({dia,label:fmtShortDay(dia),fullLabel:fmtFullDay(dia),...entry});
  cursor.setUTCDate(cursor.getUTCDate()+1);
 }
 return result;
}
function buildAppDailySeries(start,end,daily=[]){
 const map=new Map((daily||[]).map(item=>[item.dia,{
  views:Number(item.views||0),
  opens:Number(item.opens||0),
  actions:Number(item.actions||0)
 }]));
 const result=[],cursor=new Date(`${start}T12:00:00Z`),last=new Date(`${end}T12:00:00Z`);
 while(cursor<=last){
  const dia=cursor.toISOString().slice(0,10),entry=map.get(dia)||{views:0,opens:0,actions:0};
  result.push({dia,label:fmtShortDay(dia),fullLabel:fmtFullDay(dia),...entry});
  cursor.setUTCDate(cursor.getUTCDate()+1);
 }
 return result;
}
function chart(series=[],showValues=false){
 const max=Math.max(1,...series.map(item=>Number(item.visualizacoes||0)));
 return`<div class="audience-chart ${showValues?"show-values":""}" aria-label="Visualizações por dia">${series.map(item=>`<div class="audience-bar-wrap"><button type="button" class="audience-column" data-chart-bar title="${esc(item.dia)}: ${item.visualizacoes} visualizações" aria-label="${esc(item.dia)}: ${item.visualizacoes} visualizações"><strong class="audience-bar-value">${Number(item.visualizacoes||0).toLocaleString("pt-BR")}</strong><span class="audience-bar" style="height:${Math.max(4,Math.round(item.visualizacoes/max*150))}px"></span></button><small>${esc(item.dia.slice(5))}</small></div>`).join("")||'<div class="empty-state">Sem visualizações no período.</div>'}</div>`;
}
function chartControlsHtml(chartId,activeType,{modes=null,activeMode="",metrics=null,activeMetric="",showAvg=true,showValues=false,types=["area","line","bar"],showOptions=true}={}){
 const typeLabels={area:"Área",line:"Linha",bar:"Barras"};
 const modeHtml=modes?`<div class="audience-chart-modes" role="group" aria-label="Série do gráfico">${modes.map(([m,l])=>`<button type="button" class="${activeMode===m?"active":""}" data-chart-mode="${m}">${esc(l)}</button>`).join("")}</div>`:"";
 const metricHtml=metrics?`<div class="audience-chart-modes" role="group" aria-label="Métrica do aplicativo">${metrics.map(([m,l])=>`<button type="button" class="${activeMetric===m?"active":""}" data-app-metric="${m}">${esc(l)}</button>`).join("")}</div>`:"";
 const typeHtml=`<div class="audience-chart-modes is-type" role="group" aria-label="Tipo de gráfico">${types.map(t=>`<button type="button" class="${activeType===t?"active":""}" data-chart-type="${esc(chartId)}:${t}" title="Exibir como ${typeLabels[t]}">${ICONS[t]||""}<span>${typeLabels[t]}</span></button>`).join("")}</div>`;
 const optsHtml=showOptions?`<div class="audience-chart-toggles"><button type="button" class="audience-chip-toggle ${showAvg?"active":""}" data-chart-opt="avg" aria-pressed="${showAvg?"true":"false"}">Média</button><button type="button" class="audience-chip-toggle ${showValues?"active":""}" data-chart-opt="values" aria-pressed="${showValues?"true":"false"}">Valores</button></div>`:"";
 return`<div class="audience-chart-controls">${modeHtml}${metricHtml}${typeHtml}${optsHtml}</div>`;
}
function renderMainChartBody(scope="all"){
 if(!audienceData)return"";
 const periodDays=audienceData.periodDays||30;
 const type=getChartType("main","area");
 const showAvg=getChartShowAvg();
 const showValues=getChartShowValues(periodDays);
 const fullSeries=audienceData.fullDailySeries||[];
 if(scope==="site"){
  return renderInteractiveChart({
   id:"main",type,dual:false,primaryLabel:"Site euamourania.com.br",primaryColor:"#1e6b73",unit:"visualizações",
   showAvg,showValues,ariaLabel:"Visualizações diárias no site",
   points:fullSeries.map(d=>({label:d.label,fullLabel:d.fullLabel,primary:d.site,total:d.site}))
  });
 }
 if(scope==="app"){
  return renderAppChartBody("main");
 }
 const rawMode=sessionStorage.getItem("audience-chart-mode")||"compare";
 const mode=["compare","total","site","app"].includes(rawMode)?rawMode:"compare";
 if(mode==="compare"){
  return renderInteractiveChart({
   id:"main",type,dual:true,primaryLabel:"Site",secondaryLabel:"App Viva Urânia",primaryColor:"#1e6b73",secondaryColor:"#f26722",unit:"visualizações",
   showAvg,showValues,ariaLabel:"Comparativo diário Site versus App",
   points:fullSeries.map(d=>({label:d.label,fullLabel:d.fullLabel,primary:d.site,secondary:d.app,total:d.total}))
  });
 }
 const meta={
  total:{label:"Total (Site + App)",color:"#30494a",field:"total"},
  site:{label:"Site",color:"#1e6b73",field:"site"},
  app:{label:"App Viva Urânia",color:"#f26722",field:"app"}
 }[mode];
 return renderInteractiveChart({
  id:"main",type,dual:false,primaryLabel:meta.label,primaryColor:meta.color,unit:"visualizações",
  showAvg,showValues,ariaLabel:`Evolução diária — ${meta.label}`,
  points:fullSeries.map(d=>({label:d.label,fullLabel:d.fullLabel,primary:d[meta.field],total:d[meta.field]}))
 });
}
function renderAppChartBody(chartId="app"){
 const appDaily=audienceData?.appDailySeries||[];
 const metric=getAppMetric();
 const type=getChartType(chartId==="main"?"main":"app","area");
 const showAvg=getChartShowAvg();
 const showValues=getChartShowValues(audienceData?.periodDays||30);
 const cfg={
  views:{label:"Conteúdos vistos no App",unit:"visualizações",color:"#f26722"},
  opens:{label:"Aberturas do App",unit:"aberturas",color:"#d97706"},
  actions:{label:"Ações comerciais no App",unit:"ações",color:"#1e6b73"}
 }[metric];
 return renderInteractiveChart({
  id:chartId,type,dual:false,primaryLabel:cfg.label,primaryColor:cfg.color,unit:cfg.unit,
  showAvg,showValues,ariaLabel:`Evolução diária no App — ${cfg.label}`,
  points:appDaily.map(d=>({label:d.label,fullLabel:d.fullLabel,primary:d[metric],total:d[metric]})),
  emptyText:"Sem atividade registrada no aplicativo neste período."
 });
}
function renderGa4ChartBody(){
 const gaDaily=audienceData?.gaDailySeries||[];
 const type=getChartType("ga4","line");
 const showAvg=getChartShowAvg();
 const showValues=getChartShowValues(audienceData?.periodDays||30);
 return renderInteractiveChart({
  id:"ga4",type,dual:false,primaryLabel:"Google Analytics 4",primaryColor:"#2563eb",unit:"visualizações",
  showAvg,showValues,compact:true,ariaLabel:"Visualizações diárias registradas pelo GA4",
  points:gaDaily.map(d=>({label:d.label,fullLabel:d.fullLabel,primary:d.visualizacoes,total:d.visualizacoes})),
  emptyText:"O GA4 ainda não possui série diária no período."
 });
}
function renderPeakChartBody(horariosPico,scope="all"){
 const horas=horariosPico?.horas||[];
 const type=getChartType("peak","bar");
 const field=scope==="site"?"site":scope==="app"?"app":"total";
 const color=scope==="app"?"#f26722":scope==="site"?"#1e6b73":"#30494a";
 const label=scope==="app"?"App Viva Urânia":scope==="site"?"Site":"Site + App";
 return renderInteractiveChart({
  id:"peak",type,dual:false,primaryLabel:label,primaryColor:color,unit:"visualizações",
  showAvg:true,showValues:false,compact:true,ariaLabel:`Acessos por hora do dia (${label})`,
  points:horas.map(h=>({
   label:`${String(h.hora).padStart(2,"0")}h`,
   fullLabel:`${String(h.hora).padStart(2,"0")}h00 – ${String(h.hora).padStart(2,"0")}h59`,
   primary:Number(h[field]||0),
   total:Number(h[field]||0)
  }))
 });
}
async function googleAudience(start,end){
 const {data:{session}}=await db.auth.getSession();
 if(!session?.access_token)return{error:"Sessão administrativa não encontrada."};
 const response=await fetch(`/api/google-audience?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,{
  headers:{Authorization:`Bearer ${session.access_token}`,Accept:"application/json"}
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)return{error:data.error||"Integração Google indisponível."};
 return data;
}
const percent=value=>`${(Number(value||0)*100).toFixed(1).replace(".",",")}%`;
function googlePanels(google){
 if(google?.error)return`<section class="panel wide google-status error"><h2>Google Analytics 4 e Search Console</h2><p>${esc(google.error)}</p></section>`;
 const ga=google?.ga4||{},search=google?.searchConsole||{},summary=ga.summary||{},searchSummary=search.summary||{};
 const gaError=ga.error?`<div class="integration-warning"><strong>Google Analytics:</strong> ${esc(ga.error)}</div>`:"";
 const searchError=search.error?`<div class="integration-warning"><strong>Search Console:</strong> ${esc(search.error)}</div>`:"";
 const hasDaily=(ga.daily||[]).length>0;
 const gaType=getChartType("ga4","line");
 return`<section class="panel wide google-status"><div class="google-heading"><div><h2>Google Analytics 4 e Search Console</h2><p>Dados externos do site coletados diretamente das APIs oficiais do Google.</p></div><span>Atualização com cache de 10 minutos</span></div>${gaError}${searchError}
  <div class="google-metrics">
   <article><span>Usuários ativos</span><strong>${Number(summary.activeUsers||0).toLocaleString("pt-BR")}</strong></article>
   <article><span>Sessões</span><strong>${Number(summary.sessions||0).toLocaleString("pt-BR")}</strong></article>
   <article><span>Visualizações GA4</span><strong>${Number(summary.screenPageViews||0).toLocaleString("pt-BR")}</strong></article>
   <article><span>Tempo médio sessão</span><strong>${fmtDuration(summary.averageSessionDuration)}</strong></article>
   <article><span>Taxa de engajamento</span><strong>${percent(summary.engagementRate)}</strong></article>
   <article><span>Cliques no Google</span><strong>${Number(searchSummary.clicks||0).toLocaleString("pt-BR")}</strong></article>
   <article><span>Impressões no Google</span><strong>${Number(searchSummary.impressions||0).toLocaleString("pt-BR")}</strong></article>
   <article><span>CTR da pesquisa</span><strong>${percent(searchSummary.ctr)}</strong></article>
  </div>
  ${hasDaily?`<div class="google-chart"><div class="audience-subchart-head"><h3>Visualizações registradas pelo GA4</h3>${chartControlsHtml("ga4",gaType,{showOptions:false})}</div><div id="audience-ga4-chart">${renderGa4ChartBody()}</div></div>`:""}
 </section>
 <section class="panel"><header class="panel-header"><h2>Páginas no GA4</h2></header>${(ga.pages||[]).map((item,index)=>{const views=Number(item.screenPageViews||0);const avgSec=views>0&&Number(item.userEngagementDuration||0)>0?Number(item.userEngagementDuration)/views:0;return`<div class="rank-item"><span>${index+1}</span><div><strong>${esc(item.pagePath)}</strong>${avgSec?`<small>Tempo médio ${fmtDuration(avgSec)}</small>`:""}</div><small>${views.toLocaleString("pt-BR")}</small></div>`;}).join("")||'<div class="empty-state">O GA4 ainda não possui dados.</div>'}</section>
 <section class="panel"><header class="panel-header"><h2>Canais de aquisição</h2></header>${(ga.channels||[]).map((item,index)=>`<div class="rank-item"><span>${index+1}</span><strong>${esc(item.sessionDefaultChannelGroup||"Não identificado")}</strong><small>${Number(item.sessions||0).toLocaleString("pt-BR")} sessões</small></div>`).join("")||'<div class="empty-state">Sem dados de aquisição.</div>'}</section>
 <section class="panel"><header class="panel-header"><h2>Consultas no Google</h2></header>${(search.queries||[]).map((item,index)=>`<div class="rank-item"><span>${index+1}</span><div><strong>${esc(item.item)}</strong><small>Posição média ${Number(item.position||0).toFixed(1)}</small></div><small>${item.clicks} cliques · ${item.impressions} impressões</small></div>`).join("")||'<div class="empty-state">O Search Console ainda não retornou consultas.</div>'}</section>
 <section class="panel"><header class="panel-header"><h2>Páginas na Pesquisa Google</h2></header>${(search.pages||[]).map((item,index)=>`<div class="rank-item"><span>${index+1}</span><div><strong>${esc(item.item.replace("https://euamourania.com.br","")||"/")}</strong><small>CTR ${percent(item.ctr)}</small></div><small>${item.clicks} cliques</small></div>`).join("")||'<div class="empty-state">Sem páginas no período.</div>'}</section>`;
}
const fmt=value=>Number(value||0).toLocaleString("pt-BR");
const typeLabel={noticia:"Notícia",guia:"Guia",turismo:"Turismo",evento:"Agenda",evento_principal:"Evento principal",evento_edicao:"Edição de evento",link:"Link"};
function contentUrl(item){
 if(item.tipo==="noticia"&&item.slug)return`/noticias/${encodeURIComponent(item.slug)}`;
 if(item.tipo==="guia"&&item.slug)return`/guia/${encodeURIComponent(item.slug)}/`;
 if(item.tipo==="turismo"&&item.slug)return`/turismo/${encodeURIComponent(item.slug)}/`;
 if(item.tipo==="evento_principal"&&item.slug)return`/eventos/${encodeURIComponent(item.slug)}`;
 if(item.tipo==="evento_edicao"&&item.eventoSlug&&item.ano)return`/eventos/${encodeURIComponent(item.eventoSlug)}/${encodeURIComponent(item.ano)}`;
 return null;
}
function compactRank(rows=[],label,value="total",limit=6){
 return rows.slice(0,limit).map((row,index)=>`<div class="audience-rank-row"><span>${index+1}</span><div><strong>${esc(row[label]||"Não identificado")}</strong></div><small>${fmt(row[value])}</small></div>`).join("")||'<div class="empty-state">Sem dados no período.</div>';
}
function contentCard(item,index,total=1){
 const share=total?Math.round((Number(item.total||0)/total)*100):0,url=contentUrl(item);
 return`<article class="audience-content-card"><span>${index+1}</span><div><p>${esc(typeLabel[item.tipo]||item.tipo||"Conteúdo")}</p><h3>${esc(item.nome||"Conteúdo removido")}</h3><small>${fmt(item.total)} interação(ões) · ${share}% do ranking</small></div>${url?`<a href="${url}" target="_blank" rel="noopener">Abrir</a>`:""}</article>`;
}
function audienceTable(headers=[],rows=[],empty="Sem dados no período."){
 const hasRows=Array.isArray(rows)?rows.length:Boolean(rows),body=Array.isArray(rows)?rows.join(""):rows;
 return`<div class="audience-table-wrap"><table class="audience-table"><thead><tr>${headers.map(item=>`<th>${esc(item)}</th>`).join("")}</tr></thead><tbody>${hasRows?body:`<tr><td colspan="${headers.length}"><div class="empty-state compact">${esc(empty)}</div></td></tr>`}</tbody></table></div>`;
}
function contentRows(items=[],total=1,limit=12){
 return items.slice(0,limit).map((item,index)=>{
  const share=total?Math.round((Number(item.total||0)/total)*100):0,url=contentUrl(item);
  return`<tr><td><span class="audience-position">${index+1}</span></td><td><strong class="audience-ellipsis" title="${esc(item.nome||"Conteúdo removido")}">${esc(item.nome||"Conteúdo removido")}</strong></td><td><span class="audience-badge">${esc(typeLabel[item.tipo]||item.tipo||"Conteúdo")}</span></td><td>${fmt(item.total)}</td><td>${share}%</td><td>${url?`<a class="audience-open-link" href="${url}" target="_blank" rel="noopener">Abrir</a>`:"—"}</td></tr>`;
 }).join("");
}
function simpleRows(rows=[],label,value="total",limit=8){
 return rows.slice(0,limit).map((row,index)=>`<tr><td><span class="audience-position">${index+1}</span></td><td><strong class="audience-ellipsis" title="${esc(row[label]||"Não identificado")}">${esc(row[label]||"Não identificado")}</strong></td><td>${fmt(row[value])}</td></tr>`);
}
function barRows(rows=[],label,value="total",limit=6){
 const max=Math.max(1,...rows.map(item=>Number(item[value]||0)));
 return rows.slice(0,limit).map((row,index)=>`<div class="audience-bar-rank"><div><span>${index+1}</span><strong class="audience-ellipsis" title="${esc(row[label]||"Não identificado")}">${esc(row[label]||"Não identificado")}</strong><small>${fmt(row[value])}</small></div><i style="width:${Math.max(4,Math.round(Number(row[value]||0)/max*100))}%"></i></div>`).join("")||'<div class="empty-state compact">Sem dados no período.</div>';
}
function metricKpi([label,value,change,help]){
 const current=String(change||"0%"),down=current.startsWith("-"),neutral=current==="0%"||current==="—"||current==="Novo";
 const formatted=typeof value==="string"?value:fmt(value);
 return`<article class="audience-kpi metric-card">
  <span>${esc(label)}</span><strong${formatted==="Sem dados"?' class="no-data"':""}>${esc(formatted)}</strong>
  ${current==="—"?"":`<small class="${down?"down":neutral?"":"up"}">${neutral?"":down?"↓":"↑"} ${esc(current)}</small>`}
  ${help?`<em>${esc(help)}</em>`:""}
 </article>`;
}
async function countRows(table,build=query=>query){
 const {count,error}=await build(db.from(table).select("*",{count:"exact",head:true}));
 if(error)throw error;
 return count||0;
}
async function listRows(table,select,build=query=>query){
 const {data,error}=await build(db.from(table).select(select));
 if(error)throw error;
 return data||[];
}
async function safeCountRows(table,build=query=>query){
 try{return await countRows(table,build)}catch(error){console.warn(`Audiência do app: ${table} indisponível.`,error?.message||error);return 0}
}
async function safeListRows(table,select,build=query=>query){
 try{return await listRows(table,select,build)}catch(error){console.warn(`Audiência do app: ${table} indisponível.`,error?.message||error);return []}
}
function isAppAudienceEvent(item){
 const tipo=String(item?.tipo||"");
 const pagina=String(item?.pagina||"");
 const origem=String(item?.origem||"");
 const dispositivo=String(item?.dispositivo||"").toLowerCase();
 const meta=item?.metadados||{};
 return dispositivo==="ios"||dispositivo==="android"||
  origem==="app"||pagina==="/app"||pagina.startsWith("/app/")||
  Boolean(item?.app_version)||Boolean(item?.anonymous_id)||
  Boolean(item?.notification_id)||meta?.origem==="app"||
  ["app_open","app_screen_view","empresa_view","empresa_whatsapp_click","empresa_phone_click","empresa_map_click","turismo_view","turismo_map_click","evento_view","noticia_view","favorite_add","favorite_remove","search","notification_open","share_click","telefone_util_view","telefone_util_call_click","telefone_util_whatsapp_click","ai_guide_question","ai_guide_itinerary_create","itinerary_save","itinerary_share"].includes(tipo);
}
async function appAudience(startString,endString){
 const admin=(access()||await exigirAdministrador())?.admin;
 if(!temPermissao(admin,"insights","ler")){
  return{available:false,error:"Seu perfil nao possui permissao para consultar audiência."};
 }
 const startIso=`${startString}T00:00:00-03:00`,endNextDate=new Date(`${endString}T00:00:00-03:00`);
 endNextDate.setDate(endNextDate.getDate()+1);
 const endIso=endNextDate.toISOString();
 try{
  const [audienceResult,ativos,ativosPeriodo,android,ios,tokens,notifications,failures]=await Promise.all([
   db.rpc("obter_audiencia_app",{p_inicio:startString,p_fim:endString}),
   safeCountRows("app_push_tokens",query=>query.eq("ativo",true)),
   safeCountRows("app_push_tokens",query=>query.eq("ativo",true).gte("visto_em",startIso)),
   safeCountRows("app_push_tokens",query=>query.eq("ativo",true).eq("plataforma","android")),
   safeCountRows("app_push_tokens",query=>query.eq("ativo",true).eq("plataforma","ios")),
   safeListRows("app_push_tokens","plataforma,app_version,locale,ativo,visto_em,criado_em",query=>query.eq("ativo",true).order("visto_em",{ascending:false}).limit(1000)),
   temPermissao(admin,"notificacoes","ler")?safeListRows("app_notificacoes","titulo,status,plataforma,total_destinatarios,total_aceitos,total_erros,cliques,enviado_em,criado_em",query=>query.gte("criado_em",startIso).lt("criado_em",endIso).order("criado_em",{ascending:false}).limit(80)):Promise.resolve([]),
   temPermissao(admin,"notificacoes","ler")?safeCountRows("app_push_falhas",query=>query.gte("criado_em",startIso).lt("criado_em",endIso)):Promise.resolve(0)
  ]);
  if(audienceResult.error)throw audienceResult.error;
  const audience=audienceResult.data||{},summary=audience.summary||{},previous=audience.previous||{};
  const versions=new Map(),locales=new Map();
  tokens.forEach(item=>{
   const version=item.app_version||"Sem versao";
   versions.set(version,(versions.get(version)||0)+1);
   const locale=item.locale||"Nao informado";
   locales.set(locale,(locales.get(locale)||0)+1);
  });
  const sent=notifications.filter(item=>item.status==="enviado").length;
  const accepted=notifications.reduce((sum,item)=>sum+Number(item.total_aceitos||0),0);
  const recipients=notifications.reduce((sum,item)=>sum+Number(item.total_destinatarios||0),0);
  const errors=notifications.reduce((sum,item)=>sum+Number(item.total_erros||0),0);
  const clicks=notifications.reduce((sum,item)=>sum+Number(item.cliques||0),0);
  const searches=(audience.searches||[]).map(item=>({label:item.label,total:Number(item.total||0)}));
  const zeroSearches=(audience.searches||[]).filter(item=>Number(item.withoutResults||0)>0).map(item=>({label:item.label,total:Number(item.withoutResults||0)}));
  return{available:true,ativos,ativosPeriodo,platforms:{android,ios},previous,daily:audience.daily||[],startString,endString,
   accountsTotal:Number(summary.accountsTotal||0),accountsCreated:Number(summary.accountsCreated||0),activeSignedAccounts:Number(summary.activeSignedAccounts||0),
   activeVisitors:Number(summary.activeDevices||0),sessions:Number(summary.sessions||0),opens:Number(summary.opens||0),views:Number(summary.views||0),commercialActions:Number(summary.commercialActions||0),
   favorites:Number(summary.favorites||0),favoriteRemovals:Number(summary.favoriteRemovals||0),searchCount:Number(summary.searches||0),zeroSearchCount:zeroSearches.reduce((sum,item)=>sum+item.total,0),notificationOpens:Number(summary.notificationOpens||0),
   shareCount:Number(summary.shares||0),aiQuestions:Number(summary.aiQuestions||0),aiItineraries:Number(summary.aiItineraries||0),itinerarySaves:Number(summary.itinerarySaves||0),usefulPhoneActions:Number(summary.usefulPhoneActions||0),
   viewsByType:(audience.viewsByType||[]).filter(item=>Number(item.total||0)>0),topNews:audience.topNews||[],topSearches:searches,zeroSearches,screens:audience.screens||[],shareTypes:audience.shareTypes||[],usefulContacts:audience.usefulContacts||[],companies:audience.companies||[],
   versions:[...versions.entries()].map(([label,total])=>({label,total})).sort((a,b)=>b.total-a.total),
   locales:[...locales.entries()].map(([label,total])=>({label,total})).sort((a,b)=>b.total-a.total),
   notifications,sent,accepted,recipients,errors,clicks,failures};
 }catch(error){
  return{available:false,error:error.message};
 }
}
function appRank(rows=[],limit=5){
 return rows.slice(0,limit).map((item,index)=>`<div class="audience-rank-row"><span>${index+1}</span><div><strong>${esc(item.label)}</strong></div><small>${fmt(item.total)}</small></div>`).join("")||'<div class="empty-state">Sem dados do app.</div>';
}
function companyPerformanceRows(rows=[],query=""){
 const q=query.trim().toLowerCase();
 const filtered=(rows||[]).filter(item=>!q||String(item.nome||"").toLowerCase().includes(q));
 return filtered.map((item,index)=>{
  const actions=Number(item.acoes??(Number(item.whatsapp||0)+Number(item.ligacoes||0)+Number(item.rotas||0)));
  return`<tr>
   <td><span class="audience-position">${index+1}</span></td>
   <td><strong class="audience-ellipsis" title="${esc(item.nome||"Empresa")}">${esc(item.nome||"Empresa")}</strong></td>
   <td>${fmt(item.impressoes)}</td><td>${fmt(item.visualizacoes)}</td>
   <td>${fmt(item.whatsapp)}</td><td>${fmt(item.ligacoes)}</td><td>${fmt(item.rotas)}</td>
   <td><strong>${fmt(actions)}</strong></td>
  </tr>`;
 }).join("")||'<tr><td colspan="8"><div class="empty-state compact">Sem interações de empresas no período.</div></td></tr>';
}
function appStatusLabel(status){
 return({rascunho:"Rascunho",enviando:"Enviando",enviado:"Enviado",falhou:"Falhou",cancelado:"Cancelado"})[status]||status||"Sem status";
}
function appTrendBadge(cur,prev){
 if(prev===undefined||prev===null)return"";
 const v=variation(cur,prev),down=v.startsWith("-"),neutral=v==="0%"||v==="Novo";
 return`<span class="app-kpi-trend ${down?"down":neutral?"neutral":""}">${down?"↓":neutral?"•":"↑"} ${esc(v)}</span>`;
}
function appPanels(data){
 if(!data?.available){
  return`<section class="panel wide app-audience-panel unavailable"><header class="panel-header"><div><h2>Audiência do aplicativo Viva Urânia</h2><p>Os dados do aplicativo ficam separados dos eventos do site.</p></div></header><div class="empty-state">${esc(data?.error||"Dados do app indisponíveis no momento.")}</div></section>`;
 }
 const delivery=data.recipients?Math.round((data.accepted/data.recipients)*100):0;
 const pushCtr=data.accepted?`${((data.clicks/data.accepted)*100).toFixed(1).replace(".",",")}%`:"—";
 const prev=data.previous||{};
 const appType=getChartType("app","area");
 const appMetric=getAppMetric();
 return`<section class="panel wide app-audience-panel"><header class="panel-header"><div><h2>Audiência do aplicativo Viva Urânia</h2><p>Instalações, atividade real, tendência vs. período anterior e desempenho das notificações.</p></div><span class="audience-source-pill">Fonte: App Viva Urânia + Push</span></header>
  <div class="app-audience-grid">
   <article><span>Contas criadas</span><strong>${fmt(data.accountsTotal)}</strong><small>${fmt(data.accountsCreated)} nova(s) ${appTrendBadge(data.accountsCreated,prev.accountsCreated)}</small></article>
   <article><span>Contas ativas</span><strong>${fmt(data.activeSignedAccounts)}</strong><small>No período ${appTrendBadge(data.activeSignedAccounts,prev.activeSignedAccounts)}</small></article>
   <article><span>Aparelhos ativos</span><strong>${fmt(data.ativos)}</strong><small>Total com push ativo</small></article>
   <article><span>Dispositivos ativos</span><strong>${fmt(data.activeVisitors)}</strong><small>No período ${appTrendBadge(data.activeVisitors,prev.activeDevices)}</small></article>
   <article><span>Sessões</span><strong>${fmt(data.sessions)}</strong><small>No período ${appTrendBadge(data.sessions,prev.sessions)}</small></article>
   <article><span>Aberturas</span><strong>${fmt(data.opens)}</strong><small>App iniciado ${appTrendBadge(data.opens,prev.opens)}</small></article>
   <article><span>Conteúdos vistos</span><strong>${fmt(data.views)}</strong><small>Empresas, turismo, eventos e notícias ${appTrendBadge(data.views,prev.views)}</small></article>
   <article><span>Ações úteis</span><strong>${fmt(data.commercialActions)}</strong><small>WhatsApp, ligação e mapa ${appTrendBadge(data.commercialActions,prev.commercialActions)}</small></article>
   <article><span>Favoritos salvos</span><strong>${fmt(data.favorites)}</strong><small>${fmt(data.favoriteRemovals)} removidos ${appTrendBadge(data.favorites,prev.favorites)}</small></article>
   <article><span>Buscas</span><strong>${fmt(data.searchCount)}</strong><small>No app ${appTrendBadge(data.searchCount,prev.searches)}</small></article>
   <article><span>Sem resultado</span><strong>${fmt(data.zeroSearchCount)}</strong><small>Buscas sem conteúdo</small></article>
   <article><span>Compartilhamentos</span><strong>${fmt(data.shareCount)}</strong><small>Por usuários ${appTrendBadge(data.shareCount,prev.shares)}</small></article>
   <article><span>Guia Inteligente</span><strong>${fmt(data.aiQuestions)}</strong><small>${fmt(data.aiItineraries)} roteiro(s) ${appTrendBadge(data.aiQuestions,prev.aiQuestions)}</small></article>
   <article><span>Telefones úteis</span><strong>${fmt(data.usefulPhoneActions)}</strong><small>Ligações/WhatsApp ${appTrendBadge(data.usefulPhoneActions,prev.usefulPhoneActions)}</small></article>
   <article><span>Push enviados</span><strong>${fmt(data.sent)}</strong><small>${fmt(data.accepted)} aceitos · ${delivery}% entrega</small></article>
   <article><span>Cliques em push</span><strong>${fmt(data.clicks)}</strong><small>CTR ${pushCtr}</small></article>
  </div>
  <div class="google-chart">
   <div class="audience-subchart-head">
    <h3>Evolução diária no App Viva Urânia</h3>
    ${chartControlsHtml("app",appType,{metrics:[["views","Conteúdos"],["opens","Aberturas"],["actions","Ações úteis"]],activeMetric:appMetric,showAvg:getChartShowAvg(),showValues:getChartShowValues(audienceData?.periodDays||30)})}
   </div>
   <div id="audience-app-chart">${renderAppChartBody("app")}</div>
  </div>
  <div class="app-audience-columns">
   <div class="app-company-performance"><h3>Empresas: desempenho no período</h3><div class="table-wrap"><table class="cms-table"><thead><tr><th>#</th><th>Empresa</th><th>Impressões</th><th>Perfis</th><th>WhatsApp</th><th>Ligações</th><th>Rotas</th><th>Ações</th></tr></thead><tbody>${companyPerformanceRows(data.companies||[])}</tbody></table></div></div>
   <div><h3>Telas mais abertas</h3>${appRank(data.screens)}</div>
   <div><h3>Visualizações por módulo</h3>${appRank(data.viewsByType)}</div>
   <div><h3>Notícias lidas no app</h3>${appRank(data.topNews)}</div>
   <div><h3>Buscas do app</h3>${appRank(data.topSearches)}</div>
   <div><h3>Buscas sem resultado</h3>${appRank(data.zeroSearches)}</div>
   <div><h3>Compartilhamentos</h3>${appRank(data.shareTypes)}</div>
   <div><h3>Telefones úteis acionados</h3>${appRank(data.usefulContacts)}</div>
   <div><h3>Versões do app</h3>${appRank(data.versions)}</div>
   <div><h3>Campanhas recentes</h3>${data.notifications.slice(0,5).map((item,index)=>`<div class="audience-rank-row"><span>${index+1}</span><div><strong>${esc(item.titulo)}</strong><small>${esc(appStatusLabel(item.status))} · ${esc(item.plataforma)} · ${fmt(item.cliques||0)} clique(s)</small></div><small>${fmt(item.total_aceitos||0)} aceitos</small></div>`).join("")||'<div class="empty-state">Sem push no período.</div>'}</div>
  </div>
 </section>`;
}
function goalsPanel(goals){
 if(!goals?.metas)return"";
 const m=goals.metas||{},r=goals.realizado||{};
 const diasMes=Math.max(1,Number(goals.dias_mes||30)),decorridos=Math.max(1,Number(goals.dias_decorridos||1));
 const items=[
  ["visualizacoes","Visualizações (Site+App)",r.visualizacoes||0,m.visualizacoes||0],
  ["noticias","Leituras de matérias",r.noticias||0,m.noticias||0],
  ["acoes_comerciais","Ações comerciais",r.acoes_comerciais||0,m.acoes_comerciais||0],
  ["contas_app","Novas contas no App",r.contas_app||0,m.contas_app||0]
 ];
 const cards=items.map(([,label,done,target])=>{
  const pct=target>0?Math.round((done/target)*100):0;
  const projected=Math.round((done/decorridos)*diasMes);
  const projPct=target>0?Math.round((projected/target)*100):0;
  return`<article class="audience-goal-card">
   <div class="audience-goal-top"><span>${esc(label)}</span><b>${pct}%</b></div>
   <div class="audience-goal-nums">${fmt(done)} <small>/ ${fmt(target)}</small></div>
   <div class="audience-goal-bar"><i class="${projPct>=95?"on-track":""}" style="width:${Math.min(100,Math.max(2,pct))}%"></i></div>
   <span class="audience-goal-pace">Ritmo: ${fmt(projected)}/mês (${projPct}%)</span>
  </article>`;
 }).join("");
 const editBtn=goals.pode_editar?`<button type="button" class="admin-button secondary" id="audience-goals-toggle">Configurar metas</button>`:"";
 const formHtml=goals.pode_editar?`<form id="audience-goals-form" class="audience-goals-form" hidden>
  <label>Visualizações/mês<input type="number" name="visualizacoes" min="0" max="10000000" value="${Number(m.visualizacoes||0)}"></label>
  <label>Matérias lidas/mês<input type="number" name="noticias" min="0" max="10000000" value="${Number(m.noticias||0)}"></label>
  <label>Ações comerciais/mês<input type="number" name="acoes_comerciais" min="0" max="10000000" value="${Number(m.acoes_comerciais||0)}"></label>
  <label>Contas App/mês<input type="number" name="contas_app" min="0" max="10000000" value="${Number(m.contas_app||0)}"></label>
  <button type="submit" class="admin-button">Salvar metas</button>
 </form>`:"";
 return`<section class="panel wide audience-goals-panel">
  <div class="audience-goals-head">
   <div><h2>Ritmo e metas mensais (${esc(goals.mes||"")})</h2><p>Dia ${decorridos} de ${diasMes} — acompanhe o realizado e a projeção de fechamento no ritmo atual.</p></div>
   ${editBtn}
  </div>
  <div class="audience-goals-grid">${cards}</div>
  ${formHtml}
 </section>`;
}
function peakHoursPanel(horariosPico,scope="all"){
 const horas=horariosPico?.horas||[],dias=horariosPico?.dias_semana||[];
 if(!horas.length&&!dias.length)return"";
 const field=scope==="site"?"site":scope==="app"?"app":"total";
 const scopeLabel=scope==="site"?"no site":scope==="app"?"no app Viva Urânia":"somando Site + App";
 const peakH=[...horas].sort((a,b)=>Number(b[field]||0)-Number(a[field]||0))[0];
 const peakD=[...dias].sort((a,b)=>Number(b[field]||0)-Number(a[field]||0))[0];
 const peakHVal=Number(peakH?.[field]||0),peakDVal=Number(peakD?.[field]||0);
 const subtitle=peakHVal?`Pico ${scopeLabel} às ${String(peakH.hora).padStart(2,"0")}h (${fmt(peakHVal)} views)${peakDVal?` · Melhor dia: ${peakD.label} (${fmt(peakDVal)})`:""}`:`Distribuição por hora (Brasília) e dia da semana ${scopeLabel}.`;
 const peakType=getChartType("peak","bar");
 return`<section class="panel wide">
  <header class="panel-header">
   <div><h2>Horários e dias de pico</h2><p>${esc(subtitle)}</p></div>
   ${chartControlsHtml("peak",peakType,{types:["bar","line"],showOptions:false})}
  </header>
  <div class="audience-peak-grid">
   <div id="audience-peak-chart">${renderPeakChartBody(horariosPico,scope)}</div>
   <div>${barRows(dias.map(d=>({label:d.label,total:Number(d[field]||0)})),"label","total",7)}</div>
  </div>
 </section>`;
}
function scopedNewsList(scope="all"){
 const raw=audienceData?.noticias_consolidadas?.ranking||[];
 if(scope==="site"){
  return raw.filter(item=>Number(item.site??item.total??0)>0)
   .map(item=>({...item,total:Number(item.site??item.total??0)}))
   .sort((a,b)=>b.total-a.total);
 }
 if(scope==="app"){
  const fromConsolidated=raw.filter(item=>Number(item.app||0)>0)
   .map(item=>({...item,total:Number(item.app||0)}))
   .sort((a,b)=>b.total-a.total);
  if(fromConsolidated.length)return fromConsolidated;
  return(audienceData?.app?.topNews||[]).map(item=>({
   tipo:"noticia",nome:item.label,categoria_nome:"App",total:Number(item.total||0),site:0,app:Number(item.total||0)
  }));
 }
 return raw;
}
function newsTableRows(rows=[],query="",category="",scope="all"){
 const q=query.trim().toLowerCase();
 const filtered=(rows||[]).filter(item=>(!q||String(item.nome||"").toLowerCase().includes(q))&&(!category||String(item.categoria_nome||"Geral")===category));
 return filtered.slice(0,25).map((item,index)=>{
  const url=item.slug?`/noticias/${encodeURIComponent(item.slug)}`:null;
  const split=scope==="all"&&(item.app||item.site)?`<span class="audience-subnote">${fmt(item.site||0)} site · ${fmt(item.app||0)} app</span>`:"";
  const readTime=scope!=="app"&&Number(item.tempo_medio_seg||0)>0?fmtDuration(item.tempo_medio_seg):"—";
  const scroll=scope!=="app"&&Number(item.scroll_medio_pct||0)>0?`${item.scroll_medio_pct}%`:"—";
  if(scope==="app"){
   return`<tr><td><span class="audience-position">${index+1}</span></td><td><strong class="audience-ellipsis" title="${esc(item.nome||"Notícia")}">${esc(item.nome||"Notícia")}</strong></td><td><span class="audience-badge">${esc(item.categoria_nome||"Geral")}</span></td><td><strong>${fmt(item.total)}</strong></td><td>${url?`<a class="audience-open-link" href="${url}" target="_blank" rel="noopener">Abrir</a>`:"—"}</td></tr>`;
  }
  return`<tr><td><span class="audience-position">${index+1}</span></td><td><strong class="audience-ellipsis" title="${esc(item.nome||"Notícia")}">${esc(item.nome||"Notícia")}</strong>${split}</td><td><span class="audience-badge">${esc(item.categoria_nome||"Geral")}</span></td><td>${fmt(item.total)}</td><td>${esc(readTime)}</td><td>${esc(scroll)}</td><td>${url?`<a class="audience-open-link" href="${url}" target="_blank" rel="noopener">Abrir</a>`:"—"}</td></tr>`;
 }).join("");
}
function categoryNewsRows(categories=[],scope="all"){
 const scoped=(categories||[]).map(item=>{
  const leituras=scope==="site"?Number(item.site||0):scope==="app"?Number(item.app||0):Number(item.leituras||0);
  const materias=Math.max(1,Number(item.materias||1));
  return{...item,leituras,media_por_materia:Math.round((leituras/materias)*10)/10};
 }).filter(item=>item.leituras>0).sort((a,b)=>b.leituras-a.leituras);
 return scoped.slice(0,12).map((item,index)=>{
  const split=scope==="all"?`<span class="audience-subnote">${fmt(item.site||0)} site · ${fmt(item.app||0)} app</span>`:"";
  return`<tr><td><span class="audience-position">${index+1}</span></td><td><strong>${esc(item.categoria||"Geral")}</strong>${split}</td><td>${fmt(item.materias)}</td><td>${fmt(item.leituras)}</td><td>${Number(item.media_por_materia||0).toLocaleString("pt-BR")}</td><td>${scope==="app"?"—":fmtDuration(item.tempo_medio_seg)}</td></tr>`;
 }).join("");
}
function commercialCompanyRows(companies=[],query="",scope="all"){
 const q=query.trim().toLowerCase();
 const base=scope==="site"
  ?(companies||[]).filter(item=>Number(item.visitas_site||0)>0||Number(item.cliques_site||0)>0).sort((a,b)=>(Number(b.cliques_site||0)-Number(a.cliques_site||0))||(Number(b.visitas_site||0)-Number(a.visitas_site||0)))
  :(companies||[]);
 const filtered=base.filter(item=>!q||String(item.nome||"").toLowerCase().includes(q));
 return filtered.slice(0,30).map((item,index)=>{
  const url=item.slug?`/guia/${encodeURIComponent(item.slug)}`:null;
  if(scope==="site"){
   const vs=Number(item.visitas_site||0),cs=Number(item.cliques_site||0);
   const rate=vs>0?`${((cs/vs)*100).toFixed(1).replace(".",",")}%`:"0%";
   return`<tr><td><span class="audience-position">${index+1}</span></td><td><strong class="audience-ellipsis" title="${esc(item.nome)}">${esc(item.nome)}</strong></td><td>${fmt(vs)}</td><td><strong>${fmt(cs)}</strong></td><td>${rate}</td><td>${url?`<a class="audience-open-link" href="${url}" target="_blank" rel="noopener">Abrir</a>`:"—"}</td></tr>`;
  }
  const conv=Number(item.conversao_pct||0)>0?`${Number(item.conversao_pct).toFixed(1).replace(".",",")}%`:"0%";
  return`<tr><td><span class="audience-position">${index+1}</span></td><td><strong class="audience-ellipsis" title="${esc(item.nome)}">${esc(item.nome)}</strong><span class="audience-subnote">${fmt(item.visitas_site||0)} site · ${fmt(item.visitas_app||0)} app</span></td><td>${fmt(item.visitas)}</td><td>${fmt(item.whatsapp)}</td><td>${fmt(item.telefone)}</td><td>${fmt(item.rotas)}</td><td><strong>${fmt(item.acoes)}</strong></td><td>${conv}</td><td>${url?`<a class="audience-open-link" href="${url}" target="_blank" rel="noopener">Abrir</a>`:"—"}</td></tr>`;
 }).join("");
}
function funnelSteps(steps=[]){
 const max=Math.max(1,...steps.map(([,v])=>Number(v||0)));
 return`<div class="audience-funnel-list">${steps.map(([label,val],i)=>{
  const num=Number(val||0),pct=Math.max(4,Math.round((num/max)*100));
  const rate=i>0&&Number(steps[0][1]||0)>0?` · ${Math.round((num/Number(steps[0][1]))*100)}%`:"";
  return`<div class="audience-funnel-step"><div><strong>${esc(label)}</strong><span>${fmt(num)}${rate}</span></div><i style="width:${pct}%"></i></div>`;
 }).join("")}</div>`;
}
function commercialPanels(comercial={},scope="all"){
 const empresas=comercial.empresas||[];
 const div=comercial.funil_divulgue||{},par=comercial.funil_parceiro||{};
 const isSite=scope==="site";
 const headers=isSite
  ?["#","Empresa","Visitas no site","Cliques no site","Taxa",""]
  :["#","Empresa","Visitas","WhatsApp","Telefone","Rotas","Ações","Conversão",""];
 const title=isSite?"Empresas no Guia Comercial (Site)":"Empresas no Guia e no Viva Urânia";
 const desc=isSite?"Visitas e cliques comerciais registrados exclusivamente nas páginas do site.":"Visitas, cliques comerciais (WhatsApp, telefone, rotas e links) e taxa de conversão por empresa somando Site e App.";
 return`<div class="audience-split-grid">
  <section class="panel wide">
   <header class="panel-header"><div><h2>${title}</h2><p>${desc}</p></div></header>
   <div class="audience-table-tools"><input type="search" id="audience-company-search" placeholder="Filtrar empresa pelo nome…"></div>
   <div id="audience-commercial-table" style="margin-top:.65rem">${audienceTable(headers,commercialCompanyRows(empresas,"",scope),"Sem interações comerciais no período.")}</div>
  </section>
  <section class="panel">
   <header class="panel-header"><div><h2>Funil /divulgue</h2><p>Captação de anunciantes no site.</p></div></header>
   ${funnelSteps([["Acessos à página",div.acessos||0],["Cliques em planos",div.cliques_plano||0],["Início do formulário",div.form_inicio||0],["Envios concluídos",div.form_enviado||div.form_submit||0],["Cliques em CTAs",div.cliques_cta||0]])}
  </section>
  <section class="panel">
   <header class="panel-header"><div><h2>Funil /app/seja-parceiro</h2><p>Captação de parceiros do Viva Urânia.</p></div></header>
   ${funnelSteps([["Acessos à oferta",par.acessos||0],["Cliques no WhatsApp comercial",par.cliques_whatsapp||0],["Acessos à vitrine de parceiros",par.acessos_lista||0],["Cliques em parceiros",par.cliques_parceiro||0]])}
  </section>
 </div>`;
}
function strategicInsights({scope="all",summary={},previous={},fullSeries=[],content=[],searches=[],eng={},horariosPico={},appStats={}}){
 if(scope==="app"){
  const prev=appStats.previous||{};
  const views=Number(appStats.views||0),prevViews=Number(prev.views||0);
  const opens=Number(appStats.opens||0),actions=Number(appStats.commercialActions||0);
  const peakH=[...(horariosPico?.horas||[])].sort((a,b)=>Number(b.app||0)-Number(a.app||0))[0];
  const delivery=appStats.recipients?Math.round((appStats.accepted/appStats.recipients)*100):0;
  const items=[
   views>=prevViews?["App em crescimento",`Os conteúdos vistos no Viva Urânia variaram ${variation(views,prevViews)} frente ao período anterior.`]:["Ritmo do aplicativo",`Os conteúdos vistos no Viva Urânia ficaram ${variation(views,prevViews)} versus o período anterior.`],
   ["Aberturas e retenção",`${fmt(opens)} aberturas registradas em ${fmt(appStats.activeVisitors||0)} dispositivos ativos (${fmt(appStats.activeSignedAccounts||0)} contas logadas).`],
   peakH?.app?["Melhor horário no App",`O pico de uso no app foi às ${String(peakH.hora).padStart(2,"0")}h (${fmt(peakH.app)} interações) — excelente janela para disparar push.`]:["Janela de push","Ainda não há volume suficiente por hora para definir o pico do aplicativo."],
   actions?["Intenção comercial no App",`${fmt(actions)} cliques diretos em WhatsApp, telefone e rotas de empresas dentro do aplicativo.`]:["Vitrine de empresas","Sem cliques comerciais no app neste período — destaque empresas parceiras nas notificações."],
   appStats.zeroSearchCount?["Demanda não atendida",`${fmt(appStats.zeroSearchCount)} buscas sem resultado no app (ex.: "${appStats.zeroSearches?.[0]?.label||""}") indicam conteúdos ou empresas para cadastrar.`]:["Buscas do App",appStats.topSearches?.[0]?`"${appStats.topSearches[0].label}" liderou as pesquisas dentro do aplicativo.`:"Sem buscas registradas no aplicativo no período."],
   appStats.sent?["Notificações Push",`${fmt(appStats.sent)} campanha(s) enviada(s) com ${delivery}% de entrega e ${fmt(appStats.clicks||0)} clique(s).`]:["Push disponível",`${fmt(appStats.ativos||0)} aparelhos estão prontos para receber notificações push.`]
  ];
  return items.map(([title,text])=>`<article><strong>${esc(title)}</strong><p>${esc(text)}</p></article>`).join("");
 }
 const isSite=scope==="site";
 const views=isSite?Number(summary.visualizacoes||0):Number(summary.visualizacoes||0)+Number(summary.visualizacoes_app||0);
 const prevViews=isSite?Number(previous.visualizacoes||0):Number(previous.visualizacoes||0)+Number(previous.visualizacoes_app||0);
 const usefulSite=Number(summary.whatsapp||0)+Number(summary.externos||0)+Number(summary.cliques_conteudo||0);
 const useful=isSite?usefulSite:usefulSite+Number(summary.acoes_app||0);
 const avg=Math.round(views/Math.max(fullSeries.length,1));
 const field=isSite?"site":"total";
 const best=[...fullSeries].sort((a,b)=>Number(b[field]||0)-Number(a[field]||0))[0];
 const peakH=[...(horariosPico?.horas||[])].sort((a,b)=>Number(b[field]||0)-Number(a[field]||0))[0];
 const channelText=isSite?"no site":"(Site + App)";
 const items=[
  views>=prevViews?["Audiência em alta",`As visualizações ${channelText} variaram ${variation(views,prevViews)} em relação ao período anterior.`]:["Atenção ao alcance",`As visualizações ${channelText} ficaram ${variation(views,prevViews)} versus o período anterior.`],
  ["Média diária",isSite?`${fmt(avg)} visualizações por dia no site euamourania.com.br.`:`${fmt(avg)} visualizações por dia (${fmt(summary.visualizacoes||0)} site · ${fmt(summary.visualizacoes_app||0)} app).`],
  Number(eng?.amostras||0)>0?["Qualidade da leitura",`Tempo médio ativo de ${fmtDuration(eng.tempo_medio_seg)} com ${eng.scroll_medio_pct||0}% de rolagem média e ${eng.taxa_leitura_qualificada_pct||0}% de leitura qualificada nas matérias.`]:["Tempo de leitura ativo","A medição de tempo ativo e profundidade de rolagem já está ativa e preenche conforme chegam novas visitas."],
  Number(peakH?.[field]||0)>0?["Melhor horário",`O pico de audiência ${channelText} foi às ${String(peakH.hora).padStart(2,"0")}h (${fmt(peakH[field])} visualizações).`]:Number(best?.[field]||0)?["Melhor dia",`${best.fullLabel} concentrou ${fmt(best[field])} visualizações.`]:["Sem pico definido","Ainda não há volume suficiente para identificar um melhor horário."],
  useful?["Ações comerciais e úteis",`${fmt(useful)} cliques ${channelText} indicam intenção real do público.`]:["Oportunidade","Poucos cliques úteis; vale reforçar chamadas para WhatsApp, guia e links."],
  searches?.length?["Busca interna",`"${searches[0].termo}" foi o termo mais pesquisado no portal.`]:content?.[0]?["Conteúdo líder",`${content[0].nome} puxou o ranking de conteúdos.`]:["Conteúdo líder","Ainda não há conteúdo destacado no período."]
 ];
 return items.map(([title,text])=>`<article><strong>${esc(title)}</strong><p>${esc(text)}</p></article>`).join("");
}
function scopeBarHtml(scope,siteViews,appViews){
 const totalViews=Number(siteViews||0)+Number(appViews||0);
 const items=[
  ["all","Unificado (Site + App)","Total de visualizações",totalViews,"all"],
  ["site","Somente Site","euamourania.com.br",siteViews,"site"],
  ["app","Somente App","Viva Urânia",appViews,"app"]
 ];
 return`<div class="audience-scope-bar" id="audience-scope-bar" role="tablist" aria-label="Canal de visualização da audiência">
  ${items.map(([id,title,sub,count,icon])=>`<button type="button" class="audience-scope-btn is-${id} ${scope===id?"active":""}" data-audience-scope="${id}" role="tab" aria-selected="${scope===id?"true":"false"}">
   <span class="audience-scope-icon">${ICONS[icon]||""}</span>
   <span class="audience-scope-text"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>
   <span class="audience-scope-short">${id==="all"?"Site + app":id==="site"?"Site":"App"}</span>
   <span class="audience-scope-count">${fmt(count)}</span>
  </button>`).join("")}
 </div>`;
}
function renderAppScopePanels(data,appStats,periodLabel,activeTab,tabPanel){
 const prev=appStats?.previous||{};
 const appNews=scopedNewsList("app");
 const appNewsCats=[...new Set(appNews.map(item=>item.categoria_nome||"Geral"))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 const appType=getChartType("main","area");
 const appMetric=getAppMetric();
 const delivery=appStats.recipients?Math.round((appStats.accepted/appStats.recipients)*100):0;
 const pushCtr=appStats.accepted?`${((appStats.clicks/appStats.accepted)*100).toFixed(1).replace(".",",")}%`:"—";
 if(!appStats?.available){
  return tabPanel("overview",`<section class="panel wide app-audience-panel unavailable"><header class="panel-header"><div><h2>App Viva Urânia</h2><p>Os dados do aplicativo ficam separados dos eventos do site.</p></div></header><div class="empty-state">${esc(appStats?.error||"Dados do aplicativo indisponíveis no momento.")}</div></section>`);
 }
 return`
  ${tabPanel("overview",`
   <section class="panel audience-chart-panel audience-chart-feature">
    <header class="panel-header">
     <div><h2>Evolução diária · App Viva Urânia</h2><p>${esc(periodLabel)} — alterne entre Conteúdos vistos, Aberturas e Ações úteis, no formato de Área, Linha ou Barras.</p></div>
     ${chartControlsHtml("main",appType,{metrics:[["views","Conteúdos"],["opens","Aberturas"],["actions","Ações úteis"]],activeMetric:appMetric,showAvg:getChartShowAvg(),showValues:getChartShowValues(data.periodDays)})}
    </header>
    <div id="audience-main-chart">${renderAppChartBody("main")}</div>
   </section>
   ${peakHoursPanel(data.horarios_pico,"app")}
   <div class="audience-overview-grid">
    <section class="panel">
     <header class="panel-header"><div><h2>Engajamento no aplicativo</h2><p>Interações exclusivas dos usuários dentro do Viva Urânia.</p></div></header>
     <div class="app-audience-grid is-compact">
      <article><span>Sessões</span><strong>${fmt(appStats.sessions)}</strong><small>No período ${appTrendBadge(appStats.sessions,prev.sessions)}</small></article>
      <article><span>Favoritos salvos</span><strong>${fmt(appStats.favorites)}</strong><small>${fmt(appStats.favoriteRemovals)} removidos ${appTrendBadge(appStats.favorites,prev.favorites)}</small></article>
      <article><span>Buscas no App</span><strong>${fmt(appStats.searchCount)}</strong><small>${fmt(appStats.zeroSearchCount)} sem resultado ${appTrendBadge(appStats.searchCount,prev.searches)}</small></article>
      <article><span>Compartilhamentos</span><strong>${fmt(appStats.shareCount)}</strong><small>Por usuários ${appTrendBadge(appStats.shareCount,prev.shares)}</small></article>
      <article><span>Guia Inteligente</span><strong>${fmt(appStats.aiQuestions)}</strong><small>${fmt(appStats.aiItineraries)} roteiro(s) ${appTrendBadge(appStats.aiQuestions,prev.aiQuestions)}</small></article>
      <article><span>Telefones úteis</span><strong>${fmt(appStats.usefulPhoneActions)}</strong><small>Ligações/WhatsApp ${appTrendBadge(appStats.usefulPhoneActions,prev.usefulPhoneActions)}</small></article>
     </div>
    </section>
    <section class="panel audience-intel-panel"><header class="panel-header"><div><h2>O que merece atenção</h2><p>Diagnóstico exclusivo do aplicativo.</p></div></header><div class="audience-insights">${strategicInsights({scope:"app",horariosPico:data.horarios_pico,appStats})}</div></section>
   </div>
  `)}
  ${tabPanel("content",`<div class="audience-split-grid">
   <section class="panel wide">
    <header class="panel-header"><div><h2>Notícias lidas no App Viva Urânia</h2><p>Leituras registradas exclusivamente no aplicativo durante o período.</p></div></header>
    <div class="audience-table-tools"><input type="search" id="audience-news-search" placeholder="Filtrar matéria por título…"><select id="audience-news-category"><option value="">Todas as categorias</option>${appNewsCats.map(cat=>`<option value="${esc(cat)}">${esc(cat)}</option>`).join("")}</select></div>
    <div id="audience-news-table" style="margin-top:.65rem">${audienceTable(["#","Matéria","Categoria","Leituras no App",""],newsTableRows(appNews,"","","app"),"Sem notícias lidas no app neste período.")}</div>
   </section>
   <section class="panel"><header class="panel-header"><h2>Visualizações por módulo</h2></header>${appRank(appStats.viewsByType,10)}</section>
   <section class="panel"><header class="panel-header"><h2>Telas mais abertas</h2></header>${appRank(appStats.screens,10)}</section>
   <section class="panel"><header class="panel-header"><h2>Buscas no App</h2></header>${appRank(appStats.topSearches,10)}</section>
   <section class="panel"><header class="panel-header"><h2>Buscas sem resultado</h2></header>${appRank(appStats.zeroSearches,10)}</section>
   <section class="panel"><header class="panel-header"><h2>Compartilhamentos</h2></header>${appRank(appStats.shareTypes,8)}</section>
   <section class="panel"><header class="panel-header"><h2>Telefones úteis acionados</h2></header>${appRank(appStats.usefulContacts,8)}</section>
  </div>`)}
  ${tabPanel("commercial",`<div class="audience-split-grid">
   <section class="panel wide">
    <header class="panel-header"><div><h2>Empresas no App Viva Urânia</h2><p>Impressões em vitrines, visitas ao perfil e cliques em WhatsApp, ligações e rotas exclusivamente no aplicativo.</p></div></header>
    <div class="audience-table-tools"><input type="search" id="audience-company-search" placeholder="Filtrar empresa pelo nome…"></div>
    <div id="audience-commercial-table" style="margin-top:.65rem">${audienceTable(["#","Empresa","Impressões","Perfis","WhatsApp","Ligações","Rotas","Ações"],companyPerformanceRows(appStats.companies||[]),"Sem interações de empresas no app neste período.")}</div>
   </section>
  </div>`)}
  ${tabPanel("push",`<div class="audience-split-grid">
   <section class="panel wide">
    <header class="panel-header"><div><h2>Contas, dispositivos e notificações Push</h2><p>Base instalada, distribuição Android/iPhone e desempenho das campanhas enviadas.</p></div></header>
    <div class="audience-mini-kpis">
     <article><span>Contas criadas (total)</span><strong>${fmt(appStats.accountsTotal)}</strong></article>
     <article><span>Aparelhos c/ push</span><strong>${fmt(appStats.ativos)}</strong></article>
     <article><span>Push enviados</span><strong>${fmt(appStats.sent)}</strong></article>
     <article><span>Entrega / CTR</span><strong>${delivery}% · ${pushCtr}</strong></article>
    </div>
    <div style="margin-top:1rem">${renderPlatformBar(appStats.platforms?.android,appStats.platforms?.ios)}</div>
   </section>
   <section class="panel"><header class="panel-header"><h2>Versões do aplicativo</h2></header>${appRank(appStats.versions,10)}</section>
   <section class="panel"><header class="panel-header"><h2>Campanhas push recentes</h2></header>${(appStats.notifications||[]).slice(0,8).map((item,index)=>`<div class="audience-rank-row"><span>${index+1}</span><div><strong>${esc(item.titulo)}</strong><small>${esc(appStatusLabel(item.status))} · ${esc(item.plataforma)} · ${fmt(item.cliques||0)} clique(s)</small></div><small>${fmt(item.total_aceitos||0)} aceitos</small></div>`).join("")||'<div class="empty-state compact">Sem push enviado no período.</div>'}</section>
  </div>`)}
 `;
}
function renderAudienceView(){
 if(!audienceData)return;
 const data=audienceData;
 const scope=getAudienceScope();
 const summary=data.resumo||{},previous=data.anterior||{},eng=data.engajamento||{},engPrev=eng.anterior||{};
 const appStats=data.app||{},appPrev=appStats.previous||{};
 const newsStats=data.noticias_consolidadas||{total:0,site:0,app:0,ranking:[]};
 const siteViews=Number(summary.visualizacoes||0),appViews=Number(summary.visualizacoes_app||0);
 const prevSiteViews=Number(previous.visualizacoes||0),prevAppViews=Number(previous.visualizacoes_app||0);
 const totalViews=siteViews+appViews,prevTotalViews=prevSiteViews+prevAppViews;
 const siteSessions=Number(summary.visitantes||0),appSessions=Number(summary.visitantes_app||0);
 const totalSessions=siteSessions+appSessions,prevTotalSessions=Number(previous.visitantes||0)+Number(previous.visitantes_app||0);
 const usefulClicksSite=Number(summary.whatsapp||0)+Number(summary.externos||0)+Number(summary.cliques_conteudo||0);
 const prevUsefulSite=Number(previous.whatsapp||0)+Number(previous.externos||0)+Number(previous.cliques_conteudo||0);
 const usefulClicksTotal=usefulClicksSite+Number(summary.acoes_app||0);
 const previousUsefulClicks=prevUsefulSite+Number(previous.acoes_app||0);
 const hasEng=Number(eng.amostras||0)>0;
 const previousNewsTotal=Number(data.previousNewsTotal||0);
 const previousNewsSite=Number(previous.noticias_site??previousNewsTotal);
 const isCustomRange=Boolean(data.customStart&&data.customEnd);
 const periodLabel=isCustomRange?`${data.startString.split("-").reverse().join("/")} a ${data.endString.split("-").reverse().join("/")}`:`Últimos ${data.periodDays} dias`;

 const scopedNews=scopedNewsList(scope);
 const scopedResources=(data.recursos||[]).filter(item=>item.tipo!=="noticia").map(item=>{
  if(scope==="site"){const v=Number(item.site??item.total??0);return{...item,total:v};}
  if(scope==="app"){const v=Number(item.app||0);return{...item,total:v};}
  return item;
 }).filter(item=>Number(item.total||0)>0);
 const content=[...scopedNews,...scopedResources]
  .filter(item=>["noticia","guia","evento","evento_principal","evento_edicao","turismo","iniciativa","link"].includes(item.tipo))
  .sort((a,b)=>Number(b.total||0)-Number(a.total||0)).slice(0,12);
 const localServices=content.filter(item=>item.tipo!=="noticia").slice(0,8);
 const contentTotal=content.reduce((sum,item)=>sum+Number(item.total||0),0);
 const newsCategories=[...new Set(scopedNews.map(item=>item.categoria_nome||"Geral"))].sort((a,b)=>a.localeCompare(b,"pt-BR"));

 let strategicMetrics=[];
 if(scope==="site"){
  strategicMetrics=[
   ["Visualizações no site",siteViews,variation(siteViews,prevSiteViews),"Páginas vistas em euamourania.com.br"],
   ["Sessões ativas no site",siteSessions,variation(siteSessions,Number(previous.visitantes||0)),"Sessões com qualquer evento em euamourania.com.br"],
   ["Notícias lidas no site",Number(newsStats.site||0),variation(Number(newsStats.site||0),previousNewsSite),"Leituras exclusivas no portal web"],
   ["Tempo médio ativo",hasEng?fmtDuration(eng.tempo_medio_seg):"Sem dados",hasEng?variation(eng.tempo_medio_seg||0,engPrev.tempo_medio_seg||0):"—",hasEng?`Matérias: ${fmtDuration(eng.tempo_medio_noticia_seg)} · Rolagem ${eng.scroll_medio_pct||0}%`:"Aguardando novas amostras de leitura"],
   ["Ações úteis no site",usefulClicksSite,variation(usefulClicksSite,prevUsefulSite),`WhatsApp: ${fmt(summary.whatsapp||0)} · Links: ${fmt(summary.externos||0)}`],
   ["Leitura qualificada",hasEng&&Number(eng.amostras_noticias||0)>0?`${eng.taxa_leitura_qualificada_pct||0}%`:"Sem dados",hasEng&&Number(eng.amostras_noticias||0)>0?variation(eng.taxa_leitura_qualificada_pct||0,engPrev.taxa_leitura_qualificada_pct||0):"—",hasEng?`≥15s e ≥60% do texto · Saída <10s: ${eng.taxa_saida_rapida_pct||0}%`:"Mede leituras reais até o fim da matéria"]
  ];
 }else if(scope==="app"){
  strategicMetrics=[
   ["Aberturas do app",Number(appStats.opens||0),variation(Number(appStats.opens||0),Number(appPrev.opens||0)),`Sessões ativas: ${fmt(appStats.sessions||0)} no período`],
   ["Conteúdos vistos no app",Number(appStats.views||0),variation(Number(appStats.views||0),Number(appPrev.views||0)),"Empresas, notícias, turismo e eventos"],
   ["Dispositivos ativos",Number(appStats.activeVisitors||0),variation(Number(appStats.activeVisitors||0),Number(appPrev.activeDevices||0)),`${fmt(appStats.ativos||0)} aparelhos com push ativo`],
   ["Notícias lidas no app",Number(newsStats.app||0),variation(Number(newsStats.app||0),Number(previous.noticias_app||0)),"Leituras feitas dentro do Viva Urânia"],
   ["Ações comerciais no app",Number(appStats.commercialActions||0),variation(Number(appStats.commercialActions||0),Number(appPrev.commercialActions||0)),"WhatsApp, ligações e rotas no guia"],
   ["Contas ativas",Number(appStats.activeSignedAccounts||0),variation(Number(appStats.activeSignedAccounts||0),Number(appPrev.activeSignedAccounts||0)),`${fmt(appStats.accountsCreated||0)} nova(s) · ${fmt(appStats.accountsTotal||0)} total`]
  ];
 }else{
  const newsChannelNote=data.hasServerNews?`Site: ${fmt(newsStats.site||0)} · App: ${fmt(newsStats.app||0)}`:"Leituras consolidadas por URL e ID da matéria";
  strategicMetrics=[
   ["Visualizações (Site + App)",totalViews,variation(totalViews,prevTotalViews),`Site: ${fmt(siteViews)} · App: ${fmt(appViews)}`],
   ["Sessões ativas (Site + App)",totalSessions,variation(totalSessions,prevTotalSessions),`Site: ${fmt(siteSessions)} · App: ${fmt(appSessions)} · soma por canal (todos os eventos)`],
   ["Notícias lidas",summary.noticias||0,variation(summary.noticias||0,previousNewsTotal),newsChannelNote],
   ["Tempo médio ativo",hasEng?fmtDuration(eng.tempo_medio_seg):"Sem dados",hasEng?variation(eng.tempo_medio_seg||0,engPrev.tempo_medio_seg||0):"—",hasEng?`Matérias: ${fmtDuration(eng.tempo_medio_noticia_seg)} · Rolagem ${eng.scroll_medio_pct||0}%`:"Aguardando novas amostras de leitura"],
   ["Ações úteis (Site + App)",usefulClicksTotal,variation(usefulClicksTotal,previousUsefulClicks),`Site: ${fmt(usefulClicksSite)} · App: ${fmt(summary.acoes_app||0)}`],
   ["Leitura qualificada",hasEng&&Number(eng.amostras_noticias||0)>0?`${eng.taxa_leitura_qualificada_pct||0}%`:"Sem dados",hasEng&&Number(eng.amostras_noticias||0)>0?variation(eng.taxa_leitura_qualificada_pct||0,engPrev.taxa_leitura_qualificada_pct||0):"—",hasEng?`≥15s e ≥60% do texto · Saída <10s: ${eng.taxa_saida_rapida_pct||0}%`:"Mede leituras reais até o fim da matéria"]
  ];
 }

 const tabsByScope={
  all:[["overview","Visão geral"],["content","Conteúdo"],["commercial","Comercial"],["acquisition","Aquisição"],["app","Viva Urânia"],["google","Google"],["ads","Publicidade"]],
  site:[["overview","Visão geral"],["content","Conteúdo"],["commercial","Comercial"],["acquisition","Aquisição"],["google","Google"],["ads","Publicidade"]],
  app:[["overview","Visão geral"],["content","Conteúdo e telas"],["commercial","Empresas"],["push","Push e dispositivos"]]
 };
 const availableTabs=tabsByScope[scope];
 const validIds=availableTabs.map(([id])=>id);
 const savedTab=sessionStorage.getItem(`audience-tab-${scope}`)||sessionStorage.getItem("audience-tab")||"overview";
 const activeTab=validIds.includes(savedTab)?savedTab:"overview";
 const tabButton=(id,label)=>`<button type="button" class="${activeTab===id?"active":""}" data-audience-tab-button="${id}" role="tab" aria-selected="${activeTab===id?"true":"false"}">${label}</button>`;
 const tabPanel=(id,html)=>`<section class="audience-tab-panel ${activeTab===id?"active":""}" data-audience-tab="${id}" role="tabpanel">${html}</section>`;

 const adsRows=data.adsRows||[],adsImpressions=adsRows.reduce((sum,item)=>sum+Number(item.impressoes||0),0),adsClicks=adsRows.reduce((sum,item)=>sum+Number(item.cliques||0),0);
 const adsCtr=adsImpressions?`${((adsClicks/adsImpressions)*100).toFixed(1).replace(".",",")}%`:"0%";
 const mainType=getChartType("main","area");
 const rawMode=sessionStorage.getItem("audience-chart-mode")||"compare";
 const activeChartMode=["compare","total","site","app"].includes(rawMode)?rawMode:"compare";

 const subtitleByScope={
  all:"Visualizações no site e no aplicativo",
  site:"Visualizações no site",
  app:"Visualizações no aplicativo"
 };

 const panelsHtml=scope==="app"
  ?renderAppScopePanels(data,appStats,periodLabel,activeTab,tabPanel)
  :`
   ${tabPanel("overview",`${scope==="all"?goalsPanel(data.goals):""}
   <section class="panel audience-chart-panel audience-chart-feature">
    <header class="panel-header">
     <div><h2>${scope==="site"?"Evolução diária · Somente Site":"Evolução diária"}</h2><p>${esc(periodLabel)} — ${scope==="site"?"movimento exclusivo do site em Área, Linha ou Barras.":"compare Site vs App lado a lado ou escolha o formato de Área, Linha ou Barras."}</p></div>
     ${chartControlsHtml("main",mainType,{
      modes:scope==="all"?[["compare","Site vs App"],["total","Total"],["site","Site"],["app","App"]]:null,
      activeMode:activeChartMode,
      showAvg:getChartShowAvg(),
      showValues:getChartShowValues(data.periodDays)
     })}
    </header>
    <div id="audience-main-chart">${renderMainChartBody(scope)}</div>
   </section>
   ${scope==="all"?`<section class="panel audience-split-panel">
    <header class="panel-header"><div><h2>Participação por canal · Site vs App</h2><p>Veja exatamente quanto vem do site e quanto vem do aplicativo Viva Urânia — clique em um canal para isolá-lo.</p></div></header>
    ${renderChannelDonut({siteViews,appViews,siteSessions,appSessions,siteNews:newsStats.site||0,appNews:newsStats.app||0,siteActions:usefulClicksSite,appActions:Number(summary.acoes_app||0)})}
   </section>`:""}
   <div class="audience-overview-grid">
    <section class="panel audience-ranking-panel"><header class="panel-header"><div><h2>${scope==="site"?"Ranking estratégico (Site)":"Ranking estratégico"}</h2><p>${scope==="site"?"Conteúdos, empresas, turismo e eventos com maior movimento no site.":"Conteúdos, empresas, turismo e eventos com maior movimento no período."}</p></div></header>${audienceTable(["#","Conteúdo","Tipo","Interações","Participação",""],contentRows(content,contentTotal,8),"Sem conteúdos com interação no período.")}</section>
    <section class="panel audience-intel-panel"><header class="panel-header"><div><h2>O que merece atenção</h2><p>${scope==="site"?"Leitura rápida exclusiva do site.":"Leitura rápida consolidada."}</p></div></header><div class="audience-insights">${strategicInsights({scope,summary,previous,fullSeries:data.fullDailySeries||[],content,searches:data.buscas||[],eng,horariosPico:data.horarios_pico})}</div></section>
   </div>`)}
   ${tabPanel("content",`<div class="audience-split-grid">
    <section class="panel wide"><header class="panel-header"><div><h2>${scope==="site"?"Notícias lidas no site":"Notícias lidas (Site + App)"}</h2><p>${scope==="site"?"Leituras no site, tempo médio ativo e profundidade de rolagem por matéria.":"Leituras consolidadas, tempo médio ativo e profundidade de rolagem por matéria."}</p></div></header><div class="audience-table-tools"><input type="search" id="audience-news-search" placeholder="Filtrar matéria por título…"><select id="audience-news-category"><option value="">Todas as categorias</option>${newsCategories.map(cat=>`<option value="${esc(cat)}">${esc(cat)}</option>`).join("")}</select></div><div id="audience-news-table" style="margin-top:.65rem">${audienceTable(["#","Matéria","Categoria","Leituras","Tempo médio","Leitura %",""],newsTableRows(scopedNews,"","",scope),"Sem notícias no período.")}</div></section>
    <section class="panel"><header class="panel-header"><div><h2>Desempenho por categoria editorial</h2><p>Total e média de leituras por matéria em cada editoria${scope==="site"?" (somente site)":""}.</p></div></header>${audienceTable(["#","Categoria","Matérias","Leituras","Média/mat.","Tempo"],categoryNewsRows(data.categorias_noticias||[],scope),"Sem categorias no período.")}</section>
    <section class="panel"><header class="panel-header"><div><h2>Guia, turismo, eventos e iniciativas</h2><p>Interações locais fora das notícias${scope==="site"?" (somente site)":" (Site + App)"}.</p></div></header>${audienceTable(["#","Conteúdo","Interações"],simpleRows(localServices,"nome","total",10),"Sem interações locais no período.")}</section>
   </div>`)}
   ${tabPanel("commercial",commercialPanels(data.comercial||{},scope))}
   ${tabPanel("acquisition",`<div class="audience-split-grid">
    ${peakHoursPanel(data.horarios_pico,scope)}
    <section class="panel"><header class="panel-header"><h2>Páginas mais acessadas (Site)</h2></header>${audienceTable(["#","Página","Acessos"],simpleRows(data.paginas,"pagina","total",12),"Sem páginas no período.")}</section>
    <section class="panel"><header class="panel-header"><h2>Origem dos acessos (Site)</h2></header>${barRows(data.origens,"origem","total",8)}</section>
    <section class="panel"><header class="panel-header"><h2>Dispositivos (Site)</h2></header>${barRows(data.dispositivos,"dispositivo","total",6)}</section>
    <section class="panel"><header class="panel-header"><h2>Buscas internas (Site)</h2></header>${audienceTable(["#","Termo pesquisado","Buscas"],simpleRows(data.buscas,"termo","total",10),"Sem buscas no período.")}</section>
   </div>`)}
   ${scope==="all"?tabPanel("app",`<div class="audience-split-grid app-tab">${appPanels(appStats)}</div>`):""}
   ${tabPanel("google",`<div class="audience-split-grid google-tab">${googlePanels(data.google)}</div>`)}
   ${tabPanel("ads",`<div class="audience-mini-kpis"><article><span>Impressões</span><strong>${fmt(adsImpressions)}</strong></article><article><span>Cliques</span><strong>${fmt(adsClicks)}</strong></article><article><span>CTR médio</span><strong>${adsCtr}</strong></article><article><span>Campanhas</span><strong>${fmt(adsRows.length)}</strong></article></div><section class="panel"><header class="panel-header"><div><h2>Campanhas publicitárias</h2><p>Desempenho dos anúncios internos do site no período.</p></div></header>${audienceTable(["#","Campanha","Impressões","Cliques","CTR"],adsRows.slice(0,12).map((item,index)=>`<tr><td><span class="audience-position">${index+1}</span></td><td><strong class="audience-ellipsis">${esc(item.nome||"Campanha")}</strong></td><td>${fmt(item.impressoes)}</td><td>${fmt(item.cliques)}</td><td>${item.ctr||0}%</td></tr>`),"Sem campanhas no período.")}</section>`)}
  `;

 app.innerHTML=`<section class="audience-page-head" aria-label="Central de audiência">
  <p>${esc(subtitleByScope[scope])} · ${esc(periodLabel)}</p>
  <div class="audience-filters">
   <label><span>Período</span><select id="audience-period"><option value="7" ${!isCustomRange&&data.periodDays===7?"selected":""}>7 dias</option><option value="30" ${!isCustomRange&&data.periodDays===30?"selected":""}>30 dias</option><option value="90" ${!isCustomRange&&data.periodDays===90?"selected":""}>90 dias</option><option value="custom" ${isCustomRange?"selected":""}>Personalizado</option></select></label>
   <label data-custom-date ${isCustomRange?"":"hidden"}><span>Início</span><input id="audience-start" type="date" value="${esc(data.startString)}"></label>
   <label data-custom-date ${isCustomRange?"":"hidden"}><span>Fim</span><input id="audience-end" type="date" value="${esc(data.endString)}"></label>
   <div class="audience-filter-actions"><button class="admin-button secondary" id="audience-apply">Aplicar</button><button class="admin-button secondary" id="audience-export">Exportar CSV</button></div>
  </div>
 </section>
 ${scopeBarHtml(scope,siteViews,appViews)}
 <div class="audience-kpi-grid is-scope-${scope}">${strategicMetrics.map(metricKpi).join("")}</div>
 <nav class="audience-tabs" role="tablist" aria-label="Seções da audiência">
  ${availableTabs.map(([id,label])=>tabButton(id,label)).join("")}
 </nav>
 <div class="audience-tab-panels">${panelsHtml}</div>`;
}
async function renderAudience(days=30,customStart=null,customEnd=null){
 const ticket = ++audienceRequest;
 loading();
 try{
  const range=customStart&&customEnd?{start:customStart,end:customEnd}:editorialDateRange(days);
  const startString=range.start,endString=range.end;
  const periodDays=Math.max(1,(diffCivilDays(endString,startString)??(days-1))+1);
  const previousEndString=addCivilDays(startString,-1),previousStartString=addCivilDays(previousEndString,1-periodDays);
  const [data,ads,google,appStats,goalsRes]=await Promise.all([
   obterAudienciaAvancada(startString,endString),
   db.from("publicidade_resumo").select("nome,impressoes,cliques,ctr").order("impressoes",{ascending:false}).limit(8),
   googleAudience(startString,endString),
   appAudience(startString,endString),
   db.rpc("obter_progresso_metas_audiencia").then(res=>res.error?null:res.data).catch(()=>null)
  ]);
  const hasServerNews=Boolean(data?.noticias_consolidado);
  let newsStats=hasServerNews
   ? {total:Number(data.noticias_consolidado.total||0),site:Number(data.noticias_consolidado.site||0),app:Number(data.noticias_consolidado.app||0),ranking:data.noticias_consolidado.ranking||[]}
   : await consolidatedNewsAudience(startString,endString);
  let previousNewsTotal=hasServerNews
   ? Number(data.anterior?.noticias||0)
   : Number((await consolidatedNewsAudience(previousStartString,previousEndString)).total||0);
  data.recursos=await resourceNames(hasServerNews?(data.recursos||[]):(await mergeNewsPageViews(data.recursos||[],data.paginas||[])));
  data.resumo={...(data.resumo||{}),noticias:newsStats.total};
  if (ticket !== audienceRequest) return;
  const fullDailySeries=Array.isArray(data.serie)?buildDailySeries(startString,endString,data.serie):[];
  const appDailySeries=appStats?.available&&Array.isArray(appStats.daily)?buildAppDailySeries(startString,endString,appStats.daily):[];
  const gaDailySeries=(google?.ga4?.daily||[]).map(item=>({
   dia:item.date,label:fmtShortDay(item.date),fullLabel:fmtFullDay(item.date),visualizacoes:Number(item.screenPageViews||0)
  }));
  const seriesByMode={
   total:completeDailySeries(startString,endString,data.serie,"total"),
   site:completeDailySeries(startString,endString,data.serie,"visualizacoes"),
   app:completeDailySeries(startString,endString,data.serie,"app")
  };
  audienceData={
   ...data,app:appStats,google,adsRows:ads.data||[],noticias_consolidadas:newsStats,goals:goalsRes,
   hasServerNews,previousNewsTotal,fullDailySeries,appDailySeries,gaDailySeries,seriesByMode,
   startString,endString,periodDays,customStart,customEnd
  };
  renderAudienceView();
 }catch(error){
  app.innerHTML=`<div class="admin-card empty-state"><strong>Não foi possível carregar a audiência</strong><p>${esc(error.message)}</p><p>Confirme se a migração de fluxo editorial e audiência foi executada no Supabase.</p></div>`;
 }
}
function exportAudience(){
 if(!audienceData)return;
 const rows=[["Seção","Item","Total"]];
 (audienceData.paginas||[]).forEach(item=>rows.push(["Páginas",item.pagina,item.total]));
 (audienceData.origens||[]).forEach(item=>rows.push(["Origens",item.origem,item.total]));
 (audienceData.dispositivos||[]).forEach(item=>rows.push(["Dispositivos",item.dispositivo,item.total]));
 (audienceData.buscas||[]).forEach(item=>rows.push(["Buscas",item.termo,item.total]));
 (audienceData.recursos||[]).forEach(item=>rows.push(["Conteúdos",`${item.tipo}: ${item.nome}`,item.total]));
 (audienceData.noticias_consolidadas?.ranking||[]).forEach(item=>rows.push(["Notícias (Site+App)",`${item.nome} [${item.categoria_nome||"Geral"}]`,item.total]));
 (audienceData.categorias_noticias||[]).forEach(item=>rows.push(["Categorias editoriais",`${item.categoria} (${item.materias} matérias)`,item.leituras]));
 if(audienceData.engajamento){
  rows.push(["Engajamento","Tempo médio ativo (s)",audienceData.engajamento.tempo_medio_seg||0]);
  rows.push(["Engajamento","Tempo médio em matérias (s)",audienceData.engajamento.tempo_medio_noticia_seg||0]);
  rows.push(["Engajamento","Rolagem média (%)",audienceData.engajamento.scroll_medio_pct||0]);
  rows.push(["Engajamento","Leitura qualificada (%)",audienceData.engajamento.taxa_leitura_qualificada_pct||0]);
 }
 (audienceData.horarios_pico?.horas||[]).forEach(item=>rows.push(["Horário de pico",`${String(item.hora).padStart(2,"0")}h`,item.total]));
 (audienceData.comercial?.empresas||[]).forEach(item=>rows.push(["Comercial (Site+App)",`${item.nome} · ${item.visitas} visitas · ${item.conversao_pct}% conv.`,item.acoes]));
 if(audienceData.goals?.metas){
  Object.entries(audienceData.goals.metas).forEach(([k,v])=>rows.push(["Meta mensal",k,`${audienceData.goals.realizado?.[k]||0} / ${v}`]));
 }
 if(audienceData.app?.available){
  rows.push(["App","Contas criadas (total)",audienceData.app.accountsTotal]);
  rows.push(["App","Contas criadas no período",audienceData.app.accountsCreated]);
  rows.push(["App","Contas autenticadas ativas",audienceData.app.activeSignedAccounts]);
  rows.push(["App","Aparelhos ativos",audienceData.app.ativos]);
  rows.push(["App","Aparelhos ativos no periodo",audienceData.app.ativosPeriodo]);
  rows.push(["App","Usuarios ativos",audienceData.app.activeVisitors]);
  rows.push(["App","Sessoes",audienceData.app.sessions]);
  rows.push(["App","Aberturas",audienceData.app.opens]);
  rows.push(["App","Conteudos vistos",audienceData.app.views]);
  rows.push(["App","Acoes uteis",audienceData.app.commercialActions]);
  rows.push(["App","Buscas",audienceData.app.searchCount]);
  rows.push(["App","Buscas sem resultado",audienceData.app.zeroSearchCount]);
  rows.push(["App","Compartilhamentos",audienceData.app.shareCount]);
  rows.push(["App","Perguntas ao Guia Inteligente",audienceData.app.aiQuestions]);
  rows.push(["App","Roteiros criados",audienceData.app.aiItineraries]);
  rows.push(["App","Roteiros salvos",audienceData.app.itinerarySaves]);
  rows.push(["App","Acoes em telefones uteis",audienceData.app.usefulPhoneActions]);
  rows.push(["App","Favoritos salvos",audienceData.app.favorites]);
  rows.push(["App","Aberturas por notificacao",audienceData.app.notificationOpens]);
  rows.push(["App","Android",audienceData.app.platforms.android]);
  rows.push(["App","iPhone",audienceData.app.platforms.ios]);
  rows.push(["App","Push enviados",audienceData.app.sent]);
  rows.push(["App","Push aceitos",audienceData.app.accepted]);
  rows.push(["App","Cliques em push",audienceData.app.clicks]);
  (audienceData.app.screens||[]).forEach(item=>rows.push(["Telas do app",item.label,item.total]));
  (audienceData.app.zeroSearches||[]).forEach(item=>rows.push(["Buscas sem resultado",item.label,item.total]));
  (audienceData.app.shareTypes||[]).forEach(item=>rows.push(["Compartilhamentos do app",item.label,item.total]));
  (audienceData.app.usefulContacts||[]).forEach(item=>rows.push(["Telefones uteis",item.label,item.total]));
  (audienceData.app.versions||[]).forEach(item=>rows.push(["Versoes do app",item.label,item.total]));
  (audienceData.app.companies||[]).forEach(item=>{
   rows.push(["Empresas · visualizações",item.nome,item.visualizacoes]);
   rows.push(["Empresas · WhatsApp",item.nome,item.whatsapp]);
   rows.push(["Empresas · ligações",item.nome,item.ligacoes]);
   rows.push(["Empresas · rotas",item.nome,item.rotas]);
  });
 }
 const csv="\ufeff"+rows.map(row=>row.map(value=>`"${String(value??"").replaceAll('"','""')}"`).join(";")).join("\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),link=document.createElement("a");
 link.href=url;link.download=`audiencia-eu-amo-urania-${new Date().toISOString().slice(0,10)}.csv`;link.click();URL.revokeObjectURL(url);
}

async function decorateDashboard(){
 const activeView=adminViewFromLocation();
 if(activeView&&activeView!=="dashboard")return;
 const grid=app.querySelector(".dashboard-grid");if(!grid||grid.dataset.editorialReady)return;
 grid.dataset.editorialReady="1";
 try{
  const {count}=await db.from("solicitacoes_aprovacao").select("*",{count:"exact",head:true}).eq("status","pendente");
  if(count&&canReview()){
   grid.insertAdjacentHTML("beforeend",`<article class="metric-card approval-metric"><span>Aguardando aprovação</span><strong>${count}</strong><button id="dashboard-approvals">Abrir fila</button></article>`);
   const alerts=app.querySelector(".cms-alerts");
   alerts?.insertAdjacentHTML("afterbegin",`<div class="cms-alert">${count} matéria(s) aguardando revisão editorial.</div>`);
  }
 }catch{}
}

function refreshChartsAfterToggle(){
 const scope=getAudienceScope();
 const mainBox=document.getElementById("audience-main-chart");
 if(mainBox)mainBox.innerHTML=renderMainChartBody(scope);
 const appBox=document.getElementById("audience-app-chart");
 if(appBox)appBox.innerHTML=renderAppChartBody("app");
 const gaBox=document.getElementById("audience-ga4-chart");
 if(gaBox)gaBox.innerHTML=renderGa4ChartBody();
}

function onClick(event){
 const button=event.target.closest("button");if(!button)return;
 if(button.dataset.audienceScope){
  const nextScope=button.dataset.audienceScope;
  if(["all","site","app"].includes(nextScope)){
   sessionStorage.setItem("audience-scope",nextScope);
   renderAudienceView();
  }
  return;
 }
 if(button.dataset.chartMode){
  const mode=button.dataset.chartMode;
  sessionStorage.setItem("audience-chart-mode",mode);
  document.querySelectorAll("[data-chart-mode]").forEach(item=>item.classList.toggle("active",item===button));
  const box=document.getElementById("audience-main-chart");
  if(box)box.innerHTML=renderMainChartBody(getAudienceScope());
  return;
 }
 if(button.dataset.appMetric){
  const metric=button.dataset.appMetric;
  sessionStorage.setItem("audience-app-metric",metric);
  document.querySelectorAll("[data-app-metric]").forEach(item=>item.classList.toggle("active",item.dataset.appMetric===metric));
  const scope=getAudienceScope();
  if(scope==="app"){
   const mainBox=document.getElementById("audience-main-chart");
   if(mainBox)mainBox.innerHTML=renderAppChartBody("main");
  }
  const appBox=document.getElementById("audience-app-chart");
  if(appBox)appBox.innerHTML=renderAppChartBody("app");
  return;
 }
 if(button.dataset.chartType){
  const [chartId,nextType]=button.dataset.chartType.split(":");
  if(chartId&&nextType){
   sessionStorage.setItem(`audience-chart-type-${chartId}`,nextType);
   document.querySelectorAll(`[data-chart-type^="${chartId}:"]`).forEach(item=>item.classList.toggle("active",item===button));
   if(chartId==="main"){
    const box=document.getElementById("audience-main-chart");
    if(box)box.innerHTML=renderMainChartBody(getAudienceScope());
   }else if(chartId==="app"){
    const box=document.getElementById("audience-app-chart");
    if(box)box.innerHTML=renderAppChartBody("app");
   }else if(chartId==="ga4"){
    const box=document.getElementById("audience-ga4-chart");
    if(box)box.innerHTML=renderGa4ChartBody();
   }else if(chartId==="peak"){
    const box=document.getElementById("audience-peak-chart");
    if(box&&audienceData)box.innerHTML=renderPeakChartBody(audienceData.horarios_pico,getAudienceScope());
   }
  }
  return;
 }
 if(button.dataset.chartOpt){
  const opt=button.dataset.chartOpt;
  if(opt==="avg"){
   const next=!getChartShowAvg();
   sessionStorage.setItem("audience-chart-avg",next?"1":"0");
   document.querySelectorAll('[data-chart-opt="avg"]').forEach(item=>{item.classList.toggle("active",next);item.setAttribute("aria-pressed",next?"true":"false");});
  }else if(opt==="values"){
   const next=!getChartShowValues(audienceData?.periodDays||30);
   sessionStorage.setItem("audience-chart-values",next?"1":"0");
   document.querySelectorAll('[data-chart-opt="values"]').forEach(item=>{item.classList.toggle("active",next);item.setAttribute("aria-pressed",next?"true":"false");});
  }
  refreshChartsAfterToggle();
  return;
 }
 if(button.id==="audience-goals-toggle"){
  const form=document.getElementById("audience-goals-form");
  if(form)form.hidden=!form.hidden;
  return;
 }
 if(button.hasAttribute("data-chart-bar")&&!button.closest(".achart-box")){
  document.querySelectorAll("[data-chart-bar].active").forEach(item=>{if(item!==button)item.classList.remove("active")});
  button.classList.toggle("active");return;
 }
 if(button.dataset.audienceTabButton){
  const tab=button.dataset.audienceTabButton;
  const scope=getAudienceScope();
  document.querySelectorAll("[data-audience-tab-button]").forEach(item=>{item.classList.toggle("active",item===button);item.setAttribute("aria-selected",item===button?"true":"false")});
  document.querySelectorAll("[data-audience-tab]").forEach(item=>item.classList.toggle("active",item.dataset.audienceTab===tab));
  sessionStorage.setItem("audience-tab",tab);
  sessionStorage.setItem(`audience-tab-${scope}`,tab);
  return;
 }
 if(button.dataset.approvalPreview){openPreview(button.dataset.approvalPreview);return}
 if(button.dataset.approvalReview){openReview(button.dataset.approvalReview);return}
 if(button.dataset.approvalComment){
  const item=(app._approvalRows||[]).find(row=>row.id===button.dataset.approvalComment);
  if(item)toast(item.comentario||"Sem comentário.","success");
  return;
 }
 if(button.hasAttribute("data-dialog-close")){document.getElementById("editorial-dialog").innerHTML="";return}
 if(button.dataset.requestChanges){reviewNews(button.dataset.requestChanges,"solicitar_ajustes");return}
 if(button.dataset.approveNews){reviewNews(button.dataset.approveNews,"aprovar",false);return}
 if(button.dataset.publishNews){reviewNews(button.dataset.publishNews,"aprovar",true);return}
 if(button.dataset.sendApproval){sendForApproval(button.dataset.sendApproval);return}
 if(button.id==="audience-apply"){
  const period=document.getElementById("audience-period").value,start=document.getElementById("audience-start").value,end=document.getElementById("audience-end").value;
  if(period==="custom"){renderAudience(30,start,end);return}
  renderAudience(Number(period));return;
 }
 if(button.id==="audience-export"){exportAudience();return}
}

function updateNewsTableFilter(){
 const box=document.getElementById("audience-news-table");
 if(!box||!audienceData)return;
 const scope=getAudienceScope();
 const q=document.getElementById("audience-news-search")?.value||"";
 const cat=document.getElementById("audience-news-category")?.value||"";
 const headers=scope==="app"
  ?["#","Matéria","Categoria","Leituras no App",""]
  :["#","Matéria","Categoria","Leituras","Tempo médio","Leitura %",""];
 box.innerHTML=audienceTable(headers,newsTableRows(scopedNewsList(scope),q,cat,scope),"Nenhuma matéria encontrada com esse filtro.");
}

function updateCompanyTableFilter(query=""){
 const box=document.getElementById("audience-commercial-table");
 if(!box||!audienceData)return;
 const scope=getAudienceScope();
 if(scope==="app"){
  box.innerHTML=audienceTable(["#","Empresa","Impressões","Perfis","WhatsApp","Ligações","Rotas","Ações"],companyPerformanceRows(audienceData.app?.companies||[],query),"Nenhuma empresa encontrada com esse filtro.");
  return;
 }
 const headers=scope==="site"
  ?["#","Empresa","Visitas no site","Cliques no site","Taxa",""]
  :["#","Empresa","Visitas","WhatsApp","Telefone","Rotas","Ações","Conversão",""];
 box.innerHTML=audienceTable(headers,commercialCompanyRows(audienceData.comercial?.empresas||[],query,scope),"Nenhuma empresa encontrada com esse filtro.");
}

function onChange(event){
 if(event.target.id==="audience-news-category"){
  updateNewsTableFilter();
  return;
 }
 if(event.target.id!=="audience-period")return;
 const custom=event.target.value==="custom";
 document.querySelectorAll("[data-custom-date]").forEach(item=>{item.hidden=!custom});
}

function onInput(event){
 if(event.target.id==="audience-news-search"){
  updateNewsTableFilter();
  return;
 }
 if(event.target.id==="audience-company-search"){
  updateCompanyTableFilter(event.target.value);
 }
}

async function onSubmit(event){
 if(event.target.id!=="audience-goals-form")return;
 event.preventDefault();
 const form=event.target,btn=form.querySelector('button[type="submit"]');
 const fd=new FormData(form);
 const payload={
  visualizacoes:Number(fd.get("visualizacoes")||0),
  noticias:Number(fd.get("noticias")||0),
  acoes_comerciais:Number(fd.get("acoes_comerciais")||0),
  contas_app:Number(fd.get("contas_app")||0)
 };
 if(btn){btn.disabled=true;btn.textContent="Salvando…";}
 try{
  const {error}=await db.rpc("salvar_metas_audiencia",{p_metas:payload});
  if(error)throw error;
  toast("Metas mensais atualizadas.");
  renderAudience(audienceData?.periodDays||30,audienceData?.customStart||null,audienceData?.customEnd||null);
 }catch(error){
  toast(error.message||"Não foi possível salvar as metas.","error");
  if(btn){btn.disabled=false;btn.textContent="Salvar metas";}
 }
}

let listeners;
export async function mount(container, {view}) {
  listeners = new AbortController();
  container.addEventListener("click", onClick, {signal: listeners.signal});
  container.addEventListener("change", onChange, {signal: listeners.signal});
  container.addEventListener("input", onInput, {signal: listeners.signal});
  container.addEventListener("submit", onSubmit, {signal: listeners.signal});
  bindChartInteractions(container, listeners.signal);
  await (view === "audiencia" ? renderAudience() : renderApprovals());
}
export function unmount() {
  listeners?.abort();
  audienceRequest++;
  audienceData=null;
}
export { sendForApproval };
