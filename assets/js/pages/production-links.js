import { awardFromPreview, awardPath, awardPreviewBase } from "../melhoresRoutes.mjs";

const routeMap = new Map([
  ["/preview/home/", "/"], ["/preview/noticias/", "/news/"], ["/preview/guia/", "/guia.html"],
  ["/preview/turismo/", "/turismo.html"], ["/preview/agenda/", "/eventos/"], ["/preview/urania/", "/urania/"],
  [`${awardPreviewBase}/`, awardPath()], ["/preview/iniciativas/", "/iniciativas/"],
  ["/preview/busca/", "/buscar.html"], ["/preview/quem-somos/", "/quem-somos.html"],
  ["/preview/colabore/", "/colabore/"], ["/preview/divulgue/", "/divulgue"],
  ["/preview/cadastrar-empresa/", "/cadastrar-empresa.html"], ["/preview/cadastrar-evento/", "/cadastrar-evento.html"],
  ["/preview/links/", "/links"], ["/preview/noticias/sobre-publicacoes/", "/news/sobre-publicacoes/"],
  ["/preview/noticias/politica-editorial/", "/news/politica-editorial/"],
  ["/preview/noticias/correcoes-transparencia-contato/", "/news/correcoes-transparencia-contato/"],
  ["/preview/termos/", "/termos-de-servico.html"], ["/preview/privacidade/", "/politica-de-privacidade.html"],
  ["/preview/descadastrar/", "/descadastrar.html"]
]);

function dynamicRoute(url) {
  const slug = url.searchParams.get("slug") || "";
  const year = url.searchParams.get("ano") || "";
  const category = url.searchParams.get("categoria") || "";
  if (url.pathname === "/preview/noticias/materia/" && slug) return `/noticias/${encodeURIComponent(slug)}`;
  if (url.pathname === "/preview/guia/empresa/" && slug) return `/guia/${encodeURIComponent(slug)}`;
  if (url.pathname === "/preview/turismo/local/" && slug) return `/turismo/${encodeURIComponent(slug)}`;
  if (url.pathname === "/preview/iniciativas/detalhe/" && slug) return `/iniciativas/${encodeURIComponent(slug)}`;
  if (url.pathname === "/preview/agenda/evento/" && slug) return `/eventos/agenda/${encodeURIComponent(slug)}`;
  if (url.pathname === "/preview/agenda/tradicao/" && slug) return `/eventos/${encodeURIComponent(slug)}`;
  if (url.pathname === "/preview/agenda/edicao/" && slug && year) return `/eventos/${encodeURIComponent(slug)}/${encodeURIComponent(year)}`;
  if (url.pathname === "/preview/categorias/" && category) return `/news/${encodeURIComponent(category)}/`;
  return awardFromPreview(url);
}

function productionUrl(value) {
  if (!value || !value.includes("/preview/")) return value;
  try {
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin) return value;
    const dynamic = dynamicRoute(url);
    const mapped = dynamic || routeMap.get(url.pathname);
    if (!mapped) return value;
    const output = new URL(mapped, location.origin);
    if (!dynamic) output.search = url.search;
    output.hash = url.hash;
    return `${output.pathname}${output.search}${output.hash}`;
  } catch { return value; }
}

function rewriteLinks(root = document) {
  root.querySelectorAll?.("a[href]").forEach(link => {
    const next = productionUrl(link.getAttribute("href"));
    if (next !== link.getAttribute("href")) link.setAttribute("href", next);
  });
  root.querySelectorAll?.("form[action]").forEach(form => {
    const next = productionUrl(form.getAttribute("action"));
    if (next !== form.getAttribute("action")) form.setAttribute("action", next);
  });
  root.querySelectorAll?.("a .viva-verified[tabindex]").forEach(badge => {
    badge.removeAttribute("tabindex");
  });
}

rewriteLinks();
new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
  if (node.nodeType === Node.ELEMENT_NODE) rewriteLinks(node);
}))).observe(document.documentElement, { childList: true, subtree: true });

function enhancePortalHeader() {
  const header = document.querySelector(".site-header");
  if (!header || header.dataset.portalHeaderEnhanced) return;
  header.dataset.portalHeaderEnhanced = "1";
  const menu = header.querySelector(".main-nav");
  if (menu && header.querySelector(".app-shortcut") && !menu.querySelector(".mobile-nav-app")) {
    const appLink = document.createElement("a");
    appLink.className = "mobile-nav-app";
    appLink.href = "/app";
    appLink.innerHTML = '<img src="/assets/viva-origem-colorido.svg" alt="" width="20" height="20"><span>Viva Urânia</span>';
    menu.append(appLink);
  }
  const desktopQuery = window.matchMedia?.("(min-width: 1021px)");
  const syncSrOnlyNavLinks = () => {
    const hideFromTab = Boolean(desktopQuery?.matches && !menu?.classList.contains("is-open"));
    menu?.querySelectorAll("a.sr-only").forEach(link => {
      if (hideFromTab) {
        link.tabIndex = -1;
        link.setAttribute("aria-hidden", "true");
      } else {
        link.removeAttribute("tabindex");
        link.removeAttribute("aria-hidden");
      }
    });
  };
  syncSrOnlyNavLinks();
  desktopQuery?.addEventListener?.("change", syncSrOnlyNavLinks);
  if (menu) new MutationObserver(syncSrOnlyNavLinks).observe(menu, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (header.classList.contains("search-open")) {
      header.classList.remove("search-open");
      const trigger = header.querySelector(".search-trigger");
      trigger?.setAttribute("aria-expanded", "false");
      trigger?.focus();
    } else if (menu?.classList.contains("is-open")) {
      menu.classList.remove("is-open");
      const toggle = header.querySelector(".menu-toggle");
      toggle?.setAttribute("aria-expanded", "false");
      toggle?.focus();
    }
  });
}

enhancePortalHeader();
