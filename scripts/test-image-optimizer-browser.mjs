import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "../outputs/catalogos-tools/node_modules/playwright/index.mjs";

const optimizerCode = await readFile(new URL("../assets/js/services/imageOptimizer.js", import.meta.url), "utf8");
const server = createServer((req, res) => {
  const pathname = new URL(req.url, "http://127.0.0.1").pathname;
  if (pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end("<!doctype html><meta charset='utf-8'><body>ok</body>");
  }
  if (pathname === "/imageOptimizer.js") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    return res.end(optimizerCode);
  }
  res.writeHead(404);
  res.end();
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe"
});

try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);

  const results = await page.evaluate(async () => {
    const mod = await import("/imageOptimizer.js");

    async function makePngFile(width, height, name) {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const ctx = c.getContext("2d");
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#1c4a58");
      grad.addColorStop(0.5, "#e7b24c");
      grad.addColorStop(1, "#2f7a5c");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = `rgba(${(i * 41) % 255}, ${(i * 73) % 255}, ${(i * 29) % 255}, 0.5)`;
        ctx.fillRect((i * 37) % width, (i * 53) % height, 90, 60);
      }
      const blob = await new Promise(r => c.toBlob(r, "image/png"));
      return new File([blob], name, { type: "image/png" });
    }

    const bigCanva = await makePngFile(2400, 1350, "Design sem nome (9).png");
    const newsRes = await mod.optimizeImageFile(bigCanva, {
      folder: "noticias/principais",
      preset: "wide",
      contextTitle: "Feira do Produtor em Urânia"
    });

    const smallPng = await makePngFile(500, 350, "foto pequena.png");
    const guideRes = await mod.optimizeImageFile(smallPng, {
      folder: "guia",
      preset: "card",
      contextTitle: "Padaria Central"
    });

    const pushPng = await makePngFile(1800, 900, "Design sem nome (12).png");
    const pushRes = await mod.optimizeImageFile(pushPng, {
      folder: "comunicacao/notificacoes",
      contextTitle: "Agenda do Fim de Semana"
    });

    const summary = mod.formatSavingsSummary({
      originalSize: newsRes.originalSize,
      finalSize: newsRes.finalSize,
      width: newsRes.width,
      height: newsRes.height,
      mimeType: newsRes.file.type,
      fileName: newsRes.file.name
    });

    return {
      news: {
        name: newsRes.file.name,
        type: newsRes.file.type,
        width: newsRes.width,
        height: newsRes.height,
        orig: newsRes.originalSize,
        fin: newsRes.finalSize,
        hasThumb: Boolean(newsRes.thumbFile),
        thumbName: newsRes.thumbFile?.name || null,
        thumbType: newsRes.thumbFile?.type || null,
        thumbSize: newsRes.thumbFile?.size || 0
      },
      guide: {
        name: guideRes.file.name,
        type: guideRes.file.type,
        width: guideRes.width,
        height: guideRes.height
      },
      push: {
        name: pushRes.file.name,
        type: pushRes.file.type,
        width: pushRes.width,
        height: pushRes.height
      },
      summary
    };
  });

  assert.equal(results.news.type, "image/webp");
  assert.equal(results.news.width, 1600);
  assert.equal(results.news.height, 900);
  assert.match(results.news.name, /^feira-do-produtor-em-urania-\d{4}\.webp$/);
  assert.ok(results.news.fin < results.news.orig, "WebP deve ficar menor que PNG original");
  assert.equal(results.news.hasThumb, true);
  assert.equal(results.news.thumbType, "image/webp");
  assert.match(results.news.thumbName, /-thumb\.webp$/);

  assert.equal(results.guide.type, "image/webp");
  assert.equal(results.guide.width, 500, "Não deve ampliar imagem menor que o limite");
  assert.equal(results.guide.height, 350);
  assert.match(results.guide.name, /^padaria-central-\d{4}\.webp$/);

  assert.equal(results.push.type, "image/jpeg", "Push deve continuar em JPG compatível com iOS/Android");
  assert.equal(results.push.width, 1200);
  assert.match(results.push.name, /^agenda-do-fim-de-semana-\d{4}\.jpg$/);

  assert.match(results.summary, /WebP otimizada:.*→.*-\d+%/);

  console.log("Otimizador de imagem validado no navegador:", results.summary);
} finally {
  await browser.close();
  server.close();
}
