// Bind the compiled bilingual copy to the original nodes. Links, expanded panels,
// scroll positions and event handlers survive a language switch.
(() => {
  "use strict";
  const root=document.documentElement;
  const copy=JSON.parse(document.getElementById("bilingual-copy").textContent);
  const all=s=>Array.from(document.querySelectorAll(s));
  const bindings=[],attributes=[];
  const english=()=>root.lang==="en";
  const translated=(source)=>english() && Object.hasOwn(copy,source)?copy[source]:source;
  window.siteText=translated;

  const skip='script,style,svg,[translate="no"],.rail-characters,.scrub,.view-controls button,#mobile-chapter,.motion-toggle,.copy-mail span';
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    const original=node.data,trimmed=original.trim();
    if(!Object.hasOwn(copy,trimmed)||node.parentElement.closest(skip))continue;
    const offset=original.indexOf(trimmed);
    const label=node.parentElement.dataset.enText??copy[trimmed];
    bindings.push({node,original,en:original.slice(0,offset)+label+original.slice(offset+trimmed.length)});
  }
  for(const name of ["alt","title","aria-label","data-chapter","data-label","content"]){
    for(const el of all("["+name+"]")){
      const original=el.getAttribute(name);
      if(Object.hasOwn(copy,original) && !el.closest(".view-controls button"))attributes.push({el,name,original});
    }
  }
  const scrubs=all(".scrub").map(el=>({el,original:el.textContent}));
  const rails=all(".rail-characters").map(el=>({el,original:el.textContent}));
  const artwork=all("img[data-en-src]").map(el=>({el,original:el.getAttribute("src")}));
  const chinesePassages=all('[lang="zh-CN"]').filter(el=>el!==root&&el.getAttribute("translate")!=="no");
  const reduced=matchMedia("(prefers-reduced-motion:reduce)");
  const localeLabels=all("[data-locale-text]").map(el=>({el,zh:el.textContent}));
  const rankTips=all("[data-title-en]");

  function updateControls(){
    const en=english(),light=root.dataset.theme==="light";
    for(const button of all("[data-switch-language]")){
      const label=button.querySelector("span");
      label.textContent=en?"中文":"EN";label.lang=en?"zh-CN":"en";
      button.title=en?"Switch to Chinese":"切换到英文";
      button.setAttribute("aria-label",en?"Switch to Chinese":"切换到英文 · Switch to English");
    }
    for(const button of all("[data-switch-theme]")){
      button.setAttribute("aria-checked",String(light));
      button.setAttribute("aria-label",en?"Light theme":"浅色主题");
      button.title=en?(light?"Switch to dark theme":"Switch to light theme"):(light?"切换为深色主题":"切换为浅色主题");
      button.querySelector(".theme-caption").textContent=en?(light?"Dark":"Light"):(light?"深色":"浅色");
    }
  }

  function writeLanguage(){
    const en=english();
    for(const {node,original,en:value} of bindings)node.data=en?value:original;
    for(const {el,name,original} of attributes)el.setAttribute(name,translated(original));
    for(const {el,zh} of localeLabels)el.textContent=en?el.dataset.localeText:zh;
    if(en)for(const el of all("[data-aria-en]"))el.setAttribute("aria-label",el.dataset.ariaEn);
    for(const el of rankTips){
      if(en)el.title=el.dataset.titleEn;else el.removeAttribute("title");
    }
    for(const {el,original} of scrubs){
      el.textContent=translated(original);delete el.dataset.split;el.removeAttribute("aria-label");
    }
    for(const el of chinesePassages)el.lang=en?"en":"zh-CN";
    for(const {el,original} of rails){
      const letters=Array.from(translated(original));
      const span=Math.min(135,Math.max(0,(letters.length-1)*45));
      el.replaceChildren(...letters.map((char,i)=>{
        const part=document.createElement("i"),delay=span*i/Math.max(1,letters.length-1);
        part.textContent=char;part.style.setProperty("--on",delay+"ms");part.style.setProperty("--off",(span-delay)+"ms");return part;
      }));
    }
    for(const {el,original} of artwork){
      const asset=en?el.getAttribute("data-en-src"):original;
      const desired=asset+(reduced.matches?"#still":"");
      if(el.getAttribute("src")!==desired)el.setAttribute("src",desired);
    }
    const meta=document.querySelector('meta[property="og:locale"]');if(meta)meta.content=en?"en_US":"zh_CN";
    updateControls();root.classList.remove("localizing");
  }
  for(const button of all("[data-switch-language]"))button.addEventListener("click",()=>{
    document.dispatchEvent(new Event("beforelanguagechange"));
    window.sitePreferences.choose("lang",english()?"zh":"en");writeLanguage();
    document.dispatchEvent(new Event("sitelanguagechange"));
  });
  for(const button of all("[data-switch-theme]"))button.addEventListener("click",()=>{
    window.sitePreferences.choose("theme",root.dataset.theme==="dark"?"light":"dark");updateControls();
  });
  writeLanguage();
})();
