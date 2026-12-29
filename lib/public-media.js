const DEFAULT_SUPABASE_ORIGIN = "https://omhcpbphvtihqwdkbsbf.supabase.co";
const DEFAULT_DOMAIN = "https://euamourania.com.br";
const PUBLIC_BUCKETS = new Set(["cms-media", "publicidade", "achados-perdidos"]);
const STORAGE_PREFIX_RE = /^\/storage\/v1\/(?:object|render\/image)\/public\/([^/]+)\/(.+)$/;
const MEDIA_PREFIX_RE = /^\/media\/([^/]+)\/(.+)$/;

function configuredSupabaseOrigin() {
  try {
    return new URL(process.env.SUPABASE_URL || DEFAULT_SUPABASE_ORIGIN).origin;
  } catch {
    return DEFAULT_SUPABASE_ORIGIN;
  }
}

function extractMediaSubpath(value, baseOrigin = DEFAULT_DOMAIN) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const cleanBase = String(baseOrigin || DEFAULT_DOMAIN).replace(/\/+$/, "");
    const url = new URL(raw, `${cleanBase}/`);
    if (!/^https?:$/i.test(url.protocol)) return "";
    const mediaMatch = url.pathname.match(MEDIA_PREFIX_RE);
    if (mediaMatch && PUBLIC_BUCKETS.has(mediaMatch[1])) {
      return `/media/${mediaMatch[1]}/${mediaMatch[2]}`;
    }
    const supaOrigin = configuredSupabaseOrigin();
    if (url.origin !== supaOrigin && url.origin !== DEFAULT_SUPABASE_ORIGIN) return "";
    const match = url.pathname.match(STORAGE_PREFIX_RE);
    if (!match || !PUBLIC_BUCKETS.has(match[1])) return "";
    return `/media/${match[1]}/${match[2]}`;
  } catch {
    return "";
  }
}

function toPublicMediaPath(value, baseOrigin = DEFAULT_DOMAIN) {
  return extractMediaSubpath(value, baseOrigin) || String(value || "").trim();
}

function toPublicMediaAbsolute(value, domain = DEFAULT_DOMAIN) {
  const cleanDomain = String(domain || DEFAULT_DOMAIN).replace(/\/+$/, "");
  const mediaPath = extractMediaSubpath(value, cleanDomain);
  if (mediaPath) return `${cleanDomain}${mediaPath}`;
  return String(value || "").trim();
}

function rewritePublicMediaHtml(html = "", { absolute = false, domain = DEFAULT_DOMAIN } = {}) {
  if (!html) return "";
  const prefix = absolute ? `${String(domain || DEFAULT_DOMAIN).replace(/\/+$/, "")}/media/` : "/media/";
  return String(html).replace(
    /https?:\/\/omhcpbphvtihqwdkbsbf\.supabase\.co\/storage\/v1\/(?:object|render\/image)\/public\/(cms-media|publicidade|achados-perdidos)\/([^\s"'<>?]+)(?:\?[^\s"'<>]*)?/gi,
    (_, bucket, rest) => `${prefix}${bucket}/${rest}`
  );
}

module.exports = {
  extractMediaSubpath,
  toPublicMediaPath,
  toPublicMediaAbsolute,
  rewritePublicMediaHtml
};
