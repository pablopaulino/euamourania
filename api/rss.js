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

const PUBLIC_MEDIA_BUCKETS = new Set(["cms-media", "publicidade", "achados-perdidos"]);
const SAFE_IMAGE_MIME_RE = /^image\/(?:webp|jpeg|jpg|png|gif|avif|x-icon|vnd\.microsoft\.icon)(?:;|$)/i;
const MAX_PROXY_BYTES = 4 * 1024 * 1024;

async function serveCachedPublicMedia(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Método não permitido");
  }
  const bucket = String(req.query?.bucket || "").trim();
  const rawPath = String(req.query?.path || "").trim().replace(/^\/+/, "");
  if (!PUBLIC_MEDIA_BUCKETS.has(bucket) || !rawPath || rawPath.includes("..") || rawPath.includes("\\") || /[\u0000-\u001f]/.test(rawPath)) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).send("Caminho de mídia inválido");
  }
  let encodedPath;
  try {
    encodedPath = rawPath
      .split("/")
      .filter(Boolean)
      .map(segment => encodeURIComponent(decodeURIComponent(segment)))
      .join("/");
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).send("Codificação de caminho inválida");
  }
  const upstreamUrl = `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${encodedPath}`;
  try {
    const upstream = await fetch(upstreamUrl, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
      signal: AbortSignal.timeout(8000)
    });
    if (upstream.status === 404 || upstream.status === 400) {
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
      return res.status(404).send("Imagem não encontrada");
    }
    if (!upstream.ok) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).send("Falha ao carregar mídia");
    }
    const contentLength = Number(upstream.headers.get("content-length") || 0);
    if (contentLength > MAX_PROXY_BYTES) {
      res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
      res.setHeader("Location", upstreamUrl);
      return res.status(302).end();
    }
    const contentType = upstream.headers.get("content-type") || "application/octet-stream";
    if (!SAFE_IMAGE_MIME_RE.test(contentType)) {
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    }
    const etag = upstream.headers.get("etag");
    const lastModified = upstream.headers.get("last-modified");
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, stale-while-revalidate=31536000, immutable");
    res.setHeader("CDN-Cache-Control", "public, s-maxage=31536000, stale-while-revalidate=31536000, immutable");
    if (etag) res.setHeader("ETag", etag);
    if (lastModified) res.setHeader("Last-Modified", lastModified);
    if (req.method === "HEAD") {
      if (contentLength > 0) res.setHeader("Content-Length", String(contentLength));
      return res.status(200).end();
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.length > MAX_PROXY_BYTES) {
      res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
      res.setHeader("Location", upstreamUrl);
      return res.status(302).end();
    }
    res.setHeader("Content-Length", String(buffer.length));
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("media-proxy:", error);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).send("Mídia temporariamente indisponível");
  }
}

module.exports = async (req, res) => {
  if (req.query?.media === "1") return serveCachedPublicMedia(req, res);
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
