import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  todayEditorialIso,
  addCivilDays,
  diffCivilDays,
  editorialDateRange,
  formatEditorialDate,
  formatEditorialDateTime,
  isExpiringWithinDays,
  isOverdueSubscription
} from "../admin/admin-dates.js";
import { audienceChart } from "../admin/dashboard-chart.js";
import { partitionAndSortContacts, resolveUsefulCategoryIcon } from "../admin/telefones-uteis-helpers.js";

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

// 1. Datas civis vs timestamps perto da meia-noite e janela de 15 dias
assert.equal(formatEditorialDate("2026-05-17"), "17/05/2026", "Data civil não pode recuar 1 dia por fuso UTC/local.");
assert.equal(formatEditorialDate("2026-05-17T01:30:00Z"), "16/05/2026", "Timestamp UTC 01:30 deve corresponder ao dia anterior em America/Sao_Paulo.");
assert.equal(todayEditorialIso(new Date("2026-05-10T01:15:00Z")), "2026-05-09", "todayEditorialIso deve respeitar America/Sao_Paulo perto da meia-noite UTC.");
assert.equal(addCivilDays("2026-05-25", 15), "2026-06-09");
assert.equal(diffCivilDays("2026-06-09", "2026-05-25"), 15);
assert.ok(formatEditorialDateTime("2026-05-17T01:30:00Z").includes("16/05/2026"));

// Limites de 15 dias (hoje = 0, dia 15 inclusive, dia 16 fora, dia -1 vencido)
const baseDay = "2026-06-01";
assert.equal(isExpiringWithinDays("2026-06-01", baseDay, 15), true, "Dia 0 (hoje) deve contar como vencendo em 15 dias.");
assert.equal(isExpiringWithinDays("2026-06-16", baseDay, 15), true, "Dia +15 inclusive deve contar como vencendo em 15 dias.");
assert.equal(isExpiringWithinDays("2026-06-17", baseDay, 15), false, "Dia +16 não deve contar na janela de 15 dias.");
assert.equal(isExpiringWithinDays("2026-05-31", baseDay, 15), false, "Dia anterior já venceu.");
assert.equal(isOverdueSubscription({ status: "ativa", validade: "2026-05-31" }, baseDay), true);
assert.equal(isOverdueSubscription({ status: "atrasada", validade: "2026-06-10" }, baseDay), true);
assert.equal(isOverdueSubscription({ status: "ativa", validade: "2026-06-01" }, baseDay), false);

// Janelas de 7 e 30 dias inclusivas
const refNow = new Date("2026-07-15T15:00:00Z");
const range7 = editorialDateRange(7, refNow);
assert.deepEqual(range7, { start: "2026-07-09", end: "2026-07-15" });
assert.equal(diffCivilDays(range7.end, range7.start) + 1, 7);
const range30 = editorialDateRange(30, refNow);
assert.deepEqual(range30, { start: "2026-06-16", end: "2026-07-15" });
assert.equal(diffCivilDays(range30.end, range30.start) + 1, 30);

// 2. Gráfico da Visão geral: zero confirmado vs sem dados vs sessões diárias reais
const missingChart = audienceChart([
  { key: "2026-07-09", views: null, clicks: null, sessions: null },
  { key: "2026-07-10", views: null, clicks: null, sessions: null }
]);
assert.ok(missingChart.includes("Sem dados de audiência"), "Série com pontos nulos não deve renderizar gráfico zerado.");

const zeroChart = audienceChart([
  { key: "2026-07-09", views: 0, clicks: 0, sessions: 0 }
]);
assert.ok(zeroChart.includes("0 views") && zeroChart.includes("0 sessões com view no dia"), "Zero confirmado deve mostrar 0 explicitamente.");

const populatedChart = audienceChart([
  { key: "2026-07-09", views: 120, clicks: 8, sessions: 74 },
  { key: "2026-07-10", views: 95, clicks: 5, sessions: null }
]);
assert.ok(populatedChart.includes("74 sessões com view no dia"), "Sessões diárias numéricas devem aparecer no tooltip.");
assert.ok(populatedChart.includes("Sem dados de sessões no dia"), "Sessão nula em um dia deve mostrar 'Sem dados' em vez de 0.");

// 3. Telefones úteis: bloco Emergência antes dos destaques + mapeamento de ícones Ionicons com fallback
const sampleContacts = [
  ...Array.from({ length: 12 }, (_, idx) => ({
    id: `feat-${idx}`,
    name: `Destaque ${idx + 1}`,
    is_featured: true,
    is_emergency: false,
    sort_order: idx + 1
  })),
  { id: "em-2", name: "SAMU", is_featured: false, is_emergency: true, sort_order: 20 },
  { id: "em-1", name: "Polícia Militar", is_featured: false, is_emergency: true, sort_order: 10 },
  { id: "reg-1", name: "Prefeitura", is_featured: false, is_emergency: false, sort_order: 5 }
];
const grouped = partitionAndSortContacts(sampleContacts);
assert.deepEqual(grouped.emergency.map(c => c.id), ["em-1", "em-2"], "Contatos de emergência devem ficar no bloco Emergência na ordem cadastrada.");
assert.equal(grouped.regular.length, 13);
assert.equal(grouped.regular[0].id, "feat-0", "Destaques devem continuar antes dos demais regulares.");
assert.equal(grouped.regular.at(-1).id, "reg-1");

for (const iconName of ["alert-circle-outline", "medkit-outline", "people-outline", "call-outline"]) {
  const resolved = resolveUsefulCategoryIcon(iconName);
  assert.ok(resolved.svg.includes("<svg"), `${iconName} deve renderizar SVG.`);
  assert.equal(resolved.isFallback, false, `${iconName} deve ter mapeamento explícito.`);
  assert.ok(resolved.label.length > 0, `${iconName} deve ter rótulo acessível.`);
}
const fallbackIcon = resolveUsefulCategoryIcon("icone-desconhecido-xyz");
assert.ok(fallbackIcon.svg.includes("<svg"), "Ícone desconhecido deve usar fallback SVG.");
assert.equal(fallbackIcon.isFallback, true);
assert.ok(fallbackIcon.label.length > 0);

// 4. Contratos de interface da Fase 1
const adminJs = read("admin/admin.js");
assert.ok(!adminJs.includes("new Date(p.validade).toLocaleDateString"), "Vencimento na Visão geral não deve converter data civil via new Date().");
assert.ok(!adminJs.includes("Todos os serviços e portais operando normalmente"), "Status do cabeçalho não deve afirmar operação normal sem monitoramento.");
assert.ok(!adminJs.includes("'⚪'") && !adminJs.includes("'🟢'"), "Lista do Guia não deve usar círculos sem legenda no lugar de estado textual.");
assert.ok(adminJs.includes("Aprovação e moderação") && adminJs.includes("Revisão de cadastros públicos") && adminJs.includes("Vencimentos e cobrança"), "Central de Ação Imediata deve separar filas por natureza.");
assert.ok(adminJs.includes("Consulta parcial") && adminJs.includes("Publicadas no Guia") && adminJs.includes("aparelhos com push ativo"), "Visão geral deve tratar consulta parcial, publicar vs cadastrar e unidade de aparelhos.");

const vivaView = read("admin/viva-assinaturas-view.js");
assert.ok(vivaView.includes("Cadastros no Guia"), "Assinaturas Viva deve distinguir Cadastros no Guia de empresas publicadas.");

const cmsJs = read("admin/cms-v2.js");
const cmsCss = read("admin/cms-v2.css");
const polishJs = read("admin/news-editor-polish.js");
assert.ok(!cmsJs.includes("<h1>") && !polishJs.includes("<h1>"), "Prévias do editor não devem introduzir um segundo H1 na tela.");
assert.ok(cmsCss.includes(".status-pill.editorial.is-aprovado") && cmsCss.includes(".status-pill.editorial.is-ajustes_solicitados"), "Aprovado e Ajustes solicitados devem ter estilos semânticos distintos.");

const phonesJs = read("admin/telefones-uteis.js");
assert.ok(!phonesJs.includes("<h2>Telefones úteis</h2>"), "Telefones úteis não deve duplicar o título do cabeçalho.");
assert.ok(phonesJs.includes("Emergência") && phonesJs.includes("Demais contatos"), "Telefones úteis deve separar bloco Emergência antes dos demais contatos.");

console.log("Fase 1 validada: datas civis/fuso, sessões diárias, filas separadas, Telefones úteis, Guia e padronização OK.");
