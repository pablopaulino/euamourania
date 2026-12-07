import { callPublicRpc } from "./publicDataService.js";

const SESSION_KEY = "euamourania_audience_session";
const SOURCE_KEY = "euamourania_audience_source";
const EVENT_TYPES = new Set([
  "melhores_index_view",
  "melhores_edition_view",
  "melhores_voting_center_view",
  "melhores_results_view",
  "melhores_hall_view",
  "melhores_winner_view",
  "melhores_rules_view",
  "melhores_method_view",
  "melhores_permanent_category_view",
  "melhores_transparency_view",
  "melhores_transparency_print",
  "melhores_vote_start",
  "melhores_vote_complete",
  "melhores_vote_abandon",
  "melhores_vote_error",
  "melhores_category_view",
  "melhores_nominee_impression",
  "melhores_indication_start",
  "melhores_indication_complete",
  "melhores_indication_error",
  "melhores_share_click",
  "melhores_cta_click"
]);

function sessionHash() {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const value = crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    sessionStorage.setItem(SESSION_KEY, value);
    return value;
  } catch {
    return null;
  }
}

function normalizedSource() {
  try {
    const stored = sessionStorage.getItem(SOURCE_KEY);
    if (stored) return stored;
    const utm = new URLSearchParams(location.search).get("utm_source");
    const ref = document.referrer ? new URL(document.referrer) : null;
    const value = (utm || (!ref || ref.origin === location.origin ? "Direto" : ref.hostname)).slice(0, 160);
    sessionStorage.setItem(SOURCE_KEY, value);
    return value;
  } catch {
    return "Direto";
  }
}

function deviceType() {
  const width = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0) || 1024;
  if (width < 768) return "mobile";
  if (width < 1100) return "tablet";
  return "desktop";
}

export function registrarEventoMelhores(tipo, { edicaoId = null, destino = null, metadados = {} } = {}) {
  if (!EVENT_TYPES.has(tipo) || typeof location === "undefined") return;
  callPublicRpc("registrar_evento_site", {
    p_tipo: tipo,
    p_pagina: location.pathname,
    p_recurso_tipo: "melhores_de_urania",
    p_recurso_id: edicaoId,
    p_destino: destino,
    p_sessao_hash: sessionHash(),
    p_origem: normalizedSource(),
    p_dispositivo: deviceType(),
    p_metadados: {
      ...metadados,
      url: location.href
    }
  }, { timeout: 3500, keepalive: true }).catch(error => {
    console.debug("Métrica Melhores de Urânia não registrada:", error?.message || error);
  });
}

export function registrarPageViewSpa(pagina = "", edicaoId = null) {
  if (typeof location === "undefined") return;
  const targetPage = pagina || location.pathname;
  callPublicRpc("registrar_evento_site", {
    p_tipo: "page_view",
    p_pagina: targetPage,
    p_recurso_tipo: "melhores_de_urania",
    p_recurso_id: edicaoId,
    p_destino: null,
    p_sessao_hash: sessionHash(),
    p_origem: normalizedSource(),
    p_dispositivo: deviceType(),
    p_metadados: { spa: true, url: location.href }
  }, { timeout: 3500, keepalive: true }).catch(() => {});
  if (typeof window !== "undefined" && typeof window.gtag === "function") {
    try {
      window.gtag("event", "page_view", {
        page_path: targetPage,
        page_location: location.href,
        page_title: document.title
      });
    } catch {}
  }
}
