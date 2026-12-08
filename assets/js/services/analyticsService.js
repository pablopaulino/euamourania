import { getSupabase } from "./supabaseClient.js";

const SESSION_KEY = "euamourania_audience_session";
const SOURCE_KEY = "euamourania_audience_source";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function defaultSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function defaultSource() {
  try {
    const stored = sessionStorage.getItem(SOURCE_KEY);
    if (stored) return stored;
    const utm = new URLSearchParams(location.search).get("utm_source");
    const ref = document.referrer ? new URL(document.referrer) : null;
    const value = (utm || (!ref || ref.origin === location.origin ? "Direto" : ref.hostname)).slice(0, 160);
    sessionStorage.setItem(SOURCE_KEY, value);
    return value;
  } catch {
    return "Direto";
  }
}

function defaultDevice() {
  try {
    const width = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
    return width < 768 ? "mobile" : width < 1100 ? "tablet" : "desktop";
  } catch {
    return null;
  }
}

export async function registrarEventoSite(tipo,{pagina=typeof location!=="undefined"?location.pathname:"/",recursoTipo=null,recursoId=null,destino=null,sessaoHash=null,origem=null,dispositivo=null,metadados={}}={}){
  const safeId = UUID_RE.test(String(recursoId || "").trim()) ? String(recursoId).trim() : null;
  const {error}=await getSupabase().rpc("registrar_evento_site",{
    p_tipo:tipo,p_pagina:pagina,p_recurso_tipo:recursoTipo,p_recurso_id:safeId,p_destino:destino,
    p_sessao_hash:sessaoHash||defaultSessionId(),p_origem:origem||defaultSource(),p_dispositivo:dispositivo||defaultDevice(),p_metadados:metadados
  });
  if(error) console.warn("Insight não registrado:",error.message);
}

async function fetchAnalyticsPages(buildQuery, maxRows = 10000) {
  const rows = [];
  for (let offset = 0; offset < maxRows; offset += 1000) {
    const { data, error } = await buildQuery().range(offset, offset + 999);
    if (error) throw error;
    const chunk = data || [];
    rows.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return rows;
}

export async function obterInsights(dias=30){
  const desde=new Date();desde.setDate(desde.getDate()-dias+1);
  return fetchAnalyticsPages(() => getSupabase().from("analytics_eventos")
    .select("tipo,pagina,recurso_tipo,recurso_id,destino,criado_em,dia")
    .gte("criado_em",desde.toISOString()).order("criado_em",{ascending:false}));
}

export async function obterMaisAcessados(tabela,limite=8){
  const titulo=tabela==="noticias"?"titulo":"nome";
  const {data,error}=await getSupabase().from(tabela)
    .select(`id,${titulo},slug,visualizacoes`).order("visualizacoes",{ascending:false}).limit(limite);
  if(error) throw error;
  return data||[];
}

export async function obterAudienciaAvancada(inicio,fim){
  const {data,error}=await getSupabase().rpc("obter_audiencia_avancada",{
    p_inicio:inicio,p_fim:fim
  });
  if(error) throw error;
  const result=data||{};
  if (result.resumo && result.resumo.cliques_conteudo !== undefined) {
    return result;
  }
  const inicioIso=`${inicio}T00:00:00-03:00`;
  const fimDate=new Date(`${fim}T00:00:00-03:00`);
  fimDate.setDate(fimDate.getDate()+1);
  const clicks = await fetchAnalyticsPages(() => getSupabase().from("analytics_eventos")
    .select("tipo,recurso_tipo,recurso_id")
    .in("tipo",["guia_click","turismo_click","evento_click","link_click"])
    .gte("criado_em",inicioIso).lt("criado_em",fimDate.toISOString()));
  const grouped=new Map((result.recursos||[]).map(item=>[
    `${item.tipo}:${item.id}`,
    {...item,total:Number(item.total||0)}
  ]));
  (clicks||[]).forEach(item=>{
    const key=`${item.recurso_tipo}:${item.recurso_id}`;
    const current=grouped.get(key)||{tipo:item.recurso_tipo,id:item.recurso_id,evento:item.tipo,total:0};
    current.total++;grouped.set(key,current);
  });
  result.resumo={...(result.resumo||{}),cliques_conteudo:(clicks||[]).length};
  result.recursos=[...grouped.values()].sort((a,b)=>b.total-a.total);
  return result;
}
