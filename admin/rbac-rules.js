export const permissoesPorFuncao = {
  super_admin: ["*:*"],
  administrador: [
    "dashboard:acessar", "insights:acessar", "insights:ler",
    "noticias:acessar", "noticias:ler", "noticias:criar", "noticias:editar", "noticias:excluir", "noticias:publicar",
    "categorias:acessar", "categorias:ler", "categorias:criar", "categorias:editar", "categorias:excluir",
    "guia_comercial:acessar", "guia_comercial:ler", "guia_comercial:criar", "guia_comercial:editar", "guia_comercial:excluir",
    "turismo:acessar", "turismo:ler", "turismo:criar", "turismo:editar", "turismo:excluir",
    "eventos:acessar", "eventos:ler", "eventos:criar", "eventos:editar", "eventos:excluir",
    "servicos_viva:acessar", "servicos_viva:ler", "servicos_viva:criar", "servicos_viva:editar", "servicos_viva:excluir",
    "achados_perdidos:acessar", "achados_perdidos:ler", "achados_perdidos:moderar",
    "colaboradores:acessar", "colaboradores:ler", "colaboradores:criar", "colaboradores:editar",
    "submissoes:acessar", "submissoes:ler", "submissoes:editar",
    "publicidade:acessar", "publicidade:ler", "publicidade:criar", "publicidade:editar", "publicidade:excluir",
    "comunicacao:acessar", "comunicacao:ler", "comunicacao:criar", "comunicacao:editar", "comunicacao:excluir", "comunicacao:enviar",
    "assinantes:gerenciar",
    "notificacoes:acessar", "notificacoes:ler", "notificacoes:criar", "notificacoes:enviar", "notificacoes:excluir",
    "melhores:acessar", "melhores:ler", "melhores:criar", "melhores:editar", "melhores:excluir", "melhores:importar_app", "melhores:publicar_app",
    "links:acessar", "links:ler", "links:criar", "links:editar", "links:excluir"
  ],
  editor: [
    "dashboard:acessar",
    "noticias:acessar", "noticias:ler", "noticias:criar", "noticias:editar", "noticias:publicar",
    "categorias:acessar", "categorias:ler", "categorias:criar", "categorias:editar",
    "melhores:acessar", "melhores:ler"
  ],
  redator: [
    "dashboard:acessar",
    "noticias:acessar", "noticias:ler", "noticias:criar", "noticias:editar"
  ],
  comercial: [
    "dashboard:acessar",
    "guia_comercial:acessar", "guia_comercial:ler", "guia_comercial:criar", "guia_comercial:editar",
    "submissoes:acessar", "submissoes:ler", "submissoes:editar",
    "publicidade:acessar", "publicidade:ler", "publicidade:criar", "publicidade:editar",
    "melhores:acessar", "melhores:ler"
  ],
  comunicacao: [
    "dashboard:acessar",
    "comunicacao:acessar", "comunicacao:ler", "comunicacao:criar", "comunicacao:editar", "comunicacao:excluir", "comunicacao:enviar",
    "assinantes:gerenciar",
    "notificacoes:acessar", "notificacoes:ler", "notificacoes:criar", "notificacoes:enviar", "notificacoes:excluir",
    "links:acessar", "links:ler", "links:criar", "links:editar", "links:excluir"
  ],
  visualizador: [
    "dashboard:acessar", "insights:acessar", "insights:ler",
    "noticias:acessar", "noticias:ler",
    "categorias:acessar", "categorias:ler",
    "guia_comercial:acessar", "guia_comercial:ler",
    "turismo:acessar", "turismo:ler",
    "eventos:acessar", "eventos:ler",
    "servicos_viva:acessar", "servicos_viva:ler",
    "achados_perdidos:acessar", "achados_perdidos:ler",
    "publicidade:acessar", "publicidade:ler",
    "comunicacao:acessar", "comunicacao:ler",
    "notificacoes:acessar", "notificacoes:ler",
    "melhores:acessar", "melhores:ler",
    "links:acessar", "links:ler"
  ]
};

export const rotulosFuncoes = {
  super_admin: "Super Admin",
  administrador: "Administrador",
  editor: "Editor",
  redator: "Redator",
  comercial: "Comercial",
  comunicacao: "Comunicação",
  visualizador: "Visualizador"
};

export function temPermissao(admin, modulo, acao = "acessar") {
  if (!admin?.ativo) return false;
  const base = permissoesPorFuncao[admin.funcao] || [];
  if (base.includes("*:*") || base.includes(`${modulo}:*`) || base.includes(`${modulo}:${acao}`)) return true;
  const extras = admin.permissoes_extra?.[modulo];
  return Array.isArray(extras) && extras.includes(acao);
}
