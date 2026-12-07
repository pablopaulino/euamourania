import { getSupabase } from "./supabaseClient.js";

const db = () => getSupabase();

async function countRelated(supabase, table, field, id) {
  const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true }).eq(field, id);
  if (error && error.code !== "42P01") throw error;
  return count || 0;
}

async function fetchAllPages(buildQuery, pageSize = 1000) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await buildQuery().range(offset, offset + pageSize - 1);
    if (error) throw error;
    const chunk = data || [];
    rows.push(...chunk);
    if (chunk.length < pageSize) break;
  }
  return rows;
}

export async function obterResumoMelhores() {
  const supabase = db();
  const count = async (table, filters = {}, neqFilters = {}) => {
    let query = supabase.from(table).select("*", { count: "exact", head: true });
    Object.entries(filters).forEach(([field, value]) => {
      if (value !== undefined && value !== null && value !== "") query = query.eq(field, value);
    });
    Object.entries(neqFilters).forEach(([field, value]) => {
      if (value !== undefined && value !== null && value !== "") query = query.neq(field, value);
    });
    const { count: total, error } = await query;
    if (error) throw error;
    return total || 0;
  };
  const countVisibleEditions = async () => {
    const { count: total, error } = await supabase
      .from("melhores_edicoes")
      .select("*", { count: "exact", head: true })
      .neq("status", "arquivada");
    if (error) throw error;
    return total || 0;
  };

  let { data: edicaoAtiva, error: activeError } = await supabase
    .from("melhores_edicoes")
    .select("*")
    .in("status", ["indicacoes_abertas", "indicacoes_encerradas", "votacao_aberta", "votacao_encerrada", "apuracao", "resultado_publicado"])
    .order("ano", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (activeError) throw activeError;

  // Fallback seguro: se não houver edição ativa (ex.: 2026 arquivada e 2027 em planejamento),
  // usa a edição mais recente para nunca somar a base inteira sem filtro.
  let edicaoReferencia = edicaoAtiva;
  if (!edicaoReferencia) {
    const { data: latestEdition, error: latestError } = await supabase
      .from("melhores_edicoes")
      .select("*")
      .order("ano", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestError) throw latestError;
    edicaoReferencia = latestEdition || null;
  }

  const refId = edicaoReferencia?.id || null;
  const [edicoes, categorias, indicados, ativos, indicacoesPendentes] = await Promise.all([
    countVisibleEditions(),
    refId ? count("melhores_categorias", { edicao_id: refId }, { status: "arquivado" }) : 0,
    refId ? count("melhores_indicados", { edicao_id: refId }, { status: "arquivado" }) : 0,
    refId ? count("melhores_indicados", { edicao_id: refId, status: "ativo" }) : 0,
    refId ? count("melhores_indicacoes", { edicao_id: refId, status: "pendente" }) : 0
  ]);

  return { edicaoAtiva, edicaoReferencia, edicoes, categorias, indicados, indicadosAtivos: ativos, indicacoesPendentes };
}

function isoDateDaysAgo(days) {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
  const end = new Date();
  const start = new Date(end.getTime() - Math.max(0, Number(days || 30) - 1) * 24 * 60 * 60 * 1000);
  return { inicio: formatter.format(start), fim: formatter.format(end) };
}

export async function obterAudienciaMelhores({ edicaoId = "", dias = 30, inicio = "", fim = "" } = {}) {
  const supabase = db();
  let p_inicio = null;
  let p_fim = null;
  if (inicio && fim) {
    p_inicio = inicio;
    p_fim = fim;
  } else if (String(dias) !== "all") {
    const range = isoDateDaysAgo(Number(dias || 30));
    p_inicio = range.inicio;
    p_fim = range.fim;
  }

  const { data, error } = await supabase.rpc("obter_audiencia_melhores", {
    p_edicao_id: edicaoId || null,
    p_inicio,
    p_fim
  });
  if (error) throw error;

  const resumo = data?.resumo || {};
  const pages = (data?.paginas || []).map(item => ({
    pagina: item.pagina || "/",
    total: Number(item.visualizacoes || item.views_modulo || 0),
    visualizacoes: Number(item.visualizacoes || 0),
    viewsModulo: Number(item.views_modulo || 0),
    sessoes: Number(item.sessoes || 0)
  }));
  const daily = (data?.por_dia || []).map(item => {
    const raw = String(item.dia || "");
    const label = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw.slice(8, 10)}/${raw.slice(5, 7)}/${raw.slice(0, 4)}` : raw;
    return {
      dia: label,
      iso: raw,
      pageViews: Number(item.page_views || 0),
      viewsModulo: Number(item.views_modulo || 0),
      votosConcluidos: Number(item.votos_concluidos || 0),
      eventosApp: Number(item.eventos_app || 0),
      total: Number(item.page_views || item.views_modulo || 0)
    };
  });

  const pageViews = Number(resumo.visualizacoes_paginas || 0);
  const moduleViews = Number(resumo.views_modulo || 0);
  return {
    periodoDias: String(dias) === "all" ? Number(data?.periodo?.dias || 0) : Number(dias || 30),
    periodo: data?.periodo || { inicio: p_inicio, fim: p_fim },
    total: Number(resumo.total_eventos || 0),
    views: pageViews || moduleViews,
    pageViews,
    moduleViews,
    uniqueSessions: Number(resumo.sessoes_unicas || 0),
    cardImpressions: Number(resumo.impressoes_cards || 0),
    appEvents: Number(resumo.eventos_app || 0),
    voteStart: Number(resumo.votos_iniciados || 0),
    voteComplete: Number(resumo.votos_concluidos || 0),
    voteAbandon: Number(resumo.votos_abandonados || 0),
    voteError: Number(resumo.votos_erro || 0),
    indicationsStart: Number(resumo.indicacoes_iniciadas || 0),
    indications: Number(resumo.indicacoes_concluidas || 0),
    indicationsError: Number(resumo.indicacoes_erro || 0),
    shares: Number(resumo.compartilhamentos || 0),
    ctas: Number(resumo.cliques_cta || 0),
    completionRate: Number(resumo.taxa_conclusao || 0),
    officialVotes: data?.votos_oficiais || null,
    byDevice: (data?.por_dispositivo || []).map(item => ({ label: item.label || "Não informado", total: Number(item.total || 0) })),
    byOrigin: (data?.por_origem || []).map(item => ({ label: item.label || "Direto", total: Number(item.total || 0) })),
    pages,
    daily
  };
}

export function edicaoTemHistoricoOficial(edicao) {
  if (!edicao) return false;
  return ["resultado_publicado", "arquivada"].includes(edicao.status)
    || edicao.tem_resultados_publicados === true
    // Without an authenticated results check, retain the conservative lock.
    || (edicao.tem_resultados_publicados === undefined && Boolean(edicao.resultado_publicado_em));
}

export async function listarEdicoes() {
  const { data, error } = await db()
    .from("melhores_edicoes")
    .select("*, melhores_resultados(publicado)")
    .order("ano", { ascending: false });
  if (error) throw error;
  return (data || []).map(({ melhores_resultados, ...edicao }) => ({
    ...edicao,
    tem_resultados_publicados: Array.isArray(melhores_resultados)
      ? melhores_resultados.some(resultado => resultado.publicado === true)
      : undefined
  }));
}

export async function listarEdicoesParaCopiaCategorias() {
  const { data, error } = await db()
    .from("melhores_edicoes")
    .select("id,ano,nome,status")
    .order("ano", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function salvarEdicao(payload) {
  const { id, ...dados } = payload;
  const query = id
    ? db().from("melhores_edicoes").update(dados).eq("id", id)
    : db().from("melhores_edicoes").insert(dados);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}

async function garantirEdicaoMutavel(edicaoId) {
  const supabase = db();
  const { data: edicao, error } = await supabase
    .from("melhores_edicoes")
    .select("status,resultado_publicado_em")
    .eq("id", edicaoId)
    .single();
  if (error) throw error;
  const { count, error: resultsError } = await supabase
    .from("melhores_resultados")
    .select("id", { count: "exact", head: true })
    .eq("edicao_id", edicaoId)
    .eq("publicado", true);
  if (resultsError) throw resultsError;
  if (edicaoTemHistoricoOficial({ ...edicao, tem_resultados_publicados: count == null ? undefined : count > 0 })) {
    throw new Error("Esta edição tem resultados oficiais e deve permanecer no histórico.");
  }
}

export async function excluirEdicao(id) {
  await garantirEdicaoMutavel(id);
  const supabase = db();
  await supabase.from("melhores_indicacoes").update({ indicado_gerado_id: null }).eq("edicao_id", id);
  const { error } = await supabase.from("melhores_edicoes").delete().eq("id", id);
  if (error) throw error;
}

export async function listarCategorias(edicaoId) {
  let query = db()
    .from("melhores_categorias")
    .select("*, melhores_edicoes(ano,nome)")
    .neq("status", "arquivado")
    .order("ordem", { ascending: true })
    .order("nome", { ascending: true });
  if (edicaoId) query = query.eq("edicao_id", edicaoId);
  const { data, error } = await query;
  if (error) throw error;
  if (!data?.length) return [];
  let tieQuery = db().from("melhores_desempates").select("categoria_id,indicado_id");
  if (edicaoId) tieQuery = tieQuery.eq("edicao_id", edicaoId);
  const { data: tieDecisions, error: tieError } = await tieQuery;
  if (tieError) throw tieError;
  const winnerByCategory = new Map((tieDecisions || []).map(item => [item.categoria_id, item.indicado_id]));
  return data.map(item => ({ ...item, desempate_vencedor_id: winnerByCategory.get(item.id) || null }));
}

export async function salvarCategoria(payload) {
  const { id, desempate_vencedor_id, ...dados } = payload;
  const query = id
    ? db().from("melhores_categorias").update(dados).eq("id", id)
    : db().from("melhores_categorias").insert(dados);
  const { data, error } = await query.select().single();
  if (error) throw error;
  if (id && desempate_vencedor_id !== undefined) {
    const tieQuery = desempate_vencedor_id
      ? db().from("melhores_desempates").upsert({
        categoria_id: data.id,
        edicao_id: data.edicao_id,
        indicado_id: desempate_vencedor_id
      }, { onConflict: "categoria_id" })
      : db().from("melhores_desempates").delete().eq("categoria_id", data.id);
    const { error: tieError } = await tieQuery;
    if (tieError) throw tieError;
  }
  return data;
}

export async function copiarCategoriasEntreEdicoes({ origemEdicaoId, destinoEdicaoId }) {
  if (!origemEdicaoId || !destinoEdicaoId) throw new Error("Informe as edições de origem e destino.");
  if (origemEdicaoId === destinoEdicaoId) throw new Error("Escolha edições diferentes para copiar as categorias.");
  await garantirEdicaoMutavel(destinoEdicaoId);

  const supabase = db();
  const campos = [
    "nome",
    "slug",
    "descricao",
    "imagem_url",
    "icone",
    "ordem",
    "status",
    "limite_indicados",
    "permite_indicacao_publica",
    "permite_multiplos_votos",
    "max_escolhas",
    "criterios_especificos",
    "regra_desempate",
    "visibilidade_publica"
  ];
  const [{ data: origem, error: origemError }, { data: destino, error: destinoError }] = await Promise.all([
    supabase
      .from("melhores_categorias")
      .select(campos.join(","))
      .eq("edicao_id", origemEdicaoId)
      .neq("status", "arquivado")
      .order("ordem", { ascending: true })
      .order("nome", { ascending: true }),
    supabase
      .from("melhores_categorias")
      .select("slug")
      .eq("edicao_id", destinoEdicaoId)
  ]);
  if (origemError) throw origemError;
  if (destinoError) throw destinoError;

  const slugsExistentes = new Set((destino || []).map(item => item.slug));
  const novasCategorias = (origem || [])
    .filter(item => !slugsExistentes.has(item.slug))
    .map(item => ({ ...item, edicao_id: destinoEdicaoId }));

  if (novasCategorias.length) {
    const { error } = await supabase.from("melhores_categorias").insert(novasCategorias);
    if (error) throw error;
  }

  return {
    copiadas: novasCategorias.length,
    ignoradas: (origem || []).length - novasCategorias.length,
    totalOrigem: (origem || []).length
  };
}

export async function excluirCategoria(id) {
  const supabase = db();
  const { data: categoria, error: categoryError } = await supabase.from("melhores_categorias").select("edicao_id").eq("id", id).single();
  if (categoryError) throw categoryError;
  await garantirEdicaoMutavel(categoria.edicao_id);
  await supabase.from("melhores_indicacoes").update({ indicado_gerado_id: null }).eq("categoria_id", id);
  const { error } = await supabase.from("melhores_categorias").delete().eq("id", id);
  if (error) throw error;
}

export async function listarIndicados({ edicaoId, categoriaId } = {}) {
  return fetchAllPages(() => {
    let query = db()
      .from("melhores_indicados")
      .select("*, melhores_edicoes(ano,nome), melhores_categorias(nome), guia_comercial(nome,imagem_url,whatsapp,instagram,endereco)")
      .neq("status", "arquivado")
      .order("ordem", { ascending: true })
      .order("nome", { ascending: true });
    if (edicaoId) query = query.eq("edicao_id", edicaoId);
    if (categoriaId) query = query.eq("categoria_id", categoriaId);
    return query;
  });
}

export async function salvarIndicado(payload) {
  const { id, ...dados } = payload;
  const query = id
    ? db().from("melhores_indicados").update(dados).eq("id", id)
    : db().from("melhores_indicados").insert(dados);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}

export async function excluirIndicado(id) {
  const supabase = db();
  const { data: indicado, error: nomineeError } = await supabase.from("melhores_indicados").select("edicao_id").eq("id", id).single();
  if (nomineeError) throw nomineeError;
  await garantirEdicaoMutavel(indicado.edicao_id);
  await supabase.from("melhores_indicacoes").update({ indicado_gerado_id: null }).eq("indicado_gerado_id", id);
  const { error } = await supabase.from("melhores_indicados").delete().eq("id", id);
  if (error) throw error;
}

export async function listarIndicacoes({ edicaoId, status } = {}) {
  return fetchAllPages(() => {
    let query = db()
      .from("melhores_indicacoes")
      .select("*, melhores_edicoes(ano,nome), melhores_categorias(nome), melhores_indicados(nome)")
      .order("criado_em", { ascending: false });
    if (edicaoId) query = query.eq("edicao_id", edicaoId);
    if (status) query = query.eq("status", status);
    return query;
  });
}

export async function moderarIndicacao(id, payload) {
  const { data: auth } = await db().auth.getUser();
  const { data, error } = await db()
    .from("melhores_indicacoes")
    .update({
      ...payload,
      moderado_por: auth?.user?.id || null,
      moderado_em: new Date().toISOString()
    })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function excluirIndicacao(id) {
  const { error } = await db().from("melhores_indicacoes").delete().eq("id", id);
  if (error) throw error;
}

export async function listarGuiaComercial() {
  return fetchAllPages(() => db()
    .from("guia_comercial")
    .select("id,nome,imagem_url,whatsapp,instagram,site,endereco,descricao,status")
    .order("nome", { ascending: true }));
}

export async function listarTurismo() {
  return fetchAllPages(() => db()
    .from("turismo")
    .select("id,nome,slug,imagem_url,endereco,descricao,status")
    .order("nome", { ascending: true })).catch(() => []);
}

export async function listarInstagramVotos(edicaoId) {
  return fetchAllPages(() => {
    let query = db()
      .from("melhores_instagram_votos")
      .select("*, melhores_categorias(nome), melhores_indicados(nome)")
      .order("criado_em", { ascending: false });
    if (edicaoId) query = query.eq("edicao_id", edicaoId);
    return query;
  });
}

export async function salvarInstagramVoto(payload) {
  const { data, error } = await db()
    .from("melhores_instagram_votos")
    .upsert(payload, { onConflict: "edicao_id,categoria_id,indicado_id" })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function salvarInstagramCategoria(payloads) {
  if (!payloads.length) throw new Error("Informe ao menos um resultado para salvar.");
  const { data, error } = await db()
    .from("melhores_instagram_votos")
    .upsert(payloads, { onConflict: "edicao_id,categoria_id,indicado_id" })
    .select();
  if (error) throw error;
  return data || [];
}

export async function excluirInstagramVoto(id) {
  const { error } = await db().from("melhores_instagram_votos").delete().eq("id", id);
  if (error) throw error;
}

export async function obterApuracao(edicaoId) {
  const { data, error } = await db().rpc("melhores_obter_apuracao", { p_edicao: edicaoId });
  if (error) throw error;
  return data || [];
}

export async function consultarAgendamentoResultado(edicaoId) {
  const { data, error } = await db().rpc("melhores_consultar_agendamento", { p_edicao: edicaoId });
  if (error) throw error;
  return data?.[0] || null;
}

export async function prepararResultadoAgendado(edicaoId, metodologia) {
  const { data, error } = await db().rpc("melhores_preparar_resultado_agendado", { p_edicao: edicaoId, p_metodologia: metodologia || null });
  if (error) throw error;
  return data;
}

export async function cancelarAgendamentoResultado(edicaoId) {
  const { error } = await db().rpc("melhores_cancelar_agendamento", { p_edicao: edicaoId });
  if (error) throw error;
}

export async function publicarResultado(edicaoId, metodologia) {
  const { data, error } = await db().rpc("melhores_publicar_resultado", {
    p_edicao: edicaoId,
    p_metodologia: metodologia || null
  });
  if (error) throw error;
  return data;
}

export async function listarResultados(edicaoId) {
  return fetchAllPages(() => {
    let query = db()
      .from("melhores_resultados")
      .select("*, melhores_categorias(nome), melhores_indicados(nome,imagem_url)")
      .order("colocacao", { ascending: true });
    if (edicaoId) query = query.eq("edicao_id", edicaoId);
    return query;
  });
}

export async function listarVotos({ edicaoId, status } = {}) {
  let query = db()
    .from("melhores_votos")
    .select("id,edicao_id,categoria_id,indicado_id,origem,status,motivo_bloqueio,criado_em,melhores_categorias(nome),melhores_indicados(nome)")
    .order("criado_em", { ascending: false })
    .limit(300);
  if (edicaoId) query = query.eq("edicao_id", edicaoId);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function obterConsolidadoEdicao(edicaoId) {
  if (!edicaoId) return null;
  const { data, error } = await db()
    .from("melhores_consolidados")
    .select("*")
    .eq("edicao_id", edicaoId)
    .eq("tipo", "edicao")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function contarVotosPorStatus(edicaoId, statuses, { onlyOfficial = true } = {}) {
  const counts = await Promise.all(statuses.map(async status => {
    let query = db().from("melhores_votos")
      .select("id", { count: "exact", head: true })
      .eq("status", status);
    if (edicaoId) query = query.eq("edicao_id", edicaoId);
    if (onlyOfficial) query = query.in("origem", ["site", "app"]);
    const { count, error } = await query;
    if (error) throw error;
    if (count === null) throw new Error("Não foi possível contar os votos.");
    return [status, count];
  }));
  const liveSum = counts.reduce((sum, [, value]) => sum + Number(value || 0), 0);
  if (edicaoId && liveSum === 0) {
    const consolidated = await obterConsolidadoEdicao(edicaoId).catch(() => null);
    if (consolidated && Number(consolidated.total_votos || 0) > 0) {
      const map = {
        valido: Number(consolidated.votos_validos || 0),
        suspeito: Number(consolidated.votos_suspeitos || 0),
        bloqueado: Number(consolidated.votos_bloqueados || 0),
        anulado: Number(consolidated.votos_anulados || 0)
      };
      return statuses.map(status => [status, map[status] ?? 0]);
    }
  }
  return counts;
}

export async function contarVotosPorCanal(edicaoId) {
  if (!edicaoId) return { web: 0, app: 0, testes: 0, votantesUnicos: 0, fonte: "votos" };
  const [webRes, appRes, testRes] = await Promise.all([
    db().from("melhores_votos").select("id", { count: "exact", head: true }).eq("edicao_id", edicaoId).eq("status", "valido").eq("origem", "site"),
    db().from("melhores_votos").select("id", { count: "exact", head: true }).eq("edicao_id", edicaoId).eq("status", "valido").eq("origem", "app"),
    db().from("melhores_votos").select("id", { count: "exact", head: true }).eq("edicao_id", edicaoId).in("origem", ["admin_teste", "importacao"])
  ]);
  if (webRes.error) throw webRes.error;
  if (appRes.error) throw appRes.error;
  const web = webRes.count || 0;
  const app = appRes.count || 0;
  const testes = testRes.error ? 0 : (testRes.count || 0);
  if (web === 0 && app === 0) {
    const consolidated = await obterConsolidadoEdicao(edicaoId).catch(() => null);
    if (consolidated && Number(consolidated.total_votos || 0) > 0) {
      return {
        web: Number(consolidated.estatisticas?.votos_web || 0),
        app: Number(consolidated.estatisticas?.votos_app || 0),
        testes: Number(consolidated.estatisticas?.votos_nao_oficiais || 0),
        votantesUnicos: Number(consolidated.votantes_unicos || 0),
        fonte: "consolidado"
      };
    }
  }
  return { web, app, testes, votantesUnicos: 0, fonte: "votos" };
}

export async function listarVotosAuditoria(edicaoId) {
  if (!edicaoId) throw new Error("Selecione uma edição para exportar.");
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db().from("melhores_votos")
      .select("id,edicao_id,categoria_id,indicado_id,origem,status,motivo_bloqueio,criado_em")
      .eq("edicao_id", edicaoId).order("criado_em", { ascending: true })
      .order("id", { ascending: true }).range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

export async function listarAuditoria(edicaoId) {
  let query = db()
    .from("melhores_auditoria")
    .select("*")
    .order("criado_em", { ascending: false })
    .limit(300);
  if (edicaoId) query = query.eq("edicao_id", edicaoId);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function limparVotosManual(edicaoId) {
  const { data, error } = await db().rpc("melhores_limpar_votos_edicao_manual", { p_edicao: edicaoId });
  if (error) throw error;
  return data;
}

export async function confirmarExportacaoVotos(edicaoId, sha256Csv, totalLinhas) {
  const { error } = await db().rpc("melhores_confirmar_exportacao_votos", {
    p_edicao: edicaoId, p_sha256_csv: sha256Csv, p_total_linhas: totalLinhas
  });
  if (error) throw error;
}

function appTablesMissing(error) {
  return error?.code === "42P01" || error?.code === "PGRST106" || error?.code === "PGRST205" || /app_melhores_/i.test(error?.message || "");
}

export async function listarCampanhasApp() {
  const { data, error } = await db()
    .from("app_melhores_campanhas")
    .select("*, melhores_edicoes(id,nome,ano,status,resultado_publicado_em,divulgacao_em)")
    .neq("status", "arquivada")
    .order("ordem_home", { ascending: true })
    .order("criado_em", { ascending: false });
  if (error) {
    if (appTablesMissing(error)) return [];
    throw error;
  }
  return data || [];
}

export async function obterCampanhaApp(id) {
  const { data, error } = await db()
    .from("app_melhores_campanhas")
    .select("*, melhores_edicoes(id,nome,ano,status,resultado_publicado_em,divulgacao_em)")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    if (appTablesMissing(error)) return null;
    throw error;
  }
  return data;
}

export async function salvarCampanhaApp(payload) {
  const { id, ...dados } = payload;
  const query = id
    ? db().from("app_melhores_campanhas").update(dados).eq("id", id)
    : db().from("app_melhores_campanhas").insert(dados);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}

export async function listarVencedoresApp(campanhaId) {
  if (!campanhaId) return [];
  const { data, error } = await db()
    .from("app_melhores_vencedores")
    .select("*, melhores_categorias(id,nome), melhores_indicados(id,nome), guia_comercial(id,nome,slug,imagem_url,categoria_nome,status)")
    .eq("campanha_id", campanhaId)
    .neq("status", "arquivado")
    .order("ordem", { ascending: true })
    .order("categoria_nome", { ascending: true });
  if (error) {
    if (appTablesMissing(error)) return [];
    throw error;
  }
  return data || [];
}

export async function salvarVencedorApp(payload) {
  const { id, ...dados } = payload;
  const query = id
    ? db().from("app_melhores_vencedores").update(dados).eq("id", id)
    : db().from("app_melhores_vencedores").insert(dados);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}

export async function arquivarVencedorApp(id) {
  const { error } = await db()
    .from("app_melhores_vencedores")
    .update({ status: "arquivado" })
    .eq("id", id);
  if (error) throw error;
}

export async function listarResultadosPublicadosEdicao(edicaoId) {
  if (!edicaoId) return [];
  const { data, error } = await db()
    .from("melhores_resultados")
    .select("*, melhores_categorias(id,nome), melhores_indicados(id,nome,imagem_url,descricao_curta,instagram,whatsapp,site,endereco,guia_comercial_id,guia_comercial(id,nome,imagem_url,status))")
    .eq("edicao_id", edicaoId)
    .eq("publicado", true)
    .eq("vencedor", true)
    .order("colocacao", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function importarVencedoresApp(campanhaId) {
  const { data, error } = await db().rpc("app_melhores_importar_vencedores", { p_campanha: campanhaId });
  if (error) throw error;
  return data || 0;
}
