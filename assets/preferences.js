// Read the visitor's explicit choices before CSS paints the page.
(() => {
  "use strict";
  const root=document.documentElement;
  // The cover has a permanent scroll position, including on returns from a deep link.
  root.classList.add("cover-layout");
  if(!location.hash || location.hash==="#home"){
    root.classList.add("cover-shown");
    const navigation=performance.getEntriesByType("navigation")[0];
    if(navigation?.type!=="back_forward" && "scrollRestoration" in history){
      // Start the cover at the top before the browser can restore a saved reading position.
      const previous=history.scrollRestoration;
      history.scrollRestoration="manual";
      window.scrollTo({top:0,behavior:"instant"});
      window.addEventListener("pageshow",()=>{
        requestAnimationFrame(()=>{history.scrollRestoration=previous;});
      },{once:true});
    }
  }
  const keys={lang:"yuchen.site.lang",theme:"yuchen.site.theme"};
  const values={lang:["zh","en"],theme:["dark","light"]};
  function read(key){
    const query=new URL(location.href).searchParams.get(key);
    const explicit=key==="lang" && query==="zh-CN"?"zh":query;
    if(values[key].includes(explicit))return explicit;
    try{
      const saved=localStorage.getItem(keys[key]);
      if(values[key].includes(saved))return saved;
    }catch{}
    return values[key][0];
  }
  function set(key,value){
    if(key==="lang")root.lang=value==="en"?"en":"zh-CN";
    else{
      root.dataset.theme=value;
      document.querySelector('meta[name="theme-color"]').content=value==="dark"?"#111e25":"#eef2ee";
    }
  }
  function syncAddress(){
    const url=new URL(location.href);
    url.searchParams.set("lang",root.lang==="en"?"en":"zh");
    url.searchParams.set("theme",root.dataset.theme);
    if(url.href!==location.href){
      try{history.replaceState(history.state,"",url);}catch{}
    }
  }
  let chosenHere=false;
  function choose(key,value){
    if(!values[key]?.includes(value))return;
    set(key,value);chosenHere=true;
    try{localStorage.setItem(keys[key],value);}catch{}
    syncAddress();
  }
  set("lang",read("lang"));set("theme",read("theme"));
  // An in-page Back action can restore a research entry made before a switch.
  addEventListener("popstate",()=>{if(chosenHere)syncAddress();});
  if(root.lang==="en"){
    root.classList.add("localizing");
    document.addEventListener("DOMContentLoaded",()=>root.classList.remove("localizing"),{once:true});
  }
  window.sitePreferences={choose};
})();
