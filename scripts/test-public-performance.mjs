import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");
const must = (condition, message) => {
  if (!condition) throw new Error(message);
};

const [client, newsList, newsDetail, guide, tourism, events, links, siteConfig, banners, analytics, newsletter, api, script, styles] = await Promise.all([
  read("assets/js/services/publicDataService.js"),
  read("assets/js/pages/noticias-page.js"),
  read("assets/js/pages/noticia-page.js"),
  read("assets/js/pages/guia-page.js"),
  read("assets/js/pages/turismo-page.js"),
  read("assets/js/pages/eventos-page.js"),
  read("assets/js/pages/links-page.js"),
  read("assets/js/pages/site-config-page.js"),
  read("assets/js/pages/banners-page.js"),
  read("assets/js/pages/analytics-page.js"),
  read("assets/js/pages/newsletter-public.js"),
  read("api/noticia.js"),
  read("script.js"),
  read("styles.css")
]);

must(client.includes("AbortController") && client.includes("sessionStorage"), "Cliente público sem timeout ou cache.");
for (const [name, source] of Object.entries({ newsList, newsDetail, guide, tourism, events, links, siteConfig, banners, analytics, newsletter })) {
  must(source.includes("publicDataService.js"), `${name} ainda depende do cliente pesado do Supabase.`);
  must(!source.includes("supabaseClient.js"), `${name} ainda carrega o SDK externo do Supabase.`);
}
must(newsList.includes("id,titulo,slug,resumo,imagem_url"), "Listagem de notícias ainda busca conteúdo completo.");
must(api.includes('id="initial-news-data"'), "Notícia dinâmica não recebe dados iniciais no HTML.");
must(newsDetail.includes("initialNews()") && newsDetail.includes("loadRelated(news)"), "Notícia não prioriza o conteúdo principal.");
must(script.includes("requestIdleCallback") && script.includes("schedulePublicModules"), "Módulos secundários não são adiados.");
must(styles.startsWith('@import url("assets/css/public-polish.css")'), "Estilos finais ainda podem entrar depois da renderização.");

const [vercelRaw, newsTemplate, guiaTemplate, guideHtml, detailSsr] = await Promise.all([
  read("vercel.json"),
  read("preview/noticias/materia/index.html"),
  read("preview/guia/empresa/index.html"),
  read("guia.html"),
  read("lib/site-2026-detail-ssr.js")
]);
must(vercelRaw.includes("/assets/(css|js)/(.*)") && vercelRaw.includes("/preview/(.*"), "vercel.json deve configurar Cache-Control para CSS, JS e imagens públicas.");
must(newsTemplate.includes("omhcpbphvtihqwdkbsbf.supabase.co") && newsTemplate.includes('publicidade-publica.css" media="print"'), "Template de notícia deve usar preconnect Supabase e CSS de anúncios não bloqueante.");
must(guiaTemplate.includes("omhcpbphvtihqwdkbsbf.supabase.co") && guiaTemplate.includes('publicidade-publica.css" media="print"'), "Template do Guia deve usar preconnect Supabase e CSS de anúncios não bloqueante.");
must(guideHtml.includes('media="print" onload="this.media=\'all\'"'), "guia.html deve carregar Google Fonts e anúncios de forma não bloqueante.");
must(detailSsr.includes("responsiveImageAttrs") && api.includes("imagePreloadTag"), "Notícias e Guia devem usar preload responsivo casado com o <img> LCP.");

const [indexHtml, homeCss, homeJs] = await Promise.all([
  read("index.html"),
  read("preview/home/home-preview.css"),
  read("preview/home/home-preview.js")
]);
must(!indexHtml.includes('href="/assets/css/viva-verified.css"'), "index.html não deve fazer requisição bloqueante extra para viva-verified.css.");
must(homeCss.includes(".viva-verified") && homeCss.includes("min-width: 24px; height: 24px"), "home-preview.css deve embutir viva-verified e garantir área de toque >= 24x24px nos indicadores.");
must(homeJs.includes("requestIdleCallback") && homeJs.includes("scheduleSecondaryWork"), "home-preview.js deve adiar módulos secundários para não competir com o LCP.");
must(vercelRaw.includes("max-age=31536000") && vercelRaw.includes("X-Frame-Options"), "vercel.json deve aplicar cache longo em ativos estáticos e proteção contra clickjacking.");
must(
  vercelRaw.includes("/media/:bucket(cms-media|publicidade|achados-perdidos)/:path*")
    && vercelRaw.includes("/api/rss?media=1&bucket=:bucket&path=:path*")
    && vercelRaw.includes("CDN-Cache-Control"),
  "vercel.json deve expor proxy CDN imutável em /media/* sem repassar Set-Cookie do Supabase."
);
const imageToolsRaw = await read("assets/js/image-tools.js");
must(!imageToolsRaw.includes("/storage/v1/render/image/") && !api.includes("/storage/v1/render/image/"), "Portal público não deve chamar /storage/v1/render/image/ direto no Supabase.");

const [guidePreviewCss, guidePreviewJs, detailPreviewJs, guideCategoryCss] = await Promise.all([
  read("preview/guia/guide-preview.css"),
  read("preview/guia/guide-preview.js"),
  read("preview/guia/empresa/detail-preview.js"),
  read("assets/css/guide-category-2026.css")
]);
must(!guidePreviewCss.includes('@import url("/assets/css/guide-recognition.css")'), "guide-preview.css não deve criar cascata bloqueante com @import.");
must(!guideHtml.includes('href="/assets/css/viva-verified.css"') && !guiaTemplate.includes('href="/assets/css/viva-verified.css"'), "Guia não deve duplicar requisição bloqueante de viva-verified.css.");
must(api.includes("fetchGuideByCategoryId") && api.includes("stale-while-revalidate=86400"), "Categoria do Guia deve consultar somente a categoria ativa e usar SWR de 24h na CDN.");
must(guideCategoryCss.includes("content-visibility: auto"), "Categoria do Guia deve usar content-visibility: auto nos cards abaixo da dobra.");
must(guidePreviewJs.includes("scheduleSecondaryWork") && detailPreviewJs.includes("scheduleSecondaryWork"), "Guia e detalhe de empresa devem adiar módulos secundários para não competir com o LCP.");

console.log("Performance pública e Core Web Vitals validados: consultas leves, cache CDN/browser, fontes/anúncios não bloqueantes e LCP responsivo.");
