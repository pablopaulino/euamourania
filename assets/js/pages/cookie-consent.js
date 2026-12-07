const CONSENT_KEY = "cookieConsent";
const CONSENT_VERSION_KEY = "cookieConsentVersion";
const CONSENT_VERSION = "2";

function getConsent() {
  try {
    return localStorage.getItem(CONSENT_VERSION_KEY) === CONSENT_VERSION
      ? localStorage.getItem(CONSENT_KEY)
      : null;
  } catch {
    return null;
  }
}

function ensureBannerStyles() {
  if (document.getElementById("cookie-banner-award-style")) return;
  const style = document.createElement("style");
  style.id = "cookie-banner-award-style";
  style.textContent = `
    .cookie-banner{position:fixed;left:16px;right:16px;bottom:16px;z-index:999;max-width:680px;margin:0 auto;padding:14px 18px;border-radius:14px;background:#101726;color:#f8fafc;border:1px solid rgba(255,255,255,.14);box-shadow:0 16px 40px rgba(0,0,0,.32);display:flex;flex-wrap:wrap;align-items:center;gap:12px;font-size:.9rem;line-height:1.45}
    .cookie-banner[hidden]{display:none}
    .cookie-banner p{margin:0;flex:1 1 260px;color:#e2e8f0}
    .cookie-banner a{color:#93c5fd;text-decoration:underline}
    .cookie-banner button{border:0;border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;font-size:.86rem}
    .cookie-banner #accept-cookies{background:#2563eb;color:#fff}
    .cookie-banner .cookie-reject{background:rgba(255,255,255,.12);color:#f8fafc}
  `;
  document.head.append(style);
}

export function setupAwardCookieBanner() {
  if (typeof document === "undefined") return;
  if (getConsent()) return;
  let banner = document.getElementById("cookie-banner");
  if (!banner) {
    ensureBannerStyles();
    banner = document.createElement("div");
    banner.id = "cookie-banner";
    banner.className = "cookie-banner";
    banner.innerHTML = '<p>Usamos cookies opcionais para medir a audiência e melhorar o portal. <a href="/politica-de-privacidade.html">Saiba mais</a></p><button id="reject-cookies" class="cookie-reject" type="button">Recusar</button><button id="accept-cookies" type="button">Aceitar</button>';
    document.body.append(banner);
  }
  const accept = banner.querySelector("#accept-cookies");
  const reject = banner.querySelector("#reject-cookies");
  if (accept && !accept.dataset.boundConsent) {
    accept.dataset.boundConsent = "1";
    accept.addEventListener("click", () => {
      try {
        localStorage.setItem(CONSENT_KEY, "accepted");
        localStorage.setItem(CONSENT_VERSION_KEY, CONSENT_VERSION);
      } catch {}
      banner.hidden = true;
      window.dispatchEvent(new CustomEvent("cookie-consent:accepted"));
    });
  }
  if (reject && !reject.dataset.boundConsent) {
    reject.dataset.boundConsent = "1";
    reject.addEventListener("click", () => {
      try {
        localStorage.setItem(CONSENT_KEY, "declined");
        localStorage.setItem(CONSENT_VERSION_KEY, CONSENT_VERSION);
      } catch {}
      banner.hidden = true;
      window.dispatchEvent(new CustomEvent("cookie-consent:declined"));
    });
  }
}

setupAwardCookieBanner();
