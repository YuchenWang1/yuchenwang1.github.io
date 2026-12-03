(() => {
  "use strict";
  const $=(s,root=document)=>root.querySelector(s);
  const all=(s,root=document)=>Array.from(root.querySelectorAll(s));
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const sections=all("main [data-chapter]"), stops=all("[data-rail]");
  const rail=$(".rail"), axis=$(".paper-axis");
  const axisLinks=all(".paper-stop",axis), paperTargets=axisLinks.map(a=>document.getElementById(a.hash.slice(1)));
  const world=$("#bridge-world"), dialog=$("#research-detail");
  const chapterLabel=$("#mobile-chapter"), mast=$("#mast"), footer=$("#contact");
  const readout=$("#readout-chapter"), meter=$(".readout b");
  let active=-1, offsets=[], paperOffsets=[], activePaper=-1, scrollFrame=0, lastY=scrollY;
  let viewHeight=innerHeight, mastHeight=0, footerTop=0, pageBottom=0;
  let dialogId="", returnFocus=null, savedScroll=0, syncFrame=0, metricOpener=null;
  let railTimer=0,labelUntil=0,jumping=false, jumpGeneration=0, jumpTimer=0, onJumpEnd=null, jumpDestination=null;
  const absoluteTop=el=>el.getBoundingClientRect().top+window.scrollY;
  const chapterLinks=stops.map(el=>$(".rail-stop",el));
  const paperChapter=stops.findIndex(el=>el.dataset.rail==="publications");
  let railMode=null,railVisible=false,railVersion=0,railEffects=[];
  // Show a single label for the current reading or keyboard position.
  let labelOwner=null, hoverStop=null;
  function readingStop(){
    return railMode?axisLinks[Math.max(0,activePaper)]:chapterLinks[Math.max(0,active)];
  }
  function clearLabel(){
    clearTimeout(railTimer);railTimer=0;
    if(labelOwner)labelOwner.classList.remove("label-owner","show-label");
    labelOwner=null;
  }
  function showLabel(link,duration=410){
    if(!railVisible || !link || link.closest("[inert]"))return;
    if(labelOwner!==link){
      clearLabel();labelOwner=link;link.classList.add("label-owner");
    }
    link.classList.add("show-label");
    labelUntil=performance.now()+duration;
    if(duration===Infinity){clearTimeout(railTimer);railTimer=0;return;}
    if(!railTimer){
      const expire=()=>{
        const remaining=labelUntil-performance.now();
        if(remaining>5){railTimer=setTimeout(expire,remaining);return;}
        railTimer=0;link.classList.remove("show-label");
      };
      railTimer=setTimeout(expire,duration);
    }
  }
  for(const container of [rail,axis]){
    container.addEventListener("pointermove",event=>{
      if(event.pointerType==="touch" || jumping || railEffects.length)return;
      const link=event.target.closest("a");
      hoverStop=link;
      if(link)showLabel(link,Infinity);
    });
    container.addEventListener("pointerleave",()=>{
      if(hoverStop===labelOwner && labelOwner)showLabel(labelOwner,190);
      hoverStop=null;
    });
    container.addEventListener("focusin",event=>{
      if(!jumping && event.target.matches("a:focus-visible"))showLabel(event.target,Infinity);
    });
    container.addEventListener("focusout",()=>{
      if(labelOwner)showLabel(labelOwner,230);
    });
  }

  const chapterNav={nav:rail,links:chapterLinks,current:null};
  const paperNav={nav:axis,links:axisLinks,current:null};
  const strokeRuns=new Map();
  const closedTop="inset(0% 0% 100% 0%)",closedBottom="inset(100% 0% 0% 0%)",openStroke="inset(0% 0% 0% 0%)";
  function drawStroke(link,from,to,delay,duration){
    const line=$(".rail-bar",link);
    for(const running of line.getAnimations())running.cancel();
    const fx=line.animate([{clipPath:from},{clipPath:to}],{delay,duration,easing:"cubic-bezier(.34,.05,.24,1)",fill:"both"});
    strokeRuns.set(line,fx);
    fx.onfinish=()=>{if(strokeRuns.get(line)===fx){strokeRuns.delete(line);fx.cancel();}};
  }
  function selectStop(group,index){
    const next=group.links[index],old=group.current;
    if(!next || old===next)return;
    const visible=railVisible && group===(railMode?paperNav:chapterNav) && !group.nav.inert;
    const animate=old && visible && !railEffects.length && !reduced.matches;
    const forward=!old || group.links.indexOf(old)<index;
    // The point and the hairline are separate drawings on the same fixed station.
    // If scrolling reverses mid-wipe, continue from the two edges currently visible.
    const inLine=$(".rail-bar",next);
    const enterFrom=animate && inLine.getAnimations().length?getComputedStyle(inLine).clipPath:(forward?closedTop:closedBottom);
    const exitFrom=animate?getComputedStyle($(".rail-bar",old)).clipPath:null;
    for(const [i,link] of group.links.entries()){
      if(i===index)link.setAttribute("aria-current","location");else link.removeAttribute("aria-current");
      if(group===chapterNav){
        stops[i].classList.toggle("active",i===index);stops[i].classList.toggle("read",i<index);
      }else link.classList.toggle("is-current",i===index);
    }
    group.current=next;
    if(animate){
      drawStroke(old,exitFrom,forward?closedBottom:closedTop,0,260);
      drawStroke(next,enterFrom,openStroke,100,365);
    }
  }
  function centerY(node){
    const box=node.getBoundingClientRect();return box.top+box.height/2;
  }
  function snapshot(group){
    if(group.nav.hidden)return [];
    return group.links.map(link=>({
      y:centerY(link),opacity:Number(getComputedStyle(link).opacity),
      clip:link===group.current?getComputedStyle($(".rail-bar",link)).clipPath:null
    }));
  }
  const navGroups=[chapterNav,paperNav];
  let paintedRail=null,transferRailFocus=false;

  function cancelRailMotion(){
    ++railVersion;
    for(const effect of railEffects)effect.cancel();
    railEffects=[];
  }
  function displayRail(group,interactive){
    // The two indices occupy the same physical column. Only one has a layout box.
    for(const item of navGroups){
      const painted=item===group,usable=painted && interactive;
      item.nav.hidden=!painted;
      item.nav.inert=!usable;
      item.nav.setAttribute("aria-hidden",String(!usable));
    }
    paintedRail=group;
    if(interactive && transferRailFocus){
      if(document.activeElement===document.body || navGroups.some(item=>item.nav.contains(document.activeElement))){
        readingStop()?.focus({preventScroll:true});
      }
      transferRailFocus=false;
    }
  }
  function settleRail(){
    cancelRailMotion();
    displayRail(railVisible?(railMode?paperNav:chapterNav):null,railVisible);
  }

  function animateRail(group,enter,between,poses=[]){
    const ys=group.links.map(centerY);
    const step=ys.length>1?ys[1]-ys[0]:0;
    const middle=(ys.length-1)/2,midY=(ys[0]+ys[ys.length-1])/2;
    const selected=group.links.indexOf(group.current);
    const isPaper=group===paperNav;
    const ease=enter?"cubic-bezier(.20,.62,.26,1)":"cubic-bezier(.45,.10,.63,.88)";
    for(const [i,link] of group.links.entries()){
      const base=ys[i],distance=Math.abs(i-paperChapter);
      let away,delay,duration;
      if(isPaper){
        // A shared travel clock keeps stations in their order throughout the fold.
        // Opacity travels as a separate wave, from the middle out and back again.
        const ring=Math.floor(Math.abs(i-middle));
        away=midY+(base-midY)*.14;
        delay=(enter?ring:Math.floor(middle)-ring)*32;
        duration=enter?205:180;
      }else if(between){
        const side=Math.sign(i-paperChapter);
        away=base+side*step*(.78+distance*.16);
        delay=distance*(enter?19:11);
        duration=enter?265:210;
      }else{
        away=base-(i===selected?0:step*.92);
        delay=enter?(i===selected?0:56+i*38):(ys.length-1-i)*32;
        duration=enter?305:205;
      }
      const from=poses[i] || {y:enter?away:base,opacity:enter?0:1};
      const to=enter?base:away,alpha=enter?1:0;
      if(from.opacity>0 && from.opacity<1)delay=0;
      if(!enter && from.opacity<.002){delay=0;duration=1;}
      const travel=[{transform:"translateY("+(from.y-base)+"px)"},{transform:"translateY("+(to-base)+"px)"}];
      if(isPaper){
        const slide=link.animate(travel,{duration:enter?480:432,easing:"cubic-bezier(.33,.16,.27,.92)",fill:"both"});
        railEffects.push(slide);
      }
      const frames=isPaper?[{},{}]:travel;
      frames[0].opacity=from.opacity;
      frames[1].opacity=alpha;
      const move=link.animate(frames,{delay,duration,easing:ease,fill:"both"});
      railEffects.push(move);
      if(enter && !between && !isPaper && i===selected){
        const line=$(".rail-bar",link);
        const stroke=line.animate([{clipPath:from.clip||closedTop},{clipPath:openStroke}],
          {duration:300,easing:ease,fill:"backwards"});
        railEffects.push(stroke);
      }
    }
    return Promise.allSettled(railEffects.map(effect=>effect.finished));
  }

  function switchRail(toPaper,visible){
    if(railMode===toPaper && railVisible===visible)return false;
    const origin=paintedRail;
    const target=visible?(toPaper?paperNav:chapterNav):null;
    const between=visible && railMode!==null && (toPaper!==railMode || (origin && origin!==target));
    const animated=!reduced.matches && typeof rail.animate==="function";
    const poses=animated && origin?snapshot(origin):[];
    if(origin?.nav.contains(document.activeElement))transferRailFocus=true;
    if(!visible)transferRailFocus=false;
    clearLabel();hoverStop=null;railMode=toPaper;railVisible=visible;
    document.documentElement.classList.add("rail-ready");
    cancelRailMotion();
    const version=railVersion;

    async function transition(){
      if(origin && origin!==target && poses.some(p=>p.opacity>.002)){
        displayRail(origin,false);
        await animateRail(origin,false,between,poses);
        if(version!==railVersion)return;
        displayRail(null,false);
        for(const effect of railEffects)effect.cancel();
        railEffects=[];
      }
      if(!target){displayRail(null,false);return;}
      displayRail(target,true);
      if(!jumping)showLabel(readingStop(),850);
      await animateRail(target,true,between,origin===target?poses:[]);
      if(version===railVersion)settleRail();
    }
    if(animated)transition();
    else displayRail(target,visible);
    return true;
  }

  function measure(){
    viewHeight=innerHeight;mastHeight=mast.offsetHeight;footerTop=absoluteTop(footer);
    observeReading(mastHeight);
    openingTravel=runway.offsetHeight;
    profile.classList.toggle("cue-near-name",profile.offsetHeight>viewHeight+2);
    pageBottom=document.documentElement.scrollHeight;
    offsets=sections.map(absoluteTop);
    paperOffsets=paperTargets.map(absoluteTop);
    update();
  }
  function paperState(y){
    const pos=y+Math.max(mastHeight+40,viewHeight*.15);
    let next=0;
    while(next<axisLinks.length-1 && paperOffsets[next+1]<=pos)next++;
    selectStop(paperNav,next);activePaper=next;
    const beginning=paperOffsets[next];
    const end=paperOffsets[next+1]||offsets[4];
    const progress=clamp((pos-beginning)/Math.max(1,end-beginning));
    return progress;
  }
  function update(){
    scrollFrame=0;if(!offsets.length)return;
    const y=scrollY, marker=y+Math.min(viewHeight*.28,180)*clamp(y/180);
    followCover(y);
    let idx=0;while(idx<sections.length-1&&marker>=offsets[idx+1]-1)idx++;
    const end=offsets[idx+1]||footerTop;
    const start=offsets[idx]+(idx===0?openingTravel:0);
    const local=clamp(((idx===0?y:marker)-start)/Math.max(1,end-start));
    world.dispatchEvent(new CustomEvent("shot",{detail:{chapter:idx,progress:local}}));
    const geometry=Array.from(nearReading,el=>[el,el.getBoundingClientRect()]);
    const counterBoxes=Array.from(nearCounters,el=>[el,el.getBoundingClientRect()]);
    document.body.classList.toggle("reading-glass",y>openingTravel+viewHeight*.26);
    meter.style.transform="scaleX("+local.toFixed(3)+")";
    mast.classList.toggle("scrolled",y>openingTravel+24);
    const chapterChanged=idx!==active;
    const paperMode=idx===paperChapter;
    const atFooter=y+mastHeight>=footerTop-2 || y+viewHeight>=pageBottom-2;
    if(!paperMode && !coverVisible && !atFooter)selectStop(chapterNav,idx);
    const progress=paperMode?paperState(y):local;
    if(chapterChanged){
      active=idx;document.body.dataset.current=sections[idx].id;
      readout.textContent=String(idx).padStart(2,"0");
      all("#mobile-menu a").forEach(a=>{if(a.hash==="#"+sections[idx].id)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current");});
    }
    const modeChanged=switchRail(paperMode,!coverVisible && !atFooter);
    const selectedStop=(paperMode?paperNav:chapterNav).current;
    const fill=progress.toFixed(3);
    if(railVisible && selectedStop && selectedStop.style.getPropertyValue("--section-progress")!==fill)
      selectedStop.style.setProperty("--section-progress",fill);
    document.body.classList.toggle("at-footer",atFooter);
    if(railVisible && !jumping && (modeChanged||chapterChanged||Math.abs(y-lastY)>1.5)){
      hoverStop=null;
      showLabel(readingStop(),modeChanged||railEffects.length?940:410);
    }
    const label=atFooter||marker>=footerTop?window.siteText("联系"):sections[idx].dataset.chapter;
    if(chapterLabel.textContent!==label)chapterLabel.textContent=label;
    refreshCounters(counterBoxes);
    refreshReading(geometry,y);
    if(idx>0 && !sheet.hidden)hideMetric(false);
    lastY=y;
  }
  function schedule(){if(!scrollFrame)scrollFrame=requestAnimationFrame(update);}
  addEventListener("scroll",schedule,{passive:true});
  $(".dialog-scroll",dialog).addEventListener("scroll",schedule,{passive:true});
  addEventListener("resize",measure,{passive:true});

  const counters=all("main [data-roll]");
  const counterValues=new Map(counters.map(el=>[el,el.textContent]));
  const counterRuns=new Map();
  const countedThisVisit=new Set(),nearCounters=new Set();
  const heroCounters=counters.filter(el=>el.closest("#profile"));
  const stories=all("main [data-story],.site-footer [data-story],.research-dialog [data-story]");
  const nearReading=new Set(),visits=new WeakMap();
  const artSelector=".paper-mark,.talk-art img,.research-plate img";
  function restoreCounter(el){
    const effects=counterRuns.get(el);
    if(!effects)return;
    counterRuns.delete(el);
    effects.forEach(effect=>effect.cancel());
    el.classList.remove("rolling");
    for(const windowEl of all(".od-window",el))windowEl.remove();
    el.removeAttribute("aria-label");
  }
  function rollNumber(el,duration=820){
    if(reduced.matches||!el.animate||countedThisVisit.has(el))return;
    const slots=all(".od-slot",el);
    if(!slots.length)return;
    countedThisVisit.add(el);
    el.setAttribute("aria-label",counterValues.get(el));
    const effects=slots.map((slot,column)=>{
      const value=Number($(".od-face",slot).textContent);
      const windowEl=document.createElement("span"),strip=document.createElement("span");
      windowEl.className="od-window";windowEl.setAttribute("aria-hidden","true");
      strip.className="od-strip";
      for(let step=0;step<=10;step++){
        const digit=document.createElement("span");
        digit.textContent=String((value+step)%10);strip.append(digit);
      }
      windowEl.append(strip);slot.append(windowEl);
      return strip.animate([{transform:"translateY(0)"},{transform:"translateY(-90.90909091%)"}],
        {duration,delay:45+column*28,easing:"cubic-bezier(.24,.64,.26,1)",fill:"both"});
    });
    el.classList.add("rolling");
    counterRuns.set(el,effects);
    effects.at(-1).onfinish=()=>{if(counterRuns.get(el)===effects)restoreCounter(el);};
  }
  function leaveCounter(el){
    if(countedThisVisit.delete(el))restoreCounter(el);
  }
  function counterInView(el){
    const r=el.getBoundingClientRect();
    return r.height>0 && r.bottom>mastHeight && r.top<viewHeight;
  }
  function refreshCounters(boxes){
    for(const [el,r] of boxes){
      const hero=el.closest("#profile");
      if(!r.height || r.bottom<=mastHeight || r.top>=viewHeight || (hero && (coverVisible||!sheet.hidden))){
        leaveCounter(el);continue;
      }
      if(jumping || reduced.matches || r.top>=viewHeight*.83 || (hero && root.classList.contains("profile-entering")))continue;
      rollNumber(el);
    }
  }
  const counterVisibility=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(isIntersecting)nearCounters.add(target);
      else{nearCounters.delete(target);leaveCounter(target);}
    }
    schedule();
  });
  for(const el of counters)counterVisibility.observe(el);
  function cancelVisit(el){
    visits.get(el)?.cancel();
    visits.delete(el);
  }
  function enterReading(el,animated,delay){
    nearReading.delete(el);
    el.classList.add("revealed");
    if(!animated || !el.animate)return;
    // The entire record moves together, including the authors, figure and journal metrics.
    const effect=el.animate([{opacity:.32,translate:"0 6px"},{opacity:1,translate:"0 0"}],
      {delay,duration:460,easing:"cubic-bezier(.20,.62,.32,1)",fill:"backwards"});
    visits.set(el,effect);
    effect.onfinish=()=>{if(visits.get(el)===effect)visits.delete(el);};
  }
  function refreshReading(boxes,y){
    const atBottom=y+viewHeight>=pageBottom-3;
    const arrivals=[];
    for(const [el,r] of boxes){
      if(!r.height || r.bottom<=mastHeight || r.top>=viewHeight)continue;
      if(reduced.matches || el.contains(document.activeElement)){
        enterReading(el,false,0);
      }else if(!jumping && (r.top<viewHeight*.82 || atBottom)){
        arrivals.push([el,r.top,r.left]);
      }
    }
    arrivals.sort((a,b)=>a[1]-b[1]||a[2]-b[2]);
    arrivals.forEach(([el],i)=>enterReading(el,true,12+Math.min(i,2)*18));
  }
  // A complete exit past the mast or the lower edge begins a new visit.
  // Already readable records require no per-scroll measurements.
  let proximity=null,readingInset=-1;
  function observeReading(inset){
    if(inset===readingInset)return;
    readingInset=inset;
    proximity?.disconnect();
    nearReading.clear();
    proximity=new IntersectionObserver((entries,observer)=>{
      if(observer!==proximity)return;
      for(const {target,isIntersecting} of entries){
        if(isIntersecting){
          if(!target.classList.contains("revealed"))nearReading.add(target);
        }else{
          nearReading.delete(target);
          if(target.classList.contains("revealed")){
            cancelVisit(target);
            target.classList.remove("revealed");
          }
        }
      }
      schedule();
    },{rootMargin:"-"+inset+"px 0px 0px"});
    for(const el of stories)proximity.observe(el);
  }
  const badgeVisibility=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries)target.classList.toggle("rank-in-view",isIntersecting);
  });
  all(".rank[data-cas-one]").forEach(badge=>badgeVisibility.observe(badge));

  function syncArt(img){
    const src=img.getAttribute("src"),base=src.split("#")[0];
    const desired=base+(reduced.matches?"#still":"");
    if(src!==desired)img.setAttribute("src",desired);
  }


  function motion(){
    document.documentElement.classList.toggle("story-motion",!reduced.matches);
    all(artSelector+",.city img,.diagram-sides img").forEach(syncArt);
    if(reduced.matches){
      endProfileEntrance();settleRail();
      for(const fx of strokeRuns.values())fx.cancel();
      strokeRuns.clear();
      stories.forEach(cancelVisit);counters.forEach(leaveCounter);
    }
    measure();
  }
  const metricPanel=$(".metric-panel"), tiles=all("a[data-metric]",metricPanel);
  const sheet=$("#metric-detail"),closeMetric=$("#close-metric");
  const root=document.documentElement,profile=$("#profile"),poster=$(".opening-poster"),runway=$(".opening-runway");
  let coverVisible=null,openingTravel=0,profileTimer=0,focusProfile=false;
  let landingOnFragment=Boolean(location.hash && location.hash!=="#home");
  let profileVisit=false;

  function inkName(){
    // Measure the native typesetting first so resolving each letter keeps the original kerning.
    const runs=all("#hero-title .chinese-name,#hero-title .given-name,#hero-title .surname").filter(run=>run.getClientRects().length);
    const impressions=runs.map(run=>{
      const node=run.firstChild,range=document.createRange(),origin=run.getBoundingClientRect().left;
      let offset=0;
      return Array.from(node.textContent,char=>{
        range.setStart(node,offset);offset+=char.length;range.setEnd(node,offset);
        return {char,x:range.getBoundingClientRect().left-origin};
      });
    });
    const beats=[330,455,390,260,448,325,510,413,368,295,485,372,529];
    let i=0;
    runs.forEach((run,index)=>{
      const layer=document.createElement("span");
      layer.className="name-imprint";layer.ariaHidden="true";
      for(const {char,x} of impressions[index]){
        const glyph=document.createElement("i"),beat=beats[i%beats.length];
        glyph.textContent=char;glyph.style.left=x.toFixed(2)+"px";
        glyph.style.setProperty("--focus-delay",beat+"ms");
        glyph.style.setProperty("--focus-blur",(4+i%4*2)+"px");
        layer.append(glyph);i++;
      }
      run.classList.add("ink-run");run.append(layer);
    });
  }
  function endProfileEntrance(){
    if(!root.classList.contains("profile-entering"))return;
    clearTimeout(profileTimer);root.classList.remove("profile-entering");
    for(const layer of all(".name-imprint",profile)){
      layer.parentElement.classList.remove("ink-run");layer.remove();
    }
  }
  function followCover(y){
    const leaveAt=clamp(openingTravel*.18,25,58),returnAt=leaveAt*.30;
    const arrivingAtTop=jumping && jumpDestination===0;
    const visible=!landingOnFragment && (coverVisible?y<leaveAt:y<=(arrivingAtTop ? .5 : returnAt));
    if(visible!==coverVisible){
      const immediate=coverVisible===null||reduced.matches;
      const activeElement=document.activeElement;
      coverVisible=visible;
      root.classList.toggle("cover-shown",visible);
      poster.inert=!visible;profile.inert=visible;
      world.dispatchEvent(new CustomEvent("coverchange",{detail:{visible,immediate}}));
      if(visible){
        if(!sheet.hidden)hideMetric(false);
        if(profile.contains(activeElement))$(".opening-next",poster).focus({preventScroll:true});
      }else if(focusProfile || poster.contains(activeElement)){
        const title=$("#hero-title");title.tabIndex=-1;title.focus({preventScroll:true});
      }
    }
    // On the way back up, wait until the profile is in reading position. A quick
    // reversal in the same view should not restart the type or cover a selected tile.
    if(visible || y>Math.min(offsets[1]-mastHeight,openingTravel+viewHeight*.85)){
      if(profileVisit){
        profileVisit=false;endProfileEntrance();
      }
      if(visible && countedThisVisit.size)for(const el of heroCounters)leaveCounter(el);
    }else if(!profileVisit && !jumping && !landingOnFragment && y<=openingTravel+viewHeight*.32){
      profileVisit=true;
      if(!reduced.matches && sheet.hidden){
        inkName();root.classList.add("profile-entering");
        profileTimer=setTimeout(()=>{endProfileEntrance();schedule();},1690);
      }
    }
    focusProfile=false;
  }
  metricPanel.addEventListener("animationstart",event=>{
    if(event.animationName!=="glass-uncover" || coverVisible || !sheet.hidden)return;
    const value=$("[data-roll]",event.target);
    if(value && counterInView(value))rollNumber(value,620);
  });
  let sheetEffect=null;
  function openMetric(opener){
    const id=opener.dataset.metric,origin=opener.getBoundingClientRect();
    metricOpener=opener;
    for(const article of all("[data-metric-detail]",sheet))article.hidden=article.dataset.metricDetail!==id;
    for(const tile of tiles){
      tile.setAttribute("aria-expanded",String(tile===opener));tile.inert=true;
      tile.classList.toggle("selected",tile===opener);
    }
    sheet.setAttribute("aria-labelledby","metric-title-"+id);sheet.hidden=false;
    const evidence=$("[data-metric-detail]:not([hidden]) .sheet-evidence",sheet);
    evidence.scrollTop=0;
    metricPanel.classList.add("choosing");
    const end=sheet.getBoundingClientRect();
    sheetEffect?.cancel();
    if(!reduced.matches){
      const clips=[origin.top-end.top,end.right-origin.right,end.bottom-origin.bottom,origin.left-end.left].map(v=>Math.max(0,v)+"px");
      sheetEffect=sheet.animate([{clipPath:"inset("+clips.join(" ")+" round 7px)",opacity:.6},{clipPath:"inset(0 0 0 0 round 7px)",opacity:1}],
        {duration:470,easing:"cubic-bezier(.19,.77,.2,1)"});
    }
    closeMetric.focus({preventScroll:true});
    const limit=mast.offsetHeight+14;
    if(end.top<limit||end.bottom>innerHeight-14){
      const offset=end.top<limit||end.height>innerHeight-limit-14?end.top-limit:end.bottom-innerHeight+14;
      const top=window.scrollY+offset;
      window.scrollTo({top,behavior:reduced.matches?"instant":"smooth"});
    }
  }
  function hideMetric(restore=true){
    if(sheet.hidden)return;
    sheetEffect?.cancel();sheet.hidden=true;metricPanel.classList.remove("choosing");
    tiles.forEach(tile=>{tile.inert=false;tile.setAttribute("aria-expanded","false");tile.classList.remove("selected");});
    if(restore)metricOpener?.focus({preventScroll:true});metricOpener=null;
  }
  closeMetric.addEventListener("click",()=>hideMetric());


  function goTo(el,instant=false){
    if(!el)return;
    const block=el.hasAttribute("data-chapter");
    const inset=el===footer?mast.offsetHeight:block?0:mast.offsetHeight+18;
    const y=el.id==="home"?0:el===profile?openingTravel:absoluteTop(el)-inset;
    const generation=++jumpGeneration;
    clearTimeout(jumpTimer);onJumpEnd=null;jumpDestination=y;
    const done=()=>{
      if(jumpGeneration!==generation)return;
      ++jumpGeneration;onJumpEnd=null;jumpDestination=null;clearTimeout(jumpTimer);jumping=false;update();showLabel(readingStop(),840);
    };
    // Both hero views occupy the same pinned frame. A link selects its real reading
    // position immediately; the camera and type supply the visible transition.
    const insideStage=(el===profile || el.id==="home") && scrollY<=openingTravel+1;
    if(instant||reduced.matches||insideStage){
      jumping=false;
      scrollTo({top:y,behavior:"instant"});
      requestAnimationFrame(done);return;
    }
    jumping=true;clearLabel();hoverStop=null;
    onJumpEnd=done;
    window.scrollTo({top:y,behavior:"smooth"});
    jumpTimer=setTimeout(done,1040);
  }
  addEventListener("scrollend",()=>onJumpEnd?.(),{passive:true});

  function showDetail(id,opener,initial=false){
    const content=$('[data-detail="'+id+'"]',dialog);
    if(!content) return;
    if(dialog.open && dialogId===id) return;
    if(!dialog.open){
      if(initial) goTo($("#research"),true);
      savedScroll=scrollY;
      returnFocus=opener || $('.research-card[href="#research-'+id+'"]');
    }
    all("[data-detail]",dialog).forEach(v=>v.hidden=v!==content);
    dialog.setAttribute("aria-labelledby","detail-title-"+id);dialogId=id;
    const r=opener?.closest(".research-card")?.getBoundingClientRect();
    if(!dialog.open) dialog.showModal();
    document.body.classList.add("dialog-open");
    $(".dialog-scroll",dialog).scrollTop=0;$("#close-detail").focus({preventScroll:true});
    if(!reduced.matches){
      if(r){
        const clip="inset("+clamp(r.top,0,innerHeight)+"px "+clamp(innerWidth-r.right,0,innerWidth)+"px "+clamp(innerHeight-r.bottom,0,innerHeight)+"px "+clamp(r.left,0,innerWidth)+"px round 6px)";
        dialog.animate([{clipPath:clip,opacity:.7},{clipPath:"inset(0px 0px 0px 0px round 0px)",opacity:1}],{duration:610,easing:"cubic-bezier(.2,.78,.2,1)"});
      }else dialog.animate([{opacity:.25},{opacity:1}],{duration:240});
    }
  }
  function hideDetail(restore=true){
    if(!dialog.open) return;
    dialog.close();dialogId="";document.body.classList.remove("dialog-open");
    if(restore){
      window.scrollTo({top:savedScroll,behavior:"instant"});
      returnFocus?.focus({preventScroll:true});
    }
    returnFocus=null;
  }
  function closeFromControl(){
    if(history.state?.researchEntry){history.back();return;}
    history.replaceState(null,"","#research");hideDetail(true);
  }
  $("#close-detail").addEventListener("click",closeFromControl);
  dialog.addEventListener("cancel",event=>{event.preventDefault();closeFromControl();});
  function route(initial=false){
    if(!sheet.hidden) hideMetric(false);
    const key=location.hash.slice(1),match=/^research-(\d{2})$/.exec(key);
    if(initial && key==="home")return;
    if(match){showDetail(match[1],null,initial);return;}
    if(dialog.open){
      hideDetail(true);
      if(!initial) return;
    }
    if(key && document.getElementById(key)) goTo(document.getElementById(key),true);
    else if(!initial) goTo($("#home"),true);
  }
  function routeSoon(){cancelAnimationFrame(syncFrame);syncFrame=requestAnimationFrame(()=>route());}
  addEventListener("hashchange",routeSoon);addEventListener("popstate",routeSoon);
  const menu=$("#mobile-menu"),menuButton=$("summary",menu),menuList=$("nav",menu);
  const menuLinks=all("a",menuList);
  let menuEffects=[],menuRevision=0;
  function alignMenu(){
    if(menu.open)menuList.style.setProperty("--directory-trigger",menuButton.getBoundingClientRect().right+"px");
  }
  function keepMenuItemInView(link){
    const top=link.offsetTop-6,bottom=top+link.offsetHeight+12;
    if(top<menuList.scrollTop)menuList.scrollTop=top;
    else if(bottom>menuList.scrollTop+menuList.clientHeight)menuList.scrollTop=bottom-menuList.clientHeight;
  }
  function setMenu(open,restore=false){
    const revision=++menuRevision,wasOpen=menu.open;
    const layers=[menuList,...menuLinks];
    // Capture the visible state before reversing an unfinished cascade.
    const start=layers.map(el=>{
      if(!wasOpen)return {opacity:0,transform:"translateY(-7px)"};
      const style=getComputedStyle(el);return {opacity:style.opacity,transform:style.transform};
    });
    menuEffects.forEach(effect=>effect.cancel());menuEffects=[];
    if(restore)menuButton.focus({preventScroll:true});
    menuButton.setAttribute("aria-expanded",String(open));menuList.inert=!open;
    menu.classList.toggle("closing",!open);
    if(open){
      menu.open=true;alignMenu();
      const current=$("[aria-current]",menuList);
      if(current)keepMenuItemInView(current);
    }
    if(reduced.matches || !menuList.animate){
      menu.open=open;menu.classList.remove("closing");return;
    }
    for(const [i,el] of layers.entries()){
      const delay=i===0?(open?0:95):open?42+(i-1)*32:(menuLinks.length-i)*12;
      const duration=i===0?(open?240:145):open?260:120;
      const end={opacity:open?1:0,transform:open?"translateY(0)":"translateY(-6px)"};
      const effect=el.animate([start[i],end],{delay,duration,fill:"both",easing:"cubic-bezier(.24,.71,.27,1)"});
      menuEffects.push(effect);
    }
    Promise.allSettled(menuEffects.map(effect=>effect.finished)).then(()=>{
      if(revision!==menuRevision)return;
      menu.open=open;menuEffects.forEach(effect=>effect.cancel());menuEffects=[];
      menu.classList.remove("closing");
    });
  }
  menuButton.setAttribute("aria-expanded","false");
  menuButton.addEventListener("click",event=>{
    event.preventDefault();setMenu(!menu.open||menu.classList.contains("closing"));
  });
  menu.addEventListener("keydown",event=>{
    const index=menuLinks.indexOf(document.activeElement);
    if(!["ArrowUp","ArrowDown","Home","End"].includes(event.key) || (index<0 && event.target!==menuButton))return;
    event.preventDefault();
    if(!menu.open || menu.classList.contains("closing"))setMenu(true);
    const last=menuLinks.length-1;
    const next={ArrowUp:index<0?last:index-1,ArrowDown:index+1,Home:0,End:last}[event.key];
    const link=menuLinks[clamp(next,0,last)];link.focus({preventScroll:true});keepMenuItemInView(link);
  });
  addEventListener("resize",alignMenu,{passive:true});
  menu.addEventListener("focusout",event=>{
    if(menu.open && event.relatedTarget && !menu.contains(event.relatedTarget) && !menuList.inert)setMenu(false);
  });
  document.addEventListener("click",event=>{
    if(event.target.closest(".view-controls"))return;
    if(event.button===0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.target.closest(".opening-next")){
      event.preventDefault();focusProfile=true;
      if(location.hash!=="#profile")history.pushState(null,"","#profile");
      goTo(profile);return;
    }
    if(menu.open && !menuList.inert && (!menu.contains(event.target)||event.target.closest("nav a")))setMenu(false);
    const tile=event.target.closest("a[data-metric]");
    if(tile&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey){
      event.preventDefault();endProfileEntrance();openMetric(tile);return;
    }
    if(!sheet.hidden && !metricPanel.contains(event.target))hideMetric(false);
    const a=event.target.closest('a[href^="#"]');
    if(!a || !a.hash || event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const hash=a.hash,match=/^#research-(\d{2})$/.exec(hash);
    if(match){
      event.preventDefault();
      if(location.hash!==hash) history.pushState({researchEntry:true},"",hash);
      showDetail(match[1],a);return;
    }
    const target=document.getElementById(hash.slice(1));if(!target) return;
    event.preventDefault();if(dialog.open) hideDetail(false);if(!sheet.hidden)hideMetric(false);
    if(location.hash!==hash) history.pushState(null,"",hash);
    if(!target.hasAttribute("tabindex")) target.tabIndex=-1;
    target.focus({preventScroll:true});goTo(target);
  });
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape" && !sheet.hidden){event.preventDefault();hideMetric();return;}
    if(event.key===" " && event.target.matches("a[data-metric]")){event.preventDefault();openMetric(event.target);return;}
    if(event.key==="Escape" && menu.open){event.preventDefault();setMenu(false,true);}
  });
  const toggle=$(".motion-toggle"),gallery=$(".gallery");
  new IntersectionObserver(([entry])=>gallery.classList.toggle("in-view",entry.isIntersecting),{rootMargin:"100px"}).observe(gallery);
  toggle.addEventListener("click",()=>{
    const halted=gallery.classList.toggle("paused");
    toggle.setAttribute("aria-pressed",String(halted));toggle.textContent=displayMessage(halted?"继续播放":"暂停图带");
  });
  function displayMessage(zh){
    if(document.documentElement.lang!=="en")return zh;
    return ({"已复制":"Copied","请选中邮箱复制":"Select the address to copy","继续播放":"Play gallery","暂停图带":"Pause gallery","复制":"Copy"})[zh]||window.siteText(zh);
  }
  for(const button of all(".copy-mail")) button.addEventListener("click",async()=>{
    const value=button.dataset.copy;
    let ok=false;
    try{await navigator.clipboard.writeText(value);ok=true;}
    catch{
      const input=document.createElement("textarea");input.value=value;input.style.cssText="position:fixed;left:-9999px";document.body.append(input);
      input.select();try{ok=document.execCommand("copy");}catch{}input.remove();button.focus({preventScroll:true});
    }
    const msg=ok?"已复制":"请选中邮箱复制";button.dataset.copyMessage=msg;$("#copy-status").textContent=displayMessage(msg);
    $("span",button).textContent=displayMessage(msg);button.classList.add("copied");
    setTimeout(()=>{button.classList.remove("copied");delete button.dataset.copyMessage;$("span",button).textContent=displayMessage("复制");},1700);
  });
  const readingMarkers=all(".identity h1,.hero-directions,.metric-panel,main .edu-row,main .research-card,main .pub-stats,main .publication-list .paper,main .patent,main .project,main .evaluation-text,main .application,main .honor,main .talk,main .mentoring,main .reviewers,.site-footer");
  function bookmark(elements,top){
    let nearest=null,near=Infinity;
    for(const el of elements){
      const rect=el.getBoundingClientRect();
      if(!rect.height || rect.bottom<=0 || rect.top>=innerHeight)continue;
      const distance=Math.abs(rect.top-top);
      if(distance<near){near=distance;nearest={el,top:rect.top};}
    }
    return nearest;
  }
  let mainBookmark=null,panelBookmark=null;
  document.addEventListener("beforelanguagechange",()=>{
    endProfileEntrance();
    mainBookmark=coverVisible||scrollY<=openingTravel+12?null:bookmark(readingMarkers,innerHeight*.3);
    if(dialog.open && returnFocus && scrollY>=12)mainBookmark=bookmark([returnFocus],innerHeight*.3)||mainBookmark;
    panelBookmark=dialog.open?bookmark(all(".detail-article:not([hidden]) :is(h2,.method,.contributions,.paper)",dialog),innerHeight*.3):null;
    if(!sheet.hidden)mainBookmark={el:metricPanel,top:metricPanel.getBoundingClientRect().top};
  });
  function languageLayout(){
    toggle.textContent=displayMessage(gallery.classList.contains("paused")?"继续播放":"暂停图带");
    for(const button of all(".copy-mail"))$("span",button).textContent=displayMessage(button.dataset.copyMessage||"复制");
    $("#copy-status").textContent="";
    if(mainBookmark){
      const target=scrollY+mainBookmark.el.getBoundingClientRect().top-mainBookmark.top;
      window.scrollTo({top:target,behavior:"instant"});
    }
    if(dialog.open){
      savedScroll=scrollY;
      if(panelBookmark)$(".dialog-scroll",dialog).scrollTop+=panelBookmark.el.getBoundingClientRect().top-panelBookmark.top;
    }
    mainBookmark=null;panelBookmark=null;alignMenu();measure();
  }
  document.addEventListener("sitelanguagechange",languageLayout);
  reduced.addEventListener("change",motion);
  toggle.textContent=displayMessage("暂停图带");
  for(const button of all(".copy-mail"))$("span",button).textContent=displayMessage("复制");
  motion();
  if("ResizeObserver" in window)new ResizeObserver(measure).observe($("main"));
  addEventListener("pageshow",measure);
  document.fonts.ready.then(measure);
  window.addEventListener("load",()=>{
    measure();route(true);landingOnFragment=false;
    schedule();
  },{once:true});
})();
