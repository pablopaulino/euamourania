-- Sincroniza guia_comercial.recomendado com a vigência da assinatura Viva.
-- Mantém guia_comercial.recomendado_editorial (Recomendado pelo Eu Amo Urânia) 100% independente.
BEGIN;

CREATE OR REPLACE FUNCTION public.sincronizar_recomendado_viva(p_guia_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_hoje date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF p_guia_id IS NOT NULL THEN
    UPDATE public.guia_comercial g
    SET recomendado = ativo.esperado
    FROM (
      SELECT EXISTS (
        SELECT 1
        FROM public.viva_assinaturas a
        WHERE a.guia_id = p_guia_id
          AND a.status = 'ativa'
          AND a.pagamento_confirmado_em IS NOT NULL
          AND v_hoje BETWEEN a.inicio AND a.validade
      ) AS esperado
    ) AS ativo
    WHERE g.id = p_guia_id
      AND g.recomendado IS DISTINCT FROM ativo.esperado;
    RETURN;
  END IF;

  UPDATE public.guia_comercial g
  SET recomendado = ativo.esperado
  FROM (
    SELECT
      gc.id,
      EXISTS (
        SELECT 1
        FROM public.viva_assinaturas a
        WHERE a.guia_id = gc.id
          AND a.status = 'ativa'
          AND a.pagamento_confirmado_em IS NOT NULL
          AND v_hoje BETWEEN a.inicio AND a.validade
      ) AS esperado
    FROM public.guia_comercial gc
  ) AS ativo
  WHERE g.id = ativo.id
    AND g.recomendado IS DISTINCT FROM ativo.esperado;
END;
$$;

REVOKE ALL ON FUNCTION public.sincronizar_recomendado_viva(uuid) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.sincronizar_recomendado_viva(uuid)
  IS 'Sincroniza guia_comercial.recomendado com assinaturas Viva ativas, pagas e vigentes no fuso de Brasília, sem alterar recomendado_editorial.';

CREATE OR REPLACE FUNCTION public.viva_assinaturas_sync_recomendado_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.sincronizar_recomendado_viva(OLD.guia_id);
    RETURN OLD;
  END IF;

  PERFORM public.sincronizar_recomendado_viva(NEW.guia_id);

  IF TG_OP = 'UPDATE' AND OLD.guia_id IS DISTINCT FROM NEW.guia_id THEN
    PERFORM public.sincronizar_recomendado_viva(OLD.guia_id);
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.viva_assinaturas_sync_recomendado_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS viva_assinaturas_sync_recomendado ON public.viva_assinaturas;
CREATE TRIGGER viva_assinaturas_sync_recomendado
AFTER INSERT OR UPDATE OR DELETE ON public.viva_assinaturas
FOR EACH ROW
EXECUTE FUNCTION public.viva_assinaturas_sync_recomendado_trigger();

CREATE OR REPLACE FUNCTION public.guia_comercial_forcar_recomendado_por_assinatura()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_hoje date := (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  NEW.recomendado := EXISTS (
    SELECT 1
    FROM public.viva_assinaturas a
    WHERE a.guia_id = NEW.id
      AND a.status = 'ativa'
      AND a.pagamento_confirmado_em IS NOT NULL
      AND v_hoje BETWEEN a.inicio AND a.validade
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guia_comercial_forcar_recomendado_por_assinatura() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guia_comercial_forcar_recomendado ON public.guia_comercial;
CREATE TRIGGER guia_comercial_forcar_recomendado
BEFORE INSERT OR UPDATE OF recomendado ON public.guia_comercial
FOR EACH ROW
EXECUTE FUNCTION public.guia_comercial_forcar_recomendado_por_assinatura();

-- Sincronização inicial: ativa recomendado para assinantes vigentes hoje e desativa os demais.
SELECT public.sincronizar_recomendado_viva();

-- Rotina diária (00h05 no horário de Brasília / 03h05 UTC) para expirar vencidas e ativar agendadas.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'cron' AND p.proname = 'schedule'
  ) THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'viva-assinaturas-sync-recomendado') THEN
      PERFORM cron.unschedule('viva-assinaturas-sync-recomendado');
    END IF;
    PERFORM cron.schedule(
      'viva-assinaturas-sync-recomendado',
      '5 3 * * *',
      'SELECT public.sincronizar_recomendado_viva();'
    );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;
