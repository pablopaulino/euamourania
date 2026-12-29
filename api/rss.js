const { OFFICIAL_SHARE_IMAGE, guessImageMime, normalizeAuthorDisplay } = require("../lib/seo-helpers.js");
const { toPublicMediaAbsolute, rewritePublicMediaHtml } = require("../lib/public-media.js");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://omhcpbphvtihqwdkbsbf.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_m02B2sC8Ddh4fCtnvsGePg_TqwUanoM";
const DOMAIN = "https://euamourania.com.br";

const xml = value => String(value || "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");
const cdata = value => String(value || "").replace(/\]\]>/g, "]]]]><![CDATA[>");
const plain = value => String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const absolute = value => {
  try {
    return toPublicMediaAbsolute(new URL(value || OFFICIAL_SHARE_IMAGE, `${DOMAIN}/`).href, DOMAIN);
  } catch {
    return `${DOMAIN}${OFFICIAL_SHARE_IMAGE}`;
  }
};

module.exports = async (req, res) => {
  try {
    const now = new Date().toISOString();
    const query = new URLSearchParams({
      select: "titulo,slug,resumo,conteudo_html,imagem_url,legenda_imagem,categoria_nome,autor,publicado_em,atualizado_em",
      status: "eq.publicado",
      publicado_em: `lte.${now}`,
      order: "publicado_em.desc",
      limit: "50"
    });
    const response = await fetch(`${SUPABASE_URL}/rest/v1/noticias?${query}`, {
      headers: { apikey: SUPABASE_KEY }
    });
    if (!response.ok) throw new Error("Falha ao carregar notícias");
    const noticias = await response.json();
    const items = noticias.map(item => {
      const link = `${DOMAIN}/noticias/${encodeURIComponent(item.slug)}`;
      const description = item.resumo || plain(item.conteudo_html).slice(0, 220);
      const image = absolute(item.imagem_url);
      const mime = guessImageMime(image);
      const author = normalizeAuthorDisplay(item.autor);
      const contentHtml = rewritePublicMediaHtml(String(item.conteudo_html || "").trim(), { absolute: true, domain: DOMAIN });
      return `<item><title>${xml(item.titulo)}</title><link>${xml(link)}</link><guid isPermaLink="true">${xml(link)}</guid><description>${xml(description)}</description>${contentHtml ? `<content:encoded><![CDATA[${cdata(contentHtml)}]]></content:encoded>` : ""}<pubDate>${new Date(item.publicado_em).toUTCString()}</pubDate><author>redacao@euamourania.com.br (${xml(author)})</author>${item.categoria_nome ? `<category>${xml(item.categoria_nome)}</category>` : ""}<enclosure url="${xml(image)}" type="${xml(mime)}" /><media:content url="${xml(image)}" medium="image" type="${xml(mime)}" />${item.legenda_imagem ? `<media:description type="plain">${xml(item.legenda_imagem)}</media:description>` : ""}</item>`;
    }).join("");
    res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=86400");
    return res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Notícias do Eu Amo Urânia</title><link>${DOMAIN}/news/</link><atom:link href="${DOMAIN}/rss.xml" rel="self" type="application/rss+xml" /><description>Últimas notícias publicadas pelo Eu Amo Urânia.</description><language>pt-BR</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate>${items}</channel></rss>`);
  } catch (error) {
    console.error("rss:", error);
    return res.status(500).send("RSS indisponível");
  }
};
