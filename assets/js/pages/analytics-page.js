import { callPublicRpc, fetchPublicRows } from "../services/publicDataService.js";

const once = new Set();
let currentPageResource = null;
const SESSION_KEY = "euamourania_audience_session";
const SOURCE_KEY = "euamourania_audience_source";
const DEDUPE_KEY = "euamourania_audience_events";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DETAIL_ROOT_SELECTOR = ".business-page,.guide-business,.tourism-place,.tourism-detail,.event-detail,.tradition-detail,.edition-detail,.article-reading";

function safeUuid(value) {
  const clean = String(value || "").trim();
  return UUID_RE.test(clean) ? clean : null;
}
function readInitialJson(scriptId) {
  try {
    const node = document.getElementById(scriptId);
    return node ? JSON.parse(node.textContent || "null") : null;
  } catch {
    return null;
  }
}
function sessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(SESSION_KEY, id); }
    return id;
  } catch { return null; }
}
function source() {
  try {
    const stored = sessionStorage.getItem(SOURCE_KEY); if (stored) return stored;
    const utm = new URLSearchParams(location.search).get("utm_source");
    const ref = document.referrer ? new URL(document.referrer) : null;
    const value = (utm || (!ref || ref.origin === location.origin ? "Direto" : ref.hostname)).slice(0, 160);
    sessionStorage.setItem(SOURCE_KEY, value); return value;
  } catch { return "Direto"; }
}
function device() {
  const width = Math.max(document.documentElement.clientWidth || 0, innerWidth || 0);
  return width < 768 ? "mobile" : width < 1100 ? "tablet" : "desktop";
}
function dedupeWindowMs(tipo) {
  return tipo.endsWith("_impression") ? 5 * 60 * 1000 : 10 * 1000;
}
function recentlyRecorded(key, tipo) {
  try {
    const now = Date.now(), windowMs = dedupeWindowMs(tipo), stored = JSON.parse(sessionStorage.getItem(DEDUPE_KEY) || "{}");
    Object.keys(stored).forEach(k => { if (now - stored[k] > 5 * 60 * 1000) delete stored[k]; });
    if (stored[key] && now - stored[key] < windowMs) return true;
    stored[key] = now; sessionStorage.setItem(DEDUPE_KEY, JSON.stringify(stored)); return false;
  } catch { return false; }
}
function record(tipo, data = {}) {
  const recursoId = safeUuid(data.recursoId);
  if (recursoId && data.recursoTipo && tipo.endsWith("_view")) {
    currentPageResource = { recursoTipo: data.recursoTipo, recursoId };
  }
  const key = `${tipo}:${recursoId || data.destino || data.metadados?.termo || location.pathname}`;
  if (once.has(key) || recentlyRecorded(key, tipo)) return;
  once.add(key);
  const payload = { ...data, recursoId, sessaoHash: sessionId(), origem: source(), dispositivo: device() };
  callPublicRpc("registrar_evento_site", {
    p_tipo: tipo, p_pagina: payload.pagina || location.pathname, p_recurso_tipo: payload.recursoTipo || null,
    p_recurso_id: payload.recursoId, p_destino: payload.destino || null, p_sessao_hash: payload.sessaoHash,
    p_origem: payload.origem, p_dispositivo: payload.dispositivo, p_metadados: payload.metadados || {}
  }, { timeout: 4000, keepalive: true }).catch(() => {});
}
window.__euamouraniaRecordEvent = record;
record("page_view");

function closestResource(node) {
  const news = node.closest("[data-noticia-id]");
  const guide = node.closest("[data-guide-id]");
  const eventCard = node.closest("[data-event-id]");
  const eventPrincipal = node.closest("[data-event-principal-id]");
  const eventEdition = node.closest("[data-event-edition-id]");
  const tourism = node.closest("[data-tourism-id]");
  const initiative = node.closest("[data-initiative-id]");
  const channel = node.closest("[data-link-id]");
  if (news) return { recursoTipo: "noticia", recursoId: news.dataset.noticiaId };
  if (guide) return { recursoTipo: "guia", recursoId: guide.dataset.guideId };
  if (eventPrincipal) return { recursoTipo: "evento_principal", recursoId: eventPrincipal.dataset.eventPrincipalId };
  if (eventEdition) return { recursoTipo: "evento_edicao", recursoId: eventEdition.dataset.eventEditionId };
  if (eventCard) return { recursoTipo: "evento", recursoId: eventCard.dataset.eventId };
  if (tourism) return { recursoTipo: "turismo", recursoId: tourism.dataset.tourismId };
  if (initiative) return { recursoTipo: "iniciativa", recursoId: initiative.dataset.initiativeId };
  if (channel) return { recursoTipo: "link", recursoId: channel.dataset.linkId };
  return {};
}

document.addEventListener("click", event => {
  const shareBtn = event.target.closest("[data-copy-link],[data-native-share],#share-business,[data-share-place],[data-share-event],[data-share]");
  if (shareBtn) {
    record("share_click", { ...closestResource(shareBtn), metadados: { acao: shareBtn.hasAttribute("data-copy-link") ? "copy" : "share" } });
    return;
  }
  const pixBtn = event.target.closest("[data-pix]");
  if (pixBtn) {
    record("iniciativa_pix_copy", closestResource(pixBtn));
    return;
  }
  const link = event.target.closest("a[href]"); if (!link) return;
  const href=link.href||"",guide=link.closest("[data-guide-id]"),eventCard=link.closest("[data-event-id]"),eventPrincipal=link.closest("[data-event-principal-id]"),eventEdition=link.closest("[data-event-edition-id]"),tourism=link.closest("[data-tourism-id]"),channel=link.closest("[data-link-id]");
  const resource = closestResource(link);
  if (guide) record("guia_click", resource);
  if (eventCard || eventPrincipal || eventEdition) record("evento_click", resource);
  if (tourism) record("turismo_click", resource);
  if (channel) record("link_click", { ...resource, destino: href });
  if (/wa\.me|whatsapp\.com/i.test(href)) {
    record("whatsapp_click", { ...resource, destino: href });
    window.euamTrackGA4?.("contact_whatsapp", {
      resource_type: resource.recursoTipo || "portal",
      page_path: location.pathname
    });
  }
  else if (/instagram\.com/i.test(href)) record("instagram_click", { ...resource, destino: href });
  const ownerCta = link.closest("[data-guide-owner-cta]");
  if (ownerCta) {
    const ctaTarget = ownerCta.dataset.guideOwnerCta || "divulgue";
    record("guia_proprietario_cta_clique", { ...resource, destino: href, metadados: { destino_cta: ctaTarget } });
    window.euamTrackGA4?.("guide_owner_cta_click", {
      cta_target: ctaTarget,
      page_path: location.pathname
    });
  }
  else if (/^https?:/i.test(href) && new URL(href).origin !== location.origin) record("external_click", { ...resource, destino: href });
});

function observeCards(selector, tipo, datasetKey, recursoTipo) {
  if (!("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    const id = safeUuid(entry.target.dataset[datasetKey]);
    if (id) record(tipo, { recursoTipo, recursoId: id });
    observer.unobserve(entry.target);
  }), { threshold: .5 });
  document.querySelectorAll(selector).forEach(card => {
    if (card.matches(DETAIL_ROOT_SELECTOR)) return;
    observer.observe(card);
  });
}
function observePublicCards() {
  observeCards("[data-guide-id]", "guia_impression", "guideId", "guia");
  observeCards("[data-tourism-id]", "turismo_impression", "tourismId", "turismo");
  observeCards("[data-event-id]", "evento_impression", "eventId", "evento");
  observeCards("[data-event-principal-id]", "evento_impression", "eventPrincipalId", "evento_principal");
  observeCards("[data-event-edition-id]", "evento_impression", "eventEditionId", "evento_edicao");
}
document.addEventListener("guia:renderizado", observePublicCards);
document.addEventListener("turismo:renderizado", observePublicCards);
document.addEventListener("eventos:renderizado", observePublicCards);
document.addEventListener("agenda:renderizada", observePublicCards);
observePublicCards();

document.addEventListener("submit", event => {
  const search = event.target.querySelector('input[type="search"],input[name="q"],input[name="busca"]');
  const termo = search?.value?.trim();
  if (termo) record("busca", { metadados: { termo: termo.slice(0, 100) } });
});
(() => {
  const isSearchPage = location.pathname.endsWith("/buscar.html") || location.pathname.startsWith("/preview/busca");
  const termo = new URLSearchParams(location.search).get("q")?.trim();
  if (isSearchPage && termo && termo.length >= 2) record("busca", { metadados: { termo: termo.slice(0, 100) } });
})();

async function noticiaView(event) {
  try {
    const initialId = safeUuid(event?.detail?.id) || safeUuid(readInitialJson("initial-news-data")?.id) || safeUuid(document.querySelector("[data-noticia-id]")?.dataset.noticiaId);
    if (initialId) { record("noticia_view", { recursoTipo: "noticia", recursoId: initialId }); return; }
    const slug = location.pathname.match(/^\/noticias\/([^/]+)/)?.[1] || new URLSearchParams(location.search).get("slug");
    const isNewsDetail = location.pathname.startsWith("/noticias/") || location.pathname.endsWith("/news-details.html") || location.pathname.startsWith("/preview/noticias/materia");
    if (!slug || !isNewsDetail) return;
    const [data] = await fetchPublicRows("noticias", { select: "id", slug: `eq.${decodeURIComponent(slug)}`, limit: "1" });
    if (data?.id) record("noticia_view", { recursoTipo: "noticia", recursoId: data.id });
  } catch {}
}
window.addEventListener("noticia:renderizada",noticiaView,{once:true});
noticiaView();
async function detailView() {
  try {
    const params = new URLSearchParams(location.search);
    const path = location.pathname;
    const isGuide = (path.endsWith("/guia-details.html") || path.startsWith("/guia/") || path.startsWith("/preview/guia/empresa")) && !path.startsWith("/guia/categoria/");
    if (isGuide) {
      const initialId = safeUuid(readInitialJson("initial-guide-data")?.id) || safeUuid(document.querySelector(".business-page[data-guide-id],.guide-business[data-guide-id]")?.dataset.guideId);
      if (initialId) { record("guia_view", { recursoTipo: "guia", recursoId: initialId }); return; }
      const slug = params.get("slug") || path.match(/^\/guia\/([^/]+)/)?.[1];
      if (!slug) return;
      const [data] = await fetchPublicRows("guia_comercial", { select: "id", slug: `eq.${decodeURIComponent(slug)}`, status: "eq.publicado", limit: "1" });
      if (data?.id) record("guia_view", { recursoTipo: "guia", recursoId: data.id });
      return;
    }
    const isTourism = path.endsWith("/turismo-details.html") || path.startsWith("/turismo/") || path.startsWith("/preview/turismo/local");
    if (isTourism) {
      const initialId = safeUuid(readInitialJson("initial-tourism-data")?.id) || safeUuid(document.querySelector(".tourism-place[data-tourism-id],.tourism-detail[data-tourism-id]")?.dataset.tourismId);
      if (initialId) { record("turismo_view", { recursoTipo: "turismo", recursoId: initialId }); return; }
      const slug = params.get("slug") || path.match(/^\/turismo\/([^/]+)/)?.[1];
      if (!slug) return;
      const [data] = await fetchPublicRows("turismo", { select: "id", slug: `eq.${decodeURIComponent(slug)}`, status: "eq.publicado", limit: "1" });
      if (data?.id) record("turismo_view", { recursoTipo: "turismo", recursoId: data.id });
      return;
    }
    const isInitiative = (path.startsWith("/iniciativas/") && path !== "/iniciativas/" && !path.endsWith("/iniciativas/index.html")) || path.startsWith("/preview/iniciativas/detalhe");
    if (isInitiative) {
      const initial = readInitialJson("initial-initiative-data");
      const initialId = safeUuid(initial?.initiative?.id || initial?.id) || safeUuid(document.querySelector("[data-initiative-id]")?.dataset.initiativeId);
      if (initialId) { record("iniciativa_view", { recursoTipo: "iniciativa", recursoId: initialId }); return; }
      const slug = params.get("slug") || path.match(/^\/iniciativas\/([^/]+)/)?.[1];
      if (!slug || slug === "detalhes.html") return;
      const [data] = await fetchPublicRows("iniciativas_comunitarias", { select: "id", slug: `eq.${decodeURIComponent(slug)}`, status: "eq.publicado", limit: "1" });
      if (data?.id) record("iniciativa_view", { recursoTipo: "iniciativa", recursoId: data.id });
      return;
    }
    const isEventAgenda = path.startsWith("/eventos/agenda/") || path.endsWith("/eventos/detalhes.html") || path.startsWith("/preview/agenda/evento");
    if (isEventAgenda) {
      const initialId = safeUuid(document.querySelector(".event-detail[data-event-id]")?.dataset.eventId);
      if (initialId) { record("evento_view", { recursoTipo: "evento", recursoId: initialId }); return; }
      const slug = params.get("slug") || path.match(/^\/eventos\/agenda\/([^/]+)/)?.[1];
      if (!slug) return;
      const [data] = await fetchPublicRows("eventos", { select: "id", slug: `eq.${decodeURIComponent(slug)}`, status: "eq.publicado", limit: "1" });
      if (data?.id) record("evento_view", { recursoTipo: "evento", recursoId: data.id });
      return;
    }
    const editionMatch = path.match(/^\/eventos\/(?!agenda\/)([^/]+)\/(\d{4})\/?$/);
    const isEventEdition = Boolean(editionMatch) || path.endsWith("/eventos/edicao.html") || path.startsWith("/preview/agenda/edicao");
    if (isEventEdition) {
      const initialId = safeUuid(document.querySelector(".edition-detail[data-event-edition-id]")?.dataset.eventEditionId);
      if (initialId) { record("evento_view", { recursoTipo: "evento_edicao", recursoId: initialId }); return; }
      const slug = params.get("slug") || editionMatch?.[1], year = params.get("ano") || editionMatch?.[2];
      if (!slug || !year) return;
      const [principal] = await fetchPublicRows("eventos_principais", { select: "id", slug: `eq.${decodeURIComponent(slug)}`, ativo: "eq.true", limit: "1" });
      if (!principal?.id) return;
      const [edition] = await fetchPublicRows("eventos_edicoes", { select: "id", evento_id: `eq.${principal.id}`, ano: `eq.${decodeURIComponent(year)}`, limit: "1" });
      if (edition?.id) record("evento_view", { recursoTipo: "evento_edicao", recursoId: edition.id });
      return;
    }
    const traditionMatch = path.match(/^\/eventos\/(?!agenda\/)([^/]+)\/?$/);
    const isEventTradition = (Boolean(traditionMatch) && !["index.html", "detalhes.html", "evento.html", "edicao.html"].includes(traditionMatch[1])) || path.endsWith("/eventos/evento.html") || path.startsWith("/preview/agenda/tradicao");
    if (isEventTradition) {
      const initialId = safeUuid(document.querySelector(".tradition-detail[data-event-principal-id]")?.dataset.eventPrincipalId);
      if (initialId) { record("evento_view", { recursoTipo: "evento_principal", recursoId: initialId }); return; }
      const slug = params.get("slug") || traditionMatch?.[1];
      if (!slug) return;
      const [data] = await fetchPublicRows("eventos_principais", { select: "id", slug: `eq.${decodeURIComponent(slug)}`, ativo: "eq.true", limit: "1" });
      if (data?.id) record("evento_view", { recursoTipo: "evento_principal", recursoId: data.id });
    }
  } catch {}
}
detailView();
window.addEventListener("evento:renderizado", event => {
  const id=event.detail?.id,recursoTipo=event.detail?.recursoTipo||"evento";
  if (id) record("evento_view", { recursoTipo, recursoId: id });
}, { once: true });
window.addEventListener("turismo:renderizado", event => {
  const id = event.detail?.id; if (id) record("turismo_view", { recursoTipo: "turismo", recursoId: id });
}, { once: true });
window.addEventListener("guia:renderizado", event => {
  const id = event.detail?.id; if (id) record("guia_view", { recursoTipo: "guia", recursoId: id });
}, { once: true });
window.addEventListener("iniciativa:renderizada", event => {
  const id = event.detail?.id; if (id) record("iniciativa_view", { recursoTipo: "iniciativa", recursoId: id });
}, { once: true });

(() => {
  let activeMs = 0;
  let visibleSince = document.visibilityState === "hidden" ? null : Date.now();
  let maxScrollPct = 0;
  let scrollFrame = 0;
  let engagementSent = false;

  function detectPageKind() {
    const p = location.pathname;
    if (p === "/" || p === "/index.html") return "home";
    if (p.startsWith("/noticias/") || p.endsWith("/news-details.html") || p.startsWith("/preview/noticias/materia")) return "noticia";
    if (p.startsWith("/guia")) return "guia";
    if (p.startsWith("/turismo")) return "turismo";
    if (p.startsWith("/eventos")) return "evento";
    if (p.startsWith("/iniciativas")) return "iniciativa";
    if (p.startsWith("/melhores-de-urania")) return "melhores";
    if (p.startsWith("/app")) return "app";
    return "outros";
  }

  function measureScroll() {
    scrollFrame = 0;
    try {
      const articleBody = document.querySelector(".article-copy");
      let pct = 0;
      if (articleBody && articleBody.offsetHeight > 80) {
        const rect = articleBody.getBoundingClientRect();
        const start = window.scrollY + rect.top;
        const total = Math.max(articleBody.offsetHeight, 1);
        const reached = (window.scrollY + window.innerHeight) - start;
        pct = Math.round(Math.min(100, Math.max(0, (reached / total) * 100)));
      } else {
        const docHeight = Math.max(document.documentElement.scrollHeight || 0, document.body?.scrollHeight || 0, 1);
        pct = Math.round(Math.min(100, Math.max(0, ((window.scrollY + window.innerHeight) / docHeight) * 100)));
      }
      if (pct > maxScrollPct) maxScrollPct = pct;
    } catch {}
  }

  function scheduleScrollMeasure() {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(measureScroll);
  }

  function flushEngagement() {
    if (engagementSent) return;
    const now = Date.now();
    if (visibleSince !== null) {
      activeMs += Math.max(0, now - visibleSince);
      visibleSince = null;
    }
    measureScroll();
    const duracaoSeg = Math.min(1800, Math.round(activeMs / 1000));
    if (duracaoSeg < 2) return;
    engagementSent = true;
    const tipoPagina = detectPageKind();
    const recurso = currentPageResource || (
      tipoPagina === "noticia" ? { recursoTipo: "noticia", recursoId: readInitialJson("initial-news-data")?.id || document.querySelector("[data-noticia-id]")?.dataset.noticiaId }
      : tipoPagina === "guia" ? { recursoTipo: "guia", recursoId: readInitialJson("initial-guide-data")?.id || document.querySelector(".business-page[data-guide-id]")?.dataset.guideId }
      : tipoPagina === "turismo" ? { recursoTipo: "turismo", recursoId: readInitialJson("initial-tourism-data")?.id || document.querySelector(".tourism-place[data-tourism-id]")?.dataset.tourismId }
      : null
    );
    callPublicRpc("registrar_evento_site", {
      p_tipo: "page_engagement",
      p_pagina: location.pathname,
      p_recurso_tipo: recurso?.recursoTipo || null,
      p_recurso_id: safeUuid(recurso?.recursoId),
      p_destino: null,
      p_sessao_hash: sessionId(),
      p_origem: source(),
      p_dispositivo: device(),
      p_metadados: {
        duracao_seg: duracaoSeg,
        scroll_pct: maxScrollPct,
        leitura_qualificada: duracaoSeg >= 15 && maxScrollPct >= 60,
        tipo_pagina: tipoPagina
      }
    }, { timeout: 4000, keepalive: true }).catch(() => {});
  }

  window.addEventListener("scroll", scheduleScrollMeasure, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushEngagement();
    } else if (!engagementSent) {
      visibleSince = Date.now();
    }
  });
  window.addEventListener("pagehide", flushEngagement);
  measureScroll();
})();
