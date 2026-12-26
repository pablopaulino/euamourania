-- Eu Amo Urânia — Separação de bilhetes por edição anual no Natal Premiado (2026, 2027+)
-- IMPORTANTE: Revisar antes de aplicar no banco de produção.
-- Preserva 100% dos 156 bilhetes existentes na edição 2026 e permite reutilizar #00001..#99999 em anos futuros.
begin;

-- 1. Adiciona coluna edition_year com backfill automático para 2026
alter table public.raffle_tickets
  add column if not exists edition_year integer not null default 2026
  constraint raffle_tickets_edition_year_check check (edition_year between 2026 and 2100);

-- 2. Substitui eventual unicidade global de ticket_number por unicidade anual (edition_year, ticket_number)
do $$
declare
  rec record;
begin
  for rec in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'raffle_tickets'
      and c.contype = 'u'
      and pg_get_constraintdef(c.oid) ~* '\(ticket_number\)'
  loop
    execute format('alter table public.raffle_tickets drop constraint if exists %I', rec.conname);
  end loop;
end $$;

drop index if exists public.raffle_tickets_ticket_number_key;
drop index if exists public.raffle_tickets_ticket_number_idx;

create unique index if not exists raffle_tickets_edition_ticket_number_uidx
  on public.raffle_tickets (edition_year, ticket_number);

create index if not exists raffle_tickets_edition_status_id_idx
  on public.raffle_tickets (edition_year, status, id desc);

-- 3. Atualiza consulta administrativa de bilhete individual com filtro por ano
drop function if exists public.natal_consultar_bilhete(text);
create or replace function public.natal_consultar_bilhete(
  p_numero text,
  p_ano integer default 2026
)
returns table (
  ticket_number text,
  edition_year integer,
  status text,
  participant_name text
)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not (
    public.tem_permissao_admin('servicos_viva', 'ler')
    or public.tem_permissao_admin('configuracoes', 'ler')
  ) then
    raise exception 'Acesso não autorizado';
  end if;
  if p_numero is null or p_numero !~ '^[0-9]{5}$' then
    raise exception 'Informe um número com cinco dígitos';
  end if;
  return query
    select t.ticket_number, t.edition_year, t.status,
           coalesce(
             nullif(trim(p.display_name), ''),
             nullif(trim(u.raw_user_meta_data->>'display_name'), ''),
             nullif(trim(u.raw_user_meta_data->>'full_name'), '')
           )
      from public.raffle_tickets t
      join auth.users u on u.id = t.user_id
      left join public.profiles p on p.id = t.user_id
     where t.ticket_number = p_numero
       and (p_ano is null or t.edition_year = p_ano);
end $function$;

-- 4. Atualiza listagem administrativa paginada de bilhetes por edição anual
drop function if exists public.natal_listar_bilhetes_admin(text, integer);
create or replace function public.natal_listar_bilhetes_admin(
  p_busca text default ''::text,
  p_pagina integer default 0,
  p_ano integer default null
)
returns table (
  ticket_number text,
  edition_year integer,
  status text,
  source text,
  created_at timestamptz,
  participant_name text,
  referred_name text,
  total bigint
)
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not (
    public.tem_permissao_admin('servicos_viva', 'ler')
    or public.tem_permissao_admin('configuracoes', 'ler')
  ) then
    raise exception 'Acesso não autorizado';
  end if;
  if p_pagina is null or p_pagina < 0 or p_pagina > 2000 then
    raise exception 'Página inválida';
  end if;
  if length(coalesce(p_busca, '')) > 100 then
    raise exception 'Busca muito longa';
  end if;
  return query
    select t.ticket_number, t.edition_year, t.status, t.source, t.created_at,
      coalesce(nullif(trim(p.display_name), ''), nullif(trim(u.raw_user_meta_data->>'display_name'), ''), nullif(trim(u.raw_user_meta_data->>'full_name'), '')),
      coalesce(nullif(trim(rp.display_name), ''), nullif(trim(ru.raw_user_meta_data->>'display_name'), ''), nullif(trim(ru.raw_user_meta_data->>'full_name'), '')),
      count(*) over()
    from public.raffle_tickets t
    join auth.users u on u.id = t.user_id
    left join public.profiles p on p.id = t.user_id
    left join auth.users ru on ru.id = t.referred_user_id
    left join public.profiles rp on rp.id = t.referred_user_id
    where (p_ano is null or t.edition_year = p_ano)
      and (
        coalesce(trim(p_busca), '') = ''
        or position(lower(trim(p_busca)) in lower(t.ticket_number)) > 0
        or position(lower(trim(p_busca)) in lower(coalesce(p.display_name, u.raw_user_meta_data->>'display_name', u.raw_user_meta_data->>'full_name', ''))) > 0
      )
    order by t.id desc
    limit 50 offset p_pagina * 50;
end $function$;

-- 5. Atualiza sorteio oficial para usar dinamicamente p.year (2026, 2027+) e isolar bilhetes/ganhadores da edição
create or replace function public.natal_sortear_premio(p_prize_id uuid)
returns table (
  result_id uuid,
  ticket_number text,
  winner_name text
)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  p public.natal_premiado_prizes%rowtype;
  selected_ticket public.raffle_tickets%rowtype;
  selected_name text;
  result_uuid uuid;
begin
  if auth.uid() is null or not (
    public.tem_permissao_admin('servicos_viva', 'editar')
    or public.tem_permissao_admin('configuracoes', 'editar')
  ) then
    raise exception 'Acesso não autorizado';
  end if;

  select * into p from public.natal_premiado_prizes where id = p_prize_id for update;
  if not found or not p.published then
    raise exception 'Escolha um prêmio publicado válido para apurar';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('natal-premiado:' || p.year::text || ':apuracao', 0));

  if p.year = 2026 and now() < timestamptz '2026-12-22 20:00:00-03' then
    raise exception 'A apuração estará disponível em 22 de dezembro de 2026 às 20h, horário de Brasília';
  end if;

  if exists (select 1 from public.natal_premiado_results where prize_id = p.id) then
    raise exception 'Este prêmio já possui um resultado registrado';
  end if;

  select t.* into selected_ticket
    from public.raffle_tickets t
   where t.status = 'active'
     and t.edition_year = p.year
     and not exists (
       select 1 from public.natal_premiado_results r
       join public.natal_premiado_prizes rp on rp.id = r.prize_id
       where rp.year = p.year and r.ticket_number = t.ticket_number
     )
     and not exists (
       select 1 from public.natal_premiado_results r
       join public.natal_premiado_prizes rp on rp.id = r.prize_id
       join public.raffle_tickets rt on rt.ticket_number = r.ticket_number and rt.edition_year = p.year
       where rp.year = p.year and rt.user_id = t.user_id
     )
   order by random()
   limit 1;

  if not found then
    raise exception 'Não há participantes elegíveis com bilhete ativo na edição %', p.year;
  end if;

  select coalesce(
           nullif(trim(profile.display_name), ''),
           nullif(trim(u.raw_user_meta_data->>'display_name'), ''),
           nullif(trim(u.raw_user_meta_data->>'full_name'), '')
         )
    into selected_name
    from auth.users u
    left join public.profiles profile on profile.id = u.id
   where u.id = selected_ticket.user_id;

  if selected_name is null or selected_name = '' then
    raise exception 'O participante selecionado não possui nome de exibição; entre em contato com o suporte';
  end if;

  insert into public.natal_premiado_results (prize_id, ticket_number, winner_name, published)
    values (p.id, selected_ticket.ticket_number, selected_name, false)
    returning id into result_uuid;

  return query select result_uuid, selected_ticket.ticket_number, selected_name;
end $function$;

-- 6. Atualiza trigger de validação de bilhete publicado para respeitar p.year (2026, 2027+)
create or replace function public.natal_validar_bilhete_publicado()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.published then
    perform 1
      from public.raffle_tickets t
      join public.natal_premiado_prizes p on p.id = new.prize_id
     where t.edition_year = p.year
       and t.ticket_number = new.ticket_number
       and t.status = 'active'
     for share of t, p;
    if not found then
      raise exception 'O número informado não é um bilhete ativo desta edição.';
    end if;
  end if;
  return new;
end $function$;

-- 7. Atualiza emissor interno de bilhetes aleatórios para usar ON CONFLICT (edition_year, ticket_number)
drop function if exists public.raffle_issue_random_ticket(uuid, text, text, uuid);
create or replace function public.raffle_issue_random_ticket(
  p_user uuid,
  p_source text,
  p_status text,
  p_referred_user uuid default null,
  p_edition_year integer default greatest(2026, extract(year from timezone('America/Sao_Paulo', now()))::integer)
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  candidate text;
  inserted_id bigint;
  attempt integer;
  start_number integer;
begin
  for attempt in 1..128 loop
    candidate := lpad((1 + floor(random() * 99999)::integer)::text, 5, '0');
    insert into public.raffle_tickets(user_id, edition_year, ticket_number, source, referred_user_id, status)
      values (p_user, p_edition_year, candidate, p_source, p_referred_user, p_status)
      on conflict (edition_year, ticket_number) do nothing
      returning id into inserted_id;
    if inserted_id is not null then return true; end if;
  end loop;

  start_number := 1 + floor(random() * 99999)::integer;
  for candidate in
    select lpad((((start_number - 1 + n) % 99999) + 1)::text, 5, '0')
    from generate_series(0, 99998) n
    where not exists (
      select 1 from public.raffle_tickets t
      where t.edition_year = p_edition_year
        and t.ticket_number = lpad((((start_number - 1 + n) % 99999) + 1)::text, 5, '0')
    )
  loop
    insert into public.raffle_tickets(user_id, edition_year, ticket_number, source, referred_user_id, status)
      values (p_user, p_edition_year, candidate, p_source, p_referred_user, p_status)
      on conflict (edition_year, ticket_number) do nothing
      returning id into inserted_id;
    if inserted_id is not null then return true; end if;
  end loop;
  return false;
end $function$;

revoke all on function public.natal_consultar_bilhete(text, integer) from public, anon;
revoke all on function public.natal_listar_bilhetes_admin(text, integer, integer) from public, anon;
revoke all on function public.natal_sortear_premio(uuid) from public, anon;
revoke all on function public.natal_validar_bilhete_publicado() from public, anon, authenticated;
revoke all on function public.raffle_issue_random_ticket(uuid, text, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.natal_consultar_bilhete(text, integer) to authenticated;
grant execute on function public.natal_listar_bilhetes_admin(text, integer, integer) to authenticated;
grant execute on function public.natal_sortear_premio(uuid) to authenticated;

commit;
