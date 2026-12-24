let loaded=false;
const pendingEvents=[];
function hasConsent(){
  try{return localStorage.getItem("cookieConsent")==="accepted"}catch{return false}
}
function hasConsentChoice(){
  try{return localStorage.getItem("cookieConsentVersion")==="2"&&Boolean(localStorage.getItem("cookieConsent"))}catch{return false}
}
function ensureConsentBanner(){
  if(typeof document==="undefined"||hasConsentChoice()||document.getElementById("cookie-banner"))return;
  import("./cookie-consent.js").catch(()=>{});
}
export function trackGA4Event(eventName,params={}){
  if(!eventName||!hasConsent())return false;
  if(typeof window.gtag==="function"){
    try{window.gtag("event",eventName,params);return true}catch{return false}
  }
  if(pendingEvents.length<20)pendingEvents.push([eventName,params]);
  return false;
}
if(typeof window!=="undefined")window.euamTrackGA4=trackGA4Event;

async function loadGoogleAnalytics(){
  if(loaded||!hasConsent())return;
  try{
    const response=await fetch("/api/google-config",{headers:{Accept:"application/json"}});
    if(!response.ok)return;
    const config=await response.json(),id=config.measurementId;
    if(!config.enabled||!/^G-[A-Z0-9]+$/i.test(id||""))return;
    loaded=true;
    window.dataLayer=window.dataLayer||[];
    window.gtag=function(){window.dataLayer.push(arguments)};
    window.gtag("js",new Date());
    window.gtag("config",id,{anonymize_ip:true,send_page_view:true});
    while(pendingEvents.length){
      const [name,params]=pendingEvents.shift();
      try{window.gtag("event",name,params)}catch{}
    }
    const script=document.createElement("script");
    script.async=true;script.src=`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.append(script);
  }catch(error){
    console.warn("Google Analytics indisponível:",error.message);
  }
}
window.addEventListener("cookie-consent:accepted",loadGoogleAnalytics);
ensureConsentBanner();
loadGoogleAnalytics();
