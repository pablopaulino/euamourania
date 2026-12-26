const FIELD_LABELS = {
  nome: "Nome da empresa",
  descricao: "Descrição",
  imagem_url: "Foto principal",
  galeria_urls: "Galeria de fotos do app",
  whatsapp: "WhatsApp",
  telefone: "Telefone",
  instagram: "Instagram",
  facebook: "Facebook",
  site: "Site",
  endereco: "Endereço",
  horario: "Horário no site",
  opening_hours: "Horários no aplicativo",
  opening_hours_note: "Observação de horário",
  mapa_url: "Link do mapa"
};

const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));

const fmtDate = value => {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo"
    }).format(new Date(value));
  } catch {
    return String(value);
  }
};

const formatField = field => FIELD_LABELS[field] || String(field || "").replaceAll("_", " ");

let controller = null;

export async function mount(container, { db, setTitle } = {}) {
  controller?.abort();
  controller = new AbortController();
  setTitle?.("Histórico de parceiros", "Acompanhe as atualizações feitas pelas empresas no Painel do Parceiro.");

  const filterGuiaId = new URLSearchParams(location.search).get("guia_id") || "";
  container.innerHTML = '<section class="panel admin-list-panel"><div class="loading" role="status">Carregando histórico de parceiros…</div></section>';

  let query = db
    .from("parceiro_alteracoes_log")
    .select("guia_id,campos_alterados,criado_em")
    .order("criado_em", { ascending: false })
    .limit(150);
  if (filterGuiaId) query = query.eq("guia_id", filterGuiaId);

  const { data: logs, error } = await query;
  if (error) throw error;
  const rows = logs || [];

  const guiaIds = [...new Set([...rows.map(item => item.guia_id), ...(filterGuiaId ? [filterGuiaId] : [])].filter(Boolean))];
  const companyById = new Map();
  if (guiaIds.length) {
    const { data: companies } = await db
      .from("guia_comercial")
      .select("id,nome,slug,categoria_nome")
      .in("id", guiaIds);
    (companies || []).forEach(company => companyById.set(company.id, company));
  }

  const filteredCompany = filterGuiaId ? companyById.get(filterGuiaId) : null;
  const filterTitle = filterGuiaId
    ? `Filtrando por: ${filteredCompany?.nome || "Empresa selecionada"}`
    : "";

  container.innerHTML = `
    <section class="admin-page admin-page-wide">
      <section class="panel admin-list-panel">
        <div class="admin-filterbar">
          <label class="admin-search-field">
            <span>Buscar</span>
            <input id="partner-log-search" type="search" autocomplete="off" placeholder="Empresa, categoria ou campo alterado…">
          </label>
          ${filterGuiaId ? `<a class="admin-button secondary" href="/admin/parceiros-log">Ver todas as empresas</a><a class="admin-button secondary" href="/admin/guia?editar=${encodeURIComponent(filterGuiaId)}">Voltar ao cadastro</a>` : ""}
          <span class="admin-filter-count" id="partner-log-count">${rows.length} alteração(ões)</span>
        </div>
        ${filterTitle ? `<p style="margin:0 0 .85rem;font-size:.86rem;color:var(--admin-text-secondary,#5b6b73);"><strong>${esc(filterTitle)}</strong></p>` : ""}
        ${rows.length ? `
          <div class="table-wrap admin-data-table-wrap">
            <table class="admin-table admin-data-table">
              <thead>
                <tr>
                  <th>Data e hora</th>
                  <th>Empresa</th>
                  <th>Campos atualizados pelo parceiro</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody id="partner-log-rows">
                ${rows.map(row => {
                  const company = companyById.get(row.guia_id);
                  const companyName = company?.nome || "Empresa removida ou não encontrada";
                  const subtitle = [company?.categoria_nome, company?.slug ? `/guia/${company.slug}` : ""].filter(Boolean).join(" · ");
                  const fields = Array.isArray(row.campos_alterados) ? row.campos_alterados : [];
                  const fieldLabels = fields.map(formatField);
                  const search = `${companyName} ${subtitle} ${fieldLabels.join(" ")} ${fields.join(" ")}`.toLocaleLowerCase("pt-BR");
                  return `
                    <tr data-log-row data-search="${esc(search)}">
                      <td>${esc(fmtDate(row.criado_em))}</td>
                      <td class="admin-title-cell">
                        <strong>${esc(companyName)}</strong>
                        ${subtitle ? `<small>${esc(subtitle)}</small>` : `<small>ID: ${esc(String(row.guia_id || "").slice(0, 8))}…</small>`}
                      </td>
                      <td>${fieldLabels.length ? fieldLabels.map(label => `<span class="status-pill ativo" style="margin:.1rem .25rem .1rem 0;display:inline-block;">${esc(label)}</span>`).join("") : "—"}</td>
                      <td>
                        <div class="admin-row-actions">
                          ${company ? `<a class="admin-button secondary" href="/admin/guia?editar=${encodeURIComponent(company.id)}">Abrir cadastro</a>` : ""}
                          ${company?.slug ? `<a class="admin-button secondary" href="/guia/${encodeURIComponent(company.slug)}" target="_blank" rel="noopener">Ver no site ↗</a>` : ""}
                        </div>
                      </td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
          <div class="admin-empty-state compact" id="partner-log-empty" hidden>
            <strong>Nenhuma alteração encontrada para esta busca.</strong>
          </div>
        ` : `
          <div class="admin-empty-state">
            <strong>Nenhuma alteração registrada.</strong>
            <span>Quando um parceiro editar horários, fotos, descrição ou contatos no Painel do Parceiro, o histórico aparecerá aqui com o nome da empresa.</span>
          </div>
        `}
      </section>
    </section>
  `;

  const searchInput = container.querySelector("#partner-log-search");
  const countEl = container.querySelector("#partner-log-count");
  const emptyEl = container.querySelector("#partner-log-empty");
  const trList = [...container.querySelectorAll("[data-log-row]")];
  searchInput?.addEventListener("input", () => {
    const q = searchInput.value.trim().toLocaleLowerCase("pt-BR");
    let visible = 0;
    for (const tr of trList) {
      tr.hidden = Boolean(q && !tr.dataset.search.includes(q));
      if (!tr.hidden) visible += 1;
    }
    if (countEl) countEl.textContent = q ? `${visible} de ${trList.length} alteração(ões)` : `${trList.length} alteração(ões)`;
    if (emptyEl) emptyEl.hidden = visible !== 0;
  }, { signal: controller.signal });
}

export function unmount(container) {
  controller?.abort();
  controller = null;
  container?.replaceChildren();
}
