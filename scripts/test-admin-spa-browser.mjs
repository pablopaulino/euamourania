import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
          if (name === "upsert") method = "POST";
          return this;
        };
      }
    });
  }
  const db = {
    auth: {onAuthStateChange() {}, async getSession() { return {data:{session:{access_token:"mock-token",user:{id:"user"}}}}; }},
    from: query,
    async rpc(name, args) {
      if (name !== "obter_resumo_dashboard_audiencia") return {data:[], error:null};
      // Use the real cache transport. A read-only RPC must not invalidate other views.
      const response = await transport(new URL("/rest/v1/rpc/" + name, location.origin), {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(args)
      });
      return {data:await response.json(), error:null};
    }
  };
  return options => { transport ||= options?.global.fetch; return db; };
}

const queries = [];
const dashboardRpc = "/rest/v1/rpc/obter_resumo_dashboard_audiencia";
const periods = [];
let role = "super_admin";
const config = JSON.parse(await readFile("vercel.json", "utf8"));
const routes = config.rewrites.filter(r => r.destination === "/admin/index.html").map(r => r.source);
const base = "http://127.0.0.1";
async function fixture(route) {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin !== base) return route.abort();
  try {
    if (url.pathname.endsWith("/supabaseClient.js")) {
      return route.fulfill({contentType:"text/javascript",
        body:"export const supabaseConfigurado=()=>true;export const getSupabase=(" + mockClient.toString() + ")();"});
    }
    if (url.pathname === "/api/google-audience") {
      return route.fulfill({json:{
        ga4:{
          summary:{activeUsers:120,sessions:180,screenPageViews:410,engagementRate:0.62},
          organicSummary:{sessions:95,activeUsers:78,share:0.527},
          organicPages:[{pagePath:"/noticias/materia-local",sessions:42,activeUsers:36,screenPageViews:58}]
        },
        searchConsole:{
          summary:{clicks:84,impressions:2640,ctr:0.0318,position:8.4},
          queries:[{item:"urania sp noticias",clicks:31,impressions:820,ctr:0.0378,position:6.2}],
          pages:[{item:"https://euamourania.com.br/noticias/materia-local",clicks:22,impressions:790,ctr:0.0278,position:7.1}],
          opportunities:{
            pages:[{item:"https://euamourania.com.br/noticias/materia-local",clicks:22,impressions:790,ctr:0.0278,position:7.1,reason:"Na 1ª página com CTR baixo: otimize título/descrição para atrair cliques"}],
            queries:[{item:"guia comercial urania",clicks:9,impressions:410,ctr:0.022,position:8.9,reason:"Na 1ª página com CTR baixo: otimize título/descrição para atrair cliques"}]
          }
        }
      }});
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      queries.push([request.method(), url.pathname, url.search]);
      if (url.pathname === dashboardRpc) {
        const { p_inicio, p_fim } = request.postDataJSON();
        periods.push(1 + (Date.parse(p_fim) - Date.parse(p_inicio)) / 86400000);
        return route.fulfill({json:{
          current:{views:1, clicks:1, sessions:1, pages:[{path:"/noticias/local",total:1}]},
          previous:{views:0, clicks:0},
          daily:[{dia:p_fim, views:1, clicks:1, sessions:1}]
        }});
      }
      const rows = url.pathname.endsWith("/usuarios_admin") ? [{id:"user", nome:"Equipe", funcao:role, ativo:true}] :
        url.pathname.endsWith("/guia_comercial") ? [{id:"company",nome:"Empresa de teste",status:"publicado"}] :
        url.pathname.endsWith("/eventos") ? [{id:"event",titulo:"Feira local",status:"publicado",data_inicio:new Date().toISOString()}] :
        url.pathname.endsWith("/vantagens") ? [{id:"offer",titulo:"Café da manhã",tipo:"cupom",ativo:false}] :
        url.pathname.endsWith("/configuracoes_site") ? [
          {chave:"nome_site", valor:"Portal local", tipo:"texto"},
          {chave:"slogan", valor:"Slogan original", tipo:"texto"}
        ] :
        url.pathname.endsWith("/noticias") ? [{id:"article", titulo:"Matéria local", slug:"materia-local", status:"rascunho"}] : [];
      return route.fulfill({json:rows});
    }
    const path = routes.includes(url.pathname) ? "/admin/index.html" : url.pathname;
    const filename = resolve("." + path);
    if (!filename.startsWith(resolve(".") + (process.platform === "win32" ? "\\" : "/"))) throw Error("invalid path");
    const contentType = ({".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png"})[extname(path)] || "application/octet-stream";
    return route.fulfill({contentType, body:await readFile(filename)});
  } catch { return route.fulfill({status:404}); }
}
let browser, page;
try {
  browser = await chromium.launch({channel:"chrome", headless:true});
  page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", fixture);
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
  await page.route(base + dashboardRpc, async route => {
    await slowAnalytics;
    await route.fallback();
  });
  for (const [view, ready] of [["publicidade","#metrics .metric-card strong"],["melhores",".awards-tabs"],["guia_comercial","#resource-search"],["dashboard",".ops-dashboard"]]) {
    await nav.locator('[data-view="' + view + '"]').click();
    await page.locator(ready).first().waitFor();
    assert.equal(await nav.locator(".active").count(),1);
  }
  await page.locator(".cock-pillar .cock-stat-val").first().waitFor();
  assert.match(await page.locator(".cock-plot").innerText(), /Carregando/);
  releaseAnalytics();
  await page.waitForFunction(() => document.querySelectorAll(".cock-point").length === 7);
  assert.equal(await page.locator(".cock-page-path").innerText(), "/noticias/local");
  assert.equal(await page.locator(".cock-kpi-val").nth(0).innerText(), "1");
  assert.deepEqual(periods, [7]);
  for (const days of [14, 30, 7, 30, 7]) {
    const period = page.locator(`[data-period="${days}"]`);
    await period.click();
    assert.equal(await period.getAttribute("aria-pressed"), "true");
    await page.waitForFunction(n => document.querySelectorAll(".cock-point").length === n, days);
  }
  await page.locator(".cock-point").first().focus();
  assert.equal(await page.locator(".cock-point:focus").count(), 1);
  assert.deepEqual(periods, [7, 14, 30], "Repeated periods must reuse the loaded summary");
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
  await page.locator('#section-tabs [data-view="automacao_editorial"]').click();
  await page.waitForURL("**/admin/automacao-editorial");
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
  await page.locator('#section-tabs [data-view="vantagens"]').click();
  const search = page.locator(".advantages-toolbar [data-search]");
  await search.pressSequentially("cafe");
  assert.equal(await search.inputValue(), "cafe");
  assert.ok(await search.evaluate(input => input === document.activeElement));
  assert.equal(await page.locator(".advantages-table tbody tr:visible").count(), 1);
  await search.pressSequentially("xyz");
  await page.locator(".advantages-empty [data-clear]").click();
  assert.equal(await search.inputValue(), "");
  await page.locator('#section-tabs [data-view="natal_premiado"]').click();
  await page.locator('button[data-new="prizes"]').click();
  await page.locator('#natal-form [name="name"]').waitFor();
  await nav.locator('[data-view="audiencia"]').click();
  await page.locator('#section-tabs [data-view="saude_seo"]').click();
  await page.waitForURL("**/admin/saude-seo");
  await page.locator(".seo-kpi-strip .seo-kpi-value").first().waitFor();
  assert.match(await page.locator(".seo-health").innerText(), /Páginas com maior potencial/);
  await page.locator('[data-seo-tab="news"]').click();
  await page.locator('[data-edit-target="noticia"]').first().waitFor();
  await page.locator('[data-seo-tab="local"]').click();
  await page.locator('[data-edit-target="guia_comercial"]').first().waitFor();
  await nav.locator('[data-view="configuracoes_site"]').click();
  await page.locator("#settings-group").selectOption({label:"Informações principais"});
  const name = page.locator("#cfg-nome_site");
  assert.equal(await name.inputValue(), "Portal local");
  await name.fill("Nome ainda não salvo");
  const canUnload = () => page.evaluate(() => window.dispatchEvent(new Event("beforeunload", {cancelable:true})));
  assert.equal(await canUnload(), false);
  for (const action of [page.locator("#refresh-data"), nav.locator('[data-view="eventos"]')]) {
    const dismissed = page.waitForEvent("dialog").then(async dialog => {
      await dialog.dismiss();
      assert.equal(dialog.type(), "confirm");
    });
    await Promise.all([dismissed, action.click()]);
    assert.equal(await name.inputValue(), "Nome ainda não salvo");
  }
  await page.locator("#settings-form button[type=submit]").click();
  await page.getByText(/Configurações salvas/).waitFor();
  assert.equal(await canUnload(), true);
  const write = queries.find(([m,path]) => m === "POST" && path.endsWith("/configuracoes_site"));
  assert.deepEqual(JSON.parse(new URLSearchParams(write[2]).get("upsert"))[0], [
    {chave:"nome_site", valor:"Nome ainda não salvo", tipo:"texto"}
  ]);
  assert.equal(await page.evaluate(() => window.shellMarker),42);
  await page.setViewportSize({width:390,height:844});
  const menu = page.locator("#mobile-menu");
  await menu.click();
  assert.equal(await menu.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  assert.ok(await menu.evaluate(button => button === document.activeElement));
  await menu.click();
  await nav.locator('[data-view="eventos"]').click();
  const edit = page.locator('.admin-row-actions [data-edit="eventos"]');
  await edit.waitFor();
  assert.ok(await edit.evaluate(button => button.getBoundingClientRect().right <= innerWidth),
    "Agenda must expose Editar without horizontal scrolling");
  await page.getByRole("link", {name:"Feira local"}).click();
  assert.equal(await page.locator('#resource-form [name="titulo"]').inputValue(), "Feira local");
  await menu.click();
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
  console.log("SPA validada em desktop e celular com cache, filtros, saída protegida, edição, atalhos e permissões.");
} catch (error) {
  console.error(await page?.locator("#app-content").innerText({timeout:1500}).catch(() => "Sem painel"));
  throw error;
} finally { await browser?.close(); }
