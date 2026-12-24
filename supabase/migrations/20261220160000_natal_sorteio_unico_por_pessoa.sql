begin;
-- Atualiza a apuração do Natal Premiado 2026:
-- 1) Limite de 1 prêmio por pessoa na edição 2026.
-- 2) Impede explicitamente que o mesmo bilhete seja contemplado mais de uma vez.
create or replace function public.natal_sortear_premio(p_prize_id uuid)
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
  -- Each person can win at most 1 prize in 2026, and the same ticket number
  -- can never be drawn twice.
  select t.* into selected_ticket from public.raffle_tickets t
    where t.status = 'active'
      and not exists (
        select 1 from public.natal_premiado_results r
        join public.natal_premiado_prizes rp on rp.id = r.prize_id
        where rp.year = 2026 and r.ticket_number = t.ticket_number
      )
      and not exists (
        select 1 from public.natal_premiado_results r
        join public.natal_premiado_prizes rp on rp.id = r.prize_id
        join public.raffle_tickets rt on rt.ticket_number = r.ticket_number
        where rp.year = 2026 and rt.user_id = t.user_id
      )
    order by random() limit 1;
  if not found then
    raise exception 'Não há participantes elegíveis: é necessário outro participante com bilhete ativo';
  end if;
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
