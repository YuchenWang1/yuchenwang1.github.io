/* Bridge atmosphere uses pre-rendered optical layers, registered to the photograph. */
(() => {
  'use strict';
  const world = document.getElementById('bridge-world');
  const crop = world?.querySelector('.camera-crop');
  if (!crop || crop.querySelector('.bridge-air')) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const views = [
    [-.37,1.06,-.052],[-.83,.83,0],[-.12,1.22,-.095],[-.92,.88,-.013],
    [-.26,1.17,-.092],[-.67,.93,.016],[-.05,1.10,-.057],[-.82,1.02,.012],
    [-.22,1.20,-.078],[-.42,1.04,-.025]
  ];
  const el = (name, parent) => {
    const n = document.createElement('div');
    n.className = name;
    if (parent) parent.appendChild(n);
    return n;
  };
  const air = el('bridge-air');
  air.setAttribute('aria-hidden','true');
  const safe = el('air-safe',air);
  const anchor = el('air-anchor',safe);
  const wind = el('air-wind',anchor);
  const basis = el('air-basis',wind);
  const swivel = el('air-swivel',basis);
  const opening = el('air-opening',swivel);
  for (const name of ['arch','back','front']) {
    el('air-' + name, opening).appendChild(document.createElement('i'));
  }
  crop.insertBefore(air,crop.querySelector('.bridge-activity,.water-reflection'));
  world.classList.add('has-optical-field');
  let vx=1, vy=1, cw=1, ch=1, left=0, top=0, x=0, y=0, chapter=0, frame=0;
  let measured=false, pendingMeasure=true;
  function measure() {
    vx=world.clientWidth; vy=world.clientHeight;
    cw=crop.clientWidth; ch=crop.clientHeight;
    if (!vx || !vy || !cw || !ch) return;
    const raw=getComputedStyle(crop).getPropertyValue('--framing').trim();
    const fraction=parseFloat(raw);
    const framing=Number.isFinite(fraction)?(raw.endsWith('%')?fraction/100:fraction):(vx<=680?.76:.5);
    left=(cw-vx)*framing; top=(ch-vy)*.5;
    const panelLeft=left-.10*vx, panelTop=top-.10*vy;
    Object.assign(air.style,{
      left:panelLeft+'px',top:panelTop+'px',width:1.2*vx+'px',height:1.2*vy+'px',
      maskSize:cw+'px '+(ch*680/941)+'px',webkitMaskSize:cw+'px '+(ch*680/941)+'px',
      maskPosition:(-panelLeft)+'px '+(-panelTop)+'px',webkitMaskPosition:(-panelLeft)+'px '+(-panelTop)+'px'
    });
    measured=true; pendingMeasure=false;
  }
  function update() {
    frame=0;
    if (pendingMeasure) measure();
    if (!measured) return;
    const steady=reduce.matches, pos=steady?0:chapter;
    const index=Math.floor(pos), next=Math.min(index+1,views.length-1);
    const frac=pos-index, s=frac*frac*(3-2*frac);
    const [angle,aperture,shift]=views[index].map((v,i)=>v+(views[next][i]-v)*s);
    const px=steady?0:x, py=steady?0:y;
    const small=vx<=680, compress=small?Math.max(1,.82*vy/vx):1;
    const towerX=(.762*cw-left)/vx;
    const ax=(clamp(towerX-.13,small?.62:.53,small?.77:.67)+shift+px*.025+.10)*vx;
    const ay=((small?.25:.40)+.072*(aperture-1)+py*.025+.10)*vy;
    anchor.style.transform='translate('+ax.toFixed(2)+'px,'+ay.toFixed(2)+'px)';
    basis.style.transform='scale('+(vy/(200*compress)).toFixed(5)+','+(vy/200).toFixed(5)+') rotate('+(angle+py*.16-px*.075).toFixed(4)+'rad)';
    opening.style.transform='scaleY('+(aperture+py*.07).toFixed(4)+')';
  }
  function requestUpdate() {
    if (!frame && !document.hidden) frame=requestAnimationFrame(update);
  }
  function resized() {pendingMeasure=true;requestUpdate();}
  function point(event) {
    if (reduce.matches || !fine.matches || event.pointerType==='touch' || !measured) return;
    const ax=Math.round(clamp(event.clientX/vx*2-1,-1,1)*20)/20;
    const ay=Math.round(clamp(event.clientY/vy*2-1,-1,1)*20)/20;
    if (ax===x && ay===y) return;
    x=ax;y=ay;requestUpdate();
  }
  function resetPointer() {
    if (!x && !y) return;
    x=0;y=0;requestUpdate();
  }
  function changedShot(event) {
    const info=event.detail;
    const value=typeof info==='number'?info:(Number.isFinite(info?.chapter)&&Number.isFinite(info?.progress)?info.chapter+clamp(info.progress,0,1):NaN);
    if (!Number.isFinite(value)) return;
    const next=Math.round(clamp(value,0,views.length-1)*24)/24;
    if (chapter===next) return;
    chapter=next;
    if (!reduce.matches) requestUpdate();
  }
  function visibility() {
    air.classList.toggle('air-dormant',document.hidden);
    if (document.hidden && frame) {cancelAnimationFrame(frame);frame=0;}
    if (!document.hidden) requestUpdate();
  }
  window.addEventListener('resize',resized,{passive:true});
  window.addEventListener('pointermove',point,{passive:true});
  document.documentElement.addEventListener('pointerleave',resetPointer,{passive:true});
  window.addEventListener('blur',resetPointer);
  world.addEventListener('shot',changedShot);
  if (window.ResizeObserver) {
    const obs=new ResizeObserver(resized);
    obs.observe(crop);obs.observe(world);
  }
  reduce.addEventListener('change',()=>{x=0;y=0;requestUpdate();});
  document.addEventListener('visibilitychange',visibility);
  update();visibility();
})();
