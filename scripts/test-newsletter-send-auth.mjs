import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const originalFetch = globalThis.fetch;

const outboundCalls = [];
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === "string" ? input : input?.url || String(input);
  const method = String(init.method || "GET").toUpperCase();
  outboundCalls.push({ method, url });

  const parsed = new URL(url);
  if (parsed.hostname.includes("brevo.com") || parsed.hostname.includes("euamourania.com.br")) {
    throw new Error(`Chamada externa bloqueada em teste isolado: ${method} ${url}`);
  }
  if (parsed.hostname.includes("supabase.co") && parsed.pathname.endsWith("/rpc/tem_permissao_admin")) {
    return {
      ok: true,
      status: 200,
      text: async () => "false"
    };
  }
  throw new Error(`Chamada de rede inesperada em teste isolado: ${method} ${url}`);
};

function invokeHandler(handler, { method = "POST", headers = {}, body = {} } = {}) {
  let statusCode = null;
  let payload = null;
  const res = {
    status(code) {
      statusCode = code;
      return {
        json(data) {
          payload = data;
          return res;
        },
        send(data) {
          payload = data;
          return res;
        }
      };
    }
  };
  return Promise.resolve(handler({ method, headers, body }, res)).then(() => ({ statusCode, payload }));
}

try {
  const newsletterSend = require("../api/newsletter-send.js");

  // 1) POST sem autenticação para envio padrão deve rejeitar com 401/403 sem chamar rede externa
  outboundCalls.length = 0;
  const unauthSend = await invokeHandler(newsletterSend, { method: "POST", headers: {}, body: {} });
  assert.ok([401, 403].includes(unauthSend.statusCode), `Esperado 401/403 sem autenticação, recebido ${unauthSend.statusCode}`);
  assert.equal(outboundCalls.length, 0, "Envio sem token não deve disparar chamadas externas.");

  // 2) POST sem autenticação para geração mensal também deve rejeitar com 401/403 sem chamar rede externa
  outboundCalls.length = 0;
  const unauthMonthly = await invokeHandler(newsletterSend, { method: "POST", headers: {}, body: { action: "generate_monthly" } });
  assert.ok([401, 403].includes(unauthMonthly.statusCode), `Esperado 401/403 em generate_monthly sem autenticação, recebido ${unauthMonthly.statusCode}`);
  assert.equal(outboundCalls.length, 0, "Geração mensal sem token não deve disparar chamadas externas.");

  // 3) POST com token sem permissão (RPC simulada em memória retornando false) deve rejeitar sem tocar Brevo ou tabelas
  outboundCalls.length = 0;
  const deniedToken = await invokeHandler(newsletterSend, {
    method: "POST",
    headers: { authorization: "Bearer token-sem-permissao" },
    body: { id: "newsletter-teste", action: "send" }
  });
  assert.ok([401, 403].includes(deniedToken.statusCode), `Esperado 401/403 para token sem permissão, recebido ${deniedToken.statusCode}`);
  assert.equal(outboundCalls.length, 1, "Token rejeitado deve consultar apenas a verificação simulada de permissão.");
  assert.ok(outboundCalls[0].url.includes("/rpc/tem_permissao_admin"), "Única consulta simulada deve ser tem_permissao_admin.");

  // 4) Método GET no endpoint de envio deve retornar 405 sem chamadas externas
  outboundCalls.length = 0;
  const wrongMethod = await invokeHandler(newsletterSend, { method: "GET", headers: {}, body: {} });
  assert.equal(wrongMethod.statusCode, 405, `Esperado 405 para GET em /api/newsletter-send, recebido ${wrongMethod.statusCode}`);
  assert.equal(outboundCalls.length, 0, "GET rejeitado não deve disparar chamadas externas.");

  // 5) Smoke de produção deve conter apenas verificações de leitura (GET/HEAD) e nunca acionar /api/newsletter-send
  const smokeSource = await readFile(path.join(rootDir, "scripts/smoke-test.mjs"), "utf8");
  assert.ok(!smokeSource.includes("/api/newsletter-send"), "smoke-test.mjs não deve chamar /api/newsletter-send.");
  assert.ok(!/\b(POST|PUT|PATCH|DELETE)\b/.test(smokeSource), "smoke-test.mjs não deve usar métodos de escrita.");

  const observedRequests = [];
  const stubServer = createServer((req, res) => {
    observedRequests.push({ method: req.method, url: req.url });
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("ok");
  });
  await new Promise(resolve => stubServer.listen(0, "127.0.0.1", resolve));
  const { port } = stubServer.address();
  try {
    const child = spawn(process.execPath, [path.join(rootDir, "scripts/smoke-test.mjs")], {
      env: { ...process.env, SITE_URL: `http://127.0.0.1:${port}` },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stderr = "";
    child.stderr.on("data", chunk => { stderr += chunk; });
    const exitCode = await new Promise(resolve => child.on("close", resolve));
    assert.equal(exitCode, 0, `smoke-test.mjs falhou contra servidor local simulado: ${stderr}`);
  } finally {
    stubServer.close();
  }

  assert.equal(observedRequests.length, 14, `Esperadas 14 rotas de leitura no smoke, observadas ${observedRequests.length}.`);
  assert.ok(observedRequests.every(req => req.method === "GET" || req.method === "HEAD"), "Smoke executou método diferente de leitura.");
  assert.ok(!observedRequests.some(req => req.url.includes("/api/newsletter-send")), "Smoke acessou /api/newsletter-send.");

  console.log("Segurança da CI validada: /api/newsletter-send rejeita requisições sem permissão isoladamente (0 rede externa) e smoke-test.mjs executa apenas 14 GETs de leitura.");
} finally {
  globalThis.fetch = originalFetch;
}
