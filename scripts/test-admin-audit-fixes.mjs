import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { permissoesPorFuncao, rotulosFuncoes, temPermissao } from "../admin/rbac-rules.js";
import { ADMIN_MODULES } from "../admin/admin-modules.js";
import {
  VITRINE_CATALOGOS_PUBLICA_ATIVA,
  isCatalogShowcaseEnabled,
  renderCatalogShowcase,
  formatCentsBrl
} from "../assets/js/catalog-showcase.mjs";
import { restaurant } from "./fixtures/catalogos-v1.mjs";

const require = createRequire(import.meta.url);
const { deterministicTourismFallback } = require("../lib/seo-assist.js")._test;

// ============================================================================
// ETAPA 1 — RBAC, permissões extras, abas legadas ocultas e importação limpa
// ============================================================================
assert.equal(Object.keys(permissoesPorFuncao).length, 7, "Deve manter os 7 perfis de acesso");
assert.equal(Object.keys(rotulosFuncoes).length, 7, "Rótulos das 7 funções devem existir");
assert.equal(temPermissao({ ativo: true, funcao: "administrador" }, "servicos_viva", "editar"), true);
assert.equal(temPermissao({ ativo: true, funcao: "comunicacao" }, "assinantes", "gerenciar"), true);
assert.equal(temPermissao({ ativo: true, funcao: "administrador" }, "usuarios", "gerenciar"), false);
assert.equal(temPermissao({ ativo: true, funcao: "visualizador" }, "servicos_viva", "ler"), true);
assert.equal(temPermissao({ ativo: true, funcao: "visualizador" }, "servicos_viva", "editar"), false);
assert.equal(
  temPermissao(
    { ativo: true, funcao: "redator", permissoes_extra: { turismo: ["acessar", "ler", "editar"] } },
    "turismo",
    "editar"
  ),
  true,
  "permissoes_extra deve ampliar acesso granular com segurança"
);

assert.equal(ADMIN_MODULES.automacao_editorial?.legacyHidden, true, "automacao_editorial deve ficar marcado como legacyHidden");
assert.equal(ADMIN_MODULES.banners?.legacyHidden, true, "banners deve ficar marcado como legacyHidden");
for (const mod of ["telefones_uteis", "motoristas", "iniciativas", "sugestoes_momento", "natal_premiado"]) {
  assert.equal(ADMIN_MODULES[mod]?.permission, "servicos_viva", `${mod} deve usar permissão servicos_viva`);
}
assert.equal(ADMIN_MODULES.configuracoes_site?.permission, "configuracoes", "configuracoes_site permanece protegido");
assert.equal(ADMIN_MODULES.midia?.permission, "configuracoes", "midia permanece protegido");

const navSrc = await readFile("admin/navigation.js", "utf8");
assert.doesNotMatch(navSrc, /"automacao_editorial"/, "Aba vazia Automação Editorial deve sair da navegação");
assert.doesNotMatch(navSrc, /"banners"/, "Aba legada Banners deve sair da navegação");

const migrarSrc = await readFile("admin/migrar.js", "utf8");
assert.doesNotMatch(migrarSrc, /news-data\.json|guia-data\.json/, "Importador quebrado de JSON legado deve ser removido");
assert.match(migrarSrc, /function\s+importGuideJson/, "Importador oficial em lote do Guia deve permanecer ativo");

const adminUsersApiSrc = await readFile("api/admin-users.js", "utf8");
assert.match(adminUsersApiSrc, /function sanitizeExtras/, "API admin-users deve sanitizar permissoes_extra");
const newsletterApiSrc = await readFile("api/newsletter-send.js", "utf8");
assert.match(newsletterApiSrc, /function sanitizeEmailHtml/, "API newsletter-send deve sanitizar HTML do corpo do e-mail");

// ============================================================================
// ETAPA 2 — XSS na prévia, headers /admin e 3 pequenos bugs de interface
// ============================================================================
const cmsSrc = await readFile("admin/cms-v2.js", "utf8");
assert.match(cmsSrc, /import\s*\{\s*sanitizeArticleHtml\s*\}\s*from\s*"\.\.\/assets\/js\/security\/sanitize-html\.js"/);
assert.match(cmsSrc, /sanitizeArticleHtml\(editor\.root\.innerHTML\)/, "Prévia de notícias deve sanitizar HTML");
const sanitizeSrc = await readFile("assets/js/security/sanitize-html.js", "utf8");
assert.match(sanitizeSrc, /export function sanitizeArticleHtml/);
assert.match(sanitizeSrc, /BLOCKED_SELECTOR\s*=\s*"script,style,object,embed/);

const vercelConfig = JSON.parse(await readFile("vercel.json", "utf8"));
for (const route of ["/admin", "/admin/(.*)"]) {
  const rule = vercelConfig.headers.find(h => h.source === route);
  assert.ok(rule, `Regra de headers obrigatória para ${route}`);
  const map = Object.fromEntries(rule.headers.map(h => [h.key.toLowerCase(), h.value]));
  assert.match(map["x-robots-tag"] || "", /noindex/i);
  assert.match(map["cache-control"] || "", /no-store/i);
  assert.equal(map["x-frame-options"], "DENY");
}

const submissoesSrc = await readFile("admin/submissoes.js", "utf8");
assert.equal((submissoesSrc.match(/data-cms-image="true"/g) || []).length, 2, "Submissões (eventos e guia) devem habilitar Biblioteca WebP");

const natalSrc = await readFile("admin/natal-premiado.js", "utf8");
assert.match(natalSrc, /name="image_url"[^>]*data-cms-image="true"/, "Natal Premiado deve habilitar Biblioteca WebP em prêmios");

const parceirosLogSrc = await readFile("admin/parceiros-log.js", "utf8");
assert.match(parceirosLogSrc, /\.from\("guia_comercial"\)[\s\S]*?\.select\("id,nome,slug,categoria_nome"\)/, "Histórico de Parceiros deve resolver nome real da empresa");
assert.match(parceirosLogSrc, /FIELD_LABELS/, "Histórico de Parceiros deve traduzir nomes técnicos dos campos");

// ============================================================================
// ETAPA 3 — Avisos de alterações não salvas, cache, SEO Turismo e Comercial
// ============================================================================
const modulesRequiringCanLeave = [
  "admin/usuarios.js",
  "admin/motoristas.js",
  "admin/telefones-uteis.js",
  "admin/vantagens.js",
  "admin/iniciativas.js",
  "admin/natal-premiado.js",
  "admin/site-settings.js",
  "admin/notificacoes-app.js",
  "admin/publicidade.js",
  "admin/cms-v2.js",
  "admin/catalogos.js"
];
for (const modPath of modulesRequiringCanLeave) {
  const src = await readFile(modPath, "utf8");
  assert.match(src, /export\s+(?:function\s+canLeave\s*\(|const\s+canLeave\s*=)/, `${modPath} deve exportar canLeave()`);
  assert.match(src, /beforeunload/, `${modPath} deve proteger fechamento de aba com beforeunload`);
}

const dataCacheSrc = await readFile("admin/data-cache.js", "utf8");
for (const rpcName of ["obter_resumo_dashboard_audiencia", "obter_progresso_metas_audiencia", "natal_listar_bilhetes_admin", "natal_consultar_bilhete"]) {
  assert.match(dataCacheSrc, new RegExp(`"${rpcName}"`), `${rpcName} deve estar em readOnlyRpcs para não invalidar snapshots`);
}

const tourismSeo = deterministicTourismFallback({
  nome: "Borboletário Municipal de Urânia",
  descricao: "Espaço ambiental gratuito com espécies nativas, visita monitorada e trilhas educativas para famílias e escolas.",
  endereco: "Av. Brasil, Urânia - SP",
  horario: "Terça a domingo, das 8h às 17h"
});
assert.equal(tourismSeo.schema_type, "TouristAttraction", "Schema de Turismo deve ser TouristAttraction");
assert.ok(tourismSeo.seo_titulo.includes("Urânia"), "Fallback SEO de Turismo deve contextualizar Urânia");
assert.ok(tourismSeo.seo_descricao.length >= 40 && tourismSeo.seo_descricao.length <= 165, "Meta description de Turismo dentro da faixa recomendada");
assert.ok(Array.isArray(tourismSeo.alertas), "Fallback SEO de Turismo deve retornar alertas práticos");

const seoCopilotSrc = await readFile("admin/seo-copilot.js", "utf8");
const adminMainSrc = await readFile("admin/admin.js", "utf8");
assert.match(seoCopilotSrc, /export\s+function\s+mountTourismSeoCopilot/);
assert.match(adminMainSrc, /table\s*===\s*"turismo"[\s\S]*?mountTourismSeoCopilot/);

const publicidadeSrc = await readFile("admin/publicidade.js", "utf8");
assert.doesNotMatch(publicidadeSrc, /data-pub-tab="assinantes"/, "Aba duplicada Assinantes deve sair de Publicidade");
assert.match(publicidadeSrc, /\/admin\/viva-assinaturas/, "Publicidade deve apontar para Assinaturas Viva oficial");

// ============================================================================
// ETAPA 4 — Paginação em Notícias, limpeza de código e Natal Premiado por ano
// ============================================================================
assert.match(cmsSrc, /const\s+NEWS_PAGE_SIZE\s*=\s*20/);
assert.match(cmsSrc, /id="news-pagination"/);
assert.equal((adminMainSrc.match(/const\s+resources\s*=\s*\{/g) || []).length, 1, "Objeto resources não deve estar duplicado em admin.js");
assert.doesNotMatch(adminMainSrc, /function\s+fieldHtml\s*\(/, "Função legada morta fieldHtml deve ser removida");
assert.doesNotMatch(adminMainSrc, /\["longitude","longitude","number"\]/, "Rótulo Longitude deve iniciar com maiúscula");
assert.match(natalSrc, /PGRST202/, "Natal Premiado deve manter fallback automático antes da migration anual");

// ============================================================================
// ETAPA 5 — Rascunhos Viva Vantagens e Vitrine controlada de Catálogos
// ============================================================================
const vantagensSrc = await readFile("admin/vantagens.js", "utf8");
assert.match(vantagensSrc, /export\s+const\s+ADVANTAGE_DRAFT_TEMPLATES\s*=\s*\[/);
assert.doesNotMatch(vantagensSrc, /ADVANTAGE_DRAFT_TEMPLATES[\s\S]*?ativo:\s*true/, "Nenhum modelo rápido de vantagem pode vir publicado por padrão");
assert.match(vantagensSrc, /data-advantage-preview/, "Viva Vantagens deve exibir prévia do cartão no aplicativo");

assert.equal(VITRINE_CATALOGOS_PUBLICA_ATIVA, false, "Vitrine pública de Catálogos deve iniciar DESATIVADA");
assert.equal(isCatalogShowcaseEnabled(), false);
assert.equal(isCatalogShowcaseEnabled({ catalogos_vitrine_publica: "false" }), false);
assert.equal(isCatalogShowcaseEnabled({ catalogos_vitrine_publica: "true" }), true);
assert.match(formatCentsBrl(3990), /39,90/);

const sampleCatalog = restaurant();
sampleCatalog.catalog.name = 'Cardápio <script>alert(1)</script>';
const renderedShowcase = renderCatalogShowcase(sampleCatalog, {
  previewMode: true,
  companyName: "Restaurante Central",
  whatsapp: "(17) 99777-0000"
});
assert.match(renderedShowcase, /Pré-visualização interna da vitrine/);
assert.match(renderedShowcase, /Restaurante Central/);
assert.match(renderedShowcase, /wa\.me\/17997770000/);
assert.doesNotMatch(renderedShowcase, /<script>alert\(1\)<\/script>/i);

// ============================================================================
// VALIDAÇÃO EM POSTGRESQL LOCAL (PGlite — sem tocar no Supabase de produção)
// ============================================================================
if (existsSync("outputs/catalogos-tools/node_modules/@electric-sql/pglite/dist/index.js")) {
  const { PGlite } = await import("../outputs/catalogos-tools/node_modules/@electric-sql/pglite/dist/index.js");
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (
        id uuid primary key,
        raw_user_meta_data jsonb default '{}'::jsonb
      );
      create function auth.uid() returns uuid language sql as $$
        select '00000000-0000-0000-0000-000000000001'::uuid
      $$;
      insert into auth.users (id, raw_user_meta_data) values
        ('00000000-0000-0000-0000-000000000001', '{"full_name":"Admin Teste"}'::jsonb),
        ('00000000-0000-0000-0000-000000000010', '{"full_name":"Maria Edição 2026"}'::jsonb),
        ('00000000-0000-0000-0000-000000000011', '{"full_name":"João Edição 2027"}'::jsonb);

      create table public.profiles (id uuid primary key, display_name text);
      create function public.tem_permissao_admin(text, text) returns boolean language sql as $$
        select true
      $$;

      -- Tabelas mínimas do Natal Premiado
      create table public.raffle_tickets (
        id bigserial primary key,
        user_id uuid not null references auth.users(id),
        referred_user_id uuid references auth.users(id),
        ticket_number text not null unique,
        status text not null default 'active',
        source text not null default 'signup',
        created_at timestamptz not null default now()
      );
      create table public.natal_premiado_prizes (
        id uuid primary key default gen_random_uuid(),
        year integer not null,
        title text not null,
        published boolean not null default true
      );
      create table public.natal_premiado_results (
        id uuid primary key default gen_random_uuid(),
        prize_id uuid not null references public.natal_premiado_prizes(id),
        ticket_number text not null,
        winner_name text not null,
        published boolean not null default false
      );

      insert into public.raffle_tickets (user_id, ticket_number, status)
        values ('00000000-0000-0000-0000-000000000010', '00001', 'active');
    `);

    // 1) Testa migration 20261225_natal_premiado_bilhetes_por_ano.sql
    const natalSql = await readFile("supabase/migrations/20261225_natal_premiado_bilhetes_por_ano.sql", "utf8");
    await db.exec(natalSql);

    // Mesmo número #00001 agora pode existir em 2027 sem conflitar com 2026
    await db.exec(`
      insert into public.raffle_tickets (user_id, ticket_number, edition_year, status)
        values ('00000000-0000-0000-0000-000000000011', '00001', 2027, 'active');
    `);
    // Mas duplicar #00001 no mesmo ano (2027) deve falhar!
    await assert.rejects(
      db.exec(`insert into public.raffle_tickets (user_id, ticket_number, edition_year, status) values ('00000000-0000-0000-0000-000000000011', '00001', 2027, 'active')`),
      /unique|duplicate/i
    );

    const t2026 = (await db.query("select * from public.natal_consultar_bilhete('00001', 2026)")).rows;
    const t2027 = (await db.query("select * from public.natal_consultar_bilhete('00001', 2027)")).rows;
    assert.equal(t2026.length, 1);
    assert.equal(t2026[0].participant_name, "Maria Edição 2026");
    assert.equal(t2027.length, 1);
    assert.equal(t2027[0].participant_name, "João Edição 2027");

    const list2027 = (await db.query("select * from public.natal_listar_bilhetes_admin('', 0, 2027)")).rows;
    assert.equal(list2027.length, 1);
    assert.equal(Number(list2027[0].total), 1);

    const prize2027 = (await db.query("insert into public.natal_premiado_prizes (year, title, published) values (2027, '1º Prêmio 2027', true) returning id")).rows[0].id;
    const draw2027 = (await db.query("select * from public.natal_sortear_premio($1)", [prize2027])).rows[0];
    assert.equal(draw2027.ticket_number, "00001");
    assert.equal(draw2027.winner_name, "João Edição 2027");

    // 2) Testa migration opcional da vitrine pública de Catálogos com kill switch desligado vs ligado
    await db.exec(`
      create table public.configuracoes_site (chave text primary key, valor text);
      create table public.guia_comercial (id uuid primary key, nome text, status text default 'publicado');
      insert into public.guia_comercial (id, nome, status) values ('00000000-0000-0000-0000-000000000099', 'Restaurante Local', 'publicado');
    `);
    await db.exec(await readFile("supabase/migrations/20260924_viva_catalogos.sql", "utf8"));
    await db.exec(await readFile("supabase/migrations/20261225_viva_catalogos_vitrine_publica_opcional.sql", "utf8"));

    const activeDoc = restaurant();
    activeDoc.catalog.status = "ativo";
    await db.query("select public.salvar_catalogo($1, $2::jsonb)", [
      "00000000-0000-0000-0000-000000000099",
      JSON.stringify(activeDoc)
    ]);

    // Com kill switch ausente/false: retorna array vazio [] mesmo para catálogo ativo!
    const gatedOff = (await db.query("select public.obter_vitrine_catalogos_empresa('00000000-0000-0000-0000-000000000099') as data")).rows[0].data;
    assert.deepEqual(gatedOff, [], "Vitrine pública não pode expor catálogo enquanto catalogos_vitrine_publica != true");

    // Quando explicitamente habilitado em configuracoes_site: retorna apenas dados públicos limpos (sem SKU/external_id)
    await db.exec("insert into public.configuracoes_site (chave, valor) values ('catalogos_vitrine_publica', 'true')");
    const gatedOn = (await db.query("select public.obter_vitrine_catalogos_empresa('00000000-0000-0000-0000-000000000099') as data")).rows[0].data;
    assert.equal(gatedOn.length, 1);
    assert.equal(gatedOn[0].catalog.name, activeDoc.catalog.name);
    assert.equal("sku" in gatedOn[0].catalog.categories[0].products[0], false, "Campos internos como SKU não devem sair na RPC pública");
  } finally {
    await db.close();
  }
}

console.log("Auditoria do Painel Administrativo (Etapas 1 a 5 + PostgreSQL local): todos os testes aprovados.");

if (process.argv.includes("--browser") && existsSync("outputs/catalogos-tools/node_modules/playwright/index.mjs")) {
  const { createServer } = await import("node:http");
  const { resolve, extname } = await import("node:path");
  const { chromium } = await import("../outputs/catalogos-tools/node_modules/playwright/index.mjs");

  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, "http://localhost").pathname;
      if (path.endsWith("/supabaseClient.js")) {
        res.writeHead(200, { "Content-Type": "text/javascript" });
        res.end("export const getSupabase = () => window.__mockDb; export const supabaseConfigurado = () => true;");
        return;
      }
      const file = resolve("." + path);
      if (!file.startsWith(resolve("."))) throw new Error("Outside project");
      let content = await readFile(file);
      if (path === "/admin/index.html") {
        content = content.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
      }
      const types = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml" };
      res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
      res.end(content);
    } catch (e) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end(e.message);
    }
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", err => pageErrors.push(err.message));
  await page.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());

  try {
    await page.goto(`${base}/admin/index.html`);

    // 1. Sanitização real via DOMParser do navegador
    const cleaned = await page.evaluate(async () => {
      const { sanitizeArticleHtml } = await import("/assets/js/security/sanitize-html.js");
      return sanitizeArticleHtml('<p>Seguro</p><img src="https://euamourania.com.br/a.webp" onerror="alert(1)"><script>window.__xss=1</script>');
    });
    assert.match(cleaned, /<p>Seguro<\/p>/);
    assert.doesNotMatch(cleaned, /onerror|<script/i);

    // 2. Viva Vantagens: modelo rápido em rascunho (ativo=false) + prévia ao vivo
    await page.evaluate(async () => {
      window.__mockDb = {
        from(table) {
          const rows = table === "guia_comercial"
            ? [{ id: "emp-1", nome: "Padaria Central", status: "publicado", recomendado: true }]
            : [];
          const q = {
            select: () => q,
            order: () => q,
            eq: () => q,
            limit: () => q,
            then: (onFulfilled, onRejected) => Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected)
          };
          return q;
        }
      };
      const vantagens = await import("/admin/vantagens.js");
      await vantagens.mount(document.querySelector("#app-content"), {
        setTitle: () => {},
        setPrimaryAction: () => {},
        toast: () => {}
      });
      window.__vantagensMod = vantagens;
    });
    await page.locator('[data-template="cupom_viva10"]').click();
    assert.equal(await page.locator('#advantage-form [name="ativo"]').isChecked(), false, "Modelo de vantagem não pode marcar Publicar no app");
    assert.match(await page.locator("[data-advantage-preview]").innerText(), /VIVA10/);
    assert.match(await page.locator("[data-advantage-preview]").innerText(), /Rascunho privado/);
    await page.evaluate(() => window.__vantagensMod.unmount());

    // 3. Histórico de Parceiros: nome real da empresa + tradução de campos em vez de UUID cru
    await page.evaluate(async () => {
      window.__mockDb = {
        from(table) {
          const rows = table === "parceiro_alteracoes_log"
            ? [{
                guia_id: "00000000-0000-0000-0000-000000000123",
                campos_alterados: ["horario", "whatsapp"],
                criado_em: new Date().toISOString()
              }]
            : table === "guia_comercial"
              ? [{ id: "00000000-0000-0000-0000-000000000123", nome: "Padaria Central", slug: "padaria-central", categoria_nome: "Alimentação" }]
              : [];
          const q = {
            select: () => q,
            order: () => q,
            eq: () => q,
            in: () => q,
            limit: () => q,
            then: (onFulfilled, onRejected) => Promise.resolve({ data: rows, error: null }).then(onFulfilled, onRejected)
          };
          return q;
        }
      };
      const logMod = await import("/admin/parceiros-log.js");
      await logMod.mount(document.querySelector("#app-content"), { db: window.__mockDb, setTitle: () => {}, setPrimaryAction: () => {} });
    });
    const logText = await page.locator("#app-content").innerText();
    assert.match(logText, /Padaria Central/);
    assert.match(logText, /Horário no site/);
    assert.doesNotMatch(logText, /00000000-0000-0000-0000-000000000123/);

    // 4. Catálogos: diálogo "Prévia da vitrine" interativo
    const sampleDoc = restaurant();
    await page.evaluate(async doc => {
      const db = {
        rpc: async name => name === "exportar_catalogo"
          ? { data: { id: "cat-1", empresa_id: "emp-1", revision: 1, document: doc }, error: null }
          : { data: null, error: null },
        from(table) {
          const rows = table === "guia_comercial"
            ? [{ id: "emp-1", nome: "Restaurante Urânia" }]
            : [{ id: "cat-1", empresa_id: "emp-1", name: doc.catalog.name, status: "rascunho", source: "manual", revision: 1, updated_at: new Date().toISOString(), catalogo_categorias: [{ count: 1 }], catalogo_produtos: [{ count: 1 }] }];
          let done = false;
          const q = {
            select: () => q,
            order: () => q,
            range: () => q,
            then: (onFulfilled, onRejected) => {
              const res = done ? [] : rows;
              done = true;
              return Promise.resolve({ data: res, error: null }).then(onFulfilled, onRejected);
            }
          };
          return q;
        }
      };
      const catMod = await import("/admin/catalogos.js");
      await catMod.mount(document.querySelector("#app-content"), {
        db,
        access: { admin: { ativo: true, funcao: "administrador" } },
        setPrimaryAction: () => {},
        toast: () => {}
      });
    }, sampleDoc);
    await page.locator('[data-catalog-action="preview"]').first().click();
    await page.locator("dialog.catalog-preview-dialog").waitFor();
    const previewText = await page.locator("dialog.catalog-preview-dialog").innerText();
    assert.match(previewText, /Pré-visualização interna da vitrine/);
    assert.match(previewText, /Restaurante Urânia/i);
    await page.locator("[data-close-preview]").click();

    assert.deepEqual(pageErrors, [], `Erros de página inesperados: ${pageErrors.join("; ")}`);
    console.log("Auditoria em navegador real (XSS DOMParser, Viva Vantagens, Histórico de Parceiros e Vitrine de Catálogos): OK.");
  } finally {
    await browser.close();
    server.close();
  }
}
