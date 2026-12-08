-- Evolução Profissional da Central de Audiência (Site + App):
-- 1. obter_audiencia_avancada: engajamento (tempo ativo + scroll + leitura qualificada), categorias editoriais, horários/dias de pico e inteligência comercial (Site + App + funis)
-- 2. obter_audiencia_app: período anterior (tendência ↑/↓) e série diária do App
-- 3. obter_progresso_metas_audiencia + salvar_metas_audiencia: metas mensais editáveis com ritmo projetado

-- 1. obter_audiencia_avancada enriquecida
create or replace function public.obter_audiencia_avancada(p_inicio date, p_fim date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_dias integer;
  v_anterior_inicio date;
  v_anterior_fim date;
  v_resultado jsonb;
begin
  if not public.tem_permissao_admin('insights', 'ler') then
    raise exception 'Sem permissão para consultar audiência.' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null or p_inicio > p_fim or p_fim - p_inicio > 366 then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  v_dias := p_fim - p_inicio + 1;
  v_anterior_fim := p_inicio - 1;
  v_anterior_inicio := v_anterior_fim - v_dias + 1;

  with periodo_atual as (
    select *,
      (origem = 'app' or dispositivo in ('ios', 'android') or anonymous_id is not null) as is_app
    from public.analytics_eventos
    where dia between p_inicio and p_fim
  ),
  periodo_anterior as (
    select *,
      (origem = 'app' or dispositivo in ('ios', 'android') or anonymous_id is not null) as is_app
    from public.analytics_eventos
    where dia between v_anterior_inicio and v_anterior_fim
  ),
  eng_atual as (
    select
      recurso_tipo,
      recurso_id,
      coalesce(nullif(metadados->>'tipo_pagina', ''), recurso_tipo, 'outros') as tipo_pagina,
      case when coalesce(metadados->>'duracao_seg', '') ~ '^\d+$'
        then least(1800, greatest(0, (metadados->>'duracao_seg')::integer))
        else null end as duracao_seg,
      case when coalesce(metadados->>'scroll_pct', '') ~ '^\d+$'
        then least(100, greatest(0, (metadados->>'scroll_pct')::integer))
        else null end as scroll_pct,
      coalesce((metadados->>'leitura_qualificada')::boolean, false) as leitura_qualificada
    from periodo_atual
    where not is_app and tipo = 'page_engagement'
  ),
  eng_anterior as (
    select
      coalesce(nullif(metadados->>'tipo_pagina', ''), recurso_tipo, 'outros') as tipo_pagina,
      case when coalesce(metadados->>'duracao_seg', '') ~ '^\d+$'
        then least(1800, greatest(0, (metadados->>'duracao_seg')::integer))
        else null end as duracao_seg,
      case when coalesce(metadados->>'scroll_pct', '') ~ '^\d+$'
        then least(100, greatest(0, (metadados->>'scroll_pct')::integer))
        else null end as scroll_pct,
      coalesce((metadados->>'leitura_qualificada')::boolean, false) as leitura_qualificada
    from periodo_anterior
    where not is_app and tipo = 'page_engagement'
  ),
  eng_por_noticia as (
    select
      recurso_id as id,
      count(*)::integer as amostras,
      coalesce(round(avg(duracao_seg))::integer, 0) as tempo_medio_seg,
      coalesce(round(avg(scroll_pct))::integer, 0) as scroll_medio_pct,
      count(*) filter (where leitura_qualificada)::integer as leituras_qualificadas
    from eng_atual
    where recurso_tipo = 'noticia' and recurso_id is not null and duracao_seg is not null
    group by recurso_id
  ),
  noticias_site_ev as (
    select recurso_id as id, count(*)::integer as total
    from periodo_atual
    where not is_app and tipo = 'noticia_view' and recurso_id is not null
    group by recurso_id
  ),
  noticias_site_pv as (
    select n.id, count(*)::integer as total
    from periodo_atual e
    join public.noticias n
      on n.slug = substring(split_part(e.pagina, '?', 1) from '^/noticias/([^/?#]+)')
    where not e.is_app and e.tipo = 'page_view' and e.pagina like '/noticias/%'
    group by n.id
  ),
  noticias_app_ev as (
    select recurso_id as id, count(*)::integer as total
    from periodo_atual
    where is_app and tipo = 'noticia_view' and recurso_id is not null
    group by recurso_id
  ),
  noticias_unificado as (
    select
      coalesce(s.id, p.id, a.id) as id,
      coalesce(n.titulo, 'Notícia removida') as nome,
      n.slug,
      coalesce(nullif(trim(n.categoria_nome), ''), 'Geral') as categoria_nome,
      greatest(coalesce(s.total, 0), coalesce(p.total, 0))::integer as site,
      coalesce(a.total, 0)::integer as app,
      (greatest(coalesce(s.total, 0), coalesce(p.total, 0)) + coalesce(a.total, 0))::integer as total,
      coalesce(en.tempo_medio_seg, 0)::integer as tempo_medio_seg,
      coalesce(en.scroll_medio_pct, 0)::integer as scroll_medio_pct,
      coalesce(en.leituras_qualificadas, 0)::integer as leituras_qualificadas,
      coalesce(en.amostras, 0)::integer as amostras_engajamento
    from noticias_site_ev s
    full outer join noticias_site_pv p on p.id = s.id
    full outer join noticias_app_ev a on a.id = coalesce(s.id, p.id)
    left join public.noticias n on n.id = coalesce(s.id, p.id, a.id)
    left join eng_por_noticia en on en.id = coalesce(s.id, p.id, a.id)
    where greatest(coalesce(s.total, 0), coalesce(p.total, 0)) + coalesce(a.total, 0) > 0
  ),
  noticias_ant_site_ev as (
    select recurso_id as id, count(*)::integer as total
    from periodo_anterior
    where not is_app and tipo = 'noticia_view' and recurso_id is not null
    group by recurso_id
  ),
  noticias_ant_site_pv as (
    select n.id, count(*)::integer as total
    from periodo_anterior e
    join public.noticias n
      on n.slug = substring(split_part(e.pagina, '?', 1) from '^/noticias/([^/?#]+)')
    where not e.is_app and e.tipo = 'page_view' and e.pagina like '/noticias/%'
    group by n.id
  ),
  noticias_ant_app_ev as (
    select recurso_id as id, count(*)::integer as total
    from periodo_anterior
    where is_app and tipo = 'noticia_view' and recurso_id is not null
    group by recurso_id
  ),
  noticias_anterior_totais as (
    select
      coalesce(sum(greatest(coalesce(s.total, 0), coalesce(p.total, 0))), 0)::integer as site,
      coalesce(sum(coalesce(a.total, 0)), 0)::integer as app,
      coalesce(sum(greatest(coalesce(s.total, 0), coalesce(p.total, 0)) + coalesce(a.total, 0)), 0)::integer as total
    from noticias_ant_site_ev s
    full outer join noticias_ant_site_pv p on p.id = s.id
    full outer join noticias_ant_app_ev a on a.id = coalesce(s.id, p.id)
  ),
  recursos_agrupados as (
    select
      case
        when recurso_tipo = 'empresa' or tipo = 'empresa_view' then 'guia'
        else recurso_tipo
      end as tipo_norm,
      recurso_id as id,
      count(*)::integer as total,
      count(*) filter (where not is_app)::integer as site,
      count(*) filter (where is_app)::integer as app
    from periodo_atual
    where recurso_id is not null
      and (
        (not is_app and tipo in ('guia_view', 'guia_click', 'turismo_view', 'turismo_click', 'evento_view', 'evento_click', 'iniciativa_view', 'link_click'))
        or (is_app and tipo in ('empresa_view', 'turismo_view', 'evento_view'))
      )
    group by 1, 2
  ),
  recursos_ranqueados as (
    select
      tipo_norm as tipo,
      id,
      total,
      site,
      app,
      row_number() over (partition by tipo_norm order by total desc) as rn
    from recursos_agrupados
    where tipo_norm is not null
  ),
  empresas_unificado as (
    select
      e.recurso_id as id,
      coalesce(g.nome, 'Empresa não encontrada') as nome,
      g.slug,
      count(*) filter (where not e.is_app and e.tipo = 'guia_view')::integer as visitas_site,
      count(*) filter (where e.is_app and e.tipo = 'empresa_view')::integer as visitas_app,
      count(*) filter (where (not e.is_app and e.tipo = 'guia_view') or (e.is_app and e.tipo = 'empresa_view'))::integer as visitas,
      count(*) filter (where e.tipo in ('whatsapp_click', 'empresa_whatsapp_click'))::integer as whatsapp,
      count(*) filter (where e.tipo = 'empresa_phone_click')::integer as telefone,
      count(*) filter (where e.tipo = 'empresa_map_click')::integer as rotas,
      count(*) filter (where not e.is_app and e.tipo in ('instagram_click', 'external_click', 'guia_click'))::integer as cliques_site,
      count(*) filter (where e.tipo in ('whatsapp_click', 'empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'instagram_click', 'external_click'))::integer as acoes
    from periodo_atual e
    left join public.guia_comercial g on g.id = e.recurso_id
    where e.recurso_id is not null
      and (e.recurso_tipo in ('guia', 'guia_comercial', 'empresa') or e.tipo in ('guia_view', 'empresa_view', 'empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click'))
    group by e.recurso_id, g.nome, g.slug
  ),
  pico_horas as (
    select
      gs.h as hora,
      count(e.id) filter (where not e.is_app and e.tipo = 'page_view')::integer as site,
      count(e.id) filter (where e.is_app and e.tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view'))::integer as app,
      count(e.id) filter (where (not e.is_app and e.tipo = 'page_view') or (e.is_app and e.tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view')))::integer as total
    from generate_series(0, 23) as gs(h)
    left join periodo_atual e
      on extract(hour from e.criado_em at time zone 'America/Sao_Paulo')::integer = gs.h
    group by gs.h
    order by gs.h
  ),
  pico_dias as (
    select
      gs.d as dow,
      (array['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'])[gs.d + 1] as label,
      count(e.id) filter (where not e.is_app and e.tipo = 'page_view')::integer as site,
      count(e.id) filter (where e.is_app and e.tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view'))::integer as app,
      count(e.id) filter (where (not e.is_app and e.tipo = 'page_view') or (e.is_app and e.tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view')))::integer as total
    from generate_series(0, 6) as gs(d)
    left join periodo_atual e
      on extract(dow from e.criado_em at time zone 'America/Sao_Paulo')::integer = gs.d
    group by gs.d
    order by gs.d
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim),
    'resumo', jsonb_build_object(
      'eventos', (select count(*) from periodo_atual where not is_app),
      'visualizacoes', (select count(*) from periodo_atual where not is_app and tipo = 'page_view'),
      'visualizacoes_app', (select count(*) from periodo_atual where is_app and tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view')),
      'visitantes', (select count(distinct sessao_hash) from periodo_atual where not is_app and sessao_hash is not null),
      'visitantes_app', (select count(distinct sessao_hash) from periodo_atual where is_app and sessao_hash is not null),
      'noticias', coalesce((select sum(total)::integer from noticias_unificado), 0),
      'noticias_site', coalesce((select sum(site)::integer from noticias_unificado), 0),
      'noticias_app', coalesce((select sum(app)::integer from noticias_unificado), 0),
      'whatsapp', (select count(*) from periodo_atual where not is_app and tipo = 'whatsapp_click'),
      'externos', (select count(*) from periodo_atual where not is_app and tipo in ('external_click', 'instagram_click')),
      'cliques_conteudo', (select count(*) from periodo_atual where not is_app and tipo in ('guia_click', 'turismo_click', 'evento_click', 'link_click', 'share_click')),
      'acoes_app', (select count(*) from periodo_atual where is_app and tipo in ('empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'turismo_map_click', 'telefone_util_call_click', 'telefone_util_whatsapp_click'))
    ),
    'anterior', jsonb_build_object(
      'visualizacoes', (select count(*) from periodo_anterior where not is_app and tipo = 'page_view'),
      'visualizacoes_app', (select count(*) from periodo_anterior where is_app and tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view')),
      'visitantes', (select count(distinct sessao_hash) from periodo_anterior where not is_app and sessao_hash is not null),
      'visitantes_app', (select count(distinct sessao_hash) from periodo_anterior where is_app and sessao_hash is not null),
      'noticias', (select total from noticias_anterior_totais),
      'noticias_site', (select site from noticias_anterior_totais),
      'noticias_app', (select app from noticias_anterior_totais),
      'whatsapp', (select count(*) from periodo_anterior where not is_app and tipo = 'whatsapp_click'),
      'externos', (select count(*) from periodo_anterior where not is_app and tipo in ('external_click', 'instagram_click')),
      'cliques_conteudo', (select count(*) from periodo_anterior where not is_app and tipo in ('guia_click', 'turismo_click', 'evento_click', 'link_click', 'share_click')),
      'acoes_app', (select count(*) from periodo_anterior where is_app and tipo in ('empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'turismo_map_click', 'telefone_util_call_click', 'telefone_util_whatsapp_click'))
    ),
    'engajamento', jsonb_build_object(
      'amostras', (select count(*)::integer from eng_atual where duracao_seg is not null),
      'amostras_noticias', (select count(*)::integer from eng_atual where tipo_pagina = 'noticia' and duracao_seg is not null),
      'tempo_medio_seg', coalesce((select round(avg(duracao_seg))::integer from eng_atual where duracao_seg is not null), 0),
      'tempo_medio_noticia_seg', coalesce((select round(avg(duracao_seg))::integer from eng_atual where tipo_pagina = 'noticia' and duracao_seg is not null), 0),
      'scroll_medio_pct', coalesce((select round(avg(scroll_pct))::integer from eng_atual where scroll_pct is not null), 0),
      'scroll_medio_noticia_pct', coalesce((select round(avg(scroll_pct))::integer from eng_atual where tipo_pagina = 'noticia' and scroll_pct is not null), 0),
      'taxa_leitura_qualificada_pct', coalesce((
        select round(100.0 * count(*) filter (where leitura_qualificada) / nullif(count(*), 0))::integer
        from eng_atual where tipo_pagina = 'noticia' and duracao_seg is not null
      ), 0),
      'taxa_saida_rapida_pct', coalesce((
        select round(100.0 * count(*) filter (where duracao_seg < 10) / nullif(count(*), 0))::integer
        from eng_atual where duracao_seg is not null
      ), 0),
      'anterior', jsonb_build_object(
        'amostras', (select count(*)::integer from eng_anterior where duracao_seg is not null),
        'tempo_medio_seg', coalesce((select round(avg(duracao_seg))::integer from eng_anterior where duracao_seg is not null), 0),
        'tempo_medio_noticia_seg', coalesce((select round(avg(duracao_seg))::integer from eng_anterior where tipo_pagina = 'noticia' and duracao_seg is not null), 0),
        'scroll_medio_pct', coalesce((select round(avg(scroll_pct))::integer from eng_anterior where scroll_pct is not null), 0),
        'taxa_leitura_qualificada_pct', coalesce((
          select round(100.0 * count(*) filter (where leitura_qualificada) / nullif(count(*), 0))::integer
          from eng_anterior where tipo_pagina = 'noticia' and duracao_seg is not null
        ), 0)
      )
    ),
    'noticias_consolidado', jsonb_build_object(
      'total', coalesce((select sum(total)::integer from noticias_unificado), 0),
      'site', coalesce((select sum(site)::integer from noticias_unificado), 0),
      'app', coalesce((select sum(app)::integer from noticias_unificado), 0),
      'ranking', coalesce((
        select jsonb_agg(jsonb_build_object(
          'tipo', 'noticia',
          'id', u.id,
          'nome', u.nome,
          'slug', u.slug,
          'categoria_nome', u.categoria_nome,
          'site', u.site,
          'app', u.app,
          'total', u.total,
          'tempo_medio_seg', u.tempo_medio_seg,
          'scroll_medio_pct', u.scroll_medio_pct,
          'leituras_qualificadas', u.leituras_qualificadas
        ) order by u.total desc, u.nome asc)
        from (select * from noticias_unificado order by total desc, nome asc limit 50) u
      ), '[]'::jsonb)
    ),
    'categorias_noticias', coalesce((
      select jsonb_agg(jsonb_build_object(
        'categoria', c.categoria,
        'materias', c.materias,
        'leituras', c.leituras,
        'site', c.site,
        'app', c.app,
        'media_por_materia', c.media_por_materia,
        'tempo_medio_seg', c.tempo_medio_seg
      ) order by c.leituras desc, c.categoria asc)
      from (
        select
          categoria_nome as categoria,
          count(*)::integer as materias,
          sum(total)::integer as leituras,
          sum(site)::integer as site,
          sum(app)::integer as app,
          round(sum(total)::numeric / nullif(count(*), 0), 1) as media_por_materia,
          coalesce(round(avg(nullif(tempo_medio_seg, 0)))::integer, 0) as tempo_medio_seg
        from noticias_unificado
        group by categoria_nome
        order by leituras desc
        limit 15
      ) c
    ), '[]'::jsonb),
    'horarios_pico', jsonb_build_object(
      'horas', coalesce((select jsonb_agg(to_jsonb(h) order by h.hora) from pico_horas h), '[]'::jsonb),
      'dias_semana', coalesce((select jsonb_agg(to_jsonb(d) order by d.dow) from pico_dias d), '[]'::jsonb)
    ),
    'comercial', jsonb_build_object(
      'empresas', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', emp.id,
          'nome', emp.nome,
          'slug', emp.slug,
          'visitas_site', emp.visitas_site,
          'visitas_app', emp.visitas_app,
          'visitas', emp.visitas,
          'whatsapp', emp.whatsapp,
          'telefone', emp.telefone,
          'rotas', emp.rotas,
          'cliques_site', emp.cliques_site,
          'acoes', emp.acoes,
          'conversao_pct', case when emp.visitas > 0 then round(100.0 * emp.acoes / emp.visitas, 1) else 0 end
        ) order by emp.acoes desc, emp.visitas desc, emp.nome asc)
        from (select * from empresas_unificado order by acoes desc, visitas desc, nome asc limit 60) emp
      ), '[]'::jsonb),
      'funil_divulgue', jsonb_build_object(
        'acessos', (select count(*)::integer from periodo_atual where not is_app and (tipo = 'divulgue_acesso' or (tipo = 'page_view' and pagina like '/divulgue%'))),
        'cliques_plano', (select count(*)::integer from periodo_atual where not is_app and tipo = 'divulgue_plano_clique'),
        'form_inicio', (select count(*)::integer from periodo_atual where not is_app and tipo = 'divulgue_formulario_inicio'),
        'form_submit', (select count(*)::integer from periodo_atual where not is_app and tipo = 'divulgue_formulario_submit'),
        'form_enviado', (select count(*)::integer from periodo_atual where not is_app and tipo = 'divulgue_formulario_enviado'),
        'cliques_cta', (select count(*)::integer from periodo_atual where not is_app and tipo = 'divulgue_cta_clique')
      ),
      'funil_parceiro', jsonb_build_object(
        'acessos', (select count(*)::integer from periodo_atual where not is_app and (tipo = 'app_parceria_acesso' or (tipo = 'page_view' and pagina like '/app/seja-parceiro%'))),
        'cliques_whatsapp', (select count(*)::integer from periodo_atual where not is_app and tipo = 'app_parceria_whatsapp_clique'),
        'acessos_lista', (select count(*)::integer from periodo_atual where not is_app and (tipo = 'app_parceiros_acesso' or (tipo = 'page_view' and pagina like '/app/parceiros%'))),
        'cliques_parceiro', (select count(*)::integer from periodo_atual where not is_app and tipo = 'app_parceiro_clique')
      )
    ),
    'serie', coalesce((
      select jsonb_agg(jsonb_build_object('dia', d.dia, 'visualizacoes', d.site_total, 'app', d.app_total, 'total', d.site_total + d.app_total) order by d.dia)
      from (
        select
          dia,
          count(*) filter (where not is_app and tipo = 'page_view')::integer as site_total,
          count(*) filter (where is_app and tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view'))::integer as app_total
        from periodo_atual
        group by dia
      ) d
    ), '[]'::jsonb),
    'paginas', coalesce((
      select jsonb_agg(jsonb_build_object('pagina', p.pagina, 'total', p.total) order by p.total desc)
      from (
        select
          case when coalesce(split_part(pagina, '?', 1), '/') in ('/', '/index.html') then '/' else regexp_replace(split_part(pagina, '?', 1), '/+$', '') end as pagina,
          count(*)::integer as total
        from periodo_atual
        where not is_app and tipo = 'page_view'
        group by 1 order by total desc limit 15
      ) p
    ), '[]'::jsonb),
    'origens', coalesce((
      select jsonb_agg(jsonb_build_object('origem', o.origem, 'total', o.total) order by o.total desc)
      from (
        select coalesce(nullif(origem, ''), 'Direto') as origem, count(*)::integer as total
        from periodo_atual
        where not is_app and tipo = 'page_view'
        group by 1 order by total desc limit 10
      ) o
    ), '[]'::jsonb),
    'dispositivos', coalesce((
      select jsonb_agg(jsonb_build_object('dispositivo', d.dispositivo, 'total', d.total) order by d.total desc)
      from (
        select coalesce(dispositivo, 'não identificado') as dispositivo, count(*)::integer as total
        from periodo_atual
        where not is_app and tipo = 'page_view'
        group by 1 order by total desc
      ) d
    ), '[]'::jsonb),
    'buscas', coalesce((
      select jsonb_agg(jsonb_build_object('termo', b.termo, 'total', b.total) order by b.total desc)
      from (
        select left(trim(metadados->>'termo'), 100) as termo, count(*)::integer as total
        from periodo_atual
        where not is_app and tipo = 'busca'
          and nullif(trim(metadados->>'termo'), '') is not null
        group by 1 order by total desc limit 10
      ) b
    ), '[]'::jsonb),
    'recursos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tipo', r.tipo, 'id', r.id, 'evento', 'interacao', 'total', r.total, 'site', r.site, 'app', r.app
      ) order by r.total desc)
      from recursos_ranqueados r
      where r.rn <= 15
    ), '[]'::jsonb)
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke all on function public.obter_audiencia_avancada(date, date) from public;
grant execute on function public.obter_audiencia_avancada(date, date) to authenticated;

-- 2. obter_audiencia_app com período anterior (tendência) e série diária
create or replace function public.obter_audiencia_app(p_inicio date, p_fim date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_dias integer;
  v_anterior_inicio date;
  v_anterior_fim date;
  v_resultado jsonb;
begin
  if not public.tem_permissao_admin('insights', 'ler') then
    raise exception 'Sem permissão para consultar audiência.' using errcode = '42501';
  end if;

  if p_inicio is null or p_fim is null or p_inicio > p_fim or p_fim - p_inicio > 366 then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  v_dias := p_fim - p_inicio + 1;
  v_anterior_fim := p_inicio - 1;
  v_anterior_inicio := v_anterior_fim - v_dias + 1;

  with eventos_app as (
    select *
      from public.analytics_eventos
     where dia between p_inicio and p_fim
       and (origem = 'app' or dispositivo in ('ios', 'android') or anonymous_id is not null)
  ),
  eventos_app_ant as (
    select *
      from public.analytics_eventos
     where dia between v_anterior_inicio and v_anterior_fim
       and (origem = 'app' or dispositivo in ('ios', 'android') or anonymous_id is not null)
  ),
  resumo as (
    select
      count(distinct anonymous_id) filter (where anonymous_id is not null) as dispositivos_ativos,
      count(distinct usuario_id) filter (where usuario_id is not null) as contas_ativas,
      count(distinct sessao_hash) filter (where sessao_hash is not null) as sessoes,
      count(*) filter (where tipo = 'app_open') as aberturas,
      count(*) filter (where tipo in ('empresa_view', 'turismo_view', 'evento_view', 'noticia_view')) as conteudos_vistos,
      count(*) filter (where tipo in ('empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'turismo_map_click', 'telefone_util_call_click', 'telefone_util_whatsapp_click')) as acoes_uteis,
      count(*) filter (where tipo in ('telefone_util_call_click', 'telefone_util_whatsapp_click')) as acoes_telefones_uteis,
      count(*) filter (where tipo = 'favorite_add') as favoritos,
      count(*) filter (where tipo = 'favorite_remove') as favoritos_removidos,
      count(*) filter (where tipo = 'search') as buscas,
      count(*) filter (where tipo = 'notification_open') as aberturas_push,
      count(*) filter (where tipo = 'share_click') as compartilhamentos,
      count(*) filter (where tipo = 'ai_guide_question') as perguntas_guia,
      count(*) filter (where tipo = 'ai_guide_itinerary_create') as roteiros_criados,
      count(*) filter (where tipo = 'itinerary_save') as roteiros_salvos
    from eventos_app
  ),
  resumo_ant as (
    select
      count(distinct anonymous_id) filter (where anonymous_id is not null) as dispositivos_ativos,
      count(distinct usuario_id) filter (where usuario_id is not null) as contas_ativas,
      count(distinct sessao_hash) filter (where sessao_hash is not null) as sessoes,
      count(*) filter (where tipo = 'app_open') as aberturas,
      count(*) filter (where tipo in ('empresa_view', 'turismo_view', 'evento_view', 'noticia_view')) as conteudos_vistos,
      count(*) filter (where tipo in ('empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'turismo_map_click', 'telefone_util_call_click', 'telefone_util_whatsapp_click')) as acoes_uteis,
      count(*) filter (where tipo in ('telefone_util_call_click', 'telefone_util_whatsapp_click')) as acoes_telefones_uteis,
      count(*) filter (where tipo = 'favorite_add') as favoritos,
      count(*) filter (where tipo = 'search') as buscas,
      count(*) filter (where tipo = 'notification_open') as aberturas_push,
      count(*) filter (where tipo = 'share_click') as compartilhamentos,
      count(*) filter (where tipo = 'ai_guide_question') as perguntas_guia
    from eventos_app_ant
  )
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'accountsTotal', (
        select count(*) from auth.users u
        where not exists (select 1 from public.usuarios_admin a where a.id = u.id)
      ),
      'accountsCreated', (
        select count(*) from auth.users u
        where (u.created_at at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
          and not exists (select 1 from public.usuarios_admin a where a.id = u.id)
      ),
      'activeSignedAccounts', coalesce((select contas_ativas from resumo), 0),
      'activeDevices', coalesce((select dispositivos_ativos from resumo), 0),
      'sessions', coalesce((select sessoes from resumo), 0),
      'opens', coalesce((select aberturas from resumo), 0),
      'views', coalesce((select conteudos_vistos from resumo), 0),
      'commercialActions', coalesce((select acoes_uteis from resumo), 0),
      'usefulPhoneActions', coalesce((select acoes_telefones_uteis from resumo), 0),
      'favorites', coalesce((select favoritos from resumo), 0),
      'favoriteRemovals', coalesce((select favoritos_removidos from resumo), 0),
      'searches', coalesce((select buscas from resumo), 0),
      'notificationOpens', coalesce((select aberturas_push from resumo), 0),
      'shares', coalesce((select compartilhamentos from resumo), 0),
      'aiQuestions', coalesce((select perguntas_guia from resumo), 0),
      'aiItineraries', coalesce((select roteiros_criados from resumo), 0),
      'itinerarySaves', coalesce((select roteiros_salvos from resumo), 0)
    ),
    'previous', jsonb_build_object(
      'accountsCreated', (
        select count(*) from auth.users u
        where (u.created_at at time zone 'America/Sao_Paulo')::date between v_anterior_inicio and v_anterior_fim
          and not exists (select 1 from public.usuarios_admin a where a.id = u.id)
      ),
      'activeSignedAccounts', coalesce((select contas_ativas from resumo_ant), 0),
      'activeDevices', coalesce((select dispositivos_ativos from resumo_ant), 0),
      'sessions', coalesce((select sessoes from resumo_ant), 0),
      'opens', coalesce((select aberturas from resumo_ant), 0),
      'views', coalesce((select conteudos_vistos from resumo_ant), 0),
      'commercialActions', coalesce((select acoes_uteis from resumo_ant), 0),
      'usefulPhoneActions', coalesce((select acoes_telefones_uteis from resumo_ant), 0),
      'favorites', coalesce((select favoritos from resumo_ant), 0),
      'searches', coalesce((select buscas from resumo_ant), 0),
      'notificationOpens', coalesce((select aberturas_push from resumo_ant), 0),
      'shares', coalesce((select compartilhamentos from resumo_ant), 0),
      'aiQuestions', coalesce((select perguntas_guia from resumo_ant), 0)
    ),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object(
        'dia', d.dia,
        'opens', d.opens,
        'views', d.views,
        'actions', d.actions
      ) order by d.dia)
      from (
        select
          dia,
          count(*) filter (where tipo = 'app_open')::integer as opens,
          count(*) filter (where tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view'))::integer as views,
          count(*) filter (where tipo in ('empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'turismo_map_click', 'telefone_util_call_click', 'telefone_util_whatsapp_click'))::integer as actions
        from eventos_app
        group by dia
      ) d
    ), '[]'::jsonb),
    'companies', coalesce((
      select jsonb_agg(to_jsonb(item) order by item.acoes desc, item.visualizacoes desc, item.nome)
      from (
        select
          e.recurso_id as id,
          coalesce(g.nome, 'Empresa não encontrada') as nome,
          count(*) filter (where e.tipo = 'home_empresa_impression')::integer as impressoes,
          count(*) filter (where e.tipo = 'empresa_view')::integer as visualizacoes,
          count(*) filter (where e.tipo = 'empresa_whatsapp_click')::integer as whatsapp,
          count(*) filter (where e.tipo = 'empresa_phone_click')::integer as ligacoes,
          count(*) filter (where e.tipo = 'empresa_map_click')::integer as rotas,
          count(*) filter (where e.tipo = 'share_click')::integer as compartilhamentos,
          count(*) filter (where e.tipo = 'favorite_add')::integer as favoritos,
          (count(*) filter (where e.tipo in ('empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click')))::integer as acoes
        from eventos_app e
        left join public.guia_comercial g on g.id = e.recurso_id
        where e.recurso_tipo = 'empresa' and e.recurso_id is not null
        group by e.recurso_id, g.nome
        order by acoes desc, visualizacoes desc, impressoes desc, nome
        limit 500
      ) item
    ), '[]'::jsonb),
    'viewsByType', jsonb_build_array(
      jsonb_build_object('label', 'Empresas', 'total', (select count(*) from eventos_app where tipo = 'empresa_view')),
      jsonb_build_object('label', 'Turismo', 'total', (select count(*) from eventos_app where tipo = 'turismo_view')),
      jsonb_build_object('label', 'Eventos', 'total', (select count(*) from eventos_app where tipo = 'evento_view')),
      jsonb_build_object('label', 'Notícias', 'total', (select count(*) from eventos_app where tipo = 'noticia_view'))
    ),
    'topNews', coalesce((
      select jsonb_agg(jsonb_build_object('id', item.id, 'label', item.label, 'slug', item.slug, 'total', item.total) order by item.total desc, item.label)
      from (
        select e.recurso_id as id, coalesce(n.titulo, 'Notícia removida') as label, n.slug, count(*)::integer as total
          from eventos_app e
          left join public.noticias n on n.id = e.recurso_id
         where e.tipo = 'noticia_view' and e.recurso_id is not null
         group by e.recurso_id, n.titulo, n.slug
         order by total desc, label
         limit 15
      ) item
    ), '[]'::jsonb),
    'screens', coalesce((
      select jsonb_agg(jsonb_build_object('label', label, 'total', total) order by total desc, label)
      from (
        select coalesce(nullif(metadados ->> 'screen', ''), 'Tela não identificada') as label, count(*)::integer as total
          from eventos_app where tipo = 'app_screen_view'
         group by 1 order by 2 desc, 1 limit 20
      ) item
    ), '[]'::jsonb),
    'searches', coalesce((
      select jsonb_agg(jsonb_build_object('label', label, 'total', total, 'withoutResults', sem_resultado) order by total desc, label)
      from (
        select left(trim(metadados ->> 'query'), 100) as label,
               count(*)::integer as total,
               count(*) filter (where case
                 when coalesce(metadados ->> 'results_count', '') ~ '^\d+$'
                   then (metadados ->> 'results_count')::integer
                 else 0
               end = 0)::integer as sem_resultado
          from eventos_app
         where tipo = 'search' and nullif(trim(metadados ->> 'query'), '') is not null
         group by 1 order by 2 desc, 1 limit 30
      ) item
    ), '[]'::jsonb),
    'shareTypes', coalesce((
      select jsonb_agg(jsonb_build_object('label', label, 'total', total) order by total desc, label)
      from (
        select
          case coalesce(nullif(recurso_tipo, ''), nullif(metadados ->> 'content_type', ''), 'outro')
            when 'empresa' then 'Empresas'
            when 'company' then 'Empresas'
            when 'turismo' then 'Turismo'
            when 'tourism' then 'Turismo'
            when 'evento' then 'Eventos'
            when 'event' then 'Eventos'
            when 'noticia' then 'Notícias'
            when 'news' then 'Notícias'
            when 'roteiro' then 'Roteiros'
            else 'Outros'
          end as label,
          count(*)::integer as total
        from eventos_app
        where tipo = 'share_click'
        group by 1 order by 2 desc, 1 limit 10
      ) item
    ), '[]'::jsonb),
    'usefulContacts', coalesce((
      select jsonb_agg(jsonb_build_object('label', label, 'total', total) order by total desc, label)
      from (
        select
          coalesce(uc.name, nullif(e.metadados ->> 'category', ''), 'Telefone útil') as label,
          count(*)::integer as total
        from eventos_app e
        left join public.useful_contacts uc on uc.id = e.recurso_id
        where e.tipo in ('telefone_util_call_click', 'telefone_util_whatsapp_click', 'telefone_util_view')
        group by 1 order by 2 desc, 1 limit 15
      ) item
    ), '[]'::jsonb)
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke all on function public.obter_audiencia_app(date, date) from public;
grant execute on function public.obter_audiencia_app(date, date) to authenticated;

-- 3. Metas mensais de audiência (leitura + edição segura)
create or replace function public.obter_progresso_metas_audiencia(p_mes date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ref date := coalesce(p_mes, v_hoje);
  v_inicio date := date_trunc('month', v_ref)::date;
  v_fim date := (date_trunc('month', v_ref) + interval '1 month - 1 day')::date;
  v_dias_mes integer := (v_fim - v_inicio) + 1;
  v_dias_decorridos integer := greatest(1, least(v_dias_mes, (least(v_hoje, v_fim) - v_inicio) + 1));
  v_raw text;
  v_metas jsonb := jsonb_build_object(
    'visualizacoes', 8000,
    'noticias', 1500,
    'acoes_comerciais', 250,
    'contas_app', 100
  );
  v_vis integer := 0;
  v_not integer := 0;
  v_com integer := 0;
  v_acc integer := 0;
begin
  if not public.tem_permissao_admin('insights', 'ler') then
    raise exception 'Sem permissão para consultar metas de audiência.' using errcode = '42501';
  end if;

  select valor into v_raw from public.configuracoes_site where chave = 'audiencia_metas_mensais' limit 1;
  if v_raw is not null and v_raw <> '' then
    begin
      v_metas := v_metas || (v_raw::jsonb);
    exception when others then
      null;
    end;
  end if;

  with ev as (
    select *,
      (origem = 'app' or dispositivo in ('ios', 'android') or anonymous_id is not null) as is_app
    from public.analytics_eventos
    where dia between v_inicio and v_fim
  ),
  ns as (
    select recurso_id as id, count(*)::integer as total from ev where not is_app and tipo = 'noticia_view' and recurso_id is not null group by 1
  ),
  np as (
    select n.id, count(*)::integer as total from ev e join public.noticias n on n.slug = substring(split_part(e.pagina, '?', 1) from '^/noticias/([^/?#]+)') where not e.is_app and e.tipo = 'page_view' and e.pagina like '/noticias/%' group by 1
  ),
  na as (
    select recurso_id as id, count(*)::integer as total from ev where is_app and tipo = 'noticia_view' and recurso_id is not null group by 1
  )
  select
    (select count(*)::integer from ev where (not is_app and tipo = 'page_view') or (is_app and tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view'))),
    coalesce((select sum(greatest(coalesce(ns.total, 0), coalesce(np.total, 0)) + coalesce(na.total, 0))::integer from ns full outer join np on np.id = ns.id full outer join na on na.id = coalesce(ns.id, np.id)), 0),
    (select count(*)::integer from ev where tipo in ('whatsapp_click', 'empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'telefone_util_call_click', 'telefone_util_whatsapp_click', 'guia_click', 'divulgue_formulario_enviado', 'app_parceria_whatsapp_clique'))
  into v_vis, v_not, v_com;

  select count(*)::integer into v_acc
  from auth.users u
  where (u.created_at at time zone 'America/Sao_Paulo')::date between v_inicio and v_fim
    and not exists (select 1 from public.usuarios_admin a where a.id = u.id);

  return jsonb_build_object(
    'mes', to_char(v_inicio, 'YYYY-MM'),
    'inicio', v_inicio,
    'fim', v_fim,
    'dias_mes', v_dias_mes,
    'dias_decorridos', v_dias_decorridos,
    'metas', v_metas,
    'realizado', jsonb_build_object(
      'visualizacoes', coalesce(v_vis, 0),
      'noticias', coalesce(v_not, 0),
      'acoes_comerciais', coalesce(v_com, 0),
      'contas_app', coalesce(v_acc, 0)
    ),
    'pode_editar', (public.tem_permissao_admin('insights', 'editar') or public.funcao_admin_atual() = 'super_admin')
  );
end;
$$;

revoke all on function public.obter_progresso_metas_audiencia(date) from public;
grant execute on function public.obter_progresso_metas_audiencia(date) to authenticated;

create or replace function public.salvar_metas_audiencia(p_metas jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean jsonb;
begin
  if not (public.tem_permissao_admin('insights', 'editar') or public.funcao_admin_atual() = 'super_admin') then
    raise exception 'Sem permissão para editar metas de audiência.' using errcode = '42501';
  end if;

  v_clean := jsonb_build_object(
    'visualizacoes', greatest(0, least(10000000, coalesce((p_metas->>'visualizacoes')::integer, 8000))),
    'noticias', greatest(0, least(10000000, coalesce((p_metas->>'noticias')::integer, 1500))),
    'acoes_comerciais', greatest(0, least(10000000, coalesce((p_metas->>'acoes_comerciais')::integer, 250))),
    'contas_app', greatest(0, least(10000000, coalesce((p_metas->>'contas_app')::integer, 100)))
  );

  insert into public.configuracoes_site (chave, valor, tipo)
  values ('audiencia_metas_mensais', v_clean::text, 'json')
  on conflict (chave) do update
    set valor = excluded.valor,
        atualizado_em = now();

  return v_clean;
end;
$$;

revoke all on function public.salvar_metas_audiencia(jsonb) from public;
grant execute on function public.salvar_metas_audiencia(jsonb) to authenticated;
