const runIdle = callback => {
  const trigger = () => {
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(() => callback(), { timeout: 1400 });
    } else {
      setTimeout(callback, 200);
    }
  };
  if (document.readyState === "complete") trigger();
  else addEventListener("load", trigger, { once: true });
};

runIdle(() => {
  import("./guide-recognition.js")
    .then(({ watchGuideRecognitions }) => watchGuideRecognitions(document.getElementById("guide-category-grid")))
    .catch(() => {});
});

const normalize = value => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase();

const form = document.querySelector(".guide-category-search");
const input = document.getElementById("guide-category-search");
const cards = [...document.querySelectorAll(".guide-category-card")];
const empty = document.getElementById("guide-category-empty");

function applyFilter() {
  const term = normalize(input?.value);
  let visible = 0;
  cards.forEach(card => {
    const match = !term || normalize(card.textContent).includes(term);
    card.hidden = !match;
    if (match) visible += 1;
  });
  if (empty) empty.hidden = visible > 0;
}

form?.addEventListener("submit", event => event.preventDefault());
input?.addEventListener("input", applyFilter);

const header = document.querySelector(".site-header");
const menu = document.getElementById("menu-principal");
const menuButton = header?.querySelector(".menu-toggle");
const searchTrigger = header?.querySelector(".search-trigger");
const headerSearchInput = document.getElementById("header-search-input");
const closeSearch = () => {
  header?.classList.remove("search-open");
  searchTrigger?.setAttribute("aria-expanded", "false");
};
searchTrigger?.addEventListener("click", () => {
  menu?.classList.remove("is-open");
  menuButton?.setAttribute("aria-expanded", "false");
  header?.classList.add("search-open");
  searchTrigger.setAttribute("aria-expanded", "true");
  setTimeout(() => headerSearchInput?.focus(), 180);
});
menuButton?.addEventListener("click", () => {
  closeSearch();
  const open = menuButton.getAttribute("aria-expanded") !== "true";
  menuButton.setAttribute("aria-expanded", String(open));
  menu?.classList.toggle("is-open", open);
});
header?.querySelector(".header-search-close")?.addEventListener("click", closeSearch);
addEventListener("keydown", event => { if (event.key === "Escape") closeSearch(); });

document.dispatchEvent(new CustomEvent("guia:renderizado"));
