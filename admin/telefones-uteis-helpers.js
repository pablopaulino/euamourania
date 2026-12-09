import { ADMIN_MODULE_ICONS } from "./admin-modules.js";

const svgIcon = paths => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">${paths}</svg>`;

const USEFUL_ICON_MAP = {
  "alert-circle": { label: "Ícone de emergência", svg: svgIcon(`<circle cx="12" cy="12" r="9"/><path d="M12 8v4.5"/><path d="M12 16h.01"/>`) },
  "warning": { label: "Ícone de alerta", svg: svgIcon(`<path d="M10.3 4.3 2.9 17.5a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4"/><path d="M12 17h.01"/>`) },
  "medkit": { label: "Ícone de saúde", svg: svgIcon(`<rect x="3.5" y="7" width="17" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><path d="M12 10.5v6"/><path d="M9 13.5h6"/>`) },
  "medical": { label: "Ícone de saúde", svg: svgIcon(`<path d="M12 4v16"/><path d="M5 8l14 8"/><path d="M19 8 5 16"/>`) },
  "heart": { label: "Ícone de assistência social", svg: ADMIN_MODULE_ICONS.initiative },
  "people": { label: "Ícone de atendimento ao cidadão", svg: ADMIN_MODULE_ICONS.people },
  "shield": { label: "Ícone de segurança", svg: svgIcon(`<path d="M12 3.5 5 6.5v5.5c0 4.5 3 7.6 7 9 4-1.4 7-4.5 7-9V6.5l-7-3Z"/><path d="m9.5 12 1.7 1.7 3.5-3.7"/>`) },
  "shield-checkmark": { label: "Ícone de segurança", svg: svgIcon(`<path d="M12 3.5 5 6.5v5.5c0 4.5 3 7.6 7 9 4-1.4 7-4.5 7-9V6.5l-7-3Z"/><path d="m9.5 12 1.7 1.7 3.5-3.7"/>`) },
  "flame": { label: "Ícone de bombeiros", svg: svgIcon(`<path d="M12 3.5c2.2 2.4 5 5.3 5 9.2a5 5 0 1 1-10 0c0-2.1 1-4.1 2.2-5.6.3 1.3 1.1 2.1 2 2.4-.5-2.1.1-4.3.8-6Z"/>`) },
  "flash": { label: "Ícone de energia elétrica", svg: svgIcon(`<path d="M13 3 5.5 13h5.5L10 21l8.5-10.5H13L13 3Z"/>`) },
  "water": { label: "Ícone de água e saneamento", svg: svgIcon(`<path d="M12 3.5C8.5 8 6.5 11 6.5 14a5.5 5.5 0 0 0 11 0c0-3-2-6-5.5-10.5Z"/>`) },
  "school": { label: "Ícone de educação", svg: svgIcon(`<path d="m3 9.5 9-4.5 9 4.5-9 4.5-9-4.5Z"/><path d="M6.5 11.5v4.5c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4.5"/>`) },
  "bus": { label: "Ícone de transporte", svg: ADMIN_MODULE_ICONS.car },
  "car": { label: "Ícone de transporte", svg: ADMIN_MODULE_ICONS.car },
  "business": { label: "Ícone de órgãos públicos", svg: ADMIN_MODULE_ICONS.guide },
  "storefront": { label: "Ícone de comércio", svg: ADMIN_MODULE_ICONS.guide },
  "location": { label: "Ícone de localização", svg: ADMIN_MODULE_ICONS.tourism },
  "home": { label: "Ícone de serviços municipais", svg: ADMIN_MODULE_ICONS.dashboard },
  "construct": { label: "Ícone de manutenção e obras", svg: svgIcon(`<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4.5 16.5a1.5 1.5 0 0 0 2.1 2.1l4.8-4.8a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.1-2.1 2.3-2.3Z"/>`) },
  "information-circle": { label: "Ícone de informações", svg: svgIcon(`<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>`) },
  "help-buoy": { label: "Ícone de apoio e utilidade", svg: svgIcon(`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m5.6 5.6 3.5 3.5"/><path d="m14.9 14.9 3.5 3.5"/><path d="m18.4 5.6-3.5 3.5"/><path d="m9.1 14.9-3.5 3.5"/>`) },
  "chatbubble": { label: "Ícone de atendimento", svg: ADMIN_MODULE_ICONS.submission },
  "call": { label: "Ícone de telefone útil", svg: svgIcon(`<path d="M6.5 4.5h3l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.7a2 2 0 0 1 2-2.2Z"/>`) }
};

export function resolveUsefulCategoryIcon(iconId = "") {
  const raw = String(iconId || "").trim().toLowerCase();
  const key = raw.replace(/-(outline|sharp|filled)$/i, "");
  const matched = USEFUL_ICON_MAP[raw] || USEFUL_ICON_MAP[key];
  if (matched) return { ...matched, id: raw || "call-outline", isFallback: false };
  return { ...USEFUL_ICON_MAP.call, id: raw || "call-outline", isFallback: true };
}

export function partitionAndSortContacts(contacts = []) {
  const order = item => {
    const parsed = Number(item?.sort_order);
    return Number.isFinite(parsed) ? parsed : 100;
  };
  const byOrderThenName = (a, b) => order(a) - order(b) || String(a?.name || "").localeCompare(String(b?.name || ""), "pt-BR");
  const emergency = (contacts || []).filter(item => Boolean(item?.is_emergency)).sort(byOrderThenName);
  const regular = (contacts || []).filter(item => !item?.is_emergency).sort((a, b) =>
    Number(Boolean(b?.is_featured)) - Number(Boolean(a?.is_featured)) || byOrderThenName(a, b)
  );
  return { emergency, regular };
}
