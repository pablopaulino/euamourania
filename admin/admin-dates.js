export const EDITORIAL_TIMEZONE = "America/Sao_Paulo";

const CIVIL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isCivilDateString(value) {
  return CIVIL_DATE_RE.test(String(value ?? "").trim());
}

export function todayEditorialIso(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: EDITORIAL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now instanceof Date ? now : new Date(now));
}

export function parseCivilDateParts(value) {
  const clean = String(value ?? "").trim();
  if (!CIVIL_DATE_RE.test(clean)) return null;
  const [year, month, day] = clean.split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function addCivilDays(isoDate, offsetDays = 0) {
  const parts = parseCivilDateParts(isoDate);
  if (!parts) return "";
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + Number(offsetDays || 0)));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function diffCivilDays(targetIso, baseIso) {
  const a = parseCivilDateParts(targetIso);
  const b = parseCivilDateParts(baseIso);
  if (!a || !b) return null;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 86400000);
}

export function editorialDateRange(days = 30, now = new Date()) {
  const safeDays = Math.max(1, Math.floor(Number(days) || 1));
  const end = todayEditorialIso(now);
  const start = addCivilDays(end, 1 - safeDays);
  return { start, end };
}

/**
 * Formats a civil date ("YYYY-MM-DD") without UTC/local timezone shifts,
 * or formats a real timestamp in America/Sao_Paulo.
 */
export function formatEditorialDate(value, { fallback = "—", includeYear = true } = {}) {
  if (value === null || value === undefined || value === "") return fallback;
  const raw = String(value).trim();
  const civil = parseCivilDateParts(raw);
  if (civil) {
    const dd = String(civil.day).padStart(2, "0");
    const mm = String(civil.month).padStart(2, "0");
    return includeYear ? `${dd}/${mm}/${civil.year}` : `${dd}/${mm}`;
  }
  const date = value instanceof Date ? value : new Date(raw);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: EDITORIAL_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    ...(includeYear ? { year: "numeric" } : {})
  }).format(date);
}

export function formatEditorialDateTime(value, { fallback = "—" } = {}) {
  if (value === null || value === undefined || value === "") return fallback;
  if (isCivilDateString(value)) return formatEditorialDate(value, { fallback });
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: EDITORIAL_TIMEZONE,
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

export function isExpiringWithinDays(validadeIso, todayIso, windowDays = 15) {
  if (!parseCivilDateParts(validadeIso) || !parseCivilDateParts(todayIso)) return false;
  const limitIso = addCivilDays(todayIso, windowDays);
  return validadeIso >= todayIso && validadeIso <= limitIso;
}

export function isOverdueSubscription(plan, todayIso) {
  if (!plan) return false;
  if (plan.status === "atrasada") return true;
  if (plan.status === "ativa" && parseCivilDateParts(plan.validade) && parseCivilDateParts(todayIso)) {
    return plan.validade < todayIso;
  }
  return false;
}
