/* CAPTURED sports simulation. Pure timelines: no DOM, canvas, storage, or shared scene state.
   Each play has a formation, independent routes, a single ball, and a timed capture window.
   Football is a fictional seven-player contact-football adaptation, not regulation passing-league 7v7. */
(function(root){
'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const duration=6.4;
const point=(x,y)=>({x,y});
const sample=(route,t)=>{
  if(t<=route[0][0])return point(route[0][1],route[0][2]);
  for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i];if(t<=b[0]){const u=clamp((t-a[0])/(b[0]-a[0]),0,1);return point(mix(a[1],b[1],u),mix(a[2],b[2],u));}}
  const p=route[route.length-1];return point(p[1],p[2]);
};
const F=[
 {name:'Quarterback pass',side:'OFFENSE',direction:'#12 · Slant pass →',kind:'slant',target:'qb',window:[2.4,3.15]},
 {name:'Sack',side:'DEFENSE',direction:'#05 · Rush QB ←',kind:'sack',target:'rush',window:[2.75,3.55]},
 {name:'Touchdown catch',side:'OFFENSE',direction:'#07 · Go route →',kind:'deep',target:'wr1',window:[3.4,4.3]},
 {name:'Interception',side:'DEFENSE',direction:'#23 · Jump route ←',kind:'pick',target:'cb1',window:[3.05,3.95]},
 {name:'Rushing play',side:'OFFENSE',direction:'#11 · Handoff / run →',kind:'run',target:'rb',window:[2.75,3.75]},
 {name:'Tackle',side:'DEFENSE',direction:'#05 · Stop RB ←',kind:'tackle',target:'rush',window:[3.0,3.9]}
];
const B=[
 {name:'Drive to the basket',side:'OFFENSE',direction:'#07 · Layup →',kind:'drive',target:'pg',window:[2.65,3.55]},
 {name:'Shot block',side:'DEFENSE',direction:'#05 · Block ←',kind:'block',target:'bigD',window:[2.5,3.4]},
 {name:'Jump shot',side:'OFFENSE',direction:'#12 · Catch & shoot →',kind:'jump',target:'sg',window:[2.5,3.3]},
 {name:'Steal',side:'DEFENSE',direction:'#23 · Steal ←',kind:'steal',target:'wingD',window:[2.55,3.4]},
 {name:'Assist',side:'OFFENSE',direction:'#11 · Pick & roll pass →',kind:'assist',target:'wing',window:[2.5,3.3]},
 {name:'Defensive rebound',side:'DEFENSE',direction:'#05 · Rebound ←',kind:'rebound',target:'bigD',window:[3.35,4.25]}
];
const colors={cbk:'#f3693b',opp:'#293747'};
const skins=['#a66b46','#75472f','#d6a17e','#986243','#c58a66','#70452e','#b68a6e'];
function createFootball(){
 const offense=[
 ['qb','12','QB',[[0,310,342],[.7,310,342],[1.7,268,342],[2.7,275,342],[4.9,282,342]]],
 ['rb','11','RB',[[0,258,380],[.7,258,380],[1.5,301,368],[2.7,380,392],[4.9,520,390]]],
 ['wr1','07','WR',[[0,380,214],[.7,380,214],[1.9,485,214],[3.4,680,270],[4.9,790,282]]],
 ['wr2','18','WR',[[0,380,468],[.7,380,468],[2.1,510,468],[3.6,595,410],[4.9,690,408]]],
 ['c','55','C',[[0,380,342],[.7,380,342],[1.7,390,342],[4.9,400,342]]],
 ['lg','64','LG',[[0,380,310],[.7,380,310],[1.7,400,310],[4.9,411,312]]],
 ['rg','72','RG',[[0,380,374],[.7,380,374],[1.7,400,374],[4.9,411,375]]]
 ];
 const defense=[
 ['rush','05','EDGE',[[0,423,310],[.7,423,310],[1.8,399,296],[3.2,330,324],[4.9,318,335]]],
 ['dt','90','DL',[[0,421,342],[.7,421,342],[1.9,400,342],[4.9,389,342]]],
 ['de','93','EDGE',[[0,423,374],[.7,423,374],[1.9,400,390],[4.9,376,387]]],
 ['cb1','23','CB',[[0,430,220],[.7,430,220],[2,531,220],[3.6,710,274],[4.9,800,290]]],
 ['cb2','24','CB',[[0,435,466],[.7,435,466],[2,560,461],[4.9,730,417]]],
 ['lb','50','LB',[[0,490,355],[.7,490,355],[2.2,455,360],[4.9,520,377]]],
 ['s','31','S',[[0,605,325],[.7,605,325],[2.5,655,292],[4.9,760,282]]]
 ];
 return {plays:F, count:14, frame(index,seconds){
 const p=F[Math.min(index,F.length-1)],t=Math.max(0,seconds)%duration,def=p.side==='DEFENSE',dir=def?-1:1;
 const routes=Object.fromEntries([...offense,...defense].map(a=>[a[0],a[3]]));
 if(p.kind==='slant'){routes.wr1=[[0,380,214],[.7,380,214],[1.65,475,214],[2.9,565,285],[4.9,750,330]];routes.cb1=[[0,430,220],[.7,430,220],[1.9,525,230],[3.3,595,300],[4.9,777,350]];}
 if(p.kind==='deep'){routes.wr1=[[0,380,214],[.7,380,214],[2,530,214],[3.85,865,214],[4.9,900,214]];routes.cb1=[[0,435,232],[.7,435,232],[2,555,236],[3.85,839,235],[4.9,875,237]];}
 if(p.kind==='pick'){routes.wr1=[[0,380,214],[.7,380,214],[1.9,480,214],[3.5,640,284],[4.9,725,305]];routes.cb1=[[0,435,223],[.7,435,223],[2,545,248],[3.5,622,278],[4.9,465,300]];}
 if(p.kind==='sack'){routes.rush=[[0,423,310],[.7,423,310],[1.5,385,273],[2.3,314,287],[3.15,278,332],[4.9,278,332]];}
 if(p.kind==='run'||p.kind==='tackle'){routes.qb=[[0,310,342],[.7,310,342],[1.55,310,365],[2.4,280,343],[4.9,280,343]];routes.rb=[[0,258,380],[.7,258,380],[1.55,319,373],[2.2,392,397],[3.45,510,400],[4.9,p.kind==='tackle'?510:735,400]];routes.rush=[[0,423,310],[.7,423,310],[1.8,435,345],[3.45,520,390],[4.9,p.kind==='tackle'?520:575,390]];routes.rg=[[0,380,374],[.7,380,374],[1.8,422,355],[3.4,484,348],[4.9,550,345]];}
 const pos=(id,at)=>{const a=sample(routes[id],at);return point(def?960-a.x:a.x,a.y)};
 const hand=(id,at)=>{const a=pos(id,at);return point(a.x+dir*19,a.y-48)};
 const ready=t>=p.window[0]&&t<=p.window[1],live=t>=1.2&&t<=4.95;
 const players=[...offense.map(a=>[a,true]),...defense.map(a=>[a,false])].map(([a,off],i)=>{
  const id=a[0],xy=pos(id,t),team=off!==def?'cbk':'opp';
  let pose=t<.7?'normal':'drive',jump=0;
  if(id==='qb')pose=t<.7?'normal':(p.kind==='run'||p.kind==='tackle')&&t>=1.2&&t<1.8?'handoff':(t>=2.3&&t<3.05&&['slant','deep','pick'].includes(p.kind))?'throw':'normal';
  if((p.kind==='deep'&&id==='wr1'||p.kind==='pick'&&id==='cb1')&&ready){pose='up';jump=12*Math.sin(Math.PI*clamp((t-p.window[0])/(p.window[1]-p.window[0]),0,1));}
  if((p.kind==='sack'||p.kind==='tackle')&&id==='rush'&&ready)pose='tackle';
  return {id,number:a[1],role:a[2],team,shirt:colors[team],skin:skins[i%skins.length],phase:i*.8,x:xy.x,y:xy.y,pose,jump,scale:.55,dir};
 });
 let ball,phase;
 const held=(id,at=t)=>({...hand(id,at),owner:id,flight:false});
 const arc=(from,to,a,b,height)=>{const u=clamp((t-a)/(b-a),0,1),A=hand(from,a),Z=hand(to,b);return {x:mix(A.x,Z.x,u),y:mix(A.y,Z.y,u)-Math.sin(Math.PI*u)*height,owner:null,flight:true};};
 if(t<.7){ball=held('c');phase='PRE-SNAP';}
 else if(t<1.05){ball=arc('c','qb',.7,1.05,5);phase='SNAP';}
 else if(p.kind==='run'||p.kind==='tackle'){
  if(t<1.38){ball=held('qb');phase='MESH';}
  else if(t<1.68){ball=arc('qb','rb',1.38,1.68,2);phase='HANDOFF';}
  else{ball=held('rb');phase=p.kind==='tackle'&&t>=3.45?'TACKLE':'RUN';}
 }else if(p.kind==='sack'){ball=held('qb');phase=t>=3.15?'SACK':'POCKET';}
 else {const release=2.65,catchAt=p.kind==='deep'?3.85:p.kind==='pick'?3.5:3.25,receiver=p.kind==='pick'?'cb1':'wr1';if(t<release){ball=held('qb');phase='DROPBACK';}else if(t<catchAt){ball=arc('qb',receiver,release,catchAt,p.kind==='deep'?82:44);phase='BALL IN AIR';}else{ball=held(receiver);phase=p.kind==='pick'?'INTERCEPTION':p.kind==='deep'?'TOUCHDOWN':'CATCH';}}
 return {play:p,t,players,ball,phase,ready,live,target:players.find(a=>a.id===p.target),lineOfScrimmage:def?580:380,firstDown:def?504:456};
 }};
}
function createBasketball(){
 const offense=[
 ['pg','07','PG',[[0,370,478],[1,430,478],[2.4,620,470],[3,795,432],[4.9,815,435]]],
 ['sg','12','SG',[[0,485,386],[1.1,545,386],[2.4,680,391],[4.9,710,393]]],
 ['wing','11','SF',[[0,490,540],[1.5,560,522],[2.6,650,512],[4.9,720,517]]],
 ['pf','34','PF',[[0,650,530],[1.6,705,500],[3,770,474],[4.9,780,460]]],
 ['big','44','C',[[0,680,414],[1.5,650,445],[2.7,760,419],[4.9,810,422]]]
 ];
 const defense=[
 ['pointD','09','PG',[[0,440,470],[1.2,500,466],[2.6,680,455],[4.9,805,452]]],
 ['guardD','24','SG',[[0,560,390],[1.5,620,399],[2.8,715,405],[4.9,735,407]]],
 ['wingD','23','SF',[[0,560,525],[1.5,605,514],[2.7,650,485],[4.9,475,476]]],
 ['postD','33','PF',[[0,725,514],[1.7,745,492],[3,805,480],[4.9,810,480]]],
 ['bigD','05','C',[[0,750,420],[1.5,760,431],[2.9,814,420],[4.9,815,421]]]
 ];
 return {plays:B,count:10,frame(index,seconds){
 const p=B[Math.min(index,B.length-1)],t=Math.max(0,seconds)%duration,def=p.side==='DEFENSE',dir=def?-1:1;
 const routes=Object.fromEntries([...offense,...defense].map(a=>[a[0],a[3]]));
 if(p.kind==='jump'){routes.pg=[[0,370,478],[1,440,478],[2,505,476],[4.9,550,475]];routes.sg=[[0,485,386],[1,585,386],[1.9,685,390],[4.9,685,390]];}
 if(p.kind==='assist'){routes.wing=[[0,490,540],[1.2,535,505],[2.2,600,478],[4.9,610,478]];routes.big=[[0,680,414],[1.4,620,465],[2.15,635,458],[3.35,790,425],[4.9,810,425]];}
 if(p.kind==='steal'){routes.pg=[[0,370,478],[1,440,478],[2.8,590,478],[4.9,625,478]];routes.wingD=[[0,560,525],[1.2,552,522],[2.8,615,485],[4.9,370,440]];}
 if(p.kind==='rebound'){routes.pg=[[0,370,478],[1,440,478],[2,550,478],[4.9,580,480]];routes.bigD=[[0,750,420],[2,770,438],[3.8,820,428],[4.9,760,433]];}
 const pos=(id,at)=>{const a=sample(routes[id],at);return point(def?960-a.x:a.x,a.y)};
 const hand=(id,at)=>{const a=pos(id,at);return point(a.x+dir*21,a.y-66)};
 const ready=t>=p.window[0]&&t<=p.window[1],live=t>=1.05&&t<=4.95;
 const players=[...offense.map(a=>[a,true]),...defense.map(a=>[a,false])].map(([a,off],i)=>{
 const id=a[0],xy=pos(id,t),team=off!==def?'cbk':'opp';let pose=t<.3?'normal':'drive',jump=0;
 const jumping=(p.kind==='drive'&&id==='pg'||p.kind==='jump'&&id==='sg'||p.kind==='block'&&(id==='bigD'||id==='pg')||p.kind==='assist'&&id==='big'&&t>=3.3||p.kind==='rebound'&&id==='bigD');
 if(jumping&&((p.kind==='assist'&&t>=3.3&&t<=4.3)||ready)){pose='up';jump=25*Math.sin(Math.PI*clamp((t-(p.kind==='assist'?3.3:p.window[0]))/(p.kind==='assist'?1:p.window[1]-p.window[0]),0,1));}
 if(p.kind==='assist'&&id==='wing'&&ready)pose='throw';
 if(p.kind==='steal'&&id==='wingD'&&ready)pose='tackle';
 return {id,number:a[1],role:a[2],team,shirt:colors[team],skin:skins[i%skins.length],phase:i*.8,x:xy.x,y:xy.y,pose,jump,scale:.8,dir};
 });
 const held=(id,dribble=false,at=t)=>{const a=hand(id,at);return {...a,y:dribble?a.y+Math.abs(Math.sin(at*10))*48:a.y,owner:id,flight:false};};
 const flight=(from,to,a,b,height,endpoint)=>{const u=clamp((t-a)/(b-a),0,1),A=hand(from,a),Z=endpoint||hand(to,b);return {x:mix(A.x,Z.x,u),y:mix(A.y,Z.y,u)-Math.sin(Math.PI*u)*height,owner:null,flight:true};};
 const hoop=point(def?100:860,296);let ball,phase='POSSESSION';
 switch(p.kind){
 case 'drive':if(t<2.95){ball=held('pg',t<2.55);phase=t<2.55?'DRIVE':'GATHER';}else if(t<3.55){ball=flight('pg','pg',2.95,3.55,75,hoop);phase='LAYUP';}else{ball={x:hoop.x,y:hoop.y+clamp((t-3.55)*90,0,125),owner:null,flight:false};phase='BASKET';}break;
 case 'block':if(t<2.65){ball=held('pg',t<2.4);phase='DRIVE';}else if(t<3.05){ball=flight('pg','bigD',2.65,3.05,35);phase='SHOT';}else{const a=hand('bigD',3.05),u=clamp((t-3.05)/.9,0,1);ball={x:a.x+dir*80*u,y:a.y-45*Math.sin(Math.PI*u)+70*u,owner:null,flight:true};phase='BLOCK';}break;
 case 'jump':if(t<1.2){ball=held('pg',true);phase='SET UP';}else if(t<1.8){ball=flight('pg','sg',1.2,1.8,10);phase='PASS';}else if(t<2.8){ball=held('sg');phase='GATHER';}else if(t<3.65){ball=flight('sg','sg',2.8,3.65,108,hoop);phase='JUMPER';}else{ball={x:hoop.x,y:hoop.y+clamp((t-3.65)*90,0,130),owner:null,flight:false};phase='BASKET';}break;
 case 'steal':if(t<2.8){ball=held('pg',true);phase='DRIBBLE';}else{ball=held('wingD',true);phase='STEAL';}break;
 case 'assist':if(t<1.15){ball=held('pg',true);phase='SET UP';}else if(t<1.7){ball=flight('pg','wing',1.15,1.7,12);phase='PASS';}else if(t<2.75){ball=held('wing',t<2.4);phase='SCREEN';}else if(t<3.35){ball=flight('wing','big',2.75,3.35,30);phase='ROLL PASS';}else if(t<3.75){ball=held('big');phase='GATHER';}else if(t<4.35){ball=flight('big','big',3.75,4.35,60,hoop);phase='FINISH';}else{ball={x:hoop.x,y:hoop.y+clamp((t-4.35)*100,0,120),owner:null,flight:false};phase='BASKET';}break;
 case 'rebound':if(t<2.6){ball=held('pg',t<2.3);phase='GATHER';}else if(t<3.3){ball=flight('pg','pg',2.6,3.3,100,hoop);phase='SHOT';}else if(t<3.8){const u=(t-3.3)/.5,Z=hand('bigD',3.8);ball={x:mix(hoop.x,Z.x,u),y:mix(hoop.y,Z.y,u)-25*Math.sin(Math.PI*u),owner:null,flight:true};phase='OFF THE RIM';}else{ball=held('bigD');phase='REBOUND';}break;
 }
 return {play:p,t,players,ball,phase,ready,live,target:players.find(a=>a.id===p.target)};
 }};
}
root.CBKSports=Object.freeze({createFootball,createBasketball,duration,footballPlays:F,basketballPlays:B});
})(typeof window==='undefined'?globalThis:window);
