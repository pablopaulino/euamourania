import { registrarEventoSite } from "../services/analyticsService.js";
import { trackGA4Event } from "./google-analytics-page.js";

const page = document.body?.classList.contains("advertise-page") ? document.body : null;
const form = document.querySelector("[data-commercial-form]");
const planSelect = form?.querySelector("[name='commercial_plan']");
const companyInput = form?.querySelector("[name='nome']");
const submitterName = form?.querySelector("[name='submitter_name']");
const submitterPhone = form?.querySelector("[name='submitter_phone']");
const responsibleName = form?.querySelector("[name='responsavel_nome']");
const whatsapp = form?.querySelector("[name='whatsapp']");

const PLAN_VALUES = { presenca: 89, destaque: 169, maxima: 249 };
const urlParams = new URLSearchParams(window.location.search);
const queryEmpresa = (urlParams.get("empresa") || "").trim().slice(0, 140);
const querySlug = (urlParams.get("slug") || "").trim().slice(0, 120);
const queryOrigin = (urlParams.get("origem") || "").trim().slice(0, 80);

let formStarted = false;

function track(type, metadata = {}) {
  registrarEventoSite(type, {
    pagina: "/divulgue",
    recursoTipo: "divulgue",
    metadados: { ...metadata, ...(queryOrigin ? { origem_cta: queryOrigin } : {}) }
  }).catch(() => {});
}

function syncHiddenFields() {
  if (submitterName && responsibleName) submitterName.value = responsibleName.value;
  if (submitterPhone && whatsapp) submitterPhone.value = whatsapp.value;
}

function selectPlan(planId) {
  if (planSelect && planId) planSelect.value = planId;
  syncHiddenFields();
  form?.scrollIntoView({ behavior: "smooth", block: "start" });
  form?.querySelector("[name='nome']")?.focus({ preventScroll: true });
}

function applyCompanyPrefill() {
  if (!form || !queryEmpresa) return;
  if (companyInput && !companyInput.value.trim()) {
    companyInput.value = queryEmpresa;
    companyInput.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const existingNote = form.querySelector(".commercial-prefill-note");
  if (!existingNote) {
    const note = document.createElement("p");
    note.className = "commercial-prefill-note";
    note.style.cssText = "margin:0 0 18px;padding:12px 15px;border-radius:12px;background:#fff4e8;color:#7a380c;font-size:.88rem;line-height:1.45;";
    const strong = document.createElement("strong");
    strong.textContent = queryEmpresa;
    note.append("Solicitação vinculada à página de ", strong, " no Guia Comercial. Preencha abaixo para atualizar seus dados ou ativar um plano.");
    form.prepend(note);
  }
}

function setupPlanTriggers() {
  document.querySelectorAll("[data-plan-trigger]").forEach((trigger) => {
    trigger.addEventListener("click", (event) => {
      const planId = trigger.dataset.planTrigger;
      track("divulgue_plano_clique", { plano: planId || null });
      trackGA4Event("select_promotion", {
        promotion_id: planId || "destaque",
        promotion_name: `divulgue_${planId || "destaque"}`,
        value: PLAN_VALUES[planId] || 169,
        currency: "BRL"
      });
      if (!planId || trigger.getAttribute("href") !== "#adesao") return;
      event.preventDefault();
      selectPlan(planId);
    });
  });
}

function setupSmoothScroll() {
  document.querySelectorAll("a[href='#planos']").forEach((trigger) => {
    trigger.addEventListener("click", (event) => {
      const target = document.querySelector("#planos");
      if (!target) return;
      event.preventDefault();
      track("divulgue_scroll_planos");
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function setupFormTracking() {
  if (!form) return;
  form.addEventListener("input", () => {
    syncHiddenFields();
    if (formStarted) return;
    formStarted = true;
    const planId = planSelect?.value || "destaque";
    track("divulgue_formulario_inicio", { plano: planId });
    trackGA4Event("begin_commercial_form", {
      form_name: "divulgue",
      plan: planId,
      origin: queryOrigin || "direto"
    });
  });
  form.addEventListener("submit", () => {
    syncHiddenFields();
    track("divulgue_formulario_submit", { plano: planSelect?.value || null });
  }, true);
  document.addEventListener("public-submission:success", (event) => {
    const planId = event.detail?.payload?.submitted_payload?.plan_id || planSelect?.value || "destaque";
    track("divulgue_formulario_enviado", {
      plano: planId,
      ...(querySlug ? { empresa_slug: querySlug } : {})
    });
    trackGA4Event("generate_lead", {
      lead_source: "divulgue",
      method: "form",
      plan: planId,
      value: PLAN_VALUES[planId] || 169,
      currency: "BRL",
      origin: queryOrigin || "direto"
    });
  });
}

function setupCtaTracking() {
  document.querySelectorAll("[data-ad-track]").forEach((link) => {
    link.addEventListener("click", () => {
      const cta = link.dataset.adTrack;
      track("divulgue_cta_clique", {
        cta,
        href: link.getAttribute("href")
      });
      if (cta === "whatsapp") {
        trackGA4Event("contact_whatsapp", { lead_source: "divulgue", origin: queryOrigin || "direto" });
        trackGA4Event("generate_lead", { lead_source: "divulgue", method: "whatsapp", currency: "BRL", value: 169 });
      }
    });
  });
}

if (page) {
  track("divulgue_acesso", querySlug ? { empresa_slug: querySlug } : {});
  setupSmoothScroll();
  setupPlanTriggers();
  setupFormTracking();
  setupCtaTracking();
  window.setTimeout(applyCompanyPrefill, 60);
}
