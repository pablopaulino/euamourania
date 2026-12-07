export const OFFICIAL_REGULAMENTO_2026 = `Regulamento Oficial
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

export const OFFICIAL_METODOLOGIA_2026 = `Metodologia de Apuração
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

function fmtTextDate(value) {
  if (!value) return "data a definir";
  try {
    return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(value));
  } catch {
    return "data a definir";
  }
}

export function getDefaultRegulamento(ano, edicao = null) {
  const year = Number(ano || edicao?.ano || 2026);
  if (year === 2026) return OFFICIAL_REGULAMENTO_2026;
  const editionNumber = year >= 2026 ? `${year - 2025}ª Edição (${year})` : `Edição ${year}`;
  const nome = edicao?.nome || `Melhores de Urânia ${year}`;
  const pesoSite = Number(edicao?.peso_site ?? 60);
  const pesoInsta = Number(edicao?.peso_instagram ?? 40);
  return `REGULAMENTO OFICIAL
${nome.toUpperCase()}

1. Apresentação

O ${nome} é uma premiação anual criada e realizada pelo portal Eu Amo Urânia para reconhecer empresas, profissionais, iniciativas e destaques que contribuem para o desenvolvimento da cidade.

2. Participação gratuita

A indicação, a participação e o eventual reconhecimento são 100% gratuitos. Nenhum valor é cobrado para concorrer, votar ou receber o título.

3. Etapas e cronograma

Indicações públicas: ${fmtTextDate(edicao?.indicacoes_inicio)} até ${fmtTextDate(edicao?.indicacoes_fim)}.
Votação pelo aplicativo Viva Urânia: ${fmtTextDate(edicao?.votacao_inicio)} até ${fmtTextDate(edicao?.votacao_fim)}.
Votação pelo site Eu Amo Urânia: ${fmtTextDate(edicao?.votacao_inicio_site)} até ${fmtTextDate(edicao?.votacao_fim)}.
Divulgação oficial dos resultados: ${fmtTextDate(edicao?.divulgacao_em)}.

4. Canais e pesos da votação

Os votos válidos do aplicativo Viva Urânia e do site Eu Amo Urânia compõem o bloco digital com peso de ${pesoSite}%.
Os votos das enquetes oficiais nas redes sociais (Instagram e Facebook) compõem o bloco social com peso de ${pesoInsta}%.

5. Regras de integridade e auditoria

Cada votante pode registrar apenas 1 voto por categoria em cada canal habilitado. Votos duplicados, automatizados ou fora do período oficial poderão ser desconsiderados durante a auditoria.

6. Desempate e resultado oficial

Em caso de empate na pontuação final da liderança, a organização aplicará o critério de desempate registrado na edição ou na categoria, mantendo o histórico público e transparente dos resultados.

7. Disposições finais

Os resultados publicados integram o Hall dos Vencedores permanente do Eu Amo Urânia.

Organização: Eu Amo Urânia
Prêmio: Melhores de Urânia – ${editionNumber}`;
}

export function getDefaultMetodologia(ano, edicao = null) {
  const year = Number(ano || edicao?.ano || 2026);
  if (year === 2026) return OFFICIAL_METODOLOGIA_2026;
  const editionNumber = year >= 2026 ? `${year - 2025}ª Edição (${year})` : `Edição ${year}`;
  const pesoSite = Number(edicao?.peso_site ?? 60);
  const pesoInsta = Number(edicao?.peso_instagram ?? 40);
  return `METODOLOGIA DE APURAÇÃO
MELHORES DE URÂNIA ${year}

1. Princípio de apuração

A apuração combina a participação popular nos canais digitais oficiais do Eu Amo Urânia de forma proporcional, evitando que um único canal distorça o resultado por diferença de volume bruto.

2. Fórmula de pontuação ponderada

Em cada categoria, calcula-se separadamente:
o percentual de votos válidos de cada indicado no bloco Site + Aplicativo Viva Urânia (peso ${pesoSite}%);
o percentual de votos de cada indicado no bloco de enquetes do Instagram e Facebook (peso ${pesoInsta}%).

A pontuação final de cada indicado é a soma dessas participações ponderadas: (percentual Site/App × ${pesoSite}%) + (percentual Enquetes × ${pesoInsta}%).

3. Auditoria técnica

Antes da divulgação oficial, a organização audita:
integridade da votação;
votos duplicados;
atividades suspeitas;
inconsistências técnicas e comprovação das enquetes.

4. Divulgação e histórico permanente

Após a conclusão da auditoria, o snapshot oficial dos resultados é publicado e preservado permanentemente no Hall dos Vencedores.

Organização: Eu Amo Urânia
Prêmio: Melhores de Urânia – ${editionNumber}`;
}

export function renderOfficialDocument(value, fallback = "") {
  const source = String(value || fallback || "").trim();
  if (!source) return "<p>Conteúdo ainda não publicado para esta edição.</p>";

  const lines = source.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const html = [];
  let list = [];

  const flushList = () => {
    if (!list.length) return;
    html.push(`<ul>${list.map(item => `<li>${escapeDocumentHtml(item.replace(/[;.]$/, ""))}</li>`).join("")}</ul>`);
    list = [];
  };

  lines.forEach((line, index) => {
    if (index === 0) {
      flushList();
      html.push(`<h2>${escapeDocumentHtml(line)}</h2>`);
      return;
    }
    if (/^\d+\.\s+/.test(line)) {
      flushList();
      html.push(`<h3>${escapeDocumentHtml(line)}</h3>`);
      return;
    }
    if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][^.!?]{2,80}:?$/.test(line) && index < 4) {
      flushList();
      html.push(`<p class="awards-document-lead">${escapeDocumentHtml(line)}</p>`);
      return;
    }
    if (/[;]$/.test(line) || /^(Portal oficial|Enquetes oficiais|Troféu oficial|Certificado|Selo digital|Divulgação especial|Instagram:|Portal:|controle|identificação|validações|registro|auditoria|existência|enquadramento|relevância|cumprimento|revisão|integridade|votos duplicados|atividades suspeitas|inconsistências)/i.test(line)) {
      list.push(line);
      return;
    }
    flushList();
    html.push(`<p>${escapeDocumentHtml(line)}</p>`);
  });
  flushList();
  return html.join("");
}

function escapeDocumentHtml(value = "") {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
  return String(value).replace(/[&<>"']/g, char => map[char]);
}

export function addDocumentIndex(content) {
  const headings = [...content.querySelectorAll("h3")];
  if (!headings.length) return;
  const index = document.createElement("details");
  index.className = "award-document-index";
  index.open = matchMedia("(min-width: 48.01rem)").matches;
  const summary = document.createElement("summary");
  summary.textContent = "Neste documento";
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Seções do documento");
  headings.forEach((heading, position) => {
    heading.id = `secao-${position + 1}`;
    const link = document.createElement("a");
    link.href = `#${heading.id}`;
    link.textContent = heading.textContent;
    nav.append(link);
  });
  index.append(summary, nav);
  content.parentElement.classList.add("award-document-layout");
  content.before(index);
  if (/^#secao-\d+$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
