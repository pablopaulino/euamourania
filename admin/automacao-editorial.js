export function mount(container) {
  const panel = document.createElement("section");
  panel.className = "admin-panel";
  const heading = document.createElement("h2");
  heading.textContent = "Automação indisponível";
  const message = document.createElement("p");
  message.textContent = "Neste ambiente, a equipe precisa criar as pautas manualmente.";
  const link = document.createElement("a");
  link.href = "/admin/noticias";
  link.dataset.view = "noticias";
  link.className = "admin-button secondary";
  link.textContent = "Voltar para Notícias";
  panel.append(heading, message, link);
  container.replaceChildren(panel);
}

export function unmount(container) {
  container?.replaceChildren();
}
