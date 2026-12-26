import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "../outputs/catalogos-tools/node_modules/playwright/index.mjs");
import { resolve, extname } from "node:path";

// Run the real shell, router and modules with a local PostgREST-shaped fixture.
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
          transport(url, {method}).then(async response => {
            const rows = method === "HEAD" ? [] : await response.json();
            return {data:single ? rows[0] || null : rows, count:rows.length, error:null};
          }).then(ok, fail);
        };
        return function(...args) {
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
    auth: {onAuthStateChange() {}, async getSession() { return {data:{session:{user:{id:"user"}}}}; }},
    from: query,
    rpc(fn, args = {}) {
      const url = new URL("/rest/v1/rpc/" + fn, location.origin);
      return transport(url, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(args)})
        .then(async response => ({data: await response.json(), error: null}));
    }
  };
  return options => { transport ||= options?.global.fetch; return db; };
}

const queries = [];
let role = "super_admin";
const config = JSON.parse(await readFile("vercel.json", "utf8"));
const routes = config.rewrites.filter(r => r.destination === "/admin/index.html").map(r => r.source);
const server = createServer(async (req,res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.endsWith("/supabaseClient.js")) {
      res.setHeader("Content-Type","text/javascript");
      return res.end("export const supabaseConfigurado=()=>true;export const getSupabase=(" + mockClient.toString() + ")();");
    }
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      let body = {};
      if (req.method === "POST") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") : {};
      }
      queries.push([req.method, url.pathname, JSON.stringify(body)]);
      res.setHeader("Content-Type", "application/json");
      if (url.pathname.endsWith("/obter_resumo_dashboard_audiencia")) {
        const start = body.p_inicio || "2026-12-19";
        const end = body.p_fim || "2026-12-25";
        const daily = [];
        for (let d = new Date(start + "T12:00:00Z"), last = new Date(end + "T12:00:00Z"); d <= last; d.setUTCDate(d.getUTCDate() + 1)) {
          const dia = d.toISOString().slice(0, 10);
          daily.push({ dia, views: dia === end ? 1 : 0, clicks: dia === end ? 1 : 0, sessions: dia === end ? 1 : 0 });
        }
        return res.end(JSON.stringify({
          current: { views: 1, site_views: 1, app_views: 0, clicks: 1, sessions: 1, pages: [{ path: "/noticias/local", total: 1 }], channels: [0, 1, 0, 0] },
          previous: { views: 0, clicks: 0 },
          daily
        }));
      }
      return res.end(JSON.stringify([]));
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      queries.push([req.method, url.pathname, url.search]);
      const today = new Date();
      const dateKey = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Sao_Paulo"}).format(today);
      const inCurrentBand = url.searchParams.getAll("lte").some(value => JSON.parse(value)[1] === dateKey);
      const rows = url.pathname.endsWith("/analytics_eventos") && inCurrentBand ? [
        {criado_em:today.toISOString(), tipo:"page_view", pagina:"/noticias/local", dispositivo:"mobile", sessao_hash:"visitante"},
        {criado_em:today.toISOString(), tipo:"empresa_whatsapp_click", pagina:"/guia"}
      ] : url.pathname.endsWith("/usuarios_admin") ? [{id:"user", nome:"Equipe", funcao:role, ativo:true}] :
        url.pathname.endsWith("/guia_comercial") ? [{id:"company",nome:"Empresa de teste",status:"publicado"}] :
        url.pathname.endsWith("/noticias") ? [{id:"article", titulo:"Matéria local", slug:"materia-local", status:"rascunho"}] : [];
      res.setHeader("Content-Type","application/json");
      return res.end(JSON.stringify(rows));
    }
    let path = routes.includes(url.pathname) ? "/admin/index.html" : url.pathname;
    const filename = resolve("." + path);
    if (!filename.startsWith(resolve(".") + (process.platform === "win32" ? "\\" : "/"))) throw Error("invalid path");
    res.setHeader("Content-Type", ({".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png"})[extname(path)] || "application/octet-stream");
    res.end(await readFile(filename));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
let browser, page;
try {
  browser = await chromium.launch({channel:"chrome", headless:true});
  page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route(/^https:\/\//, route => route.abort());
  const base = "http://127.0.0.1:" + server.address().port;
  await page.addInitScript(() => {
    window.Quill = class {
      constructor(selector) { this.root = document.querySelector(selector); }
      on() {}
      disable() {}
      static find() { return null; }
    };
  });
  await page.goto(base + "/admin/noticias");
  const nav = page.locator(".admin-nav");
  const news = page.locator("#news-search");
  await news.fill("local");
  await page.evaluate(() => { window.shellMarker = 42; });
  const reads = () => queries.filter(([method,path]) => method === "GET" && path === "/rest/v1/noticias").length;
  const before = reads();
  const navCount = await nav.locator("button").count();
  assert.equal(navCount,17);
  let releaseAnalytics;
  const slowAnalytics = new Promise(resolve => { releaseAnalytics = resolve; });
  await page.route("**/rest/v1/rpc/obter_resumo_dashboard_audiencia*", async route => {
    await slowAnalytics;
    await route.continue();
  });
  for (const [view, ready] of [["publicidade","#metrics .metric-card strong"],["melhores",".awards-tabs"],["guia_comercial","#resource-search"],["dashboard",".ops-dashboard"]]) {
    await nav.locator('[data-view="' + view + '"]').click();
    await page.locator(ready).first().waitFor();
    assert.equal(await nav.locator(".active").count(),1);
  }
  const eventReads = () => queries.filter(([,path]) => path.endsWith("/obter_resumo_dashboard_audiencia")).length;
  await page.locator(".cock-pillar .cock-stat-val").first().waitFor();
  assert.match(await page.locator(".cock-plot").innerText(), /Carregando/);
  releaseAnalytics();
  await page.waitForFunction(() => document.querySelectorAll(".cock-point").length === 7);
  assert.equal(await page.locator(".cock-page-path").innerText(), "/noticias/local");
  assert.equal(await page.locator(".cock-kpi-val").nth(0).innerText(), "1");
  const initialEventReads = eventReads();
  for (const days of [14, 30, 7, 30, 7]) {
    const period = page.locator(`[data-period="${days}"]`);
    await period.click();
    assert.equal(await period.getAttribute("aria-pressed"), "true");
    await page.waitForFunction(n => document.querySelectorAll(".cock-point").length === n, days);
  }
  await page.locator(".cock-point").first().focus();
  assert.equal(await page.locator(".cock-point:focus").count(), 1);
  assert.equal(eventReads(), initialEventReads + 2);
  assert.equal(await page.locator(".cock-kpi-val").nth(1).innerText(), "1");
  const afterDashboard = reads();
  await nav.locator('[data-view="noticias"]').click();
  await news.waitFor();
  assert.equal(await news.inputValue(),"local");
  assert.equal(reads(),afterDashboard);
  assert.equal(await page.evaluate(() => window.shellMarker),42);
  assert.equal(queries.filter(([,p,q]) => p.endsWith("/usuarios_admin") && q.includes("maybeSingle")).length,1);
  await page.locator("#refresh-data").click();
  await page.waitForFunction(() => document.querySelector("#news-search")?.value === "");
  assert.ok(reads() > afterDashboard && before > 0);
  assert.equal(await page.locator('#section-tabs [data-view="automacao_editorial"]').count(), 0);
  await page.locator('#section-tabs [data-view="aprovacoes"]').click();
  await page.waitForURL("**/admin/aprovacoes");
  await page.goBack();
  await news.waitFor();
  assert.equal(await nav.locator("button").count(),navCount);
  await page.locator("[data-news-edit]").click();
  await page.waitForURL("**/admin/noticia-editor?id=article");
  await page.locator("#news-form [name=titulo]").fill("Matéria editada");
  await page.locator("#news-form [data-save-status=rascunho]").click();
  await news.waitFor();
  assert.ok(queries.some(([m,path]) => m === "PATCH" && path.endsWith("/noticias")));
  await nav.locator('[data-view="guia_comercial"]').click();
  await page.locator("#page-primary-action [data-new]").click();
  await page.locator("#resource-form select[name=cms_categoria_id]").waitFor();
  await page.locator("#resource-form [data-cancel]").click();
  await page.locator("#resource-search").waitFor();
  await nav.locator('[data-view="publicidade"]').click();
  await page.locator('[data-tab="positions"]').click();
  await page.locator("#positions-view .placement-item").first().waitFor();
  await nav.locator('[data-view="noticias"]').click();
  await news.waitFor();
  await nav.locator('[data-view="publicidade"]').click();
  await page.locator("#positions-view .placement-item").first().waitFor();
  await nav.locator('[data-view="categorias"]').click();
  await page.locator("#cat-search").waitFor();
  await page.locator("#page-primary-action button").click();
  await page.locator("#category-form").waitFor();
  await page.locator("[data-back-categories]").click();
  await page.locator("#cat-search").waitFor();
  await nav.locator('[data-view="viva_assinaturas"]').click();
  await page.locator(".viva-btn-manage").first().click();
  await page.waitForURL("**/admin/viva-assinaturas?guia_id=company");
  await page.locator("#subscription-back").click();
  await page.locator(".viva-btn-manage").first().waitFor();
  await nav.locator('[data-view="telefones_uteis"]').click();
  await page.locator('#section-tabs [data-view="natal_premiado"]').click();
  await page.locator('button[data-new="prizes"]').click();
  await page.locator('#natal-form [name="name"]').waitFor();
  assert.equal(await page.evaluate(() => window.shellMarker),42);
  await page.setViewportSize({width:390,height:844});
  await page.locator("#mobile-menu").click();
  await nav.locator('[data-view="guia_comercial"]').click();
  await page.locator("#resource-search").waitFor();
  assert.equal(await page.locator("#sidebar").evaluate(el=>el.classList.contains("open")),false);
  role = "comercial";
  await page.goto(base + "/admin/usuarios.html");
  await page.waitForURL("**/admin");
  await page.locator(".ops-dashboard").waitFor();
  assert.equal(await nav.locator('[data-view="usuarios"]').count(),0);
  assert.equal(await nav.getByRole("button",{name:"Central de Comunicação",includeHidden:true}).getAttribute("data-view"),"submissoes");
  assert.deepEqual(errors,[]);
  console.log("SPA validada em desktop e celular: histórico, cache, filtros, atualização, sessão e permissões.");
} catch (error) {
  console.error(await page?.locator("#app-content").innerText({timeout:1500}).catch(() => "Sem painel"));
  throw error;
} finally { await browser?.close(); server.close(); }
