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

console.log("✓ Proxy CDN /media/* validado em SSR, cliente, feeds e HTML rico sem chamadas a /render/image/");
