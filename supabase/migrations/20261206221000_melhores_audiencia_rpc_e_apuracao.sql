-- Fase 1 — Métricas agregadas do prêmio no banco, eventos do app, consistência de apuração e audiência editorial
-- 1. Cria RPC public.obter_audiencia_melhores (agregação no Postgres, sem teto de 1000 linhas, acessível com melhores:ler).
-- 2. Libera eventos app_bestof_* em public.registrar_evento_app.
-- 3. Normaliza barra final das URLs em public.obter_audiencia_avancada.
-- 4. Alinha public.melhores_apuracao_previa com melhores_publicar_resultado (categorias ativas/visíveis, desempates e quebra web/app).

-- ---------------------------------------------------------------------------
-- 1. RPC agregadora dedicada para audiência do Melhores de Urânia
-- ---------------------------------------------------------------------------
create or replace function public.obter_audiencia_melhores(
  p_edicao_id uuid default null,
  p_inicio date default null,
  p_fim date default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_edicao record;
  v_inicio date;
  v_fim date;
  v_ano_text text := null;
  v_path_prefix text := '^/melhores-de-urania(/|$)';
  v_votos_oficiais jsonb := '{}'::jsonb;
  v_resultado jsonb;
begin
  if not (public.tem_permissao_admin('melhores', 'ler') or public.tem_permissao_admin('insights', 'ler')) then
    raise exception 'Sem permissão para consultar audiência do prêmio.' using errcode = '42501';
  end if;

  if p_edicao_id is not null then
    select id, ano, nome, status, criado_em, indicacoes_inicio, votacao_inicio,
           resultado_publicado_em, votos_individuais_limpos_em, votos_individuais_removidos_em
      into v_edicao
    from public.melhores_edicoes
    where id = p_edicao_id;

    if not found then
      raise exception 'Edição não encontrada.' using errcode = '22023';
    end if;

    v_ano_text := v_edicao.ano::text;
    v_path_prefix := '^/melhores-de-urania/' || v_ano_text || '(/|$)';
  end if;

  v_fim := coalesce(p_fim, (now() at time zone 'America/Sao_Paulo')::date);
  if p_inicio is not null then
    v_inicio := p_inicio;
  elsif p_edicao_id is not null then
    v_inicio := coalesce(
      least(
        (v_edicao.indicacoes_inicio at time zone 'America/Sao_Paulo')::date,
        (v_edicao.votacao_inicio at time zone 'America/Sao_Paulo')::date,
        (v_edicao.criado_em at time zone 'America/Sao_Paulo')::date
      ),
      v_fim - 89
    );
  else
    v_inicio := v_fim - 29;
  end if;

  if v_inicio > v_fim or (v_fim - v_inicio) > 730 then
    raise exception 'Período inválido para consulta de audiência do prêmio.' using errcode = '22023';
  end if;

  -- Conciliação dos votos oficiais da edição (com fallback automático pós-limpeza)
  if p_edicao_id is not null then
    if v_edicao.votos_individuais_limpos_em is not null or v_edicao.votos_individuais_removidos_em is not null then
      select jsonb_build_object(
        'fonte', 'consolidado',
        'limpos_em', coalesce(v_edicao.votos_individuais_limpos_em, v_edicao.votos_individuais_removidos_em),
        'votos_validos_site_app', coalesce(c.votos_validos, (select sum(votos_site)::int from public.melhores_resultados where edicao_id = p_edicao_id), 0),
        'votos_web', coalesce((c.estatisticas->>'votos_web')::int, 0),
        'votos_app', coalesce((c.estatisticas->>'votos_app')::int, 0),
        'votos_instagram', coalesce((select sum(votos)::int from public.melhores_instagram_votos where edicao_id = p_edicao_id), 0),
        'votantes_unicos', coalesce(c.votantes_unicos, 0),
        'votos_anulados', coalesce(c.votos_anulados, 0),
        'votos_suspeitos', coalesce(c.votos_suspeitos, 0),
        'votos_bloqueados', coalesce(c.votos_bloqueados, 0)
      ) into v_votos_oficiais
      from public.melhores_consolidados c
      where c.edicao_id = p_edicao_id and c.tipo = 'edicao' and c.chave_dimensao = ''
      limit 1;

      if v_votos_oficiais is null then
        select jsonb_build_object(
          'fonte', 'resultados',
          'limpos_em', coalesce(v_edicao.votos_individuais_limpos_em, v_edicao.votos_individuais_removidos_em),
          'votos_validos_site_app', coalesce(sum(votos_site)::int, 0),
          'votos_web', 0,
          'votos_app', 0,
          'votos_instagram', coalesce(sum(votos_instagram)::int, 0),
          'votantes_unicos', 0,
          'votos_anulados', 0,
          'votos_suspeitos', 0,
          'votos_bloqueados', 0
        ) into v_votos_oficiais
        from public.melhores_resultados
        where edicao_id = p_edicao_id;
      end if;
    else
      select jsonb_build_object(
        'fonte', 'votos_individuais',
        'limpos_em', null,
        'votos_validos_site_app', count(*) filter (where status = 'valido' and origem in ('site', 'app'))::int,
        'votos_web', count(*) filter (where status = 'valido' and origem = 'site')::int,
        'votos_app', count(*) filter (where status = 'valido' and origem = 'app')::int,
        'votos_instagram', coalesce((select sum(votos)::int from public.melhores_instagram_votos where edicao_id = p_edicao_id), 0),
        'votantes_unicos', count(distinct coalesce(auth_user_id::text, identificador_hash)) filter (where status = 'valido' and origem in ('site', 'app'))::int,
        'votos_anulados', count(*) filter (where status = 'anulado' and origem in ('site', 'app'))::int,
        'votos_suspeitos', count(*) filter (where status = 'suspeito' and origem in ('site', 'app'))::int,
        'votos_bloqueados', count(*) filter (where status = 'bloqueado' and origem in ('site', 'app'))::int
      ) into v_votos_oficiais
      from public.melhores_votos
      where edicao_id = p_edicao_id;
    end if;
  end if;

  with eventos_filtrados as (
    select
      e.tipo,
      case
        when coalesce(e.pagina, '/') = '/' then '/'
        else regexp_replace(coalesce(e.pagina, '/'), '/+$', '')
      end as pagina_norm,
      e.dia,
      e.sessao_hash,
      e.dispositivo,
      case
        when coalesce(nullif(trim(e.origem), ''), 'Direto') ~* '^https?://(www\.|melhores\.|melhoresdeurania\.)?euamourania\.com\.br(/|$)' then 'Navegação interna'
        when coalesce(nullif(trim(e.origem), ''), 'Direto') ~* '^https?://' then
          coalesce(nullif(regexp_replace(regexp_replace(e.origem, '^https?://(www\.)?', '', 'i'), '/.*$', ''), ''), 'Direto')
        else coalesce(nullif(trim(e.origem), ''), 'Direto')
      end as origem_norm,
      e.metadados,
      e.recurso_id,
      (e.tipo = 'page_view' and e.pagina ~ v_path_prefix) as is_page_view,
      (e.tipo like 'melhores_%') as is_module_event,
      (e.tipo like 'app_bestof_%' or (e.tipo = 'app_screen_view' and lower(coalesce(e.metadados->>'screen', '')) like '%melhores%')) as is_app_event
    from public.analytics_eventos e
    where e.dia between v_inicio and v_fim
      and (
        (e.tipo = 'page_view' and (
          e.pagina ~ v_path_prefix
          or (p_edicao_id is not null and e.recurso_id = p_edicao_id)
        ))
        or (e.tipo like 'melhores_%' and (
          p_edicao_id is null
          or e.recurso_id = p_edicao_id
          or e.pagina ~ v_path_prefix
          or (v_ano_text is not null and e.metadados->>'ano' = v_ano_text)
        ))
        or ((e.tipo like 'app_bestof_%' or (e.tipo = 'app_screen_view' and lower(coalesce(e.metadados->>'screen', '')) like '%melhores%')) and (
          p_edicao_id is null
          or e.recurso_id = p_edicao_id
          or (v_ano_text is not null and e.metadados->>'ano' = v_ano_text)
        ))
      )
  ),
  resumo as (
    select
      count(*)::int as total_eventos,
      count(*) filter (where is_page_view)::int as visualizacoes_paginas,
      count(distinct sessao_hash) filter (where sessao_hash is not null)::int as sessoes_unicas,
      count(*) filter (where is_module_event and tipo like '%_view')::int as views_modulo,
      count(*) filter (where tipo = 'melhores_nominee_impression')::int as impressoes_cards,
      count(*) filter (where tipo in ('melhores_vote_start', 'app_bestof_vote_start'))::int as votos_iniciados,
      count(*) filter (where tipo in ('melhores_vote_complete', 'app_bestof_vote_complete'))::int as votos_concluidos,
      count(*) filter (where tipo = 'melhores_vote_abandon')::int as votos_abandonados,
      count(*) filter (where tipo = 'melhores_vote_error')::int as votos_erro,
      count(*) filter (where tipo = 'melhores_indication_start')::int as indicacoes_iniciadas,
      count(*) filter (where tipo = 'melhores_indication_complete')::int as indicacoes_concluidas,
      count(*) filter (where tipo = 'melhores_indication_error')::int as indicacoes_erro,
      count(*) filter (where tipo = 'melhores_share_click')::int as compartilhamentos,
      count(*) filter (where tipo in ('melhores_cta_click', 'app_bestof_banner_click', 'app_bestof_winner_click', 'app_bestof_official_result_click'))::int as cliques_cta,
      count(*) filter (where is_app_event)::int as eventos_app
    from eventos_filtrados
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', v_inicio, 'fim', v_fim, 'dias', (v_fim - v_inicio + 1)),
    'edicao_id', p_edicao_id,
    'resumo', (
      select jsonb_build_object(
        'total_eventos', r.total_eventos,
        'visualizacoes_paginas', r.visualizacoes_paginas,
        'sessoes_unicas', r.sessoes_unicas,
        'views_modulo', r.views_modulo,
        'impressoes_cards', r.impressoes_cards,
        'votos_iniciados', r.votos_iniciados,
        'votos_concluidos', r.votos_concluidos,
        'votos_abandonados', r.votos_abandonados,
        'votos_erro', r.votos_erro,
        'taxa_conclusao', case when r.votos_iniciados > 0 then round((r.votos_concluidos::numeric / r.votos_iniciados) * 100, 1) else 0 end,
        'indicacoes_iniciadas', r.indicacoes_iniciadas,
        'indicacoes_concluidas', r.indicacoes_concluidas,
        'indicacoes_erro', r.indicacoes_erro,
        'compartilhamentos', r.compartilhamentos,
        'cliques_cta', r.cliques_cta,
        'eventos_app', r.eventos_app
      )
      from resumo r
    ),
    'votos_oficiais', coalesce(v_votos_oficiais, '{}'::jsonb),
    'por_dia', coalesce((
      select jsonb_agg(jsonb_build_object(
        'dia', d.dia,
        'page_views', d.page_views,
        'views_modulo', d.views_modulo,
        'votos_concluidos', d.votos_concluidos,
        'eventos_app', d.eventos_app,
        'total', d.total
      ) order by d.dia)
      from (
        select
          dia,
          count(*) filter (where is_page_view)::int as page_views,
          count(*) filter (where is_module_event and tipo like '%_view')::int as views_modulo,
          count(*) filter (where tipo in ('melhores_vote_complete', 'app_bestof_vote_complete'))::int as votos_concluidos,
          count(*) filter (where is_app_event)::int as eventos_app,
          count(*) filter (where tipo <> 'melhores_nominee_impression')::int as total
        from eventos_filtrados
        group by dia
      ) d
    ), '[]'::jsonb),
    'paginas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'pagina', p.pagina_norm,
        'visualizacoes', p.visualizacoes,
        'views_modulo', p.views_modulo,
        'sessoes', p.sessoes
      ) order by p.visualizacoes desc, p.views_modulo desc)
      from (
        select
          pagina_norm,
          count(*) filter (where is_page_view)::int as visualizacoes,
          count(*) filter (where is_module_event and tipo like '%_view')::int as views_modulo,
          count(distinct sessao_hash) filter (where sessao_hash is not null)::int as sessoes
        from eventos_filtrados
        where is_page_view or (is_module_event and tipo like '%_view')
        group by pagina_norm
        order by visualizacoes desc, views_modulo desc
        limit 50
      ) p
    ), '[]'::jsonb),
    'por_dispositivo', coalesce((
      select jsonb_agg(jsonb_build_object('label', d.label, 'total', d.total) order by d.total desc)
      from (
        select coalesce(nullif(dispositivo, ''), 'Não informado') as label, count(*)::int as total
        from eventos_filtrados
        where is_page_view or is_app_event or (is_module_event and tipo like '%_view')
        group by 1
        order by total desc
        limit 15
      ) d
    ), '[]'::jsonb),
    'por_origem', coalesce((
      select jsonb_agg(jsonb_build_object('label', o.label, 'total', o.total) order by o.total desc)
      from (
        select origem_norm as label, count(*)::int as total
        from eventos_filtrados
        where is_page_view or is_app_event or (is_module_event and tipo like '%_view')
        group by 1
        order by total desc
        limit 20
      ) o
    ), '[]'::jsonb)
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke all on function public.obter_audiencia_melhores(uuid, date, date) from public;
grant execute on function public.obter_audiencia_melhores(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Libera eventos do Melhores de Urânia em registrar_evento_app
-- ---------------------------------------------------------------------------
create or replace function public.registrar_evento_app(
  p_tipo text,
  p_anonymous_id text default null,
  p_sessao_hash text default null,
  p_recurso_tipo text default null,
  p_recurso_id uuid default null,
  p_notification_id uuid default null,
  p_plataforma text default null,
  p_app_version text default null,
  p_metadados jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_metadata jsonb;
  v_user_id uuid;
begin
  if p_tipo not in (
    'app_open', 'app_screen_view', 'account_session_start',
    'empresa_view', 'home_empresa_impression', 'empresa_whatsapp_click',
    'empresa_phone_click', 'empresa_map_click', 'turismo_view',
    'turismo_map_click', 'evento_view', 'noticia_view', 'favorite_add',
    'favorite_remove', 'search', 'notification_open', 'share_click',
    'telefone_util_view', 'telefone_util_call_click',
    'telefone_util_whatsapp_click', 'ai_guide_question',
    'ai_guide_itinerary_create', 'itinerary_save', 'itinerary_share',
    'app_bestof_banner_view', 'app_bestof_banner_click',
    'app_bestof_campaign_view', 'app_bestof_winner_click',
    'app_bestof_whatsapp_click', 'app_bestof_instagram_click',
    'app_bestof_official_result_click', 'app_bestof_vote_start',
    'app_bestof_vote_complete'
  ) then
    return;
  end if;

  if p_plataforma not in ('ios', 'android') then
    return;
  end if;

  v_user_id := auth.uid();
  v_metadata := coalesce(p_metadados, '{}'::jsonb)
    - 'email' - 'telefone' - 'phone' - 'token' - 'access_token'
    - 'refresh_token' - 'jwt' - 'headers' - 'senha' - 'password';

  if length(coalesce(v_metadata::text, '{}')) > 4000 then
    v_metadata := jsonb_build_object('truncated', true);
  end if;

  insert into public.analytics_eventos (
    tipo, pagina, recurso_tipo, recurso_id, destino, sessao_hash, origem,
    dispositivo, metadados, anonymous_id, usuario_id, app_version, notification_id
  ) values (
    p_tipo, '/app', left(p_recurso_tipo, 40), p_recurso_id, null,
    left(p_sessao_hash, 80), 'app', p_plataforma, v_metadata,
    left(p_anonymous_id, 80), v_user_id, left(p_app_version, 30), p_notification_id
  );

  if p_tipo = 'notification_open' and p_notification_id is not null then
    update public.app_notificacoes
       set cliques = coalesce(cliques, 0) + 1,
           ultimo_clique_em = now()
     where id = p_notification_id;
  end if;
end;
$$;

revoke all on function public.registrar_evento_app(text, text, text, text, uuid, uuid, text, text, jsonb) from public;
grant execute on function public.registrar_evento_app(text, text, text, text, uuid, uuid, text, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Normalização de barra final em obter_audiencia_avancada (evita duplicidade /melhores-de-urania vs /melhores-de-urania/)
-- ---------------------------------------------------------------------------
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

  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim),
    'resumo', jsonb_build_object(
      'eventos', count(*),
      'visualizacoes', count(*) filter (where tipo = 'page_view'),
      'visitantes', count(distinct sessao_hash) filter (where sessao_hash is not null),
      'noticias', count(*) filter (where tipo = 'noticia_view'),
      'whatsapp', count(*) filter (where tipo = 'whatsapp_click'),
      'externos', count(*) filter (where tipo in ('external_click', 'instagram_click'))
    ),
    'anterior', (
      select jsonb_build_object(
        'visualizacoes', count(*) filter (where tipo = 'page_view'),
        'visitantes', count(distinct sessao_hash) filter (where sessao_hash is not null),
        'noticias', count(*) filter (where tipo = 'noticia_view'),
        'whatsapp', count(*) filter (where tipo = 'whatsapp_click'),
        'externos', count(*) filter (where tipo in ('external_click', 'instagram_click'))
      ) from public.analytics_eventos
      where dia between v_anterior_inicio and v_anterior_fim
    ),
    'serie', coalesce((
      select jsonb_agg(jsonb_build_object('dia', d.dia, 'visualizacoes', d.total) order by d.dia)
      from (
        select dia, count(*) filter (where tipo = 'page_view') total
        from public.analytics_eventos
        where dia between p_inicio and p_fim group by dia
      ) d
    ), '[]'::jsonb),
    'paginas', coalesce((
      select jsonb_agg(jsonb_build_object('pagina', p.pagina, 'total', p.total) order by p.total desc)
      from (
        select
          case when coalesce(pagina, '/') = '/' then '/' else regexp_replace(pagina, '/+$', '') end as pagina,
          count(*) total
        from public.analytics_eventos
        where dia between p_inicio and p_fim and tipo = 'page_view'
        group by 1 order by total desc limit 10
      ) p
    ), '[]'::jsonb),
    'origens', coalesce((
      select jsonb_agg(jsonb_build_object('origem', o.origem, 'total', o.total) order by o.total desc)
      from (
        select coalesce(nullif(origem, ''), 'Direto') origem, count(*) total
        from public.analytics_eventos
        where dia between p_inicio and p_fim and tipo = 'page_view'
        group by 1 order by total desc limit 10
      ) o
    ), '[]'::jsonb),
    'dispositivos', coalesce((
      select jsonb_agg(jsonb_build_object('dispositivo', d.dispositivo, 'total', d.total) order by d.total desc)
      from (
        select coalesce(dispositivo, 'não identificado') dispositivo, count(*) total
        from public.analytics_eventos
        where dia between p_inicio and p_fim and tipo = 'page_view'
        group by 1 order by total desc
      ) d
    ), '[]'::jsonb),
    'buscas', coalesce((
      select jsonb_agg(jsonb_build_object('termo', b.termo, 'total', b.total) order by b.total desc)
      from (
        select left(metadados->>'termo', 100) termo, count(*) total
        from public.analytics_eventos
        where dia between p_inicio and p_fim and tipo = 'busca'
          and nullif(metadados->>'termo', '') is not null
        group by 1 order by total desc limit 10
      ) b
    ), '[]'::jsonb),
    'recursos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tipo', r.recurso_tipo, 'id', r.recurso_id, 'evento', r.tipo, 'total', r.total
      ) order by r.total desc)
      from (
        select recurso_tipo, recurso_id, tipo, count(*) total
        from public.analytics_eventos
        where dia between p_inicio and p_fim
          and recurso_id is not null
          and tipo in ('noticia_view', 'guia_view', 'evento_view', 'turismo_view')
        group by recurso_tipo, recurso_id, tipo order by total desc limit 30
      ) r
    ), '[]'::jsonb)
  ) into v_resultado
  from public.analytics_eventos
  where dia between p_inicio and p_fim;

  return v_resultado;
end;
$$;
revoke all on function public.obter_audiencia_avancada(date, date) from public;
grant execute on function public.obter_audiencia_avancada(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Alinha melhores_apuracao_previa com melhores_publicar_resultado
--    - Filtra categorias ativas e públicas (evita categorias ocultas na prévia)
--    - Respeita melhores_desempates no ranking prévio
--    - Expõe quebra votos_web e votos_app ao final (retrocompatível)
-- ---------------------------------------------------------------------------
create or replace view public.melhores_apuracao_previa as
with site as (
  select
    edicao_id, categoria_id, indicado_id,
    count(*) filter (where status = 'valido' and origem in ('site', 'app'))::integer as votos_site,
    count(*) filter (where status = 'valido' and origem = 'site')::integer as votos_web,
    count(*) filter (where status = 'valido' and origem = 'app')::integer as votos_app
  from public.melhores_votos
  group by edicao_id, categoria_id, indicado_id
), instagram as (
  select edicao_id, categoria_id, indicado_id, sum(votos)::integer as votos_instagram
  from public.melhores_instagram_votos
  group by edicao_id, categoria_id, indicado_id
), base as (
  select
    i.edicao_id, i.categoria_id, i.id as indicado_id,
    i.nome as indicado_nome, c.nome as categoria_nome,
    coalesce(s.votos_site, 0) as votos_site,
    coalesce(inst.votos_instagram, 0) as votos_instagram,
    coalesce(s.votos_web, 0) as votos_web,
    coalesce(s.votos_app, 0) as votos_app,
    d.indicado_id as desempate_indicado_id
  from public.melhores_indicados i
  join public.melhores_categorias c on c.id = i.categoria_id
  left join site s on s.indicado_id = i.id
  left join instagram inst on inst.indicado_id = i.id
  left join public.melhores_desempates d on d.categoria_id = c.id
  where i.status = 'ativo'
    and i.aprovado = true
    and c.status = 'ativo'
    and c.visibilidade_publica = true
), totais as (
  select
    edicao_id, categoria_id,
    sum(votos_site)::numeric as total_site,
    sum(votos_instagram)::numeric as total_instagram
  from base
  group by edicao_id, categoria_id
)
select
  b.edicao_id, b.categoria_id, b.indicado_id, b.categoria_nome,
  b.indicado_nome, b.votos_site, b.votos_instagram,
  case when t.total_site > 0 then round(b.votos_site::numeric / t.total_site * 100, 4) else 0 end as percentual_site,
  case when t.total_instagram > 0 then round(b.votos_instagram::numeric / t.total_instagram * 100, 4) else 0 end as percentual_instagram,
  e.peso_site, e.peso_instagram,
  round(
    (case when t.total_site > 0 then b.votos_site::numeric / t.total_site * e.peso_site else 0 end)
    + (case when t.total_instagram > 0 then b.votos_instagram::numeric / t.total_instagram * e.peso_instagram else 0 end),
    6
  ) as pontuacao_final,
  dense_rank() over (
    partition by b.edicao_id, b.categoria_id
    order by
      round(
        (case when t.total_site > 0 then b.votos_site::numeric / t.total_site * e.peso_site else 0 end)
        + (case when t.total_instagram > 0 then b.votos_instagram::numeric / t.total_instagram * e.peso_instagram else 0 end),
        6
      ) desc,
      case when b.desempate_indicado_id = b.indicado_id then 0 else 1 end asc,
      b.votos_site desc,
      b.votos_instagram desc,
      b.indicado_nome asc
  ) as colocacao,
  count(*) over (
    partition by b.edicao_id, b.categoria_id,
    round(
      (case when t.total_site > 0 then b.votos_site::numeric / t.total_site * e.peso_site else 0 end)
      + (case when t.total_instagram > 0 then b.votos_instagram::numeric / t.total_instagram * e.peso_instagram else 0 end),
      6
    )
  ) > 1 as empate,
  b.votos_web,
  b.votos_app
from base b
join totais t on t.edicao_id = b.edicao_id and t.categoria_id = b.categoria_id
join public.melhores_edicoes e on e.id = b.edicao_id;

alter view public.melhores_apuracao_previa set (security_invoker = true);

notify pgrst, 'reload schema';
