const DEFAULT_SUPABASE_ORIGIN = "https://omhcpbphvtihqwdkbsbf.supabase.co";
const PUBLIC_BUCKETS = new Set(["cms-media", "publicidade", "achados-perdidos"]);
const STORAGE_PREFIX_RE = /^\/storage\/v1\/(?:object|render\/image)\/public\/([^/]+)\/(.+)$/;
const MEDIA_PREFIX_RE = /^\/media\/([^/]+)\/(.+)$/;

function currentOrigin() {
  return typeof location !== "undefined" && /^https?:$/i.test(location.protocol)
    ? location.origin
    : "https://euamourania.com.br";
}

export function publicMediaPath(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw, currentOrigin());
    const mediaMatch = url.pathname.match(MEDIA_PREFIX_RE);
    if (mediaMatch && PUBLIC_BUCKETS.has(mediaMatch[1])) {
      return `/media/${mediaMatch[1]}/${mediaMatch[2]}`;
    }
    if (url.origin !== DEFAULT_SUPABASE_ORIGIN) return "";
    const match = url.pathname.match(STORAGE_PREFIX_RE);
    if (!match || !PUBLIC_BUCKETS.has(match[1])) return "";
    return `/media/${match[1]}/${match[2]}`;
  } catch {
    return "";
  }
}

export function responsiveImage(value = "", _options = {}) {
  if (!value) return "";
  const mediaPath = publicMediaPath(value);
  if (mediaPath) {
    return new URL(mediaPath, currentOrigin()).href;
  }
  try {
    return new URL(value, currentOrigin()).href;
  } catch {
    return value;
  }
}
