-- Fase 3: Higienização SEO Padrão Google (Eu Amo Urânia)
-- Idempotente: pode ser executada com segurança no SQL Editor do Supabase.
-- 1) Blindagem de atualizado_em contra inflação falsa por visualizações (Google News dateModified)
-- 2) Correção de seo_logo legado em configuracoes_site
-- 3) Remoção do registro de teste eu-amo-urania-teste da vitrine pública
-- 4) Higienização de espaços extras em nomes do Guia e padronização de autoria institucional
-- 5) Categorização das 5 empresas e 6 notícias sem categoria

CREATE OR REPLACE FUNCTION public.preservar_atualizado_em_noticias()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (
    NEW.titulo IS NOT DISTINCT FROM OLD.titulo
    AND NEW.subtitulo IS NOT DISTINCT FROM OLD.subtitulo
    AND NEW.resumo IS NOT DISTINCT FROM OLD.resumo
    AND NEW.conteudo_html IS NOT DISTINCT FROM OLD.conteudo_html
    AND NEW.imagem_url IS NOT DISTINCT FROM OLD.imagem_url
    AND NEW.seo_imagem IS NOT DISTINCT FROM OLD.seo_imagem
    AND NEW.legenda_imagem IS NOT DISTINCT FROM OLD.legenda_imagem
    AND NEW.categoria_id IS NOT DISTINCT FROM OLD.categoria_id
    AND NEW.categoria_nome IS NOT DISTINCT FROM OLD.categoria_nome
    AND NEW.autor IS NOT DISTINCT FROM OLD.autor
    AND NEW.seo_titulo IS NOT DISTINCT FROM OLD.seo_titulo
    AND NEW.seo_descricao IS NOT DISTINCT FROM OLD.seo_descricao
    AND NEW.status IS NOT DISTINCT FROM OLD.status
    AND NEW.publicado_em IS NOT DISTINCT FROM OLD.publicado_em
  ) THEN
    NEW.atualizado_em := OLD.atualizado_em;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_noticias_preservar_atualizado_em_views ON public.noticias;
CREATE TRIGGER zz_noticias_preservar_atualizado_em_views
BEFORE UPDATE ON public.noticias
FOR EACH ROW
EXECUTE FUNCTION public.preservar_atualizado_em_noticias();

CREATE OR REPLACE FUNCTION public.preservar_atualizado_em_guia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (
    NEW.nome IS NOT DISTINCT FROM OLD.nome
    AND NEW.slug IS NOT DISTINCT FROM OLD.slug
    AND NEW.descricao IS NOT DISTINCT FROM OLD.descricao
    AND NEW.categoria_id IS NOT DISTINCT FROM OLD.categoria_id
    AND NEW.categoria_nome IS NOT DISTINCT FROM OLD.categoria_nome
    AND NEW.imagem_url IS NOT DISTINCT FROM OLD.imagem_url
    AND NEW.galeria_urls IS NOT DISTINCT FROM OLD.galeria_urls
    AND NEW.endereco IS NOT DISTINCT FROM OLD.endereco
    AND NEW.horario IS NOT DISTINCT FROM OLD.horario
    AND NEW.opening_hours IS NOT DISTINCT FROM OLD.opening_hours
    AND NEW.whatsapp IS NOT DISTINCT FROM OLD.whatsapp
    AND NEW.telefone IS NOT DISTINCT FROM OLD.telefone
    AND NEW.instagram IS NOT DISTINCT FROM OLD.instagram
    AND NEW.facebook IS NOT DISTINCT FROM OLD.facebook
    AND NEW.site IS NOT DISTINCT FROM OLD.site
    AND NEW.mapa_url IS NOT DISTINCT FROM OLD.mapa_url
    AND NEW.seo_titulo IS NOT DISTINCT FROM OLD.seo_titulo
    AND NEW.seo_descricao IS NOT DISTINCT FROM OLD.seo_descricao
    AND NEW.status IS NOT DISTINCT FROM OLD.status
  ) THEN
    NEW.atualizado_em := OLD.atualizado_em;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_guia_preservar_atualizado_em_views ON public.guia_comercial;
CREATE TRIGGER zz_guia_preservar_atualizado_em_views
BEFORE UPDATE ON public.guia_comercial
FOR EACH ROW
EXECUTE FUNCTION public.preservar_atualizado_em_guia();

-- Corrige seo_logo legado ("Design sem nome (9).png") para o logo horizontal oficial
UPDATE public.configuracoes_site
SET valor = '/assets/1505%20-%20Urania%20-%20Logo%20Horizontal%20-%201.png'
WHERE chave = 'seo_logo'
  AND (valor IS NULL OR lower(valor) LIKE '%design%sem%nome%');

-- Despublica registro de teste do Guia Comercial para sair da busca e do sitemap
UPDATE public.guia_comercial
SET status = 'arquivado'
WHERE slug = 'eu-amo-urania-teste'
  AND status = 'publicado';

-- Remove espaços no início e fim dos nomes das empresas do Guia
UPDATE public.guia_comercial
SET nome = btrim(nome)
WHERE nome <> btrim(nome);

-- Categoriza as 5 empresas publicadas sem categoria
UPDATE public.guia_comercial
SET categoria_id = '4174adc1-5c58-419c-9d7c-4d3b054d9e3c',
    categoria_nome = 'Serviços'
WHERE slug IN ('sergio-eletricista', 'pesk-pag-anzol-de-ouro', 'alpha-industria-metalurgica', 'clube-dos-100')
  AND categoria_nome IS NULL;

UPDATE public.guia_comercial
SET categoria_id = 'fb9a6f44-753b-47d9-be41-a1870fa98285',
    categoria_nome = 'Alimentação'
WHERE slug = 'imperio-lanches'
  AND categoria_nome IS NULL;

-- Categoriza as 6 notícias publicadas sem categoria
UPDATE public.noticias
SET categoria_id = 'eba9513f-82bd-49a7-98dd-951baed7d811',
    categoria_nome = 'Cidade'
WHERE slug = 'tarifa-verde-em-janeiro-sem-custo-extra-nas-contas-de-energia'
  AND categoria_nome IS NULL;

UPDATE public.noticias
SET categoria_id = '0a4abe1f-cabb-44f9-b75a-dc9bb4a760b2',
    categoria_nome = 'Clima'
WHERE slug = 'eclipse-lunar-quase-total-podera-ser-visto-no-interior-de-sao-paulo-nesta-noite'
  AND categoria_nome IS NULL;

UPDATE public.noticias
SET categoria_id = 'f242192a-6025-4978-9770-97ce55f412e7',
    categoria_nome = 'Esportes'
WHERE slug IN (
    'uraniense-titulo-nacional-rodeio-cutiano-cnar-2026',
    '17-ciclistas-urania-regiao-caminho-da-fe-aparecida'
  )
  AND categoria_nome IS NULL;

UPDATE public.noticias
SET categoria_id = 'bde4b494-178a-4731-83c0-6e116c11c903',
    categoria_nome = 'Solidariedade'
WHERE slug = 'juventude-urania-realiza-entrega-de-doces-e-brinquedos-para-criancas'
  AND categoria_nome IS NULL;

UPDATE public.noticias
SET categoria_id = 'bcca7e9b-aca5-4844-9fae-52ef925d5496',
    categoria_nome = 'Política'
WHERE slug = 'dr-juliano-matos-confirma-pre-candidatura-a-deputado-estadual'
  AND categoria_nome IS NULL;

-- Padroniza assinatura institucional da redação e realinha atualizado_em poluído por visualizações
UPDATE public.noticias
SET autor = 'Redação Eu Amo Urânia'
WHERE status = 'publicado'
  AND lower(btrim(coalesce(autor, ''))) IN ('', 'eu amo urânia', 'eu amo urania', 'equipe eu amo urânia', 'equipe eu amo urania');

UPDATE public.noticias
SET atualizado_em = publicado_em
WHERE status = 'publicado'
  AND publicado_em IS NOT NULL
  AND visualizacoes > 0
  AND atualizado_em > publicado_em;
