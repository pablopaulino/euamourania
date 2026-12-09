-- Run after 20261209120000_viva_assinatura_sincroniza_recomendado.sql.
-- Changes are transactional and always rolled back.
BEGIN;
DO $$
DECLARE
  v_id uuid;
  v_rec boolean;
  v_ed boolean;
  v_today date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  SELECT id INTO v_id FROM public.guia_comercial WHERE status = 'publicado' LIMIT 1;
  IF v_id IS NULL THEN RAISE EXCEPTION 'A published guide fixture is required'; END IF;

  -- Preserva recomendado_editorial ao longo de todas as transições de assinatura.
  UPDATE public.guia_comercial SET recomendado_editorial = true WHERE id = v_id;

  DELETE FROM public.viva_assinaturas WHERE guia_id = v_id;
  SELECT recomendado, recomendado_editorial INTO v_rec, v_ed FROM public.guia_comercial WHERE id = v_id;
  IF v_rec THEN RAISE EXCEPTION 'Sem assinatura deve manter recomendado = false'; END IF;
  IF NOT v_ed THEN RAISE EXCEPTION 'recomendado_editorial não pode ser alterado pela assinatura'; END IF;

  -- Tentativa manual de marcar recomendado sem assinatura deve ser bloqueada pelo trigger.
  UPDATE public.guia_comercial SET recomendado = true WHERE id = v_id;
  SELECT recomendado INTO v_rec FROM public.guia_comercial WHERE id = v_id;
  IF v_rec THEN RAISE EXCEPTION 'Alteração manual de recomendado sem assinatura deve permanecer false'; END IF;

  -- Assinatura ativa, paga e vigente ativa recomendado.
  INSERT INTO public.viva_assinaturas(guia_id, periodo, status, inicio, validade, pagamento_confirmado_em)
    VALUES (v_id, 'mensal', 'ativa', v_today, v_today, CURRENT_TIMESTAMP);
  SELECT recomendado, recomendado_editorial INTO v_rec, v_ed FROM public.guia_comercial WHERE id = v_id;
  IF NOT v_rec THEN RAISE EXCEPTION 'Assinatura ativa e paga deve marcar recomendado = true'; END IF;
  IF NOT v_ed THEN RAISE EXCEPTION 'recomendado_editorial deve permanecer preservado'; END IF;

  -- Pausada desativa recomendado.
  UPDATE public.viva_assinaturas SET status = 'pausada' WHERE guia_id = v_id;
  SELECT recomendado INTO v_rec FROM public.guia_comercial WHERE id = v_id;
  IF v_rec THEN RAISE EXCEPTION 'Assinatura pausada deve voltar recomendado para false'; END IF;

  -- Reativar volta para true.
  UPDATE public.viva_assinaturas SET status = 'ativa', pagamento_confirmado_em = CURRENT_TIMESTAMP WHERE guia_id = v_id;
  SELECT recomendado INTO v_rec FROM public.guia_comercial WHERE id = v_id;
  IF NOT v_rec THEN RAISE EXCEPTION 'Reativar assinatura deve marcar recomendado = true'; END IF;

  -- Cancelada desativa recomendado.
  UPDATE public.viva_assinaturas SET status = 'cancelada' WHERE guia_id = v_id;
  SELECT recomendado INTO v_rec FROM public.guia_comercial WHERE id = v_id;
  IF v_rec THEN RAISE EXCEPTION 'Assinatura cancelada deve voltar recomendado para false'; END IF;

  -- Vencida desativa recomendado.
  UPDATE public.viva_assinaturas
    SET status = 'ativa', pagamento_confirmado_em = CURRENT_TIMESTAMP, inicio = v_today - 30, validade = v_today - 1
    WHERE guia_id = v_id;
  SELECT recomendado INTO v_rec FROM public.guia_comercial WHERE id = v_id;
  IF v_rec THEN RAISE EXCEPTION 'Assinatura vencida deve voltar recomendado para false'; END IF;

  -- Futura (agendada) mantém false até iniciar.
  UPDATE public.viva_assinaturas
    SET status = 'ativa', pagamento_confirmado_em = CURRENT_TIMESTAMP, inicio = v_today + 1, validade = v_today + 30
    WHERE guia_id = v_id;
  SELECT recomendado INTO v_rec FROM public.guia_comercial WHERE id = v_id;
  IF v_rec THEN RAISE EXCEPTION 'Assinatura futura deve manter recomendado = false até a data de início'; END IF;

  -- Pendente sem pagamento mantém false.
  UPDATE public.viva_assinaturas
    SET status = 'pendente', pagamento_confirmado_em = NULL, inicio = v_today, validade = v_today + 30
    WHERE guia_id = v_id;
  SELECT recomendado INTO v_rec FROM public.guia_comercial WHERE id = v_id;
  IF v_rec THEN RAISE EXCEPTION 'Assinatura pendente deve manter recomendado = false'; END IF;

  -- Conferência final de recomendado_editorial intacto.
  SELECT recomendado_editorial INTO v_ed FROM public.guia_comercial WHERE id = v_id;
  IF NOT v_ed THEN RAISE EXCEPTION 'recomendado_editorial não pode ser perdido'; END IF;
END $$;
ROLLBACK;
