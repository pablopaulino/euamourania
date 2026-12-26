-- Eu Amo Urânia — Alinhamento completo de RBAC (Frontend admin/auth.js <-> Supabase)
-- IMPORTANTE: Revisar antes de aplicar no banco de produção.
begin;

-- 1. Sincroniza a matriz de permissões por função 1:1 com admin/auth.js
delete from public.admin_permissoes_funcao;

insert into public.admin_permissoes_funcao (funcao, modulo, acao) values
  -- Super Admin
  ('super_admin', '*', '*'),

  -- Administrador (operação completa de conteúdo, comercial, comunicação e serviços do app Viva Urânia; configurações globais e usuários permanecem com Super Admin)
  ('administrador', 'dashboard', 'acessar'),
  ('administrador', 'insights', 'acessar'), ('administrador', 'insights', 'ler'),
  ('administrador', 'noticias', 'acessar'), ('administrador', 'noticias', 'ler'), ('administrador', 'noticias', 'criar'), ('administrador', 'noticias', 'editar'), ('administrador', 'noticias', 'excluir'), ('administrador', 'noticias', 'publicar'),
  ('administrador', 'categorias', 'acessar'), ('administrador', 'categorias', 'ler'), ('administrador', 'categorias', 'criar'), ('administrador', 'categorias', 'editar'), ('administrador', 'categorias', 'excluir'),
  ('administrador', 'guia_comercial', 'acessar'), ('administrador', 'guia_comercial', 'ler'), ('administrador', 'guia_comercial', 'criar'), ('administrador', 'guia_comercial', 'editar'), ('administrador', 'guia_comercial', 'excluir'),
  ('administrador', 'turismo', 'acessar'), ('administrador', 'turismo', 'ler'), ('administrador', 'turismo', 'criar'), ('administrador', 'turismo', 'editar'), ('administrador', 'turismo', 'excluir'),
  ('administrador', 'eventos', 'acessar'), ('administrador', 'eventos', 'ler'), ('administrador', 'eventos', 'criar'), ('administrador', 'eventos', 'editar'), ('administrador', 'eventos', 'excluir'),
  ('administrador', 'servicos_viva', 'acessar'), ('administrador', 'servicos_viva', 'ler'), ('administrador', 'servicos_viva', 'criar'), ('administrador', 'servicos_viva', 'editar'), ('administrador', 'servicos_viva', 'excluir'),
  ('administrador', 'achados_perdidos', 'acessar'), ('administrador', 'achados_perdidos', 'ler'), ('administrador', 'achados_perdidos', 'moderar'),
  ('administrador', 'colaboradores', 'acessar'), ('administrador', 'colaboradores', 'ler'), ('administrador', 'colaboradores', 'criar'), ('administrador', 'colaboradores', 'editar'),
  ('administrador', 'submissoes', 'acessar'), ('administrador', 'submissoes', 'ler'), ('administrador', 'submissoes', 'editar'),
  ('administrador', 'publicidade', 'acessar'), ('administrador', 'publicidade', 'ler'), ('administrador', 'publicidade', 'criar'), ('administrador', 'publicidade', 'editar'), ('administrador', 'publicidade', 'excluir'),
  ('administrador', 'comunicacao', 'acessar'), ('administrador', 'comunicacao', 'ler'), ('administrador', 'comunicacao', 'criar'), ('administrador', 'comunicacao', 'editar'), ('administrador', 'comunicacao', 'excluir'), ('administrador', 'comunicacao', 'enviar'),
  ('administrador', 'assinantes', 'gerenciar'),
  ('administrador', 'notificacoes', 'acessar'), ('administrador', 'notificacoes', 'ler'), ('administrador', 'notificacoes', 'criar'), ('administrador', 'notificacoes', 'enviar'), ('administrador', 'notificacoes', 'excluir'),
  ('administrador', 'melhores', 'acessar'), ('administrador', 'melhores', 'ler'), ('administrador', 'melhores', 'criar'), ('administrador', 'melhores', 'editar'), ('administrador', 'melhores', 'excluir'), ('administrador', 'melhores', 'importar_app'), ('administrador', 'melhores', 'publicar_app'),
  ('administrador', 'links', 'acessar'), ('administrador', 'links', 'ler'), ('administrador', 'links', 'criar'), ('administrador', 'links', 'editar'), ('administrador', 'links', 'excluir'),

  -- Editor
  ('editor', 'dashboard', 'acessar'),
  ('editor', 'noticias', 'acessar'), ('editor', 'noticias', 'ler'), ('editor', 'noticias', 'criar'), ('editor', 'noticias', 'editar'), ('editor', 'noticias', 'publicar'),
  ('editor', 'categorias', 'acessar'), ('editor', 'categorias', 'ler'), ('editor', 'categorias', 'criar'), ('editor', 'categorias', 'editar'),
  ('editor', 'melhores', 'acessar'), ('editor', 'melhores', 'ler'),

  -- Redator
  ('redator', 'dashboard', 'acessar'),
  ('redator', 'noticias', 'acessar'), ('redator', 'noticias', 'ler'), ('redator', 'noticias', 'criar'), ('redator', 'noticias', 'editar'),

  -- Comercial
  ('comercial', 'dashboard', 'acessar'),
  ('comercial', 'guia_comercial', 'acessar'), ('comercial', 'guia_comercial', 'ler'), ('comercial', 'guia_comercial', 'criar'), ('comercial', 'guia_comercial', 'editar'),
  ('comercial', 'submissoes', 'acessar'), ('comercial', 'submissoes', 'ler'), ('comercial', 'submissoes', 'editar'),
  ('comercial', 'publicidade', 'acessar'), ('comercial', 'publicidade', 'ler'), ('comercial', 'publicidade', 'criar'), ('comercial', 'publicidade', 'editar'),
  ('comercial', 'melhores', 'acessar'), ('comercial', 'melhores', 'ler'),

  -- Comunicação
  ('comunicacao', 'dashboard', 'acessar'),
  ('comunicacao', 'comunicacao', 'acessar'), ('comunicacao', 'comunicacao', 'ler'), ('comunicacao', 'comunicacao', 'criar'), ('comunicacao', 'comunicacao', 'editar'), ('comunicacao', 'comunicacao', 'excluir'), ('comunicacao', 'comunicacao', 'enviar'),
  ('comunicacao', 'assinantes', 'gerenciar'),
  ('comunicacao', 'notificacoes', 'acessar'), ('comunicacao', 'notificacoes', 'ler'), ('comunicacao', 'notificacoes', 'criar'), ('comunicacao', 'notificacoes', 'enviar'), ('comunicacao', 'notificacoes', 'excluir'),
  ('comunicacao', 'links', 'acessar'), ('comunicacao', 'links', 'ler'), ('comunicacao', 'links', 'criar'), ('comunicacao', 'links', 'editar'), ('comunicacao', 'links', 'excluir'),

  -- Visualizador (leitura em todos os módulos operacionais, sem edição/exclusão)
  ('visualizador', 'dashboard', 'acessar'),
  ('visualizador', 'insights', 'acessar'), ('visualizador', 'insights', 'ler'),
  ('visualizador', 'noticias', 'acessar'), ('visualizador', 'noticias', 'ler'),
  ('visualizador', 'categorias', 'acessar'), ('visualizador', 'categorias', 'ler'),
  ('visualizador', 'guia_comercial', 'acessar'), ('visualizador', 'guia_comercial', 'ler'),
  ('visualizador', 'turismo', 'acessar'), ('visualizador', 'turismo', 'ler'),
  ('visualizador', 'eventos', 'acessar'), ('visualizador', 'eventos', 'ler'),
  ('visualizador', 'servicos_viva', 'acessar'), ('visualizador', 'servicos_viva', 'ler'),
  ('visualizador', 'achados_perdidos', 'acessar'), ('visualizador', 'achados_perdidos', 'ler'),
  ('visualizador', 'publicidade', 'acessar'), ('visualizador', 'publicidade', 'ler'),
  ('visualizador', 'comunicacao', 'acessar'), ('visualizador', 'comunicacao', 'ler'),
  ('visualizador', 'notificacoes', 'acessar'), ('visualizador', 'notificacoes', 'ler'),
  ('visualizador', 'melhores', 'acessar'), ('visualizador', 'melhores', 'ler'),
  ('visualizador', 'links', 'acessar'), ('visualizador', 'links', 'ler');

-- 2. Alinha policies dos módulos de Serviços Urbanos / Viva Urânia com servicos_viva (mantendo compatibilidade com configuracoes)
drop policy if exists "useful_contact_categories_admin_select" on public.useful_contact_categories;
create policy "useful_contact_categories_admin_select" on public.useful_contact_categories
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));

drop policy if exists "useful_contact_categories_admin_insert" on public.useful_contact_categories;
create policy "useful_contact_categories_admin_insert" on public.useful_contact_categories
  for insert to authenticated
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "useful_contact_categories_admin_update" on public.useful_contact_categories;
create policy "useful_contact_categories_admin_update" on public.useful_contact_categories
  for update to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "useful_contact_categories_admin_delete" on public.useful_contact_categories;
create policy "useful_contact_categories_admin_delete" on public.useful_contact_categories
  for delete to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'excluir') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "useful_contacts_admin_select" on public.useful_contacts;
create policy "useful_contacts_admin_select" on public.useful_contacts
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));

drop policy if exists "useful_contacts_admin_insert" on public.useful_contacts;
create policy "useful_contacts_admin_insert" on public.useful_contacts
  for insert to authenticated
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "useful_contacts_admin_update" on public.useful_contacts;
create policy "useful_contacts_admin_update" on public.useful_contacts
  for update to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "useful_contacts_admin_delete" on public.useful_contacts;
create policy "useful_contacts_admin_delete" on public.useful_contacts
  for delete to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'excluir') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "useful_contact_reports_admin_select" on public.useful_contact_reports;
create policy "useful_contact_reports_admin_select" on public.useful_contact_reports
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));

drop policy if exists "useful_contact_reports_admin_update" on public.useful_contact_reports;
create policy "useful_contact_reports_admin_update" on public.useful_contact_reports
  for update to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "motoristas_admin_select" on public.motoristas;
create policy "motoristas_admin_select" on public.motoristas
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));

drop policy if exists "motoristas_admin_insert" on public.motoristas;
create policy "motoristas_admin_insert" on public.motoristas
  for insert to authenticated
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "motoristas_admin_update" on public.motoristas;
create policy "motoristas_admin_update" on public.motoristas
  for update to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "motoristas_admin_delete" on public.motoristas;
create policy "motoristas_admin_delete" on public.motoristas
  for delete to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'excluir') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "iniciativas_admin_all" on public.iniciativas_comunitarias;
create policy "iniciativas_admin_select" on public.iniciativas_comunitarias
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));
create policy "iniciativas_admin_write" on public.iniciativas_comunitarias
  for all to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "iniciativas_ajuda_admin_all" on public.iniciativas_formas_ajuda;
create policy "iniciativas_ajuda_admin_select" on public.iniciativas_formas_ajuda
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));
create policy "iniciativas_ajuda_admin_write" on public.iniciativas_formas_ajuda
  for all to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "home_sugestoes_momento_admin_all" on public.home_sugestoes_momento;
create policy "home_sugestoes_momento_admin_select" on public.home_sugestoes_momento
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));
create policy "home_sugestoes_momento_admin_write" on public.home_sugestoes_momento
  for all to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "natal_prizes_admin_select" on public.natal_premiado_prizes;
create policy "natal_prizes_admin_select" on public.natal_premiado_prizes
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));

drop policy if exists "natal_prizes_admin_insert" on public.natal_premiado_prizes;
create policy "natal_prizes_admin_insert" on public.natal_premiado_prizes
  for insert to authenticated
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "natal_prizes_admin_update" on public.natal_premiado_prizes;
create policy "natal_prizes_admin_update" on public.natal_premiado_prizes
  for update to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'))
  with check (public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "natal_prizes_admin_delete" on public.natal_premiado_prizes;
create policy "natal_prizes_admin_delete" on public.natal_premiado_prizes
  for delete to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'excluir') or public.tem_permissao_admin('configuracoes', 'editar'));

drop policy if exists "natal_supporters_admin_select" on public.natal_premiado_supporters;
create policy "natal_supporters_admin_select" on public.natal_premiado_supporters
  for select to authenticated
  using (public.tem_permissao_admin('servicos_viva', 'ler') or public.tem_permissao_admin('configuracoes', 'ler'));

drop policy if exists "natal_supporters_admin_insert" on public.natal_premiado_supporters;
create policy "natal_supporters_admin_insert" on public.natal_premiado_supporters
  for insert to authenticated
  with check (public.tem_permissao_admin('servicos_viva', 'criar') or public.tem_permissao_admin('servicos_viva', 'editar') or public.tem_permissao_admin('configuracoes', 'editar'));

-- 3. Alinha colaboradores_voluntarios e newsletter_assinantes com tem_permissao_admin e permissoes_extra
drop policy if exists "colaboradores_admin_select" on public.colaboradores_voluntarios;
create policy "colaboradores_admin_select" on public.colaboradores_voluntarios
  for select to authenticated
  using (public.tem_permissao_admin('colaboradores', 'ler'));

drop policy if exists "colaboradores_admin_insert" on public.colaboradores_voluntarios;
create policy "colaboradores_admin_insert" on public.colaboradores_voluntarios
  for insert to authenticated
  with check (public.tem_permissao_admin('colaboradores', 'criar'));

drop policy if exists "colaboradores_admin_update" on public.colaboradores_voluntarios;
create policy "colaboradores_admin_update" on public.colaboradores_voluntarios
  for update to authenticated
  using (public.tem_permissao_admin('colaboradores', 'editar'))
  with check (public.tem_permissao_admin('colaboradores', 'editar'));

drop policy if exists "rbac_assinantes_write" on public.newsletter_assinantes;
create policy "rbac_assinantes_write" on public.newsletter_assinantes
  for all to authenticated
  using (public.funcao_admin_atual() in ('super_admin', 'administrador') or public.tem_permissao_admin('assinantes', 'gerenciar'))
  with check (public.funcao_admin_atual() in ('super_admin', 'administrador') or public.tem_permissao_admin('assinantes', 'gerenciar'));

drop policy if exists "admin_gerencia_notificacoes" on public.app_notificacoes;
create policy "admin_le_notificacoes" on public.app_notificacoes
  for select to authenticated
  using (public.tem_permissao_admin('notificacoes', 'ler'));
create policy "admin_cria_notificacoes" on public.app_notificacoes
  for insert to authenticated
  with check (public.tem_permissao_admin('notificacoes', 'criar'));
create policy "admin_edita_notificacoes" on public.app_notificacoes
  for update to authenticated
  using (public.tem_permissao_admin('notificacoes', 'criar') or public.tem_permissao_admin('notificacoes', 'enviar'))
  with check (public.tem_permissao_admin('notificacoes', 'criar') or public.tem_permissao_admin('notificacoes', 'enviar'));
create policy "admin_exclui_notificacoes" on public.app_notificacoes
  for delete to authenticated
  using (public.tem_permissao_admin('notificacoes', 'excluir'));

commit;
