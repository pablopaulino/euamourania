const { verifiedName } = require("../lib/viva-verified.js");
const { toPublicMediaPath, toPublicMediaAbsolute } = require("../lib/public-media.js");
const {
  ROBOTS_LARGE_IMAGE,
  resolveOfficialLogo,
  buildNewsMediaOrganization,
  normalizeAuthorDisplay,
  buildAuthorSchema,
  buildNewsTitle,
  buildHeadline,
  countWords,
  effectiveDateModified,
  normalizeGuideName,
  buildGuideTitle,
  mapGuideSchemaType,
  normalizeHttpUrl,
  normalizeSocialUrls,
  collectGalleryImages
} = require("../lib/seo-helpers.js");
const SUPABASE_URL = process.env.SUPABASE_URL || "https://omhcpbphvtihqwdkbsbf.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_m02B2sC8Ddh4fCtnvsGePg_TqwUanoM";
const { useSite2026Response } = require("../lib/site-2026-response.js");
const DEFAULT_DOMAIN = "https://euamourania.com.br";
const DEFAULT_LOGO = "/assets/1505%20-%20Urania%20-%20Logo%20Horizontal%20-%201.png";
const DEFAULT_FAVICON = "/favicon.ico";
const PUBLIC_DETAIL_FIELDS = {
  news: "id,slug,titulo,subtitulo,resumo,conteudo_html,imagem_url,seo_imagem,legenda_imagem,categoria_nome,autor,publicado_em,atualizado_em,seo_titulo,seo_descricao",
  guia: "verificado,id,slug,nome,descricao,imagem_url,galeria_urls,categoria_nome,recomendado,recomendado_editorial,endereco,horario,opening_hours,opening_hours_note,whatsapp,telefone,instagram,facebook,site,mapa_url,seo_titulo,seo_descricao",
  turismo: "id,slug,nome,descricao,conteudo_html,imagem_url,galeria_urls,categoria_id,categoria_nome,destaque,endereco,horario,opening_hours,opening_hours_note,whatsapp,instagram,facebook,site,mapa_url,seo_titulo,seo_descricao"
};
const publicDetail = (item, type) => Object.fromEntries(PUBLIC_DETAIL_FIELDS[type].split(",")
  .filter(key => Object.hasOwn(item, key)).map(key => [key, item[key]]));
const safeJson = value => JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e")
  .replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const esc = (value = "") => String(value).replace(/[&<>'"]/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "'": "&#39;",
  '"': "&quot;"
}[char]));

const plain = (value = "") => String(value).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const slugify = value => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9\s-]/g, "")
  .replace(/\s+/g, "-")
  .replace(/-+/g, "-");

const validDomain = value => {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) ? url.origin : DEFAULT_DOMAIN;
  } catch {
    return DEFAULT_DOMAIN;
  }
};

const absolute = (value, domain, fallback = DEFAULT_LOGO) => {
  try {
    return new URL(value || fallback, `${domain}/`).href;
  } catch {
    return new URL(fallback, `${domain}/`).href;
  }
};

const storageImage = (value, _options = {}, domain = DEFAULT_DOMAIN) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const abs = new URL(raw, `${domain}/`).href;
    return toPublicMediaAbsolute(abs, domain);
  } catch {
    return raw;
  }
};

const bodyStorageImage = (value, domain = DEFAULT_DOMAIN) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const mediaPath = toPublicMediaPath(raw, domain);
  if (mediaPath.startsWith("/media/")) return mediaPath;
  try {
    return new URL(raw, `${domain}/`).href;
  } catch {
    return raw;
  }
};

const imagePreloadTag = (rawUrl, fallbackHref) => {
  const href = bodyStorageImage(rawUrl || fallbackHref);
  return href ? `<link rel="preload" as="image" href="${esc(href)}" fetchpriority="high">` : "";
};

const formatDate = value => {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "America/Sao_Paulo"
    }).format(new Date(value));
  } catch {
    return "";
  }
};

let configCache = { value: null, expiresAt: 0 };
let guideCategoriesCache = { value: null, expiresAt: 0 };

async function getConfig() {
  if (configCache.value && Date.now() < configCache.expiresAt) return configCache.value;
  const keys = "nome_site,seo_publicador,seo_logo,dominio_principal,imagem_compartilhamento,imagem_padrao_noticia,imagem_padrao_guia,imagem_padrao_turismo,logo_principal,favicon";
  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/configuracoes_site?select=chave,valor&chave=in.(${keys})`,
      { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(3000) }
    );
    if (!response.ok) return {};
    const data = Object.fromEntries((await response.json()).map(item => [item.chave, item.valor]));
    if (Object.keys(data).length > 0) {
      configCache = { value: data, expiresAt: Date.now() + 300000 };
    }
    return data;
  } catch {
    return configCache.value || {};
  }
}

async function getGuideCategories() {
  if (guideCategoriesCache.value && Date.now() < guideCategoriesCache.expiresAt) return guideCategoriesCache.value;
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/categorias?tipo=eq.guia&status=eq.ativo&select=id,nome,slug,ordem&order=ordem.asc,nome.asc`,
    { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(3500) }
  );
  if (!response.ok) return null;
  const rows = await response.json().catch(() => []);
  if (Array.isArray(rows) && rows.length > 0) {
    guideCategoriesCache = { value: rows, expiresAt: Date.now() + 120000 };
  }
  return Array.isArray(rows) ? rows : [];
}

function renderHeader({ siteName, logo, current }) {
  const nav = [
    ["Início", "/index.html", "inicio"],
    ["Guia", "/guia.html", "guia"],
    ["Turismo", "/turismo.html", "turismo"],
    ["Notícias", "/news/", "noticias"],
    ["Quem somos", "/quem-somos.html", "quem-somos"]
  ].map(([label, href, key]) => `<li><a href="${href}"${current === key ? ' aria-current="page"' : ""}>${label}</a></li>`).join("");

  return `<header class="site-header"><div class="container header-content"><a class="brand" href="/index.html"><img src="${esc(logo)}" alt="${esc(siteName)}" width="190" height="56"></a><button class="menu-toggle" type="button" aria-expanded="false" aria-controls="menu-principal"><span class="menu-icon" aria-hidden="true"></span><span>Menu</span></button><nav class="main-nav" id="menu-principal" aria-label="Navegação principal"><ul>${nav}</ul></nav></div></header>`;
}

function renderFooter({ siteName, logo }) {
  return `<footer class="site-footer"><div class="container footer-grid"><div><img src="${esc(logo)}" alt="${esc(siteName)}" class="footer-logo" width="170" height="50"><p>Informação, turismo e comunidade.</p></div><nav><a href="/app">Baixar app</a><a href="/iniciativas/">Iniciativas</a><a href="/divulgue">Para empresas</a><a href="mailto:contato@euamourania.com.br">Contato</a><a href="/termos-de-servico.html">Termos</a><a href="/politica-de-privacidade.html">Privacidade</a></nav></div><div class="container footer-bottom"><p>&copy; <span id="year"></span> ${esc(siteName)}.</p></div></footer>`;
}

async function fetchAwardsForEntity(item, entityType = "guia") {
  if (!item?.id) return [];
  const { winnerSlug } = await import("../assets/js/melhoresRoutes.mjs");
  const publicStatuses = new Set(["indicacoes_abertas", "indicacoes_encerradas", "votacao_aberta", "votacao_encerrada", "apuracao", "resultado_publicado", "arquivada"]);
  const queryJson = async endpoint => {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
        headers: { apikey: SUPABASE_KEY },
        signal: AbortSignal.timeout(2500)
      });
      if (!response.ok) return null;
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return null;
    }
  };
  const isTourism = entityType === "turismo";
  const idFilter = isTourism ? `turismo_id=eq.${encodeURIComponent(item.id)}` : `guia_comercial_id=eq.${encodeURIComponent(item.id)}`;
  const rpcParam = isTourism ? `p_turismo_id=${encodeURIComponent(item.id)}` : `p_guia_comercial_id=${encodeURIComponent(item.id)}`;
  const [nominationsRaw, filteredWinners] = await Promise.all([
    queryJson(`melhores_indicados?select=id,edicao_id,categoria_id,nome,slug,melhores_edicoes(id,nome,ano,status),melhores_categorias(id,nome,slug)&${idFilter}&aprovado=eq.true`),
    queryJson(`rpc/melhores_listar_vencedores_por_entidade?${rpcParam}`)
  ]);
  const nominations = nominationsRaw || [];
  // Fallback para ambientes onde a nova RPC ainda não foi aplicada
  const winners = filteredWinners !== null
    ? filteredWinners
    : ((await queryJson("rpc/melhores_listar_resultados_publicos?p_somente_vencedores=true")) || [])
        .filter(row => isTourism
          ? (row?.melhores_indicados?.turismo_id === item.id || row?.melhores_indicados?.turismo?.id === item.id)
          : row?.melhores_indicados?.guia_comercial_id === item.id);

  const winnerByIndicado = new Map();
  for (const row of winners) {
    winnerByIndicado.set(`${row.edicao_id}:${row.categoria_id}`, row);
  }
  const seen = new Set();
  const awards = [];
  for (const row of winners) {
    const year = row?.melhores_edicoes?.ano;
    const catName = row?.melhores_categorias?.nome;
    const catSlug = row?.melhores_categorias?.slug || slugify(catName || "");
    if (!year || !catName) continue;
    const key = `${year}:${catSlug}`;
    seen.add(key);
    const wSlug = winnerSlug(row);
    awards.push({
      isWinner: true,
      year,
      editionName: row?.melhores_edicoes?.nome || `Melhores de Urânia ${year}`,
      categoryName: catName,
      categorySlug: catSlug,
      indicadoId: row.indicado_id || "",
      editionHref: `/melhores-de-urania/${encodeURIComponent(year)}/`,
      categoryHref: catSlug ? `/melhores-de-urania/${encodeURIComponent(year)}/categorias/${encodeURIComponent(catSlug)}/` : `/melhores-de-urania/${encodeURIComponent(year)}/`,
      winnerHref: wSlug ? `/melhores-de-urania/${encodeURIComponent(year)}/vencedores/${encodeURIComponent(wSlug)}/` : ""
    });
  }
  for (const nom of nominations) {
    const edition = nom?.melhores_edicoes;
    const category = nom?.melhores_categorias;
    if (!edition?.ano || !publicStatuses.has(edition.status) || !category?.nome) continue;
    const catSlug = category.slug || slugify(category.nome);
    const key = `${edition.ano}:${catSlug}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const winMatch = winnerByIndicado.get(`${nom.edicao_id}:${nom.categoria_id}`);
    const wSlug = winMatch ? winnerSlug(winMatch) : "";
    awards.push({
      isWinner: Boolean(winMatch),
      year: edition.ano,
      editionName: edition.nome || `Melhores de Urânia ${edition.ano}`,
      categoryName: category.nome,
      categorySlug: catSlug,
      indicadoId: nom.id || "",
      editionHref: `/melhores-de-urania/${encodeURIComponent(edition.ano)}/`,
      categoryHref: catSlug ? `/melhores-de-urania/${encodeURIComponent(edition.ano)}/categorias/${encodeURIComponent(catSlug)}/` : `/melhores-de-urania/${encodeURIComponent(edition.ano)}/`,
      winnerHref: wSlug ? `/melhores-de-urania/${encodeURIComponent(edition.ano)}/vencedores/${encodeURIComponent(wSlug)}/` : ""
    });
  }
  return awards.sort((a, b) => Number(b.year) - Number(a.year));
}

const fetchAwardsForGuide = item => fetchAwardsForEntity(item, "guia");
const fetchAwardsForTourism = item => fetchAwardsForEntity(item, "turismo");

function guideOpeningHoursSpec(raw) {
  let data = raw;
  if (typeof data === "string") {
    try { data = JSON.parse(data); } catch { return []; }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const days = {
    mon: "Monday",
    tue: "Tuesday",
    wed: "Wednesday",
    thu: "Thursday",
    fri: "Friday",
    sat: "Saturday",
    sun: "Sunday"
  };
  const specs = [];
  for (const [key, dayOfWeek] of Object.entries(days)) {
    const entry = data[key];
    if (!entry || typeof entry !== "object" || entry.closed === true || entry.isClosed === true) continue;
    if (entry.twenty_four_hours || entry.open_24h || entry.is_24h || entry.all_day) {
      specs.push({ "@type": "OpeningHoursSpecification", dayOfWeek, opens: "00:00", closes: "23:59" });
      continue;
    }
    const periods = (Array.isArray(entry.periods) ? entry.periods : Array.isArray(entry.shifts) ? entry.shifts : [entry])
      .map(period => [String(period?.open || ""), String(period?.close || "")])
      .filter(([open, close]) => /^\d{2}:\d{2}$/.test(open) && /^\d{2}:\d{2}$/.test(close));
    for (const [opens, closes] of periods) {
      specs.push({ "@type": "OpeningHoursSpecification", dayOfWeek, opens, closes });
    }
  }
  return specs;
}

async function renderGuia(req, res, slug) {
  const [response, config] = await Promise.all([
    fetch(
      `${SUPABASE_URL}/rest/v1/guia_comercial?slug=eq.${encodeURIComponent(slug)}&status=eq.publicado&select=${PUBLIC_DETAIL_FIELDS.guia}&limit=1`,
      { headers: { apikey: SUPABASE_KEY } }
    ),
    getConfig()
  ]);

  const rows = await response.json().catch(() => []);
  const item = rows?.[0];
  if (!response.ok || !item) return res.status(404).send("Empresa não encontrada");
  const awards = await fetchAwardsForGuide(item);
  const initialGuideAwards = safeJson(awards);

  const domain = validDomain(config.dominio_principal || DEFAULT_DOMAIN);
  const siteName = config.nome_site || "Eu Amo Urânia";
  const logoObj = resolveOfficialLogo(config, domain);
  const logo = logoObj.url;
  const favicon = absolute(DEFAULT_FAVICON, domain);
  const itemName = normalizeGuideName(item.nome);
  const canonical = `${domain}/guia/${encodeURIComponent(item.slug)}`;
  const description = (item.seo_descricao || item.descricao || `${itemName} no Guia Comercial de Urânia - SP.`).slice(0, 160);
  const rawGuideImage = absolute(item.imagem_url || config.imagem_padrao_guia || config.imagem_compartilhamento, domain);
  const image = storageImage(rawGuideImage, {}, domain);
  const guideCardImage = bodyStorageImage(rawGuideImage, domain);
  const title = buildGuideTitle({ ...item, nome: itemName }, siteName);
  const categorySlug = item.categoria_nome ? slugify(item.categoria_nome) : "";
  const openingHoursSpecification = guideOpeningHoursSpec(item.opening_hours);
  const schemaType = mapGuideSchemaType({ ...item, nome: itemName });
  const sameAs = normalizeSocialUrls(item);
  const hasMap = normalizeHttpUrl(item.mapa_url) || undefined;
  const galleryImages = collectGalleryImages(item, image, domain, src => storageImage(src, {}, domain));
  const awardLabels = awards
    .filter(entry => entry?.isWinner)
    .map(entry => `${entry.editionName} — Vencedor em ${entry.categoryName}`);
  const breadcrumbItems = [
    { "@type": "ListItem", position: 1, name: "Início", item: `${domain}/` },
    { "@type": "ListItem", position: 2, name: "Guia", item: `${domain}/guia.html` }
  ];
  if (categorySlug) {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 3,
      name: item.categoria_nome,
      item: `${domain}/guia/categoria/${encodeURIComponent(categorySlug)}`
    });
  }
  breadcrumbItems.push({
    "@type": "ListItem",
    position: breadcrumbItems.length + 1,
    name: itemName,
    item: canonical
  });
  const structured = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": schemaType,
        "@id": `${canonical}#localbusiness`,
        name: itemName,
        description,
        image: galleryImages.length > 1 ? galleryImages : image,
        url: canonical,
        telephone: item.whatsapp || item.telefone || undefined,
        address: {
          "@type": "PostalAddress",
          ...(item.endereco ? { streetAddress: item.endereco } : {}),
          addressLocality: "Urânia",
          addressRegion: "SP",
          postalCode: "15760-000",
          addressCountry: "BR"
        },
        ...(hasMap ? { hasMap } : {}),
        ...(openingHoursSpecification.length ? { openingHoursSpecification } : {}),
        ...(awardLabels.length ? { award: awardLabels } : {}),
        ...(sameAs ? { sameAs } : {}),
        areaServed: {
          "@type": "City",
          "@id": `${domain}/urania/#place`,
          name: "Urânia"
        },
        inLanguage: "pt-BR"
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: breadcrumbItems
      }
    ]
  }).replace(/</g, "\\u003c");
  const initialGuide = safeJson(publicDetail({ ...item, nome: itemName }, "guia"));
  const categoryBadge = item.categoria_nome ? `<a href="/guia/categoria/${esc(slugify(item.categoria_nome))}">${esc(item.categoria_nome)}</a>` : "<span>Comércio local</span>";
  const serverContent = `<article class="guide-business" data-guide-id="${esc(item.id)}"><a class="guide-business-back" href="/guia.html"><span aria-hidden="true">←</span> Voltar ao Guia</a><section class="guide-business-hero"><div class="guide-business-media"><img src="${esc(guideCardImage)}" alt="${esc(itemName)}" width="850" height="700" decoding="async" fetchpriority="high"></div><div class="guide-business-intro"><div class="guide-business-badges">${categoryBadge}${item.recomendado ? "<strong>★ Recomendado</strong>" : ""}</div><p class="eyebrow">Guia comercial de Urânia</p><h1>${verifiedName(esc(itemName), item.verificado)}</h1><p class="guide-business-summary">${esc(item.descricao || description)}</p></div></section></article>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=86400");
  const guidePreload = item.imagem_url
    ? imagePreloadTag(rawGuideImage, guideCardImage, [480, 850], "(max-width: 760px) calc(100vw - 32px), 850px", { width: 850, height: 700, quality: 80 })
    : "";
  return res.status(200).send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${ROBOTS_LARGE_IMAGE}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="business.business"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="${esc(siteName)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:secure_url" content="${esc(image)}"><meta property="og:image:alt" content="${esc(itemName)}"><meta property="og:url" content="${esc(canonical)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(image)}"><meta name="twitter:image:alt" content="${esc(itemName)}"><meta name="theme-color" content="#fbfaf8"><script id="guide-structured-data" type="application/ld+json">${structured}</script><script id="initial-guide-data" type="application/json">${initialGuide}</script><script id="initial-guide-awards-data" type="application/json">${initialGuideAwards}</script><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/inner-pages.css"><link rel="stylesheet" href="/assets/css/turismo-details-page.css"><link rel="stylesheet" href="/assets/css/guia-details-page.css"><link rel="stylesheet" href="/assets/css/viva-verified.css"><link rel="icon" href="${esc(favicon)}" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">${guidePreload}<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'"></head><body class="inner-page tourism-detail-page guide-detail-page"><a class="skip-link" href="#guia-details">Pular para o conteúdo</a>${renderHeader({ siteName, logo, current: "guia" })}<main id="guia-details" class="tourism-detail-main" aria-live="polite">${serverContent}</main>${renderFooter({ siteName, logo })}<script src="/script.js"></script><script type="module" src="/assets/js/pages/guia-details-page.js"></script></body></html>`);
}

const GUIDE_CATEGORY_SELECT = "id,nome,slug,categoria_id,categoria_nome,descricao,imagem_url,whatsapp,endereco,horario,recomendado,atualizado_em,verificado";

async function fetchGuideByCategoryId(categoryId) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/guia_comercial?status=eq.publicado&categoria_id=eq.${encodeURIComponent(categoryId)}&select=${GUIDE_CATEGORY_SELECT}&order=recomendado.desc,nome.asc&limit=500`,
    { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(4500) }
  );
  if (!response.ok) return null;
  const rows = await response.json().catch(() => []);
  return Array.isArray(rows) ? rows : [];
}

async function fetchAllGuidePublished() {
  const rows = [];
  for (let offset = 0; offset < 5000; offset += 1000) {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/guia_comercial?status=eq.publicado&select=${GUIDE_CATEGORY_SELECT}&order=recomendado.desc,nome.asc&limit=1000&offset=${offset}`,
      { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(5000) }
    );
    if (!response.ok) return offset === 0 ? null : rows;
    const chunk = await response.json().catch(() => []);
    if (!Array.isArray(chunk)) break;
    rows.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return rows;
}

async function renderGuiaCategoria(req, res, slug) {
  const [{ guideAwardMeta }, { cardImage }, categories, config] = await Promise.all([
    import("../assets/js/guideAwardMeta.mjs"),
    import("../assets/card-images/card-image.mjs"),
    getGuideCategories(),
    getConfig()
  ]);
  if (!Array.isArray(categories)) return res.status(404).send("Categoria não encontrada");

  let category = categories.find(item => item.slug === slug)
    || categories.find(item => slugify(item.nome) === slug);
  let guide;
  if (category?.id) {
    guide = await fetchGuideByCategoryId(category.id);
    if (Array.isArray(guide) && !guide.length) {
      guide = await fetchAllGuidePublished();
    }
  } else {
    guide = await fetchAllGuidePublished();
    if (Array.isArray(guide)) {
      const matchedName = guide.find(item => slugify(item.categoria_nome) === slug)?.categoria_nome;
      if (matchedName) category = { nome: matchedName, slug };
    }
  }
  if (!category || !Array.isArray(guide)) return res.status(404).send("Categoria não encontrada");

  const categoryName = category.nome;
  const items = guide.filter(item =>
    String(item.slug || "").trim().toLowerCase() !== "eu-amo-urania-teste" && (
      (category.id && item.categoria_id === category.id)
      || slugify(item.categoria_nome) === slugify(categoryName)
      || slugify(item.categoria_nome) === slug
    )
  );
  if (!items.length) return res.status(404).send("Categoria sem empresas publicadas");

  const domain = validDomain(config.dominio_principal || DEFAULT_DOMAIN);
  const siteName = config.nome_site || "Eu Amo Urânia";
  const headerLogo = "/assets/logo-eu-amo-urania-horizontal.webp";
  const favicon = absolute(DEFAULT_FAVICON, domain);
  const canonical = `${domain}/guia/categoria/${encodeURIComponent(slug)}`;
  const title = `${categoryName} em Urânia - SP: Empresas e Contatos | Guia Eu Amo Urânia`;
  const topNames = items.slice(0, 3).map(item => normalizeGuideName(item.nome)).filter(Boolean).join(", ");
  const description = `${items.length} opções de ${categoryName.toLowerCase()} em Urânia - SP${topNames ? ` (${topNames} e mais)` : ""}. Veja WhatsApp, endereços e horários no Guia Eu Amo Urânia.`.slice(0, 160);
  const heroIntro = `Confira ${items.length} ${items.length === 1 ? "estabelecimento publicado" : "estabelecimentos publicados"} em ${categoryName} na cidade de Urânia - SP, com endereço, horários e contato direto pelo WhatsApp.`;
  const image = storageImage(absolute(items.find(item => item.imagem_url)?.imagem_url || config.imagem_padrao_guia || config.imagem_compartilhamento, domain), {}, domain);
  const updatedAt = items.map(item => item.atualizado_em).filter(Boolean).sort().at(-1);
  const categoryLinks = categories
    .filter(item => item.slug)
    .map(item => `<a href="/guia/categoria/${esc(item.slug)}"${item.slug === slug ? ' aria-current="page"' : ""}>${esc(item.nome)}</a>`)
    .join("");
  const card = (item, index) => {
    const cleanName = normalizeGuideName(item.nome);
    const itemUrl = `/guia/${encodeURIComponent(item.slug || item.id)}`;
    const resolvedImage = item.imagem_url ? cardImage(item.imagem_url) : "";
    const itemImage = resolvedImage ? (resolvedImage.startsWith("/") ? resolvedImage : bodyStorageImage(resolvedImage, domain)) : "";
    const imgPriority = index === 0 ? 'fetchpriority="high"' : index === 1 ? "" : 'loading="lazy"';
    return `<article class="guide-category-card" data-guide-id="${esc(item.id)}">
      <a class="guide-category-media" href="${esc(itemUrl)}" aria-label="Ver detalhes de ${esc(cleanName)}">
        ${itemImage ? `<img src="${esc(itemImage)}" alt="${esc(cleanName)}" width="640" height="360" ${imgPriority} decoding="async">` : `<div class="guide-category-placeholder">${esc(siteName)}</div>`}
        ${item.recomendado ? '<span class="guide-category-badge">Recomendado</span>' : ""}
      </a>
      <div class="guide-category-card-body">
        ${guideAwardMeta(item, `<p class="guide-category-label">${esc(item.categoria_nome || categoryName)}</p>`)}
        <h2><a href="${esc(itemUrl)}">${verifiedName(esc(cleanName), item.verificado)}</a></h2>
        ${item.descricao ? `<p>${esc(item.descricao)}</p>` : ""}
        <div class="guide-category-facts">
          ${item.endereco ? `<span>${esc(item.endereco)}</span>` : ""}
          ${item.horario ? `<span>${esc(item.horario)}</span>` : ""}
        </div>
        <div class="guide-category-actions">
          <a class="guide-category-primary" href="${esc(itemUrl)}">Ver detalhes</a>
          ${item.whatsapp ? `<a class="guide-category-secondary" href="https://wa.me/${String(item.whatsapp).replace(/\D/g, "")}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        </div>
      </div>
    </article>`;
  };
  const structured = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: title,
        description,
        isPartOf: { "@id": `${domain}/#website` },
        about: { "@type": "Thing", name: `${categoryName} em Urânia` },
        primaryImageOfPage: { "@type": "ImageObject", url: image },
        inLanguage: "pt-BR"
      },
      {
        "@type": "ItemList",
        "@id": `${canonical}#itemlist`,
        name: `${categoryName} em Urânia`,
        numberOfItems: items.length,
        itemListElement: items.slice(0, 30).map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `${domain}/guia/${item.slug || item.id}`,
          name: normalizeGuideName(item.nome)
        }))
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: `${domain}/` },
          { "@type": "ListItem", position: 2, name: "Guia", item: `${domain}/guia.html` },
          { "@type": "ListItem", position: 3, name: categoryName, item: canonical }
        ]
      }
    ]
  }).replace(/</g, "\\u003c");
  const site2026Header = `<header class="site-header"><a class="brand" href="/" aria-label="Eu Amo Urânia — início"><img src="${headerLogo}" alt="${esc(siteName)}" width="188" height="55" decoding="async"></a><nav class="main-nav" id="menu-principal" aria-label="Navegação principal"><a href="/">Início</a><a href="/news/">Notícias</a><a href="/guia.html" aria-current="page">Guia</a><a href="/turismo.html">Turismo</a><a href="/eventos/">Agenda</a><a href="/urania/">Urânia</a><a href="/melhores-de-urania/">Melhores</a><a class="sr-only" href="/quem-somos.html">Quem somos</a></nav><form class="header-search-form" action="/buscar.html" method="get" role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.8"></circle><path d="m16 16 4.2 4.2"></path></svg><label class="sr-only" for="header-search-input">Buscar no Eu Amo Urânia</label><input id="header-search-input" name="q" type="search" placeholder="O que você procura em Urânia?" autocomplete="off" minlength="2" required><button class="header-search-submit" type="submit">Buscar</button><button class="header-search-close" type="button" aria-label="Fechar busca">×</button></form><div class="header-actions"><button class="search-trigger" type="button" aria-label="Pesquisar no Eu Amo Urânia" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.8"></circle><path d="m16 16 4.2 4.2"></path></svg><span>Buscar</span></button><a class="app-shortcut" data-app-download href="/app"><img src="/assets/viva-origem-colorido.svg" alt="" width="22" height="22"><span>Viva Urânia</span></a><button class="menu-toggle" type="button" aria-expanded="false" aria-controls="menu-principal"><i></i><i></i><span class="sr-only">Abrir menu</span></button></div></header>`;
  const site2026Footer = `<footer class="site-footer"><div class="container footer-main"><div class="footer-brand"><img src="${headerLogo}" alt="${esc(siteName)}" width="380" height="83" loading="lazy" decoding="async"><p>Feito em Urânia, para Urânia.</p></div><nav class="footer-links" aria-label="Navegação do rodapé"><a href="/news/">Notícias</a><a href="/guia.html">Guia</a><a href="/turismo.html">Turismo</a><a href="/eventos/">Agenda</a><a href="/melhores-de-urania/">Melhores</a><a href="/quem-somos.html">Quem somos</a><a href="/divulgue">Publicidade</a><a href="/app">Viva Urânia</a></nav></div><div class="container footer-bottom"><span>© 2024–<b id="year">${new Date().getFullYear()}</b> ${esc(siteName)}.</span><nav aria-label="Informações legais"><a href="/termos-de-servico.html">Termos de serviço</a><a href="/politica-de-privacidade.html">Privacidade</a></nav></div></footer>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=86400");
  return res.status(200).send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${ROBOTS_LARGE_IMAGE}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="${esc(siteName)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:secure_url" content="${esc(image)}"><meta property="og:image:alt" content="${esc(categoryName)} em Urânia"><meta property="og:url" content="${esc(canonical)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(image)}"><meta name="twitter:image:alt" content="${esc(categoryName)} em Urânia"><meta name="theme-color" content="#fbfaf8"><script type="application/ld+json">${structured}</script><link rel="stylesheet" href="/preview/home/home-preview.css"><link rel="stylesheet" href="/assets/css/guide-category-2026.css"><link rel="stylesheet" href="/assets/css/guide-recognition.css" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="/assets/css/guide-recognition.css"></noscript><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'"><noscript><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"></noscript><link rel="icon" href="${esc(favicon)}" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"></head><body class="inner-page site-2026 guide-category-page"><a class="skip-link" href="#conteudo">Pular para o conteúdo</a>${site2026Header}<main id="conteudo"><section class="guide-category-hero"><div class="container guide-category-hero-grid"><div><nav class="guide-category-breadcrumb" aria-label="Caminho"><a href="/">Início</a><span>/</span><a href="/guia.html">Guia</a><span>/</span><strong>${esc(categoryName)}</strong></nav><p class="eyebrow">Guia comercial por categoria</p><h1>${esc(categoryName)} em Urânia</h1><p>${esc(heroIntro)}</p><div class="guide-category-stats"><span><strong>${items.length}</strong> ${items.length === 1 ? "empresa encontrada" : "empresas encontradas"}</span>${updatedAt ? `<span>Atualizado em ${esc(formatDate(updatedAt))}</span>` : ""}</div></div><aside class="guide-category-card-mini"><span>Compre local</span><strong>Encontre empresas de Urânia em poucos cliques.</strong><a href="/guia.html">Ver Guia completo</a></aside></div></section><section class="guide-category-nav"><div class="container"><a href="/guia.html">Todas</a>${categoryLinks}</div></section><section class="guide-category-content"><div class="container guide-category-content-head"><div><p class="eyebrow">Empresas publicadas</p><h2>${esc(categoryName)}</h2></div><form class="guide-category-search" role="search"><label class="sr-only" for="guide-category-search">Buscar nesta categoria</label><input id="guide-category-search" type="search" placeholder="Buscar em ${esc(categoryName)}..." autocomplete="off"></form></div><div class="container guide-category-grid" id="guide-category-grid">${items.map(card).join("")}</div><p class="container guide-category-empty" id="guide-category-empty" hidden>Nenhuma empresa encontrada com esse termo.</p></section><section class="container guide-category-cta"><div><p class="eyebrow">Faltou alguma empresa?</p><h2>Ajude o Guia a ficar mais completo</h2><p>Se você conhece um comércio ou serviço de Urânia que deveria aparecer aqui, fale com a equipe do Eu Amo Urânia.</p></div><a class="button button-primary" href="/cadastrar-empresa.html">Cadastrar empresa</a></section></main>${site2026Footer}<script type="module" src="/assets/js/pages/guia-categoria-page.js"></script><script type="module" src="/assets/js/pages/production-links.js"></script></body></html>`);
}

async function renderTurismo(req, res, slug) {
  const [response, config] = await Promise.all([
    fetch(
      `${SUPABASE_URL}/rest/v1/turismo?slug=eq.${encodeURIComponent(slug)}&status=eq.publicado&select=${PUBLIC_DETAIL_FIELDS.turismo}&limit=1`,
      { headers: { apikey: SUPABASE_KEY } }
    ),
    getConfig()
  ]);

  const rows = await response.json().catch(() => []);
  const item = rows?.[0];
  if (!response.ok || !item) return res.status(404).send("Ponto turístico não encontrado");
  const awards = await fetchAwardsForTourism(item);
  const initialTourismAwards = safeJson(awards);

  const domain = validDomain(config.dominio_principal || DEFAULT_DOMAIN);
  const siteName = config.nome_site || "Eu Amo Urânia";
  const publisherOrg = buildNewsMediaOrganization(config, domain);
  const logo = publisherOrg.logo.url;
  const favicon = absolute(DEFAULT_FAVICON, domain);
  const canonical = `${domain}/turismo/${encodeURIComponent(item.slug)}`;
  const articleText = plain(item.conteudo_html) || item.descricao || "";
  const description = (item.seo_descricao || item.descricao || articleText || `${item.nome} em Urânia.`).slice(0, 160);
  const rawTourismImage = absolute(item.imagem_url || config.imagem_padrao_turismo || config.imagem_compartilhamento, domain);
  const image = storageImage(rawTourismImage, {}, domain);
  const tourismCardImage = bodyStorageImage(rawTourismImage, domain);
  const title = buildNewsTitle(item.seo_titulo, `${item.nome} — Turismo em Urânia`, siteName);
  const tourismHoursSpec = guideOpeningHoursSpec(item.opening_hours);
  const tourismSameAs = normalizeSocialUrls(item);
  const tourismHasMap = normalizeHttpUrl(item.mapa_url) || undefined;
  const tourismGallery = collectGalleryImages(item, image, domain, src => storageImage(src, {}, domain));
  const tourismAwards = awards
    .filter(entry => entry?.isWinner)
    .map(entry => `${entry.editionName} — Vencedor em ${entry.categoryName}`);
  const structured = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TouristAttraction",
        "@id": `${canonical}#touristattraction`,
        name: item.nome,
        description,
        image: tourismGallery.length > 1 ? tourismGallery : image,
        url: canonical,
        address: {
          "@type": "PostalAddress",
          ...(item.endereco ? { streetAddress: item.endereco } : {}),
          addressLocality: "Urânia",
          addressRegion: "SP",
          postalCode: "15760-000",
          addressCountry: "BR"
        },
        ...(tourismHoursSpec.length
          ? { openingHoursSpecification: tourismHoursSpec }
          : item.horario ? { openingHours: item.horario } : {}),
        ...(tourismHasMap ? { hasMap: tourismHasMap } : {}),
        ...(tourismAwards.length ? { award: tourismAwards } : {}),
        ...(tourismSameAs ? { sameAs: tourismSameAs } : {}),
        telephone: item.whatsapp || undefined,
        touristType: "Visitantes de Urânia e região",
        isAccessibleForFree: true,
        inLanguage: "pt-BR"
      },
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        name: item.nome,
        description,
        url: canonical,
        primaryImageOfPage: { "@type": "ImageObject", url: image, width: 1200 },
        about: { "@id": `${canonical}#touristattraction` },
        publisher: publisherOrg,
        inLanguage: "pt-BR"
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: `${domain}/` },
          { "@type": "ListItem", position: 2, name: "Turismo", item: `${domain}/turismo.html` },
          { "@type": "ListItem", position: 3, name: item.nome, item: canonical }
        ]
      }
    ]
  }).replace(/</g, "\\u003c");
  const initialTourism = safeJson(publicDetail(item, "turismo"));
  const serverContent = `<article class="tourism-detail" data-tourism-id="${esc(item.id)}" data-server-rendered="true"><a class="tourism-detail-back" href="/turismo.html"><span aria-hidden="true">←</span> Voltar aos lugares</a><section class="tourism-detail-hero"><figure><img src="${esc(tourismCardImage)}" alt="${esc(item.nome)}" width="960" height="760" decoding="async" fetchpriority="high"></figure><header class="tourism-detail-header"><p class="eyebrow">Experiência em Urânia</p><h1>${esc(item.nome)}</h1>${description ? `<p class="tourism-detail-summary">${esc(description)}</p>` : ""}<span class="tourism-detail-label">Turismo local</span></header></section><div class="tourism-detail-layout"><section class="tourism-detail-copy" aria-labelledby="tourism-about-title"><p class="eyebrow">Sobre a experiência</p><h2 id="tourism-about-title">Conheça este lugar</h2><div class="article-copy">${articleText ? `<p>${esc(articleText)}</p>` : ""}</div></section><aside class="tourism-planner" aria-labelledby="tourism-planner-title"><p class="eyebrow">Informações úteis</p><h2 id="tourism-planner-title">Planeje sua visita</h2><div class="tourism-detail-facts">${item.endereco ? `<div><p><small>Endereço</small>${esc(item.endereco)}</p></div>` : ""}${item.horario ? `<div><p><small>Horário</small>${esc(item.horario)}</p></div>` : ""}</div></aside></div></article>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=86400");
  const tourismPreload = imagePreloadTag(rawTourismImage, tourismCardImage, [540, 960], "(max-width: 760px) calc(100vw - 32px), 960px", { width: 960, height: 760, quality: 80 });
  return res.status(200).send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${ROBOTS_LARGE_IMAGE}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="place"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="${esc(siteName)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:secure_url" content="${esc(image)}"><meta property="og:image:alt" content="${esc(item.nome)}"><meta property="og:url" content="${esc(canonical)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(image)}"><meta name="twitter:image:alt" content="${esc(item.nome)}"><meta name="theme-color" content="#fbfaf8"><script id="tourism-structured-data" type="application/ld+json">${structured}</script><script id="initial-tourism-data" type="application/json">${initialTourism}</script><script id="initial-tourism-awards-data" type="application/json">${initialTourismAwards}</script><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/inner-pages.css"><link rel="stylesheet" href="/assets/css/turismo-details-page.css"><link rel="icon" href="${esc(favicon)}" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">${tourismPreload}<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'"></head><body class="inner-page tourism-detail-page"><a class="skip-link" href="#turismo-details">Pular para o conteúdo</a>${renderHeader({ siteName, logo, current: "turismo" })}<main id="turismo-details" class="tourism-detail-main" aria-live="polite">${serverContent}</main>${renderFooter({ siteName, logo })}<script src="/script.js"></script><script type="module" src="/assets/js/pages/turismo-details-page.js"></script></body></html>`);
}

async function fetchRelatedNews(noticia, now, prefetched = null) {
  const fields = "titulo,slug,resumo,imagem_url,categoria_nome,publicado_em";
  const slugFilter = `slug=neq.${encodeURIComponent(noticia.slug)}`;
  const common = `select=${fields}&status=eq.publicado&publicado_em=lte.${now}&${slugFilter}`;
  const query = async params => {
    try {
      const response = await fetch(`${SUPABASE_URL}/rest/v1/noticias?${params}`, {
        headers: { apikey: SUPABASE_KEY },
        signal: AbortSignal.timeout(2500)
      });
      if (!response.ok) return [];
      const rows = await response.json();
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  };
  const [byCategory, latest, popularRaw] = await Promise.all([
    noticia.categoria_nome
      ? query(`${common}&categoria_nome=eq.${encodeURIComponent(noticia.categoria_nome)}&order=publicado_em.desc&limit=4`)
      : Promise.resolve([]),
    prefetched?.latest || query(`${common}&order=publicado_em.desc&limit=8`),
    prefetched?.popular || query(`${common}&order=visualizacoes.desc,publicado_em.desc&limit=5`)
  ]);
  const related = [];
  const used = new Set([noticia.slug]);
  for (const entry of [...byCategory, ...latest]) {
    if (related.length >= 4) break;
    if (!entry?.slug || used.has(entry.slug)) continue;
    used.add(entry.slug);
    related.push(entry);
  }
  const popular = popularRaw.filter(entry => entry?.slug && entry.slug !== noticia.slug).slice(0, 5);
  return { related, popular };
}

async function renderNoticia(req, res, slug) {
  const now = encodeURIComponent(new Date().toISOString());
  const relFields = "titulo,slug,resumo,imagem_url,categoria_nome,publicado_em";
  const relCommon = `select=${relFields}&status=eq.publicado&publicado_em=lte.${now}&slug=neq.${encodeURIComponent(slug)}`;
  const prefetchRel = params => fetch(`${SUPABASE_URL}/rest/v1/noticias?${params}`, {
    headers: { apikey: SUPABASE_KEY },
    signal: AbortSignal.timeout(2500)
  }).then(r => (r.ok ? r.json() : [])).then(rows => (Array.isArray(rows) ? rows : [])).catch(() => []);
  const latestPromise = prefetchRel(`${relCommon}&order=publicado_em.desc&limit=8`);
  const popularPromise = prefetchRel(`${relCommon}&order=visualizacoes.desc,publicado_em.desc&limit=5`);

  const [response, config] = await Promise.all([
    fetch(
      `${SUPABASE_URL}/rest/v1/noticias?slug=eq.${encodeURIComponent(slug)}&status=eq.publicado&publicado_em=lte.${now}&select=${PUBLIC_DETAIL_FIELDS.news}&limit=1`,
      { headers: { apikey: SUPABASE_KEY } }
    ),
    getConfig()
  ]);
  const rows = await response.json();
  const noticia = rows?.[0];
  if (!response.ok || !noticia) return res.status(404).send("Notícia não encontrada");

  const relatedNews = await fetchRelatedNews(noticia, now, { latest: latestPromise, popular: popularPromise });
  const initialRelated = safeJson(relatedNews);

  const domain = validDomain(config.dominio_principal || DEFAULT_DOMAIN);
  const siteName = config.nome_site || "Eu Amo Urânia";
  const publisherOrg = buildNewsMediaOrganization(config, domain);
  const logo = publisherOrg.logo.url;
  const favicon = absolute(DEFAULT_FAVICON, domain);
  const canonical = `${domain}/noticias/${encodeURIComponent(noticia.slug)}`;
  const articleText = plain(noticia.conteudo_html) || noticia.resumo || "";
  const description = (noticia.seo_descricao || noticia.resumo || articleText).slice(0, 160);
  const rawImage = noticia.seo_imagem?.trim()
    || noticia.imagem_url?.trim()
    || config.imagem_compartilhamento?.trim()
    || config.imagem_padrao_noticia?.trim()
    || "";
  const image = storageImage(absolute(rawImage || logo, domain), {}, domain).replace(/^http:/i, "https:");
  const title = buildNewsTitle(noticia.seo_titulo, noticia.titulo, siteName);
  const headline = buildHeadline(noticia.titulo);
  const authorDisplay = normalizeAuthorDisplay(noticia.autor);
  const authorSchema = buildAuthorSchema(noticia.autor, domain);
  const dateModified = effectiveDateModified(noticia.publicado_em, noticia.atualizado_em);
  const wordCount = countWords(articleText);
  const categorySlug = noticia.categoria_nome ? slugify(noticia.categoria_nome) : "";
  const newsBreadcrumbs = [
    { "@type": "ListItem", position: 1, name: "Início", item: `${domain}/` },
    { "@type": "ListItem", position: 2, name: "Notícias", item: `${domain}/news/` }
  ];
  if (categorySlug) {
    newsBreadcrumbs.push({
      "@type": "ListItem",
      position: 3,
      name: noticia.categoria_nome,
      item: `${domain}/news/${encodeURIComponent(categorySlug)}/`
    });
  }
  newsBreadcrumbs.push({
    "@type": "ListItem",
    position: newsBreadcrumbs.length + 1,
    name: noticia.titulo,
    item: canonical
  });
  const structured = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsArticle",
        "@id": `${canonical}#newsarticle`,
        headline,
        description,
        image: [{ "@type": "ImageObject", url: image, width: 1200 }],
        thumbnailUrl: image,
        datePublished: noticia.publicado_em,
        dateModified,
        author: authorSchema,
        publisher: publisherOrg,
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
        url: canonical,
        articleSection: noticia.categoria_nome || "Notícias",
        dateline: "Urânia, SP",
        about: { "@type": "City", "@id": `${domain}/urania/#place`, name: "Urânia" },
        ...(wordCount ? { wordCount } : {}),
        articleBody: articleText || undefined,
        isAccessibleForFree: true,
        inLanguage: "pt-BR"
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: newsBreadcrumbs
      }
    ]
  }).replace(/</g, "\\u003c");
  const initialNews = safeJson(publicDetail(noticia, "news"));
  const newsBodyImage = noticia.imagem_url ? bodyStorageImage(noticia.imagem_url, domain) : "";
  const serverArticle = `<article class="news-detail-container" data-server-rendered="true"><header class="article-header"><p class="eyebrow">${esc(noticia.categoria_nome || "Notícias de Urânia")}</p><h1>${esc(noticia.titulo)}</h1>${noticia.subtitulo ? `<p class="article-subtitle">${esc(noticia.subtitulo)}</p>` : ""}<p class="meta"><span>Por <a href="${esc(authorSchema.url)}">${esc(authorDisplay)}</a></span><time datetime="${esc(noticia.publicado_em)}">${esc(formatDate(noticia.publicado_em))}</time></p></header>${newsBodyImage ? `<figure class="article-figure"><img src="${esc(newsBodyImage)}" alt="${esc(noticia.legenda_imagem || noticia.titulo)}" class="main-image" width="1200" height="675" decoding="async" fetchpriority="high">${noticia.legenda_imagem ? `<figcaption>${esc(noticia.legenda_imagem)}</figcaption>` : ""}</figure>` : ""}<div class="article-copy"><p>${esc(articleText)}</p></div></article>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=86400");
  const newsHeroRaw = noticia.imagem_url ? absolute(noticia.imagem_url, domain) : "";
  const newsPreload = newsHeroRaw
    ? imagePreloadTag(newsHeroRaw, newsBodyImage, [640, 960, 1200], "(max-width: 760px) calc(100vw - 32px), 1040px", { quality: 80, resize: "contain" })
    : "";
  return res.status(200).send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${ROBOTS_LARGE_IMAGE}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="article"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="${esc(siteName)}"><meta property="og:title" content="${esc(noticia.titulo)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:secure_url" content="${esc(image)}"><meta property="og:image:alt" content="${esc(noticia.legenda_imagem || noticia.titulo)}"><meta property="og:url" content="${esc(canonical)}"><meta property="article:published_time" content="${esc(noticia.publicado_em)}"><meta property="article:modified_time" content="${esc(dateModified)}"><meta property="article:section" content="${esc(noticia.categoria_nome || "Notícias")}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(noticia.titulo)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(image)}"><meta name="twitter:image:alt" content="${esc(noticia.legenda_imagem || noticia.titulo)}"><meta name="theme-color" content="#fbfaf8"><script id="news-structured-data" type="application/ld+json">${structured}</script><script id="initial-news-data" type="application/json">${initialNews}</script><script id="initial-news-related-data" type="application/json">${initialRelated}</script><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/inner-pages.css"><link rel="stylesheet" href="/assets/css/public-polish.css"><link rel="icon" href="${esc(favicon)}" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="alternate" type="application/rss+xml" title="Notícias do Eu Amo Urânia" href="${domain}/rss.xml">${newsPreload}<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'"></head><body class="inner-page"><a class="skip-link" href="#newsDetails">Pular para a notícia</a>${renderHeader({ siteName, logo, current: "noticias" })}<main id="newsDetails" class="article-main" aria-live="polite">${serverArticle}</main>${renderFooter({ siteName, logo })}<script src="/script.js"></script><script type="module" src="/assets/js/pages/noticia-page.js"></script></body></html>`);
}

async function renderIniciativa(req, res, slug) {
  const [initiativeResponse, config] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/iniciativas_comunitarias?select=*&slug=eq.${encodeURIComponent(slug)}&status=eq.publicado&limit=1`, { headers: { apikey: SUPABASE_KEY } }),
    getConfig()
  ]);
  const [initiative] = await initiativeResponse.json().catch(() => []);
  if (!initiativeResponse.ok || !initiative) return res.status(404).send('Iniciativa não encontrada');
  const [helpResponse, actionsResponse] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/iniciativas_formas_ajuda?select=*&iniciativa_id=eq.${encodeURIComponent(initiative.id)}&ativo=eq.true&order=ordem.asc`, { headers: { apikey: SUPABASE_KEY } }),
    fetch(`${SUPABASE_URL}/rest/v1/iniciativas_comunitarias?select=id,titulo,slug,resumo,destaque,atualizado_em&iniciativa_pai_id=eq.${encodeURIComponent(initiative.id)}&status=eq.publicado&order=destaque.desc,atualizado_em.desc,titulo.asc`, { headers: { apikey: SUPABASE_KEY } })
  ]);
  const help = helpResponse.ok ? await helpResponse.json().catch(() => []) : [];
  const actions = actionsResponse.ok ? await actionsResponse.json().catch(() => []) : [];
  const domain = validDomain(config.dominio_principal || DEFAULT_DOMAIN), siteName = config.nome_site || 'Eu Amo Urânia';
  const logo = resolveOfficialLogo(config, domain).url;
  const favicon = absolute(DEFAULT_FAVICON, domain);
  const canonical = `${domain}/iniciativas/${encodeURIComponent(initiative.slug)}`, title = `${initiative.titulo} | Iniciativas de Urânia`;
  const description = plain(initiative.resumo || initiative.descricao || 'Iniciativa da comunidade de Urânia.').slice(0, 160);
  const image = storageImage(absolute(initiative.imagem_capa_url || config.imagem_compartilhamento, domain), {}, domain);
  const initiativeHeroImage = bodyStorageImage(initiative.imagem_capa_url || config.imagem_compartilhamento || logo, domain);
  const initiativeStructured = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: title,
        description,
        isPartOf: { "@id": `${domain}/#website` },
        primaryImageOfPage: { "@type": "ImageObject", url: image },
        about: { "@type": "City", "@id": `${domain}/urania/#place`, name: "Urânia" },
        inLanguage: "pt-BR"
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: `${domain}/` },
          { "@type": "ListItem", position: 2, name: "Iniciativas", item: `${domain}/iniciativas/` },
          { "@type": "ListItem", position: 3, name: initiative.titulo, item: canonical }
        ]
      }
    ]
  }).replace(/</g, "\\u003c");
  const safeHref = value => { try { const url = new URL(value); return /^https?:$/.test(url.protocol) ? url.href : '#'; } catch { return '#'; } };
  const contactLinks = [
    initiative.whatsapp && `<a href="https://wa.me/${esc(String(initiative.whatsapp).replace(/\D/g,''))}" target="_blank" rel="noopener">WhatsApp</a>`,
    initiative.telefone && `<a href="tel:${esc(String(initiative.telefone).replace(/\D/g,''))}">Telefone</a>`,
    initiative.email && `<a href="mailto:${esc(initiative.email)}">E-mail</a>`,
    initiative.site_url && `<a href="${esc(safeHref(initiative.site_url))}" target="_blank" rel="noopener">Site</a>`,
    initiative.instagram && `<a href="${esc(safeHref(initiative.instagram.startsWith('http') ? initiative.instagram : `https://instagram.com/${initiative.instagram.replace(/^@/,'')}`))}" target="_blank" rel="noopener">Instagram</a>`
  ].filter(Boolean).join('');
  const helpHtml = help.map(entry => `<article class="initiative-help-card"><h3>${esc(entry.titulo)}</h3>${entry.descricao ? `<p>${esc(entry.descricao)}</p>` : ''}${entry.tipo === 'pix' ? `<p><strong>Recebedor: ${esc(entry.recebedor_nome || '')}</strong></p><button type="button" data-pix="${esc(entry.valor_publico || '')}">Copiar chave Pix</button>` : entry.valor_publico ? `<a href="${esc(entry.tipo === 'telefone' ? `tel:${String(entry.valor_publico).replace(/\D/g,'')}` : entry.tipo === 'whatsapp' ? `https://wa.me/${String(entry.valor_publico).replace(/\D/g,'')}` : safeHref(entry.valor_publico))}" target="_blank" rel="noopener">Acessar</a>` : ''}</article>`).join('');
  const actionsHtml = actions.map(action => `<a href="/iniciativas/${encodeURIComponent(action.slug)}"><strong>${esc(action.titulo)}</strong><span>${esc(action.resumo || 'Conhecer ação vinculada')}</span></a>`).join('');
  const initialInitiative = safeJson({
    initiative: {
      id: initiative.id,
      titulo: initiative.titulo,
      slug: initiative.slug,
      tipo: initiative.tipo,
      resumo: initiative.resumo,
      descricao: initiative.descricao,
      imagem_capa_url: initiative.imagem_capa_url,
      destaque: initiative.destaque
    },
    help: help.map(entry => ({
      titulo: entry.titulo,
      descricao: entry.descricao,
      tipo: entry.tipo,
      valor_publico: entry.valor_publico,
      recebedor_nome: entry.recebedor_nome
    })),
    actions: actions.map(action => ({
      titulo: action.titulo,
      slug: action.slug,
      resumo: action.resumo
    }))
  });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  return res.status(200).send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${ROBOTS_LARGE_IMAGE}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:locale" content="pt_BR"><meta property="og:site_name" content="${esc(siteName)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(canonical)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(image)}"><meta name="theme-color" content="#fbfaf8"><script type="application/ld+json">${initiativeStructured}</script><script id="initial-initiative-data" type="application/json">${initialInitiative}</script><link rel="stylesheet" href="/styles.css"><link rel="icon" href="${esc(favicon)}" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet"></head><body class="initiative-detail-page"><a class="skip-link" href="#conteudo">Pular para o conteúdo</a>${renderHeader({ siteName, logo, current: "" })}<main id="conteudo"><section class="initiative-detail-hero"><div class="container"><a class="initiative-back-link" href="/iniciativas/">← Iniciativas da Comunidade</a><div class="initiative-detail-grid"><div class="initiative-detail-copy"><span class="initiative-detail-type">${initiative.tipo === 'projeto' ? 'Projeto permanente' : 'Ação da comunidade'}</span><h1>${esc(initiative.titulo)}</h1><p>${esc(initiative.resumo || 'Iniciativa divulgada pelo Eu Amo Urânia para aproximar a comunidade.')}</p></div><figure class="initiative-detail-image"><img src="${esc(initiativeHeroImage)}" alt="${esc(initiative.titulo)}" width="960" height="540" decoding="async" fetchpriority="high"></figure></div></div></section><section class="container initiative-detail-content"><article class="initiative-detail-section"><p class="eyebrow">História e propósito</p><h2>Sobre esta iniciativa</h2><p>${esc(initiative.descricao || initiative.resumo || 'Mais informações serão atualizadas em breve.')}</p>${actionsHtml ? `<div class="initiative-child-actions"><h2>Ações desta iniciativa</h2>${actionsHtml}</div>` : ''}</article><aside class="initiative-detail-aside">${contactLinks ? `<section><h2>Contatos</h2><div class="initiative-contact-list">${contactLinks}</div></section>` : ''}${helpHtml ? `<section><h2>Como ajudar</h2><div class="initiative-help-list">${helpHtml}</div><p><small>O Eu Amo Urânia apenas divulga esta iniciativa e não processa transferências. Confira os dados antes de pagar.</small></p></section>` : '<section><h2>Participação</h2><p>Quando houver formas de ajuda cadastradas, elas aparecerão aqui.</p></section>'}</aside></section></main>${renderFooter({ siteName, logo })}<script src="/script.js"></script><script>document.addEventListener('click',function(e){var b=e.target.closest('[data-pix]');if(b)navigator.clipboard.writeText(b.dataset.pix).then(function(){b.textContent='Chave Pix copiada';});});</script></body></html>`);
}

module.exports = async (req, res) => {
  if (req.query.tipo === "social") return require("../lib/social-page.js")(req, res);
  if (req.query.tipo === "news-list") return require("../lib/news-list-ssr.js").renderNewsList(req, res);
  if (req.query.tipo === "guide-list" || req.query.tipo === "tourism-list") {
    const { renderGuideList, renderTourismList } = await import("../lib/guide-tourism-list-ssr.mjs");
    return req.query.tipo === "guide-list" ? renderGuideList(req, res) : renderTourismList(req, res);
  }
  if (req.query.tipo === "agenda-list") return require("../lib/agenda-list-ssr.js").renderAgendaList(req, res);
  if (req.query.tipo === "news-category") return require("../lib/news-category-ssr.js").renderNewsCategory(req, res);
  if (req.query.tipo === "initiatives-list") {
    try {
      return await require("../lib/initiatives-list-ssr.js").renderInitiativesList(req, res);
    } catch (error) {
      console.error("initiatives-list:", error);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      try {
        const html = require("node:fs").readFileSync(require("node:path").resolve(__dirname, "../iniciativas/index.html"), "utf8")
          .replace('action="/preview/busca/"', 'action="/buscar.html"');
        return res.status(200).send(html);
      } catch {
        return res.status(200).send('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/iniciativas/index.html"></head><body></body></html>');
      }
    }
  }
  const slug = String(req.query.slug || "").trim();
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return res.status(404).send(req.query.tipo === "guia" ? "Empresa não encontrada" : "Notícia não encontrada");
  }

  try {
    if (req.query.tipo !== "guia-categoria") useSite2026Response(res, req.query.tipo || "news");
    if (req.query.tipo === "guia-categoria") return renderGuiaCategoria(req, res, slug);
    if (req.query.tipo === "guia") return renderGuia(req, res, slug);
    if (req.query.tipo === "turismo") return renderTurismo(req, res, slug);
    if (req.query.tipo === "iniciativa") return renderIniciativa(req, res, slug);
    return renderNoticia(req, res, slug);
  } catch (error) {
    console.error("noticia:", error);
    return res.status(500).send(req.query.tipo === "guia" ? "Não foi possível carregar a empresa" : "Não foi possível carregar a notícia");
  }
};
