import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { responsiveImage, publicMediaPath } from "../assets/js/image-tools.js";
import { cardImage, cardImageSmall } from "../assets/card-images/card-image.mjs";

const require = createRequire(import.meta.url);
const {
  toPublicMediaPath,
  toPublicMediaAbsolute,
  rewritePublicMediaHtml
} = require("../lib/public-media.js");
const { renderNews, renderGuide, renderTourism, renderInitiative } = require("../lib/site-2026-detail-ssr.js");

const sampleObj = "https://omhcpbphvtihqwdkbsbf.supabase.co/storage/v1/object/public/cms-media/noticias/principais/2026/12/exemplo-123.webp";
const sampleRender = "https://omhcpbphvtihqwdkbsbf.supabase.co/storage/v1/render/image/public/cms-media/guia/2026/09/loja.webp?width=1200&quality=82&resize=contain";
const samplePub = "https://omhcpbphvtihqwdkbsbf.supabase.co/storage/v1/object/public/publicidade/banner-novo.webp";
const samplePrivate = "https://omhcpbphvtihqwdkbsbf.supabase.co/storage/v1/object/sign/profile-avatars/u1/avatar?token=abc";
const externalImg = "https://otherproject.supabase.co/storage/v1/object/public/cms-media/externo.webp";

assert.equal(toPublicMediaPath(sampleObj), "/media/cms-media/noticias/principais/2026/12/exemplo-123.webp");
assert.equal(toPublicMediaPath(sampleRender), "/media/cms-media/guia/2026/09/loja.webp");
assert.equal(toPublicMediaAbsolute(sampleObj), "https://euamourania.com.br/media/cms-media/noticias/principais/2026/12/exemplo-123.webp");
assert.equal(toPublicMediaPath(samplePrivate), samplePrivate, "Buckets privados/assinados não devem ser reescritos");
assert.equal(toPublicMediaPath(externalImg), externalImg, "Outros projetos Supabase não devem ser reescritos para /media local");

assert.equal(publicMediaPath(sampleObj), "/media/cms-media/noticias/principais/2026/12/exemplo-123.webp");
assert.equal(responsiveImage(sampleObj, { width: 960, quality: 78 }), "https://euamourania.com.br/media/cms-media/noticias/principais/2026/12/exemplo-123.webp");
assert.equal(cardImage(samplePub), "/media/publicidade/banner-novo.webp");

const mappedOriginal = "https://omhcpbphvtihqwdkbsbf.supabase.co/storage/v1/object/public/cms-media/turismo/2026/07/8e2bfe5e-781f-46ec-ad32-91576d224618.webp";
assert.equal(cardImage(mappedOriginal), "/assets/card-images/borboletario-municipal-turismo.webp");
assert.equal(cardImage("/media/cms-media/turismo/2026/07/8e2bfe5e-781f-46ec-ad32-91576d224618.webp"), "/assets/card-images/borboletario-municipal-turismo.webp");
assert.equal(cardImageSmall("/media/cms-media/turismo/2026/07/8e2bfe5e-781f-46ec-ad32-91576d224618.webp"), "/assets/card-images/borboletario-municipal-turismo-440w.webp");

const htmlBody = `<p>Foto:</p><img src="${sampleRender}" alt="Loja">`;
assert.equal(
  rewritePublicMediaHtml(htmlBody, { absolute: true }),
  '<p>Foto:</p><img src="https://euamourania.com.br/media/cms-media/guia/2026/09/loja.webp" alt="Loja">'
);

const newsHtml = renderNews({
  id: "n1",
  slug: "materia-teste",
  titulo: "Matéria de teste",
  resumo: "Resumo da matéria",
  conteudo_html: `<p>Texto com imagem inline:</p><img src="${sampleObj}" alt="Inline">`,
  imagem_url: sampleObj,
  categoria_nome: "Cidade",
  publicado_em: "2026-12-28T12:00:00Z"
}, { related: [], popular: [] });
assert(newsHtml.includes('src="/media/cms-media/noticias/principais/2026/12/exemplo-123.webp"'));
assert(!newsHtml.includes("supabase.co/storage/v1/"));
assert(!newsHtml.includes("srcset="));

const guideHtml = renderGuide({
  id: "g1",
  slug: "loja-teste",
  nome: "Loja Teste",
  descricao: "Comércio local",
  imagem_url: sampleRender,
  galeria_urls: [sampleObj]
});
assert(guideHtml.includes('src="/media/cms-media/guia/2026/09/loja.webp"'));
assert(!guideHtml.includes("supabase.co/storage/v1/"));

const tourismHtml = renderTourism({
  id: "t1",
  slug: "praca-teste",
  nome: "Praça Teste",
  descricao: "Ponto turístico",
  imagem_url: sampleObj
});
assert(tourismHtml.includes('src="/media/cms-media/noticias/principais/2026/12/exemplo-123.webp"'));
assert(!tourismHtml.includes("supabase.co/storage/v1/"));

const initHtml = renderInitiative({
  initiative: {
    id: "i1",
    slug: "acao-teste",
    titulo: "Ação Solidária",
    tipo: "acao",
    resumo: "Apoio local",
    imagem_capa_url: sampleObj
  }
});
assert(initHtml.includes('src="/media/cms-media/noticias/principais/2026/12/exemplo-123.webp"'));

// Testa o handler do proxy /api/rss?media=1 removendo Set-Cookie do upstream e aplicando cache imutável
const rssHandler = require("../api/rss.js");
const origFetch = globalThis.fetch;
try {
  let upstreamCalls = 0;
  globalThis.fetch = async url => {
    upstreamCalls++;
    assert.equal(String(url), sampleObj);
    return new Response(new Uint8Array([82, 73, 70, 70]), {
      status: 200,
      headers: {
        "content-type": "image/webp",
        "content-length": "4",
        "etag": '"abc123"',
        "set-cookie": "__cf_bm=should_not_leak; Domain=supabase.co"
      }
    });
  };
  const mockRes = {
    code: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.code = c; return this; },
    send(b) { this.body = b; return this; },
    end() { return this; }
  };
  await rssHandler({
    method: "GET",
    query: { media: "1", bucket: "cms-media", path: "noticias/principais/2026/12/exemplo-123.webp" }
  }, mockRes);
  assert.equal(upstreamCalls, 1);
  assert.equal(mockRes.code, 200);
  assert.equal(mockRes.headers["content-type"], "image/webp");
  assert.equal(mockRes.headers["set-cookie"], undefined, "Não pode vazar Set-Cookie (__cf_bm), senão a Vercel não cacheia");
  assert.match(mockRes.headers["cache-control"], /s-maxage=31536000/);
  assert.match(mockRes.headers["cdn-cache-control"], /s-maxage=31536000/);

  // Bloqueia path traversal e buckets fora da whitelist
  const badRes = { ...mockRes, headers: {} };
  await rssHandler({ method: "GET", query: { media: "1", bucket: "profile-avatars", path: "u1/avatar" } }, badRes);
  assert.equal(badRes.code, 400);
  const travRes = { ...mockRes, headers: {} };
  await rssHandler({ method: "GET", query: { media: "1", bucket: "cms-media", path: "../secret" } }, travRes);
  assert.equal(travRes.code, 400);
} finally {
  globalThis.fetch = origFetch;
}

console.log("✓ Proxy CDN /media/* validado em SSR, cliente, feeds e HTML rico sem chamadas a /render/image/");
