import { getSupabase, supabaseConfigurado } from "../assets/js/services/supabaseClient.js";
import { permissoesPorFuncao, rotulosFuncoes, temPermissao } from "./rbac-rules.js";

export { permissoesPorFuncao, rotulosFuncoes, temPermissao };

let acessoAtual=null;
export const obterAcessoAtual=()=>acessoAtual;

export async function entrar(email,password){
  if(!supabaseConfigurado())throw new Error("Configure o Supabase antes de entrar.");
  const{data,error}=await getSupabase().auth.signInWithPassword({email,password});
  if(error)throw error;
  const autorizado=await verificarAdministrador(data.user.id);
  if(!autorizado){await getSupabase().auth.signOut({scope:"local"});throw new Error("Usuário sem permissão para acessar o CMS.")}
  const{error:loginError}=await getSupabase().rpc("registrar_login_admin");
  if(loginError)console.warn("Não foi possível registrar o último login.");
  return data;
}

export async function verificarAdministrador(userId){
  const{data,error}=await getSupabase().from("usuarios_admin").select("id,ativo,nome,email,funcao,permissoes_extra,ultimo_login,criado_em").eq("id",userId).eq("ativo",true).maybeSingle();
  if(error)throw error;
  return data;
}

export async function exigirAdministrador(){
  if(!supabaseConfigurado())return{configurado:false,user:null,admin:null};
  const{data:{session}}=await getSupabase().auth.getSession();
  if(!session){location.replace("/admin/login.html");return null}
  const admin=await verificarAdministrador(session.user.id);
  if(!admin){await getSupabase().auth.signOut({scope:"local"});location.replace("/admin/login.html?erro=sem-permissao");return null}
  acessoAtual={configurado:true,user:session.user,admin};
  try{const{aplicarControleAcesso}=await import("./access-control.js");aplicarControleAcesso(acessoAtual,temPermissao)}catch(error){console.warn("Controle visual de acesso indisponível.")}
  return acessoAtual;
}

export async function exigirPermissao(modulo,acao="acessar"){
  const acesso=await exigirAdministrador();
  if(!acesso)return null;
  if(!temPermissao(acesso.admin,modulo,acao)){location.replace("/admin?erro=acesso-negado");return null}
  return acesso;
}

export async function sair(){await getSupabase().auth.signOut({scope:"local"});location.replace("/admin/login.html")}
