import { fetchPublicRows } from "./publicDataService.js";

export async function currentGuideRecognitions() {
  const rows = await fetchPublicRows("rpc/melhores_listar_resultados_publicos", {
    p_somente_vencedores: true,
    select: "id,edicao_id,categoria_id,indicado_id,vencedor,publicado,melhores_indicados,melhores_categorias,melhores_edicoes"
  });
  const validWinners = rows.filter(row => row.vencedor === true && row.publicado === true && Number(row.melhores_edicoes?.ano) > 0);
  if (!validWinners.length) return new Map();

  // Usa sempre o ano da última edição com vencedores publicados, evitando apagão na virada do ano civil (ex.: 01/01/2027).
  const latestYear = Math.max(...validWinners.map(row => Number(row.melhores_edicoes.ano)));
  const latestYearStr = String(latestYear);

  const missing = validWinners.filter(row => !row.melhores_indicados?.guia_comercial_id);
  // The campaign can carry a manually assigned guide ID missing from the nominee.
  // It may complete a public result, but can never introduce a result of its own.
  const links = missing.length ? await fetchPublicRows("app_melhores_vencedores", {
    select: "resultado_id,indicado_id,categoria_id,guia_comercial_id,app_melhores_campanhas!inner(edicao_id)",
    resultado_id: `in.(${missing.map(row => row.id).join(",")})`,
    guia_comercial_id: "not.is.null",
    status: "eq.ativo"
  }).catch(() => []) : [];

  const historyByGuide = new Map();
  for (const row of validWinners) {
    const ids = row.melhores_indicados?.guia_comercial_id ? [row.melhores_indicados.guia_comercial_id] :
      links.filter(link => link.resultado_id === row.id && link.indicado_id === row.indicado_id &&
        link.categoria_id === row.categoria_id && link.app_melhores_campanhas?.edicao_id === row.edicao_id)
        .map(link => link.guia_comercial_id);
    const category = row.melhores_categorias?.nome;
    if (!category || !ids.length || new Set(ids).size !== 1) continue;
    const guideId = ids[0];
    const rowYear = Number(row.melhores_edicoes.ano);
    if (!historyByGuide.has(guideId)) historyByGuide.set(guideId, []);
    historyByGuide.get(guideId).push({
      year: rowYear,
      category,
      indicadoId: row.indicado_id,
      indicadoNome: row.melhores_indicados?.nome || ""
    });
  }

  const byGuide = new Map();
  for (const [guideId, wins] of historyByGuide.entries()) {
    const currentWins = wins.filter(win => win.year === latestYear);
    if (!currentWins.length) continue;
    const categories = [];
    for (const win of currentWins) {
      if (!categories.includes(win.category)) categories.push(win.category);
    }
    const years = [...new Set(wins.map(win => win.year))].sort((a, b) => a - b).map(String);
    byGuide.set(guideId, {
      year: latestYearStr,
      categories,
      years,
      totalEditions: years.length
    });
  }
  return byGuide;
}
