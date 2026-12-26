const {
  DEFAULT_DOMAIN,
  normalizeText,
  countWords,
  mapGuideSchemaType,
  normalizeGuideName
} = require("./seo-helpers.js");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://omhcpbphvtihqwdkbsbf.supabase.co";
const SUPABASE_ANON_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_m02B2sC8Ddh4fCtnvsGePg_TqwUanoM";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const ALLOWED_ROLES = new Set(["super_admin", "administrador", "editor", "redator", "comercial"]);
const STOPWORDS = new Set([
  "a", "o", "e", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
  "um", "uma", "uns", "umas", "para", "por", "com", "sem", "sob", "sobre", "entre",
  "que", "como", "mais", "menos", "muito", "muita", "tambem", "também", "ja", "já",
  "ser", "estar", "ter", "foi", "sao", "são", "era", "esta", "está", "este", "esse",
  "essa", "isso", "pelo", "pela", "pelos", "pelas", "ao", "aos", "as", "os", "se",
  "ou", "mas", "ate", "até", "apos", "após", "nesta", "neste", "nessa", "nesse",
  "urania", "urânia", "cidade", "portal", "amo", "noticia", "notícia", "noticias"
]);

const STATIC_INTERNAL_HUBS = [
  { title: "Urânia - SP: história, dados e serviços da cidade", url: "/urania/", kind: "hub", tokens: ["urania", "historia", "municipio", "prefeitura", "populacao", "cidade"] },
  { title: "Notícias de Urânia", url: "/news/", kind: "hub", tokens: ["noticias", "regiao", "boletim", "atualizacao"] },
  { title: "Guia Comercial de Urânia", url: "/guia.html", kind: "hub", tokens: ["comercio", "empresa", "empresas", "loja", "servico", "servicos", "restaurante", "lanchonete", "supermercado"] },
  { title: "Turismo em Urânia", url: "/turismo.html", kind: "hub", tokens: ["turismo", "visitar", "borboletario", "lazer", "passeio", "rural", "cachoeira", "parque"] },
  { title: "Agenda de Eventos em Urânia", url: "/eventos/", kind: "hub", tokens: ["evento", "eventos", "festa", "show", "rodeio", "programacao", "calendario", "feira"] },
  { title: "Iniciativas da Comunidade", url: "/iniciativas/", kind: "hub", tokens: ["solidariedade", "campanha", "voluntario", "doacao", "projeto", "social", "comunidade"] },
  { title: "Aplicativo Viva Urânia", url: "/app", kind: "hub", tokens: ["aplicativo", "app", "viva", "celular", "beneficios"] }
];

const stripHtml = (value = "") => String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const trimTo = (value = "", max = 155) => {
  const clean = String(value || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > Math.floor(max * 0.6) ? cut.slice(0, space) : cut).trim()}…`;
};

function bearerToken(req) {
  return String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "").trim();
}

async function requireAdminEditor(req) {
  const access = bearerToken(req);
  if (!access) {
    throw Object.assign(new Error("Sessão administrativa obrigatória."), { status: 401 });
  }
  const key = SERVICE_KEY || SUPABASE_ANON_KEY;
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: key, Authorization: `Bearer ${access}` },
    signal: AbortSignal.timeout(4000)
  });
  if (!userRes.ok) {
    throw Object.assign(new Error("Sessão expirada ou inválida."), { status: 401 });
  }
  const user = await userRes.json();
  if (!user?.id) {
    throw Object.assign(new Error("Usuário não autenticado."), { status: 401 });
  }
  const profileHeaders = SERVICE_KEY
    ? { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }
    : { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${access}` };
  const rowsRes = await fetch(
    `${SUPABASE_URL}/rest/v1/usuarios_admin?id=eq.${encodeURIComponent(user.id)}&ativo=eq.true&select=id,email,funcao&limit=1`,
    { headers: profileHeaders, signal: AbortSignal.timeout(4000) }
  );
  const rows = rowsRes.ok ? await rowsRes.json().catch(() => []) : [];
  const admin = rows?.[0];
  if (!admin || !ALLOWED_ROLES.has(admin.funcao)) {
    throw Object.assign(new Error("Permissão insuficiente para usar o assistente editorial de SEO."), { status: 403 });
  }
  return admin;
}

function tokenize(text = "") {
  return normalizeText(text)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(token => token.length >= 4 && !STOPWORDS.has(token));
}

async function fetchLiveCatalog(currentSlug = "") {
  const now = encodeURIComponent(new Date().toISOString());
  const headers = { apikey: SUPABASE_ANON_KEY, Accept: "application/json" };
  const query = async endpoint => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
        headers,
        signal: AbortSignal.timeout(3000)
      });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  };
  const [news, guia, turismo] = await Promise.all([
    query(`noticias?select=slug,titulo,categoria_nome&status=eq.publicado&publicado_em=lte.${now}&order=publicado_em.desc&limit=40`),
    query("guia_comercial?select=slug,nome,categoria_nome&status=eq.publicado&order=recomendado.desc,nome.asc&limit=40"),
    query("turismo?select=slug,nome,categoria_nome&status=eq.publicado&order=destaque.desc,nome.asc&limit=20")
  ]);

  const items = [
    ...STATIC_INTERNAL_HUBS,
    ...news
      .filter(item => item?.slug && item.slug !== currentSlug)
      .map(item => ({
        title: item.titulo,
        url: `/noticias/${encodeURIComponent(item.slug)}`,
        kind: "noticia",
        category: item.categoria_nome || "",
        tokens: tokenize(`${item.titulo} ${item.categoria_nome || ""}`)
      })),
    ...guia
      .filter(item => item?.slug && item.slug !== "eu-amo-urania-teste" && item.slug !== currentSlug)
      .map(item => ({
        title: normalizeGuideName(item.nome),
        url: `/guia/${encodeURIComponent(item.slug)}`,
        kind: "guia",
        category: item.categoria_nome || "",
        tokens: tokenize(`${item.nome} ${item.categoria_nome || ""}`)
      })),
    ...turismo
      .filter(item => item?.slug && item.slug !== currentSlug)
      .map(item => ({
        title: item.nome,
        url: `/turismo/${encodeURIComponent(item.slug)}`,
        kind: "turismo",
        category: item.categoria_nome || "",
        tokens: tokenize(`${item.nome} ${item.categoria_nome || ""}`)
      }))
  ];
  return items;
}

function rankInternalLinks(draftText = "", catalog = [], limit = 4) {
  const normDraft = normalizeText(draftText);
  const draftTokens = new Set(tokenize(draftText));
  const scored = [];

  for (const entry of catalog) {
    let score = 0;
    const normTitle = normalizeText(entry.title);
    if (entry.kind !== "hub" && normTitle.length >= 6 && normDraft.includes(normTitle)) {
      score += 12;
    }
    const matched = [];
    for (const token of entry.tokens || []) {
      if (draftTokens.has(token)) {
        score += entry.kind === "hub" ? 1.5 : 2.5;
        matched.push(token);
      }
    }
    if (score >= 3) {
      scored.push({
        anchor: entry.title,
        url: entry.url,
        kind: entry.kind,
        motivo: entry.kind === "hub"
          ? `Conecta a matéria à seção principal (${entry.title})`
          : `Relacionado ao assunto (${[...new Set(matched)].slice(0, 3).join(", ") || entry.kind})`,
        score
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _score, ...rest }) => rest);
}

function parseJsonResponse(raw = "") {
  const cleaned = String(raw || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

async function callGeminiJson(prompt) {
  if (!GEMINI_API_KEY) return null;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 900,
        responseMimeType: "application/json"
      }
    }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Gemini HTTP ${response.status}: ${errText.slice(0, 180)}`);
  }
  const payload = await response.json();
  const text = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("") || "";
  if (!text) return null;
  return parseJsonResponse(text);
}

function deterministicNewsFallback(input, catalog) {
  const titulo = String(input.titulo || "").replace(/\s+/g, " ").trim();
  const plainBody = stripHtml(input.conteudo_html || "");
  const resumo = String(input.resumo || "").replace(/\s+/g, " ").trim();
  const firstSentence = (resumo || plainBody).split(/(?<=[.!?])\s+/)[0] || titulo;
  const seoTitulo = trimTo(titulo.includes("Urânia") ? titulo : `${titulo} em Urânia`, 54);
  const seoDescricao = trimTo(resumo || plainBody || `${titulo}. Leia a cobertura completa em Urânia - SP no portal Eu Amo Urânia.`, 152);
  const subtitulo = trimTo(firstSentence, 140);
  const legenda = trimTo(input.legenda_imagem || `Registro ilustrativo sobre ${titulo.toLowerCase()} em Urânia - SP.`, 110);
  const words = countWords(plainBody);
  const hasH2 = /<h[23]\b/i.test(input.conteudo_html || "");
  const hasInternalLink = /<a\b[^>]+href=["'](?:\/|https:\/\/euamourania\.com\.br)/i.test(input.conteudo_html || "");

  const alertas = [];
  if (titulo.length > 110) alertas.push("Título ultrapassa 110 caracteres (recomendado encurtar para Google News).");
  if (!input.categoria_nome) alertas.push("Selecione uma categoria editorial para melhorar o breadcrumb e Google News.");
  if (!hasH2 && words >= 160) alertas.push("Adicione 1 ou 2 subtítulos (H2) para melhorar a leitura e escaneabilidade.");
  if (!hasInternalLink) alertas.push("Inclua ao menos 1 ou 2 links internos para páginas relacionadas do portal.");
  if (words < 180) alertas.push(`Texto com ${words} palavras — matérias com 220+ palavras costumam ranquear melhor no Google News.`);

  return {
    origem: "analise_editorial",
    tema_editorial: input.categoria_nome ? `${input.categoria_nome} em Urânia` : "Notícias de Urânia - SP",
    seo_titulo: seoTitulo,
    seo_descricao: seoDescricao,
    subtitulo,
    legenda_imagem: legenda,
    subtitulos_sugeridos: hasH2 ? [] : ["O que muda para os moradores de Urânia", "Serviço e próximas datas"],
    links_internos: rankInternalLinks(`${titulo} ${resumo} ${plainBody}`, catalog, 4),
    alertas
  };
}

function deterministicGuideFallback(input) {
  const nome = normalizeGuideName(input.nome || "Empresa");
  const categoria = String(input.categoria_nome || "Comércio local").trim();
  const endereco = String(input.endereco || "").trim();
  const horario = String(input.horario || "").trim();
  const descricaoAtual = stripHtml(input.descricao || "");
  const schemaType = mapGuideSchemaType(input);

  const seoTitulo = trimTo(`${nome} em Urânia - SP | ${categoria}`, 58);
  const seoDescricao = trimTo(
    `${nome} (${categoria}) em Urânia - SP.${endereco ? ` Endereço: ${endereco}.` : ""}${horario ? ` Horário: ${horario}.` : ""} Veja telefone, WhatsApp e localização no Guia Eu Amo Urânia.`,
    155
  );
  const descricaoSugerida = descricaoAtual.length >= 160
    ? descricaoAtual
    : trimTo(
        `${nome} atua no segmento de ${categoria.toLowerCase()} em Urânia - SP${descricaoAtual ? `, oferecendo ${descricaoAtual.replace(/\.$/, "").toLowerCase()}` : ""}.${endereco ? ` Localizada em ${endereco}.` : ""}${horario ? ` Atendimento: ${horario}.` : ""} Confira telefone, WhatsApp e rotas atualizadas no Guia Comercial Eu Amo Urânia.`,
        260
      );

  const alertas = [];
  if (input.nome && input.nome !== nome) alertas.push("O nome contém espaços sobrando no início ou no fim.");
  if (!input.categoria_nome) alertas.push("Defina uma categoria para melhorar a descoberta local.");
  if (descricaoAtual.length < 120) alertas.push("Descrição curta (< 120 caracteres): enriqueça com produtos, diferenciais e bairro.");
  if (!endereco) alertas.push("Adicione o endereço completo para fortalecer o SEO local.");
  if (!horario) alertas.push("Informe o horário de funcionamento (e configure o horário estruturado do app).");

  return {
    origem: "analise_editorial",
    schema_type: schemaType,
    seo_titulo: seoTitulo,
    seo_descricao: seoDescricao,
    descricao_sugerida: descricaoSugerida,
    alertas
  };
}

async function assistNews(input) {
  const titulo = String(input.titulo || "").replace(/\s+/g, " ").trim().slice(0, 220);
  const subtitulo = String(input.subtitulo || "").trim().slice(0, 260);
  const resumo = String(input.resumo || "").trim().slice(0, 600);
  const plainBody = stripHtml(input.conteudo_html || "").slice(0, 5000);
  const categoria = String(input.categoria_nome || "").trim().slice(0, 80);
  if (!titulo && !plainBody) {
    throw Object.assign(new Error("Escreva ao menos o título ou parte do texto da notícia antes de pedir sugestões."), { status: 400 });
  }

  const catalog = await fetchLiveCatalog(String(input.slug || "").trim());
  const candidateLinks = rankInternalLinks(`${titulo} ${resumo} ${plainBody}`, catalog, 8);
  const fallback = deterministicNewsFallback({ ...input, titulo, resumo }, catalog);

  if (!GEMINI_API_KEY) return fallback;

  const allowedUrls = new Map(catalog.map(item => [item.url, item]));
  const catalogContext = candidateLinks.length
    ? candidateLinks.map(item => `- "${item.anchor}" -> ${item.url}`).join("\n")
    : STATIC_INTERNAL_HUBS.map(item => `- "${item.title}" -> ${item.url}`).join("\n");

  const prompt = `Você é um editor-chefe de SEO especializado em Google News e Google Discover para o portal local "Eu Amo Urânia" (Urânia - SP, Brasil).
Analise o rascunho de notícia abaixo seguindo rigorosamente as diretrizes de qualidade do Google:
- NÃO invente fatos, datas, números ou citações.
- NÃO faça clickbait sensacionalista nem repetição artificial de palavras-chave (keyword stuffing).
- NÃO gere meta keywords.
- Em "seo_titulo", escreva entre 42 e 54 caracteres (sem colocar "| Eu Amo Urânia" no final), claro, factual e atrativo.
- Em "seo_descricao", escreva entre 130 e 155 caracteres resumindo o fato principal e mencionando Urânia quando relevante.
- Em "subtitulo", escreva 1 frase jornalística de apoio (80 a 145 caracteres).
- Em "legenda_imagem", escreva uma legenda/texto alternativo descritivo baseado no tema (45 a 115 caracteres).
- Em "links_internos", selecione ATÉ 4 links APENAS da lista de URLs verificadas abaixo que façam sentido real com o texto. Nunca invente URLs.

TÍTULO: ${titulo}
CATEGORIA: ${categoria || "(não definida)"}
SUBTÍTULO ATUAL: ${subtitulo || "(vazio)"}
RESUMO ATUAL: ${resumo || "(vazio)"}
TEXTO:
${plainBody || "(vazio)"}

URLS INTERNAS VERIFICADAS DO PORTAL:
${catalogContext}

Responda APENAS um JSON válido com as chaves exatas:
{
  "tema_editorial": "string curta com a entidade/tema principal",
  "seo_titulo": "string 42-54 chars",
  "seo_descricao": "string 130-155 chars",
  "subtitulo": "string 80-145 chars",
  "legenda_imagem": "string 45-115 chars",
  "subtitulos_sugeridos": ["string H2 1", "string H2 2"],
  "links_internos": [{"anchor": "texto âncora natural", "url": "/caminho-da-lista", "motivo": "motivo curto"}],
  "alertas": ["dica editorial prática 1"]
}`;

  try {
    const ai = await callGeminiJson(prompt);
    if (!ai || typeof ai !== "object") return fallback;
    const validLinks = (Array.isArray(ai.links_internos) ? ai.links_internos : [])
      .filter(link => link && typeof link.url === "string" && allowedUrls.has(link.url.trim()))
      .slice(0, 4)
      .map(link => ({
        anchor: trimTo(link.anchor || allowedUrls.get(link.url.trim()).title, 90),
        url: link.url.trim(),
        motivo: trimTo(link.motivo || "Link interno recomendado pela IA", 120)
      }));

    return {
      origem: "gemini",
      modelo: GEMINI_MODEL,
      tema_editorial: trimTo(ai.tema_editorial || fallback.tema_editorial, 80),
      seo_titulo: trimTo(ai.seo_titulo || fallback.seo_titulo, 60),
      seo_descricao: trimTo(ai.seo_descricao || fallback.seo_descricao, 158),
      subtitulo: trimTo(ai.subtitulo || fallback.subtitulo, 170),
      legenda_imagem: trimTo(ai.legenda_imagem || fallback.legenda_imagem, 140),
      subtitulos_sugeridos: Array.isArray(ai.subtitulos_sugeridos)
        ? ai.subtitulos_sugeridos.map(item => trimTo(item, 90)).filter(Boolean).slice(0, 4)
        : fallback.subtitulos_sugeridos,
      links_internos: validLinks.length ? validLinks : fallback.links_internos,
      alertas: [...new Set([
        ...fallback.alertas,
        ...(Array.isArray(ai.alertas) ? ai.alertas.map(item => trimTo(item, 140)).filter(Boolean) : [])
      ])].slice(0, 6)
    };
  } catch (error) {
    console.warn("[seo-assist] fallback editorial acionado (noticia):", error.message);
    return fallback;
  }
}

async function assistGuide(input) {
  const nome = normalizeGuideName(input.nome || "");
  if (!nome) {
    throw Object.assign(new Error("Informe o nome da empresa antes de gerar sugestões de SEO local."), { status: 400 });
  }
  const fallback = deterministicGuideFallback(input);
  if (!GEMINI_API_KEY) return fallback;

  const prompt = `Você é um especialista em SEO Local do Google para o Guia Comercial do portal "Eu Amo Urânia" (Urânia - SP).
Com base APENAS nos fatos informados abaixo sobre esta empresa real, crie metadados locais claros, úteis e sem inventar serviços ou diferenciais que não estejam no cadastro:
- NÃO invente horários, preços, prêmios ou serviços ausentes.
- NÃO faça repetição artificial de palavras-chave.
- "seo_titulo": 42 a 58 caracteres, natural, contendo o nome da empresa, segmento e "em Urânia - SP".
- "seo_descricao": 130 a 155 caracteres com serviço principal, cidade (Urânia - SP) e chamada clara para contato/endereço.
- "descricao_sugerida": 180 a 270 caracteres, texto natural e único para a página do Guia Comercial, usando apenas os dados informados.

EMPRESA: ${nome}
CATEGORIA: ${String(input.categoria_nome || "(não definida)").slice(0, 80)}
DESCRIÇÃO ATUAL: ${stripHtml(input.descricao || "").slice(0, 1200) || "(vazia)"}
ENDEREÇO: ${String(input.endereco || "(não informado)").slice(0, 220)}
HORÁRIO: ${String(input.horario || "(não informado)").slice(0, 220)}
WHATSAPP/TELEFONE: ${String(input.whatsapp || input.telefone || "(não informado)").slice(0, 60)}
INSTAGRAM/SITE: ${String(input.instagram || input.site || "(não informado)").slice(0, 160)}

Responda APENAS um JSON válido com as chaves exatas:
{
  "seo_titulo": "string 42-58 chars",
  "seo_descricao": "string 130-155 chars",
  "descricao_sugerida": "string 180-270 chars",
  "alertas": ["dica prática de SEO local 1"]
}`;

  try {
    const ai = await callGeminiJson(prompt);
    if (!ai || typeof ai !== "object") return fallback;
    return {
      origem: "gemini",
      modelo: GEMINI_MODEL,
      schema_type: fallback.schema_type,
      seo_titulo: trimTo(ai.seo_titulo || fallback.seo_titulo, 62),
      seo_descricao: trimTo(ai.seo_descricao || fallback.seo_descricao, 158),
      descricao_sugerida: trimTo(ai.descricao_sugerida || fallback.descricao_sugerida, 320),
      alertas: [...new Set([
        ...fallback.alertas,
        ...(Array.isArray(ai.alertas) ? ai.alertas.map(item => trimTo(item, 140)).filter(Boolean) : [])
      ])].slice(0, 6)
    };
  } catch (error) {
    console.warn("[seo-assist] fallback editorial acionado (guia):", error.message);
    return fallback;
  }
}

function deterministicTourismFallback(input) {
  const nome = normalizeGuideName(input.nome || "Atrativo turístico");
  const categoria = String(input.categoria_nome || "Turismo em Urânia").trim();
  const endereco = String(input.endereco || "").trim();
  const horario = String(input.horario || "").trim();
  const descricaoAtual = stripHtml(input.descricao || input.conteudo_html || "");

  const seoTitulo = trimTo(`${nome} em Urânia - SP | Turismo e Visitação`, 58);
  const seoDescricao = trimTo(
    `Conheça ${nome} em Urânia - SP.${endereco ? ` Localização: ${endereco}.` : ""}${horario ? ` Visitação: ${horario}.` : ""} Veja fotos, dicas, horário e como chegar no portal Eu Amo Urânia.`,
    155
  );
  const descricaoSugerida = descricaoAtual.length >= 160
    ? descricaoAtual
    : trimTo(
        `${nome} é um ponto de interesse turístico e cultural em Urânia - SP${descricaoAtual ? ` (${descricaoAtual.replace(/\.$/, "")})` : ""}.${endereco ? ` Localizado em ${endereco}.` : ""}${horario ? ` Horário de visitação: ${horario}.` : ""} Confira localização no mapa, fotos e orientações para visitar.`,
        270
      );

  const alertas = [];
  if (descricaoAtual.length < 140) alertas.push("Descrição curta (< 140 caracteres): conte o que o visitante encontra no local, história e dicas de visitação.");
  if (!endereco && !input.mapa_url && !(input.latitude && input.longitude)) alertas.push("Adicione endereço, link do mapa ou coordenadas para facilitar rotas de visitantes.");
  if (!horario) alertas.push("Informe o horário de visitação para orientar moradores e turistas.");

  return {
    origem: "analise_editorial",
    schema_type: "TouristAttraction",
    seo_titulo: seoTitulo,
    seo_descricao: seoDescricao,
    descricao_sugerida: descricaoSugerida,
    alertas
  };
}

async function assistTourism(input) {
  const nome = normalizeGuideName(input.nome || "");
  if (!nome) {
    throw Object.assign(new Error("Informe o nome do atrativo turístico antes de gerar sugestões de SEO."), { status: 400 });
  }
  const fallback = deterministicTourismFallback(input);
  if (!GEMINI_API_KEY) return fallback;

  const prompt = `Você é um especialista em SEO de Turismo Regional do Google para o portal "Eu Amo Urânia" (Urânia - SP).
Com base APENAS nos dados reais abaixo sobre este atrativo turístico de Urânia - SP, gere metadados e uma descrição convidativa, fiel aos fatos e sem inventar preços, estruturas ou horários inexistentes:
- "seo_titulo": 42 a 58 caracteres com o nome do atrativo e "em Urânia - SP".
- "seo_descricao": 130 a 155 caracteres destacando o que visitar, cidade (Urânia - SP) e convite para ver localização/horários.
- "descricao_sugerida": 180 a 280 caracteres para enriquecer o resumo do ponto turístico usando somente informações reais.

ATRATIVO: ${nome}
CATEGORIA: ${String(input.categoria_nome || "Turismo").slice(0, 80)}
DESCRIÇÃO ATUAL: ${stripHtml(input.descricao || "").slice(0, 1200) || "(vazia)"}
CONTEÚDO ADICIONAL: ${stripHtml(input.conteudo_html || "").slice(0, 1200) || "(vazio)"}
ENDEREÇO: ${String(input.endereco || "(não informado)").slice(0, 220)}
HORÁRIO: ${String(input.horario || "(não informado)").slice(0, 220)}

Responda APENAS um JSON válido com as chaves exatas:
{
  "seo_titulo": "string 42-58 chars",
  "seo_descricao": "string 130-155 chars",
  "descricao_sugerida": "string 180-280 chars",
  "alertas": ["dica prática de SEO turístico 1"]
}`;

  try {
    const ai = await callGeminiJson(prompt);
    if (!ai || typeof ai !== "object") return fallback;
    return {
      origem: "gemini",
      modelo: GEMINI_MODEL,
      schema_type: "TouristAttraction",
      seo_titulo: trimTo(ai.seo_titulo || fallback.seo_titulo, 62),
      seo_descricao: trimTo(ai.seo_descricao || fallback.seo_descricao, 158),
      descricao_sugerida: trimTo(ai.descricao_sugerida || fallback.descricao_sugerida, 320),
      alertas: [...new Set([
        ...fallback.alertas,
        ...(Array.isArray(ai.alertas) ? ai.alertas.map(item => trimTo(item, 140)).filter(Boolean) : [])
      ])].slice(0, 6)
    };
  } catch (error) {
    console.warn("[seo-assist] fallback editorial acionado (turismo):", error.message);
    return fallback;
  }
}

async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido" });
  }
  try {
    await requireAdminEditor(req);
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const tipo = String(body.tipo || "noticia").trim().toLowerCase();
    const result = tipo === "guia"
      ? await assistGuide(body)
      : tipo === "turismo"
        ? await assistTourism(body)
        : await assistNews(body);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (error) {
    console.error("[seo-assist]:", error.message);
    return res.status(error.status || 500).json({ error: error.message || "Falha ao gerar sugestões de SEO." });
  }
}

handler._test = {
  tokenize,
  rankInternalLinks,
  deterministicNewsFallback,
  deterministicGuideFallback,
  deterministicTourismFallback,
  DEFAULT_DOMAIN
};

module.exports = handler;
