/* Travel, gait, wake and cable glints run as local compositor animations.
   Sizing is updated only when the original 1672-pixel composition changes size. */
(() => {
  "use strict";
  const layer=document.querySelector("#bridge-world .bm-activity");
  if (!layer || !window.ResizeObserver) return;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let ready=false,loading=false;
  function resize(width) {
    if (!width) return;
    const ratio=width/1672;
    layer.style.setProperty("--bm-scale",String(ratio));
    layer.style.setProperty("--bm-read-blur",(.57/ratio)+"px");
    layer.style.setProperty("--bm-day-blur",(.40/ratio)+"px");
    if (ready) layer.classList.add("bm-ready");
  }
  function decode(element,property) {
    const raw=getComputedStyle(element)[property];
    const match=/^url\(["']?(.*?)["']?\)$/.exec(raw);
    if (!match) return Promise.reject();
    const image=new Image();
    return new Promise((resolve,reject)=>{
      image.onload=()=>image.decode ? image.decode().then(resolve,reject) : resolve();
      image.onerror=reject;
      image.src=match[1];
    });
  }
  function prepare() {
    if (reduced.matches || ready || loading) return;
    loading=true;
    Promise.all([
      decode(layer.querySelector(".bm-sprite"),"backgroundImage"),
      decode(layer.querySelector(".bm-road-mask"),"maskImage"),
      decode(layer.querySelector(".bm-wire-mask"),"maskImage")
    ]).then(()=>{
      ready=true;
      resize(layer.clientWidth);
    }).catch(()=>{}).finally(()=>{loading=false});
  }
  function visibility() {
    layer.toggleAttribute("data-freeze",document.hidden);
    if (!document.hidden) prepare();
  }
  new ResizeObserver(entries=>resize(entries[0].contentRect.width)).observe(layer);
  reduced.addEventListener("change",prepare);
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pageshow",visibility);
  resize(layer.clientWidth);
  visibility();
})();
