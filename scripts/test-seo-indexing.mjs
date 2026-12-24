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

console.log("SEO de indexação validado: sitemaps dinâmicos, URLs antigas redirecionadas e notícia renderizada no servidor.");
