import { getSupabase } from "../assets/js/services/supabaseClient.js";
import { EDITORIAL_POLICY_PAGES } from "../assets/js/editorialPolicies.js";

const db = getSupabase();
const esc = (v = "") =>
  String(v ?? "").replace(/[&<>'"]/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;",
  })[c]);

const mojibakePattern = /Ã|Â|â[€„€¦™œ€œ˜]/;

function repairEncoding(value = "") {
  const text = String(value ?? "");
  if (!mojibakePattern.test(text)) return text;
  try {
    const bytes = Uint8Array.from([...text].map((char) => char.charCodeAt(0) & 255));
    const repaired = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return (repaired.match(mojibakePattern) || []).length < (text.match(mojibakePattern) || []).length
      ? repaired
      : text;
  } catch {
    return text;
  }
}

const defaultValues = {
  instagram_viva_urania: "@vivaurania",
  imagem_compartilhamento: "/assets/compartilhamento-logo.png",
  urania_hero_imagem: "/assets/AD3A1763-min (1).jpg",
  urania_historia_imagem: "/assets/3Q2A7854-min-min.jpg",
  urania_hero_eyebrow: "Cidade do Noroeste Paulista",
  urania_hero_titulo: "Urânia, uma cidade feita de histórias próximas.",
  urania_hero_texto:
    "Entre a força do campo, o comércio local, o turismo rural e o orgulho de quem vive aqui, Urânia guarda uma identidade acolhedora: pequena no tamanho, grande no sentimento de comunidade.",
  urania_historia_titulo: "De povoado a município, uma cidade planejada para crescer.",
  urania_historia_intro:
    "A história de Urânia é marcada por iniciativa, desenvolvimento rápido e pela força de moradores que ajudaram a transformar o antigo povoado em cidade.",
  urania_historia_texto:
    "O território que deu origem à cidade aparece ligado ao antigo povoado de Tupilândia. A partir da década de 1940, a região passou por um processo de organização e desenvolvimento, impulsionado por novos loteamentos, pelo trabalho no campo e pela chegada de estruturas que aproximavam Urânia de outras localidades do Noroeste Paulista.\n\nSegundo registros históricos divulgados sobre o município, Benedito Pinto Ferreira Braga, conhecido como Zico Braga, teve papel importante nesse processo de formação. A cidade se consolidou como distrito na década de 1950 e posteriormente alcançou sua emancipação político-administrativa.\n\nMais do que datas, a história de Urânia é a história de famílias, trabalhadores, comerciantes, agricultores, educadores e visitantes que ajudaram a construir uma cidade de convivência próxima e identidade forte.",
  urania_cta_titulo: "Tem uma memória, foto ou história da cidade?",
  urania_cta_texto: "Ajude o Eu Amo Urânia a construir uma página cada vez mais completa sobre a nossa cidade.",
  urania_cta_botao: "Enviar pelo WhatsApp",
};

for (const page of EDITORIAL_POLICY_PAGES) {
  defaultValues[`${page.key}_titulo`] = page.title;
  defaultValues[`${page.key}_descricao`] = page.description;
  defaultValues[`${page.key}_html`] = page.html;
  defaultValues[`${page.key}_atualizado_em`] = page.updatedAt;
}

const groups = [
  [
    "Imagens do site",
    "Imagens públicas que podem ser trocadas pela biblioteca do CMS sem alterar o código.",
    [
      ["imagem_compartilhamento", "Imagem padrão de compartilhamento", "image", "midia/compartilhamento", "social"],
      ["imagem_padrao_noticia", "Imagem padrão de notícias", "image", "midia/padroes", "wide"],
      ["imagem_padrao_guia", "Imagem padrão do Guia", "image", "midia/padroes", "card"],
      ["imagem_padrao_turismo", "Imagem padrão de Turismo", "image", "midia/padroes", "wide"],
      ["imagem_padrao_evento", "Imagem padrão de Eventos", "image", "midia/padroes", "wide"],
      ["home_hero_imagem", "Imagem principal da Home", "image", "home/hero", "square"],
      ["home_turismo_imagem_1", "Imagem do bloco Turismo 1", "image", "home/turismo", "wide"],
      ["home_turismo_imagem_2", "Imagem do bloco Turismo 2", "image", "home/turismo", "wide"],
      ["urania_hero_imagem", "Imagem principal da página Urânia", "image", "urania/hero", "square"],
      ["urania_historia_imagem", "Imagem da história de Urânia", "image", "urania/historia", "wide"],
    ],
  ],
  [
    "Informações principais",
    "Dados simples que aparecem no site e ajudam o visitante a entender o portal.",
    [
      ["nome_site", "Nome do site"],
      ["slogan", "Slogan"],
      ["descricao_site", "Descrição institucional", "textarea"],
      ["texto_rodape", "Texto do rodapé", "textarea"],
    ],
  ],
  [
    "Contato e redes sociais",
    "Canais oficiais usados em botões, rodapé e áreas de contato.",
    [
      ["email_contato", "E-mail de contato", "email"],
      ["whatsapp", "WhatsApp principal"],
      ["whatsapp_canal", "Canal do WhatsApp", "url"],
      ["instagram", "Instagram", "url"],
      ["instagram_viva_urania", "Instagram do aplicativo Viva Urânia", "url"],
      ["facebook", "Facebook", "url"],
      ["youtube", "YouTube", "url"],
      ["tiktok", "TikTok", "url"],
    ],
  ],
  [
    "Home",
    "Textos principais da página inicial. Imagens, cores e cards ficam protegidos no projeto.",
    [
      ["home_hero_eyebrow", "Chamada superior"],
      ["home_hero_titulo", "Título principal"],
      ["home_hero_destaque", "Título em destaque"],
      ["home_hero_texto", "Texto de apoio", "textarea"],
      ["home_botao_1_texto", "Botão principal"],
      ["home_botao_1_link", "Link do botão principal", "url"],
      ["home_botao_2_texto", "Botão secundário"],
      ["home_botao_2_link", "Link do botão secundário", "url"],
      ["home_essencia_titulo", "Título da seção Nossa essência"],
      ["home_essencia_texto_1", "Texto Nossa essência 1", "textarea"],
      ["home_essencia_texto_2", "Texto Nossa essência 2", "textarea"],
      ["newsletter_titulo", "Título da newsletter"],
      ["newsletter_texto", "Texto da newsletter", "textarea"],
    ],
  ],
  [
    "Quem somos",
    "Conteúdo institucional da página Quem Somos.",
    [
      ["quem_eyebrow", "Chamada superior"],
      ["quem_titulo", "Título"],
      ["quem_subtitulo", "Subtítulo", "textarea"],
      ["quem_bloco_titulo", "Título principal"],
      ["quem_texto_1", "Primeiro texto", "textarea"],
      ["quem_texto_2", "Segundo texto", "textarea"],
      ["quem_botao_texto", "Texto do botão"],
      ["quem_botao_link", "Link do botão", "url"],
      ["quem_cta_titulo", "Título da chamada final"],
      ["quem_cta_texto", "Texto da chamada final", "textarea"],
      ["quem_cta_botao", "Botão da chamada final"],
    ],
  ],
  [
    "Página Urânia",
    "Textos editáveis da página da cidade. As imagens e cores ficam protegidas para manter o visual consistente.",
    [
      ["urania_hero_eyebrow", "Chamada superior"],
      ["urania_hero_titulo", "Título principal"],
      ["urania_hero_destaque", "Destaque do título"],
      ["urania_hero_texto", "Texto do topo", "textarea"],
      ["urania_historia_titulo", "Título da história"],
      ["urania_historia_intro", "Introdução da história", "textarea"],
      ["urania_historia_texto", "Texto principal da história", "textarea"],
      ["urania_cta_titulo", "Título da chamada final"],
      ["urania_cta_texto", "Texto da chamada final", "textarea"],
      ["urania_cta_botao", "Botão da chamada final"],
    ],
  ],
  [
    "SEO básico",
    "Informações globais para mecanismos de busca e compartilhamentos.",
    [
      ["seo_titulo_padrao", "Título padrão"],
      ["seo_descricao_padrao", "Descrição padrão", "textarea"],
      ["seo_palavras_chave", "Palavras-chave"],
      ["seo_autor", "Autor"],
      ["seo_publicador", "Publicador"],
      ["dominio_principal", "Domínio principal", "url"],
    ],
  ],
  [
    "Aplicativo Viva Urânia",
    "Links oficiais usados pelo aplicativo para compartilhar e receber avaliações nas lojas.",
    [
      ["link_google_play", "Link do app na Google Play", "url"],
      ["link_app_store", "Link do app na App Store", "url"],
    ],
  ],
  [
    "Políticas editoriais",
    "Páginas públicas da área de notícias sobre publicações, correções, transparência e contato editorial.",
    EDITORIAL_POLICY_PAGES.flatMap((page) => [
      [`${page.key}_titulo`, `${page.title} — título`],
      [`${page.key}_descricao`, `${page.title} — descrição`, "textarea"],
      [`${page.key}_html`, `${page.title} — conteúdo`, "html"],
      [`${page.key}_atualizado_em`, `${page.title} — última atualização`],
    ]),
  ],
  [
    "Páginas legais",
    "Textos institucionais. Use apenas conteúdo simples; scripts são removidos no site.",
    [
      ["termos_html", "Termos de serviço", "html"],
      ["privacidade_html", "Política de privacidade", "html"],
    ],
  ],
];

const editableGlobalImages = new Set("urania_hero_imagem|urania_historia_imagem".split("|"));

function getVisibleGroups() {
  return groups
    .map(([title, description, fields]) => {
      const visibleFields = fields.filter(([key, , type]) => type !== "image" || editableGlobalImages.has(key));
      if (!visibleFields.length) return null;
      if (title === "Imagens do site") {
        return [
          "Imagens da página Urânia",
          "Somente imagens que aparecem visualmente na página pública da cidade.",
          visibleFields,
        ];
      }
      return [title, description, visibleFields];
    })
    .filter(Boolean);
}

function toast(message, type = "success") {
  let stack = document.getElementById("toasts");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "toasts";
    stack.className = "toast-stack";
    document.body.append(stack);
  }
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.append(el);
  setTimeout(() => el.remove(), 3500);
}

function validSiteReference(value) {
  if (!value) return true;
  if (/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|\.{1,2}\/|#)/i.test(value)) return true;
  return /^[\w.-]+(?:\/[\w\-./%~:+?#[\]@!$&'()*+,;=]*)?$/u.test(value) && !/^javascript:/i.test(value);
}

function configField([key, label, type = "text", folder = "configuracoes/imagens", preset = "wide"], value) {
  const full = type === "textarea" || type === "html";
  const hint = type === "html" ? "Use HTML simples, sem scripts externos."
    : type === "image" ? "Use um link, um caminho interno ou a biblioteca."
    : key.startsWith("instagram") ? "Use o link ou o nome do perfil com @."
    : type === "url" ? "Aceita link completo ou caminho interno, como /pagina.html."
    : "";
  const inputType = type === "url" ? "text" : type === "image" ? "text" : type;
  const attrs = type === "url" ? ' inputmode="url" data-type="url"'
    : type === "image" ? ` inputmode="url" data-type="image" data-cms-image="true" data-media-folder="${esc(folder)}" data-media-preset="${esc(preset)}"`
    : "";
  const id = "cfg-" + key;
  const description = hint ? ` aria-describedby="${id}-hint"` : "";
  return `<div class="cms-field ${full ? "full" : ""}">
    <label for="${id}">${esc(label)}</label>
    ${full
      ? `<textarea id="${id}" name="${key}" data-type="${type}" rows="${type === "html" ? 10 : 4}"${description}>${esc(value)}</textarea>`
      : `<input id="${id}" name="${key}" type="${inputType}"${attrs}${description} value="${esc(value)}">`}
    ${hint ? `<small id="${id}-hint">${hint}</small>` : ""}
  </div>`;
}

let editor = null;

function changedFields() {
  return editor?.fields.filter(field => field.value !== editor.saved.get(field.name)) || [];
}

function beforeUnload(event) {
  if (editor?.saving || changedFields().length) {
    event.preventDefault();
    event.returnValue = true;
  }
}

export function canLeave() {
  if (editor?.saving) {
    toast("Aguarde o fim do salvamento para sair.");
    return false;
  }
  return !changedFields().length || confirm("Há alterações não salvas nas configurações. Descartar e sair?");
}

export async function mount(container, context = {}) {
  context.setTitle?.("Configurações", "Textos, imagens, contatos e páginas do portal.");
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "/admin/site-settings.css";
  container.innerHTML = '<section class="admin-panel"><form id="settings-form" class="admin-form"><p role="status">Carregando configurações…</p></form></section>';
  container.append(style);
  const form = container.querySelector("form");
  const { data, error } = await db.from("configuracoes_site").select("chave,valor,tipo");
  if (!container.contains(form)) return;
  if (error) throw new Error("Não foi possível abrir as configurações. Tente novamente.");

  const values = { ...defaultValues, ...Object.fromEntries((data || []).map(i => [i.chave, repairEncoding(i.valor || "")])) };
  const storedTypes = new Map((data || []).map(i => [i.chave, i.tipo]));
  const visible = getVisibleGroups();
  const fieldTypes = new Map(visible.flatMap(([, , fields]) => fields.map(([key, , type]) => [key, type || "text"])));
  form.innerHTML = `
    <div class="settings-picker">
      <label for="settings-group">Seção</label>
      <select id="settings-group" aria-controls="settings-groups">
        ${visible.map(([title], i) => `<option value="${i}">${esc(title)}</option>`).join("")}
        <option value="all">Todas as seções</option>
      </select>
    </div>
    <div id="settings-groups">
      ${visible.map(([title, description, fields], i) => `
        <section class="settings-group" aria-labelledby="settings-heading-${i}" ${i ? "hidden" : ""}>
          <h2 id="settings-heading-${i}" class="sr-only">${esc(title)}</h2>
          <p>${esc(description)}</p>
          <div class="cms-form">${fields.map(f => configField(f, values[f[0]] || "")).join("")}</div>
        </section>`).join("")}
    </div>
    <div class="cms-sticky-actions">
      <span role="status" data-settings-status></span>
      <button class="admin-button" type="submit">Salvar configurações</button>
    </div>`;

  const picker = form.querySelector("#settings-group");
  const groups = [...form.querySelectorAll(".settings-group")];
  const status = form.querySelector("[data-settings-status]");
  const button = form.querySelector("button[type=submit]");
  const fields = [...form.querySelectorAll("[name]")];
  const saved = new Map(fields.map(field => [field.name, field.value]));
  editor = { fields, saved, saving: false };
  function showGroup(index) {
    picker.value = index;
    form.classList.toggle("show-all", index === "all");
    groups.forEach((group, i) => {
      group.hidden = index !== "all" && index !== String(i);
      group.querySelector("h2").classList.toggle("sr-only", index !== "all");
    });
  }
  function reveal(field) {
    const group = field.closest(".settings-group");
    if (group?.hidden) showGroup(String(groups.indexOf(group)));
  }
  function updateStatus() {
    if (editor.saving) return;
    const count = changedFields().length;
    status.textContent = count === 0 ? "" : count === 1 ? "1 alteração não salva" : `${count} alterações não salvas`;
    button.disabled = count === 0;
  }
  picker.addEventListener("change", () => showGroup(picker.value));
  form.addEventListener("invalid", event => reveal(event.target), true);
  form.addEventListener("input", updateStatus);
  form.addEventListener("change", updateStatus);
  window.addEventListener("beforeunload", beforeUnload);
  updateStatus();

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (editor.saving) return;
    const rows = [];
    const submitted = new Map();
    for (const field of changedFields()) {
      const key = field.name;
      const type = fieldTypes.get(key);
      const value = field.value.trim();
      const profile = key.startsWith("instagram") && /^@[a-z0-9_.]+$/i.test(value);
      if ((type === "url" || type === "image") && !profile && !validSiteReference(value)) {
        reveal(field);
        field.focus();
        toast(`Confira o link ou caminho em “${field.labels[0].textContent}”.`, "error");
        return;
      }
      submitted.set(key, field.value);
      rows.push({ chave: key, valor: value, tipo: storedTypes.get(key) || type });
    }
    if (!rows.length) return;
    editor.saving = true;
    status.textContent = "";
    button.disabled = true;
    button.textContent = "Salvando…";
    try {
      const { error } = await db.from("configuracoes_site").upsert(rows, { onConflict: "chave" });
      if (error) throw error;
      // Changes made while the request was running still need to be saved.
      for (const [key, value] of submitted) saved.set(key, value);
      toast("Configurações salvas. Recarregue o site para ver as mudanças.");
    } catch {
      toast("Não foi possível salvar. Suas alterações continuam aqui. Tente novamente.", "error");
    } finally {
      editor.saving = false;
      button.textContent = "Salvar configurações";
      updateStatus();
    }
  });
}

export function unmount(container) {
  window.removeEventListener("beforeunload", beforeUnload);
  editor = null;
  container?.replaceChildren();
}
