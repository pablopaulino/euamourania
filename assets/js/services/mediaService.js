import { getSupabase } from "./supabaseClient.js";
import { buildCleanFilename, formatSavingsSummary, optimizeImageFile } from "./imageOptimizer.js";

const BUCKET="cms-media";
const MAX_SIZE=15*1024*1024;
const BUCKET_MAX_SIZE=8*1024*1024;
const EXTENSIONS={
 "image/jpeg":"jpg",
 "image/png":"png",
 "image/webp":"webp",
 "image/gif":"gif",
 "image/avif":"avif"
};

export function validarImagem(arquivo){
 if(!arquivo)throw new Error("Escolha uma imagem.");
 if(!EXTENSIONS[arquivo.type])throw new Error("Use uma imagem JPG, PNG, WebP, GIF ou AVIF.");
 if(arquivo.size>MAX_SIZE)throw new Error("A imagem deve ter no máximo 15 MB antes da otimização.");
}

export async function uploadImagem(arquivo,pasta,{largura=null,altura=null,variante="otimizada",preset="",contextTitle="",maxWidth=0,originalSize=null,thumbFile=null,skipOptimize=false}={}){
 validarImagem(arquivo);
 let fileToUpload=arquivo;
 let thumbToUpload=thumbFile||null;
 let finalLargura=largura;
 let finalAltura=altura;
 const tamanhoOriginal=Number(originalSize||arquivo.size||0);

 if(variante!=="original"&&!skipOptimize){
  const optimized=await optimizeImageFile(arquivo,{folder:pasta,preset,contextTitle,maxWidth,largura,altura});
  fileToUpload=optimized.file;
  thumbToUpload=thumbToUpload||optimized.thumbFile;
  finalLargura=optimized.width||largura;
  finalAltura=optimized.height||altura;
 }

 if(fileToUpload.size>BUCKET_MAX_SIZE){
  throw new Error("A imagem otimizada ainda excede o limite de 8 MB.");
 }

 const ext=EXTENSIONS[fileToUpload.type]||"webp";
 const cleanName=buildCleanFilename(fileToUpload.name,{contextTitle,folder:pasta,extension:ext});
 const stem=cleanName.replace(/\.[^.]+$/,"")||"imagem";
 const shortId=crypto.randomUUID().slice(0,8);
 const agora=new Date();
 const periodo=`${agora.getFullYear()}/${String(agora.getMonth()+1).padStart(2,"0")}`;
 const caminho=`${pasta}/${periodo}/${stem}-${shortId}.${ext}`;
 const {error}=await getSupabase().storage.from(BUCKET).upload(caminho,fileToUpload,{
  cacheControl:"31536000",
  contentType:fileToUpload.type,
  upsert:false
 });
 if(error)throw error;

 let thumbUrl=null;
 if(thumbToUpload&&caminho.endsWith(".webp")){
  const thumbPath=caminho.replace(/\.webp$/i,"-thumb.webp");
  const {error:thumbError}=await getSupabase().storage.from(BUCKET).upload(thumbPath,thumbToUpload,{
   cacheControl:"31536000",
   contentType:"image/webp",
   upsert:false
  });
  if(!thumbError){
   thumbUrl=getSupabase().storage.from(BUCKET).getPublicUrl(thumbPath).data.publicUrl;
  }
 }

 const url=getSupabase().storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
 const {data:{user}}=await getSupabase().auth.getUser();
 const {error:registroError}=await getSupabase().from("cms_midias").insert({
  bucket:BUCKET,caminho,url,pasta,nome_original:cleanName,mime_type:fileToUpload.type,
  tamanho:fileToUpload.size,largura:finalLargura,altura:finalAltura,variante,criado_por:user?.id||null
 });
 if(registroError){
  const toRemove=[caminho];
  if(thumbUrl)toRemove.push(caminho.replace(/\.webp$/i,"-thumb.webp"));
  await getSupabase().storage.from(BUCKET).remove(toRemove);
  throw registroError;
 }

 const finalSize=Number(fileToUpload.size||0);
 const savedBytes=Math.max(0,tamanhoOriginal-finalSize);
 const savedPercent=tamanhoOriginal>0?Math.round((savedBytes/tamanhoOriginal)*100):0;
 return{
  url,
  caminho,
  thumbUrl,
  originalSize:tamanhoOriginal,
  finalSize,
  savedBytes,
  savedPercent,
  width:finalLargura,
  height:finalAltura,
  fileName:cleanName,
  summary:formatSavingsSummary({
   originalSize:tamanhoOriginal,
   finalSize,
   width:finalLargura,
   height:finalAltura,
   mimeType:fileToUpload.type,
   fileName:cleanName
  })
 };
}

export async function listarMidias(){
 const {data,error}=await getSupabase().rpc("listar_midias_cms");
 if(error)throw error;
 return data||[];
}

export async function listarMidiasDisponiveis(){
 const {data,error}=await getSupabase().from("cms_midias")
  .select("id,url,caminho,pasta,nome_original,mime_type,tamanho,largura,altura,variante,criado_em")
  .eq("variante","otimizada")
  .order("criado_em",{ascending:false})
  .limit(500);
 if(error)throw error;
 return data||[];
}

export async function excluirMidia(midia){
 if(midia.em_uso)throw new Error("Esta imagem está sendo usada e não pode ser excluída.");
 const paths=[midia.caminho];
 if(/\.webp$/i.test(midia.caminho||"")&&!/-thumb\.webp$/i.test(midia.caminho||"")){
  paths.push(midia.caminho.replace(/\.webp$/i,"-thumb.webp"));
 }
 const {error:storageError}=await getSupabase().storage.from(BUCKET).remove(paths);
 if(storageError)throw storageError;
 const {error}=await getSupabase().from("cms_midias").delete().eq("id",midia.id);
 if(error)throw error;
}
