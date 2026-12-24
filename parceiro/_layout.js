import {exigirParceiro} from './auth.js';
import {getSupabase} from '../assets/js/services/supabaseClient.js';
import {buildCleanFilename,optimizeImageFile} from '../assets/js/services/imageOptimizer.js';
import {normalizePartnerLinks,partnerPath} from './paths.js';
export const db=getSupabase();
export const acesso=await exigirParceiro();
if(acesso){
  normalizePartnerLinks();
  const header=document.querySelector('body > header');
  if(header){
    header.classList.add('partner-header');
    let brand=header.querySelector('.partner-header-brand');
    if(!brand){
      brand=document.createElement('a');
      brand.className='partner-header-brand';
      brand.innerHTML='<img src="/assets/viva-origem-colorido.svg" alt="" width="34" height="30"><span>viva<small>URÂNIA · PARCEIROS</small></span>';
      header.prepend(brand);
    }
    brand.href=partnerPath();
  }
  document.querySelector('body > nav')?.classList.add('partner-nav');
  document.querySelector('#partner-name').textContent=acesso.guia?.nome||'Aguardando vínculo do cadastro';
  document.querySelector('#logout')?.addEventListener('click',async()=>{await db.auth.signOut({scope:'local'});location.replace(partnerPath('login'));});
  document.querySelectorAll('main[data-needs-guide]').forEach(el=>{if(!acesso.guia)el.innerHTML='<p>Seu acesso foi criado. Aguarde o vínculo com o estabelecimento pelo atendimento.</p>';});
}
let noticeTimer;
export function notice(message,error=false,kind='success'){
 clearTimeout(noticeTimer);
 const el=document.querySelector('#notice');if(!el)return;
 el.replaceChildren();el.className=error?'error':kind;
 el.setAttribute('role',error?'alert':'status');el.setAttribute('aria-live',error?'assertive':'polite');el.setAttribute('aria-atomic','true');
 if(!message)return;
 if(kind==='info'&&!error){el.textContent=message;return;}
 el.classList.add('partner-feedback');
 const icon=document.createElement('span');icon.className='feedback-icon';icon.setAttribute('aria-hidden','true');icon.textContent=error?'!':'✓';
 const copy=document.createElement('span');copy.className='feedback-copy';
 const title=document.createElement('strong');title.textContent=error?'Confira antes de continuar':'Tudo certo!';
 const text=document.createElement('span');text.textContent=message;copy.append(title,text);
 const close=document.createElement('button');close.type='button';close.className='feedback-close';close.setAttribute('aria-label','Fechar aviso');close.textContent='×';
 close.addEventListener('click',()=>{if(el.contains(document.activeElement))document.querySelector('main form button')?.focus();notice('');});
 el.append(icon,copy,close);
 if(!error&&kind==='success')noticeTimer=setTimeout(()=>notice(''),3000);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
 el.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:240,easing:'ease-out'});
 icon.animate([{transform:'scale(.7)'},{transform:'scale(1.12)'},{transform:'scale(1)'}],{duration:320,easing:'ease-out'});
 }
}
export async function salvar(dados){const {data,error}=await db.rpc('parceiro_atualizar_cadastro',{p_guia_id:acesso.guia.id,p_dados:dados});if(error)throw error;Object.assign(acesso.guia,dados,{atualizado_em:data.atualizado_em});notice('Alterações salvas.');return data;}
export async function upload(file){
  if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)||file.size>10*1024*1024)throw new Error('Use JPG, PNG, WebP ou AVIF de até 10 MB.');
  const optimized=await optimizeImageFile(file,{folder:'parceiros',maxWidth:1200,quality:0.84,contextTitle:acesso?.guia?.nome||''});
  const outFile=optimized.file;
  const ext=outFile.type==='image/jpeg'?'jpg':outFile.type.split('/')[1]||'webp';
  const cleanName=buildCleanFilename(outFile.name,{contextTitle:acesso?.guia?.nome||'',folder:'parceiros',extension:ext});
  const stem=cleanName.replace(/\.[^.]+$/,'')||'parceiro';
  const path=`parceiros/${acesso.guia.id}/${stem}-${crypto.randomUUID().slice(0,8)}.${ext}`;
  const {error}=await db.storage.from('cms-media').upload(path,outFile,{cacheControl:'31536000',contentType:outFile.type,upsert:false});
  if(error)throw error;
  return db.storage.from('cms-media').getPublicUrl(path).data.publicUrl;
}
