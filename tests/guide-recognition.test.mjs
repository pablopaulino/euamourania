import assert from "node:assert/strict";
import { test } from "node:test";
import { currentGuideRecognitions, currentTourismRecognitions } from "../assets/js/services/guideRecognition.js";

test("O guia reconhece a última edição publicada vigente, evita apagão na virada do ano e detecta bicampeões", async t => {
  const year = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(new Date()));
  const result = (id, guide, changes = {}) => ({
    id, edicao_id: "edition", indicado_id: "nominee-" + id, categoria_id: "category-" + id,
    publicado: true, vencedor: true, melhores_edicoes: { ano: year },
    melhores_categorias: { nome: "Categoria " + id },
    melhores_indicados: { nome: "Mesmo nome", guia_comercial_id: guide },
    ...changes
  });
  const snapshot = (id, guide) => ({
    resultado_id: id, indicado_id: "nominee-" + id, categoria_id: "category-" + id,
    guia_comercial_id: guide, app_melhores_campanhas: { edicao_id: "edition" }
  });
  let rows = [];
  let snapshotCalls = 0;
  t.mock.method(globalThis, "fetch", async url => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/rpc/melhores_listar_resultados_publicos")) {
      assert.equal(searchParams.get("p_somente_vencedores"), "true");
      assert.equal(searchParams.get("melhores_edicoes->>ano"), null);
      return Response.json(rows);
    }
    assert.ok(pathname.endsWith("/app_melhores_vencedores"));
    assert.equal(searchParams.get("resultado_id"), "in.(3,4,5,6)");
    snapshotCalls++;
    return Response.json([
      snapshot(3, "b"), snapshot(3, "b"), snapshot(4, "c"), snapshot(4, "d"),
      { ...snapshot(5, "e"), indicado_id: "outro" },
      snapshot(8, "pendente"), snapshot(9, "apenas-campanha")
    ]);
  });
  assert.equal((await currentGuideRecognitions()).size, 0);
  assert.equal(snapshotCalls, 0);

  // Virada de ano (ex.: 01/01/2027 quando só 2026 foi publicada): mantém 2026 vigente.
  rows = [result(11, "virada", { melhores_edicoes: { ano: year - 1 } })];
  assert.deepEqual([...await currentGuideRecognitions()], [
    ["virada", { year: String(year - 1), categories: ["Categoria 11"], years: [String(year - 1)], totalEditions: 1 }]
  ]);

  // Nova edição publicada: destaca edição vigente, acumula anos de bicampeão e ignora quem só venceu na anterior.
  rows = [
    result(1, "a"), result(2, "a"), result(12, "a", { melhores_edicoes: { ano: year - 1 }, melhores_categorias: { nome: "Categoria 1" } }),
    result(3, null), result(4, null), result(5, null), result(6, null),
    result(7, "anterior", { melhores_edicoes: { ano: year - 1 } }),
    result(8, "pendente", { publicado: false }), result(10, "segundo", { vencedor: false })
  ];
  assert.deepEqual([...await currentGuideRecognitions()], [
    ["a", { year: String(year), categories: ["Categoria 1", "Categoria 2"], years: [String(year - 1), String(year)], totalEditions: 2 }],
    ["b", { year: String(year), categories: ["Categoria 3"], years: [String(year)], totalEditions: 1 }]
  ]);
  assert.equal(snapshotCalls, 1);
});

test("O turismo reconhece a última edição publicada vigente via turismo_id ou turismo.id e detecta bicampeões", async t => {
  const rows = [
    {
      id: "r1", edicao_id: "ed-2027", indicado_id: "ind-1", categoria_id: "cat-1",
      publicado: true, vencedor: true, melhores_edicoes: { ano: 2027 },
      melhores_categorias: { nome: "Ponto Turístico" },
      melhores_indicados: { nome: "Igreja Matriz", turismo_id: "tour-a" }
    },
    {
      id: "r2", edicao_id: "ed-2026", indicado_id: "ind-old", categoria_id: "cat-old",
      publicado: true, vencedor: true, melhores_edicoes: { ano: 2026 },
      melhores_categorias: { nome: "Ponto Turístico" },
      melhores_indicados: { nome: "Igreja Matriz", turismo: { id: "tour-a" } }
    },
    {
      id: "r3", edicao_id: "ed-2026", indicado_id: "ind-prev", categoria_id: "cat-old",
      publicado: true, vencedor: true, melhores_edicoes: { ano: 2026 },
      melhores_categorias: { nome: "Lazer" },
      melhores_indicados: { nome: "Parque Antigo", turismo_id: "tour-b" }
    }
  ];
  t.mock.method(globalThis, "fetch", async () => Response.json(rows));
  assert.deepEqual([...await currentTourismRecognitions()], [
    ["tour-a", { year: "2027", categories: ["Ponto Turístico"], years: ["2026", "2027"], totalEditions: 2 }]
  ]);
});
