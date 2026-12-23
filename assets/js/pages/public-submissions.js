import { getSupabase, supabaseConfigurado } from "../services/supabaseClient.js";
import { TURNSTILE_SITE_KEY } from "../supabase-config.js";

const RATE_LIMIT_KEY = "euamourania:public-submissions";
const MAX_SUBMISSIONS_PER_HOUR = 3;
const TERMS_VERSION = "public-submissions-no-media-v1";
const turnstileSiteKey = () => window.EUAM_TURNSTILE_SITE_KEY
  || document.querySelector('meta[name="turnstile-site-key"]')?.getAttribute("content")
  || TURNSTILE_SITE_KEY;
let turnstileLoadPromise;
let turnstileWidgetId = null;

const form = document.querySelector("[data-submission-form]");
const result = document.querySelector("[data-submission-result]");
const categorySelect = document.querySelector("[data-category-select]");
const DRAFT_KEY = `euamourania:submission-draft:${location.pathname}`;

function normalizeText(value = "") {
  return String(value).trim().replace(/\s+/g, " ");
}

function nullable(value = "") {
  const text = normalizeText(value);
  return text || null;
}

function getFormType() {
  return form?.dataset.submissionForm === "business" ? "business" : "event";
}

function setResult(type, message) {
  if (!result) return;
  result.className = `submission-result is-visible ${type}`;
  result.textContent = message;
}

function readRateLimit() {
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const since = Date.now() - 60 * 60 * 1000;
    return Array.isArray(parsed) ? parsed.filter((item) => Number(item) > since) : [];
  } catch {
    return [];
  }
}

function assertRateLimit() {
  const recent = readRateLimit();
  if (recent.length >= MAX_SUBMISSIONS_PER_HOUR) {
    throw new Error("Muitos envios em pouco tempo. Tente novamente mais tarde.");
  }
}

function recordSubmissionAttempt() {
  const recent = readRateLimit();
  recent.push(Date.now());
  localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(recent));
}

function loadTurnstile() {
  if (!turnstileSiteKey()) return Promise.resolve(false);
  if (window.turnstile) return Promise.resolve(true);
  if (turnstileLoadPromise) return turnstileLoadPromise;
  turnstileLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error("Não foi possível carregar a verificação de segurança."));
    document.head.append(script);
  });
  return turnstileLoadPromise;
}

async function getTurnstileToken(action = "public_submission") {
  const sitekey = turnstileSiteKey();
  if (!sitekey) throw new Error("Verificação de segurança indisponível.");
  await loadTurnstile();
  return new Promise((resolve, reject) => {
    let container = document.getElementById("public-submission-turnstile");
    if (!container) {
      container = document.createElement("div");
      container.id = "public-submission-turnstile";
      container.style.position = "absolute";
      container.style.left = "-9999px";
      container.style.width = "1px";
      container.style.height = "1px";
      document.body.append(container);
    }
    if (turnstileWidgetId !== null) {
      try { window.turnstile.remove(turnstileWidgetId); } catch {}
      turnstileWidgetId = null;
    }
    const timeout = setTimeout(() => reject(new Error("A verificação demorou demais. Tente novamente.")), 15000);
    turnstileWidgetId = window.turnstile.render(container, {
      sitekey,
      size: "invisible",
      action,
      callback: token => {
        clearTimeout(timeout);
        resolve(token);
      },
      "error-callback": () => {
        clearTimeout(timeout);
        reject(new Error("Confirmação de segurança inválida. Atualize a página e tente novamente."));
      },
      "expired-callback": () => {
        clearTimeout(timeout);
        reject(new Error("A confirmação de segurança expirou. Tente novamente."));
      }
    });
    window.turnstile.execute(turnstileWidgetId);
  });
}

function getValue(formData, key) {
  return normalizeText(formData.get(key) || "");
}

function getSelectedCategory() {
  if (!categorySelect?.value) {
    return { categoria_id: null, categoria_nome: null };
  }
  const option = categorySelect.selectedOptions?.[0];
  return {
    categoria_id: categorySelect.value,
    categoria_nome: option?.dataset.nome || option?.textContent?.trim() || null
  };
}

function fieldError(name, message) {
  const error = new Error(message);
  error.fieldName = name;
  return error;
}

function clearFieldError(el) {
  if (!el || typeof el.removeAttribute !== "function") return;
  el.removeAttribute("aria-invalid");
  const errorId = el.dataset?.inlineErrorId;
  if (errorId) {
    document.getElementById(errorId)?.remove();
    const prev = el.dataset.prevDescribedby || "";
    if (prev) el.setAttribute("aria-describedby", prev);
    else el.removeAttribute("aria-describedby");
    delete el.dataset.inlineErrorId;
    delete el.dataset.prevDescribedby;
  }
}

function clearFieldErrors() {
  form?.querySelectorAll("[aria-invalid='true']").forEach(clearFieldError);
  form?.querySelectorAll(".submission-field-error").forEach(node => node.remove());
}

function markFieldError(name, message) {
  if (!name || !form) return;
  const field = form.elements.namedItem(name);
  if (!field || typeof field.setAttribute !== "function") return;
  clearFieldError(field);
  field.setAttribute("aria-invalid", "true");
  if (message) {
    const errorId = `submission-error-${name.replace(/[^a-z0-9_-]/gi, "")}`;
    const note = document.createElement("span");
    note.id = errorId;
    note.className = "submission-field-error";
    note.setAttribute("role", "alert");
    note.textContent = message;
    const prev = field.getAttribute("aria-describedby") || "";
    field.dataset.prevDescribedby = prev;
    field.dataset.inlineErrorId = errorId;
    field.setAttribute("aria-describedby", prev ? `${prev} ${errorId}` : errorId);
    const container = field.closest(".submission-field, .submission-check") || field.parentElement;
    container?.append(note);
  }
  field.focus?.();
}

function validateUrl(value, label, fieldName) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error();
    return url.toString();
  } catch {
    throw fieldError(fieldName, `${label} precisa ser um link válido começando com http:// ou https://.`);
  }
}

function validateCommon(formData) {
  if (getValue(formData, "website")) {
    throw new Error("Não foi possível enviar este cadastro.");
  }
  if (formData.get("consent") !== "on") {
    throw fieldError("consent", "Confirme a declaração de veracidade antes de enviar.");
  }
  const submitterName = getValue(formData, "submitter_name") || getValue(formData, "responsavel_nome");
  const submitterEmail = getValue(formData, "submitter_email");
  const nameTarget = form?.elements?.namedItem("responsavel_nome") && form?.dataset?.commercialForm === "true"
    ? "responsavel_nome"
    : "submitter_name";
  if (!submitterName || submitterName.length < 3) {
    throw fieldError(nameTarget, "Informe seu nome para que a equipe possa revisar o cadastro.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submitterEmail)) {
    throw fieldError("submitter_email", "Informe um e-mail válido.");
  }
}

function buildEventPayload(formData) {
  validateCommon(formData);
  const titulo = getValue(formData, "titulo");
  const descricao = getValue(formData, "descricao");
  const dataInicio = getValue(formData, "data_inicio");
  if (!titulo || titulo.length < 3) throw fieldError("titulo", "Informe o nome do evento.");
  if (!descricao || descricao.length < 20) throw fieldError("descricao", `Descreva o evento com pelo menos 20 caracteres (atual: ${descricao.length}).`);
  if (!dataInicio) throw fieldError("data_inicio", "Informe a data de início do evento.");
  const category = getSelectedCategory();
  return {
    titulo,
    descricao,
    data_inicio: dataInicio,
    data_fim: nullable(formData.get("data_fim")),
    horario: nullable(formData.get("horario")),
    local: nullable(formData.get("local")),
    endereco: nullable(formData.get("endereco")),
    organizador: nullable(formData.get("organizador")),
    whatsapp: nullable(formData.get("whatsapp")),
    telefone: nullable(formData.get("telefone")),
    site: validateUrl(nullable(formData.get("site")), "Site do evento", "site"),
    instagram: nullable(formData.get("instagram")),
    categoria_id: category.categoria_id,
    categoria_nome: category.categoria_nome,
    submitter_name: getValue(formData, "submitter_name"),
    submitter_email: getValue(formData, "submitter_email"),
    submitter_phone: nullable(formData.get("submitter_phone")),
    status: "pending",
    terms_version: TERMS_VERSION,
    terms_accepted_at: new Date().toISOString(),
    submitted_payload: {
      form: "event",
      version: 2,
      media_upload: false,
      source: nullable(form?.dataset.source) || "cadastrar-evento"
    }
  };
}

function buildBusinessPayload(formData) {
  validateCommon(formData);
  const isCommercial = form?.dataset.commercialForm === "true";
  const nome = getValue(formData, "nome");
  const descricao = getValue(formData, "descricao");
  const whatsapp = nullable(formData.get("whatsapp"));
  if (!nome || nome.length < 3) throw fieldError("nome", "Informe o nome da empresa.");
  if (isCommercial) {
    const digits = String(whatsapp || "").replace(/\D/g, "");
    if (digits.length < 10) throw fieldError("whatsapp", "Informe um WhatsApp com DDD para retorno da equipe.");
  }
  if (!descricao || descricao.length < 20) throw fieldError("descricao", `Descreva a empresa com pelo menos 20 caracteres (atual: ${descricao.length}).`);

  const planSelect = form?.elements?.namedItem("commercial_plan");
  const planId = isCommercial ? nullable(formData.get("commercial_plan")) : null;
  if (isCommercial && !planId) throw fieldError("commercial_plan", "Escolha o plano desejado.");
  const planLabel = isCommercial && planSelect?.selectedOptions?.[0]
    ? normalizeText(planSelect.selectedOptions[0].textContent || planId)
    : null;
  const logoUrl = isCommercial ? validateUrl(nullable(formData.get("logo_url")), "Link da logo", "logo_url") : null;
  const fotosLinks = isCommercial ? nullable(formData.get("fotos_links")) : null;
  const category = getSelectedCategory();
  const submitterName = getValue(formData, "submitter_name") || getValue(formData, "responsavel_nome");
  const submitterPhone = nullable(formData.get("submitter_phone")) || whatsapp;

  return {
    nome,
    descricao,
    categoria_id: category.categoria_id,
    categoria_nome: category.categoria_nome,
    whatsapp,
    telefone: nullable(formData.get("telefone")),
    instagram: nullable(formData.get("instagram")),
    facebook: nullable(formData.get("facebook")),
    site: validateUrl(nullable(formData.get("site")), "Site da empresa", "site"),
    endereco: nullable(formData.get("endereco")),
    horario: nullable(formData.get("horario")),
    responsavel_nome: nullable(formData.get("responsavel_nome")),
    submitter_name: submitterName,
    submitter_email: getValue(formData, "submitter_email"),
    submitter_phone: submitterPhone,
    status: "pending",
    terms_version: TERMS_VERSION,
    terms_accepted_at: new Date().toISOString(),
    submitted_payload: {
      form: isCommercial ? "commercial" : "business",
      version: 2,
      media_upload: false,
      source: nullable(form?.dataset.source) || (isCommercial ? "divulgue" : "cadastrar-empresa"),
      ...(isCommercial ? {
        commercial_form: true,
        plan_id: planId,
        plan_label: planLabel,
        logo_url: logoUrl,
        fotos_links: fotosLinks
      } : {})
    }
  };
}

function setupDescriptionCounter() {
  const textarea = form?.querySelector('textarea[name="descricao"]');
  if (!textarea) return;
  const min = Number(textarea.getAttribute("minlength")) || 20;
  const counter = document.createElement("small");
  counter.className = "submission-char-counter";
  counter.id = "descricao-counter";
  const update = () => {
    const len = normalizeText(textarea.value).length;
    if (len === 0) {
      counter.textContent = `Mínimo de ${min} caracteres.`;
      counter.classList.remove("is-ready");
    } else if (len < min) {
      counter.textContent = `${len} de ${min} caracteres mínimos (faltam ${min - len}).`;
      counter.classList.remove("is-ready");
    } else {
      counter.textContent = `${len} caracteres · descrição pronta.`;
      counter.classList.add("is-ready");
    }
  };
  textarea.after(counter);
  textarea.setAttribute("aria-describedby", counter.id);
  textarea.addEventListener("input", update);
  update();
}

function saveDraft() {
  if (!form) return;
  try {
    const data = {};
    for (const el of form.elements) {
      if (!el.name || el.type === "hidden" || el.type === "checkbox" || el.name === "website") continue;
      if (el.value) data[el.name] = el.value;
    }
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(data));
  } catch {}
}

function restoreDraft() {
  if (!form) return;
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return;
    for (const [key, value] of Object.entries(data)) {
      const field = form.elements.namedItem(key);
      if (field && typeof field.value === "string" && !field.value && typeof value === "string") {
        field.value = value;
      }
    }
    form.querySelector('textarea[name="descricao"]')?.dispatchEvent(new Event("input"));
  } catch {}
}

function clearDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch {}
}

async function loadCategories() {
  if (!categorySelect || !supabaseConfigurado()) return;
  const type = getFormType() === "business" ? "guia" : "eventos";
  const { data, error } = await getSupabase()
    .from("categorias")
    .select("id,nome")
    .eq("tipo", type)
    .eq("status", "ativo")
    .order("ordem", { ascending: true })
    .order("nome", { ascending: true });
  if (error) {
    console.warn("Não foi possível carregar categorias públicas.", error.message);
    return;
  }
  const options = (data || [])
    .map((category) => `<option value="${category.id}" data-nome="${category.nome}">${category.nome}</option>`)
    .join("");
  categorySelect.insertAdjacentHTML("beforeend", options);
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    if (saved?.categoria_id && categorySelect.querySelector(`option[value="${CSS.escape(saved.categoria_id)}"]`)) {
      categorySelect.value = saved.categoria_id;
    }
  } catch {}
}

async function handleSubmit(event) {
  event.preventDefault();
  if (!form) return;
  if (!supabaseConfigurado() || !turnstileSiteKey()) {
    setResult("error", "O envio ainda não está configurado. Tente novamente mais tarde.");
    return;
  }
  const button = form.querySelector("button[type='submit']");
  clearFieldErrors();
  try {
    assertRateLimit();
    button.disabled = true;
    button.textContent = "Enviando…";
    const formData = new FormData(form);
    const type = getFormType();
    const payload = type === "business" ? buildBusinessPayload(formData) : buildEventPayload(formData);
    const turnstileToken = await getTurnstileToken(type === "business" ? "business_submission" : "event_submission");
    const response = await fetch("/api/home?acao=public-submission", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, payload, turnstile_token: turnstileToken })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      throw new Error(data.message || "Não foi possível enviar agora. Tente novamente em instantes.");
    }
    recordSubmissionAttempt();
    clearDraft();
    document.dispatchEvent(new CustomEvent("public-submission:success", { detail: { type, payload } }));
    form.reset();
    form.querySelector('textarea[name="descricao"]')?.dispatchEvent(new Event("input"));
    const customSuccess = form.dataset.successMessage;
    const planLabel = payload?.submitted_payload?.plan_label;
    const message = customSuccess
      ? (planLabel ? `${customSuccess} Plano selecionado: ${planLabel}.` : customSuccess)
      : (data.message || "Cadastro enviado para análise. A equipe vai revisar as informações antes da publicação.");
    setResult("success", message);
  } catch (error) {
    markFieldError(error?.fieldName, error?.message);
    setResult("error", error?.message || "Não foi possível enviar agora. Tente novamente em instantes.");
  } finally {
    button.disabled = false;
    button.textContent = form.dataset.submitLabel || "Enviar para análise";
  }
}

setupDescriptionCounter();
restoreDraft();
loadCategories();
form?.addEventListener("input", event => {
  if (event.target?.getAttribute?.("aria-invalid") === "true") clearFieldError(event.target);
  saveDraft();
});
form?.addEventListener("change", saveDraft);
form?.addEventListener("submit", handleSubmit);
