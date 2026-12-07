const crypto = require("crypto");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://omhcpbphvtihqwdkbsbf.supabase.co";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY || process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY || "";
const TURNSTILE_HOSTNAMES = (process.env.TURNSTILE_ALLOWED_HOSTNAMES || "euamourania.com.br,www.euamourania.com.br,melhores.euamourania.com.br")
  .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);

const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (res, status, body) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(status).send(JSON.stringify(body));
};
const clean = (value, max = 500) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
const getHeader = (req, name) => String(req.headers[name.toLowerCase()] || "");
const firstIp = req => (getHeader(req, "x-forwarded-for").split(",")[0] || req.socket?.remoteAddress || "").trim();
const hash = value => crypto.createHash("sha256").update(String(value || "")).digest("hex");

async function rest(path, { method = "GET", body } = {}) {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente.");
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (method === "POST") headers.Prefer = "return=representation";
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000)
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = { message: text.slice(0, 200) }; }
  }
  if (!response.ok) {
    const error = new Error(data?.message || `Supabase ${response.status}`);
    error.status = response.status;
    error.details = data;
    throw error;
  }
  return data;
}

async function verifyTurnstile(token, ip) {
  if (!TURNSTILE_SECRET) return { ok: false, reason: "missing-turnstile-secret" };
  if (!token) return { ok: false, reason: "missing-token" };
  const body = new URLSearchParams();
  body.set("secret", TURNSTILE_SECRET);
  body.set("response", String(token));
  body.set("remoteip", ip || "");
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(8000)
  });
  const data = await response.json().catch(() => ({}));
  const hostname = String(data.hostname || "").toLowerCase();
  const validAction = !data.action || data.action === "indication";
  const validHost = !hostname || TURNSTILE_HOSTNAMES.includes(hostname);
  return {
    ok: data.success === true && validAction && validHost,
    reason: data["error-codes"]?.join(",") || "invalid-token"
  };
}

function indicationsOpen(edition) {
  const now = Date.now();
  const start = edition.indicacoes_inicio ? new Date(edition.indicacoes_inicio).getTime() : Infinity;
  const end = edition.indicacoes_fim ? new Date(edition.indicacoes_fim).getTime() : -Infinity;
  return edition.status === "indicacoes_abertas" && start <= now && now <= end;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { ok: false, message: "Método não permitido." });
  }
  try {
    let payload;
    try {
      payload = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    } catch {
      return json(res, 400, { ok: false, message: "Requisição inválida." });
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return json(res, 400, { ok: false, message: "Requisição inválida." });
    }
    const edicaoId = String(payload.edicao_id || "");
    const categoriaId = String(payload.categoria_id || "");
    const nomeIndicado = clean(payload.nome_indicado, 160);
    const honeypot = clean(payload.website || payload.site || payload.url, 200);
    if (honeypot) return json(res, 200, { ok: true, message: "Indicação recebida para análise." });

    if (![edicaoId, categoriaId].every(v => uuidRe.test(v))) return json(res, 400, { ok: false, message: "Edição ou categoria inválida." });
    if (nomeIndicado.length < 3) return json(res, 400, { ok: false, message: "Informe o nome indicado." });

    const ip = firstIp(req);
    if (!TURNSTILE_SECRET) {
      console.error("melhores-indicar: TURNSTILE_SECRET_KEY ausente.");
      return json(res, 503, { ok: false, message: "Verificação de segurança ausente. Configure o Turnstile para receber indicações." });
    }
    const turnstile = await verifyTurnstile(payload.turnstile_token || payload.cf_turnstile_response, ip);
    if (!turnstile.ok) return json(res, 403, { ok: false, message: "Confirmação de segurança inválida. Atualize a página e tente novamente." });

    const [edition] = await rest(`melhores_edicoes?select=id,status,indicacoes_inicio,indicacoes_fim&limit=1&id=eq.${edicaoId}`);
    if (!edition || !indicationsOpen(edition)) return json(res, 403, { ok: false, message: "As indicações não estão abertas neste momento." });

    const [category] = await rest(`melhores_categorias?select=id,edicao_id,status,visibilidade_publica,permite_indicacao_publica&limit=1&id=eq.${categoriaId}&edicao_id=eq.${edicaoId}`);
    if (!category || category.status !== "ativo" || category.visibilidade_publica !== true || category.permite_indicacao_publica !== true) {
      return json(res, 400, { ok: false, message: "Categoria indisponível para indicações." });
    }

    const rateSecret = process.env.MELHORES_VOTO_SECRET || SERVICE_KEY;
    const sourceHash = hash(`${edicaoId}|${categoriaId}|${ip}|${rateSecret}`).slice(0, 20);
    const [catRateAllowed, editionRateAllowed] = await Promise.all([
      rest("rpc/melhores_voto_rate_check", {
        method: "POST",
        body: { p_chave: hash(`indicacao:cat:${edicaoId}:${categoriaId}:${ip}:${rateSecret}`), p_limite: 5, p_janela_segundos: 900 }
      }).catch(() => true),
      rest("rpc/melhores_voto_rate_check", {
        method: "POST",
        body: { p_chave: hash(`indicacao:edicao:${edicaoId}:${ip}:${rateSecret}`), p_limite: 25, p_janela_segundos: 900 }
      }).catch(() => true)
    ]);
    if (!catRateAllowed || !editionRateAllowed) {
      return json(res, 429, { ok: false, message: "Muitas indicações em sequência. Tente novamente mais tarde." });
    }

    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const duplicate = await rest(`melhores_indicacoes?select=id&edicao_id=eq.${edicaoId}&categoria_id=eq.${categoriaId}&nome_indicado=ilike.${encodeURIComponent(nomeIndicado)}&criado_em=gte.${encodeURIComponent(fifteenMinutesAgo)}&limit=1`).catch(() => []);
    if (Array.isArray(duplicate) && duplicate.length) {
      return json(res, 200, { ok: true, duplicada: true, message: "Esta indicação já foi recebida recentemente para esta categoria." });
    }

    const [created] = await rest("melhores_indicacoes", {
      method: "POST",
      body: [{
        edicao_id: edicaoId,
        categoria_id: categoriaId,
        nome_indicado: nomeIndicado,
        justificativa: null,
        contato_indicado: null,
        nome_responsavel: null,
        contato_responsavel: null,
        aceite_regulamento: false,
        status: "pendente",
        observacao_interna: `Origem pública. Hash técnico: ${sourceHash}`
      }]
    });

    return json(res, 200, {
      ok: true,
      indicacao_id: created.id,
      message: "Indicação enviada com sucesso. Ela será analisada pela equipe do Eu Amo Urânia."
    });
  } catch (error) {
    console.error("melhores-indicar:", error?.message || error);
    return json(res, 500, { ok: false, message: "Não foi possível enviar a indicação agora." });
  }
};
