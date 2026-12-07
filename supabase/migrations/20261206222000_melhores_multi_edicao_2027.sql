-- Fase 2 — Multi-edição (2027+): remoção de hardcodes ano = 2026, vínculo de Turismo via Admin,
-- suporte a dupla premiação e edição arquivada na vitrine do App, e consulta otimizada por empresa no Guia.

-- 1. Vínculo direto de Turismo em melhores_indicados (eliminando migrations manuais com UUIDs em 2027+)
alter table public.melhores_indicados
  add column if not exists turismo_id uuid references public.turismo(id) on delete set null;

create index if not exists melhores_indicados_turismo_idx
  on public.melhores_indicados(turismo_id)
  where turismo_id is not null;

-- 2. Comprovantes públicos liberados para qualquer edição publicada (remove and e.ano = 2026)
create or replace function public.melhores_comprovantes_publicos(p_edicao uuid)
returns table (categoria_id uuid, url text)
language sql stable security definer set search_path = pg_catalog, public as $$
  select v.categoria_id, u.url
  from public.melhores_instagram_votos v
  join public.melhores_edicoes e on e.id = v.edicao_id
  join public.melhores_categorias c on c.id = v.categoria_id and c.edicao_id = e.id
  cross join lateral (values (v.comprovante_url), (v.comprovante_url_2)) as u(url)
  where v.edicao_id = p_edicao
    and e.mostrar_votos_publicamente is true
    and (e.status = 'resultado_publicado' or (e.status = 'arquivada' and e.resultado_publicado_em is not null))
    and c.status = 'ativo' and c.visibilidade_publica is true
    and exists (
      select 1 from public.melhores_resultados r
      where r.edicao_id = e.id and r.categoria_id = v.categoria_id and r.publicado is true
    )
    and nullif(pg_catalog.btrim(u.url), '') is not null
  group by v.categoria_id, u.url
  order by v.categoria_id, u.url;
$$;
revoke all on function public.melhores_comprovantes_publicos(uuid) from public;
grant execute on function public.melhores_comprovantes_publicos(uuid) to anon, authenticated;

-- 3. Agendamento de resultado liberado para qualquer edição (remove ano = 2026)
create or replace function public.melhores_preparar_resultado_agendado(
  p_edicao uuid,
  p_metodologia text default null
) returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer := 0;
  v_status text;
  v_divulgacao timestamptz;
  v_categoria record;
begin
  if (select auth.uid()) is null or not coalesce(public.tem_permissao_admin('melhores', 'editar'), false) then
    raise exception 'Sem permissao para publicar resultado.' using errcode = '42501';
  end if;

  select e.status, e.divulgacao_em into v_status, v_divulgacao
  from public.melhores_edicoes e where e.id = p_edicao for update;
  if not found then
    raise exception 'Edicao nao encontrada.' using errcode = 'P0002';
  end if;
  if v_status in ('resultado_publicado', 'arquivada')
     or exists (
       select 1 from public.melhores_resultados r
       where r.edicao_id = p_edicao and r.publicado = true
     ) then
    raise exception 'Resultado ja publicado: o historico nao pode ser republicado.'
      using errcode = '23514';
  end if;
  if exists (select 1 from premios_privado.agendamentos where edicao_id = p_edicao) then
    raise exception 'Já existe resultado preparado para esta edição.';
  end if;
  if not exists (select 1 from public.melhores_edicoes where id = p_edicao and votacao_fim is not null and votacao_fim < clock_timestamp()) then
    raise exception 'A votação ainda não terminou.';
  end if;
  if v_divulgacao is null or v_divulgacao <= clock_timestamp() then
    raise exception 'Informe uma data de divulgação futura.';
  end if;
  if v_status not in ('votacao_encerrada', 'apuracao') then
    raise exception 'A edicao precisa estar encerrada ou em apuracao para publicar resultado.'
      using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.melhores_categorias c
    where c.edicao_id = p_edicao and c.status = 'ativo'
      and c.visibilidade_publica = true
  ) then
    raise exception 'Nenhuma categoria publica ativa para publicar.'
      using errcode = '22023';
  end if;

  for v_categoria in
    select c.id, c.nome, d.indicado_id as desempate_vencedor_id,
      coalesce(nullif(pg_catalog.btrim(c.regra_desempate), ''),
        nullif(pg_catalog.btrim(e.criterio_desempate), '')) as regra,
      coalesce(pg_catalog.sum(a.votos_site + a.votos_instagram), 0) as votos
    from public.melhores_categorias c
    join public.melhores_edicoes e on e.id = c.edicao_id
    left join public.melhores_desempates d
      on d.categoria_id = c.id and d.edicao_id = c.edicao_id
    left join public.melhores_apuracao_previa a
      on a.categoria_id = c.id and a.edicao_id = c.edicao_id
    where c.edicao_id = p_edicao and c.status = 'ativo'
      and c.visibilidade_publica = true
    group by c.id, c.nome, d.indicado_id,
      c.regra_desempate, e.criterio_desempate
  loop
    if v_categoria.votos <= 0 then
      raise exception 'A categoria "%" nao possui votos validos para publicar.',
        v_categoria.nome using errcode = '22023';
    end if;

    if (
      select pg_catalog.count(*)
      from public.melhores_apuracao_previa a
      where a.edicao_id = p_edicao and a.categoria_id = v_categoria.id
        and a.pontuacao_final = (
          select pg_catalog.max(b.pontuacao_final)
          from public.melhores_apuracao_previa b
          where b.edicao_id = p_edicao and b.categoria_id = v_categoria.id
        )
    ) > 1 then
      if v_categoria.desempate_vencedor_id is null
         or v_categoria.regra is null
         or not exists (
           select 1 from public.melhores_apuracao_previa a
           where a.edicao_id = p_edicao and a.categoria_id = v_categoria.id
             and a.indicado_id = v_categoria.desempate_vencedor_id
             and a.pontuacao_final = (
               select pg_catalog.max(b.pontuacao_final)
               from public.melhores_apuracao_previa b
               where b.edicao_id = p_edicao and b.categoria_id = v_categoria.id
             )
         ) then
        raise exception 'Empate na categoria "%": escolha um indicado empatado e registre a regra de desempate.',
          v_categoria.nome using errcode = '22023';
      end if;
    end if;
  end loop;

  delete from public.melhores_resultados where edicao_id = p_edicao;

  insert into public.melhores_resultados (
    edicao_id, categoria_id, indicado_id, votos_site, percentual_site,
    votos_instagram, percentual_instagram, peso_site, peso_instagram,
    pontuacao_final, colocacao, vencedor, selo, empate, criterio_aplicado,
    metodologia_resumida, publicado, publicado_por, publicado_em
  )
  with classificados as (
    select a.*, d.indicado_id as desempate_vencedor_id,
      coalesce(nullif(pg_catalog.btrim(c.regra_desempate), ''),
        nullif(pg_catalog.btrim(e.criterio_desempate), '')) as regra,
      pg_catalog.max(a.pontuacao_final) over (
        partition by a.categoria_id
      ) as maior_pontuacao,
      pg_catalog.row_number() over (
        partition by a.categoria_id
        order by a.pontuacao_final desc,
          case when a.indicado_id = d.indicado_id then 0 else 1 end,
          a.votos_site desc, a.votos_instagram desc, a.indicado_nome asc
      )::integer as posicao_final
    from public.melhores_apuracao_previa a
    join public.melhores_categorias c on c.id = a.categoria_id
    join public.melhores_edicoes e on e.id = a.edicao_id
    left join public.melhores_desempates d
      on d.categoria_id = c.id and d.edicao_id = c.edicao_id
    where a.edicao_id = p_edicao and c.status = 'ativo'
      and c.visibilidade_publica = true
  )
  select
    a.edicao_id, a.categoria_id, a.indicado_id,
    a.votos_site, a.percentual_site, a.votos_instagram,
    a.percentual_instagram, a.peso_site, a.peso_instagram,
    a.pontuacao_final, a.posicao_final, a.posicao_final = 1,
    case when a.posicao_final = 1 then 'vencedor' else 'indicado' end,
    a.empate,
    case when a.empate and a.pontuacao_final = a.maior_pontuacao then
      'Desempate registrado: ' || a.regra
    else 'Pontuacao ponderada por percentuais de site e Instagram.' end,
    p_metodologia, false, (select auth.uid()), null
  from classificados a;

  get diagnostics v_count = row_count;

  insert into premios_privado.agendamentos(edicao_id, divulgar_em, preparado_por, total)
  values (p_edicao, v_divulgacao, (select auth.uid()), v_count);

  return v_count;
end;
$$;

-- 4. Revelação gradual e resultados públicos genéricos para qualquer ano + suporte a i.turismo_id
create or replace function premios_api.melhores_revelacao_resultado_visivel(p_resultado uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, public, premios_privado as $$
  select exists(
    select 1 from public.melhores_resultados r
    join public.melhores_edicoes e on e.id = r.edicao_id
    join premios_privado.agendamentos a on a.edicao_id = r.edicao_id
    join premios_privado.revelacoes x on x.edicao_id = r.edicao_id and x.categoria_id = r.categoria_id
    where r.id = p_resultado and r.vencedor is true and e.status = 'apuracao'
      and a.publicado_em is null and x.publicar_em <= now()
  );
$$;
revoke all on function premios_api.melhores_revelacao_resultado_visivel(uuid) from public, anon, authenticated;
grant execute on function premios_api.melhores_revelacao_resultado_visivel(uuid) to anon, authenticated;

create or replace function premios_api.melhores_revelacao_campanha_visivel(p_campanha uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, public, premios_privado as $$
  select exists(
    select 1 from premios_privado.revelacao_campanhas m
    join public.app_melhores_campanhas c on c.id = m.campanha_id and c.edicao_id = m.edicao_id
    join public.melhores_edicoes e on e.id = m.edicao_id and e.status = 'apuracao'
    join premios_privado.agendamentos a on a.edicao_id = e.id and a.publicado_em is null
    where m.campanha_id = p_campanha and c.ativo and c.status in ('ativa', 'agendada')
      and c.exibir_inicio <= now() and c.exibir_fim >= now()
      and exists(select 1 from premios_privado.revelacoes x where x.edicao_id = e.id and x.publicar_em <= now())
  );
$$;
revoke all on function premios_api.melhores_revelacao_campanha_visivel(uuid) from public, anon, authenticated;
grant execute on function premios_api.melhores_revelacao_campanha_visivel(uuid) to anon, authenticated;

create or replace function public.melhores_listar_resultados_publicos(
  p_edicao uuid default null,
  p_somente_vencedores boolean default false
)
returns table (
  id uuid,
  edicao_id uuid,
  categoria_id uuid,
  indicado_id uuid,
  votos_site integer,
  percentual_site numeric,
  votos_instagram integer,
  percentual_instagram numeric,
  pontuacao_final numeric,
  colocacao integer,
  vencedor boolean,
  selo text,
  empate boolean,
  criterio_aplicado text,
  metodologia_resumida text,
  publicado boolean,
  publicado_em timestamptz,
  melhores_categorias jsonb,
  melhores_indicados jsonb,
  melhores_edicoes jsonb
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    r.id, r.edicao_id, r.categoria_id, r.indicado_id,
    case when e.status <> 'apuracao' and e.mostrar_votos_publicamente then r.votos_site else null end,
    case when e.status <> 'apuracao' and e.mostrar_votos_publicamente then r.percentual_site else null end,
    case when e.status <> 'apuracao' and e.mostrar_votos_publicamente then r.votos_instagram else null end,
    case when e.status <> 'apuracao' and e.mostrar_votos_publicamente then r.percentual_instagram else null end,
    case when e.status <> 'apuracao' and e.mostrar_votos_publicamente then r.pontuacao_final else null end,
    r.colocacao, r.vencedor, r.selo, r.empate, r.criterio_aplicado,
    r.metodologia_resumida, true, coalesce(r.publicado_em, (select x.publicar_em from premios_privado.revelacoes x where x.edicao_id = r.edicao_id and x.categoria_id = r.categoria_id)),
    pg_catalog.jsonb_build_object('nome', c.nome),
    pg_catalog.jsonb_build_object(
      'nome', i.nome,
      'slug', i.slug,
      'imagem_url', i.imagem_url,
      'descricao_curta', i.descricao_curta,
      'turismo_id', coalesce(i.turismo_id, vinculo.turismo_id),
      'turismo', case when t.id is not null then pg_catalog.jsonb_build_object(
        'id', t.id, 'nome', t.nome, 'slug', t.slug, 'status', t.status) end,
      'guia_comercial_id', i.guia_comercial_id,
      'guia_comercial', case when g.id is null then null else
        pg_catalog.jsonb_build_object(
          'id', g.id, 'nome', g.nome, 'slug', g.slug,
          'imagem_url', g.imagem_url, 'categoria_nome', g.categoria_nome,
          'status', g.status
        ) end
    ),
    pg_catalog.jsonb_build_object('ano', e.ano, 'nome', e.nome)
  from public.melhores_resultados r
  join public.melhores_edicoes e on e.id = r.edicao_id
  join public.melhores_categorias c on c.id = r.categoria_id
  join public.melhores_indicados i on i.id = r.indicado_id
  left join premios_privado.indicados_turismo vinculo on vinculo.indicado_id = i.id
  left join public.turismo t on t.id = coalesce(i.turismo_id, vinculo.turismo_id) and t.status = 'publicado'
  left join public.guia_comercial g
    on g.id = i.guia_comercial_id and g.status = 'publicado'
  where ((r.publicado = true and (e.status = 'resultado_publicado' or (e.status = 'arquivada' and e.resultado_publicado_em is not null)))
    or (e.status = 'apuracao' and r.vencedor is true and premios_api.melhores_revelacao_resultado_visivel(r.id)))
    and (p_edicao is null or r.edicao_id = p_edicao)
    and (not coalesce(p_somente_vencedores, false) or r.vencedor = true)
  order by e.ano desc, r.categoria_id, r.colocacao, i.nome;
$$;

revoke all on function public.melhores_listar_resultados_publicos(uuid, boolean) from public;
grant execute on function public.melhores_listar_resultados_publicos(uuid, boolean) to anon, authenticated;

-- Consulta filtrada por empresa (Guia) ou atrativo (Turismo) para o SSR não baixar todos os vencedores globais
create or replace function public.melhores_listar_vencedores_por_entidade(
  p_guia_comercial_id uuid default null,
  p_turismo_id uuid default null
)
returns table (
  id uuid,
  edicao_id uuid,
  categoria_id uuid,
  indicado_id uuid,
  colocacao integer,
  vencedor boolean,
  selo text,
  publicado boolean,
  publicado_em timestamptz,
  melhores_categorias jsonb,
  melhores_indicados jsonb,
  melhores_edicoes jsonb
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    r.id, r.edicao_id, r.categoria_id, r.indicado_id,
    r.colocacao, r.vencedor, r.selo, true,
    coalesce(r.publicado_em, (select x.publicar_em from premios_privado.revelacoes x where x.edicao_id = r.edicao_id and x.categoria_id = r.categoria_id)),
    pg_catalog.jsonb_build_object('nome', c.nome, 'slug', c.slug),
    pg_catalog.jsonb_build_object(
      'nome', i.nome,
      'slug', i.slug,
      'imagem_url', i.imagem_url,
      'descricao_curta', i.descricao_curta,
      'guia_comercial_id', i.guia_comercial_id,
      'turismo_id', coalesce(i.turismo_id, vinculo.turismo_id)
    ),
    pg_catalog.jsonb_build_object('ano', e.ano, 'nome', e.nome)
  from public.melhores_resultados r
  join public.melhores_edicoes e on e.id = r.edicao_id
  join public.melhores_categorias c on c.id = r.categoria_id
  join public.melhores_indicados i on i.id = r.indicado_id
  left join premios_privado.indicados_turismo vinculo on vinculo.indicado_id = i.id
  where r.vencedor is true
    and (
      (r.publicado = true and (e.status = 'resultado_publicado' or (e.status = 'arquivada' and e.resultado_publicado_em is not null)))
      or (e.status = 'apuracao' and premios_api.melhores_revelacao_resultado_visivel(r.id))
    )
    and (
      (p_guia_comercial_id is not null and i.guia_comercial_id = p_guia_comercial_id)
      or (p_turismo_id is not null and coalesce(i.turismo_id, vinculo.turismo_id) = p_turismo_id)
    )
  order by e.ano desc, c.ordem, c.nome;
$$;

revoke all on function public.melhores_listar_vencedores_por_entidade(uuid, uuid) from public;
grant execute on function public.melhores_listar_vencedores_por_entidade(uuid, uuid) to anon, authenticated;

-- 5. Funções PostgREST do App sem trava de ano = 2026 + suporte a edição arquivada e dupla premiação
create or replace function public.melhores_edicoes(public.app_melhores_campanhas)
returns setof public.melhores_edicoes
language plpgsql stable security invoker rows 1
set search_path = ''
as $$
declare
  edicao public.melhores_edicoes%rowtype;
  ultima_divulgacao timestamptz;
begin
  select e.* into edicao
  from public.app_melhores_campanhas c
  join public.melhores_edicoes e on e.id = c.edicao_id
  where c.id = $1.id;
  if not found then return; end if;

  if (nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info') ~ '(^|,[[:space:]]*)euamourania-app/' then
    if edicao.status = 'apuracao' and premios_api.melhores_revelacao_campanha_visivel($1.id) then
      select max(r.publicado_em) into ultima_divulgacao
      from public.melhores_listar_resultados_publicos(edicao.id, true) r;
      if ultima_divulgacao is not null then
        edicao.status := 'resultado_publicado';
        edicao.divulgacao_em := ultima_divulgacao;
        edicao.resultado_publicado_em := ultima_divulgacao;
      end if;
    elsif edicao.status in ('resultado_publicado', 'arquivada') and edicao.resultado_publicado_em is not null then
      edicao.status := 'resultado_publicado';
      edicao.divulgacao_em := edicao.resultado_publicado_em;
    end if;
  end if;
  return next edicao;
end;
$$;

create or replace function public.app_melhores_vencedores(public.app_melhores_campanhas)
returns setof public.app_melhores_vencedores
language sql stable security invoker
set search_path = ''
as $$
  select w.*
  from public.app_melhores_vencedores w
  where w.campanha_id = $1.id
    and case when
      (nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info') ~ '(^|,[[:space:]]*)euamourania-app/'
      and exists (
        select 1 from public.app_melhores_campanhas c
        join public.melhores_edicoes e on e.id = c.edicao_id
        where c.id = $1.id and e.status = 'apuracao'
      )
      then premios_api.melhores_revelacao_app_visivel(w.id)
      else true
    end;
$$;

-- Remove defaults hardcoded de 2026 nas campanhas e vencedores do app
alter table public.app_melhores_campanhas
  alter column titulo set default 'Melhores de Urânia',
  alter column subtitulo set default 'Conheça os vencedores escolhidos pela comunidade.';

alter table public.app_melhores_vencedores
  alter column selo set default 'Vencedor';

-- Permite dupla premiação na mesma categoria na vitrine do app
alter table public.app_melhores_vencedores
  drop constraint if exists app_melhores_vencedores_categoria_unica;
alter table public.app_melhores_vencedores
  drop constraint if exists app_melhores_vencedores_categoria_indicado_unico;
alter table public.app_melhores_vencedores
  add constraint app_melhores_vencedores_categoria_indicado_unico unique(campanha_id, categoria_id, indicado_id);

-- Permite exibir/validar/importar campanhas de edições publicadas OU arquivadas com resultado publicado
create or replace function public.app_melhores_validar_campanha()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_edicao record;
  v_vencedores integer;
  v_sem_categoria integer;
begin
  if new.ativo = false and new.status not in ('ativa', 'agendada') then
    return new;
  end if;

  if new.edicao_id is null then
    raise exception 'Vincule uma edição antes de ativar a campanha do app.' using errcode = '23514';
  end if;
  if new.exibir_inicio is null or new.exibir_fim is null or new.exibir_inicio >= new.exibir_fim then
    raise exception 'Defina início e término válidos para exibir no app.' using errcode = '23514';
  end if;

  select id, status, resultado_publicado_em, divulgacao_em
  into v_edicao
  from public.melhores_edicoes
  where id = new.edicao_id;

  if v_edicao.id is null or (
    not (v_edicao.status in ('resultado_publicado', 'arquivada') and v_edicao.resultado_publicado_em is not null)
    and not (v_edicao.status = 'apuracao' and exists(select 1 from premios_privado.revelacao_campanhas m where m.edicao_id = v_edicao.id and m.campanha_id = new.id))
  ) then
    raise exception 'A edição precisa ter resultado oficialmente publicado.' using errcode = '23514';
  end if;

  select count(*) into v_vencedores
  from public.app_melhores_vencedores
  where campanha_id = new.id and status = 'ativo';

  if v_vencedores = 0 then
    raise exception 'Importe ou cadastre ao menos um vencedor antes de ativar.' using errcode = '23514';
  end if;

  select count(*) into v_sem_categoria
  from public.app_melhores_vencedores
  where campanha_id = new.id and categoria_id is null and status = 'ativo';

  if v_sem_categoria > 0 then
    raise exception 'Há vencedor ativo sem categoria.' using errcode = '23514';
  end if;

  return new;
end;
$$;

create or replace function public.app_melhores_importar_vencedores(p_campanha uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campanha record;
  v_total integer := 0;
begin
  if not (
    public.tem_permissao_admin('melhores', 'importar_app')
    or public.tem_permissao_admin('melhores', 'editar')
  ) then
    raise exception 'Sem permissão para importar vencedores para o app.' using errcode = '42501';
  end if;

  select * into v_campanha from public.app_melhores_campanhas where id = p_campanha;
  if v_campanha.id is null or v_campanha.edicao_id is null then
    raise exception 'Campanha do app não encontrada ou sem edição vinculada.' using errcode = '23514';
  end if;

  if not exists (
    select 1 from public.melhores_edicoes e
    where e.id = v_campanha.edicao_id
      and e.status in ('resultado_publicado', 'arquivada')
      and e.resultado_publicado_em is not null
  ) then
    raise exception 'A edição ainda não tem resultado oficialmente publicado.' using errcode = '23514';
  end if;

  insert into public.app_melhores_vencedores(
    campanha_id, resultado_id, categoria_id, indicado_id, guia_comercial_id,
    categoria_nome, nome_exibido, imagem_url, descricao_curta, selo, ordem,
    instagram, whatsapp, site, endereco, status, origem, alertas
  )
  select
    v_campanha.id, r.id, c.id, i.id, i.guia_comercial_id,
    c.nome, i.nome,
    coalesce(i.imagem_url, g.imagem_url),
    coalesce(i.descricao_curta, g.descricao),
    case when r.selo is null or lower(btrim(r.selo)) = 'vencedor' then 'Vencedor ' || e.ano::text else r.selo end,
    c.ordem,
    coalesce(i.instagram, g.instagram),
    coalesce(i.whatsapp, g.whatsapp),
    coalesce(i.site, g.site),
    coalesce(i.endereco, g.endereco),
    'ativo',
    'resultado_oficial',
    jsonb_strip_nulls(jsonb_build_array(
      case when i.guia_comercial_id is null then 'sem_vinculo_guia' end,
      case when coalesce(i.imagem_url, g.imagem_url) is null then 'sem_imagem' end,
      case when coalesce(i.whatsapp, g.whatsapp, i.instagram, g.instagram, i.site, g.site) is null then 'sem_contato' end
    ))
  from public.melhores_resultados r
  join public.melhores_edicoes e on e.id = r.edicao_id
  join public.melhores_categorias c on c.id = r.categoria_id
  join public.melhores_indicados i on i.id = r.indicado_id
  left join public.guia_comercial g on g.id = i.guia_comercial_id and g.status = 'publicado'
  where r.edicao_id = v_campanha.edicao_id
    and r.publicado = true
    and r.vencedor = true
  on conflict (campanha_id, categoria_id, indicado_id) do update set
    resultado_id = excluded.resultado_id,
    guia_comercial_id = excluded.guia_comercial_id,
    categoria_nome = excluded.categoria_nome,
    nome_exibido = excluded.nome_exibido,
    imagem_url = excluded.imagem_url,
    descricao_curta = excluded.descricao_curta,
    selo = excluded.selo,
    ordem = excluded.ordem,
    instagram = excluded.instagram,
    whatsapp = excluded.whatsapp,
    site = excluded.site,
    endereco = excluded.endereco,
    status = 'ativo',
    origem = 'resultado_oficial',
    alertas = excluded.alertas,
    atualizado_em = now();

  get diagnostics v_total = row_count;

  insert into public.melhores_auditoria(edicao_id, usuario_id, acao, entidade, entidade_id, valores_posteriores)
  values(v_campanha.edicao_id, (select auth.uid()), 'importar_app', 'app_melhores_vencedores', v_campanha.id, jsonb_build_object('total', v_total));

  return v_total;
end;
$$;
revoke all on function public.app_melhores_importar_vencedores(uuid) from public;
grant execute on function public.app_melhores_importar_vencedores(uuid) to authenticated;

drop policy if exists "app_melhores_campanhas_publicas" on public.app_melhores_campanhas;
create policy "app_melhores_campanhas_publicas"
on public.app_melhores_campanhas
for select to anon, authenticated
using (
  ativo = true
  and status in ('agendada', 'ativa')
  and exibir_inicio <= now()
  and exibir_fim >= now()
  and exists (
    select 1 from public.melhores_edicoes e
    where e.id = edicao_id
      and e.status in ('resultado_publicado', 'arquivada')
      and e.resultado_publicado_em is not null
  )
);

drop policy if exists "app_melhores_vencedores_publicos" on public.app_melhores_vencedores;
create policy "app_melhores_vencedores_publicos"
on public.app_melhores_vencedores
for select to anon, authenticated
using (
  status = 'ativo'
  and exists (
    select 1
    from public.app_melhores_campanhas c
    join public.melhores_edicoes e on e.id = c.edicao_id
    where c.id = campanha_id
      and c.ativo = true
      and c.status in ('agendada', 'ativa')
      and c.exibir_inicio <= now()
      and c.exibir_fim >= now()
      and e.status in ('resultado_publicado', 'arquivada')
      and e.resultado_publicado_em is not null
      and (c.exibir_avulsos = true or guia_comercial_id is not null)
  )
);

-- 6. Atualiza trigger de proteção histórica para permitir ON DELETE SET NULL em turismo_id
--    e ajuste seguro de mostrar_votos_publicamente / imagem_capa_url em edições publicadas
create or replace function public.melhores_proteger_historico()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_historica boolean;
  v_vinculo_id uuid;
begin
  if tg_table_name = 'melhores_resultados' then
    if tg_op = 'INSERT' then
      select e.status in ('resultado_publicado', 'arquivada') into v_historica
      from public.melhores_edicoes e where e.id = new.edicao_id;
      if coalesce(v_historica, false) then
        raise exception 'Resultado publicado e imutavel.' using errcode = '23514';
      end if;
      return new;
    end if;
    select e.status in ('resultado_publicado', 'arquivada') into v_historica
    from public.melhores_edicoes e where e.id = old.edicao_id;
    if old.publicado or coalesce(v_historica, false) then
      raise exception 'Resultado publicado e imutavel.' using errcode = '23514';
    end if;
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_table_name = 'melhores_edicoes' then
    if tg_op = 'DELETE' then
      v_historica := old.status in ('resultado_publicado', 'arquivada')
        or exists (
          select 1 from public.melhores_resultados r
          where r.edicao_id = old.id and r.publicado = true
        );
      if v_historica then
        raise exception 'Edicao com resultado publicado deve permanecer no historico.'
          using errcode = '23514';
      end if;
      return old;
    end if;
    if new.status = 'arquivada'
       and old.status not in ('resultado_publicado', 'arquivada') then
      raise exception 'Somente uma edicao com resultado publicado pode ser arquivada.'
        using errcode = '23514';
    end if;
    if new.status = 'resultado_publicado'
       and old.status not in ('resultado_publicado', 'arquivada') then
      if not exists (
        select 1 from public.melhores_resultados r
        where r.edicao_id = old.id and r.publicado = true and r.vencedor = true
      ) or exists (
        select 1 from public.melhores_categorias c
        where c.edicao_id = old.id and c.status = 'ativo'
          and c.visibilidade_publica = true
          and not exists (
            select 1 from public.melhores_resultados r
            where r.edicao_id = old.id and r.categoria_id = c.id
              and r.publicado = true and r.vencedor = true
          )
      ) then
        raise exception 'Publique a apuracao com vencedores antes de mudar o status da edicao.'
          using errcode = '23514';
      end if;
    end if;
    if old.status in ('resultado_publicado', 'arquivada') then
      if old.status = 'arquivada' and new.status <> 'arquivada' then
        raise exception 'Edicao arquivada nao pode voltar a fase anterior.'
          using errcode = '23514';
      end if;
      if old.status = 'resultado_publicado'
         and new.status not in ('resultado_publicado', 'arquivada') then
        raise exception 'Resultado publicado nao pode voltar a fase anterior.'
          using errcode = '23514';
      end if;
      if (pg_catalog.to_jsonb(new) - 'status' - 'atualizado_em'
          - 'atualizado_por' - 'votos_individuais_removidos_em'
          - 'votos_individuais_limpos_em' - 'mostrar_votos_publicamente'
          - 'imagem_capa_url')
         is distinct from
         (pg_catalog.to_jsonb(old) - 'status' - 'atualizado_em'
          - 'atualizado_por' - 'votos_individuais_removidos_em'
          - 'votos_individuais_limpos_em' - 'mostrar_votos_publicamente'
          - 'imagem_capa_url') then
        raise exception 'Dados de edicao com resultado publicado sao imutaveis.'
          using errcode = '23514';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    select e.status in ('resultado_publicado', 'arquivada') into v_historica
    from public.melhores_edicoes e where e.id = new.edicao_id;
    if coalesce(v_historica, false) or exists (
      select 1 from public.melhores_resultados r
      where r.edicao_id = new.edicao_id and r.publicado = true
    ) then
      raise exception 'Nao e possivel adicionar dados a uma edicao com resultado publicado.'
        using errcode = '23514';
    end if;
    return new;
  end if;

  select e.status in ('resultado_publicado', 'arquivada') into v_historica
  from public.melhores_edicoes e
  where e.id = old.edicao_id;

  if tg_table_name = 'melhores_desempates' then
    v_vinculo_id := old.categoria_id;
  else
    v_vinculo_id := old.id;
  end if;

  if coalesce(v_historica, false) or exists (
    select 1 from public.melhores_resultados r
    where r.publicado = true
      and (
        (tg_table_name in ('melhores_categorias', 'melhores_desempates')
          and r.categoria_id = v_vinculo_id)
        or (tg_table_name = 'melhores_indicados'
          and r.indicado_id = v_vinculo_id)
      )
  ) then
    if tg_table_name = 'melhores_indicados' and tg_op = 'UPDATE' then
      if (old.guia_comercial_id is not null and new.guia_comercial_id is null
          and (pg_catalog.to_jsonb(new) - 'guia_comercial_id' - 'atualizado_em' - 'atualizado_por') =
              (pg_catalog.to_jsonb(old) - 'guia_comercial_id' - 'atualizado_em' - 'atualizado_por'))
         or (old.turismo_id is not null and new.turismo_id is null
          and (pg_catalog.to_jsonb(new) - 'turismo_id' - 'atualizado_em' - 'atualizado_por') =
              (pg_catalog.to_jsonb(old) - 'turismo_id' - 'atualizado_em' - 'atualizado_por')) then
        return new;
      end if;
    end if;
    raise exception 'Dados vinculados a resultado publicado sao imutaveis.'
      using errcode = '23514';
  end if;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

-- 7. Remove trigger e função temporários de pré-divulgação de 2026
drop trigger if exists melhores_2026_impedir_resultado_antecipado on public.melhores_resultados;
drop function if exists public.melhores_2026_impedir_resultado_antecipado();

notify pgrst, 'reload schema';
