import { registrarEventoSite } from "../services/analyticsService.js";
import { getSupabase } from "../services/supabaseClient.js";
import { trackGA4Event } from "./google-analytics-page.js";

const queryParams = new URLSearchParams(window.location.search);
const queryEmpresa = (queryParams.get("empresa") || "").trim().slice(0, 120);
const queryOrigin = (queryParams.get("origem") || "").trim().slice(0, 80);

let offerSlots = null;
const plans = {
  monthly: {
    label: "Mensal",
    duration: "Renovação mensal",
    price: 69.9,
    priceLabel: "69,90",
    period: "/mês",
    equivalent: "Pagamento de R$ 69,90 por mês.",
    savings: null,
    badge: ""
  },
  semiannual: {
    label: "Semestral",
    duration: "Compromisso de 6 meses",
    price: 359.4,
    priceLabel: "359,40",
    period: "/6 meses",
    equivalent: "Equivale a R$ 59,90 por mês.",
    savings: 60,
    badge: "Economize"
  },
  annual: {
    label: "Anual",
    duration: "Compromisso de 12 meses",
    price: 598.8,
    priceLabel: "598,80",
    period: "/12 meses",
    equivalent: "Equivale a R$ 49,90 por mês.",
    savings: 240,
    badge: "Melhor valor"
  }
};

const selector = document.querySelector(".viva-plan-selector");
const price = document.querySelector("[data-plan-price]");
const period = document.querySelector("[data-plan-period]");
const duration = document.querySelector("[data-plan-duration]");
const equivalent = document.querySelector("[data-plan-equivalent]");
const savings = document.querySelector("[data-plan-savings]");
const savingsValue = document.querySelector("[data-plan-savings-value]");
const badge = document.querySelector("[data-plan-badge]");
const contact = document.querySelector("[data-subscription-contact]");

const currency = value => new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
}).format(value);

const track = (tipo, metadados = {}) => {
  registrarEventoSite(tipo, {
    pagina: "/app/seja-parceiro",
    recursoTipo: "app_parceria",
    destino: metadados.destino || null,
    metadados
  }).catch(() => {});
};

function whatsappUrl(plan) {
  const monthlyCopy = plan.label === "Mensal"
    ? `${currency(plan.price)} por mês`
    : `${currency(plan.price)} no total (${plan.equivalent.replace("Equivale a ", "").replace(".", "")})`;
  const companyPrefix = queryEmpresa ? `Sou da empresa ${queryEmpresa}. ` : "";
  const message = plan.label === "Anual" && offerSlots > 0
    ? `Olá! ${companyPrefix}Quero consultar a oferta anual do Plano Parceiro do Viva por R$ 199,90 no primeiro ano, com renovação anual por R$ 459,00.`
    : `Olá! ${companyPrefix}Quero assinar o Plano Parceiro do Viva no período ${plan.label.toLowerCase()}, por ${monthlyCopy}.`;
  return `https://wa.me/5517976005583?text=${encodeURIComponent(message)}`;
}

function activeAnnualPlan() {
  if (offerSlots > 0) {
    return {
      ...plans.annual,
      duration: "Oferta de lançamento · 1º ano (renovação anual por R$ 459,00)",
      price: 199.9,
      priceLabel: "199,90",
      period: "/1º ano",
      equivalent: "Equivale a R$ 16,66 por mês no 1º ano (regular: R$ 598,80/ano).",
      savings: 398.9,
      savingsCopy: "em relação ao anual regular de R$ 598,80",
      badge: "Oferta · 1º ano"
    };
  }
  return { ...plans.annual, savingsCopy: "em comparação com o mensal" };
}

function getPlan(id) {
  if (id === "annual") return activeAnnualPlan();
  const plan = plans[id] || plans.monthly;
  return { ...plan, savingsCopy: "em comparação com o mensal" };
}

function syncAnnualSelectorCopy() {
  const annualBtn = selector?.querySelector('[data-plan="annual"] small');
  if (!annualBtn) return;
  annualBtn.textContent = offerSlots > 0 ? "1º ano por R$ 199,90" : "Economize R$ 240,00";
}

function selectPlan(id, shouldTrack = true) {
  const selected = getPlan(id);

  selector?.querySelectorAll("[data-plan]").forEach(button => {
    const active = button.dataset.plan === id;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-checked", String(active));
    button.tabIndex = active ? 0 : -1;
  });

  if (price) price.textContent = selected.priceLabel;
  if (period) period.textContent = selected.period;
  if (duration) duration.textContent = selected.duration;
  if (equivalent) equivalent.textContent = selected.equivalent;

  const savingsCopy = document.querySelector("[data-plan-savings-copy]");
  if (savings && savingsValue) {
    savings.hidden = !selected.savings;
    savingsValue.textContent = selected.savings ? currency(selected.savings) : "";
    if (savingsCopy && selected.savingsCopy) savingsCopy.textContent = selected.savingsCopy;
  }

  if (badge) {
    badge.hidden = !selected.badge;
    badge.textContent = selected.badge;
  }

  if (contact) {
    contact.href = whatsappUrl(selected);
    contact.dataset.selectedPlan = id;
    contact.setAttribute("aria-label", `Quero o período ${selected.label} do Plano Parceiro do Viva`);
  }

  if (shouldTrack) {
    track("app_parceria_periodo_selecionado", {
      periodo: id,
      valor: selected.price
    });
    trackGA4Event("select_item", {
      item_list_name: "plano_parceiro_viva",
      item_name: id,
      value: selected.price,
      currency: "BRL"
    });
  }
}

selector?.addEventListener("click", event => {
  const button = event.target.closest("[data-plan]");
  if (!button) return;
  selectPlan(button.dataset.plan);
});

selector?.addEventListener("keydown", event => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
  const buttons = [...selector.querySelectorAll("[data-plan]")];
  const current = buttons.indexOf(document.activeElement);
  if (current < 0) return;
  event.preventDefault();
  const direction = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1;
  const next = buttons[(current + direction + buttons.length) % buttons.length];
  next.focus();
  selectPlan(next.dataset.plan);
});

document.querySelectorAll("a[href^='#']").forEach(link => {
  link.addEventListener("click", event => {
    const target = document.querySelector(link.getAttribute("href"));
    if (!target) return;
    event.preventDefault();
    const header = document.querySelector(".viva-header");
    const offset = (header?.getBoundingClientRect().height || 0) + 18;
    const top = target.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({
      top,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  });
});

contact?.addEventListener("click", () => {
  const id = contact.dataset.selectedPlan || "monthly";
  const selected = getPlan(id);
  track("app_parceria_whatsapp_clique", {
    periodo: id,
    valor: selected.price,
    destino: contact.href,
    ...(queryOrigin ? { origem_cta: queryOrigin } : {})
  });
  trackGA4Event("contact_whatsapp", {
    lead_source: "app_seja_parceiro",
    plan: id,
    origin: queryOrigin || "direto"
  });
  trackGA4Event("generate_lead", {
    lead_source: "app_seja_parceiro",
    method: "whatsapp",
    plan: id,
    value: selected.price,
    currency: "BRL",
    origin: queryOrigin || "direto"
  });
});

const header = document.querySelector(".viva-header");
const updateHeader = () => header?.classList.toggle("is-scrolled", window.scrollY > 18);
window.addEventListener("scroll", updateHeader, { passive: true });
updateHeader();

const initialPlan = new URLSearchParams(window.location.search).get("periodo");
selectPlan(plans[initialPlan] ? initialPlan : "monthly", false);
Promise.allSettled([import("./analytics-page.js"), import("./google-analytics-page.js")]);
track("app_parceria_acesso");

async function refreshOfferAvailability() {
  try {
    const { data, error } = await getSupabase().rpc('viva_oferta_anual_vagas');
    if (error || !Number.isInteger(data) || data < 0 || data > 5) throw error || new Error('Disponibilidade inválida');
    offerSlots = data;
    const offer = document.querySelector('.viva-launch-offer');
    if (offer) offer.hidden = data === 0;
    const availability = document.querySelector('[data-offer-availability]');
    if (availability && data > 0) availability.textContent = data === 1 ? 'Resta 1 vaga.' : `Restam ${data} vagas.`;
    syncAnnualSelectorCopy();
    selectPlan(contact?.dataset.selectedPlan || "monthly", false);
  } catch {
    offerSlots = null;
    const offer = document.querySelector('.viva-launch-offer');
    if (offer) offer.hidden = true;
    const availability = document.querySelector('[data-offer-availability]');
    if (availability) availability.textContent = 'Sujeito à confirmação de disponibilidade.';
    syncAnnualSelectorCopy();
    selectPlan(contact?.dataset.selectedPlan || "monthly", false);
  }
}
refreshOfferAvailability();
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshOfferAvailability(); });
