#!/usr/bin/env node
/**
 * Otimização em lote do Supabase Storage (Frente 1 — Eu Amo Urânia)
 *
 * Modos:
 *   node scripts/otimizar-storage-webp.mjs --dry-run
 *     Baixa todas as imagens em uso (não-WebP ou acima do limite) + 2 matérias base64,
 *     converte localmente com ffmpeg para backups/frente1-staging/, valida dimensões/tamanho
 *     e gera backups/frente1-plan.json + backups/frente1-update-db.sql sem alterar a produção.
 *
 *   node scripts/otimizar-storage-webp.mjs --apply [--delete-originals]
 *     Autentica via SUPABASE_SERVICE_ROLE_KEY (env) OU ADMIN_EMAIL/ADMIN_PASSWORD (Super Admin),
 *     envia todos os arquivos WebP (+ miniaturas -thumb.webp), valida HTTP 200 em 100% das URLs,
 *     atualiza referências no banco e (somente se --delete-originals for passado após validação)
 *     remove originais pesados substituídos e órfãos confirmados pela API do Storage.
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const BACKUPS_DIR = path.join(ROOT, "backups");
const STAGING_DIR = path.join(BACKUPS_DIR, "frente1-staging");
const SUPABASE_URL = process.env.SUPABASE_URL || "https://omhcpbphvtihqwdkbsbf.supabase.co";
const SUPABASE_ANON_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_m02B2sC8Ddh4fCtnvsGePg_TqwUanoM";
const PUBLIC_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/`;

const THUMB_PREFIXES = [
  "noticias/principais/",
  "guia/",
  "turismo/",
  "eventos/",
  "iniciativas/",
  "melhores/indicados/",
  "melhores/edicoes/"
];

const args = new Set(process.argv.slice(2));
const argValue = flag => {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith("--") ? process.argv[idx + 1] : "";
};

const MODE_DELETE_ONLY = args.has("--delete-only");
const SKIP_UPLOAD = args.has("--skip-upload") || MODE_DELETE_ONLY;
const MODE_APPLY = args.has("--apply") || MODE_DELETE_ONLY;
const MODE_DELETE = args.has("--delete-originals") || MODE_DELETE_ONLY;
const MODE_DRY = args.has("--dry-run") || !MODE_APPLY;
const SKIP_DB = args.has("--skip-db") || MODE_DELETE_ONLY;
const REUSE_PLAN = args.has("--reuse-plan") || MODE_DELETE_ONLY || SKIP_UPLOAD;
const INVENTORY_PATH = argValue("--inventory") || path.join(BACKUPS_DIR, "frente1-live-inventory.json");
const BASE64_PATH = argValue("--base64") || path.join(BACKUPS_DIR, "frente1-base64-news.json");

// Arquivos referenciados em HTML/JS estático no repositório (vazio após atualização para WebP)
const STATIC_CODE_REFS = new Set([]);

function slugify(value = "", maxLen = 56) {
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

function fmtMB(bytes) {
  return `${(Number(bytes || 0) / 1048576).toFixed(2)} MB`;
}

function fmtKB(bytes) {
  return `${Math.round(Number(bytes || 0) / 1024)} KB`;
}

function maxWidthForObject(bucket, name) {
  const full = `${bucket}/${name}`.toLowerCase();
  if (full.includes("/logos/") || full.includes("/mobile/")) return 800;
  if (
    full.startsWith("cms-media/noticias/principais/") ||
    full.startsWith("cms-media/noticias/compartilhamento/") ||
    full.startsWith("cms-media/banners/") ||
    full.startsWith("cms-media/melhores/edicoes/") ||
    full.startsWith("publicidade/")
  ) {
    return 1600;
  }
  return 1200;
}

function isPushNotification(bucket, name) {
  return bucket === "cms-media" && name.startsWith("comunicacao/notificacoes/");
}

function shouldCreateThumb(bucket, name) {
  if (bucket !== "cms-media") return false;
  if (/-thumb\.webp$/i.test(name)) return false;
  return THUMB_PREFIXES.some(prefix => name.startsWith(prefix));
}

function deriveCleanTargetPath(bucket, oldName, refs, targetExt) {
  const dir = path.posix.dirname(oldName);
  const base = path.posix.basename(oldName, path.posix.extname(oldName));
  const looksUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(base);
  const shortHash = crypto.createHash("sha1").update(`${bucket}/${oldName}`).digest("hex").slice(0, 8);

  let stem = slugify(base, 54);
  if (looksUuid || !stem || stem.length < 4) {
    const firstRef = (refs || [])
      .map(r => r.split(":").slice(1).join(":"))
      .find(s => s && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s));
    const refSlug = slugify(firstRef || dir.split("/")[0] || "eu-amo-urania", 50);
    stem = `${refSlug || "imagem"}-${shortHash}`;
  }

  const cleanDir = dir === "." ? "" : `${dir}/`;
  const candidate = `${cleanDir}${stem}.${targetExt}`;
  if (candidate === oldName) {
    return `${cleanDir}${stem}-opt.${targetExt}`;
  }
  return candidate;
}

function probeImage(filePath) {
  try {
    const raw = execFileSync(
      "ffprobe",
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", filePath],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
    const stream = JSON.parse(raw)?.streams?.[0] || {};
    return { width: Number(stream.width || 0), height: Number(stream.height || 0) };
  } catch {
    return { width: 0, height: 0 };
  }
}

function convertWithFfmpeg(inputPath, outputPath, { maxWidth, format = "webp", quality = 84 }) {
  const vf = `scale='min(${maxWidth},iw)':-1:flags=lanczos`;
  const ffArgs = ["-y", "-v", "error", "-i", inputPath, "-vf", vf, "-frames:v", "1"];
  if (format === "jpg") {
    const qscale = Math.max(2, Math.min(8, Math.round(((100 - quality) / 100) * 18) + 2));
    ffArgs.push("-c:v", "mjpeg", "-q:v", String(qscale), outputPath);
  } else {
    ffArgs.push("-c:v", "libwebp", "-quality", String(quality), "-compression_level", "6", outputPath);
  }
  execFileSync("ffmpeg", ffArgs, { stdio: ["ignore", "pipe", "pipe"] });
}

function sqlLiteral(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function buildUpdateSql(replacements, base64Patches) {
  const lines = [
    "-- Gerado automaticamente por scripts/otimizar-storage-webp.mjs",
    "-- Atualiza todas as referencias de imagens otimizadas de forma atomica.",
    "BEGIN;"
  ];

  for (const r of replacements) {
    const oldLit = sqlLiteral(r.oldUrl);
    const newLit = sqlLiteral(r.newUrl);
    const oldEscJson = sqlLiteral(JSON.stringify(r.oldUrl).slice(1, -1));
    const newEscJson = sqlLiteral(JSON.stringify(r.newUrl).slice(1, -1));

    lines.push(`-- ${r.bucket}/${r.oldName} -> ${r.newName} (${fmtKB(r.oldBytes)} -> ${fmtKB(r.newBytes)})`);
    const directUpdates = [
      ["noticias", "imagem_url"],
      ["noticias", "seo_imagem"],
      ["guia_comercial", "imagem_url"],
      ["turismo", "imagem_url"],
      ["eventos", "imagem_url"],
      ["eventos_principais", "imagem_capa_url"],
      ["eventos_edicoes", "cartaz_url"],
      ["eventos_edicoes", "banner_url"],
      ["melhores_edicoes", "imagem_capa_url"],
      ["melhores_categorias", "imagem_url"],
      ["melhores_indicados", "imagem_url"],
      ["melhores_instagram_votos", "comprovante_url"],
      ["melhores_instagram_votos", "comprovante_url_2"],
      ["app_melhores_vencedores", "imagem_url"],
      ["natal_premiado_prizes", "image_url"],
      ["app_notificacoes", "imagem_url"],
      ["campanhas_publicitarias", "imagem_url"],
      ["campanhas_publicitarias", "logo_empresa_url"],
      ["catalogo_produto_imagens", "url"],
      ["iniciativas_comunitarias", "imagem_capa_url"],
      ["newsletters", "imagem_url"],
      ["home_sugestoes_momento", "imagem_url_override"],
      ["configuracoes_site", "valor"]
    ];
    for (const [table, col] of directUpdates) {
      lines.push(`UPDATE public.${table} SET ${col} = ${newLit} WHERE ${col} = ${oldLit};`);
    }

    const textReplaceUpdates = [
      ["noticias", "conteudo_html"],
      ["turismo", "conteudo_html"],
      ["newsletters", "conteudo_html"],
      ["eventos_principais", "historia_html"],
      ["eventos_edicoes", "programacao_html"],
      ["eventos_edicoes", "atracoes_html"],
      ["eventos_edicoes", "resumo_pos_evento_html"]
    ];
    for (const [table, col] of textReplaceUpdates) {
      lines.push(`UPDATE public.${table} SET ${col} = replace(${col}, ${oldLit}, ${newLit}) WHERE position(${oldLit} in coalesce(${col}, '')) > 0;`);
    }

    const jsonReplaceUpdates = [
      ["guia_comercial", "galeria_urls"],
      ["turismo", "galeria_urls"],
      ["campanhas_publicitarias", "configuracao_futura"],
      ["ai_search_documents", "metadata"],
      ["saved_itineraries", "itinerary_data"],
      ["eventos_principais", "galeria_historica"],
      ["eventos_edicoes", "galeria"],
      ["eventos_edicoes", "patrocinadores"]
    ];
    for (const [table, col] of jsonReplaceUpdates) {
      lines.push(`UPDATE public.${table} SET ${col} = replace(${col}::text, ${oldEscJson}, ${newEscJson})::jsonb WHERE position(${oldEscJson} in coalesce(${col}::text, '')) > 0;`);
    }

    if (r.bucket === "cms-media") {
      lines.push(
        `UPDATE public.cms_midias SET caminho = ${sqlLiteral(r.newName)}, url = ${newLit}, nome_original = ${sqlLiteral(path.posix.basename(r.newName))}, mime_type = ${sqlLiteral(r.newMime)}, tamanho = ${r.newBytes}, largura = ${r.width || "NULL"}, altura = ${r.height || "NULL"}, variante = 'otimizada' WHERE caminho = ${sqlLiteral(r.oldName)};`
      );
    }
  }

  for (const patch of base64Patches) {
    lines.push(`-- Base64 migrado: noticias/${patch.slug} (${fmtKB(patch.oldBytes)} -> ${fmtKB(patch.newBytes)})`);
    lines.push(
      `UPDATE public.noticias SET conteudo_html = replace(conteudo_html, ${sqlLiteral(patch.dataUri)}, ${sqlLiteral(patch.newUrl)}) WHERE id = ${sqlLiteral(patch.newsId)} AND position(${sqlLiteral(patch.dataUri)} in coalesce(conteudo_html, '')) > 0;`
    );
  }

  lines.push("COMMIT;");
  return lines.join("\n") + "\n";
}

async function promptHidden(label) {
  if (!process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try { return (await rl.question(label)).trim(); } finally { rl.close(); }
  }
  return new Promise(resolve => {
    process.stdout.write(label);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let buf = "";
    const onData = ch => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(buf.trim());
      } else if (ch === "\u0003") {
        stdin.setRawMode(false);
        process.stdout.write("\n");
        process.exit(130);
      } else if (ch === "\u007f" || ch === "\b") {
        if (buf.length > 0) {
          buf = buf.slice(0, -1);
          process.stdout.write("\b \b");
        }
      } else {
        buf += ch;
        process.stdout.write("*");
      }
    };
    stdin.on("data", onData);
  });
}

async function resolveAuthToken() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return {
      mode: "service_role",
      apiKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      bearer: process.env.SUPABASE_SERVICE_ROLE_KEY
    };
  }
  let email = argValue("--admin-email") || process.env.ADMIN_EMAIL || "";
  let password = argValue("--admin-password") || process.env.ADMIN_PASSWORD || "";
  if (!email) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      email = (await rl.question("E-mail do Super Admin: ")).trim();
    } finally {
      rl.close();
    }
  }
  if (!password) {
    password = await promptHidden("Senha do Super Admin (oculta, não é salva em disco): ");
  }
  if (!email || !password) {
    throw new Error("Informe SUPABASE_SERVICE_ROLE_KEY ou credenciais de Super Admin (--admin-email / ADMIN_EMAIL).");
  }
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(`Falha no login Super Admin: ${body.error_description || body.msg || res.status}`);
  }
  return { mode: "super_admin", apiKey: SUPABASE_ANON_KEY, bearer: body.access_token };
}

async function uploadToStorage(auth, bucket, objectPath, filePath, contentType) {
  const bytes = await fs.readFile(filePath);
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`, {
    method: "POST",
    headers: {
      apikey: auth.apiKey,
      Authorization: `Bearer ${auth.bearer}`,
      "Content-Type": contentType,
      "cache-control": "max-age=31536000",
      "x-upsert": "true"
    },
    body: bytes
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Upload falhou (${bucket}/${objectPath}): HTTP ${res.status} ${text}`);
  }
}

async function verifyPublicUrl(url, expectedMime) {
  const res = await fetch(url, { method: "HEAD" });
  if (!res.ok) throw new Error(`Validação HTTP falhou (${res.status}): ${url}`);
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (expectedMime && !ct.includes(expectedMime.split("/")[1])) {
    throw new Error(`MIME inesperado (${ct}) em ${url}`);
  }
  return Number(res.headers.get("content-length") || 0);
}

async function deleteFromStorage(auth, bucket, names) {
  if (!names.length) return [];
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}`, {
    method: "DELETE",
    headers: {
      apikey: auth.apiKey,
      Authorization: `Bearer ${auth.bearer}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ prefixes: names })
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Delete Storage falhou (${bucket}): HTTP ${res.status} ${text}`);
  }
  return res.json().catch(() => []);
}

async function patchTableRowsRest(auth, table, filterParams, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${new URLSearchParams(filterParams)}`, {
    method: "PATCH",
    headers: {
      apikey: auth.apiKey,
      Authorization: `Bearer ${auth.bearer}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`PATCH ${table} falhou: HTTP ${res.status} ${text}`);
  }
}

async function fetchTableRowsRest(auth, table, select, extraParams = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${new URLSearchParams({ select, ...extraParams })}`, {
    headers: {
      apikey: auth.apiKey,
      Authorization: `Bearer ${auth.bearer}`,
      Accept: "application/json"
    }
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GET ${table} falhou: HTTP ${res.status} ${text}`);
  }
  return res.json();
}

async function replaceEmbeddedUrlsRest(auth, table, idCol, col, replacements, isJson = false) {
  const rows = await fetchTableRowsRest(auth, table, `${idCol},${col}`, { limit: "1000" });
  let updated = 0;
  for (const row of rows || []) {
    const raw = row[col];
    if (raw == null) continue;
    let text = isJson ? JSON.stringify(raw) : String(raw);
    let changed = false;
    for (const [oldVal, newVal] of replacements) {
      if (text.includes(oldVal)) {
        text = text.replaceAll(oldVal, newVal);
        changed = true;
      }
    }
    if (changed) {
      const nextValue = isJson ? JSON.parse(text) : text;
      await patchTableRowsRest(auth, table, { [idCol]: `eq.${row[idCol]}` }, { [col]: nextValue });
      updated++;
    }
  }
  return updated;
}

async function main() {
  await fs.mkdir(STAGING_DIR, { recursive: true });
  const planPath = path.join(BACKUPS_DIR, "frente1-plan.json");
  const sqlPath = path.join(BACKUPS_DIR, "frente1-update-db.sql");
  let planItems = [];
  let base64Patches = [];
  let orphans = [];
  let plan = null;

  if (REUSE_PLAN && !MODE_DRY) {
    plan = JSON.parse(await fs.readFile(planPath, "utf8"));
    planItems = plan.replacements || [];
    orphans = (plan.orphans || []).map(o => ({ bucket_id: o.bucket, name: o.name, size_bytes: o.size_bytes, mime_type: o.mime_type }));
    const rawB64 = await fs.readFile(BASE64_PATH, "utf8").then(JSON.parse).catch(() => []);
    const byId = new Map(rawB64.map(r => [r.id, r.data_uri]));
    base64Patches = (plan.base64Patches || []).map(p => ({ ...p, dataUri: byId.get(p.newsId) || "" }));
    console.log(`Reaproveitando plano local (${planItems.length} imagens + ${base64Patches.length} base64 + ${orphans.length} órfãos).`);
  } else {
  const inventoryRaw = await fs.readFile(INVENTORY_PATH, "utf8");
  const inventory = JSON.parse(inventoryRaw);
  const base64News = await fs.readFile(BASE64_PATH, "utf8").then(JSON.parse).catch(() => []);

  const inUse = inventory.filter(o => Array.isArray(o.refs) && o.refs.length > 0);
  orphans = inventory.filter(o => !Array.isArray(o.refs) || o.refs.length === 0);

  const candidates = inUse.filter(o => {
    const lower = o.name.toLowerCase();
    const isWebp = o.mime_type === "image/webp" || lower.endsWith(".webp");
    if (isPushNotification(o.bucket_id, o.name)) {
      return !lower.endsWith(".jpg") || o.size_bytes > 180 * 1024;
    }
    if (!isWebp) return true;
    return o.size_bytes > 350 * 1024;
  });

  console.log(`Inventário carregado: ${inventory.length} objetos (${inUse.length} em uso, ${orphans.length} órfãos).`);
  console.log(`Candidatos à conversão/otimização: ${candidates.length} imagens + ${base64News.length} imagens base64.\n`);

  const usedTargetKeys = new Set(inventory.map(o => `${o.bucket_id}/${o.name}`));
  let totalOrigBytes = 0;
  let totalNewBytes = 0;
  let totalThumbBytes = 0;
  let skippedSmaller = 0;

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const oldUrl = `${PUBLIC_PREFIX}${item.bucket_id}/${item.name}`;
    const pushMode = isPushNotification(item.bucket_id, item.name);
    const targetFormat = pushMode ? "jpg" : "webp";
    const targetMime = pushMode ? "image/jpeg" : "image/webp";
    const maxWidth = maxWidthForObject(item.bucket_id, item.name);

    let newName = deriveCleanTargetPath(item.bucket_id, item.name, item.refs, targetFormat);
    while (usedTargetKeys.has(`${item.bucket_id}/${newName}`)) {
      const ext = path.posix.extname(newName);
      newName = `${newName.slice(0, -ext.length)}-${i}${ext}`;
    }
    usedTargetKeys.add(`${item.bucket_id}/${newName}`);

    const safeLocalKey = `${item.bucket_id}__${item.name.replaceAll("/", "__")}`;
    const rawLocal = path.join(STAGING_DIR, `raw__${safeLocalKey}`);
    const outLocal = path.join(STAGING_DIR, `out__${item.bucket_id}__${newName.replaceAll("/", "__")}`);

    const dl = await fetch(oldUrl);
    if (!dl.ok) {
      throw new Error(`Não foi possível baixar ${oldUrl}: HTTP ${dl.status}`);
    }
    const buf = Buffer.from(await dl.arrayBuffer());
    await fs.writeFile(rawLocal, buf);
    const origDims = probeImage(rawLocal);

    convertWithFfmpeg(rawLocal, outLocal, { maxWidth, format: targetFormat, quality: pushMode ? 82 : 84 });
    const outStat = await fs.stat(outLocal);
    const outDims = probeImage(outLocal);

    const alreadyTargetFormat = (pushMode && item.name.toLowerCase().endsWith(".jpg")) || (!pushMode && item.name.toLowerCase().endsWith(".webp"));
    if (alreadyTargetFormat && outStat.size >= buf.length * 0.92 && origDims.width <= maxWidth) {
      skippedSmaller++;
      await fs.rm(rawLocal, { force: true });
      await fs.rm(outLocal, { force: true });
      continue;
    }

    let thumbLocal = null;
    let thumbName = null;
    let thumbBytes = 0;
    if (!pushMode && shouldCreateThumb(item.bucket_id, newName) && outDims.width > 560) {
      thumbName = newName.replace(/\.webp$/i, "-thumb.webp");
      thumbLocal = path.join(STAGING_DIR, `thumb__${item.bucket_id}__${thumbName.replaceAll("/", "__")}`);
      convertWithFfmpeg(rawLocal, thumbLocal, { maxWidth: 480, format: "webp", quality: 80 });
      const tStat = await fs.stat(thumbLocal);
      if (tStat.size < outStat.size) {
        thumbBytes = tStat.size;
      } else {
        await fs.rm(thumbLocal, { force: true });
        thumbLocal = null;
        thumbName = null;
      }
    }

    await fs.rm(rawLocal, { force: true });

    totalOrigBytes += buf.length;
    totalNewBytes += outStat.size;
    totalThumbBytes += thumbBytes;

    planItems.push({
      bucket: item.bucket_id,
      oldName: item.name,
      oldUrl,
      oldBytes: buf.length,
      oldWidth: origDims.width,
      oldHeight: origDims.height,
      newName,
      newUrl: `${PUBLIC_PREFIX}${item.bucket_id}/${newName}`,
      newMime: targetMime,
      newBytes: outStat.size,
      width: outDims.width,
      height: outDims.height,
      outLocal,
      thumbName,
      thumbUrl: thumbName ? `${PUBLIC_PREFIX}${item.bucket_id}/${thumbName}` : null,
      thumbBytes,
      thumbLocal,
      refs: item.refs
    });

    if ((i + 1) % 25 === 0 || i + 1 === candidates.length) {
      console.log(`  [${i + 1}/${candidates.length}] processadas — ${fmtMB(totalOrigBytes)} → ${fmtMB(totalNewBytes)}`);
    }
  }

  // Processar imagens base64 embutidas em noticias.conteudo_html
  for (const row of base64News) {
    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(row.data_uri || "");
    if (!match) continue;
    const ext = match[1].includes("png") ? "png" : match[1].includes("webp") ? "webp" : "jpg";
    const buf = Buffer.from(match[2], "base64");
    const hash = crypto.createHash("sha1").update(buf).digest("hex").slice(0, 8);
    const stem = slugify(row.slug || row.titulo || "noticia", 48);
    const newName = `noticias/conteudo/2026/12/${stem}-${hash}.webp`;
    const rawLocal = path.join(STAGING_DIR, `b64raw__${hash}.${ext}`);
    const outLocal = path.join(STAGING_DIR, `b64out__${hash}.webp`);
    await fs.writeFile(rawLocal, buf);
    convertWithFfmpeg(rawLocal, outLocal, { maxWidth: 1200, format: "webp", quality: 84 });
    const outStat = await fs.stat(outLocal);
    const outDims = probeImage(outLocal);
    await fs.rm(rawLocal, { force: true });

    base64Patches.push({
      newsId: row.id,
      slug: row.slug,
      dataUri: row.data_uri,
      oldBytes: buf.length,
      bucket: "cms-media",
      newName,
      newUrl: `${PUBLIC_PREFIX}cms-media/${newName}`,
      newMime: "image/webp",
      newBytes: outStat.size,
      width: outDims.width,
      height: outDims.height,
      outLocal
    });
  }

  const orphanBytes = orphans.reduce((s, o) => s + Number(o.size_bytes || 0), 0);
  const netSavedReplace = totalOrigBytes - (totalNewBytes + totalThumbBytes);
  const totalSavedWithOrphans = netSavedReplace + orphanBytes;

  plan = {
    generatedAt: new Date().toISOString(),
    summary: {
      convertedCount: planItems.length,
      skippedAlreadyOptimal: skippedSmaller,
      base64MigratedCount: base64Patches.length,
      orphansCount: orphans.length,
      originalConvertedBytes: totalOrigBytes,
      newWebpBytes: totalNewBytes,
      newThumbBytes: totalThumbBytes,
      orphanBytes,
      estimatedFreedBytes: totalSavedWithOrphans
    },
    replacements: planItems,
    base64Patches: base64Patches.map(({ dataUri, ...rest }) => rest),
    orphans: orphans.map(o => ({ bucket: o.bucket_id, name: o.name, size_bytes: o.size_bytes, mime_type: o.mime_type }))
  };

  await fs.writeFile(planPath, JSON.stringify(plan, null, 2), "utf8");
  await fs.writeFile(sqlPath, buildUpdateSql(planItems, base64Patches), "utf8");

  console.log("\n=== RESUMO DA CONVERSÃO LOCAL ===");
  console.log(`Imagens convertidas: ${planItems.length} (${fmtMB(totalOrigBytes)} → ${fmtMB(totalNewBytes)} + ${fmtMB(totalThumbBytes)} miniaturas)`);
  console.log(`Base64 migradas (notícias): ${base64Patches.length} (${fmtKB(base64Patches.reduce((s, x) => s + x.oldBytes, 0))} → ${fmtKB(base64Patches.reduce((s, x) => s + x.newBytes, 0))})`);
  console.log(`Órfãos seguros para remoção: ${orphans.length} (${fmtMB(orphanBytes)})`);
  console.log(`Economia total estimada no Storage: ${fmtMB(totalSavedWithOrphans)}`);
  console.log(`Manifesto salvo em: ${planPath}`);
  console.log(`SQL de atualização salvo em: ${sqlPath}`);
  }

  if (MODE_DRY) {
    console.log("\nModo --dry-run concluído. Nenhuma alteração foi enviada para produção.");
    return;
  }

  console.log("\n=== INICIANDO ENVIO PARA O SUPABASE STORAGE (--apply) ===");
  const auth = await resolveAuthToken();
  console.log(`Autenticado como: ${auth.mode}`);

  // 1. Upload + validação HTTP 200 de TODOS os arquivos novos antes de mexer no banco ou apagar qualquer original
  if (SKIP_UPLOAD) {
    console.log("Arquivos já enviados: validando HTTP 200 das 141 URLs novas antes de atualizar o banco e limpar originais…");
    for (let i = 0; i < planItems.length; i++) {
      await verifyPublicUrl(planItems[i].newUrl, planItems[i].newMime);
      if ((i + 1) % 35 === 0 || i + 1 === planItems.length) {
        console.log(`  Verificação HTTP 200 OK: ${i + 1}/${planItems.length}`);
      }
    }
    for (const b of base64Patches) {
      await verifyPublicUrl(b.newUrl, "image/webp");
    }
  } else {
    for (let i = 0; i < planItems.length; i++) {
      const r = planItems[i];
      await uploadToStorage(auth, r.bucket, r.newName, r.outLocal, r.newMime);
      await verifyPublicUrl(r.newUrl, r.newMime);
      if (r.thumbLocal && r.thumbName) {
        await uploadToStorage(auth, r.bucket, r.thumbName, r.thumbLocal, "image/webp");
        await verifyPublicUrl(r.thumbUrl, "image/webp");
      }
      if ((i + 1) % 20 === 0 || i + 1 === planItems.length) {
        console.log(`  Upload + HTTP 200 OK: ${i + 1}/${planItems.length}`);
      }
    }

    for (const b of base64Patches) {
      await uploadToStorage(auth, b.bucket, b.newName, b.outLocal, "image/webp");
      await verifyPublicUrl(b.newUrl, "image/webp");
      console.log(`  Base64 enviado + HTTP 200 OK: ${b.newName}`);
    }
  }

  // 2. Atualizar TODAS as referências do banco atomicamente via RPC (Super Admin ou service_role)
  if (!SKIP_DB) {
    console.log("\nAtualizando todas as referências no banco de dados (transação atômica)…");
    const rpcRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/aplicar_substituicoes_midia_webp`, {
      method: "POST",
      headers: {
        apikey: auth.apiKey,
        Authorization: `Bearer ${auth.bearer}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        p_replacements: planItems.map(r => ({
          bucket: r.bucket,
          oldUrl: r.oldUrl,
          newUrl: r.newUrl,
          oldName: r.oldName,
          newName: r.newName,
          newMime: r.newMime,
          newBytes: r.newBytes,
          width: r.width,
          height: r.height
        })),
        p_base64_patches: base64Patches.filter(b => b.dataUri).map(b => ({
          newsId: b.newsId,
          dataUri: b.dataUri,
          newUrl: b.newUrl
        }))
      })
    });
    const rpcBody = await rpcRes.json().catch(() => ({}));
    if (!rpcRes.ok) {
      throw new Error(`Atualização atômica do banco falhou: HTTP ${rpcRes.status} ${JSON.stringify(rpcBody)}`);
    }
    console.log(`  Banco atualizado atomicamente: ${rpcBody.replacements_processed ?? planItems.length} substituições + ${rpcBody.base64_updated ?? base64Patches.length} base64.`);
  }

  // 3. Remoção opcional de originais substituídos e órfãos (APENAS se --delete-originals)
  if (MODE_DELETE) {
    console.log("\nRemovendo arquivos originais substituídos e órfãos via Storage HTTP API…");
    const toDeleteByBucket = new Map();
    const pushDel = (bucket, name) => {
      if (STATIC_CODE_REFS.has(`${bucket}/${name}`)) {
        console.log(`  Mantido temporariamente (referência estática no código): ${bucket}/${name}`);
        return;
      }
      if (!toDeleteByBucket.has(bucket)) toDeleteByBucket.set(bucket, []);
      toDeleteByBucket.get(bucket).push(name);
    };
    for (const r of planItems) {
      if (r.oldName !== r.newName) pushDel(r.bucket, r.oldName);
    }
    for (const o of orphans) {
      pushDel(o.bucket_id, o.name);
    }
    for (const [bucket, names] of toDeleteByBucket.entries()) {
      for (let i = 0; i < names.length; i += 25) {
        const chunk = names.slice(i, i + 25);
        await deleteFromStorage(auth, bucket, chunk);
      }
      console.log(`  Removidos de ${bucket}: ${names.length} arquivo(s)`);
    }
    const cmsOrphanNames = orphans.filter(o => o.bucket_id === "cms-media").map(o => o.name);
    if (cmsOrphanNames.length) {
      await fetch(`${SUPABASE_URL}/rest/v1/cms_midias?caminho=in.(${cmsOrphanNames.map(n => `"${n}"`).join(",")})`, {
        method: "DELETE",
        headers: { apikey: auth.apiKey, Authorization: `Bearer ${auth.bearer}` }
      }).catch(() => {});
    }
  } else {
    console.log("\nOriginais mantidos (passe --delete-originals após conferir o banco/site).");
  }

  const reportPath = path.join(BACKUPS_DIR, `storage-webp-migration-${new Date().toISOString().slice(0, 10)}.json`);
  await fs.writeFile(reportPath, JSON.stringify({ ...plan, appliedAt: new Date().toISOString(), deletedOriginals: MODE_DELETE }, null, 2), "utf8");
  console.log(`\nRelatório final gravado em: ${reportPath}`);
}

main().catch(err => {
  console.error("ERRO:", err.message);
  process.exit(1);
});
