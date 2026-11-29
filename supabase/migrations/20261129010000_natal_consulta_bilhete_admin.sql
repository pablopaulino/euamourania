begin;
-- Read-only lookup for operators checking an externally determined number.
-- This function does not choose a winner or publish a result.
create function public.natal_consultar_bilhete(p_numero text)
returns table(ticket_number text, status text, participant_name text)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.tem_permissao_admin('configuracoes', 'ler') then
    raise exception 'Acesso não autorizado';
  end if;
  if p_numero is null or p_numero !~ '^[0-9]{5}$' then
    raise exception 'Informe um número com cinco dígitos';
  end if;
  return query
    select t.ticket_number, t.status,
           coalesce(nullif(trim(p.display_name), ''), nullif(trim(u.raw_user_meta_data->>'display_name'), ''), nullif(trim(u.raw_user_meta_data->>'full_name'), ''))
      from public.raffle_tickets t
      join auth.users u on u.id = t.user_id
      left join public.profiles p on p.id = t.user_id
     where t.ticket_number = p_numero;
end $$;
revoke all on function public.natal_consultar_bilhete(text) from public, anon;
grant execute on function public.natal_consultar_bilhete(text) to authenticated;
-- A result is drawn once per prize and saved as a draft. It is never published here.
create function public.natal_sortear_premio(p_prize_id uuid)
returns table(result_id uuid, ticket_number text, winner_name text)
language plpgsql security definer set search_path = '' as $$
declare
  p public.natal_premiado_prizes%rowtype;
  selected_ticket public.raffle_tickets%rowtype;
  selected_name text;
  result_uuid uuid;
begin
  if auth.uid() is null or not public.tem_permissao_admin('configuracoes', 'editar') then
    raise exception 'Acesso não autorizado';
  end if;
  -- Serialize draws for this edition so simultaneous prizes observe prior results.
  perform pg_advisory_xact_lock(hashtextextended('natal-premiado:2026:apuracao', 0));
  select * into p from public.natal_premiado_prizes where id = p_prize_id for update;
  if not found or p.year <> 2026 or not p.published then
    raise exception 'Escolha um prêmio publicado da edição 2026';
  end if;
  if now() < timestamptz '2026-12-22 20:00:00-03' then
    raise exception 'A apuração estará disponível em 22 de dezembro de 2026 às 20h, horário de Brasília';
  end if;
  if exists(select 1 from public.natal_premiado_results where prize_id = p.id) then
    raise exception 'Este prêmio já possui um resultado registrado';
  end if;
  -- Draw afresh for each prize. A person with four recorded wins is excluded
  -- from further draws, even when they hold multiple active tickets.
  select t.* into selected_ticket from public.raffle_tickets t
    where t.status = 'active'
      and (
        select count(*) from public.natal_premiado_results r
        join public.natal_premiado_prizes rp on rp.id = r.prize_id
        join public.raffle_tickets rt on rt.ticket_number = r.ticket_number
        where rp.year = 2026 and rt.user_id = t.user_id
      ) < 4
    order by random() limit 1;
  if not found then raise exception 'Não há participantes elegíveis: é necessário outro participante com bilhete ativo'; end if;
  select coalesce(nullif(trim(profile.display_name), ''), nullif(trim(u.raw_user_meta_data->>'display_name'), ''), nullif(trim(u.raw_user_meta_data->>'full_name'), ''))
    into selected_name from auth.users u left join public.profiles profile on profile.id = u.id
    where u.id = selected_ticket.user_id;
  if selected_name is null or selected_name = '' then
    raise exception 'O participante selecionado não possui nome de exibição; entre em contato com o suporte';
  end if;
  insert into public.natal_premiado_results(prize_id, ticket_number, winner_name, published)
    values(p.id, selected_ticket.ticket_number, selected_name, false)
    returning id into result_uuid;
  return query select result_uuid, selected_ticket.ticket_number, selected_name;
end $$;
revoke all on function public.natal_sortear_premio(uuid) from public, anon;
grant execute on function public.natal_sortear_premio(uuid) to authenticated;
commit;
