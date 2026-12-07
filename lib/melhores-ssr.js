function winnerSlug(row) {
  const slugify = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const name = slugify(row.melhores_indicados?.nome);
  const category = slugify(row.melhores_categorias?.nome);
  return name && category ? `${name}-${category}` : row.indicado_id;
}

function findWinner(rows, key) {
  const exact = rows.find(row => row.indicado_id === key);
  if (exact) return exact;
  const matches = rows.filter(row => winnerSlug(row) === key.replace("--", "-"));
  return matches.length === 1 ? matches[0] : undefined;
}

const DOMAIN = "https://euamourania.com.br";
const AWARD_STATUS_LABELS = {
  planejamento: "Em preparação",
  indicacoes_abertas: "Indicações abertas",
  indicacoes_encerradas: "Indicações encerradas",
  votacao_aberta: "Votação aberta",
  votacao_encerrada: "Votação encerrada",
  apuracao: "Apuração",
  resultado_publicado: "Resultado publicado",
  arquivada: "Arquivada"
};

const OFFICIAL_REGULAMENTO_2026 = `Regulamento Oficial
Melhores de Urânia – 1ª Edição (2026)

1. Objetivo

O Melhores de Urânia é uma iniciativa realizada pelo Eu Amo Urânia com o objetivo de reconhecer, valorizar e destacar empresas, serviços e iniciativas que fazem a diferença no município de Urânia, por meio da participação da própria comunidade.

O prêmio tem caráter de reconhecimento popular, buscando incentivar a qualidade dos serviços prestados, fortalecer o comércio local e aproximar ainda mais a população dos empreendedores da cidade.

2. Organização

O prêmio é organizado e administrado pelo Eu Amo Urânia, responsável por todo o processo de indicações, homologação, votação, auditoria, apuração e divulgação dos resultados.

Todas as decisões administrativas seguem este regulamento.

3. Edição

Cada edição corresponde a um único ano.

Exemplo:

Melhores de Urânia 2026
Melhores de Urânia 2027

Cada edição possui seu próprio histórico permanente.

4. Categorias

As categorias são definidas pela organização e podem ser alteradas, ampliadas ou reduzidas em futuras edições.

Na edição inaugural serão contempladas as categorias oficiais divulgadas pela organização.

A categoria Melhor Posto de Combustível foi retirada da edição 2026 antes do início da votação. A alteração não interfere nas demais categorias participantes.

5. Indicações

Antes da abertura da votação oficial será realizado um período de indicações.

Durante esse período, qualquer pessoa poderá sugerir nomes para cada categoria.

As indicações poderão ser feitas pelos canais oficiais definidos pela organização.

O envio de uma indicação não garante a participação no prêmio.

6. Homologação dos indicados

Após o encerramento das indicações, a organização realizará uma análise das sugestões recebidas.

Serão considerados critérios como:

existência e funcionamento da empresa ou serviço;
enquadramento correto na categoria;
relevância das indicações recebidas;
cumprimento das regras deste regulamento.

Ao final da análise serão definidos até quatro indicados por categoria, que participarão da votação oficial.

A decisão da organização sobre a homologação dos indicados é definitiva.

7. Votação

A votação pelo aplicativo Viva Urânia começa em 5 de novembro de 2026, às 14h. A votação pelo site começa em 9 de novembro de 2026, às 14h. As enquetes do Instagram começam em 9 de novembro de 2026. Os horários seguem o horário de Brasília (America/Sao_Paulo).

A votação termina em 16 de novembro de 2026, às 19h, no horário de Brasília (America/Sao_Paulo).

Os votos serão contabilizados em dois blocos:

Site Eu Amo Urânia e aplicativo Viva Urânia, somados no mesmo bloco: 60%;
Enquetes oficiais do Instagram do Eu Amo Urânia: 40%.

A participação é gratuita.

O período de votação será divulgado antecipadamente.

Votos enviados após o encerramento não serão considerados.

8. Segurança

O sistema utiliza mecanismos técnicos para preservar a integridade da votação.

Poderão ser adotadas medidas como:

controle de duplicidade;
identificação técnica anônima;
validações de segurança;
registro de atividades suspeitas;
auditoria administrativa.

Votos considerados fraudulentos poderão ser desconsiderados.

9. Auditoria

Após o encerramento da votação será realizada uma conferência administrativa antes da divulgação dos vencedores.

Durante esse período poderão ocorrer:

revisão de votos;
identificação de irregularidades;
validação dos resultados.

A organização poderá invalidar votos que violem este regulamento.

10. Divulgação

Os vencedores serão divulgados pelos canais oficiais do Eu Amo Urânia, em data a ser informada pela organização.

Após a publicação oficial, o resultado passa a integrar permanentemente o histórico do prêmio.

11. Premiação

Os vencedores poderão receber, conforme disponibilidade da organização:

Troféu oficial;
Certificado;
Selo digital de vencedor;
Divulgação especial nos canais do Eu Amo Urânia.

Os indicados também poderão receber selo digital de participação.

12. Uso dos selos

Os selos oficiais poderão ser utilizados pelos vencedores exclusivamente para divulgação de sua conquista.

É proibida qualquer alteração na identidade visual ou utilização que induza o público a erro.

13. Alterações

A organização poderá atualizar este regulamento antes da abertura da votação, sempre que necessário para melhorar o funcionamento do prêmio.

14. Casos omissos

Situações não previstas neste regulamento serão analisadas exclusivamente pela organização do Melhores de Urânia.`;

const OFFICIAL_METODOLOGIA_2026 = `Metodologia de Apuração
Como funciona a votação

O Melhores de Urânia utiliza um modelo de votação que combina a participação da comunidade por diferentes canais oficiais.

O objetivo é tornar a apuração mais equilibrada e transparente.

1. Canais oficiais

Os votos são obtidos por meio de:

Site Eu Amo Urânia e aplicativo Viva Urânia;
Enquetes oficiais realizadas no Instagram do Eu Amo Urânia.

Somente votos realizados pelos canais oficiais são considerados.

2. Peso da votação

Cada bloco possui um peso definido pela organização.

Na edição inaugural:

Site e aplicativo, juntos: 60%
Instagram: 40%

3. Como é feito o cálculo

Os votos válidos do site e do aplicativo são somados por categoria e transformados em percentual. Os votos das enquetes do Instagram formam o outro percentual da categoria.

Em seguida é aplicada a ponderação conforme os pesos oficiais.

Exemplo simplificado:

Site e aplicativo: 60%
Instagram: 40%

O resultado final considera os dois blocos de votação conforme os pesos oficiais.

4. Auditoria

Antes da divulgação oficial é realizada uma conferência administrativa para verificar:

integridade da votação;
votos duplicados;
atividades suspeitas;
inconsistências técnicas.

Caso sejam identificadas irregularidades, os votos poderão ser desconsiderados conforme o regulamento.

5. Divulgação dos resultados

Somente após a conclusão da auditoria os resultados são publicados oficialmente.

Após a publicação, eles passam a integrar o histórico permanente do prêmio.

6. Transparência

O Melhores de Urânia busca garantir um processo transparente, equilibrado e confiável.

A metodologia poderá ser aperfeiçoada nas próximas edições, sempre preservando os princípios de imparcialidade, segurança e participação da comunidade.

Organização: Eu Amo Urânia
Prêmio: Melhores de Urânia – 1ª Edição (2026)`;

const esc = value => String(value ?? "").replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));
const safeJson = value => JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e")
  .replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const slugify = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");
const safeMedia = (value, options = { width: 640, height: 400, quality: 78 }) => {
  const raw = String(value || "").trim();
  if (!/^(https?:\/\/|\/?assets\/)/i.test(raw)) return "";
  let normalized = raw.startsWith("assets/") ? `/${raw}` : raw;
  if (/^https?:\/\//i.test(normalized) && normalized.includes("/storage/v1/object/public/")) {
    try {
      const url = new URL(normalized);
      url.pathname = url.pathname.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/");
      if (options.width) url.searchParams.set("width", String(options.width));
      if (options.height) url.searchParams.set("height", String(options.height));
      if (options.quality) url.searchParams.set("quality", String(options.quality));
      url.searchParams.set("resize", options.resize || "cover");
      normalized = url.href;
    } catch {}
  }
  return esc(normalized);
};

const mencaoPublica = row => {
  const selo = row?.selo?.trim();
  return row?.publicado === true && row?.vencedor === true && /^["“].+["”]$/u.test(selo || "") ? selo : "";
};

const renderHeader = (mode, year) => {
  const active = (...modes) => modes.includes(mode) ? ' aria-current="page"' : "";
  const nomineesHref = year ? `/melhores-de-urania/${encodeURIComponent(year)}/#vote-area` : "/melhores-de-urania/#award-past";
  const votingHref = year ? `/melhores-de-urania/${encodeURIComponent(year)}/votacao/` : "/melhores-de-urania/";
  return `<a class="skip-link" href="#conteudo">Pular para o conteúdo</a><header class="award-header"><div class="award-shell award-header-inner"><a class="award-wordmark" href="/melhores-de-urania/" aria-label="Prêmio Melhores de Urânia, início"><img src="/assets/melhores/assinatura-2026.png" width="108" height="42" alt=""></a><nav id="menu-principal" class="award-nav" aria-label="Navegação do prêmio"><a href="/melhores-de-urania/"${active("award-home")}>Início</a><a id="award-nav-nominees" href="${nomineesHref}"${active("award-edition", "award-category")}>Indicados</a><a id="award-nav-voting" href="${votingHref}"${active("award-voting")}>Votação</a><a href="/melhores-de-urania/hall/"${active("award-hall", "award-permanent-category", "award-winner", "award-results")}>Edições</a></nav><a class="award-back" href="https://euamourania.com.br/">Eu Amo Urânia</a></div></header>`;
};
const FOOTER = '<footer class="award-footer"><div class="award-shell award-footer-inner"><div class="award-credit"><p><small>Uma realização</small><a href="https://euamourania.com.br/"><img src="/assets/1505%20-%20Urania%20-%20Logo%20Horizontal%20-%201.png" width="144" height="32" alt="Eu Amo Urânia"></a></p></div><a data-app-download href="https://euamourania.com.br/app"><img src="/assets/viva-origem-colorido.svg" width="40" height="40" alt=""><span><small>Conheça o app</small><strong>Viva Urânia</strong></span></a></div></footer>';

const FAQ_ITEMS = {
  home: [
    ["O que é o Melhores de Urânia?", "Uma premiação anual criada pelo Eu Amo Urânia para reconhecer quem contribui com a cidade."],
    ["É preciso pagar para participar?", "Não. Participação, indicação ou vitória não dependem de pagamento."],
    ["Como funciona a votação?", "As regras e o período são publicados na página oficial de cada edição."]
  ],
  edition: [
    ["Como posso indicar alguém?", "Durante o período de indicações, escolha uma categoria e informe o nome da empresa, pessoa ou projeto no formulário desta edição."],
    ["Uma indicação garante participação na votação?", "Não. As sugestões passam por análise da organização antes da divulgação dos indicados oficiais."],
    ["É preciso pagar para indicar ou participar?", "Não. A indicação e a participação na premiação são gratuitas."],
    ["Onde encontro as regras e as datas?", "O regulamento e o cronograma ficam disponíveis nesta página da edição."]
  ]
};

const statusLabel = status => AWARD_STATUS_LABELS[status] || String(status || "Status a confirmar").replaceAll("_", " ");
const formatDate = (value, opts = { dateStyle: "long", timeStyle: "short" }) => {
  if (!value) return "A confirmar";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "A confirmar" : new Intl.DateTimeFormat("pt-BR", { ...opts, timeZone: "America/Sao_Paulo" }).format(date);
};
const formatShortPeriod = (start, end) => (!start && !end) ? "Período a confirmar"
  : `${start ? formatDate(start, { dateStyle: "short" }) : "a confirmar"} — ${end ? formatDate(end, { dateStyle: "short" }) : "a confirmar"}`;
const formatPeriod = (start, end) => (!start && !end) ? "A confirmar"
  : !start ? `Até ${formatDate(end)}` : !end ? `A partir de ${formatDate(start)}` : `${formatDate(start)} a ${formatDate(end)}`;
const isVotingOpen = edition => {
  const now = Date.now();
  return edition?.status === "votacao_aberta" && !!edition.votacao_inicio_site && new Date(edition.votacao_inicio_site).getTime() <= now
    && !!edition.votacao_fim && new Date(edition.votacao_fim).getTime() >= now;
};
function votingDescription(edition, category) {
  const subject = category ? `a votação de ${category.nome}` : "a votação popular";
  const name = edition?.nome || "Melhores de Urânia";
  if (isVotingOpen(edition)) return `Participe da votação do ${name}${category ? ` na categoria ${category.nome}` : ""}.`;
  const ended = ["apuracao", "votacao_encerrada", "arquivada", "resultado_publicado"].includes(edition?.status)
    || (edition?.votacao_fim && Date.parse(edition.votacao_fim) < Date.now());
  return ended ? `O ${name} encerrou ${subject}. Consulte os indicados e acompanhe os resultados da edição.`
    : `Consulte o período e as informações sobre ${subject} do ${name}.`;
}
const isIndicationOpen = edition => {
  const now = Date.now();
  return edition?.status === "indicacoes_abertas"
    && (!edition.indicacoes_inicio || new Date(edition.indicacoes_inicio).getTime() <= now)
    && (!edition.indicacoes_fim || new Date(edition.indicacoes_fim).getTime() >= now);
};
const resultsArePublished = (edition, results) =>
  ((edition?.status === "resultado_publicado" || edition?.status === "arquivada") && results.some(row => row.vencedor))
  || (edition?.status === "apuracao" && results.some(row => row.vencedor && row.publicado === true));

function renderOfficialDocument(value, fallback = "") {
  const source = String(value || fallback || "").trim();
  if (!source) return "<p>Conteúdo ainda não publicado para esta edição.</p>";
  const lines = source.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const html = [];
  let list = [];
  const flushList = () => {
    if (!list.length) return;
    html.push(`<ul>${list.map(item => `<li>${esc(item.replace(/[;.]$/, ""))}</li>`).join("")}</ul>`);
    list = [];
  };
  lines.forEach((line, index) => {
    if (index === 0) { flushList(); html.push(`<h2>${esc(line)}</h2>`); return; }
    if (/^\d+\.\s+/.test(line)) { flushList(); html.push(`<h3>${esc(line)}</h3>`); return; }
    if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][^.!?]{2,80}:?$/.test(line) && index < 4) { flushList(); html.push(`<p class="awards-document-lead">${esc(line)}</p>`); return; }
    if (/[;]$/.test(line) || /^(Portal oficial|Enquetes oficiais|Troféu oficial|Certificado|Selo digital|Divulgação especial|Instagram:|Portal:|controle|identificação|validações|registro|auditoria|existência|enquadramento|relevância|cumprimento|revisão|integridade|votos duplicados|atividades suspeitas|inconsistências)/i.test(line)) {
      list.push(line);
      return;
    }
    flushList();
    html.push(`<p>${esc(line)}</p>`);
  });
  flushList();
  return html.join("");
}

function buildGuideLookup(guides = []) {
  const byId = new Map();
  const bySlug = new Map();
  for (const company of guides) {
    if (!company?.slug) continue;
    if (company.id) byId.set(String(company.id), company.slug);
    bySlug.set(String(company.slug), company.slug);
    if (company.nome) bySlug.set(slugify(company.nome), company.slug);
  }
  return { byId, bySlug };
}

function resolveGuideUrl(entry, lookup) {
  if (!entry) return "";
  const nominee = entry.melhores_indicados || entry;
  const embedded = nominee.guia_comercial;
  if (embedded?.slug && (!embedded.status || embedded.status === "publicado")) {
    return `/guia/${encodeURIComponent(embedded.slug)}`;
  }
  const linkedId = nominee.guia_comercial_id || nominee.empresa_id;
  if (linkedId && lookup.byId.has(String(linkedId))) {
    return `/guia/${encodeURIComponent(lookup.byId.get(String(linkedId)))}`;
  }
  const candidateSlug = nominee.slug || slugify(nominee.nome || "");
  if (candidateSlug && lookup.bySlug.has(candidateSlug)) {
    return `/guia/${encodeURIComponent(lookup.bySlug.get(candidateSlug))}`;
  }
  return "";
}

function faqSection(page, year) {
  const items = FAQ_ITEMS[page];
  if (!items) return "";
  const destination = page === "edition" && year
    ? `/melhores-de-urania/${encodeURIComponent(year)}/regulamento/`
    : "/melhores-de-urania/hall/";
  const label = page === "edition" && year ? "Consultar regulamento" : "Ver histórico dos vencedores";
  return `<section class="award-help" id="como-funciona"><div class="award-shell award-help-grid"><header><h2>Perguntas <em class="award-accent">frequentes</em></h2>${page === "edition" ? `<a class="award-link" href="${destination}">${label}</a>` : ""}</header><div class="award-faq">${items.map(([q, a]) => `<details name="award-questions"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div></div></section>`;
}

function phaseDetailsHome(edition, hasPublishedWinners = false) {
  const year = encodeURIComponent(edition.ano);
  if (edition.status === "indicacoes_abertas") {
    const active = isIndicationOpen(edition);
    return { label: active ? "Indicações abertas" : "Período de indicações", period: `Indicações: ${formatShortPeriod(edition.indicacoes_inicio, edition.indicacoes_fim)}`, action: active ? "Indicar agora" : "Ver edição", href: active ? `/melhores-de-urania/${year}/#indicacoes` : `/melhores-de-urania/${year}/` };
  }
  if (edition.status === "votacao_aberta") {
    const active = edition.votacao_inicio_site && isVotingOpen(edition);
    return { label: active ? "Votação no site aberta" : "Votação no aplicativo", period: `Site: ${formatShortPeriod(edition.votacao_inicio_site, edition.votacao_fim)}`, action: active ? "Votar agora" : "Ver edição", href: active ? `/melhores-de-urania/${year}/votacao/` : `/melhores-de-urania/${year}/` };
  }
  if (edition.status === "apuracao" && hasPublishedWinners) {
    return { label: "Divulgação em andamento", period: "", action: "Ver resultados", href: `/melhores-de-urania/${year}/resultados/` };
  }
  if (edition.status === "resultado_publicado" || (edition.status === "arquivada" && edition.resultado_publicado_em)) {
    return { label: edition.status === "arquivada" ? "Edição arquivada" : "Resultado publicado", period: "", action: "Ver resultados", href: `/melhores-de-urania/${year}/resultados/` };
  }
  return { label: statusLabel(edition.status), period: "", action: "Ver edição", href: `/melhores-de-urania/${year}/` };
}

function renderHome(editions, announcedWinners = []) {
  const active = editions.find(item => item.status === "indicacoes_abertas" || item.status === "votacao_aberta") || editions[0];
  let statusText = "A próxima edição será anunciada em breve.";
  let actionsHtml = "";
  let toolsHtml = "";
  let coverHtml = '<img class="award-home-symbol" src="/assets/melhores/simbolo.png" alt="" width="1602" height="1771">';

  if (active) {
    const phase = phaseDetailsHome(active, announcedWinners.length > 0);
    statusText = [phase.label, phase.period].filter(Boolean).join(" · ");
    const editionHref = `/melhores-de-urania/${encodeURIComponent(active.ano)}/`;
    actionsHtml = `<a class="award-home-primary" data-awards-cta href="${phase.href}">${esc(phase.action)} <span aria-hidden="true">→</span></a>`;
    const secondary = phase.href === editionHref ? "" : `<a class="award-link" href="${editionHref}">Sobre a edição</a>`;
    toolsHtml = `${secondary}<button class="award-home-share" type="button" data-share-awards-home>Compartilhar</button>`;
    const coverImg = Number(active.ano) === 2026 ? "/assets/melhores/assinatura-2026.png" : safeMedia(active.imagem_capa_url, { width: 1600, height: 807, quality: 82 });
    if (coverImg) {
      coverHtml = `<img src="${coverImg}" width="1600" height="807" alt="${esc(active.nome || "Melhores de Urânia")}">`;
    }
  }

  const past = active ? editions.filter(item => item.id !== active.id) : [];
  const pastCards = past.map(edition => {
    const phase = phaseDetailsHome(edition);
    const indicating = isIndicationOpen(edition);
    const img = safeMedia(edition.imagem_capa_url, { width: 640, height: 380, quality: 78 });
    return `<article class="awards-edition-card">${img ? `<img src="${img}" alt="${esc(edition.nome)}" width="640" height="380" loading="lazy" decoding="async">` : ""}<div class="awards-card-body">${indicating ? "" : `<span class="awards-chip ${edition.status === "votacao_aberta" ? "open" : ""}">${esc(phase.label)}</span>`}<h3>${esc(edition.nome)}</h3><p>${esc(edition.descricao || "Edição oficial da premiação Melhores de Urânia.")}</p>${phase.period ? `<p><small>${esc(phase.period)}</small></p>` : ""}<a class="button button-primary" href="${phase.href}" data-awards-cta data-edition-id="${esc(edition.id)}">${esc(phase.action)}</a></div></article>`;
  }).join("");

  const winnersHtml = announcedWinners.map(row => {
    const mention = mencaoPublica(row);
    const nominee = row.melhores_indicados;
    const photo = safeMedia(nominee?.imagem_url || nominee?.guia_comercial?.imagem_url, { width: 160, height: 160, quality: 78 });
    const initial = esc(nominee?.nome?.trim().charAt(0) || "U");
    const href = active?.ano && row.indicado_id ? `/melhores-de-urania/${encodeURIComponent(active.ano)}/vencedores/${encodeURIComponent(winnerSlug(row))}/` : "/melhores-de-urania/hall/";
    return `<li><a href="${href}"><div class="award-portrait" aria-hidden="true">${initial}${photo ? `<img src="${photo}" alt="${esc(nominee?.nome || "")}" width="64" height="64" loading="lazy" decoding="async">` : ""}</div><span>${esc(row.melhores_categorias?.nome)}</span><strong>${esc(nominee?.nome || "")}</strong>${mention ? `<em>${esc(mention)}</em>` : ""}</a></li>`;
  }).join("");

  return `<main id="conteudo" class="award-home"><section class="award-home-intro"><div class="award-shell award-home-grid"><div><h1 id="award-home-title">Quem faz a diferença em <em class="award-accent">Urânia</em></h1><p id="award-home-status" role="status" data-server-rendered="true">${esc(statusText)}</p><div class="award-home-actions" id="award-home-actions" data-server-rendered="true">${actionsHtml}</div></div><div class="award-home-art"><figure id="award-home-cover">${coverHtml}</figure><div id="award-home-tools">${toolsHtml}</div></div></div></section><section class="award-shell award-home-section" id="awards-home-winners" data-server-rendered="true"${announcedWinners.length ? "" : " hidden"}><h2>Vencedores <em class="award-accent">anunciados</em></h2><ul data-server-rendered="true">${winnersHtml}</ul><a class="award-history-link" href="/melhores-de-urania/hall/">Histórico dos vencedores</a></section><section class="award-shell award-home-section" id="award-past"${past.length ? "" : " hidden"}><h2>Edições anteriores</h2><div class="awards-editions-grid" id="awards-editions" data-server-rendered="true">${pastCards}</div></section>${faqSection("home")}</main>`;
}

function editionPhaseInfo(edition) {
  if (isIndicationOpen(edition)) return { label: "Indicações abertas", title: "Indique quem merece participar", text: `Período: ${formatPeriod(edition.indicacoes_inicio, edition.indicacoes_fim)}.`, href: "#indicacoes", cta: "Enviar indicação" };
  if (isVotingOpen(edition)) return { label: "Votação aberta", title: "Vote nos seus favoritos", text: `Período no site: ${formatPeriod(edition.votacao_inicio_site, edition.votacao_fim)}.`, href: `/melhores-de-urania/${edition.ano}/votacao/`, cta: "Participar da votação" };
  if (edition.status === "resultado_publicado" || (edition.status === "arquivada" && edition.resultado_publicado_em)) return { label: "Resultado publicado", title: "Confira os vencedores", text: "O resultado oficial desta edição já está disponível.", href: `/melhores-de-urania/${edition.ano}/resultados/`, cta: "Ver resultados" };
  if (Number(edition.ano) === 2026 && edition.status === "apuracao" && new Date(edition.divulgacao_em).getTime() === Date.parse("2026-11-23T13:00:00Z")) {
    return { label: "Divulgação dos vencedores", title: "Acompanhe os vencedores", text: "De 23 a 29 de novembro, às 10h, 15h e 20h, no horário de Brasília.", href: `/melhores-de-urania/${edition.ano}/resultados/`, cta: "Ver resultados" };
  }
  if (edition.status === "votacao_aberta" && edition.votacao_inicio_site && Date.now() < new Date(edition.votacao_inicio_site).getTime()) {
    return { label: "Votação no site em breve", text: `A votação pelo site começa em ${formatDate(edition.votacao_inicio_site)}.`, href: "#vote-area", cta: "Ver indicados" };
  }
  if (edition.votacao_fim && Date.now() > new Date(edition.votacao_fim).getTime()) {
    return { label: statusLabel(edition.status), text: "A votação terminou. Acompanhe a divulgação dos resultados desta edição.", href: `/melhores-de-urania/${edition.ano}/resultados/`, cta: "Ver resultados" };
  }
  return { label: statusLabel(edition.status), title: "Acompanhe a edição", text: "Veja as informações oficiais, regulamento, metodologia e categorias desta edição.", href: `/melhores-de-urania/${edition.ano}/regulamento/`, cta: "Ver regulamento" };
}

function renderEdition(edition, categories, nominees, guideLookup) {
  if (!edition) {
    return '<main id="conteudo"><section class="awards-section"><div class="award-shell"><div class="awards-empty">Edição não encontrada ou ainda não publicada.</div></div></section></main>';
  }
  const open = isVotingOpen(edition);
  const indicating = isIndicationOpen(edition);
  const year = encodeURIComponent(edition.ano);
  const cover = Number(edition.ano) === 2026 ? "/assets/melhores/assinatura-2026.png" : safeMedia(edition.imagem_capa_url);
  const phase = editionPhaseInfo(edition);
  const titleAccent = esc(edition.nome || `Melhores de Urânia ${edition.ano}`).replace(/Urânia/i, '<em class="award-accent">$&</em>');
  const primaryAction = phase.cta === "Ver regulamento" ? "" : `<a class="button button-primary" href="${phase.href}" data-awards-edition-cta data-edition-id="${esc(edition.id)}">${esc(phase.cta)}</a>`;
  const copyHtml = `<h1>${titleAccent}</h1><p>${esc(phase.text)}</p><div class="hero-actions">${primaryAction}<a class="button button-secondary" href="/melhores-de-urania/${year}/regulamento/" data-awards-edition-cta data-edition-id="${esc(edition.id)}">Regulamento</a><a class="button button-secondary" href="/melhores-de-urania/${year}/metodologia/" data-awards-edition-cta data-edition-id="${esc(edition.id)}">Metodologia</a><button class="button button-secondary" type="button" data-share-edition data-edition-id="${esc(edition.id)}">Compartilhar</button></div>`;
  const panelHtml = `${cover ? `<img src="${cover}" alt="" width="1600" height="807" decoding="async">` : ""}<span class="awards-chip">${esc(phase.label)}</span>`;

  const hubLinks = [
    {
      eyebrow: "Cronograma",
      title: "Fases da edição",
      text: Number(edition.ano) === 2026 && new Date(edition.divulgacao_em).getTime() === Date.parse("2026-11-23T13:00:00Z")
        ? "Votação encerrada. Divulgação dos vencedores de 23 a 29 de novembro, às 10h, 15h e 20h (horário de Brasília)."
        : [
            edition.indicacoes_inicio || edition.indicacoes_fim ? `Indicações: ${formatPeriod(edition.indicacoes_inicio, edition.indicacoes_fim)}` : "",
            edition.votacao_inicio || edition.votacao_fim ? `App: ${formatPeriod(edition.votacao_inicio, edition.votacao_fim)}` : "",
            edition.votacao_inicio_site || edition.votacao_fim ? `Site: ${formatPeriod(edition.votacao_inicio_site, edition.votacao_fim)}` : "",
            edition.divulgacao_em ? `Divulgação: ${formatDate(edition.divulgacao_em)}` : ""
          ].filter(Boolean).join(" · ") || "Cronograma em atualização."
    },
    {
      eyebrow: "Categorias",
      title: categories.length ? `${categories.length} categorias` : "Categorias",
      text: categories.length ? `${nominees.length} indicado${nominees.length === 1 ? "" : "s"} publicado${nominees.length === 1 ? "" : "s"} até agora.` : "As categorias serão exibidas quando estiverem disponíveis publicamente.",
      href: categories.length ? "#vote-area" : ""
    },
    { eyebrow: "Regras", title: "Regulamento", text: "Critérios, participação, prazos e regras oficiais da edição.", href: `/melhores-de-urania/${year}/regulamento/` },
    { eyebrow: "Apuração", title: "Metodologia", text: "Como os votos e pesos são considerados na premiação.", href: `/melhores-de-urania/${year}/metodologia/` }
  ];
  const hubHtml = `<div class="awards-hub-grid">${hubLinks.map(item => `<${item.href ? `a href="${item.href}"` : "article"} class="awards-hub-card"><span>${esc(item.eyebrow)}</span><strong>${esc(item.title)}</strong><small>${esc(item.text)}</small></${item.href ? "a" : "article"}>`).join("")}</div>`;

  const grouped = new Map(categories.map(category => [category.id, nominees.filter(item => item.categoria_id === category.id)]));
  const voteHtml = categories.length
    ? `<aside class="awards-category-nav" aria-label="Categorias">${categories.map((category, index) => `<button type="button" data-scroll-category="${esc(category.id)}" class="${index === 0 ? "active" : ""}"><span>${esc(category.nome)}</span><small>${(grouped.get(category.id) || []).length} indicado${(grouped.get(category.id) || []).length === 1 ? "" : "s"}</small></button>`).join("")}</aside><div class="awards-nominees">${categories.map(category => {
      const items = grouped.get(category.id) || [];
      const catHref = `/melhores-de-urania/${year}/categorias/${encodeURIComponent(category.slug)}/`;
      return `<section class="awards-nominee-group" id="categoria-${esc(category.id)}"><header><h3><a class="awards-link" href="${catHref}">${esc(category.nome)}</a></h3><p>${open ? esc(category.descricao || "Escolha seu indicado favorito.") : `${items.length} indicado${items.length === 1 ? "" : "s"}`}</p></header>${items.length ? `<div class="awards-nominee-grid" tabindex="0" role="region" aria-label="Indicados de ${esc(category.nome)}">${items.map(nominee => {
        const img = safeMedia(nominee.imagem_url, { width: 640, height: 640, quality: 78 });
        const guideHref = resolveGuideUrl(nominee, guideLookup);
        const initial = esc(nominee.nome.trim().charAt(0).toLocaleUpperCase("pt-BR") || "U");
        return `<article class="awards-nominee-card" data-awards-nominee-card data-edition-id="${esc(edition.id)}" data-category-id="${esc(category.id)}" data-nominee-id="${esc(nominee.id)}"><div class="edition-portrait">${img ? `<img src="${img}" alt="${esc(nominee.nome)}" width="640" height="640" loading="lazy" decoding="async">` : `<div class="awards-category-nominee-empty" aria-hidden="true">${initial}</div>`}</div><div class="awards-card-body"><h3>${esc(nominee.nome)}</h3>${guideHref ? `<a class="awards-guide-link" href="${guideHref}">Ver no Guia Comercial <span aria-hidden="true">→</span></a>` : ""}${open ? `<button class="button button-primary awards-vote-button" data-vote data-edition="${esc(edition.id)}" data-category="${esc(category.id)}" data-nominee="${esc(nominee.id)}" data-max-choices="1">Votar</button>` : ""}</div></article>`;
      }).join("")}</div>` : '<div class="awards-empty">Nenhum indicado publicado nesta categoria.</div>'}</section>`;
    }).join("")}</div>`
    : '<div class="awards-empty">Nenhuma categoria pública nesta edição.</div>';

  const indicationHtml = !indicating
    ? `<div class="awards-alert"><strong>Indicações fechadas.</strong><br>Período: ${esc(formatDate(edition.indicacoes_inicio))} até ${esc(formatDate(edition.indicacoes_fim))}.</div>`
    : `<div class="awards-alert">As indicações públicas estão abertas. Aguardando carregamento interativo do formulário.</div>`;

  const voteSectionHidden = !open && !nominees.length ? " hidden" : "";
  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="edition-copy" data-server-rendered="true">${copyHtml}</div><article class="awards-public-panel" id="edition-panel" data-server-rendered="true">${panelHtml}</article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Sobre a edição</h2></header><div id="edition-hub" class="awards-edition-hub" data-server-rendered="true">${hubHtml}</div></div></section><section class="awards-section"${voteSectionHidden}><div class="award-shell"><header class="awards-section-head"><h2>Conheça os <em class="award-accent">indicados</em></h2></header><div id="vote-area" aria-live="polite" data-server-rendered="true">${voteHtml}</div></div></section><section class="awards-section" id="indicacoes"><div class="award-shell"><header class="awards-section-head"><div><p class="award-eyebrow">Participe</p><h2>Indique quem faz a <em class="award-accent">diferença</em></h2></div><p id="indication-status-copy">${indicating ? "Escolha a categoria e informe quem merece participar. A equipe analisa antes de virar indicado oficial." : ""}</p></header><div id="indication-area" aria-live="polite" data-server-rendered="true">${indicationHtml}</div></div></section><p id="vote-status-copy" class="sr-only"></p>${faqSection("edition", edition.ano)}</main>`;
}

function renderCategory(edition, category, nominees, guideLookup, slugFallback) {
  if (!edition || !category) {
    return '<main id="conteudo"><section class="awards-section"><div class="award-shell"><div class="awards-empty">Categoria não encontrada.</div></div></section></main>';
  }
  const year = encodeURIComponent(edition.ano);
  const catSlug = encodeURIComponent(category.slug || slugFallback || "");
  const votingOpen = isVotingOpen(edition);
  const voteUrl = `/melhores-de-urania/${year}/votacao/${catSlug}/`;
  const editionUrl = `/melhores-de-urania/${year}/`;
  const sealHtml = Number(edition.ano) === 2026 ? '<img class="award-nominee-seal" src="/assets/melhores/indicado-2026.png" alt="Indicado em 2026" width="95" height="30" loading="lazy">' : "";
  const nomineesMarkup = nominees.length
    ? `<div class="awards-section-head awards-category-list-head"><div><p class="eyebrow">Indicados</p><h2>Participantes da <em class="award-accent">categoria</em></h2></div><p>${nominees.length} nome${nominees.length === 1 ? "" : "s"} publicado${nominees.length === 1 ? "" : "s"} nesta edição.</p></div><div class="awards-nominee-grid">${nominees.map(item => {
        const img = safeMedia(item.imagem_url, { width: 640, height: 380, quality: 78 });
        const guideHref = resolveGuideUrl(item, guideLookup);
        const initial = esc(item.nome.trim().charAt(0).toLocaleUpperCase("pt-BR") || "U");
        return `<article class="awards-nominee-card awards-category-nominee-card">${img ? `<img src="${img}" alt="${esc(item.nome)}" width="640" height="380" loading="lazy" decoding="async">` : `<div class="awards-category-nominee-empty" aria-hidden="true">${initial}</div>`}<div class="awards-card-body">${sealHtml}<h3>${esc(item.nome)}</h3>${item.descricao_curta ? `<p>${esc(item.descricao_curta)}</p>` : ""}${guideHref ? `<a class="awards-guide-link" href="${guideHref}">Ver no Guia Comercial <span aria-hidden="true">→</span></a>` : ""}</div></article>`;
      }).join("")}</div>`
    : '<div class="awards-empty">Nenhum indicado publicado nesta categoria.</div>';

  const isPublished = edition.status === "resultado_publicado" || (edition.status === "arquivada" && edition.resultado_publicado_em);
  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="category-copy" data-server-rendered="true"><span class="awards-public-badge">Categoria ${esc(edition.ano)}</span><h1><em class="award-accent">${esc(category.nome)}</em></h1><p>${esc(category.descricao || "Conheça os indicados desta categoria.")}</p><div class="hero-actions"><a class="button button-primary" href="${votingOpen ? voteUrl : isPublished ? `/melhores-de-urania/${year}/resultados/` : editionUrl}">${votingOpen ? "Votar nesta categoria" : isPublished ? "Ver resultados da edição" : "Ver edição"}</a><a class="button button-secondary" href="${isPublished ? editionUrl : `/melhores-de-urania/${year}/votacao/`}">${isPublished ? "Ver edição" : "Central da votação"}</a><button class="button button-secondary" type="button" data-share-category>Compartilhar</button></div></div><article class="awards-public-panel" id="category-panel" data-server-rendered="true"><p class="awards-edition-kicker">Melhores de Urânia ${esc(edition.ano)}</p><h2>${esc(category.nome)}</h2><div class="awards-status-line"><span class="awards-chip ${votingOpen ? "open" : "closed"}">${esc(statusLabel(edition.status))}</span><span class="awards-chip">${nominees.length} indicado${nominees.length === 1 ? "" : "s"}</span><span class="awards-chip">1 escolha por voto</span></div><p>${votingOpen ? `Votação aberta até ${esc(formatDate(edition.votacao_fim))}.` : "Esta página permanece como referência pública da categoria nesta edição."}</p><div class="awards-category-panel-actions"><a class="button button-primary" href="${votingOpen ? voteUrl : editionUrl}">${votingOpen ? "Votar agora" : "Ver página da edição"}</a><a class="button button-secondary" href="/melhores-de-urania/${year}/regulamento/">Regulamento</a><a class="button button-secondary" href="/melhores-de-urania/categorias/${catSlug}/">Histórico</a></div></article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Indicados</h2></header><div id="category-nominees" data-server-rendered="true">${nomineesMarkup}</div></div></section></main>`;
}

function renderPermanentCategory(rows) {
  if (!rows.length) {
    return '<main id="conteudo"><section class="awards-section"><div class="award-shell"><div class="awards-empty">Categoria não encontrada.</div></div></section></main>';
  }
  const category = rows[0];
  const yearsMarkup = rows.map(row => {
    const edition = row.melhores_edicoes || {};
    const img = safeMedia(row.imagem_url || edition.imagem_capa_url, { width: 640, height: 380, quality: 78 });
    const href = `/melhores-de-urania/${encodeURIComponent(edition.ano || "")}/categorias/${encodeURIComponent(row.slug || category.slug || "")}/`;
    return `<article class="awards-edition-card">${img ? `<img src="${img}" alt="${esc(row.nome)} ${esc(edition.ano || "")}" width="640" height="380" loading="lazy" decoding="async">` : ""}<div class="awards-card-body"><span class="awards-chip ${edition.status === "votacao_aberta" ? "open" : ""}">${esc(statusLabel(edition.status))}</span><h3>${esc(edition.nome || `Edição ${edition.ano || ""}`)}</h3><p>${esc(row.descricao || edition.descricao || "Categoria publicada nesta edição do Melhores de Urânia.")}</p><a class="button button-primary" href="${href}">Abrir categoria ${esc(edition.ano || "")}</a></div></article>`;
  }).join("");
  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="permanent-category-copy" data-server-rendered="true"><span class="awards-public-badge">Histórico da categoria</span><h1><em class="award-accent">${esc(category.nome)}</em></h1><p>${esc(category.descricao || "Confira o histórico desta categoria e acompanhe os nomes que ajudam a movimentar Urânia.")}</p><div class="hero-actions"><button class="button button-primary" type="button" data-share-category>Compartilhar categoria</button><a class="button button-secondary" href="/melhores-de-urania/">Ver prêmio</a></div></div><article class="awards-public-panel" id="permanent-category-panel" data-server-rendered="true"><h2>${rows.length} ${rows.length === 1 ? "edição" : "edições"}</h2><p>Histórico público e organizado para acompanhar a evolução desta categoria ao longo dos anos.</p><div class="awards-status-line"><span class="awards-chip">Mais recente: ${esc(rows[0]?.melhores_edicoes?.ano || "")}</span><span class="awards-chip">Categoria permanente</span></div></article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Histórico da categoria</h2></header><div id="permanent-category-years" class="awards-editions-grid" data-server-rendered="true">${yearsMarkup}</div></div></section></main>`;
}

function buildWinnerCard(row, winsByKey, edition, hall = false) {
  const nominee = row.melhores_indicados || {};
  const name = nominee.nome || nominee.guia_comercial?.nome || "Indicado";
  const img = safeMedia(nominee.imagem_url || nominee.guia_comercial?.imagem_url);
  const category = row?.melhores_categorias?.nome || "Categoria";
  const initial = esc(name.trim().charAt(0).toLocaleUpperCase("pt-BR") || "U");
  const mention = mencaoPublica(row);
  const profileUrl = row.indicado_id ? `/melhores-de-urania/${encodeURIComponent(edition.ano)}/vencedores/${encodeURIComponent(winnerSlug(row))}/` : "";
  const place = nominee.turismo;
  const tourismUrl = place?.status === "publicado" && place?.slug ? `/turismo/${encodeURIComponent(place.slug)}` : "";
  const key = nominee.guia_comercial_id || nominee.turismo_id || nominee.turismo?.id || row.indicado_id || "";
  const wins = (key && winsByKey.get(key)) || [];
  const years = [...new Set(wins.map(w => Number(w?.melhores_edicoes?.ano || edition.ano)).filter(Boolean))].sort((a, b) => a - b);
  const historyLabel = years.length === 2 ? `Bicampeão (${years.join(" · ")})`
    : years.length === 3 ? `Tricampeão (${years.join(" · ")})`
    : years.length > 3 ? `Vencedor em ${years.length} edições`
    : wins.length > 1 ? `${wins.length} conquistas na edição ${edition.ano}`
    : Number(edition.ano) === 2026 ? "Vencedor da primeira edição" : `Vencedor da edição ${edition.ano}`;

  return `<article class="awards-winner-card${profileUrl ? " is-clickable" : ""}"><div class="awards-winner-media"><div class="awards-winner-photo"><span class="awards-winner-initial" aria-hidden="true">${initial}</span>${img ? `<img src="${img}" alt="${esc(name)}" loading="lazy" decoding="async" width="640" height="480">` : ""}</div><img class="award-winner-seal" src="/assets/melhores/vencedor.png" alt="Vencedor" width="54" height="54" loading="lazy"></div><div class="awards-winner-body"><p class="awards-winner-category">${esc(category)}</p><h3>${profileUrl ? `<a class="awards-winner-profile-link" href="${profileUrl}" aria-label="Conhecer ${esc(name)}, vencedor de ${esc(category)} em ${edition.ano}">${esc(name)}</a>` : esc(name)}</h3>${mention ? `<p><em>${esc(mention)}</em></p>` : ""}${hall && tourismUrl ? `<a class="awards-winner-guide-link" href="${tourismUrl}">Ver atrativo em Turismo <span aria-hidden="true">→</span></a>` : ""}<div class="awards-winner-history"><strong>${esc(historyLabel)}</strong><span>Conhecer vencedor${hall && profileUrl ? ' <i aria-hidden="true">→</i>' : ""}</span></div></div></article>`;
}

function renderResults(edition, results, history, guideLookup, yearFallback) {
  if (!edition) {
    return '<main id="conteudo"><section class="awards-section"><div class="award-shell"><div class="awards-empty">Edição não encontrada ou ainda não publicada.</div></div></section></main>';
  }
  const published = resultsArePublished(edition, results);
  const titleAccent = esc(edition.nome || `Melhores de Urânia ${edition.ano}`).replace(/Urânia/i, '<em class="award-accent">$&</em>');
  const year = encodeURIComponent(edition.ano || yearFallback);
  if (!published) {
    const endedOrCounting = ["votacao_encerrada", "apuracao"].includes(edition.status);
    const copyHtml = endedOrCounting
      ? `<span class="awards-public-badge">Votação encerrada</span><h1>Obrigado por <em class="award-accent">fazer parte</em>.</h1><p>A votação do ${esc(edition.nome)} terminou. Nossa equipe está conferindo os votos e preparando a divulgação dos vencedores.</p><div class="hero-actions"><a class="button button-secondary" href="/melhores-de-urania/${year}/">Acompanhar a edição</a></div>`
      : `<span class="awards-public-badge">${esc(statusLabel(edition.status))}</span><h1>${titleAccent}</h1><p>Os resultados desta edição ainda não estão disponíveis. A divulgação oficial acontecerá depois da apuração.</p><div class="hero-actions"><a class="button button-secondary" href="/melhores-de-urania/${year}/">Acompanhar edição</a></div>`;
    const panelHtml = `<h2>Edição ${esc(edition.ano)}</h2><p>Assim que os resultados forem publicados, os vencedores de cada categoria aparecerão aqui.</p><div class="awards-status-line"><span class="awards-chip">${esc(statusLabel(edition.status))}</span></div>`;
    const listHtml = '<div class="awards-empty">Nenhum resultado oficial publicado para esta edição.</div>';
    return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="results-copy" data-server-rendered="true">${copyHtml}</div><article class="awards-public-panel" id="results-panel" data-server-rendered="true">${panelHtml}</article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Resultados</h2></header><div id="results-list" data-server-rendered="true">${listHtml}</div></div></section></main>`;
  }

  const partial = edition.status === "apuracao";
  const publishedAt = results.find(row => row.publicado_em)?.publicado_em || edition.resultado_publicado_em;
  const winners = results.filter(row => row.vencedor);
  const winsByKey = new Map();
  (history.length ? history : winners).forEach(row => {
    const key = row?.melhores_indicados?.guia_comercial_id || row?.melhores_indicados?.turismo_id || row?.melhores_indicados?.turismo?.id || row?.indicado_id || "";
    if (!key) return;
    if (!winsByKey.has(key)) winsByKey.set(key, []);
    winsByKey.get(key).push(row);
  });
  const grouped = new Map();
  results.forEach(row => {
    if (!grouped.has(row.categoria_id)) grouped.set(row.categoria_id, []);
    grouped.get(row.categoria_id).push(row);
  });
  const showVotes = !partial && edition.mostrar_votos_publicamente === true;
  const rankingHtml = partial ? "" : `<section class="awards-results-ranking"><div class="awards-section-head compact"><div><p class="eyebrow">Apuração</p><h2>Resultado completo por categoria</h2></div><p>Ranking oficial preservado como snapshot histórico da edição.</p></div><div class="awards-ranking-grid">${[...grouped.values()].map(rows => `<section class="awards-ranking-group"><header><div><p class="eyebrow">Categoria</p><h3>${esc(rows[0]?.melhores_categorias?.nome || "Categoria")}</h3></div><span>${rows.length} indicado${rows.length === 1 ? "" : "s"}</span></header><ol class="awards-ranking-list">${rows.map(row => {
    const name = row?.melhores_indicados?.nome || row?.melhores_indicados?.guia_comercial?.nome || "Indicado";
    const guideHref = resolveGuideUrl(row, guideLookup);
    const votes = Number(row.votos_site || 0) + Number(row.votos_instagram || 0);
    const scorePart = row.pontuacao_final !== null && row.pontuacao_final !== undefined && Number.isFinite(Number(row.pontuacao_final))
      ? `${Number(row.pontuacao_final).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% · `
      : "";
    return `<li class="awards-ranking-item ${row.vencedor ? "is-winner" : ""}"><span class="awards-ranking-position">${Number(row.colocacao)}º</span><div><strong>${guideHref ? `<a href="${guideHref}">${esc(name)}</a>` : esc(name)}</strong><small>${row.vencedor ? "Vencedor" : "Indicado"} no resultado oficial</small></div>${showVotes ? `<span class="awards-ranking-score">${scorePart}${votes.toLocaleString("pt-BR")} voto${votes === 1 ? "" : "s"}</span>` : ""}</li>`;
  }).join("")}</ol></section>`).join("")}</div><p class="awards-results-more"><a href="/melhores-de-urania/hall/">Ver o Hall de todas as edições →</a></p></section>`;

  const copyHtml = `<span class="awards-public-badge">${partial ? "Divulgação em andamento" : "Resultado oficial"}</span><h1>${titleAccent}</h1><p>${partial ? "Os vencedores são anunciados aos poucos, nos horários oficiais. Confira as categorias já divulgadas." : esc(edition.descricao || "Conheça os nomes reconhecidos pela comunidade nesta edição do Melhores de Urânia.")}</p><div class="hero-actions"><button class="button button-primary" type="button" data-share-results>Compartilhar resultados</button><a class="button button-secondary" href="/melhores-de-urania/${year}/">Ver edição</a></div>`;
  const panelHtml = `<h2>Edição ${esc(edition.ano)}</h2><p>${partial ? "Acompanhe as novas categorias anunciadas a cada dia." : "Resultado oficial preservado no histórico da premiação."}</p><div class="awards-status-line"><span class="awards-chip open">${partial ? "Divulgação em andamento" : "Resultado publicado"}</span>${!partial && publishedAt ? `<span class="awards-chip">Publicado em ${esc(formatDate(publishedAt, { dateStyle: "long" }))}</span>` : ""}</div>`;
  const listHtml = `<section class="awards-results-summary" aria-label="Resumo dos resultados"><div><p class="eyebrow">Resultado oficial</p><h2>Hall dos vencedores ${esc(edition.ano)}</h2><p>Um registro histórico das empresas, profissionais e projetos reconhecidos pela comunidade em cada categoria.</p></div><dl><div><dt>Vencedores</dt><dd>${winners.length}</dd></div><div><dt>Categorias</dt><dd>${grouped.size}</dd></div><div><dt>Publicado</dt><dd>${esc(formatDate(publishedAt, { dateStyle: "long" }))}</dd></div></dl></section><section class="awards-winners-hall" id="hall-dos-vencedores">${winners.length ? winners.map(row => buildWinnerCard(row, winsByKey, edition)).join("") : '<div class="awards-empty">Nenhum vencedor publicado ainda.</div>'}</section>${rankingHtml}`;
  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="results-copy" data-server-rendered="true">${copyHtml}</div><article class="awards-public-panel" id="results-panel" data-server-rendered="true">${panelHtml}</article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Resultados</h2></header><div id="results-list" data-server-rendered="true">${listHtml}</div></div></section></main>`;
}

function renderHall(publishedEditions, guideLookup) {
  const allWinners = publishedEditions.flatMap(({ edition, results }) =>
    results.filter(row => row.vencedor).map(row => ({ ...row, melhores_edicoes: { ano: edition.ano } }))
  );
  const winsByKey = new Map();
  allWinners.forEach(row => {
    const key = row?.melhores_indicados?.guia_comercial_id || row?.melhores_indicados?.turismo_id || row?.melhores_indicados?.turismo?.id || row?.indicado_id || "";
    if (!key) return;
    if (!winsByKey.has(key)) winsByKey.set(key, []);
    winsByKey.get(key).push(row);
  });
  let listHtml = '<div class="awards-empty">Ainda não há vencedores publicados. O Hall será aberto após a divulgação oficial dos resultados.</div>';
  if (allWinners.length) {
    const buttons = publishedEditions.map(({ edition }, index) => {
      const thumb = safeMedia(edition.imagem_capa_url || (Number(edition.ano) === 2026 ? "/assets/melhores/hall-2026.png" : "/assets/melhores/simbolo.png"), { width: 160, height: 100, quality: 78 });
      return `<button type="button" data-award-year="${esc(edition.ano)}" aria-controls="award-year-${esc(edition.ano)}" aria-pressed="${index === 0}"><span class="award-year-cover"><img src="${thumb}" alt="${esc(edition.nome)}" width="80" height="50" loading="lazy" decoding="async"></span><span><strong>${esc(edition.ano)}</strong><small>${Number(edition.ano) === 2026 ? "Primeira edição" : esc(edition.nome)}</small></span></button>`;
    }).join("");
    const years = publishedEditions.map(({ edition, results }, index) => {
      const groups = new Map();
      results.forEach(row => {
        if (!groups.has(row.categoria_id)) groups.set(row.categoria_id, []);
        groups.get(row.categoria_id).push(row);
      });
      const categoriesHtml = [...groups.values()].map(rows => {
        const winners = rows.filter(row => row.vencedor);
        const nominees = edition.status === "apuracao" ? [] : rows.filter(row => !row.vencedor);
        return `<section class="award-archive-category"><h3 class="award-archive-label">${esc(rows[0]?.melhores_categorias?.nome || "Categoria")}</h3><div class="award-archive-entries">${winners.map(row => buildWinnerCard(row, winsByKey, edition, true)).join("")}${nominees.length ? `<div class="award-archive-nominees"><h4>Demais indicados</h4><ul>${nominees.map(row => `<li>${esc(row?.melhores_indicados?.nome || row?.melhores_indicados?.guia_comercial?.nome || "Indicado")}</li>`).join("")}</ul></div>` : ""}</div></section>`;
      }).join("");
      return `<section class="awards-hall-year" id="award-year-${esc(edition.ano)}" aria-labelledby="awards-hall-${esc(edition.ano)}"${index ? " hidden" : ""}><header class="awards-hall-year-head"><div><p class="eyebrow">Edição oficial</p><h2 id="awards-hall-${esc(edition.ano)}">${esc(edition.ano)}</h2></div><a class="button button-secondary" href="/melhores-de-urania/${encodeURIComponent(edition.ano)}/resultados/">Ver resultados da edição <span aria-hidden="true">→</span></a></header><div class="award-hall-grid">${categoriesHtml}</div></section>`;
    }).join("");
    listHtml = `<div class="award-year-select" role="group" aria-label="Ano da edição">${buttons}</div>${years}`;
  }

  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="hall-copy" data-server-rendered="true"><span class="awards-public-badge">Histórico oficial</span><h1>Hall dos <em class="award-accent">vencedores</em></h1><p>Revisite quem foi reconhecido em cada edição do Melhores de Urânia.</p><div class="hero-actions"><a class="button button-secondary" href="/melhores-de-urania/">Ver premiação</a></div></div><article class="awards-public-panel" id="hall-panel" data-server-rendered="true"><img src="/assets/melhores/hall-2026.png" width="3510" height="1770" alt="Arte oficial do Hall dos Vencedores — Melhores de Urânia"></article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Edições publicadas</h2></header><div id="hall-list" data-server-rendered="true">${listHtml}</div></div></section></main>`;
}

function renderWinner(edition, winner, history, guideLookup, yearFallback, idFallback) {
  const year = edition?.ano || yearFallback;
  if (!edition || !winner) {
    return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="winner-copy" data-server-rendered="true"><span class="awards-public-badge">Melhores de Urânia ${esc(year)}</span><h1>Vencedor ainda não disponível</h1><p>Este perfil será exibido somente após a divulgação oficial do resultado.</p></div><article class="awards-public-panel" id="winner-panel" data-server-rendered="true"><h2>Edição ${esc(year)}</h2><p>Acompanhe a premiação e suas etapas na página oficial da edição.</p><a href="/melhores-de-urania/${encodeURIComponent(year)}/">Ver edição →</a></article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Perfil do vencedor</h2></header><div id="winner-content" data-server-rendered="true"><div class="awards-empty">Nenhum perfil de vencedor publicado neste endereço.</div></div></div></section></main>`;
  }
  const nominee = winner.melhores_indicados || {};
  const name = nominee.nome || nominee.guia_comercial?.nome || "Vencedor";
  const category = winner.melhores_categorias?.nome || "Categoria";
  const mention = mencaoPublica(winner);
  const description = nominee.descricao_curta || winner.criterio_aplicado || nominee.guia_comercial?.categoria_nome || "Resultado oficial da categoria.";
  const img = safeMedia(nominee.imagem_url || nominee.guia_comercial?.imagem_url);
  const initial = esc(name.trim().charAt(0).toLocaleUpperCase("pt-BR") || "U");
  const guideHref = resolveGuideUrl(winner, guideLookup);
  const place = nominee.turismo;
  const tourismHref = place?.status === "publicado" && place?.slug ? `/turismo/${encodeURIComponent(place.slug)}` : "";
  const key = nominee.guia_comercial_id || nominee.turismo_id || nominee.turismo?.id || winner.indicado_id || "";
  const otherWins = key ? history.filter(row => (row?.melhores_indicados?.guia_comercial_id || row?.melhores_indicados?.turismo_id || row?.melhores_indicados?.turismo?.id || row?.indicado_id) === key && row.id !== winner.id) : [];

  const copyHtml = `<span class="awards-public-badge">Vencedor ${esc(year)}</span><h1>${esc(name)}</h1><p>${esc(category)} · Melhores de Urânia ${esc(year)}</p><div class="hero-actions"><a class="button button-secondary" href="/melhores-de-urania/${encodeURIComponent(year)}/resultados/">Ver resultado da edição</a></div>`;
  const panelHtml = `<h2>Reconhecimento <em>oficial</em></h2><p>Um registro permanente da conquista nesta edição da premiação.</p><div class="awards-status-line"><span class="awards-chip">${esc(category)}</span>${winner.publicado_em ? `<span class="awards-chip">Publicado em ${esc(formatDate(winner.publicado_em, { dateStyle: "long" }))}</span>` : ""}</div>`;
  const contentHtml = `<article class="awards-winner-profile"><div class="awards-winner-photo"><span class="awards-winner-initial" aria-hidden="true">${initial}</span>${img ? `<img src="${img}" alt="${esc(name)}" loading="eager" decoding="async" width="640" height="640">` : ""}</div><div class="awards-winner-profile-body"><p class="eyebrow">Vencedor da edição ${esc(year)}</p><h2>${esc(name)}</h2>${mention ? `<p><em>${esc(mention)}</em></p>` : ""}<p>${esc(description)}</p><div class="awards-winner-profile-links">${tourismHref ? `<a class="button button-primary" href="${tourismHref}">Ver atrativo em Turismo</a>` : ""}${guideHref ? `<a class="button button-primary" href="${guideHref}">Ver no Guia Comercial</a>` : ""}<a class="button button-secondary" href="/melhores-de-urania/hall/">Hall dos vencedores</a></div></div></article>${otherWins.length ? `<section class="awards-winner-other"><h2>Outras conquistas</h2><ul>${otherWins.map(row => `<li><a href="/melhores-de-urania/${encodeURIComponent(row.melhores_edicoes?.ano || year)}/vencedores/${encodeURIComponent(winnerSlug(row))}/">${esc(row.melhores_categorias?.nome || "Categoria")} · ${esc(row.melhores_edicoes?.ano || "")} →</a></li>`).join("")}</ul></section>` : ""}`;
  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="winner-copy" data-server-rendered="true">${copyHtml}</div><article class="awards-public-panel" id="winner-panel" data-server-rendered="true">${panelHtml}</article></div></section><section class="awards-section"><div class="award-shell"><header class="awards-section-head"><h2>Perfil do vencedor</h2></header><div id="winner-content" data-server-rendered="true">${contentHtml}</div></div></section></main>`;
}

function renderRules(edition, yearFallback) {
  if (!edition) return '<main id="conteudo"><section class="awards-section"><div class="award-shell"><article id="rules-content" class="awards-document" data-server-rendered="true">Edição não encontrada.</article></div></section></main>';
  const year = edition.ano || yearFallback;
  const fallback = Number(year) === 2026 ? OFFICIAL_REGULAMENTO_2026 : "";
  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="rules-copy" data-server-rendered="true"><span class="awards-public-badge">${esc(edition.nome)}</span><h1>Regulamento <em class="award-accent">oficial</em></h1><p>Consulte as regras de participação e os prazos desta edição.</p></div><article class="awards-public-panel" id="rules-panel" data-server-rendered="true"><h2>Período de votação</h2><p>${edition.votacao_inicio ? esc(formatDate(edition.votacao_inicio, { dateStyle: "medium", timeStyle: "short" })) : "a definir"} até ${edition.votacao_fim ? esc(formatDate(edition.votacao_fim, { dateStyle: "medium", timeStyle: "short" })) : "a definir"}</p><p>${esc(String(edition.status || "").replaceAll("_", " "))}</p><div class="hero-actions"><a class="button button-secondary" href="/melhores-de-urania/${encodeURIComponent(year)}/">Ver edição</a><a class="button button-secondary" href="/melhores-de-urania/${encodeURIComponent(year)}/metodologia/">Metodologia</a></div></article></div></section><section class="awards-section"><div class="award-shell"><article id="rules-content" class="awards-document" data-server-rendered="true">${renderOfficialDocument(edition.regulamento, fallback)}</article></div></section></main>`;
}

function renderMethod(edition, yearFallback) {
  if (!edition) return '<main id="conteudo"><section class="awards-section"><div class="award-shell"><article id="method-content" class="awards-document" data-server-rendered="true">Edição não encontrada.</article></div></section></main>';
  const year = edition.ano || yearFallback;
  const fallback = Number(year) === 2026 ? OFFICIAL_METODOLOGIA_2026 : "";
  return `<main id="conteudo"><section class="awards-public-hero"><div class="award-shell awards-public-grid"><div class="awards-public-copy" id="method-copy" data-server-rendered="true"><span class="awards-public-badge">${esc(edition.nome)}</span><h1>Metodologia de <em class="award-accent">apuração</em></h1><p>Entenda como os votos de cada canal entram no resultado.</p></div><article class="awards-public-panel" id="method-panel" data-server-rendered="true"><h2>Pesos da edição</h2><p><strong>${Number(edition.peso_site || 0)}%</strong> · Site e aplicativo</p><p><strong>${Number(edition.peso_instagram || 0)}%</strong> · Enquetes</p><p>Percentual de votos do canal × peso do canal.</p><div class="hero-actions"><a class="button button-secondary" href="/melhores-de-urania/${encodeURIComponent(year)}/resultados/">Ver resultados</a><a class="button button-secondary" href="/melhores-de-urania/${encodeURIComponent(year)}/regulamento/">Regulamento</a></div></article></div></section><section class="awards-section"><div class="award-shell"><article id="method-content" class="awards-document" data-server-rendered="true">${renderOfficialDocument(edition.metodologia, fallback)}</article></div></section></main>`;
}

async function renderAwardsSsr({ mode, year, slug, editions, edition, category, rows }) {
  const header = renderHeader(mode, year || edition?.ano || "");
  const safeRows = (table, params) => rows(table, params).catch(() => []);
  const safeAllRows = async (table, params, pageSize = 1000) => {
    const all = [];
    for (let offset = 0; offset < 10000; offset += pageSize) {
      const chunk = await safeRows(table, { ...params, limit: String(pageSize), offset: String(offset) });
      all.push(...chunk);
      if (chunk.length < pageSize) break;
    }
    return all;
  };
  const needGuides = ["award-edition", "award-category", "award-results", "award-hall", "award-winner"].includes(mode);
  const guidesPromise = needGuides
    ? safeAllRows("guia_comercial", { select: "id,slug,nome", status: "eq.publicado", order: "id.asc" })
    : Promise.resolve([]);

  if (mode === "award-home") {
    const allEditions = editions.length ? editions : await safeRows("melhores_edicoes", {
      select: "id,nome,ano,slug,descricao,imagem_capa_url,status,indicacoes_inicio,indicacoes_fim,votacao_inicio,votacao_inicio_site,votacao_fim,divulgacao_em,resultado_publicado_em",
      status: "in.(indicacoes_abertas,indicacoes_encerradas,votacao_aberta,votacao_encerrada,apuracao,resultado_publicado,arquivada)",
      order: "ano.desc"
    });
    const active = allEditions.find(item => item.status === "indicacoes_abertas" || item.status === "votacao_aberta") || allEditions[0];
    const announcedWinners = active && ["apuracao", "resultado_publicado", "arquivada"].includes(active.status)
      ? (await safeRows("rpc/melhores_listar_resultados_publicos", {
          p_edicao: active.id,
          p_somente_vencedores: "true",
          order: "publicado_em.desc"
        })).filter(row => row.vencedor && row.publicado)
      : [];
    return {
      html: header + renderHome(allEditions, announcedWinners) + FOOTER,
      bootstrap: { mode, editions: allEditions },
      structuredContext: { editions: allEditions }
    };
  }

  if (mode === "award-voting") {
    const title = category ? `Votação — ${category.nome}` : `Votação do ${edition.nome}`;
    const editionUrl = `/melhores-de-urania/${encodeURIComponent(year)}/`;
    const content = `<h1>${esc(title)}</h1><p>${esc(votingDescription(edition, category))}</p><a class="button button-secondary" href="${editionUrl}">Ver edição</a>`;
    return { html: header + `<main id="conteudo"><section class="awards-section"><div class="award-shell" id="awards-voting-root">${content}</div></section></main>` + FOOTER };
  }

  if (mode === "award-edition") {
    const [categories, nominees, guides] = await Promise.all([
      edition?.id ? safeRows("melhores_categorias", { select: "id,edicao_id,nome,slug,descricao,imagem_url,ordem,status,permite_indicacao_publica,max_escolhas", edicao_id: `eq.${edition.id}`, order: "ordem.asc,nome.asc" }) : Promise.resolve([]),
      edition?.id ? safeRows("melhores_indicados", { select: "id,edicao_id,categoria_id,nome,slug,imagem_url,descricao_curta,status,ordem,aprovado,guia_comercial_id", edicao_id: `eq.${edition.id}`, order: "ordem.asc,nome.asc" }) : Promise.resolve([]),
      guidesPromise
    ]);
    const lookup = buildGuideLookup(guides);
    return {
      html: header + renderEdition(edition, categories, nominees, lookup) + FOOTER,
      bootstrap: { mode, edition, categories, nominees, guideSlugs: Object.fromEntries(lookup.byId), guideNames: Object.fromEntries(lookup.bySlug) },
      structuredContext: { categories, nominees, guideLookup: lookup }
    };
  }

  if (mode === "award-category") {
    const [nominees, guides] = await Promise.all([
      edition?.id && category?.id ? safeRows("melhores_indicados", { select: "id,edicao_id,categoria_id,nome,slug,imagem_url,descricao_curta,status,ordem,aprovado,guia_comercial_id", edicao_id: `eq.${edition.id}`, categoria_id: `eq.${category.id}`, order: "ordem.asc,nome.asc" }) : Promise.resolve([]),
      guidesPromise
    ]);
    const lookup = buildGuideLookup(guides);
    return {
      html: header + renderCategory(edition, category, nominees, lookup, slug) + FOOTER,
      bootstrap: { mode, edition, category, nominees, guideSlugs: Object.fromEntries(lookup.byId), guideNames: Object.fromEntries(lookup.bySlug) },
      structuredContext: { nominees, guideLookup: lookup }
    };
  }

  if (mode === "award-permanent-category") {
    const historyRows = slug ? await safeRows("melhores_categorias", {
      select: "id,edicao_id,nome,slug,descricao,imagem_url,ordem,status,atualizado_em,melhores_edicoes!inner(id,nome,ano,slug,descricao,imagem_capa_url,status,atualizado_em)",
      slug: `eq.${slug}`,
      "melhores_edicoes.status": "in.(indicacoes_abertas,indicacoes_encerradas,votacao_aberta,votacao_encerrada,apuracao,resultado_publicado,arquivada)",
      order: "atualizado_em.desc"
    }) : [];
    const sorted = [...historyRows].sort((a, b) => Number(b.melhores_edicoes?.ano || 0) - Number(a.melhores_edicoes?.ano || 0));
    return {
      html: header + renderPermanentCategory(sorted) + FOOTER,
      bootstrap: { mode, rows: sorted },
      structuredContext: { historyRows: sorted }
    };
  }

  if (mode === "award-results") {
    const [results, history, guides] = await Promise.all([
      edition?.id ? safeRows("rpc/melhores_listar_resultados_publicos", { p_edicao: edition.id, p_somente_vencedores: "false", order: "categoria_id.asc,colocacao.asc" }) : Promise.resolve([]),
      safeRows("rpc/melhores_listar_resultados_publicos", { p_somente_vencedores: "true", order: "edicao_id.asc,categoria_id.asc" }),
      guidesPromise
    ]);
    const lookup = buildGuideLookup(guides);
    return {
      html: header + renderResults(edition, results, history, lookup, year) + FOOTER,
      bootstrap: { mode, edition, results, history, guideSlugs: Object.fromEntries(lookup.byId), guideNames: Object.fromEntries(lookup.bySlug) },
      structuredContext: { results }
    };
  }

  if (mode === "award-hall") {
    const completeEditions = (editions || [])
      .filter(item => ["apuracao", "resultado_publicado", "arquivada"].includes(item.status))
      .sort((a, b) => Number(b.ano) - Number(a.ano));
    const [loaded, guides] = await Promise.all([
      Promise.all(completeEditions.map(async ed => ({
        edition: ed,
        results: await safeRows("rpc/melhores_listar_resultados_publicos", { p_edicao: ed.id, p_somente_vencedores: "false", order: "categoria_id.asc,colocacao.asc" })
      }))),
      guidesPromise
    ]);
    const published = loaded.filter(item => resultsArePublished(item.edition, item.results));
    const lookup = buildGuideLookup(guides);
    return {
      html: header + renderHall(published, lookup) + FOOTER,
      bootstrap: { mode, published },
      structuredContext: { published }
    };
  }

  if (mode === "award-winner") {
    const [results, history, guides] = await Promise.all([
      edition?.id ? safeRows("rpc/melhores_listar_resultados_publicos", { p_edicao: edition.id, p_somente_vencedores: "false", order: "categoria_id.asc,colocacao.asc" }) : Promise.resolve([]),
      safeRows("rpc/melhores_listar_resultados_publicos", { p_somente_vencedores: "true", order: "edicao_id.asc,categoria_id.asc" }),
      guidesPromise
    ]);
    const published = edition && resultsArePublished(edition, results);
    const winner = published ? findWinner(results.filter(row => row.vencedor), slug) : null;
    const lookup = buildGuideLookup(guides);
    return {
      html: header + renderWinner(edition, winner, history, lookup, year, slug) + FOOTER,
      bootstrap: { mode, edition, winner },
      structuredContext: { winner }
    };
  }

  if (mode === "award-rules") {
    return {
      html: header + renderRules(edition, year) + FOOTER,
      bootstrap: { mode, edition }
    };
  }

  if (mode === "award-method") {
    return {
      html: header + renderMethod(edition, year) + FOOTER,
      bootstrap: { mode, edition }
    };
  }

  return null;
}

function buildAwardStructuredData({
  mode,
  year,
  slug,
  editions = [],
  edition,
  category,
  categories = [],
  nominees = [],
  historyRows = [],
  results = [],
  published = [],
  winner,
  guideLookup = { byId: new Map(), bySlug: new Map() },
  title,
  description,
  url,
  image
}) {
  const safeYear = encodeURIComponent(edition?.ano || year || "");
  const canonicalUrl = url || `${DOMAIN}/melhores-de-urania/`;
  const crumbs = [
    ["Início", `${DOMAIN}/`],
    ["Melhores de Urânia", `${DOMAIN}/melhores-de-urania/`]
  ];
  if (mode === "award-hall") {
    crumbs.push(["Hall dos vencedores", canonicalUrl]);
  } else if (mode === "award-permanent-category") {
    crumbs.push([category?.nome || historyRows[0]?.nome || slug || "Categoria", canonicalUrl]);
  } else if (mode !== "award-home" && safeYear) {
    const editionUrl = `${DOMAIN}/melhores-de-urania/${safeYear}/`;
    crumbs.push([edition?.nome || `Edição ${edition?.ano || year}`, editionUrl]);
    if (mode === "award-category") crumbs.push([category?.nome || slug || "Categoria", canonicalUrl]);
    else if (mode === "award-results") crumbs.push(["Resultados", canonicalUrl]);
    else if (mode === "award-rules") crumbs.push(["Regulamento", canonicalUrl]);
    else if (mode === "award-method") crumbs.push(["Metodologia", canonicalUrl]);
    else if (mode === "award-voting") {
      crumbs.push(["Votação", `${editionUrl}votacao/`]);
      if (category?.nome || slug) crumbs.push([category?.nome || slug, canonicalUrl]);
    } else if (mode === "award-winner") {
      crumbs.push(["Resultados", `${editionUrl}resultados/`]);
      crumbs.push([winner?.melhores_indicados?.nome || "Vencedor", canonicalUrl]);
    }
  }

  const breadcrumb = {
    "@type": "BreadcrumbList",
    "@id": `${canonicalUrl}#breadcrumb`,
    itemListElement: crumbs.map(([name, item], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item
    }))
  };

  let listEntries = [];
  let listName = "";
  if (mode === "award-home" && editions.length) {
    listName = "Edições do Melhores de Urânia";
    listEntries = editions.slice(0, 20).map(item => ({
      name: item.nome || `Melhores de Urânia ${item.ano}`,
      url: `${DOMAIN}/melhores-de-urania/${encodeURIComponent(item.ano)}/`
    }));
  } else if (mode === "award-edition" && categories.length) {
    listName = `Categorias — ${edition?.nome || `Melhores de Urânia ${year}`}`;
    listEntries = categories.slice(0, 40).map(item => ({
      name: item.nome,
      url: `${DOMAIN}/melhores-de-urania/${safeYear}/categorias/${encodeURIComponent(item.slug)}/`
    }));
  } else if (mode === "award-category" && nominees.length) {
    listName = `Indicados — ${category?.nome || slug}`;
    listEntries = nominees.slice(0, 40).map((item, index) => {
      const guidePath = resolveGuideUrl(item, guideLookup);
      return {
        name: item.nome,
        url: guidePath ? `${DOMAIN}${guidePath}` : `${canonicalUrl}#indicado-${index + 1}`
      };
    });
  } else if (mode === "award-permanent-category" && historyRows.length) {
    listName = `Edições da categoria ${category?.nome || historyRows[0]?.nome || slug}`;
    listEntries = historyRows.slice(0, 20).map(row => ({
      name: row.melhores_edicoes?.nome || `${row.nome} ${row.melhores_edicoes?.ano || ""}`.trim(),
      url: `${DOMAIN}/melhores-de-urania/${encodeURIComponent(row.melhores_edicoes?.ano || "")}/categorias/${encodeURIComponent(row.slug || slug)}/`
    }));
  } else if (mode === "award-results" && results.length) {
    const winners = results.filter(row => row.vencedor);
    if (winners.length) {
      listName = `Vencedores — ${edition?.nome || `Melhores de Urânia ${year}`}`;
      listEntries = winners.slice(0, 40).map(row => ({
        name: `${row.melhores_indicados?.nome || row.melhores_indicados?.guia_comercial?.nome || "Vencedor"} (${row.melhores_categorias?.nome || "Categoria"})`,
        url: row.indicado_id ? `${DOMAIN}/melhores-de-urania/${safeYear}/vencedores/${encodeURIComponent(winnerSlug(row))}/` : canonicalUrl
      }));
    }
  } else if (mode === "award-hall" && published.length) {
    const hallWinners = published.flatMap(({ edition: ed, results: edResults }) =>
      edResults.filter(row => row.vencedor).map(row => ({ ed, row }))
    );
    if (hallWinners.length) {
      listName = "Hall dos vencedores do Melhores de Urânia";
      listEntries = hallWinners.map(({ ed, row }) => ({
        name: `${row.melhores_indicados?.nome || "Vencedor"} — ${row.melhores_categorias?.nome || "Categoria"} (${ed.ano})`,
        url: row.indicado_id ? `${DOMAIN}/melhores-de-urania/${encodeURIComponent(ed.ano)}/vencedores/${encodeURIComponent(winnerSlug(row))}/` : canonicalUrl
      }));
    }
  }

  const itemList = listEntries.length
    ? {
        "@type": "ItemList",
        "@id": `${canonicalUrl}#itemlist`,
        name: listName,
        numberOfItems: listEntries.length,
        itemListElement: listEntries.map((entry, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: entry.name,
          url: entry.url
        }))
      }
    : null;

  const visibleFaqKey = mode === "award-home" ? "home" : (mode === "award-edition" && edition ? "edition" : "");
  const faqNode = visibleFaqKey && FAQ_ITEMS[visibleFaqKey]
    ? {
        "@type": "FAQPage",
        "@id": `${canonicalUrl}#faq`,
        mainEntity: FAQ_ITEMS[visibleFaqKey].map(([question, answer]) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: {
            "@type": "Answer",
            text: answer
          }
        }))
      }
    : null;

  const webPage = {
    "@type": "WebPage",
    "@id": `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: title || "Melhores de Urânia | Eu Amo Urânia",
    ...(description ? { description } : {}),
    isPartOf: { "@id": `${DOMAIN}/#website` },
    ...(image ? { primaryImageOfPage: { "@type": "ImageObject", url: image } } : {}),
    ...(itemList ? { mainEntity: { "@id": `${canonicalUrl}#itemlist` } } : {}),
    inLanguage: "pt-BR"
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      webPage,
      ...(itemList ? [itemList] : []),
      breadcrumb,
      ...(faqNode ? [faqNode] : [])
    ]
  };
}

function injectAwardsSsr(documentHtml, ssrResult) {
  if (!ssrResult?.html) return documentHtml;
  const placeholder = /<div id="awards-preview-app"><\/div>/i;
  if (!placeholder.test(documentHtml)) return documentHtml;
  const bootstrapScript = `<script id="initial-awards-data" type="application/json">${safeJson(ssrResult.bootstrap || {})}</script>`;
  return documentHtml
    .replace(placeholder, `<div id="awards-preview-app" data-server-rendered="true">${ssrResult.html}</div>`)
    .replace("</head>", `${bootstrapScript}</head>`);
}

module.exports = { votingDescription, renderAwardsSsr, injectAwardsSsr, resolveGuideUrl, buildGuideLookup, buildAwardStructuredData };
