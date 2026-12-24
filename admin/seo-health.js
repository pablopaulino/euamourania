import { temPermissao } from "./auth.js";
import { editorialDateRange } from "./admin-dates.js";

const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));

const fmt = value => Number(value || 0).toLocaleString("pt-BR");
const fmtPct = value => `${(Number(value || 0) * 100).toFixed(1).replace(".", ",")}%`;
const fmtPos = value => (Number(value || 0) > 0 ? Number(value).toFixed(1).replace(".", ",") : "—");

let root = null;
let db = null;
let ctx = {};
let listeners = null;
let requestSeq = 0;

const state = {
  days: 28,
  tab: "opportunities",
  gscSearch: "",
  newsFilter: "issues",
  newsSearch: "",
  localFilter: "issues",
  localSearch: "",
  loading: false,
  google: null,
  audit: null,
  error: ""
};

function hasInternalLink(html = "") {
  return /<a\b[^>]*href=["'](?:\s*\/(?!\/)|https?:\/\/(?:www\.)?euamourania\.com\.br\/)/i.test(String(html || ""));
}

function hasHeadingH2(html = "") {
  return /<h2\b/i.test(String(html || ""));
}

function hasEmbeddedBase64Image(html = "") {
  return /src=["']data:image\//i.test(String(html || ""));
}

function hasStructuredHours(item = {}) {
  const oh = item?.opening_hours;
  if (!oh || typeof oh !== "object") return false;
  return Object.values(oh).some(day => day && (day.closed || day.open || (Array.isArray(day.periods) && day.periods.length)));
}

function analyzeNewsRow(item) {
  const issues = [];
  const seoT = String(item.seo_titulo || "").trim();
  const seoD = String(item.seo_descricao || "").trim();
  const titleLen = (seoT || String(item.titulo || "").trim()).length;
  const html = String(item.conteudo_html || "");

  if (!String(item.imagem_url || "").trim()) issues.push({ key: "no_img", label: "Sem foto", severity: "danger" });
  if (!String(item.legenda_imagem || "").trim()) issues.push({ key: "no_caption", label: "Sem legenda", severity: "warn" });
  if (!hasInternalLink(html)) issues.push({ key: "no_links", label: "Sem links internos", severity: "warn" });
  if (!hasHeadingH2(html) && html.replace(/<[^>]+>/g, " ").trim().length > 900) {
    issues.push({ key: "no_h2", label: "Sem subtítulo H2", severity: "info" });
  }
  if (!seoD || seoD.length < 110 || seoD.length > 165 || titleLen > 75) {
    issues.push({ key: "seo_meta", label: "SEO incompleto", severity: "warn" });
  }
  if (hasEmbeddedBase64Image(html)) {
    issues.push({ key: "base64", label: "Imagem base64 pesada", severity: "danger" });
  }
  return {
    ...item,
    issues,
    issueKeys: new Set(issues.map(i => i.key))
  };
}

function analyzeLocalRow(item, type) {
  const issues = [];
  const desc = String(item.descricao || "").trim();
  const seoT = String(item.seo_titulo || "").trim();
  const seoD = String(item.seo_descricao || "").trim();
  const hasContact = Boolean(String(item.whatsapp || "").trim() || String(item.telefone || "").trim());

  if (!String(item.imagem_url || "").trim()) issues.push({ key: "no_img", label: "Sem foto", severity: "danger" });
  if (desc.length < 120) issues.push({ key: "short_desc", label: `Descrição curta (${desc.length}c)`, severity: "warn" });
  if (type === "guia_comercial" && (!String(item.endereco || "").trim() || !hasContact)) {
    issues.push({ key: "no_nap", label: "Sem endereço/contato", severity: "warn" });
  }
  if (type === "guia_comercial" && !hasStructuredHours(item)) {
    issues.push({ key: "no_hours", label: "Sem horário estruturado", severity: "info" });
  }
  if (!seoT || !seoD || seoD.length < 110 || /Consulte informações de contato e atendimento no guia Viva Urânia/i.test(seoD)) {
    issues.push({ key: "seo_meta", label: "SEO genérico/vazio", severity: "warn" });
  }
  return {
    ...item,
    table: type,
    typeLabel: type === "guia_comercial" ? "Guia Comercial" : "Turismo",
    publicUrl: type === "guia_comercial" ? `/guia/${encodeURIComponent(item.slug)}` : `/turismo/${encodeURIComponent(item.slug)}/`,
    issues,
    issueKeys: new Set(issues.map(i => i.key))
  };
}

function computeAudit(newsRows = [], guiaRows = [], turismoRows = []) {
  const news = newsRows.map(analyzeNewsRow).sort((a, b) => Number(b.visualizacoes || 0) - Number(a.visualizacoes || 0));
  const guia = guiaRows.map(row => analyzeLocalRow(row, "guia_comercial"));
  const turismo = turismoRows.map(row => analyzeLocalRow(row, "turismo"));
  const localAll = [...guia, ...turismo].sort((a, b) => b.issues.length - a.issues.length || String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR"));

  const pct = (ok, total) => (total ? Math.round((ok / total) * 100) : 100);
  const newsCoverage = [
    { label: "Com foto", pct: pct(news.filter(n => !n.issueKeys.has("no_img")).length, news.length) },
    { label: "Com legenda", pct: pct(news.filter(n => !n.issueKeys.has("no_caption")).length, news.length) },
    { label: "Com links internos", pct: pct(news.filter(n => !n.issueKeys.has("no_links")).length, news.length) },
    { label: "SEO completo", pct: pct(news.filter(n => !n.issueKeys.has("seo_meta")).length, news.length) },
    { label: "HTML leve (sem base64)", pct: pct(news.filter(n => !n.issueKeys.has("base64")).length, news.length) }
  ];
  const localCoverage = [
    { label: "Guia com foto", pct: pct(guia.filter(g => !g.issueKeys.has("no_img")).length, guia.length) },
    { label: "Descrição >= 120c", pct: pct(guia.filter(g => !g.issueKeys.has("short_desc")).length, guia.length) },
    { label: "Endereço + contato", pct: pct(guia.filter(g => !g.issueKeys.has("no_nap")).length, guia.length) },
    { label: "Horário estruturado", pct: pct(guia.filter(g => !g.issueKeys.has("no_hours")).length, guia.length) },
    { label: "SEO local único", pct: pct(guia.filter(g => !g.issueKeys.has("seo_meta")).length, guia.length) }
  ];

  const allScores = [...newsCoverage, ...localCoverage].map(item => item.pct);
  const overallScore = allScores.length ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length) : 0;

  const bySlug = {
    news: new Map(news.map(n => [n.slug, n])),
    guia: new Map(guia.map(g => [g.slug, g])),
    turismo: new Map(turismo.map(t => [t.slug, t]))
  };

  return {
    news,
    guia,
    turismo,
    localAll,
    newsCoverage,
    localCoverage,
    overallScore,
    newsWithIssues: news.filter(n => n.issues.length > 0).length,
    localWithIssues: localAll.filter(item => item.issues.length > 0).length,
    bySlug
  };
}

function resolveEditableTarget(rawUrl = "") {
  const path = String(rawUrl || "").replace(/^https?:\/\/[^/]+/i, "").replace(/\/+$/, "") || "/";
  const newsMatch = path.match(/^\/noticias\/([^/?#]+)$/);
  if (newsMatch) {
    const item = state.audit?.bySlug?.news.get(decodeURIComponent(newsMatch[1]));
    if (item) return { type: "noticia", id: item.id, label: "Editar matéria" };
  }
  const guiaMatch = path.match(/^\/guia\/([^/?#]+)$/);
  if (guiaMatch) {
    const item = state.audit?.bySlug?.guia.get(decodeURIComponent(guiaMatch[1]));
    if (item) return { type: "guia_comercial", id: item.id, label: "Editar empresa" };
  }
  const turMatch = path.match(/^\/turismo\/([^/?#]+)$/);
  if (turMatch) {
    const item = state.audit?.bySlug?.turismo.get(decodeURIComponent(turMatch[1]));
    if (item) return { type: "turismo", id: item.id, label: "Editar local" };
  }
  return null;
}

async function fetchGoogleSeo(start, end) {
  const { data: { session } } = await db.auth.getSession();
  if (!session?.access_token) return { error: "Sessão administrativa não encontrada." };
  const url = `/api/google-audience?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&seo=1`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${session.access_token}`, Accept: "application/json" }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return { error: data.error || "Integração Google indisponível no momento." };
  return data;
}

async function loadData() {
  const ticket = ++requestSeq;
  state.loading = true;
  state.error = "";
  render();

  const { start, end } = editorialDateRange(state.days);
  try {
    const [google, newsRes, guiaRes, turismoRes] = await Promise.all([
      fetchGoogleSeo(start, end),
      db.from("noticias")
        .select("id,titulo,slug,categoria_nome,imagem_url,legenda_imagem,seo_titulo,seo_descricao,conteudo_html,visualizacoes,publicado_em")
        .eq("status", "publicado")
        .order("visualizacoes", { ascending: false })
        .limit(500),
      db.from("guia_comercial")
        .select("id,nome,slug,categoria_nome,descricao,imagem_url,endereco,horario,opening_hours,whatsapp,telefone,seo_titulo,seo_descricao")
        .eq("status", "publicado")
        .order("nome", { ascending: true })
        .limit(500),
      db.from("turismo")
        .select("id,nome,slug,descricao,imagem_url,endereco,seo_titulo,seo_descricao")
        .eq("status", "publicado")
        .order("nome", { ascending: true })
        .limit(200)
    ]);

    if (ticket !== requestSeq || !root) return;
    if (newsRes.error) throw newsRes.error;
    if (guiaRes.error) throw guiaRes.error;
    if (turismoRes.error) throw turismoRes.error;

    state.google = google;
    state.audit = computeAudit(newsRes.data || [], guiaRes.data || [], turismoRes.data || []);
    state.loading = false;
    render();
  } catch (error) {
    if (ticket !== requestSeq || !root) return;
    state.loading = false;
    state.error = error.message || "Falha ao carregar os indicadores de SEO.";
    render();
  }
}

function coverageHtml(items = []) {
  return `<div class="seo-coverage-strip">${items.map(item => {
    const cls = item.pct >= 85 ? "is-good" : item.pct >= 60 ? "is-warn" : "is-low";
    return `<article class="seo-coverage-item">
      <header><span>${esc(item.label)}</span><strong>${item.pct}%</strong></header>
      <div class="seo-coverage-track"><span class="seo-coverage-fill ${cls}" style="width:${Math.max(3, item.pct)}%"></span></div>
    </article>`;
  }).join("")}</div>`;
}

function renderOpportunitiesTab() {
  const gsc = state.google?.searchConsole || {};
  const pageOpps = gsc.opportunities?.pages || [];
  const queryOpps = gsc.opportunities?.queries || [];
  const warning = state.google?.error || gsc.error;

  if (warning) {
    return `<section class="seo-panel">
      <header class="seo-panel-head"><div><h2>Oportunidades rápidas no Google</h2><p>Identifica páginas e pesquisas onde o Eu Amo Urânia já aparece no Google mas pode ganhar muito mais cliques.</p></div></header>
      <div class="seo-notice"><strong>Search Console indisponível:</strong> ${esc(warning)}. A auditoria interna de Notícias, Guia e Turismo nas outras abas continua operando normalmente.</div>
    </section>`;
  }

  const pageRows = pageOpps.map(row => {
    const shortPath = row.item.replace(/^https?:\/\/euamourania\.com\.br/i, "") || "/";
    const editable = resolveEditableTarget(row.item);
    return `<tr>
      <td><div class="seo-item-title"><strong>${esc(shortPath)}</strong><small>${esc(row.reason)}</small></div></td>
      <td><strong>${fmt(row.impressions)}</strong></td>
      <td>${fmt(row.clicks)}</td>
      <td><span class="seo-pill ${row.ctr < 0.025 ? "is-danger" : "is-warn"}">${fmtPct(row.ctr)}</span></td>
      <td>${fmtPos(row.position)}</td>
      <td><div class="seo-row-actions">
        ${editable ? `<button type="button" class="seo-link-btn is-primary" data-edit-target="${esc(editable.type)}" data-edit-id="${esc(editable.id)}">${esc(editable.label)}</button>` : ""}
        <a class="seo-link-btn" href="${esc(shortPath)}" target="_blank" rel="noopener">Abrir</a>
      </div></td>
    </tr>`;
  }).join("");

  const queryRows = queryOpps.map(row => `<tr>
    <td><div class="seo-item-title"><strong>${esc(row.item)}</strong><small>${esc(row.reason)}</small></div></td>
    <td><strong>${fmt(row.impressions)}</strong></td>
    <td>${fmt(row.clicks)}</td>
    <td><span class="seo-pill ${row.ctr < 0.025 ? "is-danger" : "is-warn"}">${fmtPct(row.ctr)}</span></td>
    <td>${fmtPos(row.position)}</td>
  </tr>`).join("");

  return `<section class="seo-panel">
    <header class="seo-panel-head">
      <div>
        <h2>Páginas com maior potencial de ganho rápido</h2>
        <p>URLs com pelo menos 10 impressões nos últimos ${state.days} dias que têm CTR abaixo de 4% ou posição média entre 4 e 25.</p>
      </div>
    </header>
    ${pageRows ? `<div class="seo-table-wrap"><table class="seo-table">
      <thead><tr><th>Página e diagnóstico</th><th>Impressões</th><th>Cliques</th><th>CTR</th><th>Posição</th><th>Ações</th></tr></thead>
      <tbody>${pageRows}</tbody>
    </table></div>` : `<div class="seo-empty">Nenhuma página com oportunidade de CTR/posição neste período. Tente ampliar para 90 dias.</div>`}
  </section>
  <section class="seo-panel">
    <header class="seo-panel-head">
      <div>
        <h2>Pesquisas no Google quase no topo</h2>
        <p>Termos pesquisados por moradores e visitantes onde o portal já aparece, mas ainda perde cliques para outros resultados.</p>
      </div>
    </header>
    ${queryRows ? `<div class="seo-table-wrap"><table class="seo-table">
      <thead><tr><th>Consulta no Google</th><th>Impressões</th><th>Cliques</th><th>CTR</th><th>Posição</th></tr></thead>
      <tbody>${queryRows}</tbody>
    </table></div>` : `<div class="seo-empty">Nenhuma consulta de oportunidade encontrada neste recorte.</div>`}
  </section>`;
}

function renderGoogleDataTab() {
  const gsc = state.google?.searchConsole || {};
  const ga4 = state.google?.ga4 || {};
  const q = state.gscSearch.trim().toLowerCase();

  const queries = (gsc.queries || []).filter(item => !q || item.item.toLowerCase().includes(q));
  const pages = (gsc.pages || []).filter(item => !q || item.item.toLowerCase().includes(q));
  const organicPages = (ga4.organicPages || []).filter(item => !q || String(item.pagePath || "").toLowerCase().includes(q));

  return `<section class="seo-panel">
    <header class="seo-panel-head">
      <div>
        <h2>Search Console &amp; Tráfego Orgânico GA4</h2>
        <p>Dados oficiais dos últimos ${state.days} dias (cache de 10 minutos).</p>
      </div>
    </header>
    <div class="seo-filter-row">
      <input type="search" id="seo-gsc-search" placeholder="Filtrar consulta ou URL…" value="${esc(state.gscSearch)}">
    </div>
    <div class="seo-grid-two">
      <div>
        <h3 class="seo-subhead">Principais consultas no Google (${queries.length})</h3>
        ${gsc.error ? `<div class="seo-notice">${esc(gsc.error)}</div>` : queries.length ? `<div class="seo-table-wrap"><table class="seo-table">
          <thead><tr><th>Consulta</th><th>Cliques</th><th>Imp.</th><th>CTR</th><th>Pos.</th></tr></thead>
          <tbody>${queries.slice(0, 25).map(r => `<tr><td><strong>${esc(r.item)}</strong></td><td>${fmt(r.clicks)}</td><td>${fmt(r.impressions)}</td><td>${fmtPct(r.ctr)}</td><td>${fmtPos(r.position)}</td></tr>`).join("")}</tbody>
        </table></div>` : `<div class="seo-empty">Sem consultas correspondentes.</div>`}
      </div>
      <div>
        <h3 class="seo-subhead">Páginas de entrada orgânica no GA4 (${organicPages.length})</h3>
        ${ga4.error ? `<div class="seo-notice">${esc(ga4.error)}</div>` : organicPages.length ? `<div class="seo-table-wrap"><table class="seo-table">
          <thead><tr><th>Página (Organic Search)</th><th>Sessões</th><th>Usuários</th><th>Views</th></tr></thead>
          <tbody>${organicPages.slice(0, 25).map(r => `<tr><td><strong>${esc(r.pagePath)}</strong></td><td>${fmt(r.sessions)}</td><td>${fmt(r.activeUsers)}</td><td>${fmt(r.screenPageViews)}</td></tr>`).join("")}</tbody>
        </table></div>` : `<div class="seo-empty">Sem sessões orgânicas registradas no GA4 para o filtro atual.</div>`}
      </div>
    </div>
    <div>
      <h3 class="seo-subhead">Páginas na Pesquisa Google (${pages.length})</h3>
      ${gsc.error ? `<div class="seo-notice">${esc(gsc.error)}</div>` : pages.length ? `<div class="seo-table-wrap"><table class="seo-table">
        <thead><tr><th>URL</th><th>Cliques</th><th>Impressões</th><th>CTR</th><th>Posição</th><th>Ações</th></tr></thead>
        <tbody>${pages.slice(0, 30).map(r => {
          const shortPath = r.item.replace(/^https?:\/\/euamourania\.com\.br/i, "") || "/";
          const editable = resolveEditableTarget(r.item);
          return `<tr>
            <td><strong>${esc(shortPath)}</strong></td>
            <td>${fmt(r.clicks)}</td>
            <td>${fmt(r.impressions)}</td>
            <td>${fmtPct(r.ctr)}</td>
            <td>${fmtPos(r.position)}</td>
            <td><div class="seo-row-actions">
              ${editable ? `<button type="button" class="seo-link-btn" data-edit-target="${esc(editable.type)}" data-edit-id="${esc(editable.id)}">Editar</button>` : ""}
              <a class="seo-link-btn" href="${esc(shortPath)}" target="_blank" rel="noopener">Abrir</a>
            </div></td>
          </tr>`;
        }).join("")}</tbody>
      </table></div>` : `<div class="seo-empty">Sem páginas retornadas pelo Search Console.</div>`}
    </div>
  </section>`;
}

function renderNewsAuditTab() {
  const audit = state.audit;
  if (!audit) return "";
  const term = state.newsSearch.trim().toLowerCase();
  const filters = [
    ["issues", `Com pendências (${audit.newsWithIssues})`],
    ["no_links", `Sem links internos (${audit.news.filter(n => n.issueKeys.has("no_links")).length})`],
    ["no_caption", `Sem legenda (${audit.news.filter(n => n.issueKeys.has("no_caption")).length})`],
    ["seo_meta", `SEO incompleto (${audit.news.filter(n => n.issueKeys.has("seo_meta")).length})`],
    ["base64", `Imagem base64 (${audit.news.filter(n => n.issueKeys.has("base64")).length})`],
    ["all", `Todas (${audit.news.length})`]
  ];

  const rows = audit.news.filter(item => {
    if (state.newsFilter === "issues" && !item.issues.length) return false;
    if (!["all", "issues"].includes(state.newsFilter) && !item.issueKeys.has(state.newsFilter)) return false;
    if (term && !`${item.titulo} ${item.slug} ${item.categoria_nome || ""}`.toLowerCase().includes(term)) return false;
    return true;
  });

  return `<section class="seo-panel">
    <header class="seo-panel-head">
      <div>
        <h2>Auditoria SEO de Notícias (${audit.news.length} publicadas)</h2>
        <p>Ordenadas das mais acessadas para as menos acessadas — priorize corrigir as matérias do topo para ganhar impacto imediato no Google News e Discover.</p>
      </div>
    </header>
    ${coverageHtml(audit.newsCoverage)}
    <div class="seo-filter-row">
      <input type="search" id="seo-news-search" placeholder="Buscar matéria por título ou categoria…" value="${esc(state.newsSearch)}">
      ${filters.map(([key, label]) => `<button type="button" class="seo-chip ${state.newsFilter === key ? "active" : ""}" data-news-filter="${key}">${esc(label)}</button>`).join("")}
    </div>
    ${rows.length ? `<div class="seo-table-wrap"><table class="seo-table">
      <thead><tr><th>Matéria</th><th>Views</th><th>Diagnóstico SEO</th><th>Ações</th></tr></thead>
      <tbody>${rows.slice(0, 60).map(item => `<tr>
        <td><div class="seo-item-title"><strong>${esc(item.titulo)}</strong><small>${esc(item.categoria_nome || "Sem categoria")} · /noticias/${esc(item.slug)}</small></div></td>
        <td><strong>${fmt(item.visualizacoes)}</strong></td>
        <td><div class="seo-issues">${item.issues.length ? item.issues.map(i => `<span class="seo-pill is-${i.severity}">${esc(i.label)}</span>`).join("") : `<span class="seo-pill is-ok">Padrão Google OK</span>`}</div></td>
        <td><div class="seo-row-actions">
          <button type="button" class="seo-link-btn is-primary" data-edit-target="noticia" data-edit-id="${esc(item.id)}">Editar matéria</button>
          <a class="seo-link-btn" href="/noticias/${encodeURIComponent(item.slug)}" target="_blank" rel="noopener">Abrir</a>
        </div></td>
      </tr>`).join("")}</tbody>
    </table></div>` : `<div class="seo-empty">Nenhuma matéria encontrada com este filtro.</div>`}
  </section>`;
}

function renderLocalAuditTab() {
  const audit = state.audit;
  if (!audit) return "";
  const term = state.localSearch.trim().toLowerCase();
  const filters = [
    ["issues", `Com pendências (${audit.localWithIssues})`],
    ["no_img", `Sem foto (${audit.localAll.filter(i => i.issueKeys.has("no_img")).length})`],
    ["short_desc", `Descrição curta (${audit.localAll.filter(i => i.issueKeys.has("short_desc")).length})`],
    ["no_hours", `Sem horário estruturado (${audit.localAll.filter(i => i.issueKeys.has("no_hours")).length})`],
    ["no_nap", `Sem endereço/contato (${audit.localAll.filter(i => i.issueKeys.has("no_nap")).length})`],
    ["turismo", `Turismo (${audit.turismo.length})`],
    ["all", `Todos (${audit.localAll.length})`]
  ];

  const rows = audit.localAll.filter(item => {
    if (state.localFilter === "issues" && !item.issues.length) return false;
    if (state.localFilter === "turismo" && item.table !== "turismo") return false;
    if (!["all", "issues", "turismo"].includes(state.localFilter) && !item.issueKeys.has(state.localFilter)) return false;
    if (term && !`${item.nome} ${item.slug} ${item.categoria_nome || ""}`.toLowerCase().includes(term)) return false;
    return true;
  });

  return `<section class="seo-panel">
    <header class="seo-panel-head">
      <div>
        <h2>Auditoria SEO Local — Guia Comercial (${audit.guia.length}) &amp; Turismo (${audit.turismo.length})</h2>
        <p>Cadastros com foto, descrição rica (≥ 120 caracteres), endereço/telefone completos e horário estruturado aumentam cliques na busca local de Urânia.</p>
      </div>
    </header>
    ${coverageHtml(audit.localCoverage)}
    <div class="seo-filter-row">
      <input type="search" id="seo-local-search" placeholder="Filtrar empresa ou atrativo turístico…" value="${esc(state.localSearch)}">
      ${filters.map(([key, label]) => `<button type="button" class="seo-chip ${state.localFilter === key ? "active" : ""}" data-local-filter="${key}">${esc(label)}</button>`).join("")}
    </div>
    ${rows.length ? `<div class="seo-table-wrap"><table class="seo-table">
      <thead><tr><th>Cadastro</th><th>Tipo</th><th>Diagnóstico SEO Local</th><th>Ações</th></tr></thead>
      <tbody>${rows.slice(0, 80).map(item => `<tr>
        <td><div class="seo-item-title"><strong>${esc(item.nome)}</strong><small>${esc(item.categoria_nome || item.typeLabel)} · ${esc(item.publicUrl)}</small></div></td>
        <td><span class="seo-pill is-info">${esc(item.typeLabel)}</span></td>
        <td><div class="seo-issues">${item.issues.length ? item.issues.map(i => `<span class="seo-pill is-${i.severity}">${esc(i.label)}</span>`).join("") : `<span class="seo-pill is-ok">Perfil completo</span>`}</div></td>
        <td><div class="seo-row-actions">
          <button type="button" class="seo-link-btn is-primary" data-edit-target="${esc(item.table)}" data-edit-id="${esc(item.id)}">Editar cadastro</button>
          <a class="seo-link-btn" href="${esc(item.publicUrl)}" target="_blank" rel="noopener">Abrir</a>
        </div></td>
      </tr>`).join("")}</tbody>
    </table></div>` : `<div class="seo-empty">Nenhum cadastro encontrado com este filtro.</div>`}
  </section>`;
}

function exportCsv() {
  if (!state.audit) return;
  const rows = [["Tipo", "Nome/URL", "Métrica", "Diagnóstico"]];
  (state.google?.searchConsole?.opportunities?.pages || []).forEach(p => {
    rows.push(["Oportunidade GSC (Página)", p.item, `${p.impressions} imp · ${p.clicks} cliques · pos ${p.position.toFixed(1)}`, p.reason]);
  });
  (state.google?.searchConsole?.opportunities?.queries || []).forEach(q => {
    rows.push(["Oportunidade GSC (Consulta)", q.item, `${q.impressions} imp · ${q.clicks} cliques · pos ${q.position.toFixed(1)}`, q.reason]);
  });
  state.audit.news.filter(n => n.issues.length).forEach(n => {
    rows.push(["Notícia", `/noticias/${n.slug}`, `${n.visualizacoes || 0} views`, n.issues.map(i => i.label).join(", ")]);
  });
  state.audit.localAll.filter(l => l.issues.length).forEach(l => {
    rows.push([l.typeLabel, l.publicUrl, l.nome, l.issues.map(i => i.label).join(", ")]);
  });
  const csv = "\ufeff" + rows.map(row => row.map(v => `"${String(v ?? "").replaceAll('"', '""')}"`).join(";")).join("\n");
  const blobUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `saude-seo-eu-amo-urania-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(blobUrl);
}

function render() {
  if (!root) return;
  if (state.loading && !state.audit) {
    root.innerHTML = `<section class="seo-health"><div class="seo-panel"><p>Consultando Search Console, GA4 e auditando conteúdos publicados…</p></div></section>`;
    return;
  }
  if (state.error) {
    root.innerHTML = `<section class="seo-health"><div class="seo-panel">
      <h2>Não foi possível carregar a Saúde SEO</h2>
      <p>${esc(state.error)}</p>
      <div><button type="button" class="admin-button" data-seo-reload>Tentar novamente</button></div>
    </div></section>`;
    return;
  }

  const gscSummary = state.google?.searchConsole?.summary || {};
  const gscOk = !state.google?.error && !state.google?.searchConsole?.error;
  const gaOrganic = state.google?.ga4?.organicSummary || null;
  const gaOk = !state.google?.error && !state.google?.ga4?.error && Boolean(gaOrganic);
  const audit = state.audit || { overallScore: 0, newsWithIssues: 0, localWithIssues: 0, news: [], localAll: [] };
  const oppCount = (state.google?.searchConsole?.opportunities?.pages?.length || 0)
    + (state.google?.searchConsole?.opportunities?.queries?.length || 0);
  const scoreClass = audit.overallScore >= 85 ? "is-good" : audit.overallScore >= 60 ? "is-mid" : "is-low";

  const tabs = [
    ["opportunities", "Oportunidades Google", oppCount],
    ["google", "Search Console & GA4", (state.google?.searchConsole?.queries?.length || 0)],
    ["news", "Notícias", audit.newsWithIssues],
    ["local", "Guia & Turismo", audit.localWithIssues]
  ];

  const body = state.tab === "opportunities" ? renderOpportunitiesTab()
    : state.tab === "google" ? renderGoogleDataTab()
    : state.tab === "news" ? renderNewsAuditTab()
    : renderLocalAuditTab();

  root.innerHTML = `<section class="seo-health" aria-label="Painel de Saúde SEO">
    <div class="seo-health-toolbar">
      <div class="seo-health-period">
        <div class="seo-health-segmented" role="group" aria-label="Período do Google Search Console e GA4">
          ${[7, 28, 90].map(d => `<button type="button" data-seo-days="${d}" aria-pressed="${state.days === d ? "true" : "false"}">${d} dias</button>`).join("")}
        </div>
        <span class="seo-health-meta">${state.loading ? "Atualizando dados…" : `Recorte de ${state.days} dias · auditoria em tempo real do banco`}</span>
      </div>
      <div class="seo-health-actions">
        <button type="button" class="admin-button secondary" data-seo-export>Exportar CSV</button>
        <button type="button" class="admin-button secondary" data-seo-reload>Atualizar</button>
      </div>
    </div>

    <div class="seo-kpi-strip">
      <article class="seo-kpi-item">
        <span class="seo-kpi-label">Saúde Editorial SEO</span>
        <strong class="seo-kpi-value ${scoreClass}">${audit.overallScore}%</strong>
        <span class="seo-kpi-note">${audit.newsWithIssues} ${audit.newsWithIssues === 1 ? "notícia" : "notícias"} e ${audit.localWithIssues} ${audit.localWithIssues === 1 ? "cadastro" : "cadastros"} com melhorias sugeridas</span>
      </article>
      <article class="seo-kpi-item">
        <span class="seo-kpi-label">Cliques no Google (GSC)</span>
        <strong class="seo-kpi-value">${gscOk ? fmt(gscSummary.clicks) : "—"}</strong>
        <span class="seo-kpi-note">${gscOk ? `CTR médio ${fmtPct(gscSummary.ctr)}` : "Aguardando retorno do Search Console"}</span>
      </article>
      <article class="seo-kpi-item">
        <span class="seo-kpi-label">Impressões no Google</span>
        <strong class="seo-kpi-value">${gscOk ? fmt(gscSummary.impressions) : "—"}</strong>
        <span class="seo-kpi-note">${gscOk ? `Posição média ${fmtPos(gscSummary.position)}` : "Pesquisa orgânica"}</span>
      </article>
      <article class="seo-kpi-item">
        <span class="seo-kpi-label">Tráfego Orgânico (GA4)</span>
        <strong class="seo-kpi-value">${gaOk ? fmt(gaOrganic.sessions) : "—"}</strong>
        <span class="seo-kpi-note">${gaOk ? `${fmt(gaOrganic.activeUsers)} usuários · ${fmtPct(gaOrganic.share)} das sessões` : "Canal Organic Search"}</span>
      </article>
      <article class="seo-kpi-item">
        <span class="seo-kpi-label">Oportunidades Rápidas</span>
        <strong class="seo-kpi-value">${gscOk ? fmt(oppCount) : "—"}</strong>
        <span class="seo-kpi-note">Páginas e termos com alto alcance e CTR baixo</span>
      </article>
    </div>

    <nav class="seo-tabs" role="tablist" aria-label="Abas de Saúde SEO">
      ${tabs.map(([id, label, count]) => `<button type="button" role="tab" class="seo-tab-btn ${state.tab === id ? "active" : ""}" aria-selected="${state.tab === id ? "true" : "false"}" data-seo-tab="${id}"><span>${esc(label)}</span><span class="seo-tab-count">${fmt(count)}</span></button>`).join("")}
    </nav>

    ${body}
  </section>`;
}

function bindEvents() {
  const signal = listeners.signal;
  root.addEventListener("click", event => {
    const daysBtn = event.target.closest("[data-seo-days]");
    if (daysBtn) {
      const next = Number(daysBtn.dataset.seoDays);
      if (next && next !== state.days) {
        state.days = next;
        loadData();
      }
      return;
    }
    const tabBtn = event.target.closest("[data-seo-tab]");
    if (tabBtn) {
      state.tab = tabBtn.dataset.seoTab;
      render();
      return;
    }
    const newsFilterBtn = event.target.closest("[data-news-filter]");
    if (newsFilterBtn) {
      state.newsFilter = newsFilterBtn.dataset.newsFilter;
      render();
      return;
    }
    const localFilterBtn = event.target.closest("[data-local-filter]");
    if (localFilterBtn) {
      state.localFilter = localFilterBtn.dataset.localFilter;
      render();
      return;
    }
    if (event.target.closest("[data-seo-reload]")) {
      loadData();
      return;
    }
    if (event.target.closest("[data-seo-export]")) {
      exportCsv();
      return;
    }
    const editBtn = event.target.closest("[data-edit-target]");
    if (editBtn) {
      const target = editBtn.dataset.editTarget;
      const id = editBtn.dataset.editId;
      if (target === "noticia") {
        ctx.navigate?.("noticia_editor", { search: `?id=${encodeURIComponent(id)}` });
      } else if (target === "guia_comercial" || target === "turismo") {
        ctx.editResource?.(target, id);
      }
    }
  }, { signal });

  root.addEventListener("input", event => {
    if (event.target.id === "seo-gsc-search") {
      state.gscSearch = event.target.value;
      render();
      const el = root.querySelector("#seo-gsc-search");
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    } else if (event.target.id === "seo-news-search") {
      state.newsSearch = event.target.value;
      render();
      const el = root.querySelector("#seo-news-search");
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    } else if (event.target.id === "seo-local-search") {
      state.localSearch = event.target.value;
      render();
      const el = root.querySelector("#seo-local-search");
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
  }, { signal });
}

export async function mount(container, options = {}) {
  unmount();
  root = container;
  db = options.db;
  ctx = options;
  listeners = new AbortController();
  options.setTitle?.("Saúde SEO", "Monitore Search Console, tráfego orgânico no GA4 e pendências SEO em tempo real.");
  options.setPrimaryAction?.("");
  if (!temPermissao(options.access?.admin, "insights", "ler")) {
    root.innerHTML = `<section class="seo-panel"><p>Seu perfil não possui permissão para consultar relatórios de audiência e SEO.</p></section>`;
    return;
  }
  bindEvents();
  await loadData();
}

export function unmount() {
  requestSeq++;
  listeners?.abort();
  listeners = null;
  root = null;
  db = null;
  ctx = {};
}
