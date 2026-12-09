import fs from "node:fs";
import { register } from "node:module";

const read = file => fs.readFileSync(file, "utf8");
const must = (condition, message) => {
  if (!condition) {
    console.error(`❌ ${message}`);
    process.exit(1);
  }
  console.log(`✅ ${message}`);
};

const api = read("api/noticia.js");
const vercel = read("vercel.json");
const list = read("assets/js/pages/guia-page.js");
const detail = read("assets/js/pages/guia-details-page.js");
const page = read("assets/js/pages/guia-categoria-page.js");
const css = read("assets/css/public-redesign.css");
const sitemap = read("api/sitemaps.js");

must(api.includes("renderGuiaCategoria"), "API renderiza página de categoria do Guia no servidor");
must(api.includes("CollectionPage") && api.includes("ItemList") && api.includes("BreadcrumbList"), "Categoria do Guia possui dados estruturados");
must(api.includes("/guia/categoria/") && api.includes("<link rel=\"canonical\""), "Categoria do Guia possui canonical limpo");
must(api.includes("og:image") && api.includes("twitter:image"), "Categoria do Guia possui Open Graph e Twitter Card");
must(vercel.indexOf("/guia/categoria/:slug") < vercel.indexOf("/guia/:slug"), "Vercel prioriza categoria antes da empresa individual");
must(!list.includes('href="/guia/categoria/') && list.includes('<button class="btn-filtro"'), "Página principal do Guia usa categorias como filtros, sem links");
must(api.includes('href="/guia/categoria/') && detail.includes('href="/guia/categoria/'), "Categoria fica clicável somente na página individual da empresa");
must(page.includes("guide-category-search") && page.includes("guia:renderizado"), "Página de categoria possui busca interna e mantém eventos públicos");
must(css.includes(".guide-category-page") && css.includes(".guide-category-grid") && css.includes("@media(max-width:640px)"), "Categoria do Guia possui layout responsivo");
must(sitemap.includes("guiaCategorias") && sitemap.includes("/guia/categoria/"), "Sitemap inclui categorias publicadas do Guia");

const publicDataServiceUrl = new URL("../assets/js/services/publicDataService.js", import.meta.url).href;
const analyticsPageUrl = new URL("../assets/js/pages/analytics-page.js", import.meta.url).href;

const loaderSource = `
  import fs from "node:fs";
  const target = ${JSON.stringify(publicDataServiceUrl)};
  const analyticsUrl = ${JSON.stringify(analyticsPageUrl)};
  export async function load(url, context, nextLoad) {
    const cleanUrl = url.split("?")[0];
    if (cleanUrl === target) {
      return {
        format: "module",
        shortCircuit: true,
        source: \`
          export const callPublicRpc = (...args) => globalThis.__testPublicDataMock.callPublicRpc(...args);
          export const fetchPublicRows = (...args) => globalThis.__testPublicDataMock.fetchPublicRows(...args);
        \`
      };
    }
    if (cleanUrl === analyticsUrl) {
      return {
        format: "module",
        shortCircuit: true,
        source: fs.readFileSync(new URL(analyticsUrl), "utf8")
      };
    }
    return nextLoad(url, context);
  }
`;

register(`data:text/javascript;base64,${Buffer.from(loaderSource).toString("base64")}`);

async function runAnalyticsRoute({ pathname, search = "", initialGuide = null, companyRow = null, caseId }) {
  const rpcCalls = [];
  const fetchCalls = [];
  const storage = new Map();

  globalThis.__testPublicDataMock = {
    async callPublicRpc(fn, payload) {
      rpcCalls.push({ fn, payload });
      return null;
    },
    async fetchPublicRows(table, params) {
      fetchCalls.push({ table, params });
      if (table === "guia_comercial" && companyRow) return [companyRow];
      return [];
    }
  };

  globalThis.window = {
    addEventListener() {},
    scrollY: 0,
    innerHeight: 900,
    innerWidth: 1280
  };
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 900;
  globalThis.location = {
    origin: "https://euamourania.com.br",
    pathname,
    search
  };
  globalThis.sessionStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key)
  };
  globalThis.document = {
    referrer: "",
    visibilityState: "visible",
    documentElement: { clientWidth: 1280, scrollHeight: 1600 },
    body: { scrollHeight: 1600 },
    addEventListener() {},
    getElementById(id) {
      if (id === "initial-guide-data" && initialGuide) {
        return { textContent: JSON.stringify(initialGuide) };
      }
      return null;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };

  await import(`${analyticsPageUrl}?case=${encodeURIComponent(caseId)}`);
  await new Promise(resolve => setTimeout(resolve, 25));
  return { rpcCalls, fetchCalls };
}

const categoryRun = await runAnalyticsRoute({
  caseId: "categoria-restaurantes",
  pathname: "/guia/categoria/restaurantes",
  companyRow: { id: "99999999-9999-4999-8999-999999999999" }
});
const categoryGuideViews = categoryRun.rpcCalls.filter(c => c.fn === "registrar_evento_site" && c.payload?.p_tipo === "guia_view");
const categoryGuideQueries = categoryRun.fetchCalls.filter(c => c.table === "guia_comercial");

const companySlugRun = await runAnalyticsRoute({
  caseId: "empresa-slug",
  pathname: "/guia/padaria-central",
  companyRow: { id: "11111111-1111-4111-8111-111111111111" }
});
const companySlugGuideViews = companySlugRun.rpcCalls.filter(c => c.fn === "registrar_evento_site" && c.payload?.p_tipo === "guia_view");
const companySlugGuideQueries = companySlugRun.fetchCalls.filter(c => c.table === "guia_comercial" && c.params?.slug === "eq.padaria-central");

const companyDetailsRun = await runAnalyticsRoute({
  caseId: "empresa-details-html",
  pathname: "/guia-details.html",
  search: "?slug=padaria-central",
  initialGuide: { id: "22222222-2222-4222-8222-222222222222", slug: "padaria-central" }
});
const companyDetailsGuideViews = companyDetailsRun.rpcCalls.filter(c => c.fn === "registrar_evento_site" && c.payload?.p_tipo === "guia_view");

must(
  categoryGuideViews.length === 0
    && categoryGuideQueries.length === 0
    && companySlugGuideQueries.length === 1
    && companySlugGuideViews.length === 1
    && companySlugGuideViews[0].payload.p_recurso_id === "11111111-1111-4111-8111-111111111111"
    && companyDetailsGuideViews.length === 1
    && companyDetailsGuideViews[0].payload.p_recurso_id === "22222222-2222-4222-8222-222222222222",
  "Audiência não confunde categoria com empresa individual"
);

console.log("Categorias públicas do Guia validadas.");
