const { formatIsoLastmod } = require("../lib/seo-helpers.js");
const SUPABASE_URL = process.env.SUPABASE_URL || "https://omhcpbphvtihqwdkbsbf.supabase.co";
const EXCLUDED_TEST_SLUGS = new Set(["eu-amo-urania-teste"]);
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_m02B2sC8Ddh4fCtnvsGePg_TqwUanoM";
const DOMAIN = "https://euamourania.com.br";
const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

const xml = value => String(value || "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");
const slugify = value => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9\s-]/g, "")
  .replace(/\s+/g, "-")
  .replace(/-+/g, "-");

const PAGE_SIZE = 1000;
const MAX_PAGES = 50;

async function fetchPaginated(buildUrl, { throwOnError = false, label = "consulta" } = {}) {
  const all = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const response = await fetch(buildUrl(PAGE_SIZE, page * PAGE_SIZE), {
      headers: { apikey: SUPABASE_KEY }
    });
    if (!response.ok) {
      if (throwOnError) throw new Error(`Falha ao carregar ${label}`);
      return all;
    }
    const batch = await response.json();
    if (!Array.isArray(batch) || !batch.length) break;
    all.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return all;
}

async function rows(table, select, order, filters = []) {
  return fetchPaginated((limit, offset) => {
    const query = new URLSearchParams({
      select,
      status: "eq.publicado",
      order,
      limit: String(limit),
      offset: String(offset)
    });
    filters.forEach(([key, value]) => query.append(key, value));
    return `${SUPABASE_URL}/rest/v1/${table}?${query}`;
  }, { throwOnError: true, label: table });
}

async function melhoresRows() {
  return fetchPaginated((limit, offset) => {
    const query = new URLSearchParams({
      select: "id,ano,status,atualizado_em,imagem_capa_url,resultado_publicado_em",
      status: "in.(indicacoes_abertas,indicacoes_encerradas,votacao_aberta,votacao_encerrada,apuracao,resultado_publicado,arquivada)",
      order: "ano.desc",
      limit: String(limit),
      offset: String(offset)
    });
    return `${SUPABASE_URL}/rest/v1/melhores_edicoes?${query}`;
  });
}

async function melhoresCategoriasRows() {
  return fetchPaginated((limit, offset) => {
    const query = new URLSearchParams({
      select: "slug,atualizado_em,edicao_id,melhores_edicoes!inner(id,ano,status)",
      order: "ordem.asc",
      limit: String(limit),
      offset: String(offset)
    });
    query.append("melhores_edicoes.status", "in.(indicacoes_abertas,indicacoes_encerradas,votacao_aberta,votacao_encerrada,apuracao,resultado_publicado,arquivada)");
    return `${SUPABASE_URL}/rest/v1/melhores_categorias?${query}`;
  });
}

async function optionalRows(table, params) {
  return fetchPaginated((limit, offset) => {
    const query = new URLSearchParams({
      ...params,
      limit: String(limit),
      offset: String(offset)
    });
    return `${SUPABASE_URL}/rest/v1/${table}?${query}`;
  });
}

module.exports = async (req, res) => {
  const { awardPath, awardOrigin, winnerSlug } = await import("../assets/js/melhoresRoutes.mjs");
  try {
    const type = req.query.type === "news" ? "news" : "standard";
    const now = new Date();
    const publicationFilters = [["publicado_em", `lte.${now.toISOString()}`]];
    const noticias = await rows(
      "noticias",
      "slug,titulo,publicado_em,atualizado_em,imagem_url,seo_imagem,categoria_nome",
      "publicado_em.desc",
      type === "news"
        ? [...publicationFilters, ["publicado_em", `gte.${new Date(now.getTime() - TWO_DAYS_MS).toISOString()}`]]
        : publicationFilters
    );

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=86400");

    if (type === "news") {
      const urls = noticias.slice(0, 1000).map(noticia =>
        `<url><loc>${DOMAIN}/noticias/${xml(noticia.slug)}</loc><news:news><news:publication><news:name>Eu Amo Urânia</news:name><news:language>pt</news:language></news:publication><news:publication_date>${xml(noticia.publicado_em)}</news:publication_date><news:title>${xml(noticia.titulo)}</news:title></news:news></url>`
      ).join("");
      return res.status(200).send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${urls}</urlset>`
      );
    }

    const [guiaRaw, guiaCategorias, turismo, iniciativas, eventos, eventPrincipals, eventEditions, melhores, melhoresCategorias, melhoresVencedores] = await Promise.all([
      rows("guia_comercial", "slug,atualizado_em,imagem_url,categoria_id,categoria_nome", "atualizado_em.desc"),
      optionalRows("categorias", {
        select: "id,nome,slug,criado_em",
        tipo: "eq.guia",
        status: "eq.ativo",
        order: "ordem.asc,nome.asc"
      }),
      rows("turismo", "slug,atualizado_em,imagem_url", "atualizado_em.desc"),
      optionalRows("iniciativas_comunitarias", {
        select: "slug,atualizado_em,imagem_capa_url",
        status: "eq.publicado",
        exibir_na_listagem: "eq.true",
        order: "destaque.desc,atualizado_em.desc"
      }).catch(() => []),
      rows("eventos", "slug,atualizado_em", "atualizado_em.desc"),
      optionalRows("eventos_principais", {
        select: "id,slug,atualizado_em,imagem_capa_url",
        ativo: "eq.true",
        order: "atualizado_em.desc"
      }),
      optionalRows("eventos_edicoes", {
        select: "ano,atualizado_em,banner_url,cartaz_url,eventos_principais!inner(slug,ativo)",
        "eventos_principais.ativo": "eq.true",
        order: "ano.desc"
      }),
      melhoresRows(),
      melhoresCategoriasRows(),
      optionalRows("rpc/melhores_listar_resultados_publicos", {
        p_somente_vencedores: "true"
      }).catch(() => [])
    ]);
    const guia = guiaRaw.filter(item => item?.slug && !EXCLUDED_TEST_SLUGS.has(String(item.slug).trim().toLowerCase()));
    const statics = [
      { path: "/", priority: "1.0", changefreq: "daily" },
      { path: "/urania/", priority: "0.95", changefreq: "weekly" },
      { path: "/news/", priority: "0.9", changefreq: "daily" },
      { path: "/guia.html", priority: "0.85", changefreq: "weekly" },
      { path: "/turismo.html", priority: "0.85", changefreq: "weekly" },
      { path: "/iniciativas/", priority: "0.75", changefreq: "weekly" },
      { path: "/eventos/", priority: "0.8", changefreq: "weekly" },
      { path: awardPath(), priority: "0.8", changefreq: "weekly" },
      { path: "/app", priority: "0.75", changefreq: "monthly" },
      { path: "/app/parceiros", priority: "0.7", changefreq: "weekly" },
      { path: "/app/seja-parceiro", priority: "0.7", changefreq: "monthly" },
      { path: "/divulgue", priority: "0.7", changefreq: "monthly" },
      { path: "/links", priority: "0.6", changefreq: "monthly" },
      { path: "/colabore/", priority: "0.6", changefreq: "monthly" },
      { path: "/quem-somos.html", priority: "0.6", changefreq: "monthly" },
      { path: "/news/sobre-publicacoes/", priority: "0.5", changefreq: "yearly" },
      { path: "/news/politica-editorial/", priority: "0.5", changefreq: "yearly" },
      { path: "/news/correcoes-transparencia-contato/", priority: "0.5", changefreq: "yearly" }
    ];
    const categoriasNoticias = [...new Map(noticias
      .filter(item => item.categoria_nome && slugify(item.categoria_nome))
      .map(item => [slugify(item.categoria_nome), item])
    ).values()];
    const imageTag = item => {
      const image = item.seo_imagem || item.imagem_url;
      return image ? `<image:image><image:loc>${xml(new URL(image, `${DOMAIN}/`).href)}</image:loc></image:image>` : "";
    };
    const guiaCategoriasPublicas = [
      ...guiaCategorias
        .filter(item => item.slug && guia.some(empresa => empresa.categoria_id === item.id || slugify(empresa.categoria_nome) === item.slug))
        .map(item => ({
          slug: item.slug,
          lastmod: guia.filter(empresa => empresa.categoria_id === item.id || slugify(empresa.categoria_nome) === item.slug).map(empresa => empresa.atualizado_em).filter(Boolean).sort().at(-1) || item.criado_em
        })),
      ...[...new Map(guia
        .filter(item => item.categoria_nome && slugify(item.categoria_nome) && !guiaCategorias.some(categoria => categoria.slug === slugify(item.categoria_nome)))
        .map(item => [slugify(item.categoria_nome), { slug: slugify(item.categoria_nome), lastmod: item.atualizado_em }])
      ).values()]
    ];
    const edicoesComVencedores = new Set(melhoresVencedores.map(item => item.edicao_id));
    const melhoresUrls = melhores.flatMap(item => {
      const base = [{
        loc: `${awardOrigin}${awardPath("edition", { year: item.ano })}`,
        lastmod: item.atualizado_em,
        image: item.imagem_capa_url ? `<image:image><image:loc>${xml(new URL(item.imagem_capa_url, `${DOMAIN}/`).href)}</image:loc></image:image>` : ""
      }, {
        loc: `${awardOrigin}${awardPath("rules", { year: item.ano })}`,
        lastmod: item.atualizado_em
      }, {
        loc: `${awardOrigin}${awardPath("method", { year: item.ano })}`,
        lastmod: item.atualizado_em
      }];
      if (item.status === "votacao_aberta") {
        base.push({ loc: `${awardOrigin}${awardPath("voting", { year: item.ano })}`, lastmod: item.atualizado_em });
      }
      if (edicoesComVencedores.has(item.id)) {
        base.push({
          loc: `${awardOrigin}${awardPath("results", { year: item.ano })}`,
          lastmod: item.atualizado_em,
          image: item.imagem_capa_url ? `<image:image><image:loc>${xml(new URL(item.imagem_capa_url, `${DOMAIN}/`).href)}</image:loc></image:image>` : ""
        });
      }
      return base;
    });
    const melhoresVencedoresUrls = melhoresVencedores
      .filter(item => item.indicado_id && /^\d{4}$/.test(String(item.melhores_edicoes?.ano || "")))
      .map(item => ({
        loc: `${awardOrigin}${awardPath("winner", { year: item.melhores_edicoes.ano, id: winnerSlug(item) })}`,
        lastmod: item.publicado_em,
        image: item.melhores_indicados?.imagem_url ? `<image:image><image:loc>${xml(new URL(item.melhores_indicados.imagem_url, `${DOMAIN}/`).href)}</image:loc></image:image>` : ""
      }));
    const melhoresCategoriasPermanentes = [...new Map(melhoresCategorias
      .filter(item => item.slug)
      .map(item => [item.slug, {
        slug: item.slug,
        lastmod: melhoresCategorias
          .filter(categoria => categoria.slug === item.slug)
          .map(categoria => categoria.atualizado_em)
          .filter(Boolean)
          .sort()
          .at(-1)
      }])
    ).values()];
    const all = [
      ...statics.map(item => ({ loc: DOMAIN + item.path, priority: item.priority, changefreq: item.changefreq })),
      ...noticias.map(noticia => ({
        loc: `${DOMAIN}/noticias/${noticia.slug}`,
        lastmod: noticia.atualizado_em || noticia.publicado_em,
        image: imageTag(noticia)
      })),
      ...categoriasNoticias.map(item => ({
        loc: `${DOMAIN}/news/${slugify(item.categoria_nome)}/`,
        lastmod: item.publicado_em
      })),
      ...guia.map(item => ({
        loc: `${DOMAIN}/guia/${item.slug}`,
        lastmod: item.atualizado_em,
        image: imageTag(item)
      })),
      ...guiaCategoriasPublicas.map(item => ({
        loc: `${DOMAIN}/guia/categoria/${item.slug}`,
        lastmod: item.lastmod
      })),
      ...turismo.map(item => ({
        loc: `${DOMAIN}/turismo/${item.slug}`,
        lastmod: item.atualizado_em,
        image: imageTag(item)
      })),
      ...iniciativas.filter(item => item.slug).map(item => ({
        loc: `${DOMAIN}/iniciativas/${encodeURIComponent(item.slug)}`,
        lastmod: item.atualizado_em,
        image: item.imagem_capa_url ? `<image:image><image:loc>${xml(new URL(item.imagem_capa_url, `${DOMAIN}/`).href)}</image:loc></image:image>` : ""
      })),
      ...eventos.map(item => ({
        loc: `${DOMAIN}/eventos/agenda/${item.slug}`,
        lastmod: item.atualizado_em
      })),
      ...eventPrincipals.map(item => ({
        loc: `${DOMAIN}/eventos/${item.slug}`,
        lastmod: item.atualizado_em,
        image: item.imagem_capa_url ? `<image:image><image:loc>${xml(new URL(item.imagem_capa_url, `${DOMAIN}/`).href)}</image:loc></image:image>` : ""
      })),
      ...eventEditions.map(item => ({
        loc: `${DOMAIN}/eventos/${item.eventos_principais?.slug}/${item.ano}`,
        lastmod: item.atualizado_em,
        image: (item.banner_url || item.cartaz_url) ? `<image:image><image:loc>${xml(new URL(item.banner_url || item.cartaz_url, `${DOMAIN}/`).href)}</image:loc></image:image>` : ""
      })),
      ...melhoresCategorias.map(item => ({
        loc: `${awardOrigin}${awardPath("category", { year: item.melhores_edicoes?.ano, slug: item.slug })}`,
        lastmod: item.atualizado_em
      })),
      ...melhoresCategorias.filter(item => item.melhores_edicoes?.status === "votacao_aberta").map(item => ({
        loc: `${awardOrigin}${awardPath("voting", { year: item.melhores_edicoes.ano, slug: item.slug })}`,
        lastmod: item.atualizado_em
      })),
      ...melhoresCategoriasPermanentes.map(item => ({
        loc: `${awardOrigin}${awardPath("permanent", { slug: item.slug })}`,
        lastmod: item.lastmod
      })),
      ...melhoresUrls,
      ...(melhoresVencedoresUrls.length ? [{ loc: `${awardOrigin}${awardPath("hall")}`, lastmod: melhoresVencedores.map(item => item.publicado_em).filter(Boolean).sort().at(-1) }] : []),
      ...melhoresVencedoresUrls
    ];
    const urls = all.map(item => {
      const lastmod = formatIsoLastmod(item.lastmod);
      return `<url><loc>${xml(item.loc)}</loc>${lastmod ? `<lastmod>${xml(lastmod)}</lastmod>` : ""}${item.changefreq ? `<changefreq>${xml(item.changefreq)}</changefreq>` : ""}${item.priority ? `<priority>${xml(item.priority)}</priority>` : ""}${item.image || ""}</url>`;
    }).join("");
    return res.status(200).send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${urls}</urlset>`
    );
  } catch (error) {
    console.error("sitemaps:", error);
    return res.status(500).send("Sitemap indisponível");
  }
};
