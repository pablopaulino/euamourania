import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const must = (condition, message) => { if (!condition) throw new Error(message); };
const mojibake = /Ã|Â|â[€„€¦™œ€œ˜]|�/;

const [html, page, featured, dedicatedCss, banners] = await Promise.all([
  read("news/index.html"),
  read("preview/noticias/news-preview.js"),
  read("assets/js/pages/destaques-page.js"),
  read("preview/noticias/news-preview.css"),
  read("preview/guia/banners-preview.js"),
]);

must(
  html.includes('class="site-2026 news-preview-page"')
    && html.includes('class="editorial-intro"')
    && html.includes('id="page-title"')
    && html.includes('class="editorial-front"')
    && html.includes('id="news-featured"'),
  "Página não possui cabeçalho editorial, título principal e área de destaques Site 2026"
);
must(
  html.includes('class="news-archive"')
    && html.includes('id="news-feed-title"')
    && html.includes('id="news-container"'),
  "Área de arquivo de notícias ausente"
);
must(
  html.includes('id="news-search-form"')
    && html.includes('id="news-search"')
    && html.includes('id="news-category-filters"'),
  "Busca ou filtros de categorias ausentes"
);
must(
  html.includes('id="news-results-count"')
    && html.includes('id="news-clear-filters"')
    && html.includes("/preview/noticias/news-preview.css")
    && html.includes("/preview/noticias/news-preview.js"),
  "Controles, estilo ou script Site 2026 da página ausentes"
);
must(
  html.includes('id="news-load-more"') && html.includes('id="news-load-status"'),
  "Paginação / carregamento progressivo ausente"
);
must(!mojibake.test(html), "HTML da página de notícias contém texto com acento quebrado");

for (const feature of [
  "prepareFeed",
  "renderFeatured",
  "nowStrip",
  "leadStory",
  "secondaryStory",
  "trending",
  "renderFilters",
  "filteredNews",
  "newsCard",
  "applySearchOrFilter",
  "loadNext",
  "PAGE_SIZE = 6",
  "visibleCount+=PAGE_SIZE",
]) must(page.includes(feature), `Listagem dinâmica incompleta: ${feature}`);

must(page.includes("highlightNews || allNews.find(item => item.destaque) || allNews[0]"), "Página não escolhe uma notícia principal");
must(page.includes("featuredIds") && page.includes("!featuredIds.has(item.id)"), "Notícias de abertura aparecem duplicadas no arquivo");
must(
  page.includes('closest("#news-clear-filters,[data-clear-news]")')
    && page.includes("archive-card-link")
    && page.includes("aria-pressed"),
  "Filtros, acessibilidade ou chamada editorial incompletos"
);
must(page.includes("visualizacoes") && page.includes("news-trending"), "Mais lidas não usa dados reais disponíveis");
must(!mojibake.test(page), "JS da página de notícias contém texto com acento quebrado");

must(featured.includes("if (!target || document.querySelector(\".home-editorial\") || !news.length) return;"), "Componente da home foi alterado de forma inesperada");

for (const feature of [
  ".editorial-intro",
  ".news-now",
  ".cover-grid",
  ".cover-lead",
  ".cover-secondary-list",
  ".news-trending",
  ".news-archive",
  ".news-search-form",
  ".news-category-filters",
  ".news-card-grid",
  ".news-load-more",
  "@media(max-width:700px)",
  "prefers-reduced-motion",
]) must(dedicatedCss.includes(feature), `Estilo editorial Site 2026 ausente: ${feature}`);

must(dedicatedCss.includes(".news-category-filters button.active"), "Categoria selecionada não possui destaque visual");
must(
  dedicatedCss.includes(".news-card-grid{display:grid;grid-template-columns:repeat(2")
    && dedicatedCss.includes(".news-card-grid{grid-template-columns:1fr"),
  "Grade de notícias não está em duas colunas no desktop e uma no celular"
);
must(
  page.includes('class="news-item archive-card"')
    && page.includes('new CustomEvent("noticias:renderizado")')
    && banners.includes('"#news-container", ".news-item"'),
  "Publicidade entre notícias foi quebrada"
);

console.log("Página de notícias Site 2026 validada: título, destaques, arquivo, mais lidas, busca, filtros, paginação e responsividade.");
