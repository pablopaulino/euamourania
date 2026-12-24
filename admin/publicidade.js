import { cachedSummary } from "./data-cache.js";
import { exigirAdministrador, sair, temPermissao } from "./auth.js";
import { listarCampanhas, buscarCampanha, salvarCampanha, excluirCampanha, uploadMidia, obterResumoPublicidade, obterMetricasDiarias } from "../assets/js/services/publicidadeService.js";
import { PLANOS_COMERCIAIS, aprovarSolicitacaoComercial, atualizarStatusAssinatura, garantirEntregasDoMes, listarAssinaturasComerciais, listarSolicitacoesComerciais, marcarPagamentoAssinatura, normalizarPlanoComercial, planoComercial, registrarUsoEntrega, salvarAssinaturaComercial, obterResumoAssinaturasComerciais } from "../assets/js/services/commercialSubscriptionsService.js";
import { openLibraryPicker, processAndUpload } from "./media-upload.js";

let root = document;
let mountedContainer = null;
let moduleContext = {};
let cleanupHandlers = [];
let mounted = false;
let runId = 0;
let lastList = { tab:"dashboard", page:1, search:"", status:"", type:"" };
const $ = s => root.querySelector(s);
const $$ = s => Array.from(root.querySelectorAll(s));
const state = { page: 1, perPage: 10, total: 0, timer: null, toastTimers: [], summaries: new Map(), currentConfig: {}, subscriptions: [], requests: [] };
const formats = {
  automatico: ["Automático responsivo", "Adapta-se à posição escolhida"],
  super_banner: ["Super banner", "940 × 210 px · destaques amplos"],
  horizontal: ["Horizontal compacto", "760 × 86 px · final e faixas leves"],
  retangulo: ["Retângulo", "800 × 400 ou 728 × 300 px · entre conteúdos"],
  quadrado: ["Quadrado", "600 × 600 px · redes e mobile"],
  vertical: ["Vertical", "300 × 600 px · campanhas especiais"],
  nativo: ["Anúncio nativo", "Imagem, título, texto e botão"]
};
const mobileRecommendations = {
  automatico: "Mobile recomendado: 640 × 300 px. O sistema adapta conforme a posição.",
  super_banner: "Mobile recomendado: 640 × 300 px.",
  horizontal: "Mobile recomendado: 640 × 300 px para manter boa leitura.",
  retangulo: "Mobile recomendado: 720 × 400 px.",
  quadrado: "Mobile recomendado: 1080 × 1080 px.",
  vertical: "Mobile recomendado: 600 × 900 px.",
  nativo: "Mobile recomendado: 720 × 480 px; título e texto permanecem separados."
};
const formatSpecs = {
  automatico: {
    title: "Automático premium",
    desktop: "Desktop: 1600 × 600 px",
    mobile: "Celular: 1080 × 1080 px ou 1080 × 1350 px",
    tip: "Use quando quiser uma campanha flexível para vários pontos do site."
  },
  super_banner: {
    title: "Destaque amplo",
    desktop: "Desktop: 1600 × 520 px",
    mobile: "Celular: 1080 × 720 px",
    tip: "Ideal para campanhas bonitas entre seções, sem aparecer no topo."
  },
  horizontal: {
    title: "Faixa premium",
    desktop: "Desktop: 1440 × 420 px",
    mobile: "Celular: 1080 × 640 px",
    tip: "Use no final das páginas ou em chamadas compactas. Evite texto pequeno dentro da imagem."
  },
  retangulo: {
    title: "Card editorial",
    desktop: "Desktop: 1200 × 680 px",
    mobile: "Celular: 1080 × 720 px",
    tip: "Melhor opção para anúncios no meio de notícias, guia, turismo e eventos."
  },
  quadrado: {
    title: "Quadrado social",
    desktop: "Desktop/Celular: 1080 × 1080 px",
    mobile: "Celular: 1080 × 1080 px",
    tip: "Bom para logos, promoções simples e criativos vindos das redes sociais."
  },
  vertical: {
    title: "Vertical especial",
    desktop: "Desktop: 720 × 1200 px",
    mobile: "Celular: 900 × 1200 px",
    tip: "Use com cuidado, para campanhas visuais. Não recomendado para textos longos."
  },
  nativo: {
    title: "Anúncio nativo",
    desktop: "Desktop: imagem 1200 × 800 px + título e texto no painel",
    mobile: "Celular: 1080 × 720 px",
    tip: "Formato mais profissional: imagem, título, descrição e botão ficam separados."
  }
};
const positionRecommendations = {
  todas_paginas: "Nativo ou horizontal compacto",
  home_hero_conteudo: "Nativo ou super banner",
  home_entre_secoes: "Super banner ou nativo",
  home_rodape: "Horizontal 728 × 90",
  noticias_entre_listagem: "Nativo ou retângulo",
  noticia_meio: "Desativada — remaneje campanhas existentes",
  noticia_final: "Super banner ou nativo",
  guia_entre_estabelecimentos: "Nativo ou retângulo",
  guia_rodape: "Horizontal 728 × 90",
  turismo_entre_cartoes: "Nativo ou retângulo",
  turismo_rodape: "Horizontal 728 × 90",
  eventos_entre_eventos: "Nativo ou retângulo",
  eventos_rodape: "Horizontal 728 × 90"
};
const positionDescriptions = {
  todas_paginas: "Campanha global exibida no fluxo ou no final das páginas, nunca no topo.",
  home_hero_conteudo: "Logo depois da apresentação da cidade.",
  home_entre_secoes: "Integra a campanha ao fluxo de conteúdo da home.",
  home_rodape: "Última oportunidade antes do rodapé.",
  noticias_entre_listagem: "Entre os cards do feed de notícias.",
  noticia_final: "Depois da matéria e antes das recomendações.",
  guia_entre_estabelecimentos: "Entre os estabelecimentos cadastrados.",
  guia_rodape: "Depois do guia, antes do rodapé.",
  turismo_entre_cartoes: "Entre os cartões de turismo.",
  turismo_rodape: "Depois dos atrativos, antes do rodapé.",
  eventos_entre_eventos: "Entre os eventos da agenda.",
  eventos_rodape: "Depois da agenda, antes do rodapé."
};
const positions = {
  "Todas as páginas": [["todas_paginas","Exibir em todo o site"]],
  "Home": [["home_hero_conteudo","Depois da abertura"],["home_entre_secoes","Entre seções"],["home_rodape","Final da home"]],
  "Notícias": [["noticias_entre_listagem","Entre a listagem"],["noticia_final","Final da notícia"]],
  "Guia": [["guia_entre_estabelecimentos","Entre estabelecimentos"],["guia_rodape","Final do guia"]],
  "Turismo": [["turismo_entre_cartoes","Entre cartões"],["turismo_rodape","Final do turismo"]],
  "Eventos": [["eventos_entre_eventos","Entre eventos"],["eventos_rodape","Final dos eventos"]]
};

function escapeHtml(value="") { const el=document.createElement("div"); el.textContent=String(value); return el.innerHTML; }
function fmtNumber(value) { return new Intl.NumberFormat("pt-BR").format(Number(value)||0); }
function fmtDate(value) { return value ?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short"}).format(new Date(value)) : "Sem limite"; }
function fmtCurrency(value) { return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(value)||0); }
function fmtDateOnly(value) { return value ?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short"}).format(new Date(`${String(value).slice(0,10)}T12:00:00`)) : "—"; }
function inputDate(value) { if(!value) return ""; const d=new Date(value); d.setMinutes(d.getMinutes()-d.getTimezoneOffset()); return d.toISOString().slice(0,16); }
function inputDateOnly(value) { return value ? String(value).slice(0,10) : ""; }
function monthDeliveries(subscription) {
  const rows = [...(subscription.assinatura_entregas_mensais || [])].sort((a,b)=>String(b.competencia).localeCompare(String(a.competencia)));
  return rows[0] || null;
}
function planOptions(selected="presenca") {
  return Object.entries(PLANOS_COMERCIAIS).map(([key,plan])=>`<option value="${key}" ${normalizarPlanoComercial(selected)===key?"selected":""}>${escapeHtml(plan.nome)} · ${fmtCurrency(plan.valor)}</option>`).join("");
}
function addCleanup(handler) { cleanupHandlers.push(handler); }
function addListener(target, event, handler, options) {
  target?.addEventListener(event, handler, options);
  addCleanup(() => target?.removeEventListener(event, handler, options));
}
function toast(message, type="success") {
  if (typeof moduleContext.toast === "function") {
    moduleContext.toast(message, type);
    return;
  }
  const stack = document.getElementById("toasts");
  if (!stack) return;
  const el=document.createElement("div");
  el.className=`toast ${type}`;
  el.textContent=message;
  stack.append(el);
  const timer = setTimeout(()=>el.remove(),3800);
  state.toastTimers.push(timer);
}
function errorMessage(error) { return error?.message?.includes("campanhas_publicitarias") ?"A estrutura de Publicidade ainda não foi instalada no Supabase." : (error?.message || "Não foi possível concluir a operação."); }

function can(acao) {
  return temPermissao(moduleContext.access?.admin, "publicidade", acao);
}

function ensureModuleStyles() {
  [
    ["publicidade", "publicidade.css"],
    ["publicidade-v2", "publicidade-v2.css"]
  ].forEach(([key, href]) => {
    if (document.querySelector(`link[data-admin-module-style="${key}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.adminModuleStyle = key;
    document.head.append(link);
    addCleanup(() => link.remove());
  });
}

function renderShell(container) {
  container.classList.add("ads-main");
  container.innerHTML = `<div class="ads-content">
    <div class="ads-heading">
      <div><h2>Central de campanhas</h2><p>Gerencie anúncios, períodos, posições e resultados em um só lugar.</p></div>
    </div>
    <div class="admin-tabs ads-tabs" role="tablist">
      <button class="ads-tab active" data-tab="dashboard">Painel de métricas</button>
      <button class="ads-tab" data-tab="campaigns">Campanhas</button>
      <button class="ads-tab" data-tab="positions">Posições</button>
      <button class="ads-tab" data-tab="form" hidden>Editar campanha</button>
    </div>
    <section id="dashboard-view"><div class="admin-metrics ads-grid" id="metrics"><div class="metric-card"><span>Carregando</span><div class="skeleton"></div></div></div><div class="ads-dashboard-layout"><article class="admin-card"><h3>Desempenho nos últimos 30 dias</h3><div id="performance-chart" class="chart" aria-label="Gráfico de impressões e cliques"></div></article><article class="admin-card"><h3>Resumo das campanhas</h3><div id="campaign-summary"></div></article></div></section>
    <section id="campaigns-view" class="hidden"><article class="admin-card"><div class="ads-toolbar"><input id="campaign-search" type="search" placeholder="Pesquisar campanha ou empresa" aria-label="Pesquisar"><select id="status-filter" aria-label="Filtrar por status"><option value="">Todos os status</option><option value="rascunho">Rascunho</option><option value="ativo">Ativo</option><option value="pausado">Pausado</option><option value="encerrado">Encerrado</option></select><select id="type-filter" aria-label="Filtrar por tipo"><option value="">Todos os tipos</option><option value="banner">Banner</option><option value="popup">Pop-up</option><option value="video">Vídeo</option></select><button class="admin-button secondary" id="clear-filters">Limpar</button></div><div class="ads-table-wrap"><table class="admin-table ads-table"><thead><tr><th data-sort="nome">Campanha</th><th>Tipo</th><th>Status</th><th>Período</th><th>Impressões</th><th>Cliques</th><th>CTR</th><th>Ações</th></tr></thead><tbody id="campaign-table"><tr><td colspan="8"><div class="skeleton"></div><div class="skeleton"></div></td></tr></tbody></table></div><div class="ads-pagination"><span id="pagination-info"></span><div class="ads-pagination-buttons"><button id="prev-page">Anterior</button><button id="next-page">Próxima</button></div></div></article></section>
    <section id="form-view" class="ads-form"><form id="campaign-form"><input type="hidden" name="id"><article class="admin-card"><h3>Informações da campanha</h3><div class="ads-form-grid"><div class="ads-field"><label for="nome">Nome da campanha *</label><input id="nome" name="nome" required maxlength="120"></div><div class="ads-field"><label for="empresa_anunciante">Empresa anunciante *</label><input id="empresa_anunciante" name="empresa_anunciante" required maxlength="120"></div><div class="ads-field"><label for="tipo">Tipo do anúncio *</label><select id="tipo" name="tipo" required><option value="banner">Banner</option><option value="popup">Pop-up</option><option value="video">Vídeo</option></select></div><div class="ads-field"><label for="status">Status</label><select id="status" name="status"><option value="rascunho">Rascunho</option><option value="ativo">Ativo</option><option value="pausado">Pausado</option><option value="encerrado">Encerrado</option></select></div><div class="ads-field"><label for="logo_empresa_url">Logo da empresa</label><div class="upload-row"><input id="logo_empresa_url" name="logo_empresa_url" type="text" inputmode="url" placeholder="URL da logo ou assets/logo.jpg"><input id="logo-upload" type="file" accept="image/*" title="Enviar logo"></div><small class="upload-state" id="logo-state"></small></div><div class="ads-field"><label for="imagem_url">Imagem do anúncio</label><div class="upload-row"><input id="imagem_url" name="imagem_url" type="text" inputmode="url" placeholder="URL da imagem ou assets/imagem.jpg"><input id="image-upload" type="file" accept="image/*" title="Enviar imagem"></div><small class="upload-state" id="image-state"></small></div><div class="ads-field"><label for="video_url">Vídeo</label><div class="upload-row"><input id="video_url" name="video_url" type="text" inputmode="url" placeholder="YouTube ou URL do vídeo"><input id="video-upload" type="file" accept="video/mp4,video/webm" title="Enviar vídeo"></div><small class="upload-state" id="video-state"></small></div><div class="ads-field"><label for="link_destino">Link de destino</label><input id="link_destino" name="link_destino" type="text" inputmode="url" placeholder="https://..."></div><div class="ads-field"><label for="texto_botao">Texto do botão</label><input id="texto_botao" name="texto_botao" maxlength="40" placeholder="Saiba mais"></div><div class="ads-field"><label for="prioridade">Prioridade</label><input id="prioridade" name="prioridade" type="number" value="0" min="0" max="9999"><small>Campanhas com número maior aparecem primeiro.</small></div><label class="ads-checkbox"><input name="abrir_nova_aba" type="checkbox" checked> Abrir link em nova aba</label></div></article><article class="admin-card"><h3>Período e exibição</h3><div class="ads-form-grid"><div class="ads-field"><label for="data_inicio">Data de início</label><input id="data_inicio" name="data_inicio" type="datetime-local"></div><div class="ads-field"><label for="data_fim">Data de término</label><input id="data_fim" name="data_fim" type="datetime-local"></div><fieldset class="ads-group full"><legend>Locais de exibição</legend><div class="ads-positions" id="positions"></div></fieldset></div></article><article class="admin-card popup-options" id="popup-options"><h3>Comportamento do pop-up</h3><div class="ads-form-grid"><label class="ads-checkbox"><input name="popup_uma_vez" type="checkbox" checked> Mostrar somente uma vez por visitante</label><label class="ads-checkbox"><input name="popup_botao_fechar" type="checkbox" checked> Exibir botão para fechar</label><div class="ads-field"><label for="popup_reexibir">Mostrar novamente</label><select id="popup_reexibir" name="popup_reexibir"><option value="24h">Após 24 horas</option><option value="7d">Após 7 dias</option><option value="sempre">Sempre</option></select></div><div class="ads-field"><label for="popup_atraso_seg">Tempo para aparecer (segundos)</label><input id="popup_atraso_seg" name="popup_atraso_seg" type="number" value="3" min="0" max="300"></div></div></article><div class="form-actions"><button type="button" class="admin-button secondary" id="cancel-form">Cancelar</button><button type="submit" class="admin-button" id="save-campaign">Salvar campanha</button></div></form></section>
  </div>`;
}

function enhanceCommercialArea() {
  const heading = $(".ads-heading");
  if (heading && !$("#add-subscriber")) {
    heading.insertAdjacentHTML("beforeend", '<button class="admin-button secondary" id="add-subscriber">+ Assinante</button>');
  }
  const tabs = $(".ads-tabs");
  if (tabs && !tabs.querySelector('[data-tab="subscriptions"]')) {
    tabs.querySelector('[data-tab="form"]')?.insertAdjacentHTML("beforebegin", '<button class="ads-tab" data-tab="subscriptions">Assinantes</button><button class="ads-tab" data-tab="requests">Solicitações</button><button class="ads-tab" data-tab="subscription-form" hidden>Editar assinante</button>');
  }
  const campaigns = $("#campaigns-view");
  if (campaigns && !$("#subscriptions-view")) {
    campaigns.insertAdjacentHTML("afterend", `
      <section id="subscriptions-view" class="hidden">
        <article class="admin-card">
          <div class="commercial-section-head">
            <div><h3>Assinantes ativos</h3><p>Planos mensais, próximas cobranças e entregas do mês.</p></div>
            <button class="admin-button" id="add-subscriber-inline">Adicionar assinante</button>
          </div>
          <div id="subscriptions-list" class="subscription-list"><div class="skeleton"></div></div>
        </article>
      </section>
      <section id="requests-view" class="hidden">
        <article class="admin-card">
          <div class="commercial-section-head">
            <div><h3>Solicitações de /divulgue</h3><p>Aprove uma solicitação para transformá-la em assinatura permanente.</p></div>
          </div>
          <div id="requests-list" class="request-list"><div class="skeleton"></div></div>
        </article>
      </section>
      <section id="subscription-form-view" class="ads-form">
        <form id="subscription-form">
          <input type="hidden" name="id">
          <article class="admin-card">
            <h3>Assinatura comercial</h3>
            <div class="ads-form-grid">
              <div class="ads-field"><label for="sub_empresa_nome">Empresa *</label><input id="sub_empresa_nome" name="empresa_nome" required maxlength="140"></div>
              <div class="ads-field"><label for="sub_responsavel_nome">Responsável</label><input id="sub_responsavel_nome" name="responsavel_nome" maxlength="140"></div>
              <div class="ads-field"><label for="sub_plano">Plano</label><select id="sub_plano" name="plano">${planOptions()}</select></div>
              <div class="ads-field"><label for="sub_valor_mensal">Valor mensal</label><input id="sub_valor_mensal" name="valor_mensal" type="number" min="0" step="0.01" value="89"></div>
              <div class="ads-field"><label for="sub_status">Status</label><select id="sub_status" name="status"><option value="ativa">Ativa</option><option value="pendente">Pendente</option><option value="pausada">Pausada</option><option value="cancelada">Cancelada</option></select></div>
              <div class="ads-field"><label for="sub_data_inicio">Data de início</label><input id="sub_data_inicio" name="data_inicio" type="date"></div>
              <div class="ads-field"><label for="sub_proxima_cobranca">Próxima cobrança</label><input id="sub_proxima_cobranca" name="proxima_cobranca" type="date"></div>
              <div class="ads-field"><label for="sub_whatsapp">WhatsApp</label><input id="sub_whatsapp" name="whatsapp" inputmode="tel"></div>
              <div class="ads-field"><label for="sub_email">E-mail</label><input id="sub_email" name="email" type="email"></div>
              <div class="ads-field"><label for="sub_instagram">Instagram</label><input id="sub_instagram" name="instagram"></div>
              <div class="ads-field"><label for="sub_categoria">Categoria</label><input id="sub_categoria" name="categoria"></div>
              <div class="ads-field full"><label for="sub_observacoes">Observações</label><textarea id="sub_observacoes" name="observacoes" rows="3"></textarea></div>
            </div>
          </article>
          <div class="form-actions"><button type="button" class="admin-button secondary" id="cancel-subscription-form">Cancelar</button><button type="submit" class="admin-button" id="save-subscription">Salvar assinatura</button></div>
        </form>
      </section>`);
  }
}

function renderPositions() {
  $("#positions").innerHTML=`<div class="position-selection-head"><span id="position-selection-summary">Nenhuma posição selecionada</span><small>Você pode escolher vários locais.</small></div>${Object.entries(positions).map(([group,items])=>`<section class="position-group"><div class="position-group-title"><strong>${group}</strong><span>${items.length} ${items.length===1?"posição":"posições"}</span></div><div class="position-options">${items.map(([value,label])=>`<label class="position-option"><input type="checkbox" name="posicoes" value="${value}"><span class="position-check" aria-hidden="true">✓</span><span class="position-option-copy"><strong>${label}</strong><small>${positionDescriptions[value]||"Posição responsiva no portal."}</small><em>${positionRecommendations[value]||"Automático responsivo"}</em></span></label>`).join("")}</div></section>`).join("")}`;
  syncPositionCards();
}

function syncPositionCards() {
  const selected=$$('[name="posicoes"]:checked');
  $$(".position-option").forEach(card=>card.classList.toggle("selected",card.querySelector("input")?.checked));
  const summary=$("#position-selection-summary");
  if(summary)summary.textContent=selected.length?`${selected.length} ${selected.length===1?"posição selecionada":"posições selecionadas"}`:"Nenhuma posição selecionada";
}

function enhanceCreativeForm() {
  if(!document.querySelector('link[href*="publicidade-v2.css"]')){const link=document.createElement("link");link.rel="stylesheet";link.href="publicidade-v2.css";document.head.appendChild(link);addCleanup(()=>link.remove())}
  const imageField=$("#imagem_url")?.closest(".ads-field");
  if(!imageField||$("#formato"))return;
  imageField.insertAdjacentHTML("afterend",`<div class="ads-field"><label for="formato">Formato do anúncio</label><select id="formato" name="formato">${Object.entries(formats).map(([value,[label]])=>`<option value="${value}">${label}</option>`).join("")}</select><small id="format-help">Adapta-se à posição escolhida.</small></div><div class="ads-field format-size-guide" id="format-size-guide" aria-live="polite"></div><div class="ads-field"><label for="imagem_mobile_url">Imagem para celular</label><div class="upload-row"><input id="imagem_mobile_url" name="imagem_mobile_url" type="text" inputmode="url" placeholder="Opcional · URL da versão mobile"><input id="mobile-image-upload" type="file" accept="image/*" title="Enviar imagem mobile"></div><small class="upload-state" id="mobile-image-state">Se não houver versão mobile, a imagem principal será adaptada.</small></div><div class="ads-field"><label for="titulo_publico">Título público</label><input id="titulo_publico" name="titulo_publico" maxlength="100" placeholder="Usado principalmente no formato nativo"></div><div class="ads-field"><label for="texto_publico">Texto público</label><textarea id="texto_publico" name="texto_publico" rows="3" maxlength="240" placeholder="Descrição curta e objetiva do anúncio"></textarea></div><div class="ads-field"><label for="rotacao_segundos">Tempo de exibição</label><input id="rotacao_segundos" name="rotacao_segundos" type="number" min="5" max="30" value="8"><small>Segundos desta campanha antes da próxima. Padrão: 8 segundos.</small></div><div class="ads-field full creative-preview-field"><div class="creative-preview-head"><div><label>Prévia real do anúncio</label><small>Confira formato, imagem, logo, texto e botão antes de publicar.</small></div><div class="preview-device-switch" role="group" aria-label="Dispositivo da prévia"><button type="button" class="active" data-preview-device="desktop" aria-pressed="true">Desktop</button><button type="button" data-preview-device="mobile" aria-pressed="false">Celular</button></div></div><div id="campaign-preview" class="campaign-preview" data-device="desktop"></div></div>`);
  const dashboard=$("#dashboard-view");
  if(dashboard&&!$("#placement-inventory"))dashboard.insertAdjacentHTML("afterend",'<section id="positions-view" class="hidden"><article class="admin-card placement-card"><div class="inventory-heading"><div><h3>Inventário de posições</h3><p>Veja onde existem campanhas configuradas no portal.</p></div><span>Formatos responsivos</span></div><div id="placement-inventory" class="placement-inventory"><div class="skeleton"></div></div></article></section>');
  enhanceAdImageLibrary();
}

function enhanceAdImageLibrary() {
  [
    ["logo_empresa_url", "publicidade/logos", "square", "Escolher logo da biblioteca"],
    ["imagem_url", "publicidade/campanhas", "card", "Escolher imagem da biblioteca"],
    ["imagem_mobile_url", "publicidade/mobile", "card", "Escolher imagem mobile da biblioteca"]
  ].forEach(([inputId, folder, preset, label]) => {
    const input = $("#" + inputId);
    if (!input || input.dataset.adsLibraryEnhanced) return;
    input.dataset.adsLibraryEnhanced = "true";
    const row = input.closest(".upload-row") || input;
    const tools = document.createElement("div");
    tools.className = "ads-library-tools";
    tools.innerHTML = `<button type="button" class="admin-button secondary" data-ad-library="${inputId}">${label}</button><small>Use uma imagem já enviada, ou edite outro formato pela biblioteca.</small>`;
    row.insertAdjacentElement("afterend", tools);
    tools.querySelector("[data-ad-library]").addEventListener("click", async () => {
      const button = tools.querySelector("[data-ad-library]");
      const stateEl = input.closest(".ads-field")?.querySelector(".upload-state") || tools.querySelector("small");
      button.disabled = true;
      stateEl.textContent = "Abrindo biblioteca…";
      try {
        await openLibraryPicker({
          folder,
          preset,
          onSelect: url => {
            input.value = url;
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.dispatchEvent(new Event("change", { bubbles: true }));
            updateCreativePreview();
          }
        });
        stateEl.textContent = input.value ?"Imagem da biblioteca selecionada." : "Seleção cancelada.";
      } catch (error) {
        stateEl.textContent = errorMessage(error);
        toast(errorMessage(error), "error");
      } finally {
        button.disabled = false;
      }
    });
  });
}

function updateCreativePreview() {
  const form=$("#campaign-form"),preview=$("#campaign-preview");
  if(!form||!preview)return;
  const selected=form.elements.formato?.value||"automatico";
  const device=preview.dataset.device||"desktop";
  const desktop=safePreviewUrl(form.elements.imagem_url?.value);
  const mobile=safePreviewUrl(form.elements.imagem_mobile_url?.value);
  const source=device==="mobile"&&mobile?mobile:desktop;
  const logo=safePreviewUrl(form.elements.logo_empresa_url?.value);
  const video=safePreviewUrl(form.elements.video_url?.value);
  const type=form.elements.tipo?.value||"banner";
  const title=form.elements.titulo_publico?.value||form.elements.empresa_anunciante?.value||"Título do anúncio";
  const text=form.elements.texto_publico?.value||"A descrição opcional aparece nos anúncios nativos.";
  const button=form.elements.texto_botao?.value||"Saiba mais";
  preview.className=`campaign-preview preview-${selected}`;
  const youtubeUrl=youtubePreview(video);
  const media=type==="video"&&youtubeUrl
    ?`<iframe src="${escapeHtml(youtubeUrl)}" title="Prévia do vídeo"></iframe>`
    : type==="video"&&video
      ?`<video src="${escapeHtml(video)}" controls muted playsinline></video>`
      : source
        ?`<img src="${escapeHtml(source)}" alt="">`
        : selected==="nativo"
          ?`<div class="preview-native-placeholder">${logo?`<img src="${escapeHtml(logo)}" alt="">`:`<strong>${escapeHtml(form.elements.empresa_anunciante?.value||"Sua empresa")}</strong>`}</div>`
          : "";
  preview.innerHTML=media?`<div class="preview-creative"><span>Publicidade</span>${media}${logo&&source?`<img class="preview-logo" src="${escapeHtml(logo)}" alt="">`:""}<div class="preview-copy"><strong>${escapeHtml(title)}</strong>${selected==="nativo"?`<p>${escapeHtml(text)}</p>`:""}<b>${escapeHtml(button)}</b></div></div>`:'<div class="preview-empty"><strong>O anúncio ainda não possui mídia.</strong><span>Adicione uma imagem, vídeo ou escolha o formato nativo com conteúdo.</span></div>';
  const help=formats[selected]?.[1]||formats.automatico[1];
  $("#format-help").textContent=help;
  $("#mobile-image-state").textContent=mobileRecommendations[selected]||mobileRecommendations.automatico;
  const spec=formatSpecs[selected]||formatSpecs.automatico;
  const guide=$("#format-size-guide");
  if(guide)guide.innerHTML=`<strong>${escapeHtml(spec.title)}</strong><span>${escapeHtml(spec.desktop)}</span><span>${escapeHtml(spec.mobile)}</span><small>${escapeHtml(spec.tip)}</small>`;
}

function safePreviewUrl(value) {
  return /^https?:\/\//i.test(value||"")||/^\/?assets\//.test(value||"")?value:"";
}

function youtubePreview(value) {
  const match=String(value||"").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/);
  return match?`https://www.youtube-nocookie.com/embed/${match[1]}`:"";
}

function formatName(campaign) {
  const key=campaign?.configuracao_futura?.formato||"automatico";
  return formats[key]?.[0]||formats.automatico[0];
}

function renderInventory(campaigns) {
  const target=$("#placement-inventory");if(!target)return;
  const counts={};
  campaigns.forEach(campaign=>(campaign.campanha_posicoes||[]).forEach(item=>{counts[item.posicao]=(counts[item.posicao]||0)+1}));
  const entries=Object.entries(positionRecommendations);
  target.innerHTML=entries.map(([position,recommendation])=>`<div class="placement-item ${counts[position]?"configured":""}"><span>${escapeHtml(position.replaceAll("_"," "))}</span><strong>${counts[position]||0}</strong><small>${escapeHtml(recommendation)}</small></div>`).join("");
}

function switchView(name) {
  ["dashboard","campaigns","positions","subscriptions","requests"].forEach(v=>$("#"+v+"-view")?.classList.toggle("hidden",v!==name));
  $("#form-view").classList.toggle("open",name==="form");
  $("#subscription-form-view")?.classList.toggle("open",name==="subscription-form");
  $$(".ads-tab").forEach(t=>t.classList.toggle("active",t.dataset.tab===name));
  if (["dashboard","campaigns","positions","subscriptions","requests"].includes(name)) lastList.tab = name;
  if(name==="dashboard" || name==="positions") return loadDashboard();
  if(name==="campaigns") return loadCampaigns();
  if(name==="subscriptions") return loadSubscriptions();
  if(name==="requests") return loadCommercialRequests();
}

async function loadDashboard() {
  const requestRun = runId;
  $("#metrics").innerHTML=Array(6).fill('<div class="metric-card"><span>&nbsp;</span><div class="skeleton"></div></div>').join("");
  try {
    const [summary,daily,inventory,commercialSummary,requests]=await cachedSummary("ads-dashboard", () => Promise.all([obterResumoPublicidade(),obterMetricasDiarias(30),listarCampanhas({pagina:1,porPagina:1000}),obterResumoAssinaturasComerciais().catch(()=>null),listarSolicitacoesComerciais().catch(()=>[])]));
    if (!mounted || requestRun !== runId) return;
    state.summaries=new Map(summary.map(item=>[item.id,item]));
    const active=summary.filter(x=>x.situacao==="ativa").length;
    const ended=summary.filter(x=>x.situacao==="encerrada").length;
    const scheduled=summary.filter(x=>x.situacao==="agendada").length;
    const impressions=summary.reduce((a,x)=>a+Number(x.impressoes||0),0);
    const clicks=summary.reduce((a,x)=>a+Number(x.cliques||0),0);
    const ctr=impressions ?clicks*100/impressions : 0;
    const commercialCards=[["Assinantes ativos",commercialSummary?.assinantes_ativos??0],["MRR",fmtCurrency(commercialSummary?.mrr||0)],["Novas solicitações",requests.length],["Pagamentos pendentes",commercialSummary?.pagamentos_pendentes??0],["Campanhas ativas",active],["CTR geral",ctr.toFixed(2)+"%"]];
    $("#metrics").innerHTML=commercialCards.map(([label,value])=>`<div class="metric-card"><span>${label}</span><strong>${value}</strong></div>`).join("");
    $("#campaign-summary").innerHTML=summary.length ?`<p><strong>${summary.length}</strong> campanhas cadastradas</p><p><strong>${active}</strong> entregando anúncios agora</p><p><strong>${scheduled}</strong> programadas para começar</p>` : '<div class="empty-state"><strong>Nenhuma campanha ainda</strong>Crie a primeira campanha para começar.</div>';
    renderChart(daily);
    renderInventory(inventory.itens);
  } catch(error) { if (!mounted || requestRun !== runId) return; $("#metrics").innerHTML=`<div class="admin-card" style="grid-column:1/-1">${escapeHtml(errorMessage(error))}</div>`; $("#performance-chart").innerHTML=""; }
}

function renderChart(rows) {
  const grouped={}; rows.forEach(r=>{ grouped[r.dia]??={impressions:0,clicks:0}; grouped[r.dia].impressions+=Number(r.impressoes); grouped[r.dia].clicks+=Number(r.cliques); });
  const days=Array.from({length:14},(_,i)=>{const d=new Date();d.setDate(d.getDate()-13+i);return d.toISOString().slice(0,10)});
  const max=Math.max(1,...days.map(d=>grouped[d]?.impressions||0));
  $("#performance-chart").innerHTML=days.map((day,i)=>{const x=grouped[day]||{impressions:0,clicks:0};return `<div class="chart-day" title="${fmtNumber(x.impressions)} impressões · ${fmtNumber(x.clicks)} cliques"><i class="chart-bar" style="height:${Math.max(2,x.impressions/max*100)}%"></i><i class="chart-bar clicks" style="height:${Math.max(2,x.clicks/max*100)}%"></i>${i%2===0?`<span class="chart-label">${day.slice(8)}</span>`:""}</div>`}).join("");
}

async function loadCampaigns() {
  const requestRun = runId;
  $("#campaign-table").innerHTML='<tr><td colspan="8"><div class="skeleton"></div><div class="skeleton"></div></td></tr>';
  try {
    if(!state.summaries.size) { const summaries=await obterResumoPublicidade(); state.summaries=new Map(summaries.map(x=>[x.id,x])); }
    const result=await listarCampanhas({busca:$("#campaign-search").value.trim(),status:$("#status-filter").value,tipo:$("#type-filter").value,pagina:state.page,porPagina:state.perPage});
    if (!mounted || requestRun !== runId) return;
    state.total=result.total;
    $("#campaign-table").innerHTML=result.itens.length ?result.itens.map(c=>{const m=state.summaries.get(c.id)||{};const situation=m.situacao||c.status;return `<tr><td><div class="campaign-name">${c.imagem_url?`<img class="campaign-thumb" src="${escapeHtml(c.imagem_url)}" alt="" loading="lazy">`:'<span class="campaign-thumb"></span>'}<div><strong>${escapeHtml(c.nome)}</strong><small>${escapeHtml(c.empresa_anunciante)}</small></div></div></td><td>${escapeHtml(c.tipo)}</td><td><span class="status-pill ${situation}">${escapeHtml(situation)}</span></td><td>${fmtDate(c.data_inicio)} - ${fmtDate(c.data_fim)}</td><td>${fmtNumber(m.impressoes)}</td><td>${fmtNumber(m.cliques)}</td><td>${Number(m.ctr||0).toFixed(2)}%</td><td><div class="ads-actions"><button class="icon-button" data-edit="${c.id}" title="Editar">Editar</button><button class="icon-button danger" data-delete="${c.id}" data-name="${escapeHtml(c.nome)}" title="Excluir">Excluir</button></div></td></tr>`}).join("") : '<tr><td colspan="8"><div class="empty-state"><strong>Nenhuma campanha encontrada</strong>Ajuste os filtros ou crie uma nova campanha.</div></td></tr>';
    result.itens.forEach((campaign,index)=>{const cell=$("#campaign-table")?.rows[index]?.cells[1];if(cell){const selected=formatName(campaign);cell.innerHTML=`<span class="campaign-type">${escapeHtml(campaign.tipo)}</span><small class="campaign-format">${escapeHtml(selected)}</small>`}});
    const from=state.total?(state.page-1)*state.perPage+1:0, to=Math.min(state.page*state.perPage,state.total);
    $("#pagination-info").textContent=`Mostrando ${from}?${to} de ${state.total}`;
    $("#prev-page").disabled=state.page<=1; $("#next-page").disabled=to>=state.total;
    applyPermissions();
  } catch(error) { if (!mounted || requestRun !== runId) return; $("#campaign-table").innerHTML=`<tr><td colspan="8"><div class="empty-state"><strong>Publicidade indisponível</strong>${escapeHtml(errorMessage(error))}</div></td></tr>`; }
}

function openForm(campaign=null) {
  const form=$("#campaign-form"); form.reset(); form.elements.id.value=""; form.elements.prioridade.value=0; form.elements.popup_atraso_seg.value=3; form.elements.abrir_nova_aba.checked=true; form.elements.popup_uma_vez.checked=true; form.elements.popup_botao_fechar.checked=true;
  state.currentConfig={};form.elements.formato.value="automatico";form.elements.rotacao_segundos.value=8;
  $$('[name="posicoes"]').forEach(x=>x.checked=false);
  const hasDisabledMiddlePosition=campaign?.campanha_posicoes?.some(x=>x.posicao==="noticia_meio");
  if(campaign) {
    Object.entries(campaign).forEach(([key,value])=>{const field=form.elements[key];if(!field||key==="campanha_posicoes")return;if(field.type==="checkbox")field.checked=Boolean(value);else if(field.type==="datetime-local")field.value=inputDate(value);else field.value=value??"";});
    state.currentConfig={...(campaign.configuracao_futura||{})};["formato","imagem_mobile_url","titulo_publico","texto_publico","rotacao_segundos"].forEach(key=>{if(form.elements[key])form.elements[key].value=state.currentConfig[key]??(key==="formato"?"automatico":key==="rotacao_segundos"?8:"")});
    (campaign.campanha_posicoes||[]).forEach(x=>{const field=form.querySelector(`[name="posicoes"][value="${x.posicao}"]`);if(field)field.checked=true;});
  }
  syncPositionCards();togglePopup();updateCreativePreview(); switchView("form"); (mountedContainer || window).scrollTo?.({top:0,behavior:"smooth"});
  if(hasDisabledMiddlePosition) toast("O anúncio no meio da matéria foi desativado. Escolha outra posição antes de salvar.","error");
}

function subscriptionById(id) {
  return state.subscriptions.find(item => item.id === id);
}

function renderDeliveryProgress(label, used, total, field, id) {
  const value = Number(used || 0);
  const max = Number(total || 0);
  return `<div class="delivery-chip"><span>${escapeHtml(label)}</span><strong>${value}/${max}</strong><div class="delivery-actions"><button type="button" data-delivery-minus="${field}" data-subscription="${id}" ${value<=0?"disabled":""}>-</button><button type="button" data-delivery-plus="${field}" data-subscription="${id}" ${value>=max?"disabled":""}>+</button></div></div>`;
}

function renderSubscriptionCard(item) {
  const plan = planoComercial(item.plano);
  const delivery = monthDeliveries(item) || {};
  const statusClass = item.status === "ativa" ? "ativa" : item.status === "pausada" ? "pausado" : item.status === "cancelada" ? "encerrado" : "agendada";
  return `<article class="subscription-card">
    <div class="subscription-main">
      <div><span class="status-pill ${statusClass}">${escapeHtml(item.status || "ativa")}</span><h4>${escapeHtml(item.empresa_nome)}</h4><p>${escapeHtml(plan.nome)} · ${fmtCurrency(item.valor_mensal)}</p></div>
      <div class="subscription-dates"><span>Início <strong>${fmtDateOnly(item.data_inicio)}</strong></span><span>Próxima cobrança <strong>${fmtDateOnly(item.proxima_cobranca)}</strong></span></div>
    </div>
    <div class="subscription-deliveries">
      ${renderDeliveryProgress("Stories", delivery.story_usados, delivery.story_total, "story_usados", item.id)}
      ${renderDeliveryProgress("Atualizações", delivery.atualizacao_usados, delivery.atualizacao_total, "atualizacao_usados", item.id)}
      ${renderDeliveryProgress("Feed", delivery.feed_usados, delivery.feed_total, "feed_usados", item.id)}
    </div>
    <div class="subscription-actions">
      <button type="button" class="icon-button" data-sub-edit="${item.id}">Editar</button>
      <button type="button" class="icon-button" data-sub-payment="${item.id}">Marcar pagamento</button>
      ${item.status==="ativa"?`<button type="button" class="icon-button" data-sub-status="pausada" data-subscription="${item.id}">Pausar</button>`:`<button type="button" class="icon-button" data-sub-status="ativa" data-subscription="${item.id}">Ativar</button>`}
      <button type="button" class="icon-button danger" data-sub-status="cancelada" data-subscription="${item.id}">Cancelar</button>
    </div>
  </article>`;
}

async function loadSubscriptions() {
  const requestRun = runId;
  const target = $("#subscriptions-list");
  if (!target) return;
  target.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const rows = await listarAssinaturasComerciais();
    if (!mounted || requestRun !== runId) return;
    state.subscriptions = rows;
    await Promise.all(rows.filter(item => item.status !== "cancelada").map(item => garantirEntregasDoMes(item).catch(() => null)));
    const refreshed = await listarAssinaturasComerciais();
    if (!mounted || requestRun !== runId) return;
    state.subscriptions = refreshed;
    target.innerHTML = refreshed.length ? refreshed.map(renderSubscriptionCard).join("") : '<div class="empty-state"><strong>Nenhum assinante ainda</strong>Adicione manualmente ou aprove uma solicitação recebida pelo /divulgue.</div>';
    applyPermissions();
  } catch(error) {
    if (!mounted || requestRun !== runId) return;
    target.innerHTML = `<div class="empty-state"><strong>Assinaturas indisponíveis</strong>${escapeHtml(errorMessage(error))}</div>`;
  }
}

function renderRequestCard(item) {
  const data = item.commercial || {};
  const plan = planoComercial(data.plano);
  return `<article class="request-card">
    <div><span class="status-pill agendada">${escapeHtml(plan.nome)}</span><h4>${escapeHtml(data.empresa_nome)}</h4><p>${escapeHtml(data.responsavel_nome || "Responsável não informado")} · ${escapeHtml(data.whatsapp || "sem WhatsApp")}</p><small>Recebida em ${fmtDateOnly(item.created_at)}</small></div>
    <div class="request-price"><strong>${fmtCurrency(data.valor_mensal)}</strong><span>mensal</span></div>
    <button type="button" class="admin-button" data-approve-request="${item.id}">Aprovar assinatura</button>
  </article>`;
}

async function loadCommercialRequests() {
  const requestRun = runId;
  const target = $("#requests-list");
  if (!target) return;
  target.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const rows = await listarSolicitacoesComerciais();
    if (!mounted || requestRun !== runId) return;
    state.requests = rows;
    target.innerHTML = rows.length ? rows.map(renderRequestCard).join("") : '<div class="empty-state"><strong>Nenhuma solicitação nova</strong>As adesões enviadas pela página /divulgue aparecerão aqui.</div>';
    applyPermissions();
  } catch(error) {
    if (!mounted || requestRun !== runId) return;
    target.innerHTML = `<div class="empty-state"><strong>Solicitações indisponíveis</strong>${escapeHtml(errorMessage(error))}</div>`;
  }
}

function openSubscriptionForm(item=null) {
  const form = $("#subscription-form");
  form?.reset();
  if (!form) return;
  form.elements.id.value = item?.id || "";
  form.elements.empresa_nome.value = item?.empresa_nome || "";
  form.elements.responsavel_nome.value = item?.responsavel_nome || "";
  form.elements.plano.innerHTML = planOptions(item?.plano || "presenca");
  form.elements.valor_mensal.value = Number(item?.valor_mensal || planoComercial(item?.plano).valor);
  form.elements.status.value = item?.status || "ativa";
  form.elements.data_inicio.value = inputDateOnly(item?.data_inicio || new Date().toISOString());
  form.elements.proxima_cobranca.value = inputDateOnly(item?.proxima_cobranca || "");
  form.elements.whatsapp.value = item?.whatsapp || "";
  form.elements.email.value = item?.email || "";
  form.elements.instagram.value = item?.instagram || "";
  form.elements.categoria.value = item?.categoria || "";
  form.elements.observacoes.value = item?.observacoes || "";
  switchView("subscription-form");
  (mountedContainer || window).scrollTo?.({top:0,behavior:"smooth"});
}

async function handleSubscriptionSave(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $("#save-subscription");
  button.disabled = true;
  button.textContent = "Salvando...";
  try {
    const fd = new FormData(form);
    const payload = Object.fromEntries(fd.entries());
    const current = payload.id ? subscriptionById(payload.id) : null;
    if (!payload.id) delete payload.id;
    await salvarAssinaturaComercial({
      ...current,
      ...payload,
      anunciante_id: current?.anunciante_id || payload.anunciante_id || null,
      guia_comercial_id: current?.guia_comercial_id || payload.guia_comercial_id || null,
      business_submission_id: current?.business_submission_id || payload.business_submission_id || null,
      configuracao: current?.configuracao || payload.configuracao || {}
    });
    toast("Assinatura salva.");
    switchView("subscriptions");
  } catch(error) {
    toast(errorMessage(error), "error");
  } finally {
    button.disabled = false;
    button.textContent = "Salvar assinatura";
  }
}

function togglePopup() { $("#popup-options").classList.toggle("visible",$("#tipo").value==="popup"); }

async function handleSave(event) {
  event.preventDefault(); const form=event.currentTarget; const button=$("#save-campaign"); button.disabled=true; button.textContent="Salvando…";
  try {
    const fd=new FormData(form); const campaign={}; ["id","nome","empresa_anunciante","tipo","status","logo_empresa_url","imagem_url","video_url","link_destino","texto_botao"].forEach(k=>campaign[k]=fd.get(k)||null);
    if(!campaign.id) delete campaign.id;
    campaign.abrir_nova_aba=fd.has("abrir_nova_aba"); campaign.prioridade=Number(fd.get("prioridade")||0); campaign.data_inicio=fd.get("data_inicio")?new Date(fd.get("data_inicio")).toISOString():null; campaign.data_fim=fd.get("data_fim")?new Date(fd.get("data_fim")).toISOString():null; campaign.popup_uma_vez=fd.has("popup_uma_vez"); campaign.popup_botao_fechar=fd.has("popup_botao_fechar"); campaign.popup_reexibir=fd.get("popup_reexibir")||"24h"; campaign.popup_atraso_seg=Number(fd.get("popup_atraso_seg")||3);
    campaign.configuracao_futura={...state.currentConfig,formato:fd.get("formato")||"automatico",imagem_mobile_url:fd.get("imagem_mobile_url")||null,titulo_publico:fd.get("titulo_publico")||null,texto_publico:fd.get("texto_publico")||null,rotacao_segundos:Math.max(5,Math.min(30,Number(fd.get("rotacao_segundos"))||8))};
    const nativeContent=campaign.configuracao_futura.formato==="nativo"&&(campaign.configuracao_futura.titulo_publico||campaign.configuracao_futura.texto_publico);
    if(campaign.status!=="rascunho"&&!campaign.imagem_url&&!campaign.video_url&&!nativeContent) throw new Error("Adicione uma imagem, vídeo ou conteúdo nativo antes de ativar a campanha.");
    if(campaign.data_inicio&&campaign.data_fim&&campaign.data_fim<campaign.data_inicio) throw new Error("A data final deve ser posterior à data inicial.");
    const selected=[...form.querySelectorAll('[name="posicoes"]:checked')].map(x=>x.value); if(!selected.length&&campaign.tipo!=="popup") throw new Error("Escolha ao menos um local de exibição.");
    await salvarCampanha(campaign,selected); state.summaries.clear(); toast("Campanha salva com sucesso."); switchView("campaigns");
  } catch(error) { toast(errorMessage(error),"error"); }
  finally { button.disabled=false; button.textContent="Salvar campanha"; }
}

async function upload(input,target,stateEl) {
  const file=input.files?.[0]; if(!file)return; stateEl.textContent="Enviando arquivo…"; input.disabled=true;
  try {
    let summaryText="Arquivo enviado com sucesso na biblioteca.";
    if(file.type.startsWith("video/")){
      target.value=await uploadMidia(file,"videos");
    } else {
      const folder = target.id === "logo_empresa_url" ?"publicidade/logos" : target.id === "imagem_mobile_url" ?"publicidade/mobile" : "publicidade/campanhas";
      const preset = target.id === "logo_empresa_url" ?"square" : "card";
      const contextTitle = $("#empresa_anunciante")?.value?.trim() || $("#nome")?.value?.trim() || "";
      const result = await processAndUpload(file, folder, preset, { contextTitle });
      if(!result){stateEl.textContent="Envio cancelado.";return}
      target.value=result.url;
      if(result.summary)summaryText=result.summary;
    }
    stateEl.textContent=summaryText;
    toast("Mídia otimizada e enviada.");
    updateCreativePreview();
  }
  catch(error){stateEl.textContent=errorMessage(error);toast(errorMessage(error),"error");}
  finally{input.disabled=false;input.value="";}
}

function bindEvents() {
  addListener($("#logout"),"click",sair);
  addListener($("#mobile-menu"),"click",()=>document.getElementById("sidebar")?.classList.toggle("open"));
  $$(".ads-tab").forEach(t=>addListener(t,"click",()=>switchView(t.dataset.tab)));
  addListener($("#add-subscriber"),"click",()=>openSubscriptionForm());
  addListener($("#add-subscriber-inline"),"click",()=>openSubscriptionForm());
  addListener($("#cancel-subscription-form"),"click",()=>switchView("subscriptions"));
  addListener($("#subscription-form"),"submit",handleSubscriptionSave);
  addListener($("#sub_plano"),"change",event=>{$("#sub_valor_mensal").value=planoComercial(event.target.value).valor});
  addListener($("#cancel-form"),"click",()=>switchView("campaigns"));
  addListener($("#tipo"),"change",()=>{togglePopup();updateCreativePreview()});
  addListener($("#campaign-form"),"submit",handleSave);
  [["logo-upload","logo_empresa_url","logo-state"],["image-upload","imagem_url","image-state"],["mobile-image-upload","imagem_mobile_url","mobile-image-state"],["video-upload","video_url","video-state"]].forEach(([a,b,c])=>addListener($("#"+a),"change",e=>upload(e.target,$("#"+b),$("#"+c))));
  addListener($("#campaign-form"),"input",event=>{if(["formato","tipo","imagem_url","imagem_mobile_url","video_url","logo_empresa_url","titulo_publico","texto_publico","texto_botao","empresa_anunciante"].includes(event.target.name))updateCreativePreview()});
  addListener($("#positions"),"change",event=>{if(event.target.matches('[name="posicoes"]'))syncPositionCards()});
  $$("[data-preview-device]").forEach(button=>addListener(button,"click",()=>{$$("[data-preview-device]").forEach(item=>{const active=item===button;item.classList.toggle("active",active);item.setAttribute("aria-pressed",String(active))});$("#campaign-preview").dataset.device=button.dataset.previewDevice;updateCreativePreview()}));
  addListener($("#campaign-search"),"input",()=>{clearTimeout(state.timer);state.timer=setTimeout(()=>{state.page=1;loadCampaigns()},350)});
  ["status-filter","type-filter"].forEach(id=>addListener($("#"+id),"change",()=>{state.page=1;loadCampaigns()}));
  addListener($("#clear-filters"),"click",()=>{$("#campaign-search").value="";$("#status-filter").value="";$("#type-filter").value="";state.page=1;loadCampaigns()});
  addListener($("#prev-page"),"click",()=>{if(state.page>1){state.page--;loadCampaigns()}});
  addListener($("#next-page"),"click",()=>{if(state.page*state.perPage<state.total){state.page++;loadCampaigns()}});
  addListener($("#requests-list"),"click",async e=>{const approve=e.target.closest("[data-approve-request]");if(!approve)return;approve.disabled=true;try{await aprovarSolicitacaoComercial(approve.dataset.approveRequest);toast("Solicitação aprovada e assinatura criada.");await loadCommercialRequests();}catch(error){toast(errorMessage(error),"error")}finally{approve.disabled=false;}});
  addListener($("#subscriptions-list"),"click",async e=>{const edit=e.target.closest("[data-sub-edit]"),pay=e.target.closest("[data-sub-payment]"),status=e.target.closest("[data-sub-status]"),plus=e.target.closest("[data-delivery-plus]"),minus=e.target.closest("[data-delivery-minus]");try{if(edit){openSubscriptionForm(subscriptionById(edit.dataset.subEdit));return}if(pay){await marcarPagamentoAssinatura(subscriptionById(pay.dataset.subPayment));toast("Pagamento marcado.");await loadSubscriptions();return}if(status){await atualizarStatusAssinatura(status.dataset.subscription,status.dataset.subStatus);toast("Status atualizado.");await loadSubscriptions();return}const delivery=plus||minus;if(delivery){await registrarUsoEntrega(subscriptionById(delivery.dataset.subscription),delivery.dataset.deliveryPlus||delivery.dataset.deliveryMinus,plus?1:-1);await loadSubscriptions();}}catch(error){toast(errorMessage(error),"error")}});
  addListener($("#campaign-table"),"click",async e=>{const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]"); if(edit){try{openForm(await buscarCampanha(edit.dataset.edit))}catch(error){toast(errorMessage(error),"error")}} if(del&&confirm(`Excluir a campanha “${del.dataset.name}”?Esta ação não pode ser desfeita.`)){try{await excluirCampanha(del.dataset.delete);state.summaries.clear();toast("Campanha excluída.");loadCampaigns()}catch(error){toast(errorMessage(error),"error")}}});
}

function resetState() {
  clearTimeout(state.timer);
  state.toastTimers.forEach(timer => clearTimeout(timer));
  state.page = 1;
  state.perPage = 10;
  state.total = 0;
  state.timer = null;
  state.toastTimers = [];
  state.summaries = new Map();
  state.currentConfig = {};
  state.subscriptions = [];
  state.requests = [];
}

function applyPermissions() {
  const canCreate = can("criar");
  const canEdit = can("editar");
  const canDelete = can("excluir");
  const addSubscriber = $("#add-subscriber");
  const addSubscriberInline = $("#add-subscriber-inline");
  if (addSubscriber) addSubscriber.hidden = !canCreate && !canEdit;
  if (addSubscriberInline) addSubscriberInline.hidden = !canCreate && !canEdit;
  $$("[data-edit]").forEach(button => { button.hidden = !canEdit; });
  $$("[data-delete]").forEach(button => { button.hidden = !canDelete; });
  $$("[data-approve-request],[data-sub-edit],[data-sub-payment],[data-sub-status],[data-delivery-plus],[data-delivery-minus]").forEach(button => { button.hidden = !canEdit; });
  const saveButton = $("#save-campaign");
  if (saveButton) saveButton.hidden = !(canCreate || canEdit);
  const saveSubscription = $("#save-subscription");
  if (saveSubscription) saveSubscription.hidden = !(canCreate || canEdit);
}

async function initModule(container, context = {}) {
  moduleContext = context;
  const access = context.access || await exigirAdministrador();
  if (!access) return;
  moduleContext.access = access;
  if (!temPermissao(access.admin, "publicidade", "acessar") && !temPermissao(access.admin, "publicidade", "ler")) {
    throw new Error("Usuário sem permissão para acessar Publicidade.");
  }
  mounted = true;
  runId += 1;
  root = container || document;
  moduleContext.setTitle?.("Publicidade", "Campanhas, posições, mídia e métricas dos anúncios internos do portal.");
  if (can("criar")) moduleContext.setPrimaryAction?.("Nova campanha", () => openForm());
  document.title = "Publicidade | Eu Amo Urânia";
  enhanceCommercialArea();
  enhanceCreativeForm();
  renderPositions();
  bindEvents();
  applyPermissions();
  state.page = lastList.page;
  $("#campaign-search").value = lastList.search;
  $("#status-filter").value = lastList.status;
  $("#type-filter").value = lastList.type;
  await switchView(lastList.tab);
  if (mounted && root === container) applyPermissions();
}

export async function mount(container, context = {}) {
  unmount();
  ensureModuleStyles();
  mountedContainer = container;
  renderShell(container);
  await initModule(container, context);
}

export function unmount() {
  if (mountedContainer) Object.assign(lastList, {page:state.page, search:$("#campaign-search")?.value || "", status:$("#status-filter")?.value || "", type:$("#type-filter")?.value || ""});
  moduleContext.setPrimaryAction?.(null);
  mounted = false;
  cleanupHandlers.splice(0).forEach(handler => {
    try { handler(); } catch (error) { console.warn("Falha ao desmontar Publicidade:", error); }
  });
  resetState();
  if (mountedContainer) {
    mountedContainer.classList.remove("ads-main");
    mountedContainer.innerHTML = "";
  }
  mountedContainer = null;
  moduleContext = {};
  root = document;
}
