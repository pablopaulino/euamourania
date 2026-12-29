const media = "https://omhcpbphvtihqwdkbsbf.supabase.co/storage/v1/object/public/cms-media/";
const pubMedia = "https://omhcpbphvtihqwdkbsbf.supabase.co/storage/v1/object/public/publicidade/";

const thumbnails = new Map([
  [media + "turismo/2026/07/e6fd7fe2-6faf-4b09-9c9e-6fded939b8ea.png", "/assets/card-images/igreja-matriz-sao-benedito.webp"],
  [media + "guia/2026/07/eda401d8-3afa-4019-8305-08f67976cd34.png", "/assets/card-images/moveis-santa-luzia.webp"],
  [media + "turismo/2026/07/8e2bfe5e-781f-46ec-ad32-91576d224618.webp", "/assets/card-images/borboletario-municipal-turismo.webp"],
  // Notícias em destaque e recentes (elimina hotlinks externos lentos/429 e objetos S3 sem max-age)
  ["https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Electricity_meter.JPG/1280px-Electricity_meter.JPG", "/assets/card-images/conta-luz-bandeira-verde-2027.webp"],
  ["https://upload.wikimedia.org/wikipedia/commons/a/a6/Summer_thermometer.jpg", "/assets/card-images/alerta-vermelho-onda-calor-2026.webp"],
  [media + "noticias/principais/2026/12/moradora-urania-registra-superlua-natal-2026-0e5dfb42.webp", "/assets/card-images/moradora-urania-superlua-natal-2026.webp"],
  [media + "noticias/principais/2026/12/tce-sp-emite-parecer-sobre-as-contas-de-urania-de-666684be.webp", "/assets/card-images/tce-sp-parecer-contas-urania-2024.webp"],
  ["https://i.postimg.cc/nLJCsbFd/13481874-x216.jpg", "/assets/card-images/remanejamento-emendas-santa-casa-2026.webp"],
  [media + "noticias/principais/2026/12/verao-2026-previsao-calor-urania-61df9a5b.webp", "/assets/card-images/verao-2026-previsao-calor-urania.webp"],
  ["https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Ultrasound_machine_setup_in_a_clean_medical_room.jpg/960px-Ultrasound_machine_setup_in_a_clean_medical_room.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail&_=20260315195054", "/assets/card-images/pregao-ultrassonografia-urania-2026.webp"],
  ["https://upload.wikimedia.org/wikipedia/commons/f/f6/IMGSala_de_Aula.jpg", "/assets/card-images/escola-elide-novas-salas-2026.webp"],
  // Empresas em destaque no Guia da Home
  ["https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQVZbStif2KjHbt4bY3yF5NMP0jusuNPFwkshA1LzTVhQ&s", "/assets/card-images/deck-meia-7.webp"],
  ["https://i.postimg.cc/nzXpt080/unnamed-(14).webp", "/assets/card-images/multi-marcas-celulares-papelaria.webp"],
  [media + "guia/2026/10/5e16b19d-53a9-4700-94fd-3cdf85af41b8.webp", "/assets/card-images/gercov-metal-art.webp"],
  // Campanhas publicitárias ativas
  [pubMedia + "imagens/eu-amo-urania-5460e48c.webp", "/assets/card-images/ad-eu-amo-urania-banner.webp"],
  [pubMedia + "imagens/eu-amo-urania-3b2d9240.webp", "/assets/card-images/ad-eu-amo-urania-logo.webp"],
  [pubMedia + "imagens/vale-das-vitorias-2b13efe2.webp", "/assets/card-images/ad-vale-das-vitorias-banner.webp"],
  [pubMedia + "imagens/vale-das-vitorias-27855364.webp", "/assets/card-images/ad-vale-das-vitorias-logo.webp"]
]);

const responsive440 = new Set([
  "/assets/card-images/borboletario-municipal-turismo.webp",
  "/assets/card-images/conta-luz-bandeira-verde-2027.webp",
  "/assets/card-images/alerta-vermelho-onda-calor-2026.webp",
  "/assets/card-images/moradora-urania-superlua-natal-2026.webp",
  "/assets/card-images/tce-sp-parecer-contas-urania-2024.webp",
  "/assets/card-images/remanejamento-emendas-santa-casa-2026.webp",
  "/assets/card-images/verao-2026-previsao-calor-urania.webp",
  "/assets/card-images/pregao-ultrassonografia-urania-2026.webp",
  "/assets/card-images/escola-elide-novas-salas-2026.webp"
]);

const STORAGE_PUBLIC_RE = /^https?:\/\/omhcpbphvtihqwdkbsbf\.supabase\.co\/storage\/v1\/(?:object|render\/image)\/public\/(cms-media|publicidade|achados-perdidos)\/([^?#]+)(?:[?#].*)?$/i;

function resolveThumbnail(value) {
  if (thumbnails.has(value)) return thumbnails.get(value);
  const str = String(value || "");
  if (str.startsWith("/media/cms-media/")) {
    const key = media + str.slice("/media/cms-media/".length);
    if (thumbnails.has(key)) return thumbnails.get(key);
  } else if (str.startsWith("/media/publicidade/")) {
    const key = pubMedia + str.slice("/media/publicidade/".length);
    if (thumbnails.has(key)) return thumbnails.get(key);
  }
  return null;
}

export function cardImage(value) {
  const mapped = resolveThumbnail(value);
  if (mapped) return mapped;
  const match = String(value || "").trim().match(STORAGE_PUBLIC_RE);
  if (match) return `/media/${match[1]}/${match[2]}`;
  return value;
}

export function cardImageSmall(value) {
  const mapped = resolveThumbnail(value) ?? value;
  return responsive440.has(mapped) ? mapped.replace(/\.webp$/, "-440w.webp") : "";
}
