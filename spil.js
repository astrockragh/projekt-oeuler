/* Projekt Øeuler
   Four friends at a table in Sydenden, racing through coding questions while keeping their blood alcohol on the Ballmer peak.
   One file, no build step. Sections: helpers, numbers, content, geometry, state, network, round flow, rules, abilities, bots,
   drawing, the desk (DOM), workshop, boot. Game text is Danish; comments are English. */
(()=>{'use strict';

/* ---------- small helpers ---------- */
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const rand=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];
const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const da=(v,d)=>v.toFixed(d==null?2:d).replace('.',',');           // Danish decimal comma
const R=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const r2=v=>Math.round(v*100)/100;
const SPEED=clamp(+(new URLSearchParams(location.search).get('speed'))||1,1,50);   // ?speed=10 runs the clock faster, for testing

/* ---------- the numbers (the workshop sliders change some of these) ---------- */
const P0={peak:.20,sigma:.018,height:1.6,slope:.9,floor:.25,baseTime:10,decayMin:.10,absorb:10,beer:.10,sips:12,
          cdCorrupt:60,cdAllo:20,cdDrinks:60,dragenDur:7,blackWake:.05,timeoutSips:2};
const P=Object.assign({},P0);
const SET0={pub:true,strict:false,rounds:6,blackout:2},STALL=180,GRACE=4000;
const cleanSet=v=>{v=v||{};return{pub:v.pub!==false,strict:v.strict===true,rounds:clamp(Math.round(+v.rounds)||SET0.rounds,1,10),blackout:clamp(+v.blackout||SET0.blackout,.3,5)};};   // whatever arrives from the room, the game gets sane settings   // after STALL seconds the host may end a round that has got stuck             // what the host chooses in the lobby
// The Ballmer curve: a slow decline from sober, plus a narrow spike at the peak. 1 = sober skill.
const skill=b=>Math.max(P.floor,1-P.slope*b)+P.height*Math.exp(-.5*Math.pow((b-P.peak)/P.sigma,2));
const tierOf=S=>S>=1.5?1:S<.9?3:2;                                  // 1 easy, 2 medium, 3 hard
let ZONE=.02;                                                       // half-width of the easy-task zone around the peak
function reZone(){let d=0;while(d<.3&&skill(P.peak+d+.001)>=1.5)d+=.001;ZONE=Math.max(d,.004);}

/* ---------- content ---------- */
const TITLES=['Multipla af 3 eller 5 øl','Lige Fibonacci-øl','Største primfaktor i barregningen','Det største palindrom på bonen','Mindste fælles omgang',
  'Sumkvadratdifferens efter seks øl','Den 10.001. øl','Største produkt i en kasse','Pythagoræisk tripel-sec','Summen af alle primtal før lukketid'];
const CH=[
 {id:'schauser',name:'Schauser',ini:'S',abil:'Schauser-corrupt',k:1},
 {id:'jonas',name:'Jonas',ini:'Jo',abil:'Allo!',k:1},
 {id:'johann',name:'Johann',ini:'Jh',abil:'Lav pissegode drinks',k:1},
 {id:'christian',name:'Christian',ini:'C',abil:'Lav Dragen',k:.96},    // 6'0" next to three at 6'3"
];
// The real list lives in opgaver.txt. These few are only a fallback if that file cannot be read.
let TASKS=[
 [1,'Hvordan skriver jeg noget ud på skærmen?',['print']],[1,'Jeg vil have et array fyldt med nuller.',['np.zeros']],[1,'Tegn y mod x som en kurve.',['plt.plot']],
 [2,'Jeg har brug for uniforme tilfældige tal, hvad skal jeg bruge?',['np.random.rand','np.random.uniform']],[2,'Giv mig 100 punkter jævnt fordelt mellem 0 og 1.',['np.linspace']],[2,'Lav en ny figur.',['plt.figure']],
 [3,'Find egenværdierne af min matrix.',['np.linalg.eig','np.linalg.eigvals']],[3,'Vælg x hvor betingelsen er sand, ellers y.',['np.where']],[3,'Fyld området mellem to kurver.',['plt.fill_between']],
];
function parseTasks(txt){
  const out=[];for(const line of txt.split(/\r?\n/)){const s=line.trim();if(!s||s[0]==='#')continue;const q=s.split('|').map(x=>x.trim()),tier=+q[0];
    if(q.length<3||!(tier>=1&&tier<=3)||!q[1])continue;const ans=q.slice(2).join('|').split(';').map(x=>x.trim()).filter(Boolean);if(ans.length)out.push([tier,q[1],ans]);}
  return out;
}
function stripCall(s){if(!s.endsWith(')'))return s;let d=0;for(let i=s.length-1;i>=0;i--){if(s[i]===')')d++;else if(s[i]==='('&&--d===0)return s.slice(0,i);}return s;}
const loose=s=>stripCall(s.toLowerCase().replace(/\s+/g,'')).replace(/^numpy\./,'np.').replace(/^(matplotlib\.)?pyplot\./,'plt.');
function matches(v,ans){
  if(G.set.strict)return ans.includes(v.trim());                    // strict: exactly one of the listed answers
  const n=loose(v);if(!n)return false;                              // loose: case, spaces and a trailing call are forgiven; np. and plt. are not
  return ans.some(a=>{const m=loose(a);return n===m||(m[0]==='.'&&n.length>m.length&&n.endsWith(m));});
}

/* ---------- scene geometry (logical 1200 x 540) ---------- */
const FLOOR=500,DOOR=236,TABLE={x1:188,x2:772,y:380,th:24},PAINT={x:300,y:18,w:360,h:160},NOTE={x:36,y:46,w:182,h:100};
const D={head:21,torso:78,ua:42,fa:42,th:55,sh:65},LW=3.4,standY=k=>FLOOR-(D.th+D.sh)*(k||1);
const SEAT=[
 {kind:'side',dir:1,x:140,hipY:429,lap:{x:270,y:352},bottle:{x:304,y:TABLE.y},label:{x:118,y:268},say:-1},
 {kind:'front',x:392,shY:304,lap:{x:392,y:358},bottle:{x:336,y:TABLE.y},label:{x:388,y:220},say:-1},
 {kind:'front',x:568,shY:304,lap:{x:568,y:358},bottle:{x:624,y:TABLE.y},label:{x:564,y:220},say:1},
 {kind:'side',dir:-1,x:820,hipY:429,lap:{x:690,y:352},bottle:{x:656,y:TABLE.y},label:{x:846,y:268},say:1},
];
const BURSTS=[[2.2,3.2],[3.6,4.5]];                                  // when Christian is busy outside (seconds into Dragen)

/* ---------- state ---------- */
const G={t:0,mode:'home',code:'',uid:'',me:-1,seats:[null,null,null,null],pres:{},hostUid:'',set:Object.assign({},SET0),conn:false,loaded:[false,false,false,false],presOk:false,gone:{},giveTry:'',giveAt:0,
  g:{ph:'lobby',gid:0},_g:null,phase:'lobby',round:0,need:2,order:[],tPhase:0,playKey:'',endAt:0,players:[],fx:[],timers:[],picks:[],
  note:'',noteAt:-9,active:false,auto:false,manual:false,flip:false,shakeUntil:0,axis:.5,axisC:.5};
// One clock for everybody: seconds since the room was created, on the server's time when online.
const clock={base:Date.now(),off:0,speed:1,man:0,t(){return G.manual?this.man:(Date.now()+this.off-this.base)/1000*this.speed;}};
const online=()=>G.mode==='online';
const isHost=()=>!online()||G.hostUid===G.uid;
// Is this person at the table? A dropped connection gets GRACE milliseconds before a bot sits in (and before anyone else may take the seat).
function here(u){
  if(!u)return false;if(!G.presOk||G.pres[u]){delete G.gone[u];return true;}
  const now=performance.now();if(!G.gone[u])G.gone[u]=now;return now-G.gone[u]<GRACE;
}
const present=i=>here(G.seats[i]);
function coordUid(){if(here(G.hostUid))return G.hostUid;const us=Object.keys(G.pres).sort();return us[0]||G.uid;}
const amCoord=()=>!online()||coordUid()===G.uid;                     // the coordinator runs the bots and moves the game from phase to phase
const isBot=p=>p.i!==G.me||G.auto;
const busy=p=>!!(p.act&&p.act.busy&&G.t<p.act.t0+p.act.dur);
const pend=p=>{if(!p.local)return p.pe||0;let s=0;for(const k of p.intakes)s+=k.amt*clamp(1-(G.t-k.t0)/P.absorb,0,1);return s;};
const shown=p=>G.set.pub||p.i===G.me;                                // may I see this player's promille?
const after=(s,fn)=>G.timers.push({t:G.t+s,fn});
const fx=o=>{if(o.t0==null)o.t0=G.t;G.fx.push(o);return o;};
const note=s=>{G.note=s;G.noteAt=G.t;};
const subj=p=>p.i===G.me?'Du':p.ch.name,obj=p=>p.i===G.me?'dig':p.ch.name;
const listDa=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' og '+a[a.length-1];
function say(p,text,size){const s=SEAT[p.i],h=p._head||{x:s.label.x,y:s.label.y+56};fx({type:'float',text,x:h.x+s.say*62,y:h.y-4,dur:1.2,size:size||16});}

function mkPlayer(i){
  return{i,ch:CH[i],k:CH[i].k,local:false,ep:0,bac:0,bacT:0,pe:0,intakes:[],queue:0,progress:0,done:false,doneAt:-9,st:'idle',task:null,used:new Set(),
    distractedUntil:0,cdUntil:0,act:null,drink:null,dragen:null,asleep:false,bottle:P.sips,lastKey:-9,lastSip:-9,msg:'',_head:null,n:[0,0,0],seen:null,_pub:'',_pubAt:0,
    stats:{alc:0,wrong:0,peak:0,first:0,to:0},
    ai:{base:rand(5.6,6.8),err:rand(.1,.2),target:pick([.2,.212,.188,.2]),slop:rand(.004,.012),sipT:rand(.3,1),tNext:0,tSolve:0,tErr:Infinity,chk:1}};
}
function resetPlayers(){G.players=CH.map((c,i)=>mkPlayer(i));G.fx=[];G.timers=[];G.picks=[];relocalize();}
// A player is "local" when this browser simulates it: my own figure, plus every bot and every absent friend if I am the coordinator.
// Each figure carries an epoch that goes up whenever somebody new picks it up; a newer epoch always wins, so a figure is never played from two places for long.
// A coordinator sitting in for a friend keeps the figure until that friend has picked it up again (seen in the players listener).
function relocalize(){
  for(const p of G.players){const mine=p.i===G.me,sub=!mine&&amCoord()&&(!present(p.i)||p.local),now=(!online()||mine||sub)&&(!online()||G.loaded[p.i]);if(now&&!p.local)takeover(p);p.local=now;}
  if(online()&&G.conn&&G.presOk&&G.hostUid!==G.uid&&!here(G.hostUid)&&amCoord())net.setHost(G.uid);        // the host is gone: the coordinator inherits the room
}
function takeover(p){p.ep++;p.task=null;if(p.st==='task')p.st='between';p.bac=p.bacT||p.bac;p.intakes=p.pe>.0005?[{amt:p.pe,t0:G.t}]:[];if(p.act&&p.act.busy)p.act=null;p.dragen=null;p.ai.tNext=G.t+rand(.6,1.4);p._pub='';}

/* ---------- network: the same calls work alone (applied directly) and online (through Firebase) ---------- */
let FB=null,DB=null,unsub=[];
const fail=e=>{try{console.warn('Øeuler net:',e&&e.message||e);}catch(x){}};
const RR=p=>FB.ref(DB,'rooms/'+G.code+(p?'/'+p:''));
const safe=pr=>Promise.resolve(pr).catch(fail);
function applyPatch(o,patch){for(const k in patch){const parts=k.split('/');let t=o;for(let i=0;i<parts.length-1;i++){if(t[parts[i]]==null||typeof t[parts[i]]!=='object')t[parts[i]]={};t=t[parts[i]];}
  if(patch[k]===null)delete t[parts[parts.length-1]];else t[parts[parts.length-1]]=patch[k];}return o;}
const net={
  emit(e){if(online())safe(FB.push(RR('ev'),e));else onEvent(e);},
  setGame(o){if(online())safe(FB.set(RR('game'),o));else{G.g=o;onGame();}},
  patchGame(pt){if(online())safe(FB.update(RR('game'),pt));else{applyPatch(G.g,pt);onGame();}},
  give(st,rec){
    if(online())safe(FB.runTransaction(RR('game/gifts/'+st),cur=>cur?undefined:rec,{applyLocally:false}));
    else{if(!G.g.gifts)G.g.gifts={};if(!G.g.gifts[st]){G.g.gifts[st]=rec;onGame();}}},
  finish(seat){const s=String(seat);
    if(online())safe(FB.runTransaction(RR('game/ord'),cur=>{cur=cur||'';if(cur.includes(s)||cur.length>=3)return;return cur+s;},{applyLocally:false}));
    else{const o=G.g.ord||'';if(!o.includes(s)&&o.length<3){G.g.ord=o+s;onGame();}}},
  pub(i,s){if(online())safe(FB.set(RR('players/'+i),s));},
  clearEvents(){if(online())safe(FB.remove(RR('ev')));},
  wipePlayers(){if(online())safe(FB.remove(RR('players')));},
  setSettings(s){if(online())safe(FB.update(RR('meta'),{set:s}));else{G.set=s;syncSettings();}},
  setHost(u){if(online())safe(FB.update(RR('meta'),{h:u}));},
};
async function loadFb(){
  if(FB)return;const cfg=window.OEULER_FIREBASE;if(!cfg)throw new Error('noconfig');if(!cfg.databaseURL)throw new Error('nourl');
  const m=await import('./lib/firebase-rtdb.js');DB=m.getDatabase(m.initializeApp(cfg));FB=m;
  FB.onValue(FB.ref(DB,'.info/serverTimeOffset'),s=>{clock.off=s.val()||0;});
  FB.onValue(FB.ref(DB,'.info/connected'),s=>{G.conn=!!s.val();if(G.conn&&online())hello();});
}
// "I am here", withdrawn by the server when my line dies. One entry per connection: a line that the server only gives up on later
// can then remove nothing but its own entry, never the one a newer connection has written.
function hello(){const pr=FB.push(RR('pres/'+G.uid));safe(FB.onDisconnect(pr).remove());safe(FB.set(pr,true));}
const CODE='ABCDEFGHJKLMNPQRSTUVWXYZ',randCode=()=>Array.from({length:4},()=>pick(CODE)).join('');
async function createRoom(){
  await loadFb();
  for(let k=0;k<6;k++){const code=randCode(),now=Date.now()+clock.off;
    const r=await FB.runTransaction(FB.ref(DB,'rooms/'+code),cur=>{if(cur&&cur.meta&&now-cur.meta.c<12*36e5)return;        // a code is free again after twelve hours
      return{meta:{c:FB.serverTimestamp(),h:G.uid,sp:SPEED,set:Object.assign({},G.set)},game:{ph:'lobby',gid:0}};},{applyLocally:false});
    if(r.committed)return joinRoom(code);}
  throw new Error('nocode');
}
async function joinRoom(code){
  await loadFb();code=String(code).toUpperCase();
  const ms=await FB.get(FB.ref(DB,'rooms/'+code+'/meta'));if(!ms.exists())throw new Error('noroom');
  leaveRoom();Object.assign(P,P0);syncLab();const m=ms.val();G.mode='online';G.code=code;clock.base=+m.c||Date.now();clock.speed=clamp(+m.sp||1,1,50);G.hostUid=m.h||'';G.set=cleanSet(m.set);
  G.t=clock.t();G.me=-1;G.seats=[null,null,null,null];G.pres={};G.presOk=false;G.gone={};G.loaded=[false,false,false,false];G.g={ph:'lobby',gid:0};G._g=null;G.phase='lobby';G.playKey='';resetPlayers();
  if(G.conn)hello();
  const gs=await FB.get(RR('game'));G.g=gs.val()||{ph:'lobby',gid:0};onGame();           // know the game before the players' snapshots arrive
  unsub=[
    FB.onValue(RR('meta'),x=>{const v=x.val()||{};G.hostUid=v.h||'';G.set=cleanSet(v.set);relocalize();syncSettings();}),
    FB.onValue(RR('seats'),x=>{const v=x.val()||{};G.seats=[0,1,2,3].map(i=>(v[i]&&v[i].u)||null);G.me=G.seats.indexOf(G.uid);relocalize();}),
    FB.onValue(RR('pres'),x=>{G.pres=x.val()||{};G.presOk=true;relocalize();}),
    FB.onValue(RR('game'),x=>{G.g=x.val()||{ph:'lobby',gid:0};onGame();}),
    ...[0,1,2,3].map(i=>FB.onValue(RR('players/'+i),x=>{const p=G.players[i],v=x.val();
      const mine=i===G.me,owner=G.seats[i],other=p.local&&v&&v.w!==G.uid&&v.g===(G.g.gid||0),e=v?v.e||0:0;
      // Somebody else is playing a figure I am playing. A newer epoch wins: a bot that sat in while my line was down, or the friend I was sitting in for (who also wins a tie).
      const newer=other&&(e>p.ep||(!mine&&e===p.ep&&v.w===owner));
      if(newer){p.local=false;p.seen=null;}else if(other&&(mine||v.w===owner))p._pub='';      // theirs is older than mine: show them mine again
      if(!p.local)applySnap(p,v);
      if(newer||!G.loaded[i]){G.loaded[i]=true;relocalize();}})),
    FB.onChildAdded(FB.query(RR('ev'),FB.limitToLast(20)),x=>onEvent(x.val())),
  ];
  try{history.replaceState(null,'','#'+code);}catch(e){}
}
function leaveRoom(){
  for(const u of unsub)try{u();}catch(e){}unsub=[];
  if(online()&&FB){if(G.me>=0&&G.g.ph==='lobby')safe(FB.set(RR('seats/'+G.me),null));safe(FB.remove(RR('pres/'+G.uid)));}
  G.mode='home';G.code='';G.me=-1;G.seats=[null,null,null,null];G.pres={};G.presOk=false;G.gone={};G.hostUid='';G.g={ph:'lobby',gid:0};G._g=null;G.phase='lobby';G.playKey='';showOver(false);resetPlayers();
}
async function claim(i){
  if(!online()){G.me=i;resetPlayers();return;}
  const old=G.me,r=await FB.runTransaction(RR('seats/'+i),cur=>{if(cur===null)return{u:G.uid};if(cur.u===G.uid)return cur;if(!G.pres[cur.u])return{u:G.uid};return;},{applyLocally:false});
  if(r.committed&&old>=0&&old!==i)safe(FB.set(RR('seats/'+old),null));
}
function enterSolo(){leaveRoom();G.mode='solo';if(!G.manual){clock.base=Date.now();clock.speed=1;}G.t=clock.t();G.me=3;resetPlayers();onGame();}

// What each browser tells the others about the figures it simulates, a few times a second.
function snap(p){
  return{w:G.uid,e:p.ep,g:G.g.gid||0,r:G.round,b:+p.bac.toFixed(3),pe:+pend(p).toFixed(3),pr:p.progress,st:p.st,d:p.done?1:0,da:r2(p.doneAt),bo:p.bottle,sl:p.asleep?1:0,
    a:p.act?{y:p.act.type,t:r2(p.act.t0),d:p.act.dur,b:p.act.busy?1:0}:null,k:p.drink?{y:p.drink.kind,t:r2(p.drink.t0),d:p.drink.dur}:null,
    di:r2(p.distractedUntil),cd:r2(p.cdUntil),n:p.n.slice(),s:[r2(p.stats.alc),p.stats.wrong,Math.round(p.stats.peak),p.stats.first,p.stats.to]};
}
function applySnap(p,v){
  if(!v||v.g!==(G.g.gid||0)||(v.e||0)<p.ep)return;p.ep=v.e||0;const same=v.r===G.round;
  p.bacT=v.b;p.pe=v.pe||0;p.bottle=v.bo;p.asleep=!!v.sl;p.cdUntil=v.cd||0;p.distractedUntil=v.di||0;
  p.progress=same?v.pr:0;p.done=same&&!!v.d;p.doneAt=v.da;p.st=same?v.st:'idle';
  p.act=v.a?{type:v.a.y,t0:v.a.t,dur:v.a.d,busy:!!v.a.b}:null;p.drink=v.k?{kind:v.k.y,t0:v.k.t,dur:v.k.d}:null;p.dragen=p.act&&p.act.type==='dragen'?{view:true}:null;
  const n=v.n||[0,0,0];if(p.seen){if(n[0]>p.seen[0])say(p,'rigtigt');if(n[1]>p.seen[1])say(p,'forkert!');if(n[2]>p.seen[2])say(p,'tiden gik');}p.seen=n.slice();p.n=n.slice();
  if(v.s){p.stats.alc=v.s[0];p.stats.wrong=v.s[1];p.stats.peak=v.s[2];p.stats.first=v.s[3];p.stats.to=v.s[4];}
}
function pubStep(){
  if(!online()||!G.conn)return;const now=performance.now(),gap=220/clock.speed;
  for(const p of G.players){if(!p.local)continue;const s=snap(p),j=JSON.stringify(s),back=p.i!==G.me&&G.seats[p.i]&&present(p.i)&&now-p._pubAt>1500;       // "back": its owner has returned, so keep offering the figure until they take it
    if((j!==p._pub||back)&&now-p._pubAt>gap){p._pub=j;p._pubAt=now;net.pub(p.i,s);}}
}

/* ---------- round flow: one shared "game" record drives every browser ---------- */
function onGame(){
  const g=G.g,first=!G._g,prev=G._g||{};
  G.round=g.r||0;G.need=G.round+1;G.order=String(g.ord||'').split('').map(Number);
  if(g.ph==='lobby'){if(prev.ph&&prev.ph!=='lobby')resetPlayers();}
  else{
    if(prev.ph&&(g.gid!==prev.gid||prev.ph==='lobby'))resetPlayers();                                   // a new game: everyone starts sober
    if(g.ph==='round'&&(prev.ph!=='round'||g.r!==prev.r||g.gid!==prev.gid)){                            // a new problem
      for(const p of G.players){p.progress=0;p.done=false;p.task=null;p.st='idle';p.msg='';p.distractedUntil=0;}G.endAt=0;G.picks=[];needFocus=true;
      if(G.active&&G.me>=0&&prev.ph&&(prev.ph==='lobby'||g.gid!==prev.gid))try{window.scrollTo({top:0,behavior:reduce?'auto':'smooth'});}catch(e){}}      // a new game: bring the table back into view
    if(g.ph==='end'&&prev.ph!=='end'){for(const p of G.players)if(p.local){if(!G.order.includes(p.i)){p.st='lost';p.task=null;}if(G.order[0]===p.i)p.stats.first++;}G.picks=[];}
    if(g.ph==='end'&&!first){const seen=(prev.ph==='end'&&prev.gid===g.gid&&prev.r===g.r&&prev.gifts)||{};for(const k of [0,1]){const gf=g.gifts&&g.gifts[k];if(gf&&!seen[k])playGift(gf);}}
  }
  if(g.ph==='over'&&prev.ph!=='over')showOver(true);else if(g.ph!=='over'&&prev.ph==='over')showOver(false);
  G._g=JSON.parse(JSON.stringify(g));endKey='';derivePhase();
}
function derivePhase(){
  const g=G.g;let ph='lobby';
  if(g.ph==='round')ph=G.t<g.t0+3?'countdown':'play';else if(g.ph==='end')ph='roundEnd';else if(g.ph==='over')ph='over';
  if(ph!==G.phase){G.phase=ph;G.tPhase=ph==='play'?g.t0+3:ph==='countdown'?g.t0:(g.te||G.t);}
  if(ph==='play'){
    const key=(g.gid||0)+':'+g.r;if(G.playKey!==key){G.playKey=key;if(G.t-g.t0-3<1.5)fx({type:'float',text:'Kod!',x:PAINT.x+PAINT.w/2,y:PAINT.y+PAINT.h/2+28,dur:.8,size:80,rise:0});}
    for(const p of G.players)if(p.local&&p.st==='idle'){if(busy(p)||p.asleep){p.st='between';p.ai.tNext=G.t+.5;}else beginTask(p);}
  }
}
function startGame(){if(!isHost())return;net.wipePlayers();net.clearEvents();net.setGame({gid:(G.g.gid||0)+1,ph:'round',r:1,t0:r2(G.t+.6),ord:''});}
function startRound(r){net.clearEvents();net.setGame({gid:G.g.gid||0,ph:'round',r,t0:r2(G.t+.4),ord:''});}
function endRound(){net.patchGame({ph:'end',te:r2(G.t),gifts:null,tn:null});}
// Where the handing-out stands: 0 = first place is choosing two, 1 = second place is choosing one, 2 = done. Read off the gift records, so every browser agrees.
function giftStage(g){const gf=g.gifts||{},n=String(g.ord||'').length;if(!n)return 2;if(!gf[0])return 0;return n<2||gf[1]?2:1;}
function giftClock(g){const gf=g.gifts||{},st=giftStage(g),last=gf[1]||gf[0];return{st,ta:st===1?gf[0].t+2:(g.te||0)+1.7,tn:g.tn!=null?g.tn:last?last.t+7:(g.te||0)+5};}
function coordStep(){                    // only the coordinator's browser runs this
  const g=G.g,t=G.t;
  if(g.ph==='round'){if(G.order.length>=3&&!G.endAt)G.endAt=t+.9;if(G.endAt&&t>=G.endAt){G.endAt=0;endRound();}}
  else if(g.ph==='end'){const c=giftClock(g);if(c.st>=2&&t>=c.tn){if(G.round>=G.set.rounds)net.patchGame({ph:'over',te:r2(t)});else startRound(G.round+1);}}
}
// Handing out beers: first place gives two, second place gives one. Bots choose by themselves; a friend who stalls is helped after 25 seconds.
function giveStep(){
  const g=G.g;if(g.ph!=='end')return;const c=giftClock(g),st=c.st;if(st>1)return;const giver=G.players[G.order[st]];if(!giver)return;
  if(giver.local&&isBot(giver)){if(G.t>=c.ta)doGive(giver,autoTargets(giver,st?1:2),st);}
  else if(amCoord()&&G.t>=c.ta+25)doGive(giver,autoTargets(giver,st?1:2),st);
}
// A bot's beers are a weighted draw: sitting on the peak makes you twice as likely a target as being far from it, but nobody is safe.
function autoTargets(giver,n){
  const pool=G.players.filter(q=>q!==giver).map(q=>[q,1+clamp(1-Math.abs(q.bac+pend(q)-P.peak)/.2,0,1)]),out=[];
  while(out.length<n&&pool.length){let r=Math.random()*pool.reduce((a,q)=>a+q[1],0),k=0;while(k<pool.length-1&&(r-=pool[k][1])>0)k++;out.push(pool.splice(k,1)[0][0]);}
  return out;
}
function doGive(giver,targets,st){
  const g=G.g;if(g.ph!=='end'||giftStage(g)!==st||!targets.length)return;
  const key=(g.gid||0)+':'+g.r+':'+st,now=performance.now();if(G.giveTry===key&&now-G.giveAt<3000)return;G.giveTry=key;G.giveAt=now;       // one attempt at a time
  net.give(st,{f:giver.i,to:targets.map(q=>q.i).join(''),t:r2(G.t)});
}
// Every browser shows the bottles flying; whoever simulates the receiver makes them drink. A beer handed over is downed in one go.
function playGift(gf){
  const p=G.players[gf.f];if(!p||gf.t<G.t-12)return;
  String(gf.to).split('').forEach((d,k)=>{const to=G.players[+d];if(!to)return;const a=SEAT[p.i].bottle,b=SEAT[to.i].bottle,w=Math.max(0,gf.t+k*.35-G.t);
    after(w,()=>fx({type:'toss',a:{x:a.x,y:a.y-52},b:{x:b.x+SEAT[to.i].say*18,y:b.y-4},dur:.7,arc:90,kind:'bottle'}));
    after(w+.7,()=>{if(!to.asleep&&!to.dragen)say(to,'+1 øl');if(to.local)drinkWhole(to,'chug');});});
}

/* ---------- rules: tasks, sips, promille ---------- */
function beginTask(p){
  const S=skill(p.bac),tier=tierOf(S);
  let pool=TASKS.filter((q,k)=>q[0]===tier&&!p.used.has(k));
  if(!pool.length){TASKS.forEach((q,k)=>{if(q[0]===tier)p.used.delete(k);});pool=TASKS.filter(q=>q[0]===tier);}
  const q=pick(pool);p.used.add(TASKS.indexOf(q));
  p.task={prompt:q[1],answers:q[2],tier,t0:G.t,T:P.baseTime*S};p.st='task';p.msg='';
  if(isBot(p))planBot(p);else{inp.value='';focusInput();}
}
function solve(p){
  p.progress++;p.n[0]++;p.task=null;say(p,'rigtigt');
  if(p.progress>=G.need){p.done=true;p.doneAt=G.t;p.st='done';net.finish(p.i);}
  else{p.st='between';p.msg='Rigtigt.';p.ai.tNext=G.t+rand(.45,1.1);}
}
function wrong(p){p.stats.wrong++;p.n[1]++;sip(p);say(p,'forkert!');if(p.i===G.me)note('Forkert. Du tager en tår.');}
function timeout(p){
  p.task=null;p.st='between';p.stats.to++;p.n[2]++;for(let k=0;k<P.timeoutSips;k++)sip(p);
  p.msg='Tiden gik. Det kostede to tåre.';p.ai.tNext=G.t+rand(.4,.9);say(p,'tiden gik');if(p.i===G.me)inp.value='';
}
function sip(p){
  if(p.dragen||p.asleep)return;
  p.intakes.push({amt:P.beer/P.sips,t0:G.t});p.stats.alc+=1/P.sips;p.bottle--;
  if(p.bottle<=0){p.bottle=P.sips;const b=SEAT[p.i].bottle;fx({type:'float',text:'psst',x:b.x,y:b.y-46,dur:.8,size:13});}
  if(!(p.drink&&p.drink.kind!=='sip'))p.drink={kind:'sip',t0:G.t,dur:.85};
}
// A whole unit at once: a beer someone handed you, or one of Johann's drinks. If you are outside or asleep it waits on the table.
function drinkWhole(p,kind){
  if(p.dragen||p.asleep){p.queue++;return;}
  p.intakes.push({amt:P.beer,t0:G.t});p.stats.alc+=1;p.drink={kind,t0:G.t,dur:kind==='chug'?2.4:1.5};
}
function flushQueue(p){while(p.queue>0&&!p.asleep&&!p.dragen){p.queue--;drinkWhole(p,'chug');}}
function updBac(p,dt){
  if(p.dragen){p.bac=p.dragen.b0*(1-.5*clamp((G.t-p.dragen.t0)/P.dragenDur,0,1));return;}
  let add=0;const t1=G.t,t0=t1-dt;
  p.intakes=p.intakes.filter(k=>{const b=k.t0+P.absorb,ov=Math.max(0,Math.min(t1,b)-Math.max(t0,k.t0));add+=k.amt*ov/P.absorb;return t1<b;});
  p.bac=Math.max(0,p.bac+add-P.decayMin/60*dt*(p.asleep?2:1));       // asleep you burn twice as fast
}
function sleepCheck(p){
  if(!p.asleep&&p.bac>G.set.blackout&&!p.dragen){p.asleep=true;p.task=null;if(p.st==='task')p.st='between';p.act=null;p.drink=null;
    if(p.i===G.me){note('Du er gået kold. Du sover, til du er under '+da(G.set.blackout-P.blackWake)+' promille.');inp.value='';}}
  else if(p.asleep&&p.bac<G.set.blackout-P.blackWake){p.asleep=false;p.msg='Du er vågen igen.';p.ai.tNext=G.t+1;flushQueue(p);if(p.i===G.me)note('Du er vågen igen.');}
}

/* ---------- abilities ---------- */
function canUse(p){
  if(p.asleep||busy(p)||G.t<p.cdUntil)return false;
  if(p.ch.id==='christian')return(G.phase==='play'||G.phase==='countdown')&&p.bac>P.peak;     // any time, as long as he is over the peak: mid-task, after finishing, during the countdown
  return G.phase==='play'&&G.t>=p.distractedUntil;                                              // any time during a problem: mid-task (your clock keeps running) or after finishing. Only Allo! locks it
}
// The figure doing it changes its own state here and tells everyone; what it does to the others happens in onEvent, in each browser.
function useAbility(p,target,force){
  if(!force&&!canUse(p))return false;const id=p.ch.id,t=G.t,mine=p.i===G.me,e={f:p.i,t:r2(t),gid:G.g.gid||0};
  if(id==='schauser'){
    if(!target)return false;p.act={type:'cast',t0:t,dur:1.3,busy:true};p.cdUntil=t+P.cdCorrupt;p.ai.tNext=t+1.5;
    e.y='corrupt';e.to=target.i;e.hit=(force?(G.flip=!G.flip):Math.random()<.5)?1:0;
  }else if(id==='jonas'){
    p.act={type:'allo',t0:t,dur:1.6,busy:true};p.cdUntil=t+P.cdAllo;p.ai.tNext=t+1.8;e.y='allo';
  }else if(id==='johann'){
    p.act={type:'bar',t0:t,dur:5,busy:true};p.cdUntil=t+P.cdDrinks;p.ai.tNext=t+5.6;e.y='drinks';if(mine)note('Du blander drinks. Det tager 5 sekunder.');
  }else{
    p.task=null;if(!p.done&&p.st==='task')p.st='between';
    p.act={type:'dragen',t0:t,dur:P.dragenDur,busy:true};p.dragen={b0:p.bac,t0:t};p.intakes=[];p.drink=null;p.msg='Du er tilbage.';p.ai.tNext=t+P.dragenDur+.5;e.y='dragen';
    if(mine){note('Du går udenfor og laver Dragen.');inp.value='';}
    after(P.dragenDur,()=>{p.dragen=null;flushQueue(p);});
  }
  net.emit(e);return true;
}
function onEvent(e){
  if(!e||typeof e.t!=='number'||e.gid!==(G.g.gid||0)||e.t<G.t-12)return;        // ignore leftovers from earlier
  const p=G.players[e.f],dl=s=>Math.max(0,e.t+s-G.t),me=G.me;if(!p)return;
  if(e.y==='allo'){
    const s=SEAT[p.i];fx({type:'bubble',text:'ALLO!',x:s.x+16,y:126,t0:e.t,dur:1.6,size:78,tail:{x:s.x+12,y:212}});G.shakeUntil=e.t+.45;
    for(const o of G.players){if(o===p)continue;o.distractedUntil=e.t+5;if(o.local){o.ai.tSolve+=5;o.ai.tNext+=5;if(o.ai.tErr<Infinity)o.ai.tErr+=5;}}
    if(me>=0)note(me===p.i?'Allo! De andre er distraheret i 5 sekunder.':p.ch.name+' råber Allo! Du er distraheret i 5 sekunder.');
  }else if(e.y==='corrupt'){
    const tg=G.players[e.to];if(!tg)return;const L=SEAT[tg.i].lap;
    after(dl(.75),()=>fx({type:'bolt',a:SEAT[p.i].lap,b:L,dur:.45}));
    after(dl(1.2),()=>{
      if(e.hit&&!tg.done&&G.phase==='play'){
        if(tg.local)tg.progress=0;if(!busy(tg))tg.act={type:'despair',t0:G.t,dur:2};
        fx({type:'glitch',seat:tg.i,dur:2.2});fx({type:'shards',x:SEAT[tg.i].label.x,y:SEAT[tg.i].label.y+12,n:10,dur:.9});fx({type:'float',text:'korrupt!',x:L.x,y:L.y-52,dur:1.6,size:19});
        if(tg.i===me)note('Schauser-corrupt ramte dig. Dit fremskridt på problemet er væk.');else if(p.i===me)note('Det lykkedes. '+tg.ch.name+' starter forfra på problemet.');
      }else{
        fx({type:'puff',x:L.x,y:L.y-16,dur:.5});fx({type:'float',text:'pfft',x:L.x,y:L.y-52,dur:1,size:17});
        if(tg.i===me)note('Schauser prøvede at korrumpere dig. Det mislykkedes.');else if(p.i===me)note('Det mislykkedes.');
      }});
  }else if(e.y==='drinks'){
    after(dl(5),()=>{for(const o of G.players){const b=SEAT[o.i].bottle;fx({type:'toss',a:{x:SEAT[p.i].x,y:270},b:{x:b.x+SEAT[o.i].say*18,y:b.y-2},dur:.6,arc:70,kind:'glass'});}});
    after(dl(5.6),()=>{for(const o of G.players){if(!o.asleep&&!o.dragen)say(o,'skål');if(o.local)drinkWhole(o,'glass');}
      if(me>=0)note(me===p.i?'Skål. Alle har fået en hel genstand.':p.ch.name+' har lavet pissegode drinks. Alle drikker en hel genstand.');});
  }else if(e.y==='dragen'){
    for(const b of BURSTS)after(dl(b[0]),()=>fx({type:'float',text:'BLÆÆÆRGH',x:1090,y:268,dur:1,size:22,rise:12}));
  }
}

/* ---------- bots (also stand in for a friend who has dropped out) ---------- */
function planBot(p){
  const a=p.ai,S=skill(p.bac),tier=p.task.tier,solveT=a.base*[0,.7,1,1.2][tier]/Math.pow(clamp(S,.6,2.4),.3)*rand(.7,1.25);
  const pErr=clamp(a.err*(.6+.4*tier)/clamp(S,.6,2),0,.6),err=Math.random()<pErr;
  a.tErr=err?G.t+solveT*rand(.45,.7):Infinity;a.tSolve=G.t+solveT+(err?rand(1,1.8):0);
}
// A bot only starts a task it expects to finish in time. Otherwise it waits, because the pause is free and a timeout costs two sips.
function botReady(p){const S=skill(p.bac);return p.ai.base*[0,.7,1,1.2][tierOf(S)]/Math.pow(clamp(S,.6,2.4),.3)*1.05<P.baseTime*S;}
function botAbility(p){
  if(!canUse(p))return false;const id=p.ch.id,others=G.players.filter(o=>o!==p&&!o.done);
  if(id==='schauser'){const tg=others.filter(o=>o.progress>=1).sort((a,b)=>b.progress-a.progress)[0];if(tg&&tg.progress>=p.progress&&Math.random()<.6)return useAbility(p,tg);}
  else if(id==='jonas'){if(others.filter(o=>o.st==='task').length>=2&&Math.random()<.55)return useAbility(p);}
  else if(id==='johann'){if(p.bac+pend(p)<P.peak-.06&&Math.random()<.5)return useAbility(p);}
  return false;
}
function botStep(p,dt){
  const a=p.ai,ph=G.phase;if(ph==='lobby'||ph==='over'||p.asleep)return;
  a.sipT-=dt;if(a.sipT<=0){a.sipT=rand(.55,.95);if(!p.dragen&&!(p.act&&p.act.type==='bar')&&p.bac+pend(p)-P.decayMin/60*3<a.target-a.slop)sip(p);}
  if(ph!=='play'||p.done)return;
  if(p.ch.id==='christian'&&canUse(p)&&p.bac>P.peak+Math.max(.05,2.5*P.sigma)){a.chk-=dt;if(a.chk<=0){a.chk=1;if(Math.random()<.45){useAbility(p);return;}}}
  if(busy(p)||G.t<p.distractedUntil)return;
  if(p.st==='task'&&p.task){if(G.t>=a.tErr){a.tErr=Infinity;wrong(p);}else if(G.t>=a.tSolve)solve(p);}
  else if(p.st==='between'&&G.t>=a.tNext){if(botAbility(p))return;if(botReady(p))beginTask(p);else a.tNext=G.t+rand(.8,1.6);}
}

/* ---------- one tick of game time ---------- */
function step(dt){
  const t=G.t;
  if(G.timers.length){const due=G.timers.filter(k=>k.t<=t);if(due.length){G.timers=G.timers.filter(k=>k.t>t);due.sort((a,b)=>a.t-b.t).forEach(k=>k.fn());}}
  derivePhase();
  for(const p of G.players){
    if(p.local){updBac(p,dt);sleepCheck(p);if(G.phase==='play'&&!p.done&&Math.abs(p.bac-P.peak)<=ZONE)p.stats.peak+=dt;}
    else p.bac=lerp(p.bac,p.bacT,1-Math.exp(-dt*5));                 // other people's figures glide towards their last reported value
    if(p.act&&t>=p.act.t0+p.act.dur)p.act=null;
    if(p.drink&&t>=p.drink.t0+p.drink.dur)p.drink=null;
    if(p.bac>.3&&!p.dragen&&!p.asleep&&G.phase!=='lobby'&&G.phase!=='over'&&Math.random()<dt*.22*clamp((p.bac-.3)/.2,.2,1))say(p,'hik!');
  }
  if(G.phase==='play')for(const p of G.players)if(p.local&&p.st==='task'&&p.task&&t-p.task.t0>=p.task.T)timeout(p);
  for(const p of G.players)if(p.local&&isBot(p))botStep(p,dt);
  giveStep();if(amCoord())coordStep();
  G.fx=G.fx.filter(e=>t<e.t0+e.dur);
  pubStep();
}
// The game's beat. A background tab's own timers are slowed to one a second (and later one a minute), which would freeze the bots
// whenever the host looks at another tab; a worker's timers keep their pace. Without workers, an ordinary interval does the job.
function beat(fn,ms){
  let plain=0;const fall=()=>{if(!plain)plain=setInterval(fn,ms);};
  try{const w=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),'+ms+')'],{type:'text/javascript'})));w.onmessage=fn;w.onerror=fall;}catch(e){fall();}
}
let relocAt=0;
function tick(){
  if(G.manual)return;const now=performance.now();if(online()&&now-relocAt>500){relocAt=now;relocalize();}        // notices when somebody's grace period has run out
  const t=clock.t(),dt=t-G.t;if(dt<=0)return;G.t=t;step(dt);
}

/* ---------- drawing primitives: everything is a slightly wobbly ink line ---------- */
let INK='#000',PAPER='#fff',boil=0,reduce=false,SC=1,bgDirty=true;
const HAND='"Shantell Sans","Comic Sans MS","Chalkboard SE","Comic Neue",cursive',MONO='"JetBrains Mono",ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace';
const wob=s=>hash(s*13.37+boil*7.77)-.5;
function seg(c,x1,y1,x2,y2,s,a){if(a==null)a=1.4;c.moveTo(x1+wob(s)*a,y1+wob(s+1)*a);c.quadraticCurveTo((x1+x2)/2+wob(s+2)*a*2.2,(y1+y2)/2+wob(s+3)*a*2.2,x2+wob(s+4)*a,y2+wob(s+5)*a);}
function ln(c,x1,y1,x2,y2,s,a){c.beginPath();seg(c,x1,y1,x2,y2,s,a);c.stroke();}
function wpath(c,pts,s,close,a){if(a==null)a=1.4;const n=pts.length,q=i=>[pts[i][0]+wob(s+i*5)*a,pts[i][1]+wob(s+i*5+1)*a];let p=q(0);c.beginPath();c.moveTo(p[0],p[1]);
  for(let i=0,m=close?n:n-1;i<m;i++){const r=q((i+1)%n);c.quadraticCurveTo((p[0]+r[0])/2+wob(s+i*5+2)*a*2,(p[1]+r[1])/2+wob(s+i*5+3)*a*2,r[0],r[1]);p=r;}if(close)c.closePath();}
function blob(c,x,y,rx,ry,s,a){if(a==null)a=.08;const n=10,pt=[];for(let i=0;i<n;i++){const t=i/n*6.2832,k=1+wob(s+i*3)*a;pt.push([x+Math.cos(t)*rx*k,y+Math.sin(t)*ry*k]);}
  c.beginPath();for(let i=0;i<n;i++){const p=pt[i],r=pt[(i+1)%n];if(!i){const l=pt[n-1];c.moveTo((l[0]+p[0])/2,(l[1]+p[1])/2);}c.quadraticCurveTo(p[0],p[1],(p[0]+r[0])/2,(p[1]+r[1])/2);}c.closePath();}
function txt(c,s,x,y,size,o){o=o||{};c.font=(o.w||600)+' '+size+'px '+(o.mono?MONO:HAND);c.textAlign=o.align||'left';c.textBaseline='alphabetic';
  if(o.halo){c.save();c.lineWidth=Math.max(4,size*.3);c.strokeStyle=PAPER;c.lineJoin='round';c.strokeText(s,x,y);c.restore();}c.fillStyle=INK;c.fillText(s,x,y);}
function wrapTxt(c,s,x,y,maxW,size,lh,o){c.font=(o.w||600)+' '+size+'px '+HAND;let line='';for(const w of s.split(' ')){const t=line?line+' '+w:w;if(line&&c.measureText(t).width>maxW){txt(c,line,x,y,size,o);y+=lh;line=w;}else line=t;}if(line)txt(c,line,x,y,size,o);return y;}

/* ---------- stick figures (f.k scales a figure: Christian is a little shorter) ---------- */
function ik(sx,sy,hx,hy,l1,l2,score){let dx=hx-sx,dy=hy-sy,d=Math.hypot(dx,dy)||1;const mx=l1+l2-.5;if(d>mx){hx=sx+dx/d*mx;hy=sy+dy/d*mx;d=mx;}
  const a=Math.atan2(hy-sy,hx-sx),b=Math.acos(clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1));
  const e1={x:sx+Math.cos(a+b)*l1,y:sy+Math.sin(a+b)*l1},e2={x:sx+Math.cos(a-b)*l1,y:sy+Math.sin(a-b)*l1},e=score(e1)>=score(e2)?e1:e2;return{ex:e.x,ey:e.y,hx,hy};}
function sideJoints(f){const k=f.k||1,sh={x:f.x+Math.sin(f.lean)*D.torso*k*f.dir,y:f.hipY-Math.cos(f.lean)*D.torso*k},ha=f.lean+(f.tilt||0);
  const ux=Math.sin(ha)*f.dir,uy=-Math.cos(ha),vx=Math.cos(ha)*f.dir,vy=Math.sin(ha),hd={x:sh.x+ux*(D.head+6),y:sh.y+uy*(D.head+6)};
  return{sh,hd,mouth:{x:hd.x+vx*(D.head-4)-ux*7,y:hd.y+vy*(D.head-4)-uy*7}};}
function drawSide(c,f,seed){
  const k=f.k||1,J=sideJoints(f),hip={x:f.x,y:f.hipY},d=f.dir,TH=D.th*k,SH=D.sh*k;c.lineWidth=LW;
  if(f.legs==='sit'){const q={x:hip.x+d*TH,y:hip.y+2};ln(c,hip.x,hip.y,q.x-d*6,q.y+4,seed+3);ln(c,q.x-d*6,q.y+4,q.x-d*11,FLOOR-2,seed+4);ln(c,hip.x,hip.y,q.x,q.y,seed+1);ln(c,q.x,q.y,q.x+d*5,FLOOR-2,seed+2);}
  else if(f.legs==='walk'){for(let j=0;j<2;j++){const ph=f.ph+j*Math.PI,a=Math.sin(ph)*.42,bend=Math.max(0,Math.sin(ph+1.9))*.8,kn={x:hip.x+Math.sin(a)*TH*d,y:hip.y+Math.cos(a)*TH},a2=a-bend;
    ln(c,hip.x,hip.y,kn.x,kn.y,seed+5+j*2);ln(c,kn.x,kn.y,kn.x+Math.sin(a2)*SH*d,Math.min(FLOOR-2,kn.y+Math.cos(a2)*SH),seed+6+j*2);}}
  else{for(let j=0;j<2;j++){const o=j?6:-6;ln(c,hip.x,hip.y,hip.x+o,hip.y+TH,seed+5+j*2);ln(c,hip.x+o,hip.y+TH,hip.x+o*1.4,FLOOR-2,seed+6+j*2);}}
  ln(c,hip.x,hip.y,J.sh.x,J.sh.y,seed+10);ln(c,J.sh.x,J.sh.y,J.hd.x,J.hd.y,seed+11,.5);
  const hs=f.hands||[],reach=(D.ua+D.fa)*k-5;
  for(let j=0;j<2;j++){let h=hs[j];if(!h){const sw=f.legs==='walk'?Math.sin(f.ph+(j?0:Math.PI))*.5:.06*(j?1:-1);h={x:J.sh.x+Math.sin(sw)*reach*d,y:J.sh.y+Math.cos(sw)*reach};}
    const r=ik(J.sh.x,J.sh.y+4,h.x,h.y,D.ua*k,D.fa*k,e=>e.y);ln(c,J.sh.x,J.sh.y+4,r.ex,r.ey,seed+12+j*2);ln(c,r.ex,r.ey,r.hx,r.hy,seed+13+j*2);f['_h'+j]={x:r.hx,y:r.hy};}
  blob(c,J.hd.x,J.hd.y,D.head,D.head,seed+20,.06);c.fillStyle=PAPER;c.fill();c.stroke();
  return J;
}
function drawFront(c,f,seed){
  const k=f.k||1,sy=f.shY-(f.rise||0),x=f.x,hd={x:x+(f.tiltX||0),y:sy-8-D.head};c.lineWidth=LW;
  ln(c,x,sy+84+(f.rise||0),x,sy,seed+1);ln(c,x,sy,hd.x,hd.y,seed+2,.5);
  for(let j=0;j<2;j++){const sg=j?1:-1,sx=x+sg*4,h=f.hands[j],r=ik(sx,sy+4,h.x,h.y,D.ua*k,D.fa*k,e=>e.x*sg);
    ln(c,sx,sy+4,r.ex,r.ey,seed+3+j*2);ln(c,r.ex,r.ey,r.hx,r.hy,seed+4+j*2);f['_h'+j]={x:r.hx,y:r.hy};}
  blob(c,hd.x,hd.y,D.head,D.head,seed+20,.06);c.fillStyle=PAPER;c.fill();c.stroke();
  return{hd,mouth:{x:hd.x,y:hd.y+10}};
}
function drawBottle(c,x,y,level,seed,ang){
  c.save();c.translate(x,y);if(ang)c.rotate(ang);c.lineWidth=2.2;
  wpath(c,[[-6.5,0],[-6.5,-23],[-2.6,-31],[-2.6,-43],[2.6,-43],[2.6,-31],[6.5,-23],[6.5,0]],seed,true,.5);c.fillStyle=PAPER;c.fill();
  if(level>0){const h=22*clamp(level,0,1);c.fillStyle=INK;c.fillRect(-4.8,-h-.6,9.6,h);}                // beer is solid ink
  c.stroke();c.restore();
}
function drawGlass(c,x,y,seed,ang,full,g){
  c.save();c.translate(x,y);if(ang)c.rotate(ang);g=g||1.3;c.scale(g,g);c.lineWidth=2/g+.4;
  if(full){c.beginPath();c.moveTo(-6.5,-22);c.lineTo(6.5,-22);c.lineTo(0,-13);c.closePath();c.fillStyle=INK;c.fill();}
  c.beginPath();seg(c,-9,-26,9,-26,seed,.4);seg(c,9,-26,0,-13,seed+1,.4);seg(c,0,-13,-9,-26,seed+2,.4);seg(c,0,-13,0,-1,seed+3,.3);seg(c,-6,0,6,0,seed+4,.3);c.stroke();
  ln(c,3,-24,10,-37,seed+5,.3);c.restore();
}
function layerOf(p){const a=p.act;if(a&&a.type==='dragen')return'front';if(a&&a.type==='bar')return'back';return SEAT[p.i].kind==='side'?'front':'back';}
function drawPlayer(c,p,layer){
  if(layerOf(p)!==layer)return;
  const s=SEAT[p.i],t=G.t,a=p.act,seed=100+p.i*40;
  if(a&&a.type==='dragen'){p._head=drawDragen(c,p,a,seed).hd;return;}
  if(a&&a.type==='bar'){p._head=drawBar(c,p,a,seed).hd;return;}
  const sway=reduce?0:clamp((p.bac-P.peak-.06)/.3,0,1)*.13*Math.sin(t*2.2+p.i*1.7),dk=p.drink;
  let lift=0;if(dk){const u=(t-dk.t0)/dk.dur;lift=Math.min(ease(u/.25),ease((1-u)/.25));}
  const inPlay=G.phase==='play',dist=inPlay&&!p.done&&t<p.distractedUntil,typing=inPlay&&p.st==='task'&&!dist&&!p.asleep&&(!p.local||isBot(p)||t-p.lastKey<.35);
  const jt=j=>typing&&hash(Math.floor(t*13)+j*5+p.i*3)>.5?-4:0,since=t-p.doneAt,ty=TABLE.y,ranked=p.done&&G.phase!=='lobby';let J,hold=null;
  if(s.kind==='side'){
    const d=s.dir,f={x:s.x,hipY:s.hipY,dir:d,lean:.12+sway,tilt:0,legs:'sit',k:p.k},kx=s.x+d*78,ky=ty-6;
    let h0={x:s.x+d*68,y:ty-5},h1={x:s.x+d*44,y:s.hipY-5};
    if(typing){h0={x:kx,y:ky+jt(0)};h1={x:kx+d*12,y:ky+jt(1)};}
    if(p.asleep){f.lean=.95;f.tilt=.42;h0={x:s.x+d*110,y:ty-4};h1={x:s.x+d*92,y:ty-3};}                 // head on the table
    else if(a&&a.type==='cast'){const u=(t-a.t0)/a.dur,up=u<.55?ease(u/.4):1-ease((u-.55)/.1);f.lean=.12-.22*up;h0={x:lerp(kx,s.x+d*34,up),y:lerp(ky,s.hipY-140,up)};h1={x:lerp(kx+d*12,s.x+d*55,up),y:lerp(ky,s.hipY-148,up)};}
    else if(a&&a.type==='despair'){f.lean=.36;const q=sideJoints(f);h0={x:q.hd.x+d*9,y:q.hd.y-12};h1={x:q.hd.x-d*9,y:q.hd.y-14};}
    else if(dist){f.lean=-.1;h0={x:kx-d*13,y:ky-31};h1={x:kx,y:ky-37};}
    else if(ranked){if(since<1.4){f.lean=-.04;h0={x:s.x+d*26,y:s.hipY-153+Math.sin(t*16)*5};h1={x:s.x-d*8,y:s.hipY-156+Math.cos(t*16)*5};}else{f.lean=-.2;h0={x:s.x+d*52,y:ty-4};h1={x:s.x+d*29,y:s.hipY-6};}}
    else if(p.st==='lost'){f.lean=.42;h0={x:s.x+d*75,y:ty-4};h1={x:s.x+d*60,y:ty-3};}
    if(lift>0&&!p.asleep){f.tilt=-.32*lift*(dk.kind==='chug'?1.35:1);const q=sideJoints(f),to={x:q.mouth.x+d*9,y:q.mouth.y+8};h0={x:lerp(h0.x,to.x,lift),y:lerp(h0.y,to.y,lift)};}
    f.hands=[h0,h1];J=drawSide(c,f,seed);if(lift>0&&!p.asleep)hold={x:f._h0.x,y:f._h0.y,ang:-d*lift*(dk.kind==='chug'?2.5:1.9)};
  }else{
    const y0=s.shY,f={x:s.x,shY:y0+(typing&&!reduce?Math.sin(t*10+p.i)*.9:0),rise:0,tiltX:sway*50,k:p.k};
    let h0={x:s.x-14,y:y0+60+jt(0)},h1={x:s.x+14,y:y0+60+jt(1)};
    if(p.asleep){f.shY=y0+38;f.tiltX=13;h0={x:s.x-44,y:y0+70};h1={x:s.x+46,y:y0+70};}                  // slumped over the laptop
    else if(a&&a.type==='allo'){const u=(t-a.t0)/a.dur,r=Math.min(ease(u/.12),ease((1-u)/.15));f.rise=36*r;const sy=y0-f.rise;h0={x:lerp(h0.x,s.x-20,r),y:lerp(h0.y,sy-26,r)};h1={x:lerp(h1.x,s.x+44+Math.sin(t*15)*12,r),y:lerp(h1.y,sy-70,r)};}
    else if(a&&a.type==='despair'){f.shY+=6;h0={x:s.x-12,y:y0-34};h1={x:s.x+12,y:y0-34};}
    else if(dist){f.tiltX+=(SEAT[1].x<s.x?-7:7);h0={x:s.x-34,y:y0+21};h1={x:s.x+34,y:y0+21};}
    else if(ranked){if(since<1.4){h0={x:s.x-39,y:y0-60+Math.sin(t*16)*5};h1={x:s.x+39,y:y0-60+Math.cos(t*16)*5};}else{h0={x:s.x-18,y:y0-29};h1={x:s.x+18,y:y0-29};}}
    else if(p.st==='lost')f.shY+=12;
    if(lift>0&&!p.asleep){const hd={x:f.x+f.tiltX,y:f.shY-f.rise-8-D.head},to={x:hd.x-10,y:hd.y+18};h0={x:lerp(h0.x,to.x,lift),y:lerp(h0.y,to.y,lift)};}
    f.hands=[h0,h1];J=drawFront(c,f,seed);if(lift>0&&!p.asleep)hold={x:f._h0.x,y:f._h0.y,ang:lift*(dk.kind==='chug'?2.4:1.8)};
  }
  p._head=J.hd;
  if(hold){const u=(t-dk.t0)/dk.dur;if(dk.kind==='glass')drawGlass(c,hold.x,hold.y+11,seed+31,hold.ang*.55,u<.5);else drawBottle(c,hold.x,hold.y+12,dk.kind==='chug'?1-u:p.bottle/P.sips,seed+31,hold.ang);}
}
const burstAt=u=>{for(const b of BURSTS)if(u>=b[0]&&u<=b[1])return b;return null;};
const walkTo=(f,x0)=>{f.legs='walk';f.ph=Math.abs(f.x-x0)/30;f.hipY=standY(f.k)+10*Math.pow(Math.sin(f.ph),2);};   // feet stay on the floor
function drawDragen(c,p,a,seed){            // Christian: up, out of the door, a dragon by the bush, back in. Seven seconds.
  const s=SEAT[p.i],u=G.t-a.t0,X0=s.x,X1=1040,ST=standY(p.k),f={x:X0,hipY:s.hipY,dir:-1,lean:.1,tilt:0,legs:'sit',hands:[null,null],k:p.k};
  if(u<.4){const q=ease(u/.4);f.hipY=lerp(s.hipY,ST,q);f.legs=q>.5?'stand':'sit';f.dir=q>.5?1:-1;}
  else if(u<1.8){f.x=lerp(X0,X1,(u-.4)/1.4);f.dir=1;walkTo(f,X0);f.lean=.14+Math.sin(u*7)*.08;}
  else if(u<4.6){f.x=X1;f.dir=1;f.legs='stand';f.hipY=ST;const q=ease((u-1.8)/.3),b=burstAt(u);f.lean=lerp(.1,.9,q)+(b?.07+Math.sin(u*30)*.025:0);f.tilt=.25*q;f.hands=[{x:f.x+13,y:ST+49},{x:f.x+3,y:ST+52}];}
  else if(u<5){f.x=X1;f.dir=1;f.legs='stand';f.hipY=ST;f.lean=lerp(.9,.05,ease((u-4.6)/.35));const q=sideJoints(f);f.hands=[{x:q.mouth.x+5,y:q.mouth.y+3},null];}
  else if(u<6.5){f.x=lerp(X1,X0,(u-5)/1.5);f.dir=-1;walkTo(f,X1);f.lean=.08;}
  else{const q=ease((u-6.5)/.5);f.x=X0;f.dir=-1;f.hipY=lerp(ST,s.hipY,q);f.legs=q>.5?'sit':'stand';f.lean=.12;}
  const J=drawSide(c,f,seed);
  if(u>=2.1&&u<5){
    const m=J.mouth,gx=1146,gy=FLOOR-3;let tot=0;for(const b of BURSTS)tot+=clamp(u-b[0],0,b[1]-b[0]);
    c.lineWidth=2;blob(c,gx+2,gy+1,8+tot*9,4,1200,.12);c.fillStyle=PAPER;c.fill();c.stroke();
    const b=burstAt(u);if(b){const v=u-b[0];c.lineWidth=2.8;c.setLineDash([5,6]);c.lineDashOffset=-v*90;
      for(let j=-1;j<=1;j++){c.beginPath();c.moveTo(m.x,m.y);c.quadraticCurveTo(m.x+12+j*5,m.y-4+j*3,gx+j*10,gy);c.stroke();}
      c.setLineDash([]);c.lineWidth=2;for(let j=0;j<5;j++){const an=-Math.PI*(.15+.7*j/4),r=5+hash(Math.floor(v*12)+j)*9;ln(c,gx+Math.cos(an)*5,gy+Math.sin(an)*5,gx+Math.cos(an)*(5+r),gy+Math.sin(an)*(5+r),1300+j,.4);}}
  }
  return J;
}
function drawBar(c,p,a,seed){               // Johann: up, over to the crate, shake, back
  const s=SEAT[p.i],u=G.t-a.t0,XB=852,ST=standY(p.k);
  if(u<.3||u>=4.8){const q=u<.3?ease(u/.3):1-ease((u-4.8)/.2);return drawFront(c,{x:s.x,shY:s.shY,rise:36*q,tiltX:0,k:p.k,hands:[{x:s.x-14,y:s.shY+60},{x:s.x+14,y:s.shY+60}]},seed);}
  const f={x:s.x,hipY:ST,dir:1,lean:.08,tilt:0,legs:'stand',hands:[null,null],k:p.k};
  if(u<1.3){f.x=lerp(s.x,XB,u-.3);walkTo(f,s.x);}
  else if(u<3.9){f.x=XB;f.lean=-.05;const sh=Math.sin(u*34)*10,q=sideJoints(f);f.hands=[{x:q.sh.x+28,y:q.sh.y-28+sh},{x:q.sh.x+17,y:q.sh.y-20+sh}];}
  else{f.x=lerp(XB,s.x,(u-3.9)/.9);f.dir=-1;walkTo(f,XB);}
  const J=drawSide(c,f,seed);
  if(u>=1.3&&u<3.9){const hx=(f._h0.x+f._h1.x)/2+4,hy=(f._h0.y+f._h1.y)/2-5;c.lineWidth=2.2;wpath(c,[[hx-6.5,hy-17],[hx+6.5,hy-17],[hx+5,hy+12],[hx-5,hy+12]],seed+40,true,.4);c.fillStyle=PAPER;c.fill();c.stroke();ln(c,hx-6,hy-8,hx+6,hy-8,seed+43,.3);
    ln(c,hx+15,hy-15,hx+24,hy-22,seed+44,.4);ln(c,hx+16,hy,hx+27,hy,seed+45,.4);ln(c,hx-15,hy-15,hx-24,hy-22,seed+46,.4);}
  return J;
}

/* ---------- the room ---------- */
function drawBike(c,x,F){c.lineWidth=2;const y=F-20,a={x:x-27,y},b={x:x+27,y},bb={x:x-2,y:y+1},st={x:x-10,y:y-26},hd={x:x+18,y:y-27};
  blob(c,a.x,a.y,18,18,160,.03);c.stroke();blob(c,b.x,b.y,18,18,161,.03);c.stroke();
  ln(c,a.x,a.y,bb.x,bb.y,162,.4);ln(c,a.x,a.y,st.x,st.y,163,.4);ln(c,bb.x,bb.y,st.x,st.y,164,.4);ln(c,st.x,st.y,hd.x,hd.y,165,.4);ln(c,bb.x,bb.y,hd.x,hd.y,166,.4);ln(c,hd.x,hd.y,b.x,b.y,167,.4);
  ln(c,st.x-7,st.y-5,st.x+6,st.y-5,168,.3);ln(c,st.x,st.y,st.x,st.y-5,169,.2);ln(c,hd.x,hd.y,hd.x+2,hd.y-9,170,.2);ln(c,hd.x-5,hd.y-10,hd.x+8,hd.y-9,171,.3);}
function paintBg(){
  const c=bctx,sb=boil;boil=0;c.setTransform(SC,0,0,SC,0,0);c.fillStyle=PAPER;c.fillRect(0,0,1200,540);c.strokeStyle=INK;c.lineCap='round';c.lineJoin='round';
  // yellow-brick wall, hinted in patches
  c.lineWidth=1;const BW=46,BH=17,inR=(x,y,r,m)=>x+BW>r.x-m&&x<r.x+r.w+m&&y+BH>r.y-m&&y<r.y+r.h+m;
  for(let r=0;r*BH<FLOOR-6;r++){const off=(r%2)*BW/2;for(let q=0;q*BW+off+BW<948;q++){const x=q*BW+off,y=r*BH,cl=hash(Math.floor(r/4)*17.3+Math.floor(q/3)*29.1);
    if(hash(r*57.7+q*131.3)>.08+cl*.42||inR(x,y,PAINT,12)||inR(x,y,NOTE,8))continue;wpath(c,R(x+2,y+2,BW-4,BH-4),r*100+q,true,.7);c.stroke();}}
  c.lineWidth=3;ln(c,0,FLOOR,1200,FLOOR,5,1);
  c.lineWidth=1.2;for(let k=0;k<12;k++){const x=20+hash(k*7.7)*840,y=FLOOR+12+hash(k*3.1)*20;ln(c,x,y,x+30+hash(k)*40,y,20+k,.5);}
  // right-hand wall with the door, then the outside
  c.lineWidth=3;wpath(c,[[950,-6],[964,-6],[964,DOOR],[950,DOOR]],8,true,.8);c.fillStyle=PAPER;c.fill();c.stroke();
  c.lineWidth=1;for(let y=2;y<DOOR-10;y+=9)ln(c,951,y+9,963,y,400+y,.3);
  c.lineWidth=2.5;wpath(c,[[966,DOOR+3],[972,DOOR+5],[972,FLOOR-2],[966,FLOOR-1]],9,true,.5);c.stroke();ln(c,969,372,969,377,12,.2);
  c.lineWidth=2.5;blob(c,1140,72,20,20,70,.05);c.stroke();for(let k=0;k<10;k++){const a=k/10*6.2832;ln(c,1140+Math.cos(a)*27,72+Math.sin(a)*27,1140+Math.cos(a)*(34+(k%2)*5),72+Math.sin(a)*(34+(k%2)*5),71+k,.4);}
  c.lineWidth=2;blob(c,1036,130,30,11,82,.18);c.stroke();
  drawBike(c,1014,FLOOR);
  c.lineWidth=2.5;for(const q of [[1178,466,22,22],[1195,481,14,15],[1160,487,13,11]]){blob(c,q[0],q[1],q[2],q[3],90+q[0],.14);c.fillStyle=PAPER;c.fill();c.stroke();}
  c.lineWidth=1.5;for(let k=0;k<14;k++){const x=974+hash(k*5.3)*150;ln(c,x,FLOOR,x-3,FLOOR-7,120+k,.3);ln(c,x+2,FLOOR,x+5,FLOOR-6,140+k,.3);}
  // the big painting (the live chart is drawn into it every frame) and the pinned problem sheet
  c.lineWidth=3.5;wpath(c,R(PAINT.x-7,PAINT.y-7,PAINT.w+14,PAINT.h+14),10,true,1.2);c.fillStyle=PAPER;c.fill();c.stroke();c.lineWidth=1.5;wpath(c,R(PAINT.x,PAINT.y,PAINT.w,PAINT.h),11,true,.8);c.stroke();
  c.lineWidth=2;wpath(c,R(NOTE.x,NOTE.y,NOTE.w,NOTE.h),13,true,1.6);c.fillStyle=PAPER;c.fill();c.stroke();c.beginPath();c.arc(NOTE.x+NOTE.w/2,NOTE.y+7,3.2,0,7);c.fillStyle=INK;c.fill();
  // side table with the crate
  c.lineWidth=3.5;ln(c,868,398,940,398,14,.8);c.lineWidth=2.5;ln(c,876,399,874,FLOOR-1,15);ln(c,932,399,934,FLOOR-1,16);
  c.lineWidth=2;wpath(c,R(880,366,54,30),17,true,.8);c.fillStyle=PAPER;c.fill();c.stroke();ln(c,881,376,933,376,18,.4);ln(c,881,387,933,387,19,.4);
  for(let k=0;k<5;k++){const x=887+k*10;wpath(c,[[x-2,366],[x-2,356],[x+2,356],[x+2,366]],30+k,false,.3);c.stroke();}
  boil=sb;
}
function levels(ps){const o=[...ps].sort((a,b)=>a.bac-b.bac),lv=[];let prev=-1,l=0;for(const p of o){l=p.bac-prev<.03?l+1:0;lv[p.i]=l;prev=p.bac;}return lv;}
const axisFor=b=>Math.max(.5,Math.ceil((b+.06)*2)/2),tickStep=m=>m<=.6?.1:m<=1.2?.2:.5;   // the scales stretch when somebody goes far beyond the peak
function drawNote(c){
  const n=NOTE,cx=n.x+n.w/2;let a,b,d='';
  if(G.phase==='lobby'||G.phase==='over'){a='Fredagsbar';b='Sydenden, HCØ';}else{a='Problem '+G.round;b=TITLES[(G.round-1)%TITLES.length];d='kræver '+G.need+' rigtige';}
  txt(c,a,cx,n.y+38,24,{w:800,align:'center'});const y=wrapTxt(c,b,cx,n.y+58,n.w-18,13.5,16,{w:600,align:'center'});if(d)txt(c,d,cx,Math.min(y+18,n.y+n.h-9),13,{w:400,align:'center'});
}
function drawChart(c){
  const sb=boil;boil=0;const r=PAINT,x0=r.x+30,x1=r.x+r.w-18,y0=r.y+r.h-26,y1=r.y+24,vis=G.players.filter(shown),bmax=G.axisC,smax=Math.max(2.2,skill(P.peak)*1.1),X=b=>x0+b/bmax*(x1-x0),Y=s=>y0-s/smax*(y0-y1),ts=tickStep(bmax);
  c.lineWidth=2;ln(c,x0,y0,x1+6,y0,700,.8);ln(c,x0,y0,x0,y1-8,701,.8);
  for(let v=0;v<=bmax+1e-6;v+=ts){const x=X(v);c.lineWidth=1.5;ln(c,x,y0,x,y0+4,710+Math.round(v*10),.2);txt(c,da(v,1),x,y0+17,11,{align:'center',mono:true,w:400});}
  txt(c,'kodeevne',x0+8,y1+2,13);txt(c,'promille',x1+6,y0-8,13,{align:'right'});
  c.lineWidth=2.6;c.beginPath();for(let k=0;k<=200;k++){const b=k/200*bmax,x=X(b),y=Y(skill(b))+(hash(k*3.1)-.5)*1.1;k?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();
  txt(c,'Ballmer-toppen',X(P.peak)+14,Y(skill(P.peak))+12,13,{w:800});
  const lv=levels(vis);for(const p of vis){const b=clamp(p.bac,0,bmax),x=X(b),y=Y(skill(b));c.beginPath();c.arc(x,y,5,0,7);c.fillStyle=p.i===G.me?INK:PAPER;c.fill();c.lineWidth=2;c.stroke();txt(c,p.ch.ini,x,y-9-lv[p.i]*12,11,{w:800,align:'center',halo:true});}
  boil=sb;
}
function drawTable(c){
  const T=TABLE;c.lineWidth=3;
  for(const lx of [216,722]){wpath(c,R(lx,T.y+T.th,22,FLOOR-1-T.y-T.th),40+lx,true,.8);c.fillStyle=PAPER;c.fill();c.stroke();}
  wpath(c,R(T.x1,T.y,T.x2-T.x1,T.th),30,true,1);c.fillStyle=PAPER;c.fill();c.stroke();
  c.lineWidth=1.5;ln(c,T.x1+3,T.y+7,T.x2-3,T.y+7,36,.5);for(let x=T.x1+22;x<T.x2-24;x+=41){const k=hash(x);ln(c,x+k*10,T.y+12+k*5,x+k*10+13+k*10,T.y+13+k*5,x,.4);}
  c.lineWidth=3;for(const sx of [SEAT[0].x,SEAT[3].x]){wpath(c,R(sx-28,432,56,10),60+sx,true,.7);c.fillStyle=PAPER;c.fill();c.stroke();ln(c,sx-20,442,sx-24,FLOOR-1,62+sx);ln(c,sx+20,442,sx+24,FLOOR-1,64+sx);}
}
function glitch(c,x,y,w,h,k){c.fillStyle=INK;const fr=Math.floor(G.t*12);for(let i=0;i<10;i++){const gw=5+hash(i+fr)*17,gh=3+hash(i*2+fr)*7;c.fillRect(x+hash(fr*3+i*7+k)*(w-gw),y+hash(fr*5+i*11+k)*(h-gh),gw,gh);}}
function drawLaptops(c){
  for(const p of G.players){const s=SEAT[p.i],seed=300+p.i*20,gl=G.fx.some(e=>e.type==='glitch'&&e.seat===p.i),ty=TABLE.y;
    if(s.kind==='front'){const x=s.x,w=74,h=44,y=ty-h;c.lineWidth=2.8;wpath(c,R(x-w/2,y,w,h-1),seed,true,.8);c.fillStyle=PAPER;c.fill();c.stroke();
      c.lineWidth=1.8;if(p.i===1){blob(c,x,y+19,13,9,seed+50,.08);c.stroke();ln(c,x-5,y+27,x-12,y+35,seed+51,.3);txt(c,'!',x,y+25,14,{w:800,align:'center'});}else drawGlass(c,x,y+36,seed+52,0,true,.85);
      if(gl)glitch(c,x-w/2+3,y+3,w-6,h-8,p.i);}
    else{const d=s.dir,bx=s.x+d*60,ex=s.x+d*122,tx=ex+d*16,sy=ty-55;c.lineWidth=3.2;ln(c,bx,ty-3,ex,ty-3,seed,.5);
      c.lineWidth=2.4;wpath(c,[[ex,ty-4],[tx,sy],[tx+d*4.5,sy+1],[ex+d*4.5,ty-3]],seed+4,true,.4);c.fillStyle=PAPER;c.fill();c.stroke();
      if(gl)glitch(c,Math.min(ex,tx)-16,sy-4,46,54,p.i);}}
}
function drawBottles(c){for(const p of G.players){const b=SEAT[p.i].bottle;if(!(p.drink&&p.drink.kind==='sip'))drawBottle(c,b.x,b.y,p.bottle/P.sips,500+p.i*9,0);}}
function drawMarks(c){
  const t=G.t;for(const p of G.players){const h=p._head;if(!h||p.dragen)continue;const sd=SEAT[p.i].say;
    if(p.asleep){for(let j=0;j<3;j++){const u=((t*.55+j/3)%1);txt(c,'z',h.x+sd*(26+u*26),h.y-18-u*40,13+u*13,{w:800,align:'center',halo:true});}continue;}
    if(G.phase==='play'&&!p.done&&t<p.distractedUntil)txt(c,'?!',h.x+sd*42,h.y-2+Math.sin(t*9)*2,28,{w:800,align:'center',halo:true});
    if(G.phase!=='lobby'&&G.phase!=='over'&&shown(p)&&Math.abs(p.bac-P.peak)<=ZONE){c.lineWidth=2.2;for(let k=0;k<7;k++){const a=k/7*6.2832+(reduce?0:t*.9),r0=D.head+7,r1=D.head+12+((k+Math.floor(t*4))%2)*5;ln(c,h.x+Math.cos(a)*r0,h.y+Math.sin(a)*r0,h.x+Math.cos(a)*r1,h.y+Math.sin(a)*r1,1700+k,.3);}}}
}
function drawFx(c){
  const t=G.t;for(const e of G.fx){const u=(t-e.t0)/e.dur;if(u<0||u>1)continue;
    if(e.type==='float')txt(c,e.text,e.x,e.y-u*(e.rise==null?22:e.rise),e.size||16,{w:800,align:'center',halo:true});
    else if(e.type==='bubble'){const pop=u<.12?ease(u/.12):1,sz=e.size*pop;c.font='800 '+sz+'px '+HAND;const w=c.measureText(e.text).width+64*pop,h=sz*1.5,n=18;
      c.beginPath();c.moveTo(e.tail.x,e.tail.y);for(let i=0;i<n*2;i++){const a=Math.PI*.62+i/(n*2)*6.2832,r=(i%2?1:1.2)+wob(1000+i)*.05;c.lineTo(e.x+Math.cos(a)*w/2*r,e.y+Math.sin(a)*h/2*r);}c.closePath();c.fillStyle=PAPER;c.fill();c.lineWidth=3;c.stroke();
      c.fillStyle=INK;c.textAlign='center';c.textBaseline='middle';c.fillText(e.text,e.x,e.y+3);c.textBaseline='alphabetic';}
    else if(e.type==='bolt'){const n=9,k=Math.min(1,u*1.5);c.lineWidth=3.2;c.beginPath();for(let i=0;i<=n;i++){const f=i/n*k,x=lerp(e.a.x,e.b.x,f),y=lerp(e.a.y,e.b.y,f)-Math.sin(f*Math.PI)*56+(i>0&&i<n?(i%2?-10:10):0);i?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();}
    else if(e.type==='puff'){c.lineWidth=2.2;const r=7+u*16;for(let k=0;k<6;k++){const a=k/6*6.2832+.4;ln(c,e.x+Math.cos(a)*r,e.y+Math.sin(a)*r,e.x+Math.cos(a)*(r+7),e.y+Math.sin(a)*(r+7),900+k,.5);}}
    else if(e.type==='toss'){const k=ease(u),x=lerp(e.a.x,e.b.x,k),y=lerp(e.a.y,e.b.y,k)-Math.sin(k*Math.PI)*e.arc;if(e.kind==='glass')drawGlass(c,x,y,950,0,true);else drawBottle(c,x,y,1,950,k*6.2832*(e.b.x>e.a.x?1:-1));}
    else if(e.type==='shards'){c.fillStyle=INK;for(let k=0;k<e.n;k++){const a=hash(k*9.1+e.x)*6.2832,v=20+hash(k*3.3)*40;c.fillRect(e.x+Math.cos(a)*v*u,e.y+Math.sin(a)*v*u+70*u*u,5,5);}}}
}
function nameTag(p){if(p.i===G.me)return' (dig)';if(!online())return'';if(!G.seats[p.i])return' (bot)';return present(p.i)?'':' (væk)';}
function drawHud(c){
  const inGame=G.phase!=='lobby'&&G.phase!=='over';
  for(const p of G.players){const s=SEAT[p.i],x=s.label.x,y=s.label.y,name=p.ch.name+nameTag(p),wgt=p.i===G.me?800:600;
    txt(c,name,x,y,17,{w:wgt,align:'center',halo:true});const nw=c.measureText(name).width;
    if(inGame){const n=G.need,pw=11,gap=4,px0=x-(n*pw+(n-1)*gap)/2;let px=px0;c.lineWidth=1.8;c.strokeStyle=INK;
      for(let k=0;k<n;k++){c.fillStyle=k<p.progress?INK:PAPER;c.fillRect(px,y+7,pw,pw);c.strokeRect(px,y+7,pw,pw);px+=pw+gap;}
      const rk=G.order.indexOf(p.i);if(rk>=0)txt(c,'nr. '+(rk+1),px0-6,y+17,13,{w:800,align:'right',halo:true});else if(p.st==='lost')txt(c,'øv',px0-6,y+17,13,{w:800,align:'right',halo:true});}
    if(!shown(p))continue;                                           // hidden promille: you only see how much they sway
    const mx=x+nw/2+10,m1=y+18,m0=y-24,mh=m1-m0;c.lineWidth=1.6;c.strokeStyle=INK;c.fillStyle=PAPER;c.fillRect(mx,m0,8,mh);c.strokeRect(mx,m0,8,mh);   // each player's own little meter
    const lv=clamp(p.bac/.5,0,1)*mh;c.fillStyle=INK;c.fillRect(mx,m1-lv,8,lv);const py=m1-P.peak/.5*mh;c.beginPath();c.moveTo(mx-3,py);c.lineTo(mx+11,py);c.stroke();}
  if(G.phase==='countdown'){const n=clamp(3-Math.floor(G.t-G.tPhase),1,3),x=PAINT.x+PAINT.w/2,y=PAINT.y+PAINT.h/2;c.lineWidth=3;blob(c,x,y,64,64,1800,.05);c.fillStyle=PAPER;c.fill();c.stroke();txt(c,String(n),x,y+32,92,{w:800,align:'center'});}
}

/* ---------- the Ballmer meter (side instrument) and the workshop plot ---------- */
function sizeCv(el){const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return null;const dpr=Math.min(window.devicePixelRatio||1,2.5),W=Math.round(w*dpr),H=Math.round(h*dpr);if(el.width!==W||el.height!==H){el.width=W;el.height=H;}return{w,h,dpr};}
function drawMeter(){
  const z=sizeCv(mcv);if(!z)return;const c=mctx,w=z.w,h=z.h,p=G.players[G.me],sb=boil;boil=0;
  c.setTransform(z.dpr,0,0,z.dpr,0,0);c.clearRect(0,0,w,h);c.strokeStyle=INK;c.fillStyle=INK;c.lineCap='round';c.lineJoin='round';
  const bac=p?p.bac:0,pe=p?pend(p):0;
  txt(c,'Ballmer-meter',w/2,16,15,{w:800,align:'center'});txt(c,da(bac,3),w/2,50,29,{w:700,align:'center',mono:true});txt(c,'promille',w/2,68,13,{align:'center',w:400});
  const top=96,bot=h-112,bmax=G.axis,Y=b=>bot-clamp(b,0,bmax)/bmax*(bot-top),tx=42,tw=18,cx0=tx+tw+12,cx1=w-8,smax=Math.max(2.2,skill(P.peak)*1.05),X=s=>cx0+s/smax*(cx1-cx0),ts=tickStep(bmax);
  const z0=Y(P.peak+ZONE),z1=Y(P.peak-ZONE);c.save();c.beginPath();c.rect(tx+tw+4,z0,w-tx-tw-8,z1-z0);c.clip();c.lineWidth=1;for(let k=-40;k<w+40;k+=6){c.beginPath();c.moveTo(k,z1+2);c.lineTo(k+(z1-z0)+4,z0-2);c.stroke();}c.restore();
  for(let v=0;v<=bmax+1e-6;v+=ts){const y=Y(v);c.lineWidth=1.5;ln(c,tx-7,y,tx,y,1500+Math.round(v*10),.2);txt(c,da(v,1),tx-10,y+4,11,{align:'right',mono:true,w:400});}
  c.lineWidth=2.5;wpath(c,R(tx,top-6,tw,bot-top+6),1510,true,.5);c.fillStyle=PAPER;c.fill();c.stroke();
  const yb=Y(bac);c.fillStyle=INK;c.fillRect(tx+2.5,yb,tw-5,Math.max(0,bot-yb-1.5));
  if(pe>.0005){const yp=Y(bac+pe);c.save();c.beginPath();c.rect(tx+2.5,yp,tw-5,yb-yp);c.clip();c.lineWidth=1.2;for(let k=-40;k<40;k+=5){c.beginPath();c.moveTo(tx+k,yb);c.lineTo(tx+k+60,yb-60);c.stroke();}c.restore();c.lineWidth=1.5;c.strokeRect(tx+2.5,yp,tw-5,yb-yp);}
  c.lineWidth=1.2;c.setLineDash([3,4]);c.beginPath();c.moveTo(cx0,top-6);c.lineTo(cx0,bot);c.stroke();c.setLineDash([]);
  c.lineWidth=2.3;c.beginPath();for(let k=0;k<=160;k++){const b=k/160*bmax,x=X(skill(b)),y=Y(b);k?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();
  if(G.set.blackout<=bmax){const yk=Y(G.set.blackout);c.lineWidth=2;c.setLineDash([6,4]);c.beginPath();c.moveTo(tx-2,yk);c.lineTo(cx1,yk);c.stroke();c.setLineDash([]);txt(c,'blackout',cx1,yk-5,12,{align:'right',w:800,halo:true});}
  const S=skill(bac);c.lineWidth=1.5;c.beginPath();c.moveTo(tx+tw+2,yb);c.lineTo(X(S)-7,yb);c.stroke();c.beginPath();c.arc(X(S),yb,5.5,0,7);c.fillStyle=INK;c.fill();
  txt(c,'toppen',cx1,z0-5,12,{align:'right',w:800,halo:true});txt(c,'kodeevne',cx1,bot+15,12,{align:'right',w:400});
  let y=bot+38;const row=(a,b,mono)=>{txt(c,a,6,y,12.5,{w:400});txt(c,b,w-6,y,14,{align:'right',w:mono?700:800,mono});y+=21;};
  if(p){row('tid pr. opgave',da(P.baseTime*S,1)+' s',true);row('opgaverne er',p.asleep?'zzz':['','lette','middel','svære'][tierOf(S)],false);row('på vej i blodet','+'+da(pe,3),true);row('tåre tilbage i øllen',String(p.bottle),true);}
  else{txt(c,'Vælg en figur for',w/2,y+6,13,{align:'center',w:400});txt(c,'at få et meter.',w/2,y+25,13,{align:'center',w:400});}
  boil=sb;
}
function drawLab(){
  const z=sizeCv(lcv);if(!z)return;const c=lctx,w=z.w,h=z.h,sb=boil;boil=0;
  c.setTransform(z.dpr,0,0,z.dpr,0,0);c.clearRect(0,0,w,h);c.strokeStyle=INK;c.fillStyle=INK;c.lineCap='round';c.lineJoin='round';
  const L=44,Rr=16,T=16,B=36,bmax=.6,Tmax=Math.max(20,Math.ceil(P.baseTime*skill(P.peak)*1.12/5)*5),X=b=>L+b/bmax*(w-L-Rr),Y=s=>h-B-s/Tmax*(h-B-T),st=Tmax>30?10:5,vis=G.players.filter(shown);
  c.lineWidth=1.2;c.setLineDash([5,5]);for(const q of [1.5,.9]){const y=Y(P.baseTime*q);c.beginPath();c.moveTo(L,y);c.lineTo(w-Rr,y);c.stroke();}c.setLineDash([]);
  c.lineWidth=2;ln(c,L,h-B,w-Rr,h-B,2100,.5);ln(c,L,h-B,L,T,2101,.5);
  for(let k=0;k<=6;k++){const x=X(k/10);c.lineWidth=1.5;ln(c,x,h-B,x,h-B+5,2110+k,.2);txt(c,da(k/10,1),x,h-B+19,12,{align:'center',mono:true,w:400});}
  for(let s=0;s<=Tmax;s+=st){const y=Y(s);c.lineWidth=1.5;ln(c,L-5,y,L,y,2130+s,.2);txt(c,String(s),L-8,y+4,12,{align:'right',mono:true,w:400});}
  c.lineWidth=2.8;c.beginPath();for(let k=0;k<=300;k++){const b=k/300*bmax,x=X(b),y=Y(P.baseTime*skill(b));k?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();
  const wide=w>460;txt(c,wide?'lette opgaver over linjen':'lette over',w-Rr-4,Y(P.baseTime*1.5)-6,12.5,{align:'right',halo:true});txt(c,wide?'svære opgaver under linjen':'svære under',w-Rr-4,Y(P.baseTime*.9)+16,12.5,{align:'right',halo:true});
  txt(c,'sekunder pr. opgave',L+10,T+8,12.5,{halo:true});txt(c,wide?'promille':'‰',w-Rr-2,h-B-9,12.5,{align:'right',halo:true});
  const lv=levels(vis);for(const p of vis){const b=clamp(p.bac,0,bmax),x=X(b),y=Y(P.baseTime*skill(b));c.beginPath();c.arc(x,y,5,0,7);c.fillStyle=p.i===G.me?INK:PAPER;c.fill();c.lineWidth=2;c.stroke();txt(c,p.ch.ini,x,y-9-lv[p.i]*12,11,{w:800,align:'center',halo:true});}
  boil=sb;
}

/* ---------- frame ---------- */
const cv=$('cv'),ctx=cv.getContext('2d'),bg=document.createElement('canvas'),bctx=bg.getContext('2d'),mcv=$('mv'),mctx=mcv.getContext('2d'),lcv=$('lab'),lctx=lcv.getContext('2d'),inp=$('pl-input');
let themeAt=-1e9;
function readTheme(now){if(now-themeAt<400)return;themeAt=now;const cs=getComputedStyle(document.documentElement),i=cs.getPropertyValue('--ink').trim()||'#000',p=cs.getPropertyValue('--paper').trim()||'#fff';if(i!==INK||p!==PAPER){INK=i;PAPER=p;bgDirty=true;}}
function fit(){const w=cv.clientWidth||1200,dpr=Math.min(window.devicePixelRatio||1,2.5),W=Math.max(320,Math.round(w*dpr));if(cv.width!==W||bg.width!==W){cv.width=W;cv.height=Math.round(W*540/1200);bg.width=cv.width;bg.height=cv.height;SC=W/1200;bgDirty=true;}}
function render(now){
  fit();readTheme(now);if(bgDirty){paintBg();bgDirty=false;}
  const me=G.players[G.me],vis=G.players.filter(shown);
  G.axis=lerp(G.axis,axisFor(me?me.bac+pend(me):0),.08);G.axisC=lerp(G.axisC,axisFor(vis.length?Math.max(...vis.map(p=>p.bac)):0),.08);
  const c=ctx;c.setTransform(1,0,0,1,0,0);c.drawImage(bg,0,0);c.setTransform(SC,0,0,SC,0,0);
  if(!reduce&&G.t<G.shakeUntil)c.translate((Math.random()-.5)*7,(Math.random()-.5)*5);
  c.strokeStyle=INK;c.fillStyle=INK;c.lineCap='round';c.lineJoin='round';boil=reduce?0:Math.floor(now/190);
  drawNote(c);drawChart(c);
  for(const p of G.players)drawPlayer(c,p,'back');
  drawTable(c);drawLaptops(c);drawBottles(c);
  for(const p of G.players)drawPlayer(c,p,'front');
  drawMarks(c);drawFx(c);drawHud(c);
  drawMeter();if($('shop').open)drawLab();syncUI();
}
function frame(now){tick();render(now);requestAnimationFrame(frame);}

/* ---------- the desk under the scene (DOM) ---------- */
const memo={};
const put=(id,v)=>{if(memo[id]!==v){memo[id]=v;$(id).textContent=v;}},show=(id,on)=>{if(memo['h'+id]!==on){memo['h'+id]=on;$(id).hidden=!on;}},
      dis=(id,v)=>{if(memo['d'+id]!==v){memo['d'+id]=v;$(id).disabled=v;}};
let pipKey='',endKey='',bubKey='',ghostKey='',tgOpen=false,needFocus=false,homeMsg='',copyAt=-9,overAt=0;
function focusInput(){if(G.active&&!G.auto)try{inp.focus({preventScroll:true});}catch(e){}}
function statusText(){
  if(G.mode==='home')return'Et spil for fire ved et bord i Sydenden.';if(G.mode==='solo')return'Du spiller alene mod bots.';
  const n=Object.keys(G.pres).length;return'Spil '+G.code+'. '+(!G.conn?'Ingen forbindelse lige nu.':n<2?'Spil med bots.':n+' er her.')+(isHost()?' Du er vært.':'');
}
function syncUI(){
  const ph=G.phase,me=G.players[G.me],home=G.mode==='home',seat=!home&&(ph==='lobby'||G.me<0);
  show('p-home',home);show('p-lobby',seat);show('p-play',!home&&!seat&&(ph==='countdown'||ph==='play'));show('p-end',!home&&!seat&&ph==='roundEnd');
  const dry=!me||ph==='lobby'||ph==='over'||!!me.dragen||me.asleep;dis('sip',dry);dis('pl-sip',dry);put('status',statusText());show('shop',!online());
  if(home)put('hm-msg',homeMsg);else if(seat)syncLobby();else if(ph==='countdown'||ph==='play')syncPlay(me,G.t);else if(ph==='roundEnd')syncEnd();
  if(ph==='over'&&performance.now()-overAt>900){overAt=performance.now();buildOver();}
}
const cards=[...document.querySelectorAll('.card')];
function syncLobby(){
  const on=online(),lobby=G.phase==='lobby',host=isHost();
  show('lb-codeline',on);if(on){put('lb-code',G.code);put('lb-copy',performance.now()-copyAt<2200?'Link kopieret':'Kopiér link');}
  cards.forEach((b,i)=>{const mine=i===G.me,taken=on&&!!G.seats[i]&&!mine,here=taken&&!!G.pres[G.seats[i]];
    const who=mine?'dig':!on?'bot':here?'optaget':taken?'optaget, men væk lige nu':lobby?'ledig (ellers en bot)':'styres af en bot';
    if(memo['w'+i]!==who){memo['w'+i]=who;$('who-'+i).textContent=who;}
    const ck=String(mine);if(b.getAttribute('aria-checked')!==ck)b.setAttribute('aria-checked',ck);if(b.disabled!==here)b.disabled=here;});
  show('lb-opts',lobby);for(const id of ['set-pub','set-strict','set-rounds','set-black'])dis(id,!host);
  show('lb-go',lobby&&host);dis('lb-go',G.me<0);
  put('lb-wait',!lobby?'Spillet er i gang. Vælg en figur for at hoppe ind.':host?(G.me<0?'Vælg en figur først.':on?'Tomme pladser bliver spillet af bots.':''):'Venter på, at værten starter spillet.');
}
function syncSettings(){
  const s=G.set,a=document.activeElement;$('set-pub').checked=!!s.pub;$('set-strict').checked=!!s.strict;
  if(a!==$('set-rounds'))$('set-rounds').value=s.rounds;if(a!==$('set-black'))$('set-black').value=s.blackout;
}
function readSettings(){
  const s={pub:$('set-pub').checked,strict:$('set-strict').checked,rounds:clamp(Math.round(+$('set-rounds').value)||SET0.rounds,1,10),blackout:clamp(+$('set-black').value||SET0.blackout,.3,5)};
  if(isHost()&&G.phase==='lobby')net.setSettings(s);else syncSettings();
}
// The question, as letters that can wander when you are above the peak.
function setBubble(text,klass,letters){
  const el=$('pl-bubble'),key=(letters?'L':'T')+text;
  if(key!==bubKey){bubKey=key;el.textContent='';
    if(!letters){el.removeAttribute('aria-label');el.textContent=text;}
    else{el.setAttribute('aria-label',text);let n=0;text.split(' ').forEach((word,wi)=>{if(wi)el.appendChild(document.createTextNode(' '));const w=document.createElement('span');w.className='w';w.setAttribute('aria-hidden','true');
      for(const ch of word){const l=document.createElement('span'),a=hash(n*3.7+1),b=hash(n*5.3+2),d=hash(n*7.1+3);l.className='l';l.textContent=ch;
        l.style.cssText='--x:'+((a-.5)*10).toFixed(1)+';--y:'+((b-.5)*8).toFixed(1)+';--r:'+((d-.5)*20).toFixed(1)+';--d:'+(.65+a*.9).toFixed(2)+'s;--o:-'+(b*1.5).toFixed(2)+'s';w.appendChild(l);n++;}
      el.appendChild(w);});}}
  if(memo.cbub!==klass){memo.cbub=klass;el.className=klass;}
}
// On the peak the answer shows through the input line, faint and breathing.
function syncGhost(p,S,can){
  const el=$('pl-ghost'),a=can&&S>=1.5&&p.task?p.task.answers[0]:'',v=inp.value,ok=a&&(G.set.strict?a.startsWith(v):a.toLowerCase().startsWith(v.toLowerCase())),key=ok?a+'|'+v.length:'';
  if(key!==ghostKey){ghostKey=key;el.textContent='';if(ok){const i=document.createElement('i');i.textContent=a.slice(0,v.length);el.appendChild(i);el.appendChild(document.createTextNode(a.slice(v.length)));}el.classList.toggle('on',!!ok);}
  if(ok){const g=clamp((S-1.5)/Math.max(.01,skill(P.peak)-1.5),0,1);el.style.setProperty('--g',(.16+.26*g).toFixed(2));}
}
function syncPlay(p,t){
  if(needFocus){needFocus=false;focusInput();}
  put('pl-title','Problem '+G.round+': '+TITLES[(G.round-1)%TITLES.length]);
  const pk=G.need+'/'+p.progress;if(pk!==pipKey){pipKey=pk;const el=$('pl-pips');el.textContent='';for(let k=0;k<G.need;k++){const i=document.createElement('i');if(k<p.progress)i.className='on';el.appendChild(i);}}
  let bub='',bc='bubble',sec='',frac=0,canType=false,canNext=false,letters=false;const bz=busy(p),dist=t<p.distractedUntil,rk=G.order.indexOf(p.i),S=skill(p.bac);
  if(G.phase==='countdown'){bub=String(clamp(3-Math.floor(t-G.tPhase),1,3));bc='bubble big';}
  else if(p.asleep)bub='Zzz … Du sover, til du er under '+da(G.set.blackout-P.blackWake)+' promille.';
  else if(bz&&p.act.type==='dragen')bub='Du er udenfor og laver Dragen. Tilbage om '+Math.ceil(p.act.t0+p.act.dur-t)+' s.';
  else if(p.done)bub=rk>=0?'Færdig som nr. '+(rk+1)+'. Nu venter du på de andre.':'Færdig, men runden var allerede afgjort.';
  else if(bz&&p.act.type==='bar')bub='Du blander pissegode drinks. Klar om '+Math.ceil(p.act.t0+p.act.dur-t)+' s.';
  else if(bz&&p.act.type==='cast')bub='Du korrumperer …';
  else if(bz&&p.act.type==='allo')bub='Allo!';
  else if(p.st==='task'&&p.task){const left=p.task.T-(t-p.task.t0);frac=clamp(left/p.task.T,0,1);sec=da(Math.max(0,left),1)+' s';if(dist){bub='ALLO!';bc='bubble allo';}else{bub=p.task.prompt;canType=true;letters=true;}}
  else if(p.st==='between'){if(dist){bub='ALLO!';bc='bubble allo';}else{bub=(p.msg?p.msg+' ':'')+'Tryk Enter for næste opgave.';canNext=true;}}
  const amp=letters?clamp((p.bac-P.peak-ZONE)/.22,0,1):0;if(amp>.02)bc+=reduce?' wobs':' wob';
  setBubble(bub,bc,letters);$('pl-bubble').style.setProperty('--amp',amp.toFixed(2));
  put('pl-sec',sec);$('pl-bar').style.width=(frac*100).toFixed(1)+'%';
  if(inp.readOnly===canType)inp.readOnly=!canType;dis('pl-next',!canNext);put('pl-note',t-G.noteAt<4?G.note:'');syncGhost(p,S,canType);
  const cu=canUse(p);let lab=p.ch.abil;
  if(!cu&&!bz&&!p.asleep){if(t<p.cdUntil)lab+=' (klar om '+Math.ceil(p.cdUntil-t)+' s)';else if(p.ch.id==='christian'&&p.bac<=P.peak)lab+=' (kræver over '+da(P.peak)+' promille)';}
  put('pl-abil',lab);dis('pl-abil',!cu);if(tgOpen&&!cu)closeTargets();
  show('pl-stop',G.phase==='play'&&isHost()&&t-G.tPhase>STALL);
}
function syncEnd(){
  const g=G.g,c=giftClock(g),st=c.st,gifts=g.gifts||{},last=G.round>=G.set.rounds;
  put('en-count',st>=2?(last?'Sidste omgang er drukket om ':'Næste problem om ')+Math.max(0,Math.ceil(c.tn-G.t))+' s.':'');
  const key=[g.gid,g.r,st,gifts[0]?1:0,gifts[1]?1:0,G.me,amCoord()].join('|');if(key===endKey)return;endKey=key;
  put('en-title','Runde '+G.round+' er slut');const ol=$('en-rank');ol.textContent='';
  const add=s=>{const li=document.createElement('li');li.textContent=s;ol.appendChild(li);};
  G.order.forEach((i,k)=>add(subj(G.players[i])+(k===0?' deler to øl ud':k===1?' deler én øl ud':' nåede det lige')));
  for(const q of G.players.filter(q=>!G.order.includes(q.i)).sort((a,b)=>b.progress-a.progress))add(subj(q)+' nåede det ikke');
  const log=[];for(const k of [0,1]){const gf=gifts[k];if(gf)log.push(subj(G.players[gf.f])+' giver en øl til '+listDa(String(gf.to).split('').map(i=>obj(G.players[+i])))+'.');}
  put('en-log',log.join(' '));const picks=$('en-picks'),go=$('en-go'),next=$('en-next');picks.textContent='';
  if(st<=1){const giver=G.players[G.order[st]],need=st?1:2;next.hidden=true;
    if(giver&&giver.i===G.me&&!G.auto){put('en-ask',need===2?'Vælg to, der skal have en øl:':'Vælg én, der skal have en øl:');const btns=[];G.picks=[];
      const upd=()=>{for(const q of btns)q[0].setAttribute('aria-pressed',String(G.picks.includes(q[1])));go.disabled=G.picks.length!==need;};
      for(const o of G.players){if(o===giver)continue;const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=o.ch.name+(G.set.pub?' ('+da(o.bac)+')':'');
        b.onclick=()=>{const k=G.picks.indexOf(o.i);if(k>=0)G.picks.splice(k,1);else{if(G.picks.length>=need)G.picks.shift();G.picks.push(o.i);}upd();};btns.push([b,o.i]);picks.appendChild(b);}
      go.hidden=false;upd();}
    else{put('en-ask',giver?giver.ch.name+' vælger …':'');go.hidden=true;}}
  else{put('en-ask','');go.hidden=true;next.hidden=!amCoord();}
}
function buildOver(){
  const tb=$('ov-body');tb.textContent='';
  for(const p of G.players){const tr=document.createElement('tr');[p.i===G.me?'Dig':p.ch.name,p.stats.first,da(r2(p.stats.alc),1),Math.round(p.stats.peak)+' s',p.stats.wrong,p.stats.to].forEach((v,k)=>{const td=document.createElement(k?'td':'th');td.textContent=v;tr.appendChild(td);});tb.appendChild(tr);}
  $('ov-again').hidden=!isHost();$('ov-wait').textContent=isHost()?'':'Værten kan starte et nyt spil.';
}
function showOver(on){const el=$('over');if(on){buildOver();el.hidden=false;void el.offsetWidth;el.classList.add('on');}else{el.classList.remove('on');el.hidden=true;}}   // fades in over 2.6 s
function onEnter(){
  const p=G.players[G.me];if(!p||G.phase!=='play'||p.done||p.asleep||busy(p)||G.t<p.distractedUntil)return;
  if(p.st==='task'&&p.task){const v=inp.value;if(!v.trim())return;inp.value='';if(matches(v,p.task.answers))solve(p);else{wrong(p);const a=$('pl-ans');a.classList.remove('no');void a.offsetWidth;a.classList.add('no');}}
  else if(p.st==='between')beginTask(p);
}
function doSip(){const p=G.players[G.me];if(!p||G.phase==='lobby'||G.phase==='over'||p.dragen||p.asleep||G.t-p.lastSip<.4)return;p.lastSip=G.t;sip(p);}
function closeTargets(){tgOpen=false;$('pl-targets').textContent='';}
function doAbility(){
  const p=G.players[G.me];if(!p||!canUse(p))return;if(p.ch.id!=='schauser'){useAbility(p);return;}
  if(tgOpen){closeTargets();return;}tgOpen=true;const box=$('pl-targets');box.textContent='';
  for(const o of G.players){if(o===p||o.done)continue;const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=o.ch.name+' '+o.progress+'/'+G.need;b.onclick=()=>{closeTargets();useAbility(p,o);focusInput();};box.appendChild(b);}
  box.onkeydown=e=>{if(e.key==='Escape'){closeTargets();focusInput();}};if(box.firstChild)box.firstChild.focus();
}
// The game keys work wherever the focus happens to be, not only inside the answer line: a click on the drawing must not switch them off.
document.addEventListener('keydown',e=>{
  const p=G.players[G.me],ph=G.phase,t=e.target,tag=t&&t.tagName;
  if(!p||G.mode==='home'||ph==='lobby'||ph==='over'||e.metaKey||e.ctrlKey||e.altKey)return;
  if(t!==inp&&(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'))return;                 // some other field has the keys
  if(t===inp)p.lastKey=G.t;
  if(e.key==='ArrowUp'){e.preventDefault();doSip();}
  else if(e.key==='ArrowDown'){e.preventDefault();if(ph==='play'||ph==='countdown')doAbility();}
  else if(e.key==='Enter'){if(tag==='BUTTON')return;e.preventDefault();if(ph==='play'){onEnter();focusInput();}}
  else if(e.key.length===1&&t!==inp&&tag!=='BUTTON'&&ph==='play')focusInput();          // start typing anywhere and the letters land in the answer line
});
$('pl-next').onclick=()=>{onEnter();focusInput();};
$('pl-abil').onclick=()=>{doAbility();if(!tgOpen)focusInput();};
$('sip').onclick=$('pl-sip').onclick=()=>{doSip();if(G.phase==='play')focusInput();};
$('en-go').onclick=()=>{const st=giftStage(G.g),me=G.players[G.me];if(!me||st>1||G.order[st]!==G.me||G.picks.length!==(st?1:2))return;doGive(me,G.picks.map(i=>G.players[i]),st);};
$('pl-stop').onclick=()=>{if(isHost()&&G.g.ph==='round'&&G.phase==='play')endRound();};
$('en-next').onclick=()=>{if(amCoord()&&G.g.ph==='end'&&giftStage(G.g)>=2)net.patchGame({tn:r2(G.t)});};
$('ov-again').onclick=()=>{if(isHost())net.setGame({gid:G.g.gid||0,ph:'lobby'});};
$('lb-go').onclick=()=>{if(G.me<0)return;G.active=true;startGame();};
cards.forEach(b=>b.onclick=()=>{G.active=true;claim(+b.dataset.i).catch(fail);});
for(const id of ['set-pub','set-strict','set-rounds','set-black'])$(id).addEventListener('change',readSettings);
const errText=e=>{const m=String(e&&e.message||'');return m==='noroom'?'Der findes ikke noget spil med den kode.':m==='noconfig'?'Online-spil er ikke sat op endnu.':m==='nourl'?'firebase-config.js mangler linjen med databaseURL (se README).':m==='nocode'?'Kunne ikke finde en ledig kode. Prøv igen.'
  :m==='timeout'?'Databasen svarer ikke. Tjek nettet, og at databaseURL i firebase-config.js er rigtig.':/permission/i.test(m)?'Databasen afviste os. Tjek reglerne i Firebase-konsollen (se README).':'Kunne ikke få forbindelse. Tjek nettet og prøv igen.';};
const limit=(pr,ms)=>Promise.race([pr,new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),ms))]);
let connecting=false;
const connect=(make,msg)=>{if(connecting)return;connecting=true;G.active=true;homeMsg=msg;limit(make(),12000).then(()=>{homeMsg='';}).catch(e=>{fail(e);if(G.mode==='home')homeMsg=errText(e);}).then(()=>{connecting=false;});};
$('hm-create').onclick=()=>connect(createRoom,'Opretter spil …');
function tryJoin(){const code=$('hm-code').value.trim().toUpperCase();if(!/^[A-Z]{4}$/.test(code)){homeMsg='Koden er fire bogstaver.';return;}connect(()=>joinRoom(code),'Finder spillet …');}
$('hm-join').onclick=tryJoin;$('hm-code').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();tryJoin();}});
$('hm-solo').onclick=()=>{G.active=true;enterSolo();};
$('lb-leave').onclick=()=>{leaveRoom();try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}};
$('lb-copy').onclick=()=>{const url=location.origin+location.pathname+'#'+G.code;try{navigator.clipboard.writeText(url).then(()=>{copyAt=performance.now();},()=>{});}catch(e){}};

/* ---------- workshop: scene jumps, test buttons and the curve sliders (solo only) ---------- */
function toPlay(){if(G.mode!=='solo')enterSolo();G.active=true;if(G.g.ph==='lobby'||G.g.ph==='over')startGame();else if(G.g.ph==='end')startRound(G.round+1);if(G.phase==='countdown'){net.patchGame({t0:r2(G.t-3.01)});}}
function jump(k){
  if(online())return;
  if(k==='lobby'){enterSolo();return;}
  if(k==='play'){if(G.mode!=='solo')enterSolo();G.active=true;if(G.g.ph==='lobby'||G.g.ph==='over')startGame();else if(G.g.ph==='end')startRound(G.round+1);return;}
  if(k==='over'){toPlay();net.patchGame({ph:'over',te:r2(G.t)});return;}
  if(G.g.ph==='end')return;toPlay();if(G.phase!=='play')return;
  const fin=p=>{if(p.done||G.order.length>=3)return;p.progress=G.need;p.task=null;p.done=true;p.doneAt=G.t;p.st='done';net.finish(p.i);};
  fin(G.players[G.me]);for(const p of G.players.filter(q=>!q.done).sort(()=>Math.random()-.5))fin(p);
  endRound();
}
function demo(id){
  if(online())return;toPlay();if(G.phase!=='play')return;const p=G.players.find(q=>q.ch.id===id);if(busy(p)||p.asleep)return;let tg=null;
  if(id==='schauser'){const o=G.players.filter(q=>q!==p&&!q.done);tg=o.find(q=>q.i===G.me)||o[0];if(!tg)return;if(tg.progress<1)tg.progress=1;}
  if(id==='christian'&&p.bac<P.peak+.06){p.bac=.36;p.intakes=[];}
  useAbility(p,tg,true);
}
function setBac(k){
  if(online())return;const p=G.players[G.me];if(!p||p.dragen)return;
  if(k==='peak'){p.bac=P.peak;p.intakes=[];}else if(k==='over'){p.bac=P.peak+.16;p.intakes=[];}else if(k==='zero'){p.bac=0;p.intakes=[];}else if(k==='black'){p.bac=G.set.blackout+.08;p.intakes=[];}
  else{say(p,'+1 øl');drinkWhole(p,'chug');}
}
document.querySelectorAll('[data-jump]').forEach(b=>b.onclick=()=>{jump(b.dataset.jump);focusInput();});
document.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>demo(b.dataset.demo));
document.querySelectorAll('[data-bac]').forEach(b=>b.onclick=()=>setBac(b.dataset.bac));
const SL={sigma:v=>'±'+da(v,3)+' ‰',height:v=>'+'+da(v,1)+' × ædru evne',slope:v=>'−'+Math.round(v*P.beer*100)+' % pr. øl',decayMin:v=>da(v)+' ‰',absorb:v=>v+' s',baseTime:v=>v+' s'};
function syncLab(){
  reZone();for(const k in SL){$('s-'+k).value=P[k];$('o-'+k).textContent=SL[k](P[k]);}
  const S0=skill(0),Sp=skill(P.peak),tn=['','lette','middelsvære','svære'],sipB=P.beer/P.sips,burn=P.decayMin/60;
  $('r1').textContent='Ædru får du '+da(P.baseTime*S0,1)+' s pr. opgave og '+tn[tierOf(S0)]+' opgaver.';
  $('r2').textContent='På toppen ved '+da(P.peak)+' ‰ får du '+da(P.baseTime*Sp,1)+' s pr. opgave og '+tn[tierOf(Sp)]+' opgaver.';
  $('r3').textContent=tierOf(Sp)===1?'Zonen med lette opgaver går fra '+da(P.peak-ZONE,3)+' til '+da(P.peak+ZONE,3)+' ‰. Den er '+da(2*ZONE/sipB,1)+' tåre bred, og uden at drikke falder du igennem den på '+Math.round(2*ZONE/burn)+' s.':'Med de her tal når toppen aldrig op til de lette opgaver.';
  $('r4').textContent='At holde et niveau koster en tår hvert '+da(sipB/burn,1)+' s. Fra ædru er toppen '+da(P.peak/P.beer,1)+' øl væk.';
}
for(const k in SL)$('s-'+k).oninput=e=>{if(online())return;P[k]=+e.target.value;syncLab();};
$('lab-reset').onclick=()=>{if(online())return;for(const k in SL)P[k]=P0[k];syncLab();};

/* ---------- boot ---------- */
const mq=window.matchMedia('(prefers-reduced-motion: reduce)');reduce=mq.matches;if(mq.addEventListener)mq.addEventListener('change',e=>{reduce=e.matches;});
try{G.uid=sessionStorage.getItem('oeuler-uid')||'';}catch(e){}
if(!G.uid){G.uid='u'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);try{sessionStorage.setItem('oeuler-uid',G.uid);}catch(e){}}
fetch('opgaver.txt',{cache:'no-cache'}).then(r=>r.ok?r.text():Promise.reject(new Error('opgaver'))).then(t=>{const a=parseTasks(t);if([1,2,3].every(k=>a.some(q=>q[0]===k)))TASKS=a;}).catch(()=>{});
// Handy from the browser console, and what the tests drive.
window.oeuler={G,P,clock,net,skill,pend,matches,tasks:()=>TASKS,manual(on){G.manual=on!==false;clock.man=G.t;},step(dt){clock.man+=dt;G.t=clock.man;step(dt);},render:()=>render(performance.now()),
  jump,demo,setBac,useAbility,autoTargets,enterSolo,createRoom,joinRoom,claim,startGame,amCoord,isHost,stage:()=>giftStage(G.g),gift:(f,to)=>playGift({f,to:String(to),t:G.t})};
function start(d){
  d=d||{};if(d.P)for(const k in SL)if(typeof d.P[k]==='number')P[k]=d.P[k];if(d.set)G.set=cleanSet(d.set);
  resetPlayers();syncSettings();syncLab();
  const hasFb=!!window.OEULER_FIREBASE,h=(location.hash||'').replace('#','').toUpperCase();
  if(!hasFb){$('hm-create').disabled=true;$('hm-join').disabled=true;$('hm-code').disabled=true;homeMsg=window.claude?'Her i forhåndsvisningen kan du spille alene mod bots. Online-spillet virker, når siden ligger på jeres egen adresse.':'Online-spil kræver en Firebase-nøgle i firebase-config.js (se README). Indtil da kan du spille alene mod bots.';}
  else if(/^[A-Z]{4}$/.test(h)){connect(()=>joinRoom(h),'Finder spillet '+h+' …');G.active=false;}
  beat(tick,60);requestAnimationFrame(frame);
}
window.claude?.hot?.snapshot?.(()=>({P:Object.fromEntries(Object.keys(SL).map(k=>[k,P[k]])),set:G.set}));
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data??{});
})();
