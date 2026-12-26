// Vitrine reutilizável de Catálogos (Eu Amo Urânia / Viva Urânia).
// IMPORTANTE: Exibição pública permanece DESATIVADA por padrão até revisão e confirmação explícita.
export const VITRINE_CATALOGOS_PUBLICA_ATIVA = false;

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;"
}[char]));

const safeHttpsImage = url => /^https:\/\/[^\s"'<>]+$/i.test(String(url || "").trim()) ? esc(String(url).trim()) : "";

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

export function formatCentsBrl(cents) {
  if (cents == null || !Number.isFinite(Number(cents))) return "";
  return brlFormatter.format(Number(cents) / 100);
}

export function isCatalogShowcaseEnabled(siteConfig = null) {
  if (VITRINE_CATALOGOS_PUBLICA_ATIVA) return true;
  if (!siteConfig) return false;
  const raw = typeof siteConfig === "object" ? siteConfig.catalogos_vitrine_publica : siteConfig;
  return String(raw || "").trim().toLowerCase() === "true";
}

function visibleCategories(catalog, { includeInactive = false } = {}) {
  const categories = Array.isArray(catalog?.categories) ? catalog.categories : [];
  return [...categories]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(cat => {
      const products = (Array.isArray(cat.products) ? cat.products : [])
        .filter(prod => includeInactive || prod.status === "ativo")
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      return { ...cat, products };
    })
    .filter(cat => (includeInactive || cat.active !== false) && cat.products.length > 0);
}

function productPriceSummary(product) {
  if (product.price_mode === "variacoes") {
    const availableVariants = (product.variants || []).filter(v => v.available !== false);
    const pool = availableVariants.length ? availableVariants : (product.variants || []);
    const effective = pool
      .map(v => v.promo_price_cents ?? v.price_cents)
      .filter(v => Number.isFinite(v));
    if (!effective.length) return { main: "Consulte opções", original: "", prefix: "" };
    const min = Math.min(...effective);
    const max = Math.max(...effective);
    return {
      prefix: min !== max ? "A partir de" : "",
      main: formatCentsBrl(min),
      original: ""
    };
  }
  const hasPromo = product.promo_price_cents != null && product.price_cents != null && product.promo_price_cents < product.price_cents;
  return {
    prefix: product.price_mode === "a_partir" ? "A partir de" : "",
    main: formatCentsBrl(hasPromo ? product.promo_price_cents : product.price_cents),
    original: hasPromo ? formatCentsBrl(product.price_cents) : ""
  };
}

function renderProductCard(product, { whatsappDigits = "", companyName = "", previewMode = false } = {}) {
  const primaryImage = safeHttpsImage(product.images?.[0]?.url);
  const alt = esc(product.images?.[0]?.alt || product.name || "Produto");
  const price = productPriceSummary(product);
  const unavailable = product.availability === "indisponivel" || product.status === "inativo";
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const groups = Array.isArray(product.option_groups) ? product.option_groups : [];
  const monogram = esc(String(product.name || "P").trim().slice(0, 1).toUpperCase() || "P");

  const whatsappText = encodeURIComponent(
    `Olá${companyName ? `, ${companyName}` : ""}! Vi "${product.name}" no catálogo do Eu Amo Urânia / Viva Urânia e gostaria de saber mais.`
  );
  const whatsappHref = whatsappDigits ? `https://wa.me/${whatsappDigits}?text=${whatsappText}` : "";

  return `<article class="viva-showcase-card${unavailable ? " is-unavailable" : ""}" data-showcase-product="${esc(product.key)}">
    <div class="viva-showcase-media">
      ${primaryImage
        ? `<img src="${primaryImage}" alt="${alt}" loading="lazy" decoding="async">`
        : `<div class="viva-showcase-placeholder" aria-hidden="true"><span>${monogram}</span></div>`}
      ${price.original ? `<span class="viva-showcase-badge is-promo">Oferta</span>` : ""}
      ${unavailable ? `<span class="viva-showcase-badge is-muted">${product.status === "inativo" ? "Oculto (inativo)" : "Indisponível"}</span>` : ""}
    </div>
    <div class="viva-showcase-body">
      <div class="viva-showcase-head">
        <h4>${esc(product.name || "Produto sem nome")}</h4>
        <div class="viva-showcase-price">
          ${price.prefix ? `<small>${esc(price.prefix)}</small>` : ""}
          ${price.original ? `<s>${esc(price.original)}</s>` : ""}
          <strong>${esc(price.main || "Sob consulta")}</strong>
        </div>
      </div>
      ${product.description ? `<p class="viva-showcase-desc">${esc(product.description)}</p>` : ""}
      ${variants.length ? `<div class="viva-showcase-variants" aria-label="Variações">
        ${variants.slice(0, 6).map(v => {
          const vPrice = formatCentsBrl(v.promo_price_cents ?? v.price_cents);
          return `<span class="viva-showcase-chip${v.available === false ? " is-off" : ""}">${esc(v.name || Object.values(v.attributes || {}).join(" / "))}${vPrice ? ` · ${esc(vPrice)}` : ""}</span>`;
        }).join("")}
        ${variants.length > 6 ? `<span class="viva-showcase-chip">+${variants.length - 6} opções</span>` : ""}
      </div>` : ""}
      ${groups.length ? `<details class="viva-showcase-groups">
        <summary>Opções e adicionais (${groups.length})</summary>
        <div class="viva-showcase-groups-list">
          ${groups.map(group => `<div class="viva-showcase-group">
            <strong>${esc(group.name)}</strong>
            <small>${group.min > 0 ? `Obrigatório (mín. ${group.min}, máx. ${group.max})` : `Opcional (até ${group.max})`}</small>
            <ul>${(group.options || []).filter(o => previewMode || o.available !== false).map(opt => `<li><span>${esc(opt.name)}${opt.available === false ? " (indisponível)" : ""}</span><b>${opt.price_cents > 0 ? `+ ${esc(formatCentsBrl(opt.price_cents))}` : "Incluso"}</b></li>`).join("")}</ul>
          </div>`).join("")}
        </div>
      </details>` : ""}
      ${whatsappHref && !unavailable ? `<div class="viva-showcase-cta"><a href="${whatsappHref}" target="_blank" rel="noopener">Pedir no WhatsApp →</a></div>` : ""}
    </div>
  </article>`;
}

export function renderCatalogShowcase(doc, options = {}) {
  const catalog = doc?.catalog || doc || {};
  const includeInactive = Boolean(options.includeInactive);
  const previewMode = Boolean(options.previewMode);
  const companyName = options.companyName || "";
  const whatsappDigits = String(options.whatsapp || "").replace(/\D/g, "");
  const categories = visibleCategories(catalog, { includeInactive });
  const totalProducts = categories.reduce((sum, cat) => sum + cat.products.length, 0);

  if (!categories.length) {
    return `<section class="viva-catalog-showcase is-empty" data-catalog-showcase>
      ${previewMode ? `<div class="viva-showcase-preview-banner"><strong>Pré-visualização interna</strong><span>Vitrine pública desativada — nenhum item está publicado no site ou no aplicativo.</span></div>` : ""}
      <div class="viva-showcase-empty">
        <h3>${esc(catalog.name || "Catálogo")}</h3>
        <p>Nenhum produto ativo disponível para exibição nesta vitrine.</p>
      </div>
    </section>`;
  }

  return `<section class="viva-catalog-showcase" data-catalog-showcase>
    ${previewMode ? `<div class="viva-showcase-preview-banner">
      <div><strong>Pré-visualização interna da vitrine</strong><span>Status atual do catálogo: <b>${esc(catalog.status || "rascunho")}</b> · Exibição pública desativada até aprovação.</span></div>
      <small>${categories.length} categoria(s) · ${totalProducts} item(ns) visíveis</small>
    </div>` : ""}
    <header class="viva-showcase-header">
      <div>
        <p class="viva-showcase-kicker">Catálogo &amp; Vitrine${companyName ? ` · ${esc(companyName)}` : ""}</p>
        <h3>${esc(catalog.name || "Catálogo de produtos")}</h3>
        ${catalog.description ? `<p class="viva-showcase-subtitle">${esc(catalog.description)}</p>` : ""}
      </div>
      <label class="viva-showcase-search">
        <span class="sr-only">Buscar no catálogo</span>
        <input type="search" data-showcase-search placeholder="Buscar item no catálogo…" autocomplete="off">
      </label>
    </header>
    ${categories.length > 1 ? `<div class="viva-showcase-tabs" role="tablist" aria-label="Categorias do catálogo">
      <button type="button" class="is-active" data-showcase-cat="">Todas (${totalProducts})</button>
      ${categories.map(cat => `<button type="button" data-showcase-cat="${esc(cat.key)}">${esc(cat.name)} (${cat.products.length})</button>`).join("")}
    </div>` : ""}
    <div class="viva-showcase-sections">
      ${categories.map(cat => `<section class="viva-showcase-category" data-showcase-section="${esc(cat.key)}">
        <div class="viva-showcase-cat-head"><h4>${esc(cat.name)}</h4><span>${cat.products.length} ${cat.products.length === 1 ? "item" : "itens"}</span></div>
        <div class="viva-showcase-grid">
          ${cat.products.map(prod => renderProductCard(prod, { whatsappDigits, companyName, previewMode })).join("")}
        </div>
      </section>`).join("")}
    </div>
    <p class="viva-showcase-no-match" data-showcase-empty hidden>Nenhum item encontrado para esta busca.</p>
  </section>`;
}

export function bindCatalogShowcase(container) {
  const root = container?.querySelector?.("[data-catalog-showcase]") || container;
  if (!root) return;
  let activeCategory = "";
  let query = "";

  const normalize = val => String(val || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

  function syncFilter() {
    let visibleCount = 0;
    root.querySelectorAll("[data-showcase-section]").forEach(section => {
      const catKey = section.getAttribute("data-showcase-section") || "";
      const catMatch = !activeCategory || catKey === activeCategory;
      let sectionMatches = 0;
      section.querySelectorAll("[data-showcase-product]").forEach(card => {
        const textMatch = !query || normalize(card.textContent).includes(query);
        const show = catMatch && textMatch;
        card.hidden = !show;
        if (show) {
          sectionMatches += 1;
          visibleCount += 1;
        }
      });
      section.hidden = sectionMatches === 0;
    });
    const emptyEl = root.querySelector("[data-showcase-empty]");
    if (emptyEl) emptyEl.hidden = visibleCount > 0;
  }

  root.querySelectorAll("[data-showcase-cat]").forEach(btn => {
    btn.addEventListener("click", () => {
      activeCategory = btn.getAttribute("data-showcase-cat") || "";
      root.querySelectorAll("[data-showcase-cat]").forEach(other => other.classList.toggle("is-active", other === btn));
      syncFilter();
    });
  });

  root.querySelector("[data-showcase-search]")?.addEventListener("input", event => {
    query = normalize(event.target.value);
    syncFilter();
  });
}
