import { awardPath, awardLocal, readAwardRoute, isAwardDemo } from "../melhoresRoutes.mjs";
import { responsiveImage } from "../image-tools.js";
import { mencaoPublica, winnerProfileUrl, obterEdicaoPorAno, listarResultadosPublicos, listarHistoricoVencedoresPublicos, listarComprovantesPublicos } from "../services/melhoresPublicService.js";
import { registrarEventoMelhores } from "../services/melhoresAnalyticsService.js";
import { sharePage } from "../services/shareService.js";
import { montarCentralTransparencia } from "./melhores-transparencia.js";
export { winnerProfileUrl, resultsPageUrl } from "../services/melhoresPublicService.js";

export const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[c]));
const image = value => /^https?:\/\//i.test(value || "") || /^\/?(?:assets|media)\//i.test(value || "") ? esc(responsiveImage(value)) : "";
export const resultsArePublished = (edition, results) =>
  ((edition?.status === "resultado_publicado" || edition?.status === "arquivada") && results.some(row => row.vencedor))
  || (edition?.status === "apuracao" && results.some(row => row.vencedor && row.publicado === true));
export const hallUrl = () => awardPath("hall", { local: awardLocal() });


function getYear() {
  return Number(readAwardRoute().year || new Date().getFullYear());
}

function groupBy(rows, getKey) {
  const map = new Map();
  rows.forEach(row => {
    const key = getKey(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });
  return map;
}

export function formatDate(value) {
  return value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(new Date(value)) : "Data não informada";
}

export function formatAnnouncement(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "Data a ser informada";
  const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(date);
  const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(date);
  return `${day}, às ${time} (horário de Brasília)`;
}

function setMeta(edition, published) {
  if (document.getElementById("awards-preview-app")?.dataset.serverRendered === "true") return;
  const title = `${published ? "Resultados" : "Edição"} ${edition.ano} | Melhores de Urânia`;
  const description = (published
    ? edition.metodologia || edition.descricao || "Conheça os vencedores do Melhores de Urânia."
    : `Os resultados da edição ${edition.ano} ainda não foram publicados.`).slice(0, 155);
  const imageUrl = new URL(edition.imagem_capa_url || "/assets/compartilhamento-logo.png", location.origin).href;
  document.title = `${title} | Eu Amo Urânia`;
  document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  document.querySelector('meta[property="og:title"]')?.setAttribute("content", title);
  document.querySelector('meta[property="og:description"]')?.setAttribute("content", description);
  document.querySelector('meta[property="og:image"]')?.setAttribute("content", imageUrl);
  document.querySelector('meta[name="twitter:image"]')?.setAttribute("content", imageUrl);
  document.querySelector('link[rel="canonical"]')?.setAttribute("href", `${location.origin}${awardPath("results", { year: edition.ano })}`);
}

export function categoryName(row) {
  return row?.melhores_categorias?.nome || "Categoria";
}

function getInitialResultsBootstrap() {
  try {
    return JSON.parse(document.getElementById("initial-awards-data")?.textContent || "null");
  } catch {
    return null;
  }
}

function slugifyResultsCandidate(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function resolveResultsGuideUrl(nominee, name) {
  if (!nominee) return "";
  const guide = nominee.guia_comercial;
  if (guide?.slug && (!guide.status || guide.status === "publicado")) {
    return `/guia/${encodeURIComponent(guide.slug)}`;
  }
  const initial = getInitialResultsBootstrap();
  const linkedId = nominee.guia_comercial_id || nominee.empresa_id;
  if (linkedId && initial?.guideSlugs && Object.prototype.hasOwnProperty.call(initial.guideSlugs, String(linkedId))) {
    return `/guia/${encodeURIComponent(initial.guideSlugs[String(linkedId)])}`;
  }
  const candidateSlug = nominee.slug || slugifyResultsCandidate(name || "");
  if (candidateSlug && initial?.guideNames && Object.prototype.hasOwnProperty.call(initial.guideNames, candidateSlug)) {
    return `/guia/${encodeURIComponent(initial.guideNames[candidateSlug])}`;
  }
  return "";
}

export function nomineeData(row) {
  const nominee = row.melhores_indicados || {};
  const guide = nominee.guia_comercial || {};
  const place = nominee.turismo;
  const placeSlug = place?.status === "publicado" && place.slug ? encodeURIComponent(place.slug) : "";
  const name = nominee.nome || guide.nome || "Indicado";
  return {
    nominee,
    guide,
    name,
    description: nominee.descricao_curta || row.criterio_aplicado || guide.categoria_nome || "Resultado oficial da categoria.",
    img: image(nominee.imagem_url || guide.imagem_url),
    guideUrl: resolveResultsGuideUrl(nominee, name),
    tourismUrl: placeSlug ? (awardLocal() ? `/turismo-details.html?slug=${placeSlug}` : `/turismo/${placeSlug}`) : ""
  };
}

export function winnerKey(row) {
  const nominee = row.melhores_indicados || {};
  return nominee.guia_comercial_id || nominee.turismo_id || nominee.turismo?.id || row.indicado_id || "";
}

function winnerHistoryLabel(row, winsByKey, year) {
  const wins = winsByKey.get(winnerKey(row)) || [];
  const years = [...new Set(wins.map(win => Number(win?.melhores_edicoes?.ano || year)).filter(Boolean))].sort((a, b) => a - b);
  if (years.length === 2) return `Bicampeão (${years.join(" · ")})`;
  if (years.length === 3) return `Tricampeão (${years.join(" · ")})`;
  if (years.length > 3) return `Vencedor em ${years.length} edições`;
  if (wins.length > 1) return `${wins.length} conquistas na edição ${year}`;
  return Number(year) === 2026 ? "Vencedor da primeira edição" : `Vencedor da edição ${year}`;
}

function totalVotes(row) {
  return Number(row.votos_site || 0) + Number(row.votos_instagram || 0);
}

function votesLabel(row) {
  const votes = totalVotes(row);
  const voteText = `${votes.toLocaleString("pt-BR")} voto${votes === 1 ? "" : "s"}`;
  if (row.pontuacao_final !== null && row.pontuacao_final !== undefined && Number.isFinite(Number(row.pontuacao_final))) {
    const score = Number(row.pontuacao_final).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${score}% · ${voteText}`;
  }
  return voteText;
}

export function winnerCard(row, winsByKey, edition, demo = false, hall = false) {
  const data = nomineeData(row);
  const mention = mencaoPublica(row);
  const initial = esc(data.name.trim().charAt(0).toLocaleUpperCase("pt-BR") || "U");
  const profileUrl = !demo && row.indicado_id ? winnerProfileUrl(edition, row) : "";
  const cardClass = `awards-winner-card${profileUrl ? " is-clickable" : ""}`;
  const historyHint = demo ? "Prévia ilustrativa" : "Conhecer vencedor";

  return `<article class="${cardClass}">
    <div class="awards-winner-media">
      <div class="awards-winner-photo"><span class="awards-winner-initial" aria-hidden="true">${initial}</span>${data.img ? `<img src="${data.img}" alt="${esc(data.name)}" loading="lazy" decoding="async" width="640" height="480">` : ""}</div>
      <img class="award-winner-seal" src="/assets/melhores/vencedor.png" alt="Vencedor" width="54" height="54" loading="lazy">
    </div>
    <div class="awards-winner-body">
      <p class="awards-winner-category">${esc(categoryName(row))}</p>
      <h3>${profileUrl ? `<a class="awards-winner-profile-link" href="${esc(profileUrl)}" aria-label="Conhecer ${esc(data.name)}, vencedor de ${esc(categoryName(row))} em ${edition.ano}">${esc(data.name)}</a>` : esc(data.name)}</h3>
      ${mention ? `<p><em>${esc(mention)}</em></p>` : ""}
      ${hall && !demo && data.tourismUrl ? `<a class="awards-winner-guide-link" href="${esc(data.tourismUrl)}">Ver atrativo em Turismo <span aria-hidden="true">→</span></a>` : ""}
      <div class="awards-winner-history">
        <strong>${demo ? "Exemplo de vencedor" : esc(winnerHistoryLabel(row, winsByKey, edition.ano))}</strong>
        <span>${esc(historyHint)}${hall && profileUrl ? ' <i aria-hidden="true">→</i>' : ""}</span>
      </div>
    </div>
  </article>`;
}

function rankingItem(row, showVotes, demo = false) {
  const data = nomineeData(row);
  return `<li class="awards-ranking-item ${row.vencedor ? "is-winner" : ""}">
    <span class="awards-ranking-position">${Number(row.colocacao)}º</span>
    <div>
      <strong>${!demo && data.guideUrl ? `<a href="${esc(data.guideUrl)}">${esc(data.name)}</a>` : esc(data.name)}</strong>
      <small>${row.vencedor ? "Vencedor" : "Indicado"} ${demo ? "na prévia" : "no resultado oficial"}</small>
    </div>
    ${showVotes ? `<span class="awards-ranking-score">${votesLabel(row)}</span>` : ""}
  </li>`;
}

function rankingSection(rows, showVotes, demo = false) {
  return `<section class="awards-ranking-group">
    <header>
      <div>
        <p class="eyebrow">Categoria</p>
        <h3>${esc(categoryName(rows[0]))}</h3>
      </div>
      <span>${rows.length} indicado${rows.length === 1 ? "" : "s"}</span>
    </header>
    <ol class="awards-ranking-list">${rows.map(row => rankingItem(row, showVotes, demo)).join("")}</ol>
  </section>`;
}

export function renderResults(results, edition, history = [], { demo = false } = {}) {
  const winners = results.filter(row => row.vencedor);
  const historicalWinners = history.length ? history : winners;
  const winsByKey = groupBy(historicalWinners, winnerKey);
  const grouped = groupBy(results, row => row.categoria_id);
  const publishedAt = results.find(row => row.publicado_em)?.publicado_em || edition.resultado_publicado_em;
  const partial = edition.status === "apuracao" && !demo;
  const showVotes = !partial && edition.mostrar_votos_publicamente === true;

  return `<section class="awards-results-summary" aria-label="Resumo dos resultados">
    <div>
      <p class="eyebrow">${demo ? "Prévia ilustrativa" : "Resultado oficial"}</p>
      <h2>Hall dos vencedores ${demo ? "— exemplo" : esc(String(edition.ano))}</h2>
      <p>Um registro histórico das empresas, profissionais e projetos reconhecidos pela comunidade em cada categoria.</p>
    </div>
    <dl>
      <div><dt>Vencedores</dt><dd>${winners.length}</dd></div>
      <div><dt>Categorias</dt><dd>${grouped.size}</dd></div>
      <div><dt>${demo ? "Data" : "Publicado"}</dt><dd>${demo ? "Ilustrativa" : esc(formatDate(publishedAt))}</dd></div>
    </dl>
  </section>
  <section class="awards-winners-hall" id="hall-dos-vencedores">
    ${winners.length ? winners.map(row => winnerCard(row, winsByKey, edition, demo)).join("") : '<div class="awards-empty">Nenhum vencedor publicado ainda.</div>'}
  </section>
  ${partial ? "" : `<section class="awards-results-ranking">
    <div class="awards-section-head compact">
      <div>
        <p class="eyebrow">Apuração</p>
        <h2>${partial ? "Categorias já anunciadas" : "Resultado completo por categoria"}</h2>
      </div>
      <p>${demo ? "Nomes e números fictícios para visualizar o formato." : partial ? "Novos vencedores serão anunciados ao longo dos próximos dias." : "Ranking oficial preservado como snapshot histórico da edição."}</p>
    </div>
    <div class="awards-ranking-grid">${[...grouped.values()].map(rows => rankingSection(rows, showVotes, demo)).join("")}</div>
  </section>`}
  ${!demo ? `<p class="awards-results-more"><a href="${hallUrl()}">Ver o Hall de todas as edições →</a></p>` : ""}`;
}

let resultsRefreshInProgress = false;
let resultsRefreshTimer = null;

function syncResultsAutoRefresh(edition) {
  const shouldPoll = edition?.status === "apuracao";
  if (!shouldPoll && resultsRefreshTimer) {
    clearInterval(resultsRefreshTimer);
    resultsRefreshTimer = null;
  } else if (shouldPoll && !resultsRefreshTimer) {
    resultsRefreshTimer = window.setInterval(() => {
      if (!document.hidden) init(true);
    }, 30000);
  }
}

async function init(refresh = false) {
  if (resultsRefreshInProgress) return;
  resultsRefreshInProgress = true;
  const resultsListEl = document.getElementById("results-list");
  const hasSsr = resultsListEl?.dataset.serverRendered === "true";
  try {
    const year = getYear();
    const edition = await obterEdicaoPorAno(year);
    if (!edition) {
      if (!hasSsr && resultsListEl) resultsListEl.innerHTML = '<div class="awards-empty">Edição não encontrada ou ainda não publicada.</div>';
      return;
    }

    if (!refresh) registrarEventoMelhores("melhores_results_view", {
      edicaoId: edition.id,
      metadados: { ano: edition.ano, status: edition.status }
    });

    const results = await listarResultadosPublicos(edition.id);
    const published = resultsArePublished(edition, results);
    const titleAccent = esc(edition.nome || `Melhores de Urânia ${edition.ano}`).replace(/Urânia/i, '<em class="award-accent">$&</em>');
    setMeta(edition, published);
    if (!published) {
      const phase = {
        indicacoes_abertas: "Indicações abertas",
        indicacoes_encerradas: "Indicações encerradas",
        votacao_aberta: "Votação aberta",
        votacao_encerrada: "Votação encerrada",
        apuracao: "Apuração"
      }[edition.status] || "Edição em andamento";
      document.getElementById("results-copy").innerHTML = `<span class="awards-public-badge">${esc(phase)}</span><h1>${titleAccent}</h1><p>Os resultados desta edição ainda não estão disponíveis. A divulgação oficial acontecerá depois da apuração.</p><div class="hero-actions"><a class="button button-secondary" href="${awardPath("edition", { year: edition.ano })}">Acompanhar edição</a></div>`;
      document.getElementById("results-panel").innerHTML = `<h2>Edição ${esc(String(edition.ano))}</h2><p>Assim que os resultados forem publicados, os vencedores de cada categoria aparecerão aqui.</p><div class="awards-status-line"><span class="awards-chip">${esc(phase)}</span></div>`;
      document.getElementById("results-list").innerHTML = '<div class="awards-empty">Nenhum resultado oficial publicado para esta edição.</div>';
      if (["votacao_encerrada", "apuracao"].includes(edition.status)) {
        const gradual = Number(edition.ano) === 2026 && new Date(edition.divulgacao_em).getTime() === Date.parse("2026-11-23T13:00:00Z");
        const announcement = gradual ? "De 23 a 29 de novembro, às 10h, 15h e 20h" : formatAnnouncement(edition.divulgacao_em);
        document.getElementById("results-copy").innerHTML = `<span class="awards-public-badge">Votação encerrada</span><h1>Obrigado por <em class="award-accent">fazer parte</em>.</h1><p>A votação do ${esc(edition.nome)} terminou. Nossa equipe está conferindo os votos e preparando a divulgação dos vencedores.</p><div class="hero-actions"><a class="button button-secondary" href="${awardPath("edition", { year: edition.ano })}">Acompanhar a edição</a></div>`;
        document.getElementById("results-panel").innerHTML = `<p class="eyebrow">Divulgação prevista</p><h2>${esc(announcement)}</h2><p>${gradual ? "Horário de Brasília. Os vencedores serão apresentados nesta página, um por vez." : "Os vencedores serão apresentados nesta página após a publicação oficial."}</p><div class="awards-status-line"><span class="awards-chip">Apuração em andamento</span></div>`;
        document.getElementById("results-list").innerHTML = '<div class="awards-empty">Agradecemos a todos que participaram e valorizaram quem faz Urânia acontecer.</div>';
      }
      syncResultsAutoRefresh(edition);
      montarCentralTransparencia(document.getElementById("results-list"), edition, []);
      return;
    }

    const partial = edition.status === "apuracao";
    const [history, comprovantes] = await Promise.all([
      listarHistoricoVencedoresPublicos().catch(error => {
        console.warn("Histórico público de vencedores indisponível:", error);
        return [];
      }),
      !partial && edition.mostrar_votos_publicamente === true
        ? listarComprovantesPublicos(edition.id).catch(error => { console.warn("Imagens das enquetes indisponíveis:", error); return null; })
        : Promise.resolve(null)
    ]);
    const publishedAt = results.find(row => row.publicado_em)?.publicado_em || edition.resultado_publicado_em;
    document.getElementById("results-copy").innerHTML = `<span class="awards-public-badge">${partial ? "Divulgação em andamento" : "Resultado oficial"}</span><h1>${titleAccent}</h1><p>${partial ? "Os vencedores são anunciados aos poucos, nos horários oficiais. Confira as categorias já divulgadas." : esc(edition.descricao || "Conheça os nomes reconhecidos pela comunidade nesta edição do Melhores de Urânia.")}</p><div class="hero-actions"><button class="button button-primary" type="button" data-share-results>Compartilhar resultados</button><a class="button button-secondary" href="${awardPath("edition", { year: edition.ano })}">Ver edição</a></div>`;
    document.getElementById("results-panel").innerHTML = `<h2>Edição ${esc(String(edition.ano))}</h2><p>${partial ? "Acompanhe as novas categorias anunciadas a cada dia." : "Resultado oficial preservado no histórico da premiação."}</p><div class="awards-status-line"><span class="awards-chip open">${partial ? "Divulgação em andamento" : "Resultado publicado"}</span>${!partial && publishedAt ? `<span class="awards-chip">Publicado em ${esc(formatDate(publishedAt))}</span>` : ""}</div>`;
    document.querySelector("[data-share-results]")?.addEventListener("click", async () => {
      await sharePage({
        title: `Resultados ${edition.ano} | Melhores de Urânia`,
        text: `Confira os resultados oficiais do ${edition.nome}.`,
        url: location.href
      });
      registrarEventoMelhores("melhores_share_click", {
        edicaoId: edition.id,
        destino: location.href,
        metadados: { canal: "native", origem: "resultados" }
      });
    });

    const resultsList = document.getElementById("results-list");
    if (!resultsList.dataset.winnerErrorHandler) {
      resultsList.addEventListener("error", event => {
        if (event.target.matches?.(".awards-winner-photo img")) event.target.remove();
      }, true);
      resultsList.dataset.winnerErrorHandler = "1";
    }
    resultsList.innerHTML = renderResults(results, edition, history);
    syncResultsAutoRefresh(edition);
    if (!partial) montarCentralTransparencia(resultsList, edition, results, comprovantes);
  } catch (error) {
    console.error("Resultados Melhores de Urânia:", error);
    if (!refresh && !hasSsr && resultsListEl) resultsListEl.innerHTML = '<div class="awards-empty">Não foi possível carregar os resultados agora.</div>';
  } finally {
    resultsRefreshInProgress = false;
  }
}

if (typeof document !== "undefined" && document.body?.dataset.awardsPage === "results" && !(isAwardDemo())) {
  init();
}
