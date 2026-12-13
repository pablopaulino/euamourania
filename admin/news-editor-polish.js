const esc = (value = "") => String(value ?? "").replace(/[&<>'"]/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "'": "&#39;",
  '"': "&quot;"
}[char]));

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
  const author = value(form, "autor") || "Eu Amo Urânia";

  return `<article class="news-editor-preview-card">
    <h2 class="preview-title">${esc(title)}</h2>
    ${subtitle ? `<p class="preview-subtitle">${esc(subtitle)}</p>` : summary ? `<p class="preview-subtitle">${esc(summary)}</p>` : ""}
    ${image ? `<img src="${esc(image)}" alt="">` : `<div class="news-editor-image-empty">Imagem principal</div>`}
    <div class="preview-meta">${esc(category)} · ${esc(author)} · ${Math.max(1, Math.ceil(words / 220))} min de leitura</div>
  </article>`;
}

function updateAssistant(form) {
  const title = value(form, "titulo");
  const slug = value(form, "slug");
  const summary = value(form, "resumo");
  const image = value(form, "imagem_url");
  const seoTitle = value(form, "seo_titulo") || title;
  const seoDescription = value(form, "seo_descricao") || summary;
  const contentText = window.euamouraniaEditor?.root?.textContent?.trim() || "";
  const words = contentText ? contentText.split(/\s+/).length : 0;
  const publicationDate = value(form, "publicacao_data");
  const publicationTime = value(form, "publicacao_hora");

  const assistant = form.querySelector("[data-news-editor-assistant]");
  if (!assistant) return;

  assistant.innerHTML = `
    <section class="news-editor-side-card">
      <span>Prévia rápida</span>
      ${articlePreview(form, words)}
    </section>
    <section class="news-editor-side-card">
      <span>Sugestões de revisão</span>
      <ul class="news-editor-checklist">
        ${statusItem("Título claro", title.length >= 12, "Tente ser claro e específico.")}
        ${statusItem("Endereço curto", slug.length >= 4 && !/\s/.test(slug), "Usado na URL pública.")}
        ${statusItem("Resumo curto", summary.length >= 60 && summary.length <= 300, "Ideal entre 60 e 300 caracteres.")}
        ${statusItem("Imagem principal", Boolean(image), "Ajuda SEO, WhatsApp e leitura.")}
        ${statusItem("Texto da matéria", words >= 80, `${words} ${words === 1 ? "palavra" : "palavras"} no conteúdo.`)}
        ${statusItem("Publicação definida", Boolean(publicationDate && publicationTime), "Controla a ordem pública da notícia.")}
      </ul>
    </section>
    <section class="news-editor-side-card">
      <span>SEO e compartilhamento</span>
      <ul class="news-editor-checklist">
        ${statusItem("Título SEO", seoTitle.length >= 25 && seoTitle.length <= 70, `${seoTitle.length}/70 caracteres.`)}
        ${statusItem("Descrição SEO", seoDescription.length >= 80 && seoDescription.length <= 160, `${seoDescription.length}/160 caracteres.`)}
        ${statusItem("Imagem social", Boolean(value(form, "seo_imagem") || image), "Se vazio, a imagem principal será usada.")}
      </ul>
    </section>
  `;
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
  setCounter(field(form, "titulo"), 180);
  setCounter(field(form, "subtitulo"), 180);
  setCounter(field(form, "resumo"), 300);
  setCounter(field(form, "seo_titulo"), 70);
  setCounter(field(form, "seo_descricao"), 160);

  window.euamouraniaEditor = quill;
  quill.root.setAttribute("data-placeholder", "Escreva a matéria aqui.");
  const review = form.querySelector(".news-review");
  const showReview = () => { if (review.open) updateAssistant(form); };
  const update = () => {
    showReview();
    const preview = form.querySelector("#news-preview");
    if (!preview.classList.contains("hidden")) {
      preview.classList.add("hidden");
      const trigger = form.querySelector("[data-preview]");
      trigger.textContent = "Pré-visualizar";
      trigger.setAttribute("aria-expanded", "false");
    }
  };
  review.addEventListener("toggle", showReview);
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  quill.on("text-change", update);
  return () => {
    review.removeEventListener("toggle", showReview);
    form.removeEventListener("input", update);
    form.removeEventListener("change", update);
    quill.off?.("text-change", update);
  };
}
