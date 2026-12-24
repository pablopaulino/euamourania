import { access, readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");
const must = (condition, message) => {
  if (!condition) throw new Error(message);
};
const absent = async path => {
  try {
    await access(new URL(path, root));
    return false;
  } catch {
    return true;
  }
};

const [vercelSource, robotsSource, sitemapApi, newsApi, staticSitemapAbsent, staticNewsSitemapAbsent] = await Promise.all([
  read("vercel.json"),
  read("robots.txt"),
  read("api/sitemaps.js"),
  read("api/noticia.js"),
  absent("sitemap.xml"),
  absent("news-sitemap.xml")
]);
const vercel = JSON.parse(vercelSource);

must(staticSitemapAbsent && staticNewsSitemapAbsent, "Sitemaps estáticos ainda podem impedir a atualização automática.");
must(
  !/^\s*Disallow:\s*\/preview\/?/im.test(robotsSource),
  "robots.txt não deve bloquear /preview/ para permitir renderização de CSS/JS e leitura dos redirecionamentos 308 pelo Googlebot."
);
for (const [source, destination] of [
  ["/preview/home/", "/"],
  ["/preview/noticias/", "/news/"],
  ["/preview/guia/", "/guia.html"],
  ["/preview/turismo/", "/turismo.html"],
  ["/preview/agenda/", "/eventos/"],
  ["/preview/urania/", "/urania/"],
  ["/preview/divulgue/", "/divulgue"],
  ["/preview/melhores/", "/melhores-de-urania/"]
]) {
  must(
    vercel.redirects.some(item => item.source === source && item.destination === destination && item.permanent),
    `Rota duplicada ${source} deve redirecionar permanentemente para ${destination}.`
  );
}
must(
  vercel.redirects.some(item => item.source === "/preview/guia/empresa/" && item.destination === "/guia/:empresa" && item.permanent),
  "Detalhe de empresa em /preview deve redirecionar permanentemente por slug."
);
must(
  vercel.redirects.some(item => item.source === "/preview/noticias/materia/" && item.destination === "/noticias/:slug" && item.permanent),
  "Matéria em /preview deve redirecionar permanentemente por slug."
);
for (const host of ["www.euamourania.com.br", "euamourania.vercel.app"]) {
  must(
    vercel.redirects.some(item => item.source === "/:path*" && item.destination === "https://euamourania.com.br/:path*" && item.permanent && item.has?.some(h => h.type === "host" && h.value === host)),
    `Host alternativo ${host} deve redirecionar permanentemente para https://euamourania.com.br.`
  );
}
const previewCatchAll = vercel.redirects.find(item => String(item.source || "").startsWith("/preview/:path("));
must(Boolean(previewCatchAll && previewCatchAll.permanent), "Deve existir fallback 308 para rotas desconhecidas em /preview/.");
const catchAllBody = previewCatchAll.source.slice("/preview/:path(".length, -1);
const catchAllRe = new RegExp(`^/preview/${catchAllBody}$`);
must(!catchAllRe.test("/preview/home/home-preview.css"), "Catch-all de /preview não pode redirecionar CSS.");
must(!catchAllRe.test("/preview/home/home-preview.js"), "Catch-all de /preview não pode redirecionar JS.");
must(!catchAllRe.test("/preview/guia/banners-preview.js"), "Catch-all de /preview não pode redirecionar módulos JS.");
must(catchAllRe.test("/preview/antiga/index.html"), "Catch-all de /preview deve redirecionar HTMLs antigos.");
must(catchAllRe.test("/preview/outra-pagina/"), "Catch-all de /preview deve redirecionar caminhos HTML antigos.");
must(
  vercel.rewrites.some(item => item.source === "/sitemap.xml" && item.destination.includes("/api/sitemaps")),
  "Sitemap geral não aponta para a função dinâmica."
);
must(
  vercel.rewrites.some(item => item.source === "/news-sitemap.xml" && item.destination.includes("type=news")),
  "News sitemap não aponta para a função dinâmica."
);
for (const legacy of ["/news-detalhes.html", "/news-details.html"]) {
  must(
    vercel.redirects.some(item => item.source === legacy && item.destination === "/noticias/:slug" && item.permanent),
    `URL antiga ${legacy} não possui redirecionamento permanente por slug.`
  );
}
must(
  sitemapApi.includes("TWO_DAYS_MS") && sitemapApi.includes('`gte.${new Date(now.getTime() - TWO_DAYS_MS).toISOString()}`'),
  "News sitemap não limita artigos aos últimos dois dias."
);
must(
  sitemapApi.includes('status: "eq.publicado"') && sitemapApi.includes('["publicado_em", `lte.${now.toISOString()}`]'),
  "Sitemaps podem expor rascunhos ou publicações futuras."
);
must(
  newsApi.includes('data-server-rendered="true"') && newsApi.includes("articleText"),
  "Notícia ainda não entrega conteúdo visível no HTML inicial."
);
must(newsApi.includes('rel="canonical"'), "Notícia não entrega canonical no HTML inicial.");
must(newsApi.includes('"@type": "NewsArticle"'), "Notícia não entrega dados estruturados NewsArticle.");
must(newsApi.includes("buildGuideTitle"), "Guia comercial não aplica seo_titulo no HTML server-side.");
const renderGuiaBlock = newsApi.slice(newsApi.indexOf("async function renderGuia("), newsApi.indexOf("async function fetchAllGuidePublished("));
must(renderGuiaBlock.includes("s-maxage=120") && !renderGuiaBlock.includes("no-store"), "Perfis públicos do Guia não devem usar Cache-Control: no-store.");

const [site2026Source, homeApiSource, guiaListSource, seoHelpers, seoAssist] = await Promise.all([
  read("lib/site-2026-response.js"),
  read("api/home.js"),
  read("lib/guide-tourism-list-ssr.mjs"),
  import("../lib/seo-helpers.js"),
  import("../lib/seo-assist.js")
]);
const helpers = seoHelpers.default || seoHelpers;
const assist = (seoAssist.default || seoAssist)._test;

must(site2026Source.includes("article:") && site2026Source.includes('name=["\']robots["\']') && site2026Source.includes("application\\/rss\\+xml"), "extractHead precisa preservar robots, article:* e link RSS no Site 2026.");
must(!homeApiSource.includes('meta(output, "keywords"'), "Home não deve emitir meta keywords obsoleta.");
must(homeApiSource.includes("ROBOTS_LARGE_IMAGE"), "Home não injeta max-image-preview:large.");
must(!guiaListSource.includes('guide ? "no-store"'), "Listagem pública do Guia não deve usar no-store.");
must(sitemapApi.includes("eu-amo-urania-teste"), "Sitemap deve excluir defensivamente registros de teste.");

for (const [src, dst] of [["/news", "/news/"], ["/eventos", "/eventos/"], ["/urania", "/urania/"]]) {
  must(vercel.redirects.some(r => r.source === src && r.destination === dst && r.permanent), `Redirect permanente de barra final ausente: ${src} -> ${dst}.`);
}
must(vercel.rewrites.some(r => r.source === "/api/seo-assist" && r.destination.includes("operacao=seo-assist")), "Rota /api/seo-assist ausente no vercel.json.");

// Testes unitários dos helpers SEO
must(helpers.buildAuthorSchema("Eu Amo Urânia")["@type"] === "Organization", "Autor institucional deve usar @type Organization.");
must(helpers.buildAuthorSchema("Equipe Eu Amo Urânia").url.endsWith("/quem-somos.html"), "Autor institucional deve apontar para /quem-somos.html.");
must(helpers.buildAuthorSchema("Maria Silva")["@type"] === "Person" && Boolean(helpers.buildAuthorSchema("Maria Silva").url), "Jornalista nominal deve usar Person com URL.");
must(helpers.resolveOfficialLogo({ seo_logo: "/assets/Design%20sem%20nome%20(9).png" }).url.includes("1505%20-%20Urania"), "Logo legado deve ser substituído automaticamente pelo logo horizontal oficial.");
must(helpers.buildNewsTitle("TCE-SP aponta irregularidades em licitação de Urânia", "Título longo", "Eu Amo Urânia") === "TCE-SP aponta irregularidades em licitação de Urânia", "seo_titulo de 52+ chars não deve estourar com sufixo da marca.");
must(helpers.buildHeadline("A".repeat(130)).length <= 110, "headline deve respeitar limite de 110 caracteres.");
must(helpers.buildGuideTitle({ nome: " Bon Burger ", seo_titulo: "Bon Burger em Urânia - SP | Hambúrguer Artesanal" }) === "Bon Burger em Urânia - SP | Hambúrguer Artesanal", "Guia deve respeitar seo_titulo cadastrado.");
must(helpers.mapGuideSchemaType({ nome: "Dentin do Corte", categoria_nome: "Saúde e Beleza", descricao: "Barbearia em Urânia" }) === "HairSalon", "Barbearia deve mapear para HairSalon.");
must(helpers.mapGuideSchemaType({ nome: "Supermercado Central", categoria_nome: "Comércio" }) === "GroceryStore", "Supermercado deve mapear para GroceryStore.");
must(helpers.guessImageMime("https://exemplo.com/foto.webp") === "image/webp" && helpers.guessImageMime("https://exemplo.com/logo.png") === "image/png", "MIME de imagem do RSS deve refletir extensão real.");
const fallbackNews = assist.deterministicNewsFallback({ titulo: "Borboletário de Urânia recebe visitantes", conteudo_html: "<p>O Borboletário de Urânia teve recorde de visitantes no fim de semana.</p>" }, [{ title: "Borboletário Municipal", url: "/turismo/borboletario", kind: "turismo", tokens: ["borboletario", "municipal", "visitantes"] }]);
must(fallbackNews.links_internos.some(l => l.url === "/turismo/borboletario"), "Copiloto SEO deve sugerir links internos reais do catálogo.");

console.log("SEO de indexação validado: sitemaps dinâmicos, URLs antigas redirecionadas, padrão Google News/Discover, Guia Local e Copiloto SEO.");
