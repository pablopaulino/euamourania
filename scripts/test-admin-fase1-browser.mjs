import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve, extname } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "../outputs/catalogos-tools/node_modules/playwright/index.mjs");

// Pure local fixture client (zero network/production Supabase writes)
function mockClient() {
  let transport;
  function query(table) {
    const params = new URLSearchParams();
    let single = false;
    let method = "GET";
    return new Proxy({}, {
      get(_, name) {
        if (name === "then") return (ok, fail) => {
          const url = new URL("/rest/v1/" + table, location.origin);
          url.search = params;
          transport(url, { method }).then(async response => {
            if (!response.ok) {
              const err = await response.json().catch(() => ({ message: "Erro simulado" }));
              return { data: null, count: null, error: err };
            }
            if (method === "HEAD") {
              const range = response.headers.get("content-range") || "";
              const total = Number(range.split("/")[1]);
              return { data: null, count: Number.isFinite(total) ? total : 0, error: null };
            }
            const payload = await response.json();
            const rows = Array.isArray(payload) ? payload : [];
            return { data: single ? rows[0] || null : rows, count: rows.length, error: null };
          }).then(ok, fail);
        };
        return function (...args) {
          params.append(name, JSON.stringify(args));
          single ||= name === "single" || name === "maybeSingle";
          if (name === "select" && args[1]?.head) method = "HEAD";
          if (name === "update") method = "PATCH";
          return this;
        };
      }
    });
  }
  const db = {
    auth: {
      onAuthStateChange() {},
      async getSession() { return { data: { session: { access_token: "test-token", user: { id: "admin-1" } } } }; }
    },
    from: query,
    rpc(name, args) {
      const url = new URL("/rpc/" + name, location.origin);
      return transport(url, { method: "POST", body: JSON.stringify(args || {}) }).then(async response => {
        if (!response.ok) return { data: null, error: { message: "RPC falhou" } };
        return { data: await response.json(), error: null };
      });
    }
  };
  return options => { transport ||= options?.global?.fetch || fetch.bind(window); return db; };
}

function addDaysIso(isoDate, delta) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

const todayIso = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
const dueIn8Days = addDaysIso(todayIso, 8);
const dueIn8Br = `${dueIn8Days.slice(8, 10)}/${dueIn8Days.slice(5, 7)}/${dueIn8Days.slice(0, 4)}`;

let failModerationQueue = false;
let missingAudienceSeries = false;

const config = JSON.parse(await readFile("vercel.json", "utf8"));
const routes = config.rewrites.filter(r => r.destination === "/admin/index.html").map(r => r.source);

const guideFixtures = [
  { id: "g-1", nome: "Clínica Exemplo", status: "publicado", verificado: true, categoria_nome: "Saúde", slug: "clinica-exemplo", endereco: "Rua Central, 100", whatsapp: "17999990001", imagem_url: "/assets/1505 - Urania - Logo Horizontal - 1.png", descricao: "Descrição completa", opening_hours: { mon: { open: "08:00", close: "18:00" }, tue: { open: "08:00", close: "18:00" }, wed: { open: "08:00", close: "18:00" }, thu: { open: "08:00", close: "18:00" }, fri: { open: "08:00", close: "18:00" }, sat: { closed: true }, sun: { closed: true } } },
  { id: "g-2", nome: "Padaria Teste", status: "publicado", verificado: false, categoria_nome: "Alimentação", slug: "padaria-teste" },
  { id: "g-3", nome: "Loja Rascunho", status: "rascunho", verificado: false, categoria_nome: "Comércio", slug: "loja-rascunho" }
];

const usefulCategories = [
  { id: "cat-em", name: "Emergências", slug: "emergencias", icon: "alert-circle-outline", sort_order: 1, is_active: true },
  { id: "cat-saude", name: "Saúde", slug: "saude", icon: "medkit-outline", sort_order: 2, is_active: true },
  { id: "cat-cid", name: "Cidadão", slug: "cidadao", icon: "people-outline", sort_order: 3, is_active: true },
  { id: "cat-unk", name: "Outros", slug: "outros", icon: "icone-inexistente-xyz", sort_order: 4, is_active: true }
];

const usefulContacts = [
  ...Array.from({ length: 12 }, (_, idx) => ({
    id: `c-feat-${idx}`,
    name: `Serviço Destaque ${idx + 1}`,
    phone: `17 3634-00${String(idx + 10)}`,
    category_id: "cat-cid",
    is_featured: true,
    is_emergency: false,
    is_active: true,
    sort_order: idx + 1,
    verification_status: "source_verified"
  })),
  { id: "c-em-2", name: "SAMU Local", phone: "192", category_id: "cat-saude", is_featured: false, is_emergency: true, is_active: true, sort_order: 20, verification_status: "source_verified" },
  { id: "c-em-1", name: "Polícia Militar", phone: "190", category_id: "cat-em", is_featured: false, is_emergency: true, is_active: true, sort_order: 10, verification_status: "source_verified" }
];

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.endsWith("/supabaseClient.js")) {
      res.setHeader("Content-Type", "text/javascript");
      return res.end("export const supabaseConfigurado=()=>true;export const getSupabase=(" + mockClient.toString() + ")();");
    }
    if (url.pathname === "/api/google-audience") {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ ga4: { summary: { activeUsers: 12, sessions: 15, screenPageViews: 30, averageSessionDuration: 75, engagementRate: 0.65 }, daily: [] }, searchConsole: { summary: { clicks: 5, impressions: 100, ctr: 0.05 }, queries: [], pages: [] } }));
    }
    if (url.pathname.startsWith("/rpc/")) {
      const fn = url.pathname.slice(5);
      res.setHeader("Content-Type", "application/json");
      if (fn === "obter_resumo_dashboard_audiencia") {
        if (missingAudienceSeries) return res.end(JSON.stringify({ current: null, previous: null, daily: null }));
        const body = await new Promise(r => { let s = ""; req.on("data", c => s += c); req.on("end", () => r(JSON.parse(s || "{}"))); });
        const start = body.p_inicio || addDaysIso(todayIso, -6);
        const end = body.p_fim || todayIso;
        const days = [];
        for (let cur = start; cur <= end; cur = addDaysIso(cur, 1)) {
          days.push({ dia: cur, views: 25, site_views: 15, app_views: 10, clicks: 3, sessions: 14 });
        }
        return res.end(JSON.stringify({
          periodo: { inicio: start, fim: end },
          daily: days,
          current: { views: days.length * 25, site_views: days.length * 15, app_views: days.length * 10, clicks: days.length * 3, sessions: days.length * 12, channels: [days.length * 10, days.length * 10, days.length * 5, 0], pages: [{ path: "/noticias/teste-1", total: 40 }] },
          previous: { views: days.length * 20, site_views: days.length * 12, app_views: days.length * 8, clicks: days.length * 2, sessions: days.length * 10 }
        }));
      }
      if (fn === "obter_audiencia_avancada") {
        const body = await new Promise(r => { let s = ""; req.on("data", c => s += c); req.on("end", () => r(JSON.parse(s || "{}"))); });
        const start = body.p_inicio || addDaysIso(todayIso, -29);
        const end = body.p_fim || todayIso;
        const serie = [];
        for (let cur = start; cur <= end; cur = addDaysIso(cur, 1)) {
          serie.push({ dia: cur, visualizacoes: 15, app: 10, total: 25 });
        }
        return res.end(JSON.stringify({
          resumo: { visualizacoes: serie.length * 15, visualizacoes_app: serie.length * 10, visitantes: 120, visitantes_app: 80, noticias: 40, noticias_site: 25, noticias_app: 15, whatsapp: 5, externos: 3, cliques_conteudo: 4, acoes_app: 6 },
          anterior: { visualizacoes: serie.length * 12, visualizacoes_app: serie.length * 8, visitantes: 100, visitantes_app: 70, noticias: 30, noticias_site: 20, noticias_app: 10, whatsapp: 4, externos: 2, cliques_conteudo: 3, acoes_app: 5 },
          engajamento: { amostras: 10, amostras_noticias: 5, tempo_medio_seg: 90, tempo_medio_noticia_seg: 110, scroll_medio_pct: 68, taxa_leitura_qualificada_pct: 60, taxa_saida_rapida_pct: 15, anterior: { tempo_medio_seg: 80, taxa_leitura_qualificada_pct: 55 } },
          noticias_consolidado: { total: 40, site: 25, app: 15, ranking: [{ tipo: "noticia", id: "n-1", nome: "Notícia Teste", slug: "noticia-teste", categoria_nome: "Cidade", site: 25, app: 15, total: 40, tempo_medio_seg: 110, scroll_medio_pct: 72 }] },
          categorias_noticias: [{ categoria: "Cidade", materias: 1, leituras: 40, site: 25, app: 15, media_por_materia: 40, tempo_medio_seg: 110 }],
          horarios_pico: { horas: Array.from({ length: 24 }, (_, h) => ({ hora: h, site: h === 19 ? 20 : 2, app: h === 19 ? 15 : 1, total: h === 19 ? 35 : 3 })), dias_semana: [{ dow: 1, label: "Seg", site: 30, app: 20, total: 50 }] },
          comercial: { empresas: [{ id: "g-1", nome: "Clínica Exemplo", slug: "clinica-exemplo", visitas_site: 12, visitas_app: 8, visitas: 20, whatsapp: 3, telefone: 1, rotas: 1, cliques_site: 2, acoes: 5, conversao_pct: 25 }], funil_divulgue: { acessos: 10 }, funil_parceiro: { acessos: 6 } },
          serie, paginas: [{ pagina: "/", total: 30 }], origens: [{ origem: "Direto", total: 20 }], dispositivos: [{ dispositivo: "mobile", total: 22 }], buscas: [], recursos: []
        }));
      }
      if (fn === "obter_audiencia_app") {
        return res.end(JSON.stringify({
          summary: { accountsTotal: 50, accountsCreated: 4, activeSignedAccounts: 20, activeDevices: 35, sessions: 80, opens: 110, views: 70, commercialActions: 12, favorites: 5, favoriteRemovals: 1, searches: 14, notificationOpens: 6, shares: 3, aiQuestions: 2, aiItineraries: 1, itinerarySaves: 1, usefulPhoneActions: 4 },
          previous: { accountsCreated: 2, activeSignedAccounts: 15, activeDevices: 30, sessions: 70, opens: 95, views: 60, commercialActions: 10, favorites: 3, searches: 10, shares: 2, aiQuestions: 1, usefulPhoneActions: 2 },
          daily: [{ dia: todayIso, opens: 12, views: 10, actions: 2 }],
          companies: [{ id: "g-1", nome: "Clínica Exemplo", impressoes: 40, visualizacoes: 8, whatsapp: 2, ligacoes: 1, rotas: 1, acoes: 4 }],
          viewsByType: [{ label: "Empresas", total: 40 }], topNews: [{ id: "n-1", label: "Notícia Teste", total: 15 }], screens: [{ label: "Início", total: 50 }], searches: [{ label: "farmacia", total: 5, withoutResults: 0 }], shareTypes: [], usefulContacts: []
        }));
      }
      if (fn === "obter_progresso_metas_audiencia") {
        return res.end(JSON.stringify({ mes: "2026-07", dias_mes: 31, dias_decorridos: 15, metas: { visualizacoes: 1000, noticias: 200, acoes_comerciais: 50, contas_app: 20 }, realizado: { visualizacoes: 500, noticias: 100, acoes_comerciais: 25, contas_app: 10 }, pode_editar: true }));
      }
      return res.end(JSON.stringify({}));
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      const table = url.pathname.slice(9);
      res.setHeader("Content-Type", "application/json");
      if (failModerationQueue && table === "achados_perdidos") {
        res.statusCode = 500;
        return res.end(JSON.stringify({ message: "Falha simulada em achados_perdidos" }));
      }
      if (req.method === "HEAD") {
        const count = table === "guia_comercial" ? guideFixtures.length : table === "noticias" ? 2 : 0;
        res.setHeader("Content-Range", `0-0/${count}`);
        return res.end();
      }
      if (table === "usuarios_admin") return res.end(JSON.stringify([{ id: "admin-1", nome: "Equipe", funcao: "super_admin", ativo: true }]));
      if (table === "guia_comercial") {
        const onlyPub = url.searchParams.getAll("eq").some(v => v.includes('"status"') && v.includes('"publicado"'));
        return res.end(JSON.stringify(onlyPub ? guideFixtures.filter(g => g.status === "publicado") : guideFixtures));
      }
      if (table === "viva_assinaturas") {
        return res.end(JSON.stringify([{ guia_id: "g-1", periodo: "mensal", status: "ativa", inicio: addDaysIso(todayIso, -22), validade: dueIn8Days, pagamento_confirmado_em: new Date().toISOString() }]));
      }
      if (table === "parceiros") {
        return res.end(JSON.stringify([{ guia_id: "g-1", ativo: true }]));
      }
      if (table === "app_push_tokens") {
        return res.end(JSON.stringify([{ id: "t-1", criado_em: new Date().toISOString(), ativo: true, plataforma: "android" }, { id: "t-2", criado_em: new Date().toISOString(), ativo: true, plataforma: "ios" }]));
      }
      if (table === "noticias") {
        return res.end(JSON.stringify([
          { id: "n-1", titulo: "Matéria Aprovada", slug: "materia-aprovada", status: "publicado", status_editorial: "aprovado", autor: "Redação", categoria_nome: "Cidade", publicado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(), visualizacoes: 40 },
          { id: "n-2", titulo: "Matéria Com Ajustes", slug: "materia-ajustes", status: "rascunho", status_editorial: "ajustes_solicitados", autor: "Redação", categoria_nome: "Cidade", atualizado_em: new Date().toISOString(), visualizacoes: 0 }
        ]));
      }
      if (table === "solicitacoes_aprovacao") {
        return res.end(JSON.stringify([{ id: "req-1", noticia_id: "n-2", status: "pendente", enviado_em: new Date().toISOString(), enviado_por: "other-user" }]));
      }
      if (table === "useful_contact_categories") return res.end(JSON.stringify(usefulCategories));
      if (table === "useful_contacts") return res.end(JSON.stringify(usefulContacts));
      if (table === "useful_contact_reports") return res.end(JSON.stringify([]));
      return res.end(JSON.stringify([]));
    }
    const path = routes.includes(url.pathname) ? "/admin/index.html" : url.pathname;
    const filename = resolve("." + path);
    res.setHeader("Content-Type", ({ ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" })[extname(path)] || "application/octet-stream");
    res.end(await readFile(filename));
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
});

await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
let browser, page;
const errors = [];

try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  page.setDefaultTimeout(10000);
  page.on("pageerror", e => errors.push(`pageerror: ${e.message}`));
  await page.route(/^https:\/\//, route => route.abort());
  await page.addInitScript(() => {
    window.Quill = class {
      constructor(selector) { this.root = document.querySelector(selector); }
      on() {}
      disable() {}
      static find() { return null; }
    };
  });

  // 1. Visão geral (Desktop) — 7d e 30d, sessões diárias reais, vencimento civil, filas separadas, estoque vs fluxo
  await page.goto(base + "/admin");
  await page.locator('.ops-dashboard[aria-busy="false"]').waitFor();
  await page.locator(".cock-point").first().waitFor();
  assert.equal(await page.locator("h1").count(), 1, "Visão geral deve ter exatamente um H1.");
  const dashText = await page.locator("#app-content").innerText();
  const dashLower = dashText.toLowerCase();
  assert.ok(dashText.includes(`Vence ${dueIn8Br}`), `Vencimento na Visão geral deve exibir data civil exata ${dueIn8Br}.`);
  assert.ok(dashLower.includes("publicadas no guia") && dashLower.includes("cadastros"), "Visão geral deve distinguir empresas publicadas de cadastros.");
  assert.ok(dashLower.includes("aparelhos com push ativo"), "Comunidade & App deve nomear a unidade aparelhos.");
  assert.ok(!dashLower.includes("todos os serviços e portais operando normalmente"), "Cabeçalho não deve afirmar operação normal sem monitoramento.");
  assert.ok(!dashLower.includes("tudo em dia!"), "Com assinatura vencendo em 8 dias e aprovação pendente, não deve exibir 'Tudo em dia!'.");
  assert.ok(dashLower.includes("aprovação e moderação") && dashLower.includes("vencimentos e cobrança"), "Filas devem estar separadas por natureza.");
  const firstPointLabel = await page.locator(".cock-point").first().getAttribute("aria-label");
  assert.ok(firstPointLabel.includes("14 sessões com view no dia"), `Ponto diário de 7d deve mostrar sessões reais (recebido: ${firstPointLabel}).`);

  // Alternar para 30 dias
  await page.locator('[data-period="30"]').click();
  await page.waitForFunction(() => document.querySelectorAll(".cock-point").length === 30);

  // 2. Simular falha em fila de moderação -> Consulta parcial (NUNCA "Tudo em dia!")
  failModerationQueue = true;
  await page.locator("#refresh-data").click();
  await page.locator(".cock-inbox-warning").waitFor();
  const partialWarning = await page.locator(".cock-inbox-warning").innerText();
  assert.ok(partialWarning.includes("Consulta parcial") && partialWarning.includes("Achados e Perdidos"));
  failModerationQueue = false;

  // 3. Simular série de audiência ausente -> "Sem dados" (NUNCA zeros falsos)
  missingAudienceSeries = true;
  await page.locator("#refresh-data").click();
  await page.locator(".cock-empty-chart").waitFor();
  assert.ok((await page.locator(".cock-plot").innerText()).includes("Sem dados de audiência"));
  missingAudienceSeries = false;

  // 4. Audiência — Unificado / Somente Site / Somente App
  await page.locator('.admin-nav [data-view="audiencia"]').click();
  await page.locator("#audience-scope-bar").waitFor();
  assert.equal(await page.locator("h1").count(), 1, "Audiência deve ter exatamente um H1.");
  assert.ok((await page.locator("#app-content").innerText()).toLowerCase().includes("sessões ativas (site + app)"));
  await page.locator('#audience-scope-bar [data-audience-scope="site"]').click();
  assert.ok((await page.locator("#app-content").innerText()).toLowerCase().includes("sessões ativas no site"));
  await page.locator('#audience-scope-bar [data-audience-scope="app"]').click();
  assert.ok((await page.locator("#app-content").innerText()).toLowerCase().includes("aberturas do app"));

  // 5. Telefones úteis — bloco Emergência antes dos 12 destaques, ícones SVG, 1 H1
  await page.locator('.admin-nav [data-view="telefones_uteis"]').click();
  await page.locator("#useful-emergency-heading").waitFor();
  assert.equal(await page.locator("h1").count(), 1, "Telefones úteis deve ter exatamente um H1.");
  const firstRowName = await page.locator(".useful-group.is-emergency .useful-row strong").first().innerText();
  assert.equal(firstRowName, "Polícia Militar", "Primeiro contato de emergência deve respeitar sort_order.");
  const categoryText = await page.locator(".useful-category-list").innerText();
  assert.ok(!categoryText.includes("alert-circle-outline") && !categoryText.includes("medkit-outline") && !categoryText.includes("people-outline"), "Nomes brutos de Ionicons não devem aparecer como texto.");
  assert.equal(await page.locator(".useful-category-list-icon svg").count(), 4, "Todas as categorias (incluindo fallback) devem renderizar SVG.");

  // 6. Guia Comercial — sem círculo ⚪/🟢, com estado textual Plano Viva + Acesso parceiro
  await page.locator('.admin-nav [data-view="guia_comercial"]').click();
  await page.locator(".guide-partner-status").first().waitFor();
  const guideTableText = await page.locator(".admin-data-table").innerText();
  assert.ok(!guideTableText.includes("⚪") && !guideTableText.includes("🟢"), "Guia não deve exibir círculos sem legenda.");
  assert.ok(guideTableText.includes("Plano Viva ativo") && guideTableText.includes("Acesso parceiro ativo") && guideTableText.includes("Sem plano Viva"));

  // 7. Assinaturas Viva — mesma data civil e rótulo "Cadastros no Guia"
  await page.locator('.admin-nav [data-view="viva_assinaturas"]').click();
  await page.locator("#subscription-rows tr").first().waitFor();
  assert.equal(await page.locator("h1").count(), 1, "Assinaturas Viva deve ter exatamente um H1.");
  const vivaText = await page.locator("#app-content").innerText();
  assert.ok(vivaText.toLowerCase().includes("cadastros no guia") && vivaText.includes(dueIn8Br), `Assinaturas Viva deve mostrar Cadastros no Guia e mesma data ${dueIn8Br}.`);

  // 8. Notícias (Aprovado vs Ajustes solicitados distintos), Editor (1 H1 com prévia) e Fila de Aprovação
  await page.locator('.admin-nav [data-view="noticias"]').click();
  await page.locator("#news-rows .admin-card--news").first().waitFor();
  assert.equal(await page.locator("h1").count(), 1, "Notícias deve ter exatamente um H1.");
  const approvedBg = await page.locator(".status-pill.editorial.is-aprovado").evaluate(el => getComputedStyle(el).backgroundColor);
  const changesBg = await page.locator(".status-pill.editorial.is-ajustes_solicitados").evaluate(el => getComputedStyle(el).backgroundColor);
  assert.notEqual(approvedBg, changesBg, "Aprovado e Ajustes solicitados não podem compartilhar o mesmo estilo semântico.");

  await page.locator("[data-news-edit]").first().click();
  await page.locator("#news-form").waitFor();
  await page.locator("[data-preview]").click();
  assert.equal(await page.locator("h1").count(), 1, "Editor com prévia aberta deve manter apenas um H1.");

  await page.locator('.admin-nav [data-view="noticias"]').click();
  await page.locator('#section-tabs [data-view="aprovacoes"]').click();
  await page.locator("#approval-rows").waitFor();
  assert.equal(await page.locator("h1").count(), 1, "Aprovações deve ter exatamente um H1.");

  // 9. Verificação mobile (390x844): sem erros e sem perda de navegação
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mobile-menu").click();
  await page.locator('.admin-nav [data-view="dashboard"]').click();
  await page.locator(".cock-kpis").waitFor();
  const dashOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(dashOverflow <= 2, `Visão geral no mobile não deve ter overflow horizontal (encontrado: ${dashOverflow}px).`);

  await page.locator("#mobile-menu").click();
  await page.locator('.admin-nav [data-view="telefones_uteis"]').click();
  await page.locator("#useful-emergency-heading").waitFor();
  const phonesOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(phonesOverflow <= 2, `Telefones úteis no mobile não deve ter overflow horizontal (encontrado: ${phonesOverflow}px).`);

  assert.deepEqual(errors, [], `Sem erros JS de página (encontrados: ${errors.join("; ")})`);
  console.log("E2E Fase 1 validado no navegador (desktop 1360px e mobile 390px): 0 erros, todas as telas e cenários OK.");
} catch (err) {
  console.error("URL:", page?.url());
  console.error("BODY:", await page?.locator("#app-content").innerText().catch(() => "(empty)"));
  console.error("ERRORS:", errors);
  throw err;
} finally {
  await browser?.close();
  server.close();
}
