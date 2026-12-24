import { requestSeoAssist, setFormFieldValue } from "./seo-copilot.js";

const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "'": "&#39;",
  '"': "&quot;"
}[char]));

const textOnly = (html = "") => {
  const div = document.createElement("div");
  div.innerHTML = html || "";
  return div.textContent?.replace(/\s+/g, " ").trim() || "";
};

function field(form, name) {
  return form.elements?.[name] || null;
}

function value(form, name) {
  return field(form, name)?.value?.trim() || "";
}

function setCounter(input, max) {
  if (!input || input.dataset.counterReady) return;
  input.dataset.counterReady = "1";
  const counter = document.createElement("small");
  counter.className = "news-editor-counter";
  counter.id = `${input.id}-count`;
  input.setAttribute("aria-describedby", counter.id);
  input.insertAdjacentElement("afterend", counter);
  const update = () => {
    const length = input.value.length;
    counter.textContent = `${length}/${max} caracteres`;
    counter.classList.toggle("is-over", Boolean(max && length > max));
  };
  input.addEventListener("input", update);
  update();
}

function statusItem(label, ok, detail = "") {
  return `<li class="${ok ? "ok" : "pending"}"><span aria-hidden="true">${ok ? "✓" : "·"}</span><div><span class="sr-only">${ok ? "Conferido" : "Sugestão"}</span><strong>${esc(label)}</strong>${detail ? `<small>${esc(detail)}</small>` : ""}</div></li>`;
}

function articlePreview(form, words) {
  const title = value(form, "titulo") || "Título da notícia";
  const subtitle = value(form, "subtitulo");
  const summary = value(form, "resumo");
  const image = value(form, "imagem_url");
  const category = field(form, "categoria_id")?.selectedOptions?.[0]?.textContent?.trim() || "Notícias";
  const author = value(form, "autor") || "Redação Eu Amo Urânia";

  return `<article class="news-editor-preview-card">
    <h2 class="preview-title">${esc(title)}</h2>
    ${subtitle ? `<p class="preview-subtitle">${esc(subtitle)}</p>` : summary ? `<p class="preview-subtitle">${esc(summary)}</p>` : ""}
    ${image ? `<img src="${esc(image)}" alt="">` : `<div class="news-editor-image-empty">Imagem principal</div>`}
    <div class="preview-meta">${esc(category)} · ${esc(author)} · ${Math.max(1, Math.ceil(words / 220))} min de leitura</div>
  </article>`;
}

const imageWidthCache = new Map();

function checkCoverWidth(url, onResolved) {
  if (!url || !/^https?:\/\/|^\//i.test(url)) return null;
  if (imageWidthCache.has(url)) return imageWidthCache.get(url);
  imageWidthCache.set(url, 0);
  const probe = new Image();
  probe.onload = () => {
    imageWidthCache.set(url, probe.naturalWidth || 0);
    onResolved?.();
  };
  probe.onerror = () => imageWidthCache.set(url, -1);
  probe.src = url;
  return 0;
}

function updateAssistant(form) {
  const title = value(form, "titulo");
  const subtitle = value(form, "subtitulo");
  const slug = value(form, "slug");
  const summary = value(form, "resumo");
  const image = value(form, "imagem_url");
  const caption = value(form, "legenda_imagem");
  const category = field(form, "categoria_id")?.selectedOptions?.[0]?.textContent?.trim() || "";
  const hasCategory = Boolean(field(form, "categoria_id")?.value);
  const seoTitle = value(form, "seo_titulo") || title;
  const seoDescription = value(form, "seo_descricao") || summary;
  const contentHtml = window.euamouraniaEditor?.root?.innerHTML || document.querySelector("#editor .ql-editor")?.innerHTML || "";
  const contentText = textOnly(contentHtml);
  const words = contentText ? contentText.split(/\s+/).length : 0;
  const hasSubheadings = /<h[23]\b/i.test(contentHtml);
  const internalLinkCount = (contentHtml.match(/<a\b[^>]+href=["'](?:\/(?!\/)|https:\/\/euamourania\.com\.br)/gi) || []).length;
  const publicationDate = value(form, "publicacao_data");
  const publicationTime = value(form, "publicacao_hora");
  const coverWidth = image ? checkCoverWidth(image, () => updateAssistant(form)) : null;

  const liveSlot = form.querySelector("[data-news-editor-live]");
  if (!liveSlot) return;

  const checks = [
    ["Headline Google News (≤ 110)", title.length >= 15 && title.length <= 110, `${title.length}/110 caracteres.`],
    ["Categoria editorial", hasCategory, hasCategory ? category : "Obrigatória para breadcrumb e seção."],
    ["Linha fina (subtítulo)", subtitle.length >= 25, subtitle ? `${subtitle.length} caracteres.` : "Ajuda contexto e retenção."],
    ["Imagem ≥ 1200px (Discover)", Boolean(image) && (coverWidth === null || coverWidth === 0 || coverWidth >= 1200), !image ? "Adicione foto horizontal grande." : coverWidth > 0 ? `Largura detectada: ${coverWidth}px (ideal ≥ 1200px).` : "Verificando largura da imagem…"],
    ["Legenda / alt da foto", caption.length >= 15, caption ? "Texto alternativo preenchido." : "Descreva a foto para Google Imagens e acessibilidade."],
    ["Subtítulos H2/H3 no texto", hasSubheadings || words < 180, hasSubheadings ? "Boa escaneabilidade." : "Adicione 1–2 subtítulos (H2) no texto."],
    ["Links internos na matéria", internalLinkCount >= 1, internalLinkCount ? `${internalLinkCount} link(s) interno(s).` : "Conecte a notícias, Guia, Turismo ou /urania/."],
    ["Profundidade editorial", words >= 180, `${words} ${words === 1 ? "palavra" : "palavras"} (ideal ≥ 180).`],
    ["Título SEO sem corte", seoTitle.length >= 30 && seoTitle.length <= 58, `${seoTitle.length}/55 chars (com marca cabe sem truncar).`],
    ["Descrição SEO (120–158)", seoDescription.length >= 120 && seoDescription.length <= 158, `${seoDescription.length}/158 caracteres.`],
    ["Endereço e publicação", slug.length >= 4 && !/\s/.test(slug) && Boolean(publicationDate && publicationTime), "URL limpa + data/hora definidas."]
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  const score = Math.round((passed / checks.length) * 100);

  liveSlot.innerHTML = `
    <section class="news-editor-side-card">
      <span>Prévia rápida</span>
      ${articlePreview(form, words)}
    </section>
    <section class="news-editor-side-card">
      <div class="seo-score-head">
        <span>Semáforo Google News &amp; Discover</span>
        <strong class="seo-score-pill" data-level="${score >= 85 ? "ok" : score >= 60 ? "mid" : "low"}">${score}%</strong>
      </div>
      <ul class="news-editor-checklist">
        ${checks.map(([label, ok, detail]) => statusItem(label, ok, detail)).join("")}
      </ul>
    </section>
  `;
}

function mountNewsSeoCopilot(form, container, onUpdated) {
  if (!container || container.querySelector(".news-seo-copilot-card")) return;
  const card = document.createElement("section");
  card.className = "news-editor-side-card news-seo-copilot-card";
  card.innerHTML = `
    <span>Copiloto SEO com IA (Padrão Google)</span>
    <p class="news-seo-copilot-hint">Sugere título SEO sem corte, descrição, linha fina, legenda e links internos reais do portal — sempre com sua revisão.</p>
    <button type="button" class="admin-button news-seo-copilot-btn" data-news-seo-run>✨ Otimizar SEO com IA</button>
    <p class="news-seo-copilot-status" role="status" aria-live="polite" data-news-seo-status></p>
    <div class="news-seo-copilot-result" data-news-seo-result hidden></div>
  `;
  container.prepend(card);

  const runBtn = card.querySelector("[data-news-seo-run]");
  const statusEl = card.querySelector("[data-news-seo-status]");
  const resultEl = card.querySelector("[data-news-seo-result]");
  let lastData = null;

  runBtn.addEventListener("click", async () => {
    runBtn.disabled = true;
    runBtn.textContent = "Analisando matéria…";
    statusEl.textContent = "";
    try {
      const editorHtml = window.euamouraniaEditor?.root?.innerHTML || document.querySelector("#editor .ql-editor")?.innerHTML || "";
      const category = field(form, "categoria_id")?.selectedOptions?.[0]?.textContent?.trim() || "";
      const payload = {
        tipo: "noticia",
        titulo: value(form, "titulo"),
        subtitulo: value(form, "subtitulo"),
        resumo: value(form, "resumo"),
        slug: value(form, "slug"),
        legenda_imagem: value(form, "legenda_imagem"),
        categoria_nome: field(form, "categoria_id")?.value ? category : "",
        conteudo_html: editorHtml
      };
      const data = await requestSeoAssist(payload);
      lastData = data;
      resultEl.hidden = false;
      const linksHtml = Array.isArray(data.links_internos) && data.links_internos.length
        ? `<div class="seo-copilot-links">
            <strong>Links internos verificados</strong>
            <ul>${data.links_internos.map((link, idx) => `
              <li>
                <div><a href="${esc(link.url)}" target="_blank" rel="noopener">${esc(link.anchor)}</a><small>${esc(link.motivo || link.url)}</small></div>
                <button type="button" class="admin-button secondary" data-insert-internal-link="${idx}">Inserir</button>
              </li>`).join("")}
            </ul>
          </div>`
        : "";
      const h2Html = Array.isArray(data.subtitulos_sugeridos) && data.subtitulos_sugeridos.length
        ? `<div class="seo-copilot-h2s"><strong>Subtítulos (H2) sugeridos</strong><ul>${data.subtitulos_sugeridos.map(h => `<li>${esc(h)}</li>`).join("")}</ul></div>`
        : "";
      resultEl.innerHTML = `
        <p class="seo-copilot-origin">Tema: <strong>${esc(data.tema_editorial || "Urânia")}</strong> · <em>${data.origem === "gemini" ? "IA Gemini" : "Análise editorial"}</em></p>
        <dl class="seo-copilot-dl">
          <div><dt>Título SEO (${(data.seo_titulo || "").length} chars)</dt><dd>${esc(data.seo_titulo || "")}</dd></div>
          <div><dt>Descrição SEO (${(data.seo_descricao || "").length} chars)</dt><dd>${esc(data.seo_descricao || "")}</dd></div>
          <div><dt>Subtítulo sugerido</dt><dd>${esc(data.subtitulo || "")}</dd></div>
          <div><dt>Legenda / Alt da foto</dt><dd>${esc(data.legenda_imagem || "")}</dd></div>
        </dl>
        <div class="seo-copilot-actions">
          <button type="button" class="admin-button" data-apply-news-seo="seo">Aplicar Título + Descrição SEO</button>
          <button type="button" class="admin-button secondary" data-apply-news-seo="all">Preencher vazios (Subtítulo/Legenda)</button>
        </div>
        ${h2Html}
        ${linksHtml}
        ${Array.isArray(data.alertas) && data.alertas.length ? `<ul class="seo-copilot-alerts">${data.alertas.map(a => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
      `;
      statusEl.textContent = "Sugestões prontas. Revise antes de aplicar.";
    } catch (error) {
      statusEl.textContent = error.message || "Falha ao gerar sugestões.";
    } finally {
      runBtn.disabled = false;
      runBtn.textContent = "✨ Otimizar SEO com IA";
    }
  });

  resultEl.addEventListener("click", event => {
    const applyBtn = event.target.closest("[data-apply-news-seo]");
    if (applyBtn && lastData) {
      const mode = applyBtn.dataset.applyNewsSeo;
      if (lastData.seo_titulo) setFormFieldValue(form, "seo_titulo", lastData.seo_titulo);
      if (lastData.seo_descricao) setFormFieldValue(form, "seo_descricao", lastData.seo_descricao);
      if (mode === "all") {
        if (lastData.subtitulo && !value(form, "subtitulo")) setFormFieldValue(form, "subtitulo", lastData.subtitulo);
        if (lastData.legenda_imagem && !value(form, "legenda_imagem")) setFormFieldValue(form, "legenda_imagem", lastData.legenda_imagem);
      }
      statusEl.textContent = "Campos aplicados. Revise o texto antes de publicar.";
      onUpdated?.();
      return;
    }
    const insertBtn = event.target.closest("[data-insert-internal-link]");
    if (insertBtn && lastData) {
      const idx = Number(insertBtn.dataset.insertInternalLink);
      const link = lastData.links_internos?.[idx];
      if (!link?.url) return;
      const quill = window.euamouraniaEditor;
      if (quill) {
        const range = quill.getSelection();
        const index = range ? range.index : Math.max(0, quill.getLength() - 1);
        const label = `Leia também: ${link.anchor}`;
        quill.insertText(index, `\n${label}\n`, "user");
        quill.formatText(index + 1 + "Leia também: ".length, link.anchor.length, "link", link.url, "user");
        insertBtn.textContent = "Inserido ✓";
        insertBtn.disabled = true;
        statusEl.textContent = `Link interno para ${link.url} inserido no texto.`;
        onUpdated?.();
      } else {
        navigator.clipboard?.writeText(`https://euamourania.com.br${link.url}`).catch(() => {});
        insertBtn.textContent = "Copiado";
      }
    }
  });
}

export function enhanceNewsForm(form, quill) {
  if (!form || form.dataset.newsEditorPolished) return;
  form.dataset.newsEditorPolished = "1";
  const toolbar = form.querySelector(".ql-toolbar");
  if (toolbar) {
    toolbar.setAttribute("aria-label", "Formatação do texto");
    const labels = {
      ".ql-bold": "Negrito", ".ql-italic": "Itálico", ".ql-blockquote": "Citação",
      ".ql-list[value=ordered]": "Lista numerada", ".ql-list[value=bullet]": "Lista com marcadores",
      ".ql-link": "Inserir link", ".ql-image": "Inserir imagem", ".ql-video": "Inserir vídeo",
      ".ql-clean": "Limpar formatação", ".ql-header .ql-picker-label": "Estilo do parágrafo"
    };
    for (const [selector, label] of Object.entries(labels)) {
      const control = toolbar.querySelector(selector);
      if (control) {
        control.setAttribute("aria-label", label);
        control.setAttribute("title", label);
      }
    }
  }
  setCounter(field(form, "titulo"), 110);
  setCounter(field(form, "subtitulo"), 180);
  setCounter(field(form, "resumo"), 300);
  setCounter(field(form, "seo_titulo"), 55);
  setCounter(field(form, "seo_descricao"), 158);

  const editor = quill || window.Quill?.find?.(form.querySelector("#editor"));
  if (editor) {
    window.euamouraniaEditor = editor;
    editor.root?.setAttribute("data-placeholder", "Escreva a matéria aqui.");
  }

  const assistant = form.querySelector("[data-news-editor-assistant]");
  if (assistant && !assistant.querySelector("[data-news-editor-live]")) {
    const liveSlot = document.createElement("div");
    liveSlot.className = "news-editor-live-slot";
    liveSlot.dataset.newsEditorLive = "1";
    assistant.append(liveSlot);
  }

  const review = form.querySelector(".news-review");
  const showReview = () => { if (!review || review.open) updateAssistant(form); };
  const update = () => {
    showReview();
    const preview = form.querySelector("#news-preview");
    if (preview && !preview.classList.contains("hidden")) {
      preview.classList.add("hidden");
      const trigger = form.querySelector("[data-preview]");
      if (trigger) {
        trigger.textContent = "Pré-visualizar";
        trigger.setAttribute("aria-expanded", "false");
      }
    }
  };
  if (assistant) mountNewsSeoCopilot(form, assistant, () => updateAssistant(form));
  review?.addEventListener("toggle", showReview);
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  editor?.on?.("text-change", update);
  showReview();
  return () => {
    review?.removeEventListener("toggle", showReview);
    form.removeEventListener("input", update);
    form.removeEventListener("change", update);
    editor?.off?.("text-change", update);
  };
}
