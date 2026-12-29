import { DAYS, parseHours, openingState } from "/assets/js/guideHours.mjs";
import { watchGuideRecognitions } from "/assets/js/pages/guide-recognition.js";
import { cardImage } from "/assets/card-images/card-image.mjs";
import { responsiveImage } from "/assets/js/image-tools.js";
import { verifiedName } from "/assets/js/viva-verified.js";
import { callPublicRpc, fetchPublicRows, publicSupabaseConfigured } from "/assets/js/services/publicDataService.js";
import { isCatalogShowcaseEnabled, renderCatalogShowcase, bindCatalogShowcase } from "/assets/js/catalog-showcase.mjs";
import { definirMeta, gerarSlug, textoPuro } from "/assets/js/utils.js";
import { getAppDownloadConfig } from "/assets/js/services/appDownloadConfig.js";

const root = document.getElementById("guia-details");
const esc = (value = "") => String(value).replace(/[&<>'"]/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" }[char]));
const safeImage = value => /^https?:\/\//i.test(value || "") || /^\/?(?:assets|media)\//i.test(value || "") ? esc(responsiveImage(value)) : "";
const safeHttp = value => /^https?:\/\//i.test(value || "") ? esc(value) : "";
const fallbackImage = "/assets/1505 - Urania - Logo Horizontal - 1.png";
const params = new URLSearchParams(location.search);
const isPreview = location.pathname.startsWith("/preview/");
const guideListUrl = isPreview ? "/preview/guia/" : "/guia.html";
const guideDetailUrl = slug => isPreview ? `/preview/guia/empresa/?slug=${encodeURIComponent(slug)}` : `/guia/${encodeURIComponent(slug)}`;
const guideCategoryUrl = category => isPreview ? `/preview/guia/?busca=${encodeURIComponent(category)}` : `/guia/categoria/${encodeURIComponent(gerarSlug(category))}`;
const requestedSlug = params.get("slug") || location.pathname.match(/^\/guia\/([^/]+)\/?$/)?.[1] || "";
const nowIso = () => new Date().toISOString();
const truncate = (value = "", length = 115) => {
  const text = textoPuro(value || "").trim();
  return text.length > length ? `${text.slice(0, length).trim()}…` : text;
};
const icons = {
  whatsapp:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.5Z"/><path d="M9 8.5c.5 2.5 2 4 4.5 5"/></svg>',
  instagram:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.2"/><path d="M17.3 6.8h.01"/></svg>',
  share:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.6 6.8-4.2M8.6 13.4l6.8 4.2"/></svg>',
  map:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/></svg>',
  phone:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h3l1 5-2 1c1 3 3 5 6 6l1-2 5 1v3c0 2-2 4-4 4C9 20 4 15 3 7c0-2 2-4 4-4Z"/></svg>',
  globe:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  clock:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  pin:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  arrow:'<span aria-hidden="true">→</span>'
};

function instagramUrl(value) {
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return safeHttp(value);
  const handle = String(value).replace(/^@/, "").replace(/[^a-z0-9._]/gi, "");
  return handle ? `https://instagram.com/${handle}` : "";
}

function mapsUrl(item) {
  if (safeHttp(item.mapa_url)) return safeHttp(item.mapa_url);
  const query = [item.nome, item.endereco, "Urânia SP"].filter(Boolean).join(" ");
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : "";
}

function gallery(item) {
  let raw = item.galeria_urls;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch { raw = raw.split(/[\n,]/); }
  }
  return [item.imagem_url, ...(Array.isArray(raw) ? raw : [])]
    .map(value => safeImage(typeof value === "string" ? value : value?.url || value?.imagem_url))
    .filter((value, index, list) => value && list.indexOf(value) === index)
    .slice(0, 5);
}

function hoursMarkup(item) {
  const hours = parseHours(item.opening_hours);
  if (hours.length) return `<div class="hours-list">${DAYS.map(([key, label]) => {
    const day = hours.find(entry => entry.key === key);
    const value = !day || day.closed ? "Fechado" : day.allDay ? "24 horas" : day.periods.map(period => `${period[0]}–${period[1]}`).join(" / ");
    return `<div><span>${label}</span><strong>${esc(value)}</strong></div>`;
  }).join("")}${item.opening_hours_note ? `<p>${esc(item.opening_hours_note)}</p>` : ""}</div>`;
  return item.horario ? `<p class="hours-simple">${esc(item.horario)}</p>${item.opening_hours_note ? `<p class="hours-note">${esc(item.opening_hours_note)}</p>` : ""}` : "";
}

function companyCard(item) {
  const image = safeImage(cardImage(item.imagem_url));
  return `<a class="related-company" href="${guideDetailUrl(item.slug || item.id)}">${image ? `<img src="${image}" alt="${esc(item.nome)}" width="360" height="250" loading="lazy">` : `<span class="related-placeholder">Eu Amo Urânia</span>`}<div><small>${esc(item.categoria_nome || "Guia")}</small><h3>${verifiedName(esc(item.nome), item.verificado)}</h3><p>${esc(truncate(item.descricao || item.endereco, 80))}</p><span>Ver empresa ${icons.arrow}</span></div></a>`;
}

function tourismCard(item) {
  const image = safeImage(cardImage(item.imagem_url));
  return `<a class="related-tourism" href="/turismo/${encodeURIComponent(item.slug || item.id)}">${image ? `<img src="${image}" alt="" width="420" height="300" loading="lazy">` : ""}<div><small>Descubra Urânia</small><h3>${esc(item.nome)}</h3><span>Conhecer ${icons.arrow}</span></div></a>`;
}

function newsCard(item, index) {
  const image = safeImage(cardImage(item.imagem_url));
  return `<a class="related-news-card${index === 0 ? " is-featured" : ""}" href="/noticias/${encodeURIComponent(item.slug)}">${image ? `<img src="${image}" alt="" width="520" height="330" loading="lazy">` : ""}<div><small>${esc(item.categoria_nome || "Notícias")}</small><h3>${esc(item.titulo)}</h3><p>${esc(truncate(item.resumo || item.conteudo_html, 95))}</p><span>Ler notícia ${icons.arrow}</span></div></a>`;
}

async function relatedData(item) {
  const [companies, tourism, news] = await Promise.all([
    fetchPublicRows("guia_comercial", { select:"id,nome,slug,descricao,imagem_url,categoria_nome,endereco,recomendado,verificado", status:"eq.publicado", id:`neq.${item.id}`, ...(item.categoria_nome ? { categoria_nome:`eq.${item.categoria_nome}` } : {}), order:"recomendado.desc,nome.asc", limit:"3" }, { ttl:180000 }).catch(() => []),
    fetchPublicRows("turismo", { select:"id,nome,slug,descricao,imagem_url", status:"eq.publicado", order:"destaque.desc,nome.asc", limit:"3" }, { ttl:180000 }).catch(() => []),
    fetchPublicRows("noticias", { select:"id,titulo,slug,resumo,conteudo_html,imagem_url,categoria_nome,publicado_em", status:"eq.publicado", publicado_em:`lte.${nowIso()}`, order:"publicado_em.desc", limit:"3" }, { ttl:180000 }).catch(() => [])
  ]);
  return { companies, tourism, news };
}

function sectionHeading(kicker, title, description = "", link = "") {
  return `<header class="detail-section-heading"><div><p>${esc(kicker)}</p><h2>${esc(title)}</h2>${description ? `<span>${esc(description)}</span>` : ""}</div>${link ? `<a href="${link}">Ver tudo ${icons.arrow}</a>` : ""}</header>`;
}

function addStructuredData(item, image, canonical) {
  const data = { "@context":"https://schema.org", "@type":"LocalBusiness", name:item.nome, image, url:canonical, description:textoPuro(item.descricao || ""), address:item.endereco || undefined, telephone:item.telefone || item.whatsapp || undefined, sameAs:[instagramUrl(item.instagram), safeHttp(item.facebook), safeHttp(item.site)].filter(Boolean) };
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.id = "guide-detail-structured-data";
  script.textContent = JSON.stringify(data);
  document.head.appendChild(script);
}

async function loadItem() {
  const initial=document.getElementById("initial-guide-data");
  if(initial && root.querySelector('.business-page[data-server-rendered="true"]')){
    try {
      const item=JSON.parse(initial.textContent);
      if(item?.id && (!requestedSlug || item.slug===requestedSlug || item.id===requestedSlug))return item;
    } catch(error) { console.warn("Dados iniciais da empresa inválidos",error); }
  }
  if (requestedSlug) {
    const query = /^[0-9a-f-]{20,}$/i.test(requestedSlug) ? { id:`eq.${requestedSlug}` } : { slug:`eq.${requestedSlug}` };
    return (await fetchPublicRows("guia_comercial", { select:"*,verificado", ...query, status:"eq.publicado", limit:"1" }))[0];
  }
  return (await fetchPublicRows("guia_comercial", { select:"*,verificado", status:"eq.publicado", order:"recomendado.desc,nome.asc", limit:"1" }))[0];
}

function hydrateServerBusiness(item) {
  const canonical=`https://euamourania.com.br/guia/${encodeURIComponent(item.slug || item.id)}`;
  const state=openingState(parseHours(item.opening_hours));
  if(state){
    root.querySelector(".opening-quick")?.remove();
    const node=root.querySelector(".opening-state") || document.createElement("div");
    node.className=`opening-state ${state.open ? "is-open" : "is-closed"}`;
    node.innerHTML=`<i></i><strong>${state.label}</strong>${state.detail ? `<span>${esc(state.detail)}</span>` : ""}`;
    if(!node.isConnected)root.querySelector(".business-address, .business-actions")?.before(node);
  }
  const hours=root.querySelector(".hours-panel");
  if(hours && parseHours(item.opening_hours).length && !hours.querySelector(".hours-list")){
    hours.querySelector(".hours-simple")?.remove();
    hours.insertAdjacentHTML("beforeend",hoursMarkup(item));
  }
  root.querySelectorAll(".gallery-thumb").forEach(button=>button.addEventListener("click",()=>{
    const image=root.querySelector("#business-main-image");
    if(image)image.src=button.dataset.image;
    root.querySelectorAll(".gallery-thumb").forEach(other=>other.classList.toggle("active",other===button));
  }));
  root.querySelector("#share-business")?.addEventListener("click",async event=>{
    const button = event.currentTarget;
    try {
      if(navigator.share)return await navigator.share({title:`${item.nome} | Guia Eu Amo Urânia`,text:item.descricao || `Conheça ${item.nome}.`,url:canonical});
      await navigator.clipboard.writeText(canonical);
      button.classList.add("copied");
      const label = button.querySelector("span");
      if (label) { label.textContent = "Copiado!"; window.setTimeout(() => { label.textContent = "Compartilhar"; button.classList.remove("copied"); }, 2500); }
    } catch { location.href=`https://wa.me/?text=${encodeURIComponent(`${item.nome} no Guia Eu Amo Urânia: ${canonical}`)}`; }
  });
  window.dispatchEvent(new CustomEvent("guia:renderizado",{detail:{id:item.id}}));
  scheduleCatalogShowcase(item);
  scheduleSecondaryWork(() => {
    relatedData(item).then(related=>{
      const target=root.querySelector("#guide-related-ssr"); if(!target)return;
      target.innerHTML=`${related.companies.length ? `<section class="detail-related detail-container">${sectionHeading("Mais no Guia",`Outras opções em ${item.categoria_nome || "Urânia"}`,"Empresas e serviços que também podem ajudar você.",guideListUrl)}<div class="company-related-grid">${related.companies.map(companyCard).join("")}</div></section>` : ""}${related.tourism.length ? `<section class="tourism-related"><div class="detail-container">${sectionHeading("Descubra Urânia","Tem sempre algo para conhecer.","Lugares, sabores e experiências perto de você.","/turismo.html")}<div class="tourism-related-grid">${related.tourism.map(tourismCard).join("")}</div></div></section>` : ""}${related.news.length ? `<section class="detail-related detail-container">${sectionHeading("Agora em Urânia","O que está acontecendo na cidade.","Informação local, direta e feita para quem vive aqui.","/news/")}<div class="news-related-grid">${related.news.map(newsCard).join("")}</div></section>` : ""}`;
    }).catch(error=>console.warn("Conteúdos relacionados indisponíveis",error));
  });
}

async function render() {
  const hasServerContent=Boolean(root.querySelector('.business-page[data-server-rendered="true"]'));
  if (!hasServerContent && !publicSupabaseConfigured()) { root.innerHTML = '<p class="detail-error">Configure o Supabase para carregar a empresa.</p>'; return; }
  try {
    const item = await loadItem();
    if (!item) { if (!hasServerContent) root.innerHTML = '<p class="detail-error">Empresa não encontrada.</p>'; return; }
    if(hasServerContent){
      hydrateServerBusiness(item);
      return;
    }
    const related = await relatedData(item);
    const images = gallery(item);
    const mainImage = images[0] || fallbackImage;
    const whatsappDigits = String(item.whatsapp || "").replace(/\D/g, "");
    const whatsapp = whatsappDigits ? `https://wa.me/${whatsappDigits}` : "";
    const instagram = instagramUrl(item.instagram);
    const map = mapsUrl(item);
    const phoneDigits = String(item.telefone || "").replace(/[^\d+]/g, "");
    const site = safeHttp(item.site), facebook = safeHttp(item.facebook);
    const structuredHours = parseHours(item.opening_hours);
    const state = openingState(structuredHours);
    const canonical = `https://euamourania.com.br/guia/${encodeURIComponent(item.slug || item.id)}`;
    const absoluteImage = new URL(mainImage, location.origin).href;
    const description = textoPuro(item.seo_descricao || item.descricao || `${item.nome} no Guia do Eu Amo Urânia.`).slice(0, 160);
    definirMeta({ titulo:`${item.seo_titulo || item.nome} | Guia Eu Amo Urânia`, descricao:description, imagem:absoluteImage, url:canonical });
    addStructuredData(item, absoluteImage, canonical);

    root.innerHTML = `<article class="business-page" data-guide-id="${esc(item.id)}">
      <nav class="business-breadcrumb detail-container" aria-label="Navegação estrutural"><a href="/">Início</a><span aria-hidden="true">/</span><a href="${guideListUrl}">Guia</a><span aria-hidden="true">/</span><span aria-current="page">${esc(item.nome)}</span></nav>
      <section class="business-hero detail-container">
        <div class="business-media">
          <img id="business-main-image" src="${mainImage}" alt="${esc(item.nome)}" width="850" height="700" fetchpriority="high" decoding="async">
          ${images.length > 1 ? `<div class="business-gallery" aria-label="Galeria de ${esc(item.nome)}">${images.map((image, index) => `<button type="button" class="gallery-thumb${index === 0 ? " active" : ""}" data-image="${image}" aria-label="Ver imagem ${index + 1}"><img src="${image}" alt="" width="72" height="72" loading="lazy"></button>`).join("")}</div>` : ""}
        </div>
        <div class="business-intro">
          <div class="business-badges">${item.categoria_nome ? `<a href="${guideCategoryUrl(item.categoria_nome)}">${esc(item.categoria_nome)}</a>` : ""}${item.recomendado_editorial || item.recomendado ? `<strong>Recomendado</strong>` : ""}</div>
          <p class="business-kicker">Guia de Urânia</p>
          <h1>${verifiedName(esc(item.nome), item.verificado)}</h1>
          ${item.descricao ? `<p class="business-summary">${esc(item.descricao)}</p>` : ""}
          ${state ? `<div class="opening-state ${state.open ? "is-open" : "is-closed"}"><i></i><strong>${state.label}</strong>${state.detail ? `<span>${state.detail}</span>` : ""}</div>` : item.horario ? `<div class="opening-quick">${icons.clock}<span>${esc(item.horario)}</span></div>` : ""}
          ${item.endereco ? `<p class="business-address">${icons.pin}<span>${esc(item.endereco)}</span></p>` : ""}
          <div class="business-actions">
            ${whatsapp ? `<a class="primary-action" href="${whatsapp}" target="_blank" rel="noopener">${icons.whatsapp}<span>Chamar no WhatsApp</span>${icons.arrow}</a>` : phoneDigits ? `<a class="primary-action phone-primary" href="tel:${esc(phoneDigits)}">${icons.phone}<span>Ligar agora</span>${icons.arrow}</a>` : ""}
            <div class="secondary-actions">${instagram ? `<a href="${instagram}" target="_blank" rel="noopener">${icons.instagram}<span>Instagram</span></a>` : ""}${map ? `<a href="${map}" target="_blank" rel="noopener">${icons.map}<span>Mapa</span></a>` : ""}${phoneDigits ? `<a href="tel:${esc(phoneDigits)}">${icons.phone}<span>Ligar</span></a>` : ""}<button id="share-business" type="button">${icons.share}<span>Compartilhar</span></button></div>
          </div>
        </div>
      </section>

      <section class="business-information detail-container">
        <div class="info-copy">
          <p class="section-kicker">Informações úteis</p>
          <h2>Tudo para chegar e falar com facilidade.</h2>
          ${item.endereco ? `<div class="info-block"><span>${icons.pin}</span><div><small>Endereço</small><strong>${esc(item.endereco)}</strong>${map ? `<a href="${map}" target="_blank" rel="noopener">Abrir no mapa ${icons.arrow}</a>` : ""}</div></div>` : ""}
          <div class="contact-links" aria-label="Canais da empresa">${phoneDigits ? `<a href="tel:${esc(phoneDigits)}">${icons.phone}<span><strong>Telefone</strong><small>${esc(item.telefone)}</small></span></a>` : ""}${site ? `<a href="${site}" target="_blank" rel="noopener">${icons.globe}<span><strong>Site</strong><small>Visitar</small></span></a>` : ""}${instagram ? `<a href="${instagram}" target="_blank" rel="noopener">${icons.instagram}<span><strong>Instagram</strong><small>Abrir perfil</small></span></a>` : ""}${facebook ? `<a href="${facebook}" target="_blank" rel="noopener">${icons.globe}<span><strong>Facebook</strong><small>Abrir página</small></span></a>` : ""}</div>
        </div>
        ${structuredHours.length || item.horario ? `<aside class="hours-panel"><div class="hours-title">${icons.clock}<div><p>Horários</p><h2>Quando encontrar aberto</h2></div></div>${hoursMarkup(item)}</aside>` : ""}
      </section>

      <section class="guide-owner-cta detail-container" aria-labelledby="guide-owner-cta-title">
        <div class="guide-owner-cta-card">
          <div class="guide-owner-cta-copy">
            <h2 id="guide-owner-cta-title">Esta empresa é sua?</h2>
            <p>Atualize horários, fotos e informações grátis ou ganhe destaque no Guia Comercial e no aplicativo Viva Urânia.</p>
          </div>
          <div class="guide-owner-cta-actions">
            <a class="guide-owner-cta-primary" href="/divulgue?empresa=${encodeURIComponent(item.nome || "")}&slug=${encodeURIComponent(item.slug || item.id)}&origem=guia-proprietario#adesao" data-guide-owner-cta="divulgue">Atualizar ou destacar ${icons.arrow}</a>
            <a class="guide-owner-cta-secondary" href="/app/seja-parceiro?empresa=${encodeURIComponent(item.nome || "")}&origem=guia-proprietario" data-guide-owner-cta="app">Plano Parceiro do App</a>
          </div>
        </div>
      </section>

      ${related.companies.length ? `<section class="detail-related detail-container">${sectionHeading("Mais no Guia", `Outras opções em ${item.categoria_nome || "Urânia"}`, "Empresas e serviços que também podem ajudar você.", guideListUrl)}<div class="company-related-grid">${related.companies.map(companyCard).join("")}</div></section>` : ""}
      ${related.tourism.length ? `<section class="tourism-related"><div class="detail-container">${sectionHeading("Descubra Urânia", "Tem sempre algo para conhecer.", "Lugares, sabores e experiências perto de você.", "/turismo.html")}<div class="tourism-related-grid">${related.tourism.map(tourismCard).join("")}</div></div></section>` : ""}
      ${related.news.length ? `<section class="detail-related detail-container">${sectionHeading("Agora em Urânia", "O que está acontecendo na cidade.", "Informação local, direta e feita para quem vive aqui.", "/news/")}<div class="news-related-grid">${related.news.map(newsCard).join("")}</div></section>` : ""}
    </article>`;

    root.querySelectorAll(".gallery-thumb").forEach(button => button.addEventListener("click", () => {
      const image = document.getElementById("business-main-image");
      if (image) image.src = button.dataset.image;
      root.querySelectorAll(".gallery-thumb").forEach(item => item.classList.toggle("active", item === button));
    }));
    document.getElementById("share-business")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      try {
        if (navigator.share) return await navigator.share({ title:`${item.nome} | Guia Eu Amo Urânia`, text:item.descricao || `Conheça ${item.nome}.`, url:canonical });
        await navigator.clipboard.writeText(canonical);
        button.classList.add("copied");
        const label = button.querySelector("span");
        if (label) { label.textContent = "Copiado!"; window.setTimeout(() => { label.textContent = "Compartilhar"; button.classList.remove("copied"); }, 2500); }
      } catch { location.href = `https://wa.me/?text=${encodeURIComponent(`${item.nome} no Guia Eu Amo Urânia: ${canonical}`)}`; }
    });
    window.dispatchEvent(new CustomEvent("guia:renderizado", { detail:{ id:item.id } }));
    scheduleCatalogShowcase(item);
  } catch (error) {
    console.error(error);
    if (!hasServerContent) root.innerHTML = '<p class="detail-error">Não foi possível carregar esta empresa.</p>';
  }
}

const header = document.querySelector(".site-header");
const menu = document.getElementById("menu-principal");
const menuButton = header?.querySelector(".menu-toggle");
const searchTrigger = header?.querySelector(".search-trigger");
const searchForm = header?.querySelector(".header-search-form");
const searchInput = document.getElementById("header-search-input");
const closeSearch = () => { header?.classList.remove("search-open"); searchTrigger?.setAttribute("aria-expanded", "false"); };
searchTrigger?.addEventListener("click", () => { menu?.classList.remove("is-open"); menuButton?.setAttribute("aria-expanded", "false"); header?.classList.add("search-open"); searchTrigger.setAttribute("aria-expanded", "true"); setTimeout(() => searchInput?.focus(), 180); });
menuButton?.addEventListener("click", () => { const open = menuButton.getAttribute("aria-expanded") !== "true"; menuButton.setAttribute("aria-expanded", String(open)); menu?.classList.toggle("is-open", open); });
header?.querySelector(".header-search-close")?.addEventListener("click", closeSearch);
document.addEventListener("keydown", event => { if (event.key === "Escape") closeSearch(); });
document.querySelectorAll("#year").forEach(element => { element.textContent = new Date().getFullYear(); });
getAppDownloadConfig().then(app => document.querySelectorAll("[data-app-download]:not(.app-shortcut)").forEach(link => { link.href = app.googlePlayUrl || app.appStoreUrl || app.appPageUrl || "/app.html"; })).catch(() => {});

function scheduleCatalogShowcase(item) {
  if (!item?.id || !publicSupabaseConfigured()) return;
  const tryMount = async cfg => {
    if (!isCatalogShowcaseEnabled(cfg) || root.querySelector("[data-guide-catalog-showcase]")) return;
    try {
      const catalogs = await callPublicRpc("obter_vitrine_catalogos_empresa", { p_empresa_id: item.id });
      if (!Array.isArray(catalogs) || !catalogs.length || root.querySelector("[data-guide-catalog-showcase]")) return;
      if (!document.querySelector("link[data-catalog-showcase-css]")) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/assets/css/catalog-showcase.css";
        link.dataset.catalogShowcaseCss = "true";
        document.head.append(link);
      }
      const section = document.createElement("section");
      section.className = "detail-container";
      section.dataset.guideCatalogShowcase = "true";
      section.innerHTML = catalogs.map(doc => `<div class="guide-catalog-showcase-wrap">${renderCatalogShowcase(doc, {
        companyName: item.nome || "",
        whatsapp: item.whatsapp || ""
      })}</div>`).join("");
      const anchor = root.querySelector(".guide-owner-cta") || root.querySelector(".detail-related");
      if (anchor) anchor.before(section);
      else root.querySelector(".business-page")?.append(section);
      section.querySelectorAll(".guide-catalog-showcase-wrap").forEach(wrap => bindCatalogShowcase(wrap));
    } catch {}
  };
  if (window.__siteConfig) {
    tryMount(window.__siteConfig);
  } else {
    window.addEventListener("siteconfig:ready", event => tryMount(event.detail), { once: true });
  }
}

function configureNewsletter() {
  const signup = document.querySelector(".newsletter-signup");
  if (!signup || signup.dataset.detailReady === "true") return Boolean(signup);
  signup.dataset.detailReady = "true";
  const title = signup.querySelector("h2");
  const description = signup.querySelector(".newsletter-box > div > p:last-child");
  const name = signup.querySelector('input[name="nome"]');
  if (title) title.textContent = "Urânia direto no seu e-mail.";
  if (description) description.textContent = "Receba notícias importantes, novidades da cidade e conteúdos do Eu Amo Urânia.";
  if (name) { name.placeholder = "Seu nome (opcional)"; name.required = false; }
  return true;
}

function scheduleSecondaryWork(callback) {
  const run = () => {
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(() => callback(), { timeout: 1400 });
    } else {
      window.setTimeout(callback, 220);
    }
  };
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
}

render().then(() => {
  scheduleSecondaryWork(() => {
    watchGuideRecognitions(root);
    Promise.allSettled([
      import("../banners-preview.js"),
      import("/assets/js/pages/analytics-page.js"),
      import("/assets/js/pages/google-analytics-page.js"),
      import("/assets/js/pages/site-config-page.js"),
      import("/assets/js/pages/newsletter-public.js"),
      import("/assets/js/pages/smart-app-banner.js"),
      import("/assets/js/pages/error-monitor.js")
    ]).then(() => {
      if (configureNewsletter()) return;
      const observer = new MutationObserver(() => { if (configureNewsletter()) observer.disconnect(); });
      observer.observe(document.body, { childList:true, subtree:true });
      setTimeout(() => observer.disconnect(), 10000);
    });
  });
});
