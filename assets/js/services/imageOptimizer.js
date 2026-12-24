// Otimizador automático de imagens no navegador (WebP alta qualidade, redimensionamento, slug limpo e thumbnail).

const GENERIC_STEMS = /^(?:design[\s_-]*sem[\s_-]*nome|sem[\s_-]*titulo|untitled|img|image|imagem|photo|foto|picture|pic|download|whatsapp[\s_-]*image|screenshot|captura[\s_-]*de[\s_-]*tela|unnamed|file|arquivo|canva|nova[\s_-]*imagem)(?:[\s_-]*\(?\d+\)?)*$/i;

const THUMB_FOLDERS = new Set([
  "noticias/principais",
  "guia",
  "turismo",
  "eventos",
  "eventos/principais",
  "eventos/edicoes",
  "iniciativas/capas",
  "melhores/indicados",
  "melhores/edicoes"
]);

export function formatBytes(bytes = 0) {
  const n = Number(bytes || 0);
  if (!n || n < 0) return "0 KB";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(2).replace(".", ",")} MB`;
}

export function formatSavingsSummary({ originalSize, finalSize, width, height, mimeType, fileName } = {}) {
  const orig = Number(originalSize || 0);
  const fin = Number(finalSize || 0);
  const fmtLabel = mimeType === "image/webp" ? "WebP" : mimeType === "image/jpeg" ? "JPG" : "Imagem";
  const dims = width && height ? ` · ${width}×${height}` : "";
  const namePart = fileName ? ` · ${fileName}` : "";
  if (orig > 0 && fin > 0 && fin < orig) {
    const pct = Math.round(((orig - fin) / orig) * 100);
    return `${fmtLabel} otimizada: ${formatBytes(orig)} → ${formatBytes(fin)} (-${pct}%)${dims}${namePart}`;
  }
  if (fin > 0) {
    return `${fmtLabel} pronta (${formatBytes(fin)})${dims}${namePart}`;
  }
  return `${fmtLabel} otimizada e enviada.`;
}

export function slugifyImageStem(value = "", maxLen = 64) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
}

export function buildCleanFilename(originalName = "", { contextTitle = "", folder = "", extension = "webp" } = {}) {
  const rawStem = String(originalName || "").replace(/\.[^.]+$/, "").trim();
  const stemSlug = slugifyImageStem(rawStem, 56);
  const isGeneric = !stemSlug || stemSlug.length < 3 || GENERIC_STEMS.test(rawStem) || GENERIC_STEMS.test(stemSlug) || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(stemSlug);
  const contextSlug = slugifyImageStem(contextTitle, 56);
  const folderFallback = slugifyImageStem(String(folder || "imagem").split("/")[0], 24) || "eu-amo-urania";
  const chosenBase = contextSlug || (!isGeneric ? stemSlug : `${folderFallback}-urania`);
  const year = String(new Date().getFullYear());
  const withYear = chosenBase.includes(year) ? chosenBase : `${chosenBase}-${year}`;
  const cleanExt = String(extension || "webp").replace(/^\./, "").toLowerCase();
  return `${withYear}.${cleanExt}`;
}

export function maxWidthForTarget({ folder = "", preset = "", maxWidth = 0 } = {}) {
  if (Number(maxWidth) > 0) return Number(maxWidth);
  const f = String(folder || "").toLowerCase();
  const p = String(preset || "").toLowerCase();
  if (p === "square" || f.includes("logo")) return 800;
  if (f.includes("mobile")) return 800;
  if (p === "wide" || p === "social" || f.startsWith("noticias/principais") || f.startsWith("noticias/compartilhamento") || f.startsWith("banners") || f.startsWith("publicidade/campanhas")) {
    return 1600;
  }
  if (f.startsWith("guia") || f.startsWith("turismo") || f.startsWith("eventos") || f.startsWith("melhores") || f.startsWith("parceiros") || f.startsWith("iniciativas") || f.startsWith("noticias/conteudo") || f.startsWith("comunicacao")) {
    return 1200;
  }
  return 1200;
}

export function preferredOutputFormat(folder = "", requestedFormat = "") {
  if (requestedFormat) return requestedFormat;
  if (String(folder || "").startsWith("comunicacao/notificacoes")) return "image/jpeg";
  return "image/webp";
}

export function shouldGenerateThumb(folder = "") {
  return THUMB_FOLDERS.has(String(folder || "").toLowerCase());
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Não foi possível ler esta imagem."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("Falha ao converter a imagem no navegador."));
    }, type, quality);
  });
}

function renderResizedCanvas(img, targetWidth, targetHeight, fillWhite = false) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(targetWidth));
  canvas.height = Math.max(1, Math.round(targetHeight));
  const ctx = canvas.getContext("2d");
  if (fillWhite) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function optimizeImageFile(file, options = {}) {
  if (!file) throw new Error("Escolha uma imagem.");
  const originalSize = Number(file.size || 0);
  const folder = options.folder || "";
  const preset = options.preset || "";
  const contextTitle = options.contextTitle || "";

  // Preserva GIF animado ou SVG sem quebrar
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    return {
      file,
      thumbFile: null,
      width: null,
      height: null,
      originalSize,
      finalSize: originalSize,
      savedBytes: 0,
      savedPercent: 0
    };
  }

  // Em ambiente sem DOM/Canvas (testes Node), retorna arquivo seguro com nome limpo
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof Image === "undefined") {
    return {
      file,
      thumbFile: null,
      width: options.largura || null,
      height: options.altura || null,
      originalSize,
      finalSize: originalSize,
      savedBytes: 0,
      savedPercent: 0
    };
  }

  const targetMime = preferredOutputFormat(folder, options.format);
  const targetExt = targetMime === "image/jpeg" ? "jpg" : "webp";
  const quality = Number(options.quality || (targetMime === "image/jpeg" ? 0.84 : 0.84));
  const maxW = maxWidthForTarget({ folder, preset, maxWidth: options.maxWidth });
  const img = await loadImageElement(file);
  const natW = img.naturalWidth || 1;
  const natH = img.naturalHeight || 1;

  // Nunca amplia imagem menor que o limite
  const scale = natW > maxW ? maxW / natW : 1;
  const outW = Math.max(1, Math.round(natW * scale));
  const outH = Math.max(1, Math.round(natH * scale));

  const mainCanvas = renderResizedCanvas(img, outW, outH, targetMime === "image/jpeg");
  let mainBlob = await canvasToBlob(mainCanvas, targetMime, quality);
  // Se navegador não suportar WebP no toBlob e devolver PNG, tenta JPEG otimizado
  let finalMime = mainBlob.type || targetMime;
  if (targetMime === "image/webp" && finalMime !== "image/webp") {
    const jpgCanvas = renderResizedCanvas(img, outW, outH, true);
    mainBlob = await canvasToBlob(jpgCanvas, "image/jpeg", 0.85);
    finalMime = "image/jpeg";
  }

  // Se arquivo original já era WebP do mesmo tamanho ou menor e não precisou redimensionar, reaproveita bytes originais
  const alreadyOptimal = file.type === finalMime && scale === 1 && originalSize > 0 && mainBlob.size >= originalSize;
  const chosenBlob = alreadyOptimal ? file : mainBlob;
  const finalExt = finalMime === "image/jpeg" ? "jpg" : "webp";
  const cleanName = buildCleanFilename(file.name, { contextTitle, folder, extension: finalExt });
  const optimizedFile = new File([chosenBlob], cleanName, { type: finalMime, lastModified: Date.now() });

  // Gera miniatura WebP (480px) para listagens pesadas quando faz sentido (LCP/egress)
  let thumbFile = null;
  const wantThumb = options.generateThumb !== false && finalMime === "image/webp" && shouldGenerateThumb(folder) && outW > 560;
  if (wantThumb) {
    const thumbW = 480;
    const thumbH = Math.max(1, Math.round((natH * thumbW) / natW));
    const thumbCanvas = renderResizedCanvas(img, thumbW, thumbH, false);
    const thumbBlob = await canvasToBlob(thumbCanvas, "image/webp", 0.8);
    if (thumbBlob.type === "image/webp" && thumbBlob.size < optimizedFile.size) {
      const thumbName = cleanName.replace(/\.webp$/i, "-thumb.webp");
      thumbFile = new File([thumbBlob], thumbName, { type: "image/webp", lastModified: Date.now() });
    }
  }

  const finalSize = optimizedFile.size;
  const savedBytes = Math.max(0, originalSize - finalSize);
  const savedPercent = originalSize > 0 ? Math.round((savedBytes / originalSize) * 100) : 0;

  return {
    file: optimizedFile,
    thumbFile,
    width: outW,
    height: outH,
    originalSize,
    finalSize,
    savedBytes,
    savedPercent
  };
}

export function detectContextTitle(element) {
  const form = element?.closest?.("form") || document.querySelector("#news-form, #resource-form, #campaign-form");
  if (!form) return "";
  const candidates = ["titulo", "nome", "empresa_anunciante", "name", "slug"];
  for (const fieldName of candidates) {
    const val = form.elements?.[fieldName]?.value?.trim();
    if (val && val.length >= 2) return val;
  }
  return "";
}
