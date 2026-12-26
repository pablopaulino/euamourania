-- Viva Urânia: RPC pública somente-leitura para Vitrine de Catálogos (OPCIONAL / DESATIVADA POR PADRÃO).
-- IMPORTANTE: NÃO executar remotamente sem revisão e autorização explícita.
-- Mesmo após instalada, a vitrine permanece DESLIGADA até que a chave 'catalogos_vitrine_publica' = 'true'
-- seja ativada em public.configuracoes_site. As tabelas base continuam privadas (revoke all from anon).
begin;

create or replace function public.obter_vitrine_catalogos_empresa(p_empresa_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'version', 1,
        'catalog', jsonb_build_object(
          'key', c.key,
          'name', c.name,
          'description', c.description,
          'status', c.status,
          'currency', c.currency,
          'order', c."order",
          'categories', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'key', cat.key,
                'name', cat.name,
                'order', cat."order",
                'active', cat.active,
                'products', coalesce((
                  select jsonb_agg(
                    jsonb_build_object(
                      'key', p.key,
                      'name', p.name,
                      'description', p.description,
                      'status', p.status,
                      'availability', p.availability,
                      'price_mode', p.price_mode,
                      'price_cents', p.price_cents,
                      'promo_price_cents', p.promo_price_cents,
                      'order', p."order",
                      'accepts_notes', p.accepts_notes,
                      'images', coalesce((
                        select jsonb_agg(jsonb_build_object('url', im.url, 'alt', im.alt) order by im."order")
                        from public.catalogo_produto_imagens im
                        where im.produto_id = p.id
                      ), '[]'::jsonb),
                      'variants', coalesce((
                        select jsonb_agg(
                          jsonb_build_object(
                            'key', v.key,
                            'name', v.name,
                            'order', v."order",
                            'attributes', v.attributes,
                            'price_cents', v.price_cents,
                            'promo_price_cents', v.promo_price_cents,
                            'available', v.available
                          )
                          order by v."order", v.key
                        )
                        from public.catalogo_variantes v
                        where v.produto_id = p.id and v.available = true
                      ), '[]'::jsonb),
                      'option_groups', coalesce((
                        select jsonb_agg(
                          jsonb_build_object(
                            'key', g.key,
                            'name', g.name,
                            'order', g."order",
                            'min', g.min,
                            'max', g.max,
                            'selection', g.selection,
                            'options', coalesce((
                              select jsonb_agg(
                                jsonb_build_object(
                                  'key', o.key,
                                  'name', o.name,
                                  'order', o."order",
                                  'price_cents', o.price_cents,
                                  'available', o.available,
                                  'quantity', o.quantity
                                )
                                order by o."order", o.key
                              )
                              from public.catalogo_opcoes o
                              where o.grupo_id = g.id and o.available = true
                            ), '[]'::jsonb)
                          )
                          order by g."order", g.key
                        )
                        from public.catalogo_grupos_opcoes g
                        where g.produto_id = p.id
                      ), '[]'::jsonb)
                    )
                    order by p."order", p.key
                  )
                  from public.catalogo_produtos p
                  where p.categoria_id = cat.id and p.status = 'ativo'
                ), '[]'::jsonb)
              )
              order by cat."order", cat.key
            )
            from public.catalogo_categorias cat
            where cat.catalogo_id = c.id and cat.active = true
          ), '[]'::jsonb)
        )
      )
      order by c."order", c.name
    ),
    '[]'::jsonb
  )
  from public.catalogos c
  join public.guia_comercial g on g.id = c.empresa_id
  where c.empresa_id = p_empresa_id
    and c.status = 'ativo'
    and g.status = 'publicado'
    and exists (
      select 1
      from public.configuracoes_site cfg
      where cfg.chave = 'catalogos_vitrine_publica'
        and lower(btrim(cfg.valor)) = 'true'
    );
$$;

revoke all on function public.obter_vitrine_catalogos_empresa(uuid) from public;
grant execute on function public.obter_vitrine_catalogos_empresa(uuid) to anon, authenticated;

commit;
