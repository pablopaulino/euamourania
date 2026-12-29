# Upload e biblioteca de mídia

A biblioteca de mídia permite subir, escolher, reutilizar e recortar imagens usadas pelo CMS.

## Onde deve aparecer

Todo campo de imagem editável deve permitir:

- digitar URL;
- usar caminho interno válido;
- selecionar da biblioteca;
- fazer upload;
- editar/recortar quando aplicável.

Áreas principais:

- notícias;
- Guia comercial;
- Turismo;
- Eventos;
- Publicidade;
- Links, quando houver imagem;
- página Urânia;
- configurações públicas editáveis.

## O que não precisa ser editável

Assets estruturais do sistema não devem ser editados casualmente no painel:

- favicon;
- logo principal fixa;
- logo branca fixa;
- ícones internos;
- imagens técnicas de fallback que não aparecem como conteúdo editorial.

## Imagens padrão

Imagens padrão existem para evitar link quebrado.

Devem ser usadas quando:

- notícia não tem imagem;
- empresa não tem imagem;
- evento não tem imagem;
- turismo não tem imagem;
- compartilhamento precisa de fallback.

A imagem padrão global de compartilhamento deve ser a arte oficial configurada para o portal. Turismo pode manter imagem específica quando necessário.

## Imagens em uso

A biblioteca deve identificar imagem usada em:

- notícias;
- empresas;
- turismo;
- eventos simples;
- eventos principais;
- edições;
- publicidade;
- configurações;
- Urânia.

Imagem em uso não deve ser removida sem aviso claro.

## Recomendações de formato

- Notícias: horizontal, boa resolução.
- Guia: imagem quadrada ou levemente retangular, com boa leitura no card.
- Turismo: horizontal, com foco no local.
- Eventos: cartaz ou banner.
- Publicidade: seguir proporção indicada no painel.
- Compartilhamento: imagem ampla, legível em redes sociais.

## Entrega pública via CDN da Vercel (`/media/*`)

- Os registros no banco continuam armazenando a URL canônica do Supabase Storage (`.../storage/v1/object/public/...`) para manter compatibilidade com o `/admin`, biblioteca de mídia, push notifications e aplicativo Viva Urânia.
- Na entrega pública do portal (SSR em `api/` e `lib/`, feeds RSS/Sitemaps/Newsletter e hidratação client-side via `assets/js/image-tools.js` e `assets/card-images/card-image.mjs`), imagens públicas dos buckets `cms-media`, `publicidade` e `achados-perdidos` são servidas pela rota `/media/<bucket>/<caminho>` (com rewrite cacheado de 1 ano no CDN da Vercel e sem `/storage/v1/render/image/`, pois os arquivos já sobem otimizados em `.webp`).
