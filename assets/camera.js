/* The deck, traffic, cables and distant cloud all belong to the same photographed view. */
(() => {
  "use strict";
  const world=document.getElementById("bridge-world"),stage=world.querySelector(".camera-stage");
  const crop=stage.querySelector(".camera-crop"),cloud=crop.querySelector(".opening-distance i");
  const halo=world.querySelector(".lens-halo"),reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer=matchMedia("(hover:hover) and (pointer:fine)");
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>t*t*(3-2*t);
  const radians=angle=>angle*Math.PI/180;
  const shots=[
    [-1,-2.4,1.14,-.3],[-3.4,2.2,1.24,-1.25],[3.5,-2.2,1.28,1.4],
    [-5.1,1.8,1.32,-1.15],[4,-1.8,1.22,.95],[-4.2,-2.4,1.30,1.4],
    [2.8,2.2,1.22,-1.1],[-2.6,1.6,1.28,1.25],[3.5,-1.4,1.23,-.85],[0,0,1.14,.3]
  ];
  let goal=shots[0],chapterPose=goal.slice(),pointerX=0,pointerY=0,lookX=0,lookY=0;
  let onCover=document.documentElement.classList.contains("cover-shown");
  let width,height,cropWidth,cropHeight,originX,originY,left,top,joint,tip;
  let shotTime=0,coverTime=0,previous=0,frame=0,lastFrame=null,move=null;

  function geometry(){
    width=Math.max(1,world.clientWidth);height=Math.max(1,world.clientHeight);
    cropWidth=crop.offsetWidth;cropHeight=crop.offsetHeight;
    const anchor=parseFloat(getComputedStyle(crop).getPropertyValue("--framing"))/100;
    originX=width*.54;originY=height*.51;
    left=anchor*(width-cropWidth)-originX;top=(height-cropHeight)/2-originY;
    const at=(x,y)=>[left+cropWidth*x,top+cropHeight*y];
    joint=at(.782,.668);tip=at(.762,.136);
  }

  // Project a source landmark with the same rotation and perspective as the CSS camera.
  function composition(camera,aim){
    const {zoom,yaw,pitch,lens}=camera;
    const cy=Math.cos(radians(yaw)),sy=Math.sin(radians(yaw)),cx=Math.cos(radians(pitch)),sx=Math.sin(radians(pitch));
    function landmark([x,y]){
      return {x:zoom*cy*x,y:zoom*(cx*y+sx*sy*x),w:1-(sx*y-cx*sy*x)/lens};
    }
    const deck=landmark(joint),spire=landmark(tip);
    const deckX=aim?aim[0]*width:clamp(originX+(deck.x+camera.x)/deck.w,width*.46,width*.90);
    const deckY=aim?aim[1]*height:clamp(originY+(deck.y+camera.y)/deck.w,height*.59,height*.79);
    camera.x=(deckX-originX)*deck.w-deck.x;
    const preferred=(deckY-originY)*deck.w-deck.y;
    const tipClearance=(height*.035-originY)*spire.w-spire.y;
    const deckLimit=(height*.84-originY)*deck.w-deck.y;
    camera.y=Math.min(deckLimit,Math.max(preferred,tipClearance));

    // For each screen corner, intersect its viewing ray with the photograph.
    // Adjust translation just enough to keep the four intersections inside the image.
    for(let pass=0;pass<2;pass++){
      for(const x of [-originX,width-originX])for(const y of [-originY,height-originY]){
        const a=zoom*cy-x*cx*sy/lens,b=x*sx/lens;
        const c=zoom*sx*sy-y*cx*sy/lens,d=zoom*cx+y*sx/lens,det=a*d-b*c;
        const sourceX=(d*(x-camera.x)-b*(y-camera.y))/det;
        camera.x+=(sourceX-clamp(sourceX,left+1,left+cropWidth-1))*det/d;
        const sourceY=(a*(y-camera.y)-c*(x-camera.x))/det;
        camera.y+=(sourceY-clamp(sourceY,top+1,top+cropHeight-1))*det/a;
      }
    }
    return camera;
  }
  function coverShot(){
    // Cosine eases into each turnaround without stopping or jumping to the other side.
    const travel=(1-Math.cos(coverTime*Math.PI/18))/2,drift=reduced.matches?0:Math.sin(coverTime*.34);
    const zoom=clamp(Math.min(mix(1.40,1.47,travel),1.44*height/cropHeight),1.055,1.47);
    const camera={x:0,y:0,zoom,yaw:mix(9,-10,travel)+lookX*.8,pitch:mix(-1.15,1.1,travel)-lookY*.42,
      lens:Math.max(1600,width*1.85),cloudX:(travel-.5)*6.4,cloudY:(.5-travel)*1.4};
    const start=width<720 ? .87 : .90,end=width<720 ? .52 : .625;
    return composition(camera,[mix(start,end,travel)+lookX*.009+drift*.003,.789+.011*Math.sin(Math.PI*travel)+lookY*.006]);
  }
  function readingShot(){
    const t=shotTime*.2,zoom=Math.min(chapterPose[2]+.018*Math.sin(t*.73),Math.max(1.055,1.46*height/cropHeight));
    const margin=(zoom-1)*38;
    const x=clamp(chapterPose[0]+2*Math.sin(t)+lookX*1.8,-margin,margin);
    const y=clamp(chapterPose[1]+1.05*Math.sin(t*.72+.55)+lookY*1.05,-margin,margin);
    return composition({x:x*width/100,y:y*height/100,zoom,yaw:chapterPose[3]+.83*Math.sin(t*.60)+lookX*2,
      pitch:-lookY*.93,lens:1500,cloudX:0,cloudY:0});
  }
  function destination(){return onCover?coverShot():readingShot();}
  function paint(camera){
    lastFrame=camera;
    const {x,y,zoom,yaw,pitch,lens,cloudX,cloudY}=camera;
    stage.style.transform='perspective('+lens.toFixed(1)+'px) translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) scale('+zoom.toFixed(5)+') rotateX('+pitch.toFixed(3)+'deg) rotateY('+yaw.toFixed(3)+'deg)';
    if(onCover || move)cloud.style.transform='translate3d('+cloudX.toFixed(2)+'%,'+cloudY.toFixed(2)+'%,0)';
  }
  function changeView(event){
    const {visible,immediate}=event.detail;
    if(visible===onCover && !immediate)return;
    onCover=visible;
    if(immediate||reduced.matches||!lastFrame){move=null;paint(destination());return;}
    // An interrupted take starts at the transform actually on screen, including mid-reversal.
    // Both ends are fixed during the dissolve. No intermediate pan, rewind or timeline reset.
    move={from:lastFrame,to:destination(),start:performance.now(),duration:1030};
  }
  function tick(now){
    frame=0;
    if(document.hidden||reduced.matches)return;
    if(now-previous>=(onCover||move?14:29)){
      const dt=Math.min(.12,(now-previous)/1000);previous=now;
      if(move){
        const elapsed=clamp((now-move.start)/move.duration,0,1),phase=smooth(elapsed),current={};
        for(const key of Object.keys(move.to))current[key]=mix(move.from[key],move.to[key],phase);
        paint(current);if(elapsed===1)move=null;
      }else{
        const ease=1-Math.exp(-dt*3.3);
        lookX=mix(lookX,pointerX,ease);lookY=mix(lookY,pointerY,ease);
        if(onCover)coverTime+=dt;
        else{
          shotTime+=dt;chapterPose=chapterPose.map((value,i)=>mix(value,goal[i],ease));
        }
        paint(destination());
      }
      const t=shotTime+coverTime;
      const glowX=59+lookX*18+6*Math.sin(t*.134),glowY=33+lookY*14+6*Math.cos(t*.164);
      halo.style.transform='translate3d('+glowX.toFixed(2)+'vw,'+glowY.toFixed(2)+'vh,0) translate(-50%,-50%)';
    }
    frame=requestAnimationFrame(tick);
  }
  function resize(){
    geometry();move=null;paint(destination());
  }
  function sync(){
    cancelAnimationFrame(frame);
    world.classList.toggle("quiet",reduced.matches||document.hidden);
    previous=performance.now();
    if(reduced.matches){move=null;lookX=0;lookY=0;paint(destination());return;}
    if(!document.hidden)frame=requestAnimationFrame(tick);
  }
  world.addEventListener("coverchange",changeView);
  world.addEventListener("shot",event=>{
    const {chapter,progress}=event.detail,next=Math.min(shots.length-1,chapter+1),p=smooth(clamp(progress,0,1));
    goal=shots[chapter].map((value,i)=>mix(value,shots[next][i],p));
  });
  document.addEventListener("pointermove",e=>{
    if(!finePointer.matches||e.pointerType==="touch")return;
    pointerX=e.clientX/innerWidth*2-1;pointerY=e.clientY/innerHeight*2-1;
  },{passive:true});
  document.addEventListener("pointerout",e=>{if(!e.relatedTarget){pointerX=0;pointerY=0;}},{passive:true});
  reduced.addEventListener("change",sync);document.addEventListener("visibilitychange",sync);
  resize();
  if(window.ResizeObserver)new ResizeObserver(resize).observe(crop);
  window.addEventListener("resize",resize,{passive:true});
  sync();
})();
