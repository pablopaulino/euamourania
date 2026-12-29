import { verifiedName } from "/assets/js/viva-verified.js";
import { responsiveImage } from "../image-tools.js";
import { fetchPublicRows, publicSupabaseConfigured } from "../services/publicDataService.js";

const container = document.getElementById("guia-container");
const status = document.getElementById("guia-status");
const filters = document.getElementById("guia-filtros");
const loadMore = document.getElementById("guia-ver-mais");
const loadStatus = document.createElement("p");
const esc = (v = "") => String(v).replace(/[&<>'"]/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "'": "&#39;",
  '"': "&quot;"
}[c]));
const safeImage = v => /^https?:\/\//i.test(v || "") || /^\/?(?:assets|media)\//i.test(v || "") ? esc(responsiveImage(v)) : "";
const placeholder = '<div class="media-placeholder"><img src="/assets/logo-eu-amo-urania-horizontal.webp" alt="Eu Amo Urânia" width="190" height="56" loading="lazy" decoding="async"></div>';
const normalize = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const PAGE_SIZE = 6;
let itens = [];
let itensFiltrados = [];
let quantidadeVisivel = PAGE_SIZE;
let carregandoAutomatico = false;

loadStatus.className = "load-more-status guia-load-status";
loadStatus.setAttribute("aria-live", "polite");
loadMore?.closest(".guia-load-more-wrap")?.append(loadStatus);

function atualizarStatusDeCarga(restantes = 0) {
  if (!loadStatus) return;
  loadStatus.textContent = carregandoAutomatico
    ? "Carregando mais empresas..."
    : restantes
      ? "Continue rolando para ver mais empresas."
      : itensFiltrados.length > PAGE_SIZE
        ? "Você chegou ao fim do Guia."
        : "";
}

function mobileTags(item) {
  const tags = [];
  if (item.whatsapp) tags.push("WhatsApp");
  if (item.endereco) tags.push("Endereço");
  if (item.horario) tags.push("Horário");
  return tags.length ? `<div class="guide-mobile-tags">${tags.slice(0, 3).map(tag => `<span>${esc(tag)}</span>`).join("")}</div>` : "";
}

function cardMarkup(item) {
  const detalhes = item.slug ? `guia/${encodeURIComponent(item.slug)}` : `guia-details.html?slug=${encodeURIComponent(item.id)}`;
  return `<article class="card-guia" id="guia-${esc(item.id)}" data-guide-id="${esc(item.id)}"${item.recomendado ? ' data-guide-featured="true"' : ""}>${item.recomendado ? '<span class="badge-destaque">Recomendado</span>' : ""}<a class="card-media guide-card-link" href="${detalhes}" aria-label="Ver detalhes de ${esc(item.nome)}">${safeImage(item.imagem_url) ? `<img src="${safeImage(item.imagem_url)}" class="card-img-top" alt="${esc(item.nome)}" width="420" height="420" loading="lazy" decoding="async">` : placeholder}</a><div class="card-body">${item.categoria_nome ? `<p class="guide-category">${esc(item.categoria_nome)}</p>` : ""}<h2 class="card-title"><a href="${detalhes}">${verifiedName(esc(item.nome), item.verificado)}</a></h2><p class="card-text">${esc(item.descricao)}</p>${mobileTags(item)}<div class="guide-info">${item.endereco ? `<p><small>Endereço</small>${esc(item.endereco)}</p>` : ""}${item.horario ? `<p><small>Horário</small>${esc(item.horario)}</p>` : ""}</div><div class="guide-card-actions"><a href="${detalhes}" class="btn-guide-details">Ver detalhes</a>${item.whatsapp ? `<a href="https://wa.me/${String(item.whatsapp).replace(/\D/g, "")}" target="_blank" rel="noopener" class="btn-whatsapp">WhatsApp</a>` : ""}</div></div></article>`;
}

function prepararImagens(root = container) {
  root.querySelectorAll(".card-img-top").forEach(img => img.addEventListener("error", () => { img.parentElement.innerHTML = placeholder; }, { once: true }));
}

function atualizarControles(dados, visiveis) {
  const restantes = Math.max(0, dados.length - visiveis.length);
  loadMore.hidden = restantes === 0;
  loadMore.textContent = restantes ? `Carregando mais estabelecimentos (${restantes})` : "Todos os estabelecimentos foram exibidos";
  atualizarStatusDeCarga(restantes);
  document.dispatchEvent(new CustomEvent("guia:renderizado"));
}

function renderizar(dados) {
  itensFiltrados = dados;
  if (!dados.length) {
    container.innerHTML = "";
    status.hidden = false;
    status.textContent = "Nenhum item cadastrado no guia.";
    loadMore.hidden = true;
    loadStatus.textContent = "";
    return;
  }
  status.hidden = true;
  const visiveis = dados.slice(0, quantidadeVisivel);
  container.innerHTML = visiveis.map(cardMarkup).join("");
  prepararImagens();
  atualizarControles(dados, visiveis);
}

function renderizarFiltros(categorias) {
  const cadastradas = categorias.map(item => item.nome);
  const extras = [...new Set(itens.map(item => item.categoria_nome).filter(Boolean))]
    .filter(nome => !cadastradas.includes(nome))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const nomes = [...cadastradas, ...extras];
  filters.innerHTML = `<button class="btn-filtro ativo" type="button" data-category="">Todos</button>${nomes.map(nome => `<button class="btn-filtro" type="button" data-category="${esc(nome)}">${esc(nome)}</button>`).join("")}`;
  filters.addEventListener("click", event => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    filters.querySelectorAll(".btn-filtro").forEach(item => item.classList.toggle("ativo", item === button));
    const categoria = button.dataset.category;
    quantidadeVisivel = PAGE_SIZE;
    renderizar(categoria ? itens.filter(item => item.categoria_nome === categoria) : itens);
  });
}

function carregarMais(scroll = false) {
  if (loadMore.hidden || carregandoAutomatico) return;
  carregandoAutomatico = true;
  document.body.classList.add("is-loading-more");
  atualizarStatusDeCarga(Math.max(0, itensFiltrados.length - quantidadeVisivel));
  const inicio = quantidadeVisivel;
  quantidadeVisivel += PAGE_SIZE;
  requestAnimationFrame(() => {
    const novos = itensFiltrados.slice(inicio, quantidadeVisivel);
    container.insertAdjacentHTML("beforeend", novos.map(cardMarkup).join(""));
    prepararImagens();
    atualizarControles(itensFiltrados, itensFiltrados.slice(0, quantidadeVisivel));
    document.body.classList.remove("is-loading-more");
    carregandoAutomatico = false;
    atualizarStatusDeCarga(Math.max(0, itensFiltrados.length - quantidadeVisivel));
    if (scroll) container.children[Math.max(0, quantidadeVisivel - PAGE_SIZE)]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
}

loadMore.addEventListener("click", () => carregarMais(true));

if ("IntersectionObserver" in window) {
  document.body.classList.add("guia-auto-load");
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting) || carregandoAutomatico || loadMore.hidden) return;
    carregarMais(false);
  }, { rootMargin: "420px 0px" });
  observer.observe(loadMore);
}

async function carregar() {
  if (!publicSupabaseConfigured()) {
    status.textContent = "Configure o Supabase para carregar o guia.";
    return;
  }
  try {
    const [dados, categorias] = await Promise.all([
      fetchPublicRows("guia_comercial", {
        select: "id,nome,slug,categoria_nome,descricao,imagem_url,whatsapp,endereco,horario,recomendado,verificado",
        status: "eq.publicado",
        order: "recomendado.desc,nome.asc"
      }),
      fetchPublicRows("categorias", {
        select: "nome,slug,ordem",
        tipo: "eq.guia",
        status: "eq.ativo",
        order: "ordem.asc,nome.asc"
      })
    ]);
    itens = dados;
    renderizarFiltros(categorias);
    const termo = normalize(new URLSearchParams(location.search).get("busca"));
    const iniciais = termo ? itens.filter(item => normalize(`${item.nome} ${item.descricao || ""} ${item.categoria_nome || ""} ${item.endereco || ""}`).includes(termo)) : itens;
    const alvo = location.hash.startsWith("#guia-") ? itens.findIndex(item => `#guia-${item.id}` === location.hash) : -1;
    quantidadeVisivel = alvo >= 0 ? Math.max(PAGE_SIZE, alvo + 1) : PAGE_SIZE;
    renderizar(iniciais);
    if (location.hash.startsWith("#guia-")) requestAnimationFrame(() => document.querySelector(location.hash)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  } catch (error) {
    console.error(error);
    status.textContent = "Não foi possível carregar o guia.";
  }
}

carregar();
