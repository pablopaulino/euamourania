import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

// 1. Fase 1 — Rastreamento imediato de matérias, cooldown de 10s, separação impressão vs abertura e UUID guard
const analytics = read("assets/js/pages/analytics-page.js");
assert.ok(analytics.includes("readInitialJson(\"initial-news-data\")"), "noticiaView deve ler #initial-news-data sem consulta HTTP extra.");
assert.ok(analytics.includes("10 * 1000"), "Cooldown de page_view/noticia_view deve ser 10 segundos (e não 30 minutos).");
assert.ok(!analytics.includes("30*60*1000") && !analytics.includes("30 * 60 * 1000"), "Cooldown antigo de 30 minutos não deve permanecer.");
assert.ok(analytics.includes("safeUuid"), "analytics-page.js deve validar UUID antes de enviar p_recurso_id.");
assert.ok(analytics.includes('"guia_impression"') && analytics.includes('"turismo_impression"') && analytics.includes('"evento_impression"'), "Rolagem de cards em listas deve emitir *_impression e não inflar *_view.");
assert.ok(analytics.includes("iniciativa_view") && analytics.includes("share_click"), "analytics-page.js deve registrar iniciativa_view e share_click.");
assert.ok(analytics.includes('"/eventos/agenda/"') || analytics.includes('path.startsWith("/eventos/agenda/")'), "detailView deve cobrir /eventos/agenda/:slug.");

// 2. Cobertura da Home, /app*, convite, descadastrar, busca, /divulgue e GA4 + banner de cookies
const homeJs = read("preview/home/home-preview.js");
assert.ok(homeJs.includes("/assets/js/pages/analytics-page.js") && homeJs.includes("/assets/js/pages/google-analytics-page.js"), "Home (/) deve carregar analytics-page.js e google-analytics-page.js.");
assert.ok(homeJs.includes("!document.hidden"), "Rotação de banners da Home deve pausar impressões quando a aba estiver oculta.");

const gaJs = read("assets/js/pages/google-analytics-page.js");
assert.ok(gaJs.includes('import("./cookie-consent.js")'), "google-analytics-page.js deve carregar cookie-consent.js automaticamente nas páginas Site 2026 sem banner.");

for (const file of [
  "assets/js/pages/app-page.js",
  "assets/js/pages/parceiros-page.js",
  "assets/js/pages/app-partner-subscription-page.js",
  "convite/natal-premiado.html",
  "descadastrar.html"
]) {
  const src = read(file);
  assert.ok(src.includes("analytics-page.js") && src.includes("google-analytics-page.js"), `${file} deve carregar analytics-page.js e google-analytics-page.js.`);
}

const searchJs = read("preview/busca/search-preview.js");
assert.ok(!searchJs.includes('history.replaceState({}, "", `/preview/busca/'), "search-preview.js não deve forçar /preview/busca/ na URL de produção.");
assert.ok(read("assets/js/pages/public-submissions.js").includes('new CustomEvent("public-submission:success"'), "public-submissions.js deve disparar public-submission:success para divulgue_formulario_enviado.");
assert.ok(read("assets/js/pages/melhores-votacao-page.js").includes("registrarPageViewSpa(location.pathname"), "melhores-votacao-page.js deve registrar page_view SPA no popstate.");

// SSR detail attributes
const { renderNews, renderInitiative } = require("../lib/site-2026-detail-ssr.js");
const newsHtml = renderNews({ id: "123e4567-e89b-42d3-a456-426614174000", slug: "teste", titulo: "Teste", resumo: "Resumo", publicado_em: "2026-12-08T12:00:00Z" });
assert.ok(newsHtml.includes('data-noticia-id="123e4567-e89b-42d3-a456-426614174000"'), "SSR da notícia deve incluir data-noticia-id.");
const initHtml = renderInitiative({ id: "123e4567-e89b-42d3-a456-426614174001", slug: "acao", titulo: "Ação", resumo: "Resumo" });
assert.ok(initHtml.includes('data-initiative-id="123e4567-e89b-42d3-a456-426614174001"'), "SSR de iniciativa deve incluir data-initiative-id.");

const eventSsr = read("lib/event-ssr.js");
assert.ok(eventSsr.includes("data-event-principal-id") && eventSsr.includes("data-event-edition-id"), "SSR de eventos tradicionais e edições deve expor data-event-*-id.");

// 3. Fase 2 — Migration SQL Site + App
const sql = read("supabase/migrations/20261208120000_audiencia_site_app_unificacao.sql");
assert.ok(sql.includes("update public.noticias") && sql.includes("p_tipo = 'noticia_view'"), "registrar_evento_app deve incrementar noticias.visualizacoes.");
assert.ok(sql.includes("update public.guia_comercial") && sql.includes("p_tipo = 'empresa_view'"), "registrar_evento_app deve incrementar guia_comercial.visualizacoes.");
assert.ok(sql.includes("update public.turismo") && sql.includes("p_tipo = 'turismo_view'"), "registrar_evento_app deve incrementar turismo.visualizacoes.");
assert.ok(sql.includes("'noticias_consolidado'") && sql.includes("'cliques_conteudo'"), "obter_audiencia_avancada deve consolidar notícias (Site + App) e cliques no Postgres.");
assert.ok(sql.includes("~ '^\\d+$'") && !sql.includes("~ '^\\\\d+$'"), "obter_audiencia_app deve usar regex '^\\d+$' (sem barra duplicada).");
assert.ok(sql.includes("'usefulContacts'") && sql.includes("'shareTypes'") && sql.includes("'topNews'"), "obter_audiencia_app deve retornar usefulContacts, shareTypes e topNews.");
assert.ok(sql.includes("create or replace function public.obter_resumo_dashboard_audiencia"), "Migration deve criar obter_resumo_dashboard_audiencia.");

// 4. Fase 3 — Painéis Admin e Newsletter
const editorial = read("admin/editorial-audience.js");
assert.ok(editorial.includes('timeZone:"America/Sao_Paulo"') && !editorial.includes("isoDate=date=>date.toISOString().slice(0,10)"), "editorial-audience.js deve calcular isoDate em America/Sao_Paulo.");
assert.ok(editorial.includes("data?.noticias_consolidado") && editorial.includes("audience.usefulContacts"), "editorial-audience.js deve consumir notícias consolidadas do Postgres e usefulContacts do App.");

const adminJs = read("admin/admin.js");
assert.ok(adminJs.includes('db.rpc("obter_resumo_dashboard_audiencia"'), "admin.js deve usar a RPC agregada obter_resumo_dashboard_audiencia.");

const cmsJs = read("admin/cms-v2.js");
assert.ok(cmsJs.includes(",visualizacoes") && cmsJs.includes("site + app"), "cms-v2.js deve exibir leituras (site + app) na lista de notícias.");

// 5. Evolução Profissional — Tempo ativo, profundidade de leitura, GA4, categorias, horários de pico, comercial e metas
assert.ok(analytics.includes('"page_engagement"') && analytics.includes("duracao_seg") && analytics.includes("scroll_pct") && analytics.includes("leitura_qualificada"), "analytics-page.js deve enviar page_engagement com tempo ativo, rolagem e leitura qualificada.");
const gaApi = read("api/google-audience.js");
assert.ok(gaApi.includes("averageSessionDuration") && gaApi.includes("engagementRate") && gaApi.includes("userEngagementDuration"), "api/google-audience.js deve incluir duração média e taxa de engajamento do GA4.");

const proSql = read("supabase/migrations/20261208150000_audiencia_pro_engajamento_metas.sql");
assert.ok(proSql.includes("'engajamento'") && proSql.includes("'categorias_noticias'") && proSql.includes("'horarios_pico'") && proSql.includes("'comercial'"), "Migration pro deve retornar engajamento, categorias_noticias, horarios_pico e comercial.");
assert.ok(proSql.includes("create or replace function public.obter_progresso_metas_audiencia") && proSql.includes("create or replace function public.salvar_metas_audiencia"), "Migration pro deve criar as RPCs de metas mensais.");
assert.ok(proSql.includes("'previous'") && proSql.includes("'daily'"), "obter_audiencia_app deve retornar período anterior e série diária.");

assert.ok(editorial.includes("obter_progresso_metas_audiencia") && editorial.includes("salvar_metas_audiencia"), "editorial-audience.js deve integrar metas mensais.");
assert.ok(editorial.includes("data-chart-mode") && editorial.includes("audience-news-search") && editorial.includes("audience-company-search"), "editorial-audience.js deve oferecer seletor de canal no gráfico e busca em notícias/empresas.");
assert.ok(editorial.includes("Horários e dias de pico") && editorial.includes("Funil /divulgue") && editorial.includes("Tempo médio sessão"), "editorial-audience.js deve exibir horários de pico, funil comercial e duração GA4.");

// 6. Separação de Escopo (Unificado | Somente Site | Somente App) e Gráficos Interativos (Área | Linha | Barras)
assert.ok(
  editorial.includes("data-audience-scope") && editorial.includes("Somente Site") && editorial.includes("Somente App") && editorial.includes("Unificado (Site + App)"),
  "editorial-audience.js deve oferecer seletor global entre Unificado, Somente Site e Somente App."
);
assert.ok(
  editorial.includes("data-chart-type") && editorial.includes("data-app-metric") && editorial.includes("data-chart-opt"),
  "editorial-audience.js deve permitir alternar tipo de gráfico (Área/Linha/Barras), métrica do App e opções (Média/Valores)."
);
const chartsMod = await import(new URL("../admin/audience-charts.js", import.meta.url));
const samplePoints = [
  { label: "01/12", fullLabel: "01/12/2026", primary: 42, secondary: 18, total: 60 },
  { label: "02/12", fullLabel: "02/12/2026", primary: 68, secondary: 27, total: 95 },
  { label: "03/12", fullLabel: "03/12/2026", primary: 55, secondary: 34, total: 89 }
];
const areaSvg = chartsMod.renderInteractiveChart({ id: "t1", type: "area", dual: true, points: samplePoints });
assert.ok(areaSvg.includes("<svg") && areaSvg.includes("linearGradient") && areaSvg.includes("achart-line-secondary"), "Gráfico de área comparativo deve gerar SVG dual-series com gradiente.");
const lineSvg = chartsMod.renderInteractiveChart({ id: "t2", type: "line", dual: false, points: samplePoints });
assert.ok(lineSvg.includes("<svg") && !lineSvg.includes('class="achart-area"'), "Gráfico de linha deve renderizar traço SVG sem preenchimento de área.");
const barHtml = chartsMod.renderInteractiveChart({ id: "t3", type: "bar", dual: true, points: samplePoints });
assert.ok(barHtml.includes("data-chart-bar") && barHtml.includes("audience-bar-pair"), "Gráfico de barras comparativo deve renderizar barras pareadas com data-chart-bar.");
const donutHtml = chartsMod.renderChannelDonut({ siteViews: 700, appViews: 300, siteSessions: 200, appSessions: 100, siteNews: 90, appNews: 30, siteActions: 25, appActions: 15 });
assert.ok(donutHtml.includes("Site · 70%") && donutHtml.includes("App · 30%") && donutHtml.includes('data-audience-scope="site"'), "Donut de canal deve calcular proporção Site/App e oferecer atalho para isolar canal.");

console.log("Auditoria e evolução profissional de audiência Site + App validadas com sucesso.");
