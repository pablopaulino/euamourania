const DEFAULT_DOMAIN = "https://euamourania.com.br";
const OFFICIAL_LOGO_PATH = "/assets/1505%20-%20Urania%20-%20Logo%20Horizontal%20-%201.png";
const OFFICIAL_LOGO_WIDTH = 1687;
const OFFICIAL_LOGO_HEIGHT = 369;
const OFFICIAL_SHARE_IMAGE = "/assets/compartilhamento-logo.png";
const ROBOTS_LARGE_IMAGE = "max-image-preview:large";

const INSTITUTIONAL_AUTHORS = new Set([
  "",
  "eu amo urania",
  "equipe eu amo urania",
  "redacao eu amo urania",
  "redacao",
  "equipe",
  "portal eu amo urania",
  "viva urania",
  "assessoria"
]);

const SOCIAL_PROFILES = [
  "https://www.instagram.com/euamourania/",
  "https://www.facebook.com/euamourania"
];

function normalizeText(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function isLegacyLogoUrl(value = "") {
  const decoded = decodeURIComponent(String(value || "")).toLowerCase();
  return !decoded.trim() || decoded.includes("design sem nome");
}

function absoluteUrl(value, domain = DEFAULT_DOMAIN, fallback = OFFICIAL_LOGO_PATH) {
  try {
    return new URL(value || fallback, `${domain}/`).href;
  } catch {
    return new URL(fallback, `${domain}/`).href;
  }
}

function resolveOfficialLogo(config = {}, domain = DEFAULT_DOMAIN) {
  const candidate = [config.seo_logo, config.logo_principal]
    .find(item => item && !isLegacyLogoUrl(item));
  const url = absoluteUrl(candidate || OFFICIAL_LOGO_PATH, domain, OFFICIAL_LOGO_PATH);
  return {
    "@type": "ImageObject",
    url,
    contentUrl: url,
    width: OFFICIAL_LOGO_WIDTH,
    height: OFFICIAL_LOGO_HEIGHT
  };
}

function buildNewsMediaOrganization(config = {}, domain = DEFAULT_DOMAIN) {
  const name = (config.seo_publicador || config.nome_site || "Eu Amo Urânia").trim();
  return {
    "@type": "NewsMediaOrganization",
    "@id": `${domain}/#organization`,
    name,
    alternateName: ["Portal Eu Amo Urânia", "Eu Amo Urania"],
    url: `${domain}/`,
    logo: resolveOfficialLogo(config, domain),
    publishingPrinciples: `${domain}/news/politica-editorial/`,
    correctionsPolicy: `${domain}/news/correcoes-transparencia-contato/`,
    sameAs: SOCIAL_PROFILES,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "editorial",
      email: "contato@euamourania.com.br",
      telephone: "+55-17-97600-5583",
      availableLanguage: "Portuguese"
    },
    areaServed: { "@id": `${domain}/urania/#place` }
  };
}

function isNewsroomAuthor(autor = "") {
  return INSTITUTIONAL_AUTHORS.has(normalizeText(autor));
}

function normalizeAuthorDisplay(autor = "") {
  const cleaned = String(autor || "").replace(/\s+/g, " ").trim();
  return isNewsroomAuthor(cleaned) ? "Redação Eu Amo Urânia" : cleaned;
}

function buildAuthorUrl(autor = "", domain = DEFAULT_DOMAIN) {
  return isNewsroomAuthor(autor)
    ? `${domain}/quem-somos.html`
    : `${domain}/quem-somos.html#equipe`;
}

function buildAuthorSchema(autor = "", domain = DEFAULT_DOMAIN) {
  const name = normalizeAuthorDisplay(autor);
  if (isNewsroomAuthor(autor)) {
    return {
      "@type": "Organization",
      name,
      url: `${domain}/quem-somos.html`
    };
  }
  return {
    "@type": "Person",
    name,
    url: `${domain}/quem-somos.html#equipe`
  };
}

function buildNewsTitle(seoTitulo = "", titulo = "", siteName = "Eu Amo Urânia") {
  const curated = String(seoTitulo || "").replace(/\s+/g, " ").trim();
  const base = curated || String(titulo || "").replace(/\s+/g, " ").trim();
  if (!base) return siteName;
  const normBase = normalizeText(base);
  const normSite = normalizeText(siteName);
  if (normBase.includes(normSite) || normBase.includes("eu amo urania")) {
    return base;
  }
  const suffix = ` | ${siteName}`;
  if (curated) {
    return base.length + suffix.length <= 65 ? `${base}${suffix}` : base;
  }
  return base.length + suffix.length <= 68 ? `${base}${suffix}` : base;
}

function buildHeadline(titulo = "") {
  const clean = String(titulo || "").replace(/\s+/g, " ").trim();
  if (clean.length <= 110) return clean;
  const sliced = clean.slice(0, 109);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 70 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function countWords(text = "") {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  return words.length;
}

function effectiveDateModified(publishedIso, updatedIso) {
  if (!updatedIso) return publishedIso;
  const pubMs = Date.parse(publishedIso || "");
  const updMs = Date.parse(updatedIso || "");
  if (Number.isNaN(updMs)) return publishedIso;
  if (!Number.isNaN(pubMs) && updMs < pubMs) return publishedIso;
  return updatedIso;
}

function hasEditorialUpdate(publishedIso, updatedIso) {
  const pubMs = Date.parse(publishedIso || "");
  const updMs = Date.parse(updatedIso || "");
  if (Number.isNaN(pubMs) || Number.isNaN(updMs)) return false;
  return updMs - pubMs >= 15 * 60 * 1000;
}

function normalizeGuideName(name = "") {
  return String(name || "").replace(/\s+/g, " ").trim();
}

function buildGuideTitle(item = {}, siteName = "Eu Amo Urânia") {
  const curated = String(item.seo_titulo || "").replace(/\s+/g, " ").trim();
  if (curated) {
    const norm = normalizeText(curated);
    if (norm.includes("eu amo urania") || curated.length >= 48) {
      return curated;
    }
    const suffix = ` | Guia ${siteName}`;
    return curated.length + suffix.length <= 68 ? `${curated}${suffix}` : curated;
  }
  const nome = normalizeGuideName(item.nome || "Empresa");
  const cat = String(item.categoria_nome || "").trim();
  const base = cat ? `${nome} — ${cat} em Urânia - SP` : `${nome} em Urânia - SP`;
  const suffix = ` | Guia ${siteName}`;
  return base.length + suffix.length <= 68 ? `${base}${suffix}` : base;
}

const GUIDE_TYPE_RULES = [
  [/\b(farmacia|drogaria|manipulacao)\b/, "Pharmacy"],
  [/\b(padaria|panificadora|confeitaria|doceria|bolos?)\b/, "Bakery"],
  [/\b(sorvete|sorveteria|acai|gelato)\b/, "IceCreamShop"],
  [/\b(cafe|cafeteria)\b/, "CafeOrCoffeeShop"],
  [/\b(barbearia|salao|cabeleireir|estetica|manicure|sobrancelha|beleza)\b/, "HairSalon"],
  [/\b(supermercado|mercado|mercearia|acougue|hortifruti|sacolao|casa de carnes)\b/, "GroceryStore"],
  [/\b(pizzaria|hamburgueria|burger|lanchonete|lanches|restaurante|churrascaria|marmitaria|espetinho|pastelaria|sushi|comida)\b/, "Restaurant"],
  [/\b(bar|pub|conveniencia|adega|bebidas|distribuidora)\b/, "BarOrPub"],
  [/\b(academia|pilates|crossfit|fitness|musculacao|personal)\b/, "HealthClub"],
  [/\b(veterinari|clinica veterinaria)\b/, "VeterinaryCare"],
  [/\b(pet ?shop|pet|banho e tosa|racao)\b/, "PetStore"],
  [/\b(dentista|odonto|odontologia)\b/, "Dentist"],
  [/\b(clinica|medico|medica|fisioterapia|psicolog|nutricion|laboratorio|saude|otica)\b/, "MedicalBusiness"],
  [/\b(hotel|pousada|hospedagem|chacara|rancho)\b/, "LodgingBusiness"],
  [/\b(oficina|mecanica|auto ?eletrica|funilaria|borracharia|lava ?jato|auto ?pecas|pneus)\b/, "AutoRepair"],
  [/\b(materiais? para construcao|material de construcao|construcao|ferragens|tintas|madeireira|eletrica|hidraulica)\b/, "HardwareStore"],
  [/\b(imobiliaria|corretor de imoveis)\b/, "RealEstateAgent"],
  [/\b(advocacia|advogado|contabilidade|contador|despachante|seguros|consultoria)\b/, "ProfessionalService"],
  [/\b(escola|curso|idiomas|auto ?escola)\b/, "EducationalOrganization"],
  [/\b(roupas|moda|calcados|loja|presentes|papelaria|informatica|celular|eletronicos|moveis|floricultura|joalheria|relojoaria|magazine)\b/, "Store"]
];

function mapGuideSchemaType(item = {}) {
  const haystack = normalizeText([item.nome, item.seo_titulo, item.descricao, item.categoria_nome].filter(Boolean).join(" "));
  for (const [pattern, schemaType] of GUIDE_TYPE_RULES) {
    if (pattern.test(haystack)) return schemaType;
  }
  const cat = normalizeText(item.categoria_nome || "");
  if (cat.includes("alimentacao") || cat.includes("gastronomia")) return "FoodEstablishment";
  if (cat.includes("hospedagem")) return "LodgingBusiness";
  if (cat.includes("saude") || cat.includes("beleza")) return "HealthAndBeautyBusiness";
  if (cat.includes("comercio")) return "Store";
  return "LocalBusiness";
}

function normalizeInstagramUrl(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  const handle = raw.replace(/^@/, "").replace(/[^a-z0-9._]/gi, "");
  return handle ? `https://www.instagram.com/${handle}/` : "";
}

function normalizeHttpUrl(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(raw)) return `https://${raw}`;
  return "";
}

function normalizeSocialUrls(item = {}) {
  const urls = [
    normalizeInstagramUrl(item.instagram),
    normalizeHttpUrl(item.facebook),
    normalizeHttpUrl(item.site)
  ].filter((url, idx, list) => url && list.indexOf(url) === idx);
  return urls.length ? urls : undefined;
}

function collectGalleryImages(item = {}, primaryImage = "", domain = DEFAULT_DOMAIN, transform = x => x) {
  let raw = item.galeria_urls;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch { raw = raw.split(/[\n,]/); }
  }
  const extra = (Array.isArray(raw) ? raw : [])
    .map(entry => typeof entry === "string" ? entry : entry?.url || entry?.imagem_url)
    .filter(Boolean)
    .map(src => transform(absoluteUrl(src, domain, OFFICIAL_SHARE_IMAGE)));
  const all = [primaryImage, ...extra].filter((url, idx, list) => url && list.indexOf(url) === idx);
  return all.slice(0, 6);
}

function guessImageMime(url = "") {
  const clean = String(url || "").split(/[?#]/)[0].toLowerCase();
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".gif")) return "image/gif";
  if (clean.endsWith(".avif")) return "image/avif";
  return "image/jpeg";
}

function formatIsoLastmod(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

module.exports = {
  DEFAULT_DOMAIN,
  OFFICIAL_LOGO_PATH,
  OFFICIAL_LOGO_WIDTH,
  OFFICIAL_LOGO_HEIGHT,
  OFFICIAL_SHARE_IMAGE,
  ROBOTS_LARGE_IMAGE,
  SOCIAL_PROFILES,
  normalizeText,
  isLegacyLogoUrl,
  absoluteUrl,
  resolveOfficialLogo,
  buildNewsMediaOrganization,
  isNewsroomAuthor,
  normalizeAuthorDisplay,
  buildAuthorUrl,
  buildAuthorSchema,
  buildNewsTitle,
  buildHeadline,
  countWords,
  effectiveDateModified,
  hasEditorialUpdate,
  normalizeGuideName,
  buildGuideTitle,
  mapGuideSchemaType,
  normalizeInstagramUrl,
  normalizeHttpUrl,
  normalizeSocialUrls,
  collectGalleryImages,
  guessImageMime,
  formatIsoLastmod
};
