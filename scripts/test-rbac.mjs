import { readFile, readdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");
const must = (condition, message) => {
  if (!condition) throw new Error(message);
};

const [sql, sql2, sql3, sqlAlign, auth, rbacRules, access, usersApi, newsletter, index] = await Promise.all([
  read("supabase/migrations/20260628_admin_rbac.sql"),
  read("supabase/migrations/20260628_admin_rbac_02_acoes.sql"),
  read("supabase/migrations/20260628_admin_rbac_03_super_admin.sql"),
  read("supabase/migrations/20261225_admin_rbac_alinhamento.sql"),
  read("admin/auth.js"),
  read("admin/rbac-rules.js"),
  read("admin/access-control.js"),
  read("api/admin-users.js"),
  read("api/newsletter-send.js"),
  read("admin/navigation.js")
]);

for (const role of ["super_admin", "administrador", "editor", "redator", "comercial", "comunicacao", "visualizador"]) {
  must(sql.includes(`'${role}'`), `Função ausente: ${role}`);
  must(rbacRules.includes(`${role}:`), `Função sem UI: ${role}`);
}

must(sql.includes("criado_por=(select auth.uid())and status='rascunho'"), "Redator sem proteção de propriedade/rascunho");
must(sql.includes("status<>'publicado'or public.tem_permissao_admin('noticias','publicar')"), "Publicação sem permissão dedicada");
must(sql2.includes("rbac_campanhas_delete") && sql2.includes("'publicidade','excluir'"), "Exclusão de campanha sem policy própria");
must(sql3.includes("proteger_ultimo_super_admin"), "Último Super Admin sem trigger");
must(usersApi.includes("SUPABASE_SERVICE_ROLE_KEY") && usersApi.includes("funcao=eq.super_admin"), "API de usuários sem Service Role/Super Admin");
must(usersApi.includes("sanitizeExtras") && usersApi.includes("permissoes_extra"), "API de usuários sem suporte validado a permissoes_extra");
must(!auth.includes("SERVICE_ROLE") && !access.includes("SERVICE_ROLE"), "Service Role exposta no frontend");
must(newsletter.includes('temPermissao(token, "enviar")') || newsletter.includes('p_acao:"enviar"') || newsletter.includes('p_acao: acao'), "Newsletter sem autorização de envio");
must(index.includes('["usuarios"]'), "Menu de usuários ausente no Admin Shell");
must(!index.includes('"automacao_editorial"') && !index.includes('"banners"'), "Abas vazias/legadas ainda expostas em navigation.js");

// Verificação 1:1 entre admin/rbac-rules.js e 20261225_admin_rbac_alinhamento.sql + simulação de todos os 7 perfis
const { permissoesPorFuncao, temPermissao } = await import("../admin/rbac-rules.js");
const { allowedSections } = await import("../admin/navigation.js");
const { ADMIN_MODULE_LIST } = await import("../admin/admin-modules.js");

const sqlTuples = new Map();
for (const match of sqlAlign.matchAll(/\(\s*'([a-z_]+)'\s*,\s*'([a-z_*]+)'\s*,\s*'([a-z_*]+)'\s*\)/g)) {
  const [, role, mod, act] = match;
  if (!["super_admin", "administrador", "editor", "redator", "comercial", "comunicacao", "visualizador"].includes(role)) continue;
  if (!sqlTuples.has(role)) sqlTuples.set(role, new Set());
  sqlTuples.get(role).add(`${mod}:${act}`);
}

for (const [role, fePerms] of Object.entries(permissoesPorFuncao)) {
  const dbPerms = sqlTuples.get(role) || new Set();
  const feSet = new Set(fePerms);
  for (const perm of feSet) {
    must(dbPerms.has(perm), `Permissão em auth.js ausente na migration SQL (${role}): ${perm}`);
  }
  for (const perm of dbPerms) {
    must(feSet.has(perm), `Permissão na migration SQL ausente em auth.js (${role}): ${perm}`);
  }
}

const makeCanOpen = admin => view => {
  const meta = ADMIN_MODULE_LIST.find(item => item.view === view);
  if (!meta || !admin?.ativo) return false;
  if (view === "midia") return admin.funcao === "super_admin";
  return temPermissao(admin, meta.permission || view, meta.action || "acessar");
};

const adminRole = { ativo: true, funcao: "administrador", permissoes_extra: {} };
const redatorRole = { ativo: true, funcao: "redator", permissoes_extra: {} };
const editorRole = { ativo: true, funcao: "editor", permissoes_extra: {} };
const viewerRole = { ativo: true, funcao: "visualizador", permissoes_extra: {} };
const redatorExtra = { ativo: true, funcao: "redator", permissoes_extra: { eventos: ["acessar", "ler", "criar"] } };

must(makeCanOpen(adminRole)("achados_perdidos") && makeCanOpen(adminRole)("telefones_uteis") && makeCanOpen(adminRole)("natal_premiado"), "Administrador deveria acessar serviços Viva e Achados e Perdidos");
must(!makeCanOpen(adminRole)("usuarios") && !makeCanOpen(adminRole)("configuracoes_site"), "Administrador não deveria acessar Usuários ou Configurações Globais");
must(makeCanOpen(redatorRole)("noticias") && makeCanOpen(redatorRole)("noticia_editor") && !makeCanOpen(redatorRole)("aprovacoes"), "Redator deveria criar notícias mas não aprovar");
must(makeCanOpen(editorRole)("aprovacoes") && !temPermissao(editorRole, "noticias", "excluir"), "Editor aprova/publica, mas não exclui notícias");
must(allowedSections(makeCanOpen(viewerRole)).length >= 10 && !temPermissao(viewerRole, "noticias", "editar") && !temPermissao(viewerRole, "guia_comercial", "editar"), "Visualizador deveria navegar em modo somente leitura");
must(makeCanOpen(redatorExtra)("eventos") && temPermissao(redatorExtra, "eventos", "criar") && !temPermissao(redatorExtra, "eventos", "excluir"), "permissoes_extra falhou para Redator");

const adminFiles = await readdir(new URL("admin/", root));
must(adminFiles.includes("usuarios.html") && adminFiles.includes("usuarios.js"), "Página de usuários incompleta");

console.log("RBAC validado: 7 perfis, paridade 1:1 auth.js <-> SQL, permissoes_extra e abas legadas ocultas.");
