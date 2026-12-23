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
    .cookie-banner{position:fixed;left:16px;right:16px;bottom:16px;z-index:999;max-width:660px;margin:0 auto;padding:12px 16px;border-radius:16px;background:rgba(255,255,255,.96);color:#18181b;border:1px solid rgba(17,18,20,.1);box-shadow:0 14px 36px rgba(17,18,20,.14);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:10px 12px;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:.875rem;line-height:1.45}
    .cookie-banner[hidden]{display:none}
    .cookie-banner p{margin:0;flex:1 1 240px;color:#3f434a}
    .cookie-banner a{color:#111214;font-weight:700;text-decoration:underline;text-underline-offset:2px}
    .cookie-banner a:hover{color:#c2141b}
    .cookie-banner button{flex:0 0 auto;min-height:44px;border-radius:12px;padding:0 16px;font-family:inherit;font-weight:700;cursor:pointer;font-size:.85rem;transition:background-color .16s ease,border-color .16s ease}
    .cookie-banner #accept-cookies{border:0;background:#111214;color:#fff}
    .cookie-banner #accept-cookies:hover{background:#2a2c30}
    .cookie-banner .cookie-reject{border:1px solid rgba(17,18,20,.12);background:#f3f1ed;color:#18181b}
    .cookie-banner .cookie-reject:hover{background:#e7e4de}
    .cookie-banner a:focus-visible,.cookie-banner button:focus-visible{outline:2.5px solid #111214;outline-offset:2px}
    @media (max-width:620px){
      .cookie-banner{left:12px;right:12px;bottom:12px;padding:12px 14px;gap:10px;border-radius:16px;flex-direction:row}
      .cookie-banner p{flex:1 0 100%;font-size:.84rem}
      .cookie-banner button{flex:1 1 0;min-height:44px}
    }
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
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Preferências de cookies");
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
