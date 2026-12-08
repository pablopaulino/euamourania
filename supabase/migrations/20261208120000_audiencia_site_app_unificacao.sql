-- Revisão completa da audiência Site + App Viva Urânia:
-- 1. registrar_evento_app passa a incrementar visualizacoes de noticias, guia_comercial e turismo (+ backfill idempotente)
-- 2. obter_audiencia_avancada separa Site vs App, consolida noticias (Site + App) e cliques no Postgres (sem corte de 1.000 linhas)
-- 3. obter_audiencia_app corrige regex de buscas sem resultado, exclui admins de accountsTotal e retorna usefulContacts, shareTypes e topNews
-- 4. obter_resumo_dashboard_audiencia substitui a paginação pesada no navegador em /admin

-- 1. Atualiza registrar_evento_app para somar leituras/visualizações do app nos contadores públicos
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
)
returns void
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

  if p_tipo = 'noticia_view' and p_recurso_id is not null then
    update public.noticias
       set visualizacoes = coalesce(visualizacoes, 0) + 1
     where id = p_recurso_id and status = 'publicado';
  elsif p_tipo = 'empresa_view' and p_recurso_id is not null then
    update public.guia_comercial
       set visualizacoes = coalesce(visualizacoes, 0) + 1
     where id = p_recurso_id and status = 'publicado';
  elsif p_tipo = 'turismo_view' and p_recurso_id is not null then
    update public.turismo
       set visualizacoes = coalesce(visualizacoes, 0) + 1
     where id = p_recurso_id and status = 'publicado';
  elsif p_tipo = 'notification_open' and p_notification_id is not null then
    update public.app_notificacoes
       set cliques = coalesce(cliques, 0) + 1,
           ultimo_clique_em = now()
     where id = p_notification_id;
  end if;
end;
$$;

revoke all on function public.registrar_evento_app(text, text, text, text, uuid, uuid, text, text, jsonb) from public;
grant execute on function public.registrar_evento_app(text, text, text, text, uuid, uuid, text, text, jsonb) to anon, authenticated;

-- Backfill idempotente das leituras/visualizações do App já gravadas antes desta migration
do $$
begin
  if not exists (
    select 1 from public.configuracoes_site where chave = 'audiencia_backfill_app_views_20261208'
  ) then
    update public.noticias n
       set visualizacoes = coalesce(n.visualizacoes, 0) + sub.total
      from (
        select recurso_id, count(*)::integer as total
          from public.analytics_eventos
         where origem = 'app' and tipo = 'noticia_view' and recurso_id is not null
         group by recurso_id
      ) sub
     where n.id = sub.recurso_id;

    update public.guia_comercial g
       set visualizacoes = coalesce(g.visualizacoes, 0) + sub.total
      from (
        select recurso_id, count(*)::integer as total
          from public.analytics_eventos
         where origem = 'app' and tipo = 'empresa_view' and recurso_id is not null
         group by recurso_id
      ) sub
     where g.id = sub.recurso_id;

    update public.turismo t
       set visualizacoes = coalesce(t.visualizacoes, 0) + sub.total
      from (
        select recurso_id, count(*)::integer as total
          from public.analytics_eventos
         where origem = 'app' and tipo = 'turismo_view' and recurso_id is not null
         group by recurso_id
      ) sub
     where t.id = sub.recurso_id;

    insert into public.configuracoes_site (chave, valor)
    values ('audiencia_backfill_app_views_20261208', now()::text)
    on conflict (chave) do nothing;
  end if;
end;
$$;

-- 2. obter_audiencia_avancada: agrega Site + App separadamente, consolida notícias sem corte de 1.000 linhas e calcula cliques do período anterior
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
      greatest(coalesce(s.total, 0), coalesce(p.total, 0))::integer as site,
      coalesce(a.total, 0)::integer as app,
      (greatest(coalesce(s.total, 0), coalesce(p.total, 0)) + coalesce(a.total, 0))::integer as total
    from noticias_site_ev s
    full outer join noticias_site_pv p on p.id = s.id
    full outer join noticias_app_ev a on a.id = coalesce(s.id, p.id)
    left join public.noticias n on n.id = coalesce(s.id, p.id, a.id)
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
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim),
    'resumo', jsonb_build_object(
      'eventos', (select count(*) from periodo_atual where not is_app),
      'visualizacoes', (select count(*) from periodo_atual where not is_app and tipo = 'page_view'),
      'visualizacoes_app', (select count(*) from periodo_atual where is_app and tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view')),
      'visitantes', (select count(distinct sessao_hash) from periodo_atual where not is_app and sessao_hash is not null),
      'noticias', coalesce((select sum(total)::integer from noticias_unificado), 0),
      'noticias_site', coalesce((select sum(site)::integer from noticias_unificado), 0),
      'noticias_app', coalesce((select sum(app)::integer from noticias_unificado), 0),
      'whatsapp', (select count(*) from periodo_atual where not is_app and tipo = 'whatsapp_click'),
      'externos', (select count(*) from periodo_atual where not is_app and tipo in ('external_click', 'instagram_click')),
      'cliques_conteudo', (select count(*) from periodo_atual where not is_app and tipo in ('guia_click', 'turismo_click', 'evento_click', 'link_click', 'share_click'))
    ),
    'anterior', jsonb_build_object(
      'visualizacoes', (select count(*) from periodo_anterior where not is_app and tipo = 'page_view'),
      'visualizacoes_app', (select count(*) from periodo_anterior where is_app and tipo in ('app_screen_view', 'empresa_view', 'turismo_view', 'evento_view', 'noticia_view')),
      'visitantes', (select count(distinct sessao_hash) from periodo_anterior where not is_app and sessao_hash is not null),
      'noticias', (select total from noticias_anterior_totais),
      'noticias_site', (select site from noticias_anterior_totais),
      'noticias_app', (select app from noticias_anterior_totais),
      'whatsapp', (select count(*) from periodo_anterior where not is_app and tipo = 'whatsapp_click'),
      'externos', (select count(*) from periodo_anterior where not is_app and tipo in ('external_click', 'instagram_click')),
      'cliques_conteudo', (select count(*) from periodo_anterior where not is_app and tipo in ('guia_click', 'turismo_click', 'evento_click', 'link_click', 'share_click'))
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
          'site', u.site,
          'app', u.app,
          'total', u.total
        ) order by u.total desc, u.nome asc)
        from (select * from noticias_unificado order by total desc, nome asc limit 50) u
      ), '[]'::jsonb)
    ),
    'serie', coalesce((
      select jsonb_agg(jsonb_build_object('dia', d.dia, 'visualizacoes', d.site_total, 'app', d.app_total) order by d.dia)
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

-- 3. obter_audiencia_app: corrige regex de buscas sem resultado, exclui admins de contas do app e retorna shareTypes, usefulContacts e topNews
create or replace function public.obter_audiencia_app(p_inicio date, p_fim date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_resultado jsonb;
begin
  if not public.tem_permissao_admin('insights', 'ler') then
    raise exception 'Sem permissão para consultar audiência.' using errcode = '42501';
  end if;

  if p_inicio is null or p_fim is null or p_inicio > p_fim or p_fim - p_inicio > 366 then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  with eventos_app as (
    select *
      from public.analytics_eventos
     where dia between p_inicio and p_fim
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

-- 4. Nova RPC agregada para o dashboard inicial (/admin), substituindo a paginação de 60 dias no navegador
create or replace function public.obter_resumo_dashboard_audiencia(p_inicio date, p_fim date)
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

  with ev as (
    select
      e.dia,
      e.tipo,
      e.pagina,
      e.recurso_tipo,
      e.recurso_id,
      e.origem,
      e.dispositivo,
      e.sessao_hash,
      e.metadados,
      (e.origem = 'app' or e.dispositivo in ('ios', 'android') or e.anonymous_id is not null or e.tipo = 'app_screen_view') as is_app
    from public.analytics_eventos e
    where e.dia between v_anterior_inicio and p_fim
      and e.tipo in (
        'page_view', 'app_screen_view',
        'noticia_view', 'empresa_view', 'turismo_view', 'evento_view',
        'whatsapp_click', 'instagram_click', 'external_click',
        'empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click',
        'telefone_util_call_click', 'telefone_util_whatsapp_click'
      )
  ),
  ev_classificado as (
    select
      *,
      (
        (not is_app and tipo = 'page_view')
        or (is_app and tipo in ('app_screen_view', 'noticia_view', 'empresa_view', 'turismo_view', 'evento_view'))
      ) as is_view,
      (
        tipo in ('empresa_whatsapp_click', 'empresa_phone_click', 'empresa_map_click', 'telefone_util_call_click', 'telefone_util_whatsapp_click')
        or (
          not is_app
          and tipo in ('whatsapp_click', 'instagram_click', 'external_click')
          and (
            recurso_tipo in ('guia', 'guia_comercial', 'empresa', 'app_parceria', 'app_parceiros')
            or pagina like '/guia%'
            or pagina like '/app/%'
          )
        )
      ) as is_commercial_click
    from ev
  ),
  cur as (
    select * from ev_classificado where dia between p_inicio and p_fim
  ),
  prev as (
    select * from ev_classificado where dia between v_anterior_inicio and v_anterior_fim
  ),
  top_pages as (
    select
      case
        when not c.is_app then
          case when coalesce(split_part(c.pagina, '?', 1), '/') in ('/', '/index.html') then '/'
               else regexp_replace(split_part(c.pagina, '?', 1), '/+$', '')
          end
        when c.tipo = 'noticia_view' and n.slug is not null then '/noticias/' || n.slug
        when c.tipo = 'empresa_view' and g.slug is not null then '/guia/' || g.slug
        when c.tipo = 'turismo_view' and t.slug is not null then '/turismo/' || t.slug
        when c.tipo = 'evento_view' and evn.slug is not null then '/eventos/agenda/' || evn.slug
        when c.tipo = 'app_screen_view' then 'app:' || coalesce(nullif(c.metadados->>'screen', ''), 'inicio')
        else '/app'
      end as path,
      count(*)::integer as total
    from cur c
    left join public.noticias n on c.is_app and c.tipo = 'noticia_view' and n.id = c.recurso_id
    left join public.guia_comercial g on c.is_app and c.tipo = 'empresa_view' and g.id = c.recurso_id
    left join public.turismo t on c.is_app and c.tipo = 'turismo_view' and t.id = c.recurso_id
    left join public.eventos evn on c.is_app and c.tipo = 'evento_view' and evn.id = c.recurso_id
    where c.is_view
    group by 1
    order by total desc
    limit 12
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object(
        'dia', d.dia,
        'views', d.views,
        'site_views', d.site_views,
        'app_views', d.app_views,
        'clicks', d.clicks,
        'sessions', d.sessions
      ) order by d.dia)
      from (
        select
          dia,
          count(*) filter (where is_view)::integer as views,
          count(*) filter (where is_view and not is_app)::integer as site_views,
          count(*) filter (where is_view and is_app)::integer as app_views,
          count(*) filter (where is_commercial_click)::integer as clicks,
          count(distinct sessao_hash) filter (where is_view and sessao_hash is not null)::integer as sessions
        from ev_classificado
        group by dia
      ) d
    ), '[]'::jsonb),
    'current', jsonb_build_object(
      'views', (select count(*)::integer from cur where is_view),
      'site_views', (select count(*)::integer from cur where is_view and not is_app),
      'app_views', (select count(*)::integer from cur where is_view and is_app),
      'sessions', (select count(distinct sessao_hash)::integer from cur where is_view and sessao_hash is not null),
      'clicks', (select count(*)::integer from cur where is_commercial_click),
      'channels', jsonb_build_array(
        (select count(*)::integer from cur where is_view and is_app),
        (select count(*)::integer from cur where is_view and not is_app and dispositivo = 'mobile'),
        (select count(*)::integer from cur where is_view and not is_app and dispositivo = 'desktop'),
        (select count(*)::integer from cur where is_view and not is_app and coalesce(dispositivo, '') not in ('mobile', 'desktop'))
      ),
      'sources', coalesce((
        select jsonb_agg(jsonb_build_object('source', s.source, 'total', s.total) order by s.total desc)
        from (
          select coalesce(nullif(origem, ''), 'Direto') as source, count(*)::integer as total
          from cur where is_view
          group by 1 order by total desc limit 10
        ) s
      ), '[]'::jsonb),
      'pages', coalesce((
        select jsonb_agg(jsonb_build_object('path', p.path, 'total', p.total) order by p.total desc)
        from top_pages p
      ), '[]'::jsonb)
    ),
    'previous', jsonb_build_object(
      'views', (select count(*)::integer from prev where is_view),
      'site_views', (select count(*)::integer from prev where is_view and not is_app),
      'app_views', (select count(*)::integer from prev where is_view and is_app),
      'sessions', (select count(distinct sessao_hash)::integer from prev where is_view and sessao_hash is not null),
      'clicks', (select count(*)::integer from prev where is_commercial_click)
    )
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke all on function public.obter_resumo_dashboard_audiencia(date, date) from public;
grant execute on function public.obter_resumo_dashboard_audiencia(date, date) to authenticated;
