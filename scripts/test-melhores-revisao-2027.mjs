import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { getDefaultMetodologia, getDefaultRegulamento } from "../assets/js/melhoresOfficialTexts.js";
import { mencaoPublica } from "../assets/js/services/melhoresPublicService.js";
import { renderResults } from "../assets/js/pages/melhores-resultados-page.js";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const require = createRequire(import.meta.url);

// 1. Fase 0 — Migrations de métricas, turismo_view e consolidação
const m0 = read("supabase/migrations/20261206220000_melhores_revisao_metricas_consolidacao.sql");
assert.match(m0, /analytics_eventos_tipo_check[\s\S]*tipo ~ '\^\[a-z\]\[a-z0-9_\]\{1,60\}\$'/i, "Constraint deve voltar a aceitar eventos melhores_* via regex.");
assert.match(m0, /elsif p_tipo = 'turismo_view'[\s\S]*update public\.turismo set visualizacoes = visualizacoes \+ 1/i, "registrar_evento_site deve restaurar incremento de turismo_view.");
assert.match(m0, /add column if not exists votos_anulados/i, "melhores_consolidados deve armazenar votos_anulados.");
assert.match(m0, /add column if not exists votantes_unicos/i, "melhores_consolidados deve armazenar votantes_unicos.");
assert.match(m0, /origem in \('site', 'app'\)/i, "melhores_consolidar_edicao deve filtrar apenas canais oficiais.");
assert.match(m0, /'origem'/i, "melhores_consolidar_edicao deve consolidar por canal.");
assert.match(m0, /'dia'/i, "melhores_consolidar_edicao deve consolidar por dia.");

// 2. Fase 1 — RPC agregada, tracking completo, cookies GA4 e consistência
const m1 = read("supabase/migrations/20261206221000_melhores_audiencia_rpc_e_apuracao.sql");
assert.match(m1, /create or replace function public\.obter_audiencia_melhores/i, "RPC obter_audiencia_melhores deve existir.");
assert.match(m1, /tem_permissao_admin\('melhores', 'ler'\)/i, "obter_audiencia_melhores deve permitir acesso via melhores:ler.");
assert.match(m1, /app_bestof_banner_view/i, "registrar_evento_app deve liberar eventos app_bestof_*.");
assert.match(m1, /left join public\.melhores_desempates/i, "melhores_apuracao_previa deve respeitar melhores_desempates.");
assert.match(m1, /c\.status = 'ativo'[\s\S]*c\.visibilidade_publica = true/i, "melhores_apuracao_previa deve filtrar categorias ativas e públicas.");

const analyticsSvc = read("assets/js/services/melhoresAnalyticsService.js");
for (const ev of [
  "melhores_voting_center_view",
  "melhores_permanent_category_view",
  "melhores_hall_view",
  "melhores_winner_view",
  "melhores_rules_view",
  "melhores_method_view",
  "melhores_transparency_view"
]) {
  assert.ok(analyticsSvc.includes(ev), `EVENT_TYPES deve aceitar ${ev}`);
}
assert.ok(analyticsSvc.includes("euamourania_audience_session"), "Deve compartilhar chave de sessão com analytics-page.js.");
assert.ok(read("preview/melhores/awards-preview.js").includes("cookie-consent.js"), "Páginas do prêmio devem carregar banner de consentimento de cookies para GA4.");
assert.ok(read("api/google-audience.js").includes("BEGINS_WITH"), "google-audience.js deve suportar filtro por prefixo de rota.");

const melhoresSvc = read("assets/js/services/melhoresService.js");
assert.ok(melhoresSvc.includes('rpc("obter_audiencia_melhores"'), "obterAudienciaMelhores deve usar a RPC agregada.");
assert.ok(!melhoresSvc.includes(".limit(2500)"), "obterAudienciaMelhores não pode mais usar .limit(2500) truncado.");
assert.ok(melhoresSvc.includes("fetchAllPages"), "melhoresService deve paginar consultas sujeitas ao limite de 1000 linhas.");

// 3. Fase 2 — Multi-edição 2027+, textos dinâmicos, bicampeões e menções
const m2 = read("supabase/migrations/20261206222000_melhores_multi_edicao_2027.sql");
const m2Code = m2.replace(/--.*$/gm, "");
assert.ok(!/e\.ano\s*=\s*2026/i.test(m2Code), "Migration multi-edição não deve travar funções em ano = 2026.");
assert.match(m2, /add column if not exists turismo_id/i, "melhores_indicados deve suportar turismo_id.");
assert.match(m2, /melhores_listar_vencedores_por_entidade/i, "RPC filtrada por empresa/turismo deve existir.");
assert.match(m2, /e\.status in \('resultado_publicado', 'arquivada'\)/i, "Vitrine do app deve aceitar edição arquivada com resultado publicado.");

const reg2027 = getDefaultRegulamento(2027, { ano: 2027, nome: "Melhores de Urânia 2027", peso_site: 60, peso_instagram: 40 });
const met2027 = getDefaultMetodologia(2027, { ano: 2027, peso_site: 60, peso_instagram: 40 });
assert.ok(reg2027.includes("2027") && reg2027.includes("2ª Edição"), "Regulamento default deve ser gerado dinamicamente para 2027.");
assert.ok(met2027.includes("2027") && met2027.includes("60%"), "Metodologia default deve ser gerada dinamicamente para 2027.");

assert.equal(mencaoPublica({ publicado: true, vencedor: true, selo: "“Destaque em Petiscaria”" }), "“Destaque em Petiscaria”");
assert.equal(mencaoPublica({ publicado: true, vencedor: true, selo: '"Destaque em Petiscaria"' }), '"Destaque em Petiscaria"');

const edition2027 = { id: "ed-2027", ano: 2027, nome: "Melhores de Urânia 2027", status: "resultado_publicado", mostrar_votos_publicamente: true, resultado_publicado_em: "2027-11-30T15:00:00Z" };
const winner2027Estreante = {
  id: "r-1", edicao_id: "ed-2027", categoria_id: "cat-1", indicado_id: "ind-1",
  colocacao: 1, vencedor: true, publicado: true, votos_site: 80, votos_instagram: 40, pontuacao_final: 62.5,
  melhores_categorias: { nome: "Melhor Café" },
  melhores_indicados: { nome: "Café Novo", guia_comercial_id: "guia-novo" },
  melhores_edicoes: { ano: 2027 }
};
const winner2027Bi = {
  id: "r-2", edicao_id: "ed-2027", categoria_id: "cat-2", indicado_id: "ind-2",
  colocacao: 1, vencedor: true, publicado: true, votos_site: 120, votos_instagram: 60, pontuacao_final: 71.25,
  melhores_categorias: { nome: "Melhor Padaria" },
  melhores_indicados: { nome: "Padaria Central", guia_comercial_id: "guia-bi" },
  melhores_edicoes: { ano: 2027 }
};
const historyBi = [
  winner2027Estreante,
  winner2027Bi,
  { ...winner2027Bi, id: "r-0", edicao_id: "ed-2026", indicado_id: "ind-old", melhores_edicoes: { ano: 2026 } }
];
const html2027 = renderResults([winner2027Estreante, winner2027Bi], edition2027, historyBi);
assert.ok(!html2027.includes("Vencedor da primeira edição"), "Estreante em 2027 não deve aparecer como Vencedor da primeira edição.");
assert.ok(html2027.includes("Vencedor da edição 2027"), "Estreante em 2027 deve exibir Vencedor da edição 2027.");
assert.ok(html2027.includes("Bicampeão (2026 · 2027)"), "Vencedor de 2026 e 2027 deve exibir Bicampeão.");
assert.ok(html2027.includes("62,50%") && html2027.includes("120 votos"), "Ranking público deve exibir pontuação ponderada junto aos votos.");

// 4. Fase 3 — Hardening APIs e RBAC visual
assert.ok(read("admin/access-control.js").includes('view==="melhores"'), "access-control.js deve proteger botões customizados do módulo Melhores.");
assert.ok(read("assets/js/services/analyticsService.js").includes("fetchAnalyticsPages"), "analyticsService.js deve paginar em lotes de 1000.");

// Teste comportamental de api/melhores-indicar.js
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
process.env.TURNSTILE_SECRET_KEY = "test-turnstile";
process.env.MELHORES_VOTO_SECRET = "test-secret";
const indicateHandler = require("../api/melhores-indicar.js");
const mockRes = () => {
  const headers = {};
  return {
    headers,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = JSON.parse(body); return this; }
  };
};

// JSON malformado -> 400 (não 500)
let res = mockRes();
await indicateHandler({ method: "POST", headers: {}, socket: {}, body: "{invalido" }, res);
assert.equal(res.statusCode, 400);
assert.equal(res.headers["cache-control"], "no-store");

// Turnstile com action errada -> 403
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.includes("siteverify")) return { json: async () => ({ success: true, action: "vote", hostname: "euamourania.com.br" }) };
    return { ok: true, text: async () => "[]" };
  };
  res = mockRes();
  const uuid = "123e4567-e89b-42d3-a456-426614174000";
  await indicateHandler({
    method: "POST",
    headers: { "x-forwarded-for": "192.0.2.9" },
    socket: {},
    body: { edicao_id: uuid, categoria_id: uuid, nome_indicado: "Padaria Teste", turnstile_token: "tok" }
  }, res);
  assert.equal(res.statusCode, 403, "Turnstile com action diferente de indication deve ser bloqueado.");

  // Cron de limpeza desacoplado em api/melhores-votar.js
  process.env.CRON_SECRET = "cron-secret-test";
  const voteHandler = require("../api/melhores-votar.js");
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.includes("melhores_limpar_votos_expirados")) return { ok: true, text: async () => "0" };
    if (u.includes("melhores_voto_rate_limpar")) return { ok: false, status: 500, text: async () => JSON.stringify({ message: "falha parcial" }) };
    if (u.includes("melhores_edicoes")) return { ok: true, text: async () => JSON.stringify([{ id: uuid, ano: 2026, nome: "Melhores 2026", resultado_publicado_em: "2020-01-01T00:00:00Z", votos_individuais_remover_apos: "30 days" }]) };
    return { ok: true, text: async () => "[]" };
  };
  res = mockRes();
  await voteHandler({ method: "GET", url: "/api/melhores-votar?cron=limpeza", headers: { host: "euamourania.com.br", authorization: "Bearer cron-secret-test" }, socket: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.pendentes_exportacao.length, 1, "Cron deve reportar edições vencidas pendentes de exportação.");
  assert.equal(res.body.rate_limit_limpo, false, "Falha parcial em rate_limpar não deve mascarar sucesso da limpeza.");

  // 5. Selo de vencedor no Turismo (SSR detalhe + listagem)
  const { renderTourism } = require("../lib/site-2026-detail-ssr.js");
  const { renderListHtml } = await import("../lib/guide-tourism-list-ssr.mjs");
  const tourismDetailHtml = renderTourism(
    { id: "tour-1", slug: "igreja-matriz", nome: "Igreja Matriz", descricao: "Cartão postal.", endereco: "Centro" },
    [
      { isWinner: true, year: 2027, editionName: "Melhores de Urânia 2027", categoryName: "Ponto Turístico", winnerHref: "/melhores-de-urania/2027/vencedores/igreja-matriz/", categoryHref: "/melhores-de-urania/2027/categorias/ponto-turistico/" },
      { isWinner: true, year: 2026, editionName: "Melhores de Urânia 2026", categoryName: "Ponto Turístico", winnerHref: "/melhores-de-urania/2026/vencedores/igreja-matriz/", categoryHref: "/melhores-de-urania/2026/categorias/ponto-turistico/" }
    ]
  );
  assert.ok(tourismDetailHtml.includes('class="place-award-link"'), "SSR do Turismo deve exibir badge oficial de premiação.");
  assert.ok(tourismDetailHtml.includes("Bicampeão (2026 · 2027)"), "SSR do Turismo deve exibir selo de Bicampeão.");
  assert.ok(tourismDetailHtml.includes("Melhores de Urânia"), "Painel lateral do Turismo deve listar o reconhecimento oficial.");
  const tourismListHtml = renderListHtml("tourism", [{ id: "tour-1", slug: "igreja-matriz", nome: "Igreja Matriz", descricao: "Cartão postal.", categoria_nome: "Cultura" }], [], false);
  assert.ok(tourismListHtml.includes('class="guide-award-meta"'), "Cards SSR do Turismo devem conter .guide-award-meta para receber o selo de vencedor.");
  assert.ok(tourismListHtml.includes("/assets/css/guide-recognition.css"), "turismo.html deve carregar guide-recognition.css.");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("Revisão completa 2026->2027 do módulo Melhores de Urânia validada com sucesso.");
