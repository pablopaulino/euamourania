const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));

const fmt = value => Number(value || 0).toLocaleString("pt-BR");

const fmtCompact = value => {
  const n = Number(value || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(".", ",")}M`;
  if (n >= 10000) return `${(n / 1000).toFixed(1).replace(".", ",")}k`;
  return fmt(n);
};

export const ICONS = {
  all: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 2.5 7 10 11l7.5-4L10 3Z"/><path d="m2.5 10.5 7.5 4 7.5-4"/><path d="m2.5 14 7.5 4 7.5-4"/></svg>',
  site: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M2.8 10h14.4"/><path d="M10 2.5c2.2 2 3.3 4.6 3.3 7.5s-1.1 5.5-3.3 7.5c-2.2-2-3.3-4.6-3.3-7.5s1.1-5.5 3.3-7.5Z"/></svg>',
  app: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2.2" width="10" height="15.6" rx="2.2"/><path d="M9 14.8h2"/></svg>',
  area: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16.5h14"/><path d="M3.5 13 7.5 8.5l4 2.5 5-6v11.5h-13V13Z" fill="currentColor" fill-opacity=".16" stroke="none"/><path d="M3.5 13 7.5 8.5l4 2.5 5-6"/></svg>',
  line: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16.5h14"/><path d="M3.5 13.5 8 8.5l4 3 4.5-6.5"/><circle cx="8" cy="8.5" r="1.4" fill="currentColor"/><circle cx="12" cy="11.5" r="1.4" fill="currentColor"/><circle cx="16.5" cy="5" r="1.4" fill="currentColor"/></svg>',
  bar: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16.5h14"/><rect x="4.2" y="9.5" width="2.8" height="7" rx=".8" fill="currentColor" stroke="none"/><rect x="8.6" y="5" width="2.8" height="11.5" rx=".8" fill="currentColor" stroke="none"/><rect x="13" y="7.5" width="2.8" height="9" rx=".8" fill="currentColor" stroke="none"/></svg>',
  compare: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14.5 7.5 9l4 2.2 5.5-5.7"/><path d="M3 11 7.5 13.5l4-5 5.5 2.5" stroke-dasharray="2.5 2.5"/></svg>'
};

function computeScale(maxVal) {
  const safeMax = Math.max(1, Number(maxVal || 0));
  const rawStep = safeMax / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceStep = magnitude;
  if (normalized > 5) niceStep = 10 * magnitude;
  else if (normalized > 2) niceStep = 5 * magnitude;
  else if (normalized > 1) niceStep = 2 * magnitude;
  const ceiling = Math.max(4, Math.ceil(safeMax / niceStep) * niceStep);
  return {
    ceiling,
    ticks: [0, ceiling * 0.25, ceiling * 0.5, ceiling * 0.75, ceiling]
  };
}

// Monotone cubic Hermite spline (Fritsch-Carlson) so smooth curves never dip below zero or overshoot.
function buildMonotonePath(coords) {
  if (!coords.length) return "";
  if (coords.length === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  if (coords.length === 2) {
    return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)} L ${coords[1].x.toFixed(1)} ${coords[1].y.toFixed(1)}`;
  }
  const n = coords.length;
  const dx = new Array(n - 1);
  const dy = new Array(n - 1);
  const slopes = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = coords[i + 1].x - coords[i].x || 1;
    dy[i] = coords[i + 1].y - coords[i].y;
    slopes[i] = dy[i] / dx[i];
  }
  const tangents = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = dx[i - 1] + 2 * dx[i];
      const w2 = 2 * dx[i - 1] + dx[i];
      tangents[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const hypot = Math.hypot(a, b);
      if (hypot > 3) {
        const scale = 3 / hypot;
        tangents[i] = scale * a * slopes[i];
        tangents[i + 1] = scale * b * slopes[i];
      }
    }
  }
  let path = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i] / 3;
    const cp1x = coords[i].x + step;
    const cp1y = coords[i].y + tangents[i] * step;
    const cp2x = coords[i + 1].x - step;
    const cp2y = coords[i + 1].y - tangents[i + 1] * step;
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${coords[i + 1].x.toFixed(1)} ${coords[i + 1].y.toFixed(1)}`;
  }
  return path;
}

function buildAreaPath(linePath, coords, baseY) {
  if (!coords.length) return "";
  const first = coords[0];
  const last = coords[coords.length - 1];
  return `${linePath} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${first.x.toFixed(1)} ${baseY.toFixed(1)} Z`;
}

function summaryMetrics(points, dual) {
  const count = Math.max(1, points.length);
  const sumPrimary = points.reduce((acc, p) => acc + Number(p.primary || 0), 0);
  const sumSecondary = dual ? points.reduce((acc, p) => acc + Number(p.secondary || 0), 0) : 0;
  const total = dual ? sumPrimary + sumSecondary : sumPrimary;
  const avg = Math.round(total / count);
  const peak = points.reduce((best, item) => {
    const val = dual ? Number(item.total ?? (Number(item.primary || 0) + Number(item.secondary || 0))) : Number(item.primary || 0);
    return val > best.val ? { val, label: item.fullLabel || item.label } : best;
  }, { val: -1, label: "—" });
  return { total, sumPrimary, sumSecondary, avg, peak };
}

function idleReadoutHtml(stats, { dual, primaryLabel, secondaryLabel, primaryColor, secondaryColor, unit, showAvg }) {
  const pPct = stats.total > 0 ? Math.round((stats.sumPrimary / stats.total) * 100) : 0;
  const sPct = stats.total > 0 ? 100 - pPct : 0;
  const legend = dual
    ? `<span class="achart-legend-item"><i style="background:${primaryColor}"></i>${esc(primaryLabel)}: <b>${fmt(stats.sumPrimary)}</b> (${pPct}%)</span>
       <span class="achart-legend-item"><i style="background:${secondaryColor}"></i>${esc(secondaryLabel)}: <b>${fmt(stats.sumSecondary)}</b> (${sPct}%)</span>`
    : `<span class="achart-legend-item"><i style="background:${primaryColor}"></i>${esc(primaryLabel)}: <b>${fmt(stats.total)}</b></span>`;
  const avgTag = showAvg ? `<span class="achart-legend-item is-avg"><i class="dashed"></i>Média: <b>${fmt(stats.avg)}</b></span>` : "";
  const peakText = stats.peak.val > 0 ? `Pico: <b>${fmt(stats.peak.val)}</b> em ${esc(stats.peak.label)}` : `Sem ${esc(unit)} no período`;
  return `<div class="achart-readout-main"><span class="achart-readout-badge">Resumo</span><span class="achart-readout-copy">Total: <b>${fmt(stats.total)}</b> · Média: <b>${fmt(stats.avg)}</b> · ${peakText}</span></div><div class="achart-legend">${legend}${avgTag}</div>`;
}

function renderSvgChart(points, cfg, stats) {
  const {
    id, type, dual, primaryLabel, secondaryLabel, primaryColor, secondaryColor,
    unit, showAvg, showValues, compact
  } = cfg;
  const W = 760;
  const H = compact ? 206 : 252;
  const pad = { top: showValues ? 26 : 16, right: 16, bottom: 34, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const baseY = pad.top + plotH;

  const maxRaw = Math.max(
    1,
    ...points.map(p => dual ? Math.max(Number(p.primary || 0), Number(p.secondary || 0)) : Number(p.primary || 0))
  );
  const { ceiling, ticks } = computeScale(maxRaw);
  const n = points.length;
  const xAt = idx => n === 1 ? pad.left + plotW / 2 : pad.left + (idx / (n - 1)) * plotW;
  const yAt = val => baseY - (Math.max(0, Number(val || 0)) / ceiling) * plotH;

  const primaryCoords = points.map((p, i) => ({ x: xAt(i), y: yAt(p.primary) }));
  const secondaryCoords = dual ? points.map((p, i) => ({ x: xAt(i), y: yAt(p.secondary) })) : [];

  const primaryLine = buildMonotonePath(primaryCoords);
  const secondaryLine = dual ? buildMonotonePath(secondaryCoords) : "";
  const primaryArea = type === "area" ? buildAreaPath(primaryLine, primaryCoords, baseY) : "";
  const secondaryArea = type === "area" && dual ? buildAreaPath(secondaryLine, secondaryCoords, baseY) : "";

  const gradPrimaryId = `achart-gp-${id}`;
  const gradSecondaryId = `achart-gs-${id}`;

  const gridLines = ticks.map(tick => {
    const y = yAt(tick);
    return `<g class="achart-grid-row">
      <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" class="${tick === 0 ? "achart-axis-base" : "achart-grid-line"}"/>
      <text x="${pad.left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="achart-y-label">${esc(fmtCompact(tick))}</text>
    </g>`;
  }).join("");

  const avgReference = showAvg && stats.total > 0 && !dual
    ? (() => {
        const y = yAt(stats.avg);
        const pillY = Math.max(pad.top + 2, y - 19);
        return `<g class="achart-avg-ref">
          <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${primaryColor}" stroke-opacity="0.5" stroke-width="1.35" stroke-dasharray="5 5"/>
          <rect x="${pad.left + 6}" y="${pillY.toFixed(1)}" width="74" height="16" rx="8" fill="#ffffff" fill-opacity="0.92" stroke="${primaryColor}" stroke-opacity="0.35"/>
          <text x="${pad.left + 43}" y="${(pillY + 11).toFixed(1)}" text-anchor="middle" class="achart-avg-label" fill="${primaryColor}">Média ${esc(fmtCompact(stats.avg))}</text>
        </g>`;
      })()
    : "";

  const labelStep = n <= 12 ? 1 : n <= 24 ? 3 : n <= 40 ? 4 : Math.ceil(n / 10);
  const xLabels = points.map((p, i) => {
    const isLast = i === n - 1;
    const tooCloseToLast = !isLast && (n - 1 - i) < Math.max(1, Math.ceil(labelStep * 0.6));
    if (i !== 0 && !isLast && (i % labelStep !== 0 || tooCloseToLast)) return "";
    const x = xAt(i);
    const anchor = i === 0 ? "start" : isLast ? "end" : "middle";
    return `<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="${anchor}" class="achart-x-label">${esc(p.label)}</text>`;
  }).join("");

  const valueStep = n <= 14 ? 1 : n <= 31 ? 3 : Math.ceil(n / 10);
  const dotRadius = n <= 16 ? 3.8 : n <= 35 ? 2.8 : 2;
  const hitWidth = n === 1 ? plotW : Math.max(8, plotW / n);

  const dotsAndHits = points.map((p, i) => {
    const pc = primaryCoords[i];
    const sc = dual ? secondaryCoords[i] : null;
    const totalVal = dual ? Number(p.primary || 0) + Number(p.secondary || 0) : Number(p.primary || 0);
    const aria = dual
      ? `${p.fullLabel}: ${fmt(totalVal)} ${unit} (${primaryLabel}: ${fmt(p.primary)}, ${secondaryLabel}: ${fmt(p.secondary)})`
      : `${p.fullLabel}: ${fmt(p.primary)} ${unit}`;
    const valueTag = showValues && (i % valueStep === 0 || i === n - 1)
      ? `<text x="${pc.x.toFixed(1)}" y="${Math.max(12, pc.y - 8).toFixed(1)}" text-anchor="middle" class="achart-val-label">${esc(fmtCompact(p.primary))}</text>`
      : "";
    const hitX = Math.max(pad.left, pc.x - hitWidth / 2);
    const hitW = Math.min(W - pad.right - hitX, hitWidth);
    return `<g class="achart-point-group" data-achart-idx="${i}">
      <line class="achart-guide" x1="${pc.x.toFixed(1)}" y1="${pad.top}" x2="${pc.x.toFixed(1)}" y2="${baseY}"/>
      ${sc ? `<circle class="achart-dot achart-dot-secondary" cx="${sc.x.toFixed(1)}" cy="${sc.y.toFixed(1)}" r="${dotRadius}" fill="${secondaryColor}"/>` : ""}
      <circle class="achart-dot achart-dot-primary" cx="${pc.x.toFixed(1)}" cy="${pc.y.toFixed(1)}" r="${dotRadius}" fill="${primaryColor}"/>
      ${valueTag}
      <rect class="achart-hit" x="${hitX.toFixed(1)}" y="${pad.top}" width="${Math.max(6, hitW).toFixed(1)}" height="${plotH}"
        tabindex="0" role="button" aria-label="${esc(aria)}"
        data-achart-hit="${i}"
        data-x-pct="${((pc.x / W) * 100).toFixed(2)}"
        data-label="${esc(p.fullLabel || p.label)}"
        data-primary="${Number(p.primary || 0)}"
        data-secondary="${Number(p.secondary || 0)}"
        data-total="${totalVal}"/>
    </g>`;
  }).join("");

  return `<div class="achart-svg-stage">
    <svg class="achart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cfg.ariaLabel || "Gráfico de audiência")}">
      <defs>
        <linearGradient id="${gradPrimaryId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${primaryColor}" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="${primaryColor}" stop-opacity="0.01"/>
        </linearGradient>
        ${dual ? `<linearGradient id="${gradSecondaryId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${secondaryColor}" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="${secondaryColor}" stop-opacity="0.01"/>
        </linearGradient>` : ""}
      </defs>
      ${gridLines}
      ${avgReference}
      ${primaryArea ? `<path class="achart-area" d="${primaryArea}" fill="url(#${gradPrimaryId})"/>` : ""}
      ${secondaryArea ? `<path class="achart-area" d="${secondaryArea}" fill="url(#${gradSecondaryId})"/>` : ""}
      <path class="achart-line" d="${primaryLine}" stroke="${primaryColor}" fill="none"/>
      ${secondaryLine ? `<path class="achart-line achart-line-secondary" d="${secondaryLine}" stroke="${secondaryColor}" fill="none"/>` : ""}
      ${xLabels}
      ${dotsAndHits}
    </svg>
    <div class="achart-tooltip" data-achart-tooltip hidden></div>
  </div>`;
}

function renderBarChart(points, cfg, stats) {
  const {
    dual, primaryLabel, secondaryLabel, primaryColor, secondaryColor,
    unit, showAvg, showValues, compact
  } = cfg;
  const maxVal = Math.max(
    1,
    ...points.map(p => dual ? Math.max(Number(p.primary || 0), Number(p.secondary || 0)) : Number(p.primary || 0))
  );
  const { ceiling } = computeScale(maxVal);
  const barMaxHeight = compact ? 132 : 168;
  const avgPct = showAvg && stats.total > 0 && !dual ? Math.min(96, Math.round((stats.avg / ceiling) * 100)) : null;

  const columns = points.map((p, idx) => {
    const primary = Number(p.primary || 0);
    const secondary = Number(p.secondary || 0);
    const total = dual ? primary + secondary : primary;
    const hPrimary = primary > 0 ? Math.max(4, Math.round((primary / ceiling) * barMaxHeight)) : 2;
    const hSecondary = secondary > 0 ? Math.max(4, Math.round((secondary / ceiling) * barMaxHeight)) : 2;
    const aria = dual
      ? `${p.fullLabel}: ${fmt(total)} ${unit} (${primaryLabel}: ${fmt(primary)}, ${secondaryLabel}: ${fmt(secondary)})`
      : `${p.fullLabel}: ${fmt(primary)} ${unit}`;
    const barBody = dual
      ? `<span class="audience-bar-pair">
           <span class="audience-bar is-primary" style="height:${hPrimary}px;background:${primaryColor}"></span>
           <span class="audience-bar is-secondary" style="height:${hSecondary}px;background:${secondaryColor}"></span>
         </span>`
      : `<span class="audience-bar" style="height:${hPrimary}px;background:${primaryColor}"></span>`;
    return `<div class="audience-bar-wrap ${dual ? "is-dual" : ""}">
      <button type="button" class="audience-column" data-chart-bar
        data-achart-hit="${idx}"
        data-label="${esc(p.fullLabel || p.label)}"
        data-primary="${primary}"
        data-secondary="${secondary}"
        data-total="${total}"
        title="${esc(aria)}" aria-label="${esc(aria)}">
        <strong class="audience-bar-value">${esc(fmtCompact(total))}</strong>
        ${barBody}
      </button>
      <small>${esc(p.label)}</small>
    </div>`;
  }).join("");

  const avgOverlay = avgPct !== null
    ? `<div class="achart-bar-avg" style="bottom:calc(28px + ${Math.round((avgPct / 100) * barMaxHeight)}px);border-color:${primaryColor}"><span>Média ${esc(fmtCompact(stats.avg))}</span></div>`
    : "";

  return `<div class="achart-bar-stage">
    ${avgOverlay}
    <div class="audience-chart ${showValues ? "show-values" : ""} ${compact ? "is-compact" : ""}" aria-label="${esc(cfg.ariaLabel || "Visualizações por dia")}">${columns}</div>
  </div>`;
}

export function renderInteractiveChart(options = {}) {
  const cfg = {
    id: options.id || "main",
    type: ["line", "area", "bar"].includes(options.type) ? options.type : "area",
    points: Array.isArray(options.points) ? options.points : [],
    dual: Boolean(options.dual),
    primaryLabel: options.primaryLabel || "Site",
    secondaryLabel: options.secondaryLabel || "App Viva Urânia",
    primaryColor: options.primaryColor || "#1e6b73",
    secondaryColor: options.secondaryColor || "#f26722",
    unit: options.unit || "visualizações",
    showAvg: options.showAvg !== false,
    showValues: Boolean(options.showValues),
    compact: Boolean(options.compact),
    ariaLabel: options.ariaLabel || "Evolução no período",
    emptyText: options.emptyText || "Sem dados no período selecionado."
  };

  if (!cfg.points.length) {
    return `<div class="empty-state compact">${esc(cfg.emptyText)}</div>`;
  }

  const stats = summaryMetrics(cfg.points, cfg.dual);
  const idleHtml = idleReadoutHtml(stats, cfg);
  const bodyHtml = cfg.type === "bar" ? renderBarChart(cfg.points, cfg, stats) : renderSvgChart(cfg.points, cfg, stats);

  return `<div class="achart-box"
    data-achart-id="${esc(cfg.id)}"
    data-achart-dual="${cfg.dual ? "1" : "0"}"
    data-primary-label="${esc(cfg.primaryLabel)}"
    data-secondary-label="${esc(cfg.secondaryLabel)}"
    data-primary-color="${esc(cfg.primaryColor)}"
    data-secondary-color="${esc(cfg.secondaryColor)}"
    data-unit="${esc(cfg.unit)}">
    <div class="achart-readout" data-achart-readout>${idleHtml}</div>
    <template data-achart-idle>${idleHtml}</template>
    ${bodyHtml}
  </div>`;
}

export function renderChannelDonut({
  siteViews = 0, appViews = 0,
  siteSessions = 0, appSessions = 0,
  siteNews = 0, appNews = 0,
  siteActions = 0, appActions = 0
} = {}) {
  const totalViews = Number(siteViews || 0) + Number(appViews || 0);
  const sitePct = totalViews > 0 ? Math.round((siteViews / totalViews) * 100) : 0;
  const appPct = totalViews > 0 ? 100 - sitePct : 0;
  const r = 46;
  const circumference = 2 * Math.PI * r;
  const siteDash = totalViews > 0 ? (siteViews / totalViews) * circumference : 0;
  const appDash = totalViews > 0 ? Math.max(0, circumference - siteDash) : 0;

  const rows = [
    ["Visualizações", siteViews, appViews],
    ["Sessões", siteSessions, appSessions],
    ["Notícias lidas", siteNews, appNews],
    ["Ações úteis", siteActions, appActions]
  ].map(([label, s, a]) => {
    const t = Number(s || 0) + Number(a || 0);
    const sp = t > 0 ? Math.round((s / t) * 100) : 0;
    const ap = t > 0 ? 100 - sp : 0;
    return `<div class="achart-split-row">
      <div class="achart-split-head"><strong>${esc(label)}</strong><span>${fmt(s)} site (${sp}%) · ${fmt(a)} app (${ap}%)</span></div>
      <div class="achart-split-track" role="img" aria-label="${esc(label)}: ${sp}% Site, ${ap}% App">
        <i class="is-site" style="width:${t > 0 ? Math.max(sp, s > 0 ? 3 : 0) : 50}%"></i>
        <i class="is-app" style="width:${t > 0 ? Math.max(ap, a > 0 ? 3 : 0) : 50}%"></i>
      </div>
    </div>`;
  }).join("");

  return `<div class="achart-donut-layout">
    <div class="achart-donut-figure">
      <svg viewBox="0 0 120 120" width="132" height="132" role="img" aria-label="Participação Site ${sitePct}% e App ${appPct}%">
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="#edf2f1" stroke-width="14"/>
        ${totalViews > 0 ? `
          <circle cx="60" cy="60" r="${r}" fill="none" stroke="#1e6b73" stroke-width="14"
            stroke-dasharray="${siteDash.toFixed(1)} ${circumference.toFixed(1)}"
            transform="rotate(-90 60 60)"/>
          <circle cx="60" cy="60" r="${r}" fill="none" stroke="#f26722" stroke-width="14"
            stroke-dasharray="${appDash.toFixed(1)} ${circumference.toFixed(1)}"
            stroke-dashoffset="${(-siteDash).toFixed(1)}"
            transform="rotate(-90 60 60)"/>
        ` : ""}
        <text x="60" y="56" text-anchor="middle" class="achart-donut-total">${esc(fmtCompact(totalViews))}</text>
        <text x="60" y="72" text-anchor="middle" class="achart-donut-sub">views totais</text>
      </svg>
      <div class="achart-donut-pills">
        <button type="button" class="achart-channel-jump is-site" data-audience-scope="site"><i></i>Site · ${sitePct}%</button>
        <button type="button" class="achart-channel-jump is-app" data-audience-scope="app"><i></i>App · ${appPct}%</button>
      </div>
    </div>
    <div class="achart-split-list">${rows}</div>
  </div>`;
}

export function renderPlatformBar(android = 0, ios = 0) {
  const a = Number(android || 0), i = Number(ios || 0), t = a + i;
  const ap = t > 0 ? Math.round((a / t) * 100) : 0;
  const ip = t > 0 ? 100 - ap : 0;
  return `<div class="achart-split-row">
    <div class="achart-split-head"><strong>Android vs iPhone (push ativo)</strong><span>Android: ${fmt(a)} (${ap}%) · iPhone: ${fmt(i)} (${ip}%)</span></div>
    <div class="achart-split-track">
      <i class="is-site" style="width:${t > 0 ? Math.max(ap, a > 0 ? 4 : 0) : 50}%"></i>
      <i class="is-app" style="width:${t > 0 ? Math.max(ip, i > 0 ? 4 : 0) : 50}%"></i>
    </div>
  </div>`;
}

function activatePoint(box, hitEl, pin = false) {
  const idx = hitEl.dataset.achartHit;
  const dual = box.dataset.achartDual === "1";
  const primaryLabel = box.dataset.primaryLabel || "Site";
  const secondaryLabel = box.dataset.secondaryLabel || "App";
  const primaryColor = box.dataset.primaryColor || "#1e6b73";
  const secondaryColor = box.dataset.secondaryColor || "#f26722";
  const unit = box.dataset.unit || "visualizações";
  const label = hitEl.dataset.label || "";
  const primary = Number(hitEl.dataset.primary || 0);
  const secondary = Number(hitEl.dataset.secondary || 0);
  const total = Number(hitEl.dataset.total || 0);

  if (pin) {
    if (box.dataset.pinnedIdx === idx) {
      delete box.dataset.pinnedIdx;
      resetPoint(box);
      return;
    }
    box.dataset.pinnedIdx = idx;
  }

  box.querySelectorAll(".achart-point-group.is-active, [data-chart-bar].active").forEach(el => {
    el.classList.remove("is-active", "active");
  });
  const group = box.querySelector(`.achart-point-group[data-achart-idx="${idx}"]`);
  if (group) group.classList.add("is-active");
  if (hitEl.hasAttribute("data-chart-bar")) hitEl.classList.add("active");

  const readout = box.querySelector("[data-achart-readout]");
  if (readout) {
    const pPct = total > 0 ? Math.round((primary / total) * 100) : 0;
    const sPct = total > 0 ? 100 - pPct : 0;
    const details = dual
      ? `<span class="achart-legend-item"><i style="background:${primaryColor}"></i>${esc(primaryLabel)}: <b>${fmt(primary)}</b> (${pPct}%)</span>
         <span class="achart-legend-item"><i style="background:${secondaryColor}"></i>${esc(secondaryLabel)}: <b>${fmt(secondary)}</b> (${sPct}%)</span>`
      : `<span class="achart-legend-item"><i style="background:${primaryColor}"></i>${esc(primaryLabel)}: <b>${fmt(primary)}</b> ${esc(unit)}</span>`;
    readout.innerHTML = `<div class="achart-readout-main"><span class="achart-readout-badge is-live">${esc(label)}</span><span class="achart-readout-copy">Total: <b>${fmt(total)}</b> ${esc(unit)}</span></div><div class="achart-legend">${details}</div>`;
  }

  const tooltip = box.querySelector("[data-achart-tooltip]");
  if (tooltip && hitEl.dataset.xPct) {
    const xPct = Math.min(84, Math.max(16, Number(hitEl.dataset.xPct)));
    tooltip.style.left = `${xPct}%`;
    tooltip.innerHTML = dual
      ? `<strong>${esc(label)}</strong><span>Total: <b>${fmt(total)}</b></span><span class="tip-row"><i style="background:${primaryColor}"></i>${esc(primaryLabel)}: <b>${fmt(primary)}</b></span><span class="tip-row"><i style="background:${secondaryColor}"></i>${esc(secondaryLabel)}: <b>${fmt(secondary)}</b></span>`
      : `<strong>${esc(label)}</strong><span class="tip-row"><i style="background:${primaryColor}"></i>${fmt(primary)} ${esc(unit)}</span>`;
    tooltip.hidden = false;
  }
}

function resetPoint(box) {
  if (box.dataset.pinnedIdx) return;
  box.querySelectorAll(".achart-point-group.is-active, [data-chart-bar].active").forEach(el => {
    el.classList.remove("is-active", "active");
  });
  const readout = box.querySelector("[data-achart-readout]");
  const tpl = box.querySelector("template[data-achart-idle]");
  if (readout && tpl) readout.innerHTML = tpl.innerHTML;
  const tooltip = box.querySelector("[data-achart-tooltip]");
  if (tooltip) tooltip.hidden = true;
}

export function bindChartInteractions(container, signal) {
  container.addEventListener("pointerover", event => {
    const hit = event.target.closest("[data-achart-hit]");
    if (!hit) return;
    const box = hit.closest(".achart-box");
    if (!box || box.dataset.pinnedIdx) return;
    activatePoint(box, hit, false);
  }, { signal });

  container.addEventListener("focusin", event => {
    const hit = event.target.closest("[data-achart-hit]");
    if (!hit) return;
    const box = hit.closest(".achart-box");
    if (!box) return;
    activatePoint(box, hit, false);
  }, { signal });

  container.addEventListener("pointerout", event => {
    const box = event.target.closest(".achart-box");
    if (!box) return;
    if (event.relatedTarget && box.contains(event.relatedTarget)) return;
    resetPoint(box);
  }, { signal });

  container.addEventListener("click", event => {
    const hit = event.target.closest("[data-achart-hit]");
    if (!hit) return;
    const box = hit.closest(".achart-box");
    if (!box) return;
    activatePoint(box, hit, true);
  }, { signal });

  container.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const hit = event.target.closest("[data-achart-hit]");
    if (!hit) return;
    const box = hit.closest(".achart-box");
    if (!box) return;
    event.preventDefault();
    activatePoint(box, hit, true);
  }, { signal });
}
