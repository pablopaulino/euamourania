-- Amplia midia_cms_em_uso para proteger comprovantes do Melhores de Urania,
-- notificacoes push, iniciativas comunitarias, sugestoes da home, premios do Natal Premiado
-- e miniaturas -thumb.webp correspondentes.

CREATE OR REPLACE FUNCTION public.midia_cms_em_uso(p_url text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  with candidatos as (
    select btrim(p_url) as url
    union
    select replace(btrim(p_url), '-thumb.webp', '.webp') as url
    where btrim(p_url) ilike '%-thumb.webp'
  )
  select
    p_url is not null
    and btrim(p_url) <> ''
    and exists (
      select 1
      from candidatos c
      where
        exists(select 1 from public.catalogo_produto_imagens where url = c.url)
        or exists(
          select 1
          from public.noticias
          where imagem_url = c.url
            or seo_imagem = c.url
            or position(c.url in coalesce(conteudo_html, '')) > 0
        )
        or exists(
          select 1
          from public.guia_comercial
          where imagem_url = c.url
            or position(c.url in coalesce(galeria_urls::text, '')) > 0
        )
        or exists(
          select 1
          from public.turismo
          where imagem_url = c.url
            or position(c.url in coalesce(galeria_urls::text, '')) > 0
            or position(c.url in coalesce(conteudo_html, '')) > 0
        )
        or exists(
          select 1
          from public.eventos
          where imagem_url = c.url
        )
        or exists(
          select 1
          from public.eventos_principais
          where imagem_capa_url = c.url
            or position(c.url in coalesce(galeria_historica::text, '')) > 0
            or position(c.url in coalesce(historia_html, '')) > 0
        )
        or exists(
          select 1
          from public.eventos_edicoes
          where cartaz_url = c.url
            or banner_url = c.url
            or position(c.url in coalesce(galeria::text, '')) > 0
            or position(c.url in coalesce(patrocinadores::text, '')) > 0
            or position(c.url in coalesce(programacao_html, '')) > 0
            or position(c.url in coalesce(atracoes_html, '')) > 0
            or position(c.url in coalesce(resumo_pos_evento_html, '')) > 0
        )
        or exists(
          select 1
          from public.newsletters
          where imagem_url = c.url
            or position(c.url in coalesce(conteudo_html, '')) > 0
            or position(c.url in coalesce(configuracao_futura::text, '')) > 0
        )
        or exists(
          select 1
          from public.campanhas_publicitarias
          where imagem_url = c.url
            or logo_empresa_url = c.url
            or position(c.url in coalesce(configuracao_futura::text, '')) > 0
        )
        or exists(
          select 1
          from public.melhores_edicoes
          where imagem_capa_url = c.url
            or position(c.url in coalesce(regulamento, '')) > 0
            or position(c.url in coalesce(metodologia, '')) > 0
        )
        or exists(
          select 1
          from public.melhores_categorias
          where imagem_url = c.url
        )
        or exists(
          select 1
          from public.melhores_indicados
          where imagem_url = c.url
            or position(c.url in coalesce(descricao_completa, '')) > 0
        )
        or exists(
          select 1
          from public.melhores_instagram_votos
          where comprovante_url = c.url
            or comprovante_url_2 = c.url
        )
        or exists(
          select 1
          from public.app_melhores_vencedores
          where imagem_url = c.url
        )
        or exists(
          select 1
          from public.app_notificacoes
          where imagem_url = c.url
        )
        or exists(
          select 1
          from public.iniciativas_comunitarias
          where imagem_capa_url = c.url
        )
        or exists(
          select 1
          from public.home_sugestoes_momento
          where imagem_url_override = c.url
        )
        or exists(
          select 1
          from public.natal_premiado_prizes
          where image_url = c.url
        )
        or exists(
          select 1
          from public.configuracoes_site
          where valor = c.url
            or position(c.url in coalesce(valor, '')) > 0
        )
    );
$function$;

REVOKE ALL ON FUNCTION public.midia_cms_em_uso(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.midia_cms_em_uso(text) TO authenticated, service_role;

-- Amplia permissoes RBAC de upload no bucket cms-media para todas as pastas do admin
-- (publicidade, banners, vantagens, iniciativas, catalogos, configuracoes e biblioteca).
CREATE OR REPLACE FUNCTION public.pode_gerenciar_midia_cms(p_nome text, p_acao text DEFAULT 'editar'::text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  select case split_part(coalesce(p_nome,''),'/',1)
    when 'noticias' then
      public.tem_permissao_admin('noticias',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('noticias','editar'))
    when 'guia' then
      public.tem_permissao_admin('guia_comercial',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('guia_comercial','editar'))
    when 'turismo' then
      public.tem_permissao_admin('turismo',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('turismo','editar'))
    when 'eventos' then
      public.tem_permissao_admin('eventos',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('eventos','editar'))
    when 'comunicacao' then
      public.tem_permissao_admin('comunicacao',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('comunicacao','editar'))
    when 'melhores' then
      public.tem_permissao_admin('melhores',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('melhores','editar'))
    when 'publicidade' then
      public.tem_permissao_admin('publicidade',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('publicidade','editar'))
    when 'banners' then
      public.tem_permissao_admin('banners',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('banners','editar'))
    when 'vantagens' then
      public.tem_permissao_admin('vantagens',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('vantagens','editar'))
    when 'iniciativas' then
      public.tem_permissao_admin('iniciativas',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('iniciativas','editar'))
    when 'catalogos' then
      public.tem_permissao_admin('guia_comercial',p_acao)
      or (p_acao='criar' and public.tem_permissao_admin('guia_comercial','editar'))
    when 'configuracoes' then
      public.is_super_admin()
    when 'biblioteca' then
      public.is_super_admin()
    when 'natal-premiado' then
      public.is_super_admin()
    else false
  end;
$function$;
