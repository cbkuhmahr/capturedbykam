/* Adaptive, render-only quality controller. Shared by CAPTURED and First & Goal. */
(function(root,factory){
  const api=factory(); if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AdaptiveGraphics=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const names=['performance','high','ultra'];
  const modes=['auto',...names];
  const presets=Object.freeze({
    performance:Object.freeze({label:'Performance',density:.85,maxDPR:1,maxPixels:550000,sportsCache:.7,wideCache:.25,texture:.35,crowdStep:2,shadowLayers:1,lighting:0}),
    high:Object.freeze({label:'High',density:1,maxDPR:1.5,maxPixels:1200000,sportsCache:1,wideCache:.4,texture:1,crowdStep:1,shadowLayers:2,lighting:1}),
    ultra:Object.freeze({label:'Ultra',density:1.25,maxDPR:2,maxPixels:2200000,sportsCache:1.5,wideCache:.66,texture:1.4,crowdStep:1,shadowLayers:3,lighting:2})
  });
  const key='adaptiveGraphicsModeV1';
  const valid=value=>modes.includes(value);
  function readMode(storage){try{const value=storage.getItem(key);return valid(value)?value:'auto';}catch{return 'auto';}}
  function writeMode(storage,mode){if(valid(mode))try{storage.setItem(key,mode);}catch{}}
  function startTier(navigator={}){
    const cores=Number(navigator.hardwareConcurrency)||0, memory=Number(navigator.deviceMemory)||0;
    if(navigator.connection?.saveData||(cores&&cores<=4)||(memory&&memory<=3))return 0;
    return cores>=8&&memory>=8?2:1;
  }
  function renderSize(preset,cssWidth,dpr=1){
    // Scene coordinates always remain 960 × 600; only raster density changes.
    const ratio=1.6, width=Math.max(1,Number(cssWidth)||960);
    const pixelRatio=Math.min(preset.maxDPR,Math.max(1,Number(dpr)||1)*preset.density);
    const w=Math.min(4096,Math.sqrt(preset.maxPixels*ratio),width*pixelRatio);
    const columns=Math.max(1,Math.floor(w/8));
    return {width:columns*8,height:columns*5};
  }
  function create({mode='auto',navigator={},onChange=()=>{}}={}){
    let preference=valid(mode)?mode:'auto';
    let tier=preference==='auto'?startTier(navigator):names.indexOf(preference);
    let t0=null,count=0,total=0,work=0,slow=0,bad=0,good=0,lastChange=-Infinity,last=null;
    const state=()=>({mode:preference,tier:names[tier],preset:presets[names[tier]]});
    const resetWindow=()=>{t0=null;count=total=work=slow=0;last=null;};
    function setMode(next){
      if(!valid(next)||next===preference)return false;
      preference=next;if(next!=='auto')tier=names.indexOf(next);
      else tier=startTier(navigator);
      lastChange=-Infinity;bad=good=0;resetWindow();onChange(state());return true;
    }
    function sample(t,cost=0){
      if(preference!=='auto'||!Number.isFinite(t))return;
      if(last===null||t-last>1000||t<=last){resetWindow();last=t;t0=t;return;}
      const dt=t-last;last=t;count++;total+=dt;work+=Math.max(0,Number(cost)||0);if(dt>24)slow++;
      if(t-t0<1500||count<12)return;
      const average=total/count, expensive=work/count;
      const struggling=average>23||slow/count>.23||expensive>17;
      const smooth=average<=18.5&&slow/count<.06&&expensive<=8.5;
      bad=struggling?bad+1:0;good=smooth?good+1:0;
      let next=tier;
      if(bad>=2&&t-lastChange>=5000)next=Math.max(0,tier-1);
      else if(good>=6&&t-lastChange>=10000)next=Math.min(2,tier+1);
      resetWindow();
      if(next!==tier){tier=next;lastChange=t;bad=good=0;onChange(state());}
    }
    function suspend(){resetWindow();good=bad=0;}
    return {state,setMode,sample,suspend};
  }
  return Object.freeze({presets,modes,valid,readMode,writeMode,startTier,renderSize,create});
});
