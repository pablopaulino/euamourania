-- Fase 0 — Revisão completa do módulo Melhores de Urânia
-- 1. Restaura constraint analytics_eventos_tipo_check para aceitar todos os eventos melhores_* e app_bestof_*.
-- 2. Restaura incremento de public.turismo.visualizacoes em registrar_evento_site.
-- 3. Evolui melhores_consolidados e melhores_consolidar_edicao para preservar canal (site vs app),
--    votos anulados, votantes únicos, curva diária e excluir admin_teste/importacao das contagens oficiais.
-- 4. Padroniza guarda de idempotência na limpeza manual de votos.

alter table public.analytics_eventos drop constraint if exists analytics_eventos_tipo_check;
alter table public.analytics_eventos add constraint analytics_eventos_tipo_check
  check (tipo is null or tipo ~ '^[a-z][a-z0-9_]{1,60}$');

create or replace function public.registrar_evento_site(
  p_tipo text,
  p_pagina text,
  p_recurso_tipo text default null,
  p_recurso_id uuid default null,
  p_destino text default null,
  p_sessao_hash text default null,
  p_origem text default null,
  p_dispositivo text default null,
  p_metadados jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_tipo, '') !~ '^[a-z][a-z0-9_]{1,60}$' then return; end if;

  insert into public.analytics_eventos(
    tipo, pagina, recurso_tipo, recurso_id, destino, sessao_hash, origem, dispositivo, metadados
  ) values (
    p_tipo,
    left(coalesce(p_pagina, '/'), 300),
    left(p_recurso_tipo, 40),
    p_recurso_id,
    left(p_destino, 500),
    left(p_sessao_hash, 80),
    left(p_origem, 160),
    case when p_dispositivo in ('desktop', 'tablet', 'mobile') then p_dispositivo end,
    coalesce(p_metadados, '{}'::jsonb) - 'ip' - 'email' - 'telefone'
  );

  if p_tipo = 'noticia_view' and p_recurso_id is not null then
    update public.noticias set visualizacoes = visualizacoes + 1
    where id = p_recurso_id and status = 'publicado';
  elsif p_tipo = 'guia_view' and p_recurso_id is not null then
    update public.guia_comercial set visualizacoes = visualizacoes + 1
    where id = p_recurso_id and status = 'publicado';
  elsif p_tipo = 'turismo_view' and p_recurso_id is not null then
    update public.turismo set visualizacoes = visualizacoes + 1
    where id = p_recurso_id and status = 'publicado';
  end if;
end;
$$;

revoke all on function public.registrar_evento_site(text, text, text, uuid, text, text, text, text, jsonb) from public;
grant execute on function public.registrar_evento_site(text, text, text, uuid, text, text, text, text, jsonb)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Evolução de melhores_consolidados para preservar todas as dimensões antes da limpeza
-- ---------------------------------------------------------------------------
alter table public.melhores_consolidados
  add column if not exists votos_anulados integer not null default 0,
  add column if not exists votantes_unicos integer not null default 0,
  add column if not exists chave_dimensao text not null default '';

drop index if exists public.melhores_consolidados_chave_uidx;
create unique index if not exists melhores_consolidados_chave_uidx
  on public.melhores_consolidados(
    edicao_id,
    coalesce(categoria_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(indicado_id, '00000000-0000-0000-0000-000000000000'::uuid),
    tipo,
    chave_dimensao
  );

create or replace function public.melhores_consolidar_edicao(p_edicao uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_testes integer := 0;
begin
  select count(*)::int into v_testes
  from public.melhores_votos
  where edicao_id = p_edicao
    and origem not in ('site', 'app');

  delete from public.melhores_consolidados where edicao_id = p_edicao;

  -- Resumo geral da edição (apenas canais oficiais site + app)
  insert into public.melhores_consolidados(
    edicao_id, tipo, chave_dimensao,
    total_votos, votos_validos, votos_suspeitos, votos_bloqueados, votos_anulados, votantes_unicos,
    estatisticas
  )
  select
    p_edicao,
    'edicao',
    '',
    count(*)::int,
    count(*) filter (where status = 'valido')::int,
    count(*) filter (where status = 'suspeito')::int,
    count(*) filter (where status = 'bloqueado')::int,
    count(*) filter (where status = 'anulado')::int,
    count(distinct coalesce(auth_user_id::text, identificador_hash)) filter (where status = 'valido')::int,
    jsonb_build_object(
      'consolidado_em', now(),
      'votos_web', count(*) filter (where status = 'valido' and origem = 'site')::int,
      'votos_app', count(*) filter (where status = 'valido' and origem = 'app')::int,
      'votantes_web', count(distinct identificador_hash) filter (where status = 'valido' and origem = 'site')::int,
      'votantes_app', count(distinct coalesce(auth_user_id::text, identificador_hash)) filter (where status = 'valido' and origem = 'app')::int,
      'votos_nao_oficiais', v_testes
    )
  from public.melhores_votos
  where edicao_id = p_edicao
    and origem in ('site', 'app');

  -- Consolidação por categoria
  insert into public.melhores_consolidados(
    edicao_id, categoria_id, tipo, chave_dimensao,
    total_votos, votos_validos, votos_suspeitos, votos_bloqueados, votos_anulados, votantes_unicos,
    estatisticas
  )
  select
    edicao_id,
    categoria_id,
    'categoria',
    '',
    count(*)::int,
    count(*) filter (where status = 'valido')::int,
    count(*) filter (where status = 'suspeito')::int,
    count(*) filter (where status = 'bloqueado')::int,
    count(*) filter (where status = 'anulado')::int,
    count(distinct coalesce(auth_user_id::text, identificador_hash)) filter (where status = 'valido')::int,
    jsonb_build_object(
      'votos_web', count(*) filter (where status = 'valido' and origem = 'site')::int,
      'votos_app', count(*) filter (where status = 'valido' and origem = 'app')::int
    )
  from public.melhores_votos
  where edicao_id = p_edicao
    and origem in ('site', 'app')
  group by edicao_id, categoria_id;

  -- Consolidação por indicado
  insert into public.melhores_consolidados(
    edicao_id, categoria_id, indicado_id, tipo, chave_dimensao,
    total_votos, votos_validos, votos_suspeitos, votos_bloqueados, votos_anulados, votantes_unicos,
    percentual, estatisticas
  )
  with base as (
    select
      v.edicao_id, v.categoria_id, v.indicado_id,
      count(*)::int as total_votos,
      count(*) filter (where v.status = 'valido')::int as votos_validos,
      count(*) filter (where v.status = 'suspeito')::int as votos_suspeitos,
      count(*) filter (where v.status = 'bloqueado')::int as votos_bloqueados,
      count(*) filter (where v.status = 'anulado')::int as votos_anulados,
      count(distinct coalesce(v.auth_user_id::text, v.identificador_hash)) filter (where v.status = 'valido')::int as votantes_unicos,
      count(*) filter (where v.status = 'valido' and v.origem = 'site')::int as votos_web,
      count(*) filter (where v.status = 'valido' and v.origem = 'app')::int as votos_app
    from public.melhores_votos v
    where v.edicao_id = p_edicao
      and v.origem in ('site', 'app')
    group by v.edicao_id, v.categoria_id, v.indicado_id
  ), totais as (
    select categoria_id, sum(votos_validos)::numeric as total_validos
    from base
    group by categoria_id
  )
  select
    b.edicao_id, b.categoria_id, b.indicado_id, 'indicado', '',
    b.total_votos, b.votos_validos, b.votos_suspeitos, b.votos_bloqueados, b.votos_anulados, b.votantes_unicos,
    case when t.total_validos > 0 then round((b.votos_validos::numeric / t.total_validos) * 100, 4) else 0 end,
    jsonb_build_object('votos_web', b.votos_web, 'votos_app', b.votos_app)
  from base b
  join totais t on t.categoria_id = b.categoria_id;

  -- Consolidação por canal/origem (site, app, admin_teste, importacao)
  insert into public.melhores_consolidados(
    edicao_id, tipo, chave_dimensao,
    total_votos, votos_validos, votos_suspeitos, votos_bloqueados, votos_anulados, votantes_unicos
  )
  select
    edicao_id,
    'origem',
    origem,
    count(*)::int,
    count(*) filter (where status = 'valido')::int,
    count(*) filter (where status = 'suspeito')::int,
    count(*) filter (where status = 'bloqueado')::int,
    count(*) filter (where status = 'anulado')::int,
    count(distinct coalesce(auth_user_id::text, identificador_hash)) filter (where status = 'valido')::int
  from public.melhores_votos
  where edicao_id = p_edicao
  group by edicao_id, origem;

  -- Consolidação por dia (America/Sao_Paulo, canais oficiais)
  insert into public.melhores_consolidados(
    edicao_id, tipo, chave_dimensao,
    total_votos, votos_validos, votos_suspeitos, votos_bloqueados, votos_anulados, votantes_unicos,
    estatisticas
  )
  select
    edicao_id,
    'dia',
    to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
    count(*)::int,
    count(*) filter (where status = 'valido')::int,
    count(*) filter (where status = 'suspeito')::int,
    count(*) filter (where status = 'bloqueado')::int,
    count(*) filter (where status = 'anulado')::int,
    count(distinct coalesce(auth_user_id::text, identificador_hash)) filter (where status = 'valido')::int,
    jsonb_build_object(
      'votos_web', count(*) filter (where status = 'valido' and origem = 'site')::int,
      'votos_app', count(*) filter (where status = 'valido' and origem = 'app')::int
    )
  from public.melhores_votos
  where edicao_id = p_edicao
    and origem in ('site', 'app')
  group by edicao_id, to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
end;
$$;

revoke all on function public.melhores_consolidar_edicao(uuid) from public, anon, authenticated;
grant execute on function public.melhores_consolidar_edicao(uuid) to service_role;

-- Padroniza guarda de idempotência na limpeza manual (alinhada com limpeza automática)
create or replace function public.melhores_limpar_votos_edicao_manual(p_edicao uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_edicao record; v_count integer; v_exportacao record;
begin
  if not public.is_super_admin() then
    raise exception 'Apenas Super Admin pode executar a limpeza manual.' using errcode = '42501';
  end if;
  select status, resultado_publicado_em, votacao_fim, votos_individuais_remover_apos,
    votos_individuais_limpos_em, votos_individuais_removidos_em into v_edicao
  from public.melhores_edicoes where id = p_edicao for update;
  if not found or v_edicao.status not in ('resultado_publicado','arquivada')
     or v_edicao.resultado_publicado_em is null
     or v_edicao.votacao_fim is null or now() <= v_edicao.votacao_fim
     or now() < v_edicao.resultado_publicado_em + v_edicao.votos_individuais_remover_apos then
    raise exception 'Publicacao e prazo de auditoria obrigatorios antes da limpeza.' using errcode = '22023';
  end if;
  if v_edicao.votos_individuais_limpos_em is not null or v_edicao.votos_individuais_removidos_em is not null then
    return 0;
  end if;
  select total_linhas into v_exportacao from public.melhores_exportacoes_votos where edicao_id = p_edicao;
  if not found or v_exportacao.total_linhas <> (select count(*) from public.melhores_votos where edicao_id = p_edicao) then
    raise exception 'Exportacao confirmada e contagem de votos atual obrigatorias antes da limpeza.' using errcode = '22023';
  end if;
  perform public.melhores_consolidar_edicao(p_edicao);
  delete from public.melhores_votos where edicao_id = p_edicao;
  get diagnostics v_count = row_count;
  update public.melhores_edicoes set votos_individuais_limpos_em = now(),
    votos_individuais_removidos_em = now() where id = p_edicao;
  insert into public.melhores_auditoria(edicao_id, usuario_id, acao, entidade, entidade_id, valores_posteriores)
  values(p_edicao, auth.uid(), 'limpeza_votos_manual', 'melhores_votos', p_edicao,
    jsonb_build_object('votos_removidos', v_count, 'executado_em', now()));
  return v_count;
end;
$$;

revoke all on function public.melhores_limpar_votos_edicao_manual(uuid) from public;
grant execute on function public.melhores_limpar_votos_edicao_manual(uuid) to authenticated;

-- Consolida imediatamente edições que ainda possuem votos individuais na base (ex.: 2026)
do $$
declare
  v_edicao_id uuid;
begin
  for v_edicao_id in
    select distinct v.edicao_id
    from public.melhores_votos v
    join public.melhores_edicoes e on e.id = v.edicao_id
    where e.votos_individuais_limpos_em is null
      and e.votos_individuais_removidos_em is null
  loop
    perform public.melhores_consolidar_edicao(v_edicao_id);
  end loop;
end $$;

notify pgrst, 'reload schema';
