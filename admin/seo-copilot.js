import { getSupabase } from "../assets/js/services/supabaseClient.js";

const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));

const norm = (value = "") => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/\s+/g, " ")
  .trim();

const GUIDE_SCHEMA_RULES = [
  [/\b(farmacia|drogaria|manipulacao)\b/, "Pharmacy"],
  [/\b(padaria|panificadora|confeitaria|doceria|bolos?)\b/, "Bakery"],
  [/\b(sorvete|sorveteria|acai|gelato)\b/, "IceCreamShop"],
  [/\b(cafe|cafeteria)\b/, "CafeOrCoffeeShop"],
  [/\b(barbearia|salao|cabeleireir|estetica|manicure|sobrancelha|beleza)\b/, "HairSalon"],
  [/\b(supermercado|mercado|mercearia|acougue|hortifruti|sacolao|casa de carnes)\b/, "GroceryStore"],
  [/\b(pizzaria|hamburgueria|burger|lanchonete|lanches|restaurante|churrascaria|marmitaria|espetinho|pastelaria|sushi|comida)\b/, "Restaurant"],
  [/\b(bar|pub|conveniencia|adega|bebidas|distribuidora)\b/, "BarOrPub"],
  [/\b(academia|pilates|crossfit|fitness|musculacao|personal)\b/, "HealthClub"],
  [/\b(veterinari|clinica veterinaria)\b/, "VeterinaryCare"],
  [/\b(pet ?shop|pet|banho e tosa|racao)\b/, "PetStore"],
  [/\b(dentista|odonto|odontologia)\b/, "Dentist"],
  [/\b(clinica|medico|medica|fisioterapia|psicolog|nutricion|laboratorio|saude|otica)\b/, "MedicalBusiness"],
  [/\b(hotel|pousada|hospedagem|chacara|rancho)\b/, "LodgingBusiness"],
  [/\b(oficina|mecanica|auto ?eletrica|funilaria|borracharia|lava ?jato|auto ?pecas|pneus)\b/, "AutoRepair"],
  [/\b(materiais? para construcao|material de construcao|construcao|ferragens|tintas|madeireira|eletrica|hidraulica)\b/, "HardwareStore"],
  [/\b(imobiliaria|corretor de imoveis)\b/, "RealEstateAgent"],
  [/\b(advocacia|advogado|contabilidade|contador|despachante|seguros|consultoria)\b/, "ProfessionalService"],
  [/\b(escola|curso|idiomas|auto ?escola)\b/, "EducationalOrganization"],
  [/\b(roupas|moda|calcados|loja|presentes|papelaria|informatica|celular|eletronicos|moveis|floricultura|joalheria|relojoaria|magazine)\b/, "Store"]
];

export function detectGuideSchema(item = {}) {
  const text = norm([item.nome, item.seo_titulo, item.descricao, item.categoria_nome].filter(Boolean).join(" "));
  for (const [pattern, type] of GUIDE_SCHEMA_RULES) {
    if (pattern.test(text)) return type;
  }
  const cat = norm(item.categoria_nome || "");
  if (cat.includes("alimentacao")) return "FoodEstablishment";
  if (cat.includes("hospedagem")) return "LodgingBusiness";
  if (cat.includes("saude") || cat.includes("beleza")) return "HealthAndBeautyBusiness";
  if (cat.includes("comercio")) return "Store";
  return "LocalBusiness";
}

export async function requestSeoAssist(payload) {
  const { data: { session } } = await getSupabase().auth.getSession();
  if (!session?.access_token) {
    throw new Error("Sua sessão expirou. Faça login novamente no painel.");
  }
  const response = await fetch("/api/seo-assist", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`
    },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Não foi possível gerar sugestões de SEO agora.");
  }
  return data;
}

export function setFormFieldValue(form, name, value) {
  const input = form?.elements?.[name];
  if (!input || value == null) return false;
  input.value = String(value).trim();
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

export function mountGuideSeoCopilot(form) {
  if (!form || form.dataset.guideSeoMounted) return;
  form.dataset.guideSeoMounted = "1";

  const footer = form.querySelector("footer.form-actions");
  const section = document.createElement("section");
  section.className = "panel admin-form-section seo-copilot-section";
  section.innerHTML = `
    <header class="admin-form-section-head">
      <span>★</span>
      <div>
        <h3>SEO Local &amp; Copiloto com IA (Padrão Google)</h3>
        <p>Revise o checklist local e gere sugestões de título, descrição e texto baseadas apenas nos dados reais da empresa.</p>
      </div>
    </header>
    <div class="seo-copilot-body">
      <div class="seo-copilot-bar">
        <div class="seo-copilot-badges">
          <strong data-guide-seo-score>SEO Local: —</strong>
          <small data-guide-seo-schema>Schema: LocalBusiness</small>
        </div>
        <button type="button" class="admin-button" data-guide-seo-run>✨ Sugerir SEO Local com IA</button>
      </div>
      <ul class="seo-copilot-checks" data-guide-seo-checks></ul>
      <p class="seo-copilot-status" role="status" aria-live="polite" data-guide-seo-status></p>
      <div class="seo-copilot-result" data-guide-seo-result hidden></div>
    </div>
  `;
  if (footer) footer.before(section);
  else form.append(section);

  const scoreEl = section.querySelector("[data-guide-seo-score]");
  const schemaEl = section.querySelector("[data-guide-seo-schema]");
  const checksEl = section.querySelector("[data-guide-seo-checks]");
  const statusEl = section.querySelector("[data-guide-seo-status]");
  const resultEl = section.querySelector("[data-guide-seo-result]");
  const runBtn = section.querySelector("[data-guide-seo-run]");

  const readState = () => {
    const nomeRaw = form.elements?.nome?.value || "";
    const catSelect = form.elements?.categoria_id;
    const categoriaNome = form.elements?.categoria_nome?.value?.trim()
      || catSelect?.selectedOptions?.[0]?.textContent?.trim()
      || "";
    return {
      nomeRaw,
      nome: nomeRaw.trim(),
      categoria_nome: categoriaNome === "Selecione uma categoria" ? "" : categoriaNome,
      descricao: form.elements?.descricao?.value?.trim() || "",
      endereco: form.elements?.endereco?.value?.trim() || "",
      horario: form.elements?.horario?.value?.trim() || "",
      whatsapp: form.elements?.whatsapp?.value?.trim() || "",
      telefone: form.elements?.telefone?.value?.trim() || "",
      imagem_url: form.elements?.imagem_url?.value?.trim() || "",
      instagram: form.elements?.instagram?.value?.trim() || "",
      site: form.elements?.site?.value?.trim() || "",
      seo_titulo: form.elements?.seo_titulo?.value?.trim() || "",
      seo_descricao: form.elements?.seo_descricao?.value?.trim() || ""
    };
  };

  const refreshChecks = () => {
    const s = readState();
    const schema = detectGuideSchema(s);
    const items = [
      ["Nome sem espaços extras", Boolean(s.nome) && s.nome === s.nomeRaw, s.nome !== s.nomeRaw ? "Remova espaços no início/fim." : ""],
      ["Categoria definida", Boolean(s.categoria_nome), s.categoria_nome || "Sem categoria"],
      ["Título SEO local (35–60 chars)", s.seo_titulo.length >= 35 && s.seo_titulo.length <= 62, `${s.seo_titulo.length} chars${s.seo_titulo && !norm(s.seo_titulo).includes("urania") ? " · inclua Urânia - SP" : ""}`],
      ["Descrição SEO (115–160 chars)", s.seo_descricao.length >= 115 && s.seo_descricao.length <= 160, `${s.seo_descricao.length}/160 chars`],
      ["Descrição rica (≥ 140 chars)", s.descricao.length >= 140, `${s.descricao.length} chars`],
      ["Endereço + contato (NAP)", Boolean(s.endereco && (s.whatsapp || s.telefone)), !s.endereco ? "Falta endereço" : !(s.whatsapp || s.telefone) ? "Falta telefone/WhatsApp" : "Completo"],
      ["Foto principal preenchida", Boolean(s.imagem_url), s.imagem_url ? "OK" : "Ajuda CTR no Google e Guia"]
    ];
    const okCount = items.filter(([, ok]) => ok).length;
    const pct = Math.round((okCount / items.length) * 100);
    scoreEl.textContent = `SEO Local: ${pct}% (${okCount}/${items.length})`;
    scoreEl.dataset.level = pct >= 85 ? "ok" : pct >= 55 ? "mid" : "low";
    schemaEl.textContent = `Schema.org automático: ${schema}`;
    checksEl.innerHTML = items.map(([label, ok, detail]) =>
      `<li class="${ok ? "ok" : "warn"}"><span>${ok ? "✓" : "!"}</span><strong>${esc(label)}</strong>${detail ? `<small>${esc(detail)}</small>` : ""}</li>`
    ).join("");
  };

  let lastSuggestion = null;
  runBtn.addEventListener("click", async () => {
    const s = readState();
    runBtn.disabled = true;
    runBtn.textContent = "Analisando cadastro…";
    statusEl.textContent = "";
    try {
      const data = await requestSeoAssist({ tipo: "guia", ...s });
      lastSuggestion = data;
      resultEl.hidden = false;
      resultEl.innerHTML = `
        <div class="seo-copilot-preview">
          <p class="seo-copilot-origin">Origem: <strong>${data.origem === "gemini" ? `IA Gemini (${esc(data.modelo || "padrão")})` : "Análise editorial automática"}</strong> · Schema: <strong>${esc(data.schema_type || detectGuideSchema(s))}</strong></p>
          <dl>
            <div><dt>Título SEO sugerido (${(data.seo_titulo || "").length} chars)</dt><dd>${esc(data.seo_titulo || "")}</dd></div>
            <div><dt>Descrição SEO sugerida (${(data.seo_descricao || "").length} chars)</dt><dd>${esc(data.seo_descricao || "")}</dd></div>
            <div><dt>Descrição completa sugerida (${(data.descricao_sugerida || "").length} chars)</dt><dd>${esc(data.descricao_sugerida || "")}</dd></div>
          </dl>
          ${Array.isArray(data.alertas) && data.alertas.length ? `<ul class="seo-copilot-alerts">${data.alertas.map(a => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
          <div class="seo-copilot-actions">
            <button type="button" class="admin-button" data-apply-guide-seo="meta">Aplicar Título + Descrição SEO</button>
            <button type="button" class="admin-button secondary" data-apply-guide-seo="all">Aplicar também na Descrição</button>
          </div>
          <small>Revise sempre antes de clicar em Salvar.</small>
        </div>
      `;
      statusEl.textContent = "Sugestões prontas para revisão humana.";
    } catch (error) {
      statusEl.textContent = error.message || "Falha ao consultar o assistente.";
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = "✨ Sugerir SEO Local com IA";
    }
  });

  resultEl.addEventListener("click", event => {
    const btn = event.target.closest("[data-apply-guide-seo]");
    if (!btn || !lastSuggestion) return;
    const mode = btn.dataset.applyGuideSeo;
    if (form.elements?.nome) setFormFieldValue(form, "nome", form.elements.nome.value.trim());
    if (lastSuggestion.seo_titulo) setFormFieldValue(form, "seo_titulo", lastSuggestion.seo_titulo);
    if (lastSuggestion.seo_descricao) setFormFieldValue(form, "seo_descricao", lastSuggestion.seo_descricao);
    if (mode === "all" && lastSuggestion.descricao_sugerida) {
      setFormFieldValue(form, "descricao", lastSuggestion.descricao_sugerida);
    }
    statusEl.textContent = mode === "all"
      ? "Campos de SEO e descrição preenchidos. Revise o texto e clique em Salvar."
      : "Título SEO e Descrição SEO aplicados. Revise e clique em Salvar.";
    refreshChecks();
  });

  form.addEventListener("input", refreshChecks);
  form.addEventListener("change", refreshChecks);
  refreshChecks();
}

export function mountTourismSeoCopilot(form) {
  if (!form || form.dataset.tourismSeoMounted) return;
  form.dataset.tourismSeoMounted = "1";

  const footer = form.querySelector("footer.form-actions");
  const section = document.createElement("section");
  section.className = "panel admin-form-section seo-copilot-section";
  section.innerHTML = `
    <header class="admin-form-section-head">
      <span>★</span>
      <div>
        <h3>SEO de Turismo &amp; Copiloto com IA (Padrão Google)</h3>
        <p>Fortaleça a descoberta regional dos atrativos de Urânia - SP com descrição rica, localização e metadados sem corte.</p>
      </div>
    </header>
    <div class="seo-copilot-body">
      <div class="seo-copilot-bar">
        <div class="seo-copilot-badges">
          <strong data-tourism-seo-score>SEO Turismo: —</strong>
          <small>Schema.org automático: TouristAttraction</small>
        </div>
        <button type="button" class="admin-button" data-tourism-seo-run>✨ Sugerir SEO de Turismo com IA</button>
      </div>
      <ul class="seo-copilot-checks" data-tourism-seo-checks></ul>
      <p class="seo-copilot-status" role="status" aria-live="polite" data-tourism-seo-status></p>
      <div class="seo-copilot-result" data-tourism-seo-result hidden></div>
    </div>
  `;
  if (footer) footer.before(section);
  else form.append(section);

  const scoreEl = section.querySelector("[data-tourism-seo-score]");
  const checksEl = section.querySelector("[data-tourism-seo-checks]");
  const statusEl = section.querySelector("[data-tourism-seo-status]");
  const resultEl = section.querySelector("[data-tourism-seo-result]");
  const runBtn = section.querySelector("[data-tourism-seo-run]");

  const readState = () => {
    const catSelect = form.elements?.cms_categoria_id || form.elements?.categoria_id;
    const categoriaNome = form.elements?.categoria_nome?.value?.trim()
      || catSelect?.selectedOptions?.[0]?.textContent?.trim()
      || "";
    const editorHtml = document.querySelector("#editor .ql-editor")?.innerHTML || form.elements?.conteudo_html?.value || "";
    return {
      nomeRaw: form.elements?.nome?.value || "",
      nome: (form.elements?.nome?.value || "").trim(),
      categoria_nome: categoriaNome === "Selecione uma categoria" ? "" : categoriaNome,
      descricao: form.elements?.descricao?.value?.trim() || "",
      conteudo_html: editorHtml,
      endereco: form.elements?.endereco?.value?.trim() || "",
      horario: form.elements?.horario?.value?.trim() || "",
      mapa_url: form.elements?.mapa_url?.value?.trim() || "",
      latitude: form.elements?.latitude?.value?.trim() || "",
      longitude: form.elements?.longitude?.value?.trim() || "",
      imagem_url: form.elements?.imagem_url?.value?.trim() || "",
      seo_titulo: form.elements?.seo_titulo?.value?.trim() || "",
      seo_descricao: form.elements?.seo_descricao?.value?.trim() || ""
    };
  };

  const refreshChecks = () => {
    const s = readState();
    const hasLoc = Boolean(s.endereco || s.mapa_url || (s.latitude && s.longitude));
    const items = [
      ["Nome do atrativo limpo", Boolean(s.nome) && s.nome === s.nomeRaw, s.nome !== s.nomeRaw ? "Remova espaços extras." : ""],
      ["Descrição rica (≥ 140 chars)", s.descricao.length >= 140, `${s.descricao.length} chars (ideal ≥ 140 para SEO regional)`],
      ["Título SEO (35–60 chars)", s.seo_titulo.length >= 35 && s.seo_titulo.length <= 62, `${s.seo_titulo.length} chars${s.seo_titulo && !norm(s.seo_titulo).includes("urania") ? " · inclua Urânia - SP" : ""}`],
      ["Descrição SEO (115–160 chars)", s.seo_descricao.length >= 115 && s.seo_descricao.length <= 160, `${s.seo_descricao.length}/160 chars`],
      ["Localização / rota definida", hasLoc, hasLoc ? "OK" : "Preencha endereço, mapa ou latitude/longitude"],
      ["Horário de visitação", Boolean(s.horario), s.horario ? "OK" : "Informe dias/horários de visitação"],
      ["Foto principal preenchida", Boolean(s.imagem_url), s.imagem_url ? "OK" : "Essencial para Google Imagens e Discover"]
    ];
    const okCount = items.filter(([, ok]) => ok).length;
    const pct = Math.round((okCount / items.length) * 100);
    scoreEl.textContent = `SEO Turismo: ${pct}% (${okCount}/${items.length})`;
    scoreEl.dataset.level = pct >= 85 ? "ok" : pct >= 55 ? "mid" : "low";
    checksEl.innerHTML = items.map(([label, ok, detail]) =>
      `<li class="${ok ? "ok" : "warn"}"><span>${ok ? "✓" : "!"}</span><strong>${esc(label)}</strong>${detail ? `<small>${esc(detail)}</small>` : ""}</li>`
    ).join("");
  };

  let lastSuggestion = null;
  runBtn.addEventListener("click", async () => {
    const s = readState();
    runBtn.disabled = true;
    runBtn.textContent = "Analisando atrativo…";
    statusEl.textContent = "";
    try {
      const data = await requestSeoAssist({ tipo: "turismo", ...s });
      lastSuggestion = data;
      resultEl.hidden = false;
      resultEl.innerHTML = `
        <div class="seo-copilot-preview">
          <p class="seo-copilot-origin">Origem: <strong>${data.origem === "gemini" ? `IA Gemini (${esc(data.modelo || "padrão")})` : "Análise editorial automática"}</strong> · Schema: <strong>TouristAttraction</strong></p>
          <dl>
            <div><dt>Título SEO sugerido (${(data.seo_titulo || "").length} chars)</dt><dd>${esc(data.seo_titulo || "")}</dd></div>
            <div><dt>Descrição SEO sugerida (${(data.seo_descricao || "").length} chars)</dt><dd>${esc(data.seo_descricao || "")}</dd></div>
            <div><dt>Descrição completa sugerida (${(data.descricao_sugerida || "").length} chars)</dt><dd>${esc(data.descricao_sugerida || "")}</dd></div>
          </dl>
          ${Array.isArray(data.alertas) && data.alertas.length ? `<ul class="seo-copilot-alerts">${data.alertas.map(a => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
          <div class="seo-copilot-actions">
            <button type="button" class="admin-button" data-apply-tourism-seo="meta">Aplicar Título + Descrição SEO</button>
            <button type="button" class="admin-button secondary" data-apply-tourism-seo="all">Aplicar também na Descrição</button>
          </div>
          <small>Revise sempre antes de clicar em Salvar.</small>
        </div>
      `;
      statusEl.textContent = "Sugestões prontas para revisão humana.";
    } catch (error) {
      statusEl.textContent = error.message || "Falha ao consultar o assistente.";
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = "✨ Sugerir SEO de Turismo com IA";
    }
  });

  resultEl.addEventListener("click", event => {
    const btn = event.target.closest("[data-apply-tourism-seo]");
    if (!btn || !lastSuggestion) return;
    const mode = btn.dataset.applyTourismSeo;
    if (form.elements?.nome) setFormFieldValue(form, "nome", form.elements.nome.value.trim());
    if (lastSuggestion.seo_titulo) setFormFieldValue(form, "seo_titulo", lastSuggestion.seo_titulo);
    if (lastSuggestion.seo_descricao) setFormFieldValue(form, "seo_descricao", lastSuggestion.seo_descricao);
    if (mode === "all" && lastSuggestion.descricao_sugerida) {
      setFormFieldValue(form, "descricao", lastSuggestion.descricao_sugerida);
    }
    statusEl.textContent = mode === "all"
      ? "Campos de SEO e descrição do atrativo preenchidos. Revise e clique em Salvar."
      : "Título SEO e Descrição SEO aplicados. Revise e clique em Salvar.";
    refreshChecks();
  });

  form.addEventListener("input", refreshChecks);
  form.addEventListener("change", refreshChecks);
  refreshChecks();
}
