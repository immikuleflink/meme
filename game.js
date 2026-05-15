// ============================================================
// FIREBASE REST API - fungerer fra alle nettsider
// ============================================================
const FB = 'https://kaarevikens-make-it-meme-default-rtdb.europe-west1.firebasedatabase.app';

async function fbSet(p,v){await fetch(FB+p+'.json',{method:'PUT',body:JSON.stringify(v),headers:{'Content-Type':'application/json'}});}
async function fbPatch(p,v){await fetch(FB+p+'.json',{method:'PATCH',body:JSON.stringify(v),headers:{'Content-Type':'application/json'}});}
async function fbGet(p){const r=await fetch(FB+p+'.json');return r.json();}
async function fbDel(p){await fetch(FB+p+'.json',{method:'DELETE'});}

// Poll every 1 second
function fbListen(path, cb){
  let prev=null;
  const iv=setInterval(async()=>{
    try{const v=await fbGet(path);const s=JSON.stringify(v);if(s!==prev){prev=s;cb(v);}}catch{}
  },1000);
  cb(null); // initial
  return iv;
}

// ============================================================
// STATE
// ============================================================
const S={name:'',id:'',code:'',isHost:false,rounds:3,time:60,round:0,selPack:'builtin',customImgs:[],sounds:{},selSound:null,timerIv:null,timeLeft:60,voteIdx:0,myVotes:{},votingSubs:[],totalScores:{},listeners:[],_vsnd:null,_rimgs:[]};
const COLORS=['#f0b429','#e8364f','#3ecf6a','#60a5fa','#c084fc','#fb923c','#f472b6','#34d399'];
let audioCtx;
const soundBufs={};

function getAudio(){if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();return audioCtx;}

// ============================================================
// HELPERS
// ============================================================
function show(id){document.querySelectorAll('.scr').forEach(s=>s.classList.remove('on'));document.getElementById('scr-'+id).classList.add('on');}
function toast(m,col){document.querySelector('.toast')?.remove();const e=document.createElement('div');e.className='toast';if(col)e.style.borderColor=col;e.textContent=m;document.body.appendChild(e);setTimeout(()=>e.remove(),3200);}
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function genId(){return Math.random().toString(36).slice(2,10);}
function genCode(){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let r='';for(let i=0;i<6;i++)r+=c[Math.floor(Math.random()*c.length)];return r;}
function stopL(){S.listeners.forEach(iv=>clearInterval(iv));S.listeners=[];}

function setConn(ok,txt){
  const d=document.getElementById('cdot'),t=document.getElementById('ctxt');
  if(d){d.className='cdot'+(ok?' ok':'');}
  if(t)t.textContent=txt;
}

function copyCode(){
  const code=S.code||document.getElementById('disp-code').textContent;
  if(!code||code==='------')return;
  navigator.clipboard.writeText(code).then(()=>toast('Koden "'+code+'" er kopiert!')).catch(()=>toast('Koden er: '+code));
}

// Test connection
async function testConn(){
  try{
    await fbGet('/.info/connected');
    setConn(true,'Tilkoblet — klar til spilling!');
  }catch{
    setConn(false,'Ingen tilkobling. Sjekk internett.');
  }
}

// ============================================================
// AUDIO
// ============================================================
async function loadSnd(id,url){
  try{const ctx=getAudio();const r=await fetch(url);const ab=await r.arrayBuffer();soundBufs[id]=await ctx.decodeAudioData(ab);}
  catch(e){console.warn('lyd feil',e);}
}
function playBuf(id){
  const buf=soundBufs[id];if(!buf)return;
  const ctx=getAudio();if(ctx.state==='suspended')ctx.resume();
  const s=ctx.createBufferSource();s.buffer=buf;s.connect(ctx.destination);s.start(0);
}

// ============================================================
// PACKS
// ============================================================
const PM={builtin:{name:'Standard',count:6},custom:{name:'Mitt album',count:0}};
const BC=['#1a1a2e','#16213e','#0f3460','#2b2d42','#1c1c2e','#0a1628'];
const BL=['Blank meme 1','Blank meme 2','Blank meme 3','Blank meme 4','Blank meme 5','Blank meme 6'];
const BIMGS=BL.map((l,i)=>{
  const c=document.createElement('canvas');c.width=400;c.height=300;
  const x=c.getContext('2d');
  x.fillStyle=BC[i];x.fillRect(0,0,400,300);
  x.fillStyle='rgba(255,255,255,.06)';
  for(let j=0;j<8;j++){x.beginPath();x.arc(Math.random()*400,Math.random()*300,Math.random()*60+20,0,Math.PI*2);x.fill();}
  x.fillStyle='rgba(255,255,255,.12)';x.fillRect(0,130,400,40);
  x.fillStyle='#fff';x.font='bold 26px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(l,200,150);
  return c.toDataURL();
});

function getPImgs(){return S.selPack==='custom'&&S.customImgs.length?S.customImgs:BIMGS;}
function renderPacks(){
  PM.custom.count=S.customImgs.length;
  document.getElementById('pack-grid').innerHTML=Object.entries(PM).map(([id,pk])=>
    `<div class="pcard ${S.selPack===id?'sel':''}" onclick="selPack('${id}')"><div class="pcard-name">${esc(pk.name)}</div><div class="pcard-cnt">${pk.count} bilder</div></div>`).join('');
}
function selPack(id){
  if(id==='custom'&&!S.customImgs.length){toast('Last opp bilder forst!');return;}
  S.selPack=id;renderPacks();
}
function uploadImgs(e){
  const f=Array.from(e.target.files);if(!f.length)return;
  S.customImgs=[];let d=0;
  f.forEach(fi=>{const r=new FileReader();r.onload=ev=>{S.customImgs.push(ev.target.result);if(++d===f.length){toast('Lastet opp '+d+' bilder!');PM.custom.count=d;renderPacks();}};r.readAsDataURL(fi);});
}

// ============================================================
// SOUNDS
// ============================================================
function uploadSounds(e){
  const f=Array.from(e.target.files);if(!f.length)return;
  let d=0;
  f.forEach(fi=>{
    if(fi.size>1500000){toast(fi.name.slice(0,20)+' er for stor (maks 1.5MB)');return;}
    const r=new FileReader();
    r.onload=async ev=>{
      const id='s'+genId();
      const sd={id,name:fi.name.replace(/\.[^.]+$/,''),dataUrl:ev.target.result};
      S.sounds[id]=sd;
      await loadSnd(id,ev.target.result);
      try{await fbPatch('/rooms/'+S.code+'/sounds',{[id]:{id,name:sd.name,dataUrl:ev.target.result}});}catch{}
      if(++d===f.length){toast('Lastet opp '+d+' lydklipp!');}
      renderLobSounds(S.sounds);
    };
    r.readAsDataURL(fi);
  });
}
function renderLobSounds(sounds){
  const el=document.getElementById('lobby-sounds');
  const e=Object.entries(sounds||{});
  if(!e.length){el.innerHTML='<div style="font-size:.75rem;color:var(--txt2);padding:.35rem">Ingen lyder lastet opp enda.</div>';return;}
  el.innerHTML=e.map(([id,sd])=>`<div class="lsitem" onclick="playBuf('${id}')"><span class="lsn">${esc(sd.name)}</span><span style="font-size:.65rem;color:var(--txt2)">Klikk for spille</span></div>`).join('');
}
function renderSndGrid(){
  const el=document.getElementById('sgrid');
  const e=Object.entries(S.sounds||{});
  if(!e.length){el.innerHTML='<div style="font-size:.75rem;color:var(--txt2)">Ingen lyder. Vert kan laste opp i lobbyen.</div>';return;}
  el.innerHTML=e.map(([id,sd])=>`<div class="sitem ${S.selSound===id?'sel':''}" onclick="selSound('${id}')"><span class="sn">${esc(sd.name)}</span></div>`).join('');
}
function selSound(id){
  if(S.selSound===id){S.selSound=null;document.getElementById('selbar').innerHTML='';document.getElementById('prev-snd').style.display='none';}
  else{S.selSound=id;const sd=(S.sounds||{})[id];document.getElementById('selbar').innerHTML=`<div class="selbar2">Valgt lyd: <strong>${esc(sd?.name||id)}</strong><span class="rm" onclick="selSound('${id}')">X</span></div>`;document.getElementById('prev-snd').style.display='';playBuf(id);}
  renderSndGrid();
}
function prevSnd(){if(S.selSound)playBuf(S.selSound);}

// ============================================================
// TABS
// ============================================================
function swTab(t){
  document.getElementById('t-create').classList.toggle('on',t==='create');
  document.getElementById('t-join').classList.toggle('on',t==='join');
  document.getElementById('pane-create').style.display=t==='create'?'':'none';
  document.getElementById('pane-join').style.display=t==='join'?'':'none';
}

// ============================================================
// CREATE ROOM
// ============================================================
async function createRoom(){
  const name=document.getElementById('inp-name').value.trim();
  if(!name){toast('Skriv inn et brukernavn!');return;}
  S.name=name;S.id=genId();S.isHost=true;
  S.rounds=parseInt(document.getElementById('inp-rounds').value)||3;
  S.time=parseInt(document.getElementById('inp-time').value)||60;
  S.code=genCode();S.totalScores={};
  try{
    await fbSet('/rooms/'+S.code,{
      code:S.code,host:S.id,rounds:S.rounds,time:S.time,
      status:'lobby',selPack:'builtin',
      players:{[S.id]:{id:S.id,name,color:COLORS[0],isHost:true}},
      submissions:{},votes:{},totalScores:{},
      roundImages:[],gameState:{phase:'lobby',submittedIds:{}},sounds:{}
    });
    showLobby();
  }catch(e){toast('Feil: '+e.message);}
}

// ============================================================
// JOIN ROOM
// ============================================================
async function joinRoom(){
  const name=document.getElementById('inp-name').value.trim();
  const code=document.getElementById('inp-code').value.trim().toUpperCase();
  if(!name){toast('Skriv inn et brukernavn!');return;}
  if(code.length<4){toast('Skriv inn rom-koden!');return;}
  try{
    const room=await fbGet('/rooms/'+code);
    if(!room){toast('Fant ikke rommet. Sjekk koden!');return;}
    if(room.status!=='lobby'){toast('Spillet har allerede startet!');return;}
    S.name=name;S.id=genId();S.isHost=false;S.code=code;
    S.rounds=room.rounds;S.time=room.time;
    const color=COLORS[Object.keys(room.players||{}).length%COLORS.length];
    await fbPatch('/rooms/'+code+'/players',{[S.id]:{id:S.id,name,color,isHost:false}});
    showLobby();
  }catch(e){toast('Feil: '+e.message);}
}

// ============================================================
// LOBBY
// ============================================================
function showLobby(){
  show('lobby');
  document.getElementById('disp-code').textContent=S.code;
  renderPacks();stopL();
  const iv=fbListen('/rooms/'+S.code,onRoom);
  S.listeners.push(iv);
}

function onRoom(room){
  if(!room)return;
  const players=Object.values(room.players||{});
  S.rounds=room.rounds;S.time=room.time;
  document.getElementById('p-count').textContent=players.length;
  document.getElementById('p-list').innerHTML=players.map(p=>`
    <div class="pi">
      <div class="pav" style="background:${p.color}22;color:${p.color}">${esc(p.name[0].toUpperCase())}</div>
      <div style="font-weight:600">${esc(p.name)}</div>
      ${p.isHost?'<span class="hbadge">Vert</span>':'<div class="rdot"></div>'}
    </div>`).join('');
  if(room.sounds){
    S.sounds=room.sounds;
    Object.entries(room.sounds).forEach(([id,sd])=>{if(!soundBufs[id])loadSnd(id,sd.dataUrl);});
    renderLobSounds(room.sounds);
  }
  document.getElementById('host-ctrl').style.display=S.isHost?'':'none';
  document.getElementById('guest-wait').style.display=S.isHost?'none':'';
  renderPacks();
  // Transition to game
  if(room.status==='playing'&&document.getElementById('scr-lobby').classList.contains('on')){
    stopL();beginGame(room);
  }
}

// ============================================================
// START GAME
// ============================================================
async function startGame(){
  const room=await fbGet('/rooms/'+S.code);if(!room)return;
  const players=Object.values(room.players||{});
  if(!players.length){toast('Trenger minst en spiller!');return;}
  const imgs=shuffle([...getPImgs()]);
  const ts=Object.fromEntries(players.map(p=>[p.id,0]));
  await fbPatch('/rooms/'+S.code,{
    status:'playing',currentRound:1,roundImages:imgs,
    submissions:{},votes:{},totalScores:ts,
    gameState:{phase:'caption',submittedIds:{}}
  });
}

// ============================================================
// GAME ROUND
// ============================================================
async function beginGame(rd){
  const room=rd||await fbGet('/rooms/'+S.code);
  S.round=room.currentRound;S.totalScores=room.totalScores||{};S.sounds=room.sounds||{};
  Object.entries(S.sounds).forEach(([id,sd])=>{if(!soundBufs[id])loadSnd(id,sd.dataUrl);});
  const ii=(S.round-1)%(room.roundImages?.length||1);
  const img=room.roundImages?.[ii]||BIMGS[0];
  show('game');
  document.getElementById('rnd-lbl').textContent='Runde '+S.round+' av '+room.rounds;
  document.getElementById('rnd-prog').style.width=(S.round/room.rounds*100)+'%';
  document.getElementById('my-score').textContent=S.totalScores[S.id]||0;
  document.getElementById('mimg').src=img;
  document.getElementById('cinput').value='';
  document.getElementById('cinput').disabled=false;
  document.getElementById('sbtn').disabled=false;
  document.getElementById('subov').style.display='none';
  S.selSound=null;
  document.getElementById('selbar').innerHTML='';
  document.getElementById('prev-snd').style.display='none';
  renderSndGrid();
  const dc=document.getElementById('dcap');dc.textContent='Din tekst her';
  initDrag();
  setTimeout(()=>snap('bc'),80);
  startTimer(room.time,()=>submitMeme(true));
  stopL();
  const iv=fbListen('/rooms/'+S.code+'/gameState',gs=>{
    if(gs?.phase==='voting'){stopL();clearInterval(S.timerIv);startVoting();}
  });
  S.listeners.push(iv);
}

// ============================================================
// TIMER
// ============================================================
function startTimer(sec,cb){
  clearInterval(S.timerIv);S.timeLeft=sec;
  const circ=150.8;
  function tick(){
    const pct=S.timeLeft/sec;
    const rf=document.getElementById('rfg');
    if(rf){rf.style.strokeDashoffset=circ*(1-pct);rf.style.stroke=pct>.4?'var(--acc)':pct>.2?'#fb923c':'var(--red)';}
    const td=document.getElementById('tdsp');if(td)td.textContent=Math.ceil(S.timeLeft);
    if(S.timeLeft<=0){clearInterval(S.timerIv);cb();}else S.timeLeft-=.5;
  }
  tick();S.timerIv=setInterval(tick,500);
}

// ============================================================
// DRAG CAPTION
// ============================================================
function initDrag(){
  const el=document.getElementById('dcap'),wrap=document.getElementById('mwrap');
  let ox=0,oy=0,sx=0,sy=0,dg=false;
  const start=(cx,cy)=>{dg=true;el.classList.add('drag');const wr=wrap.getBoundingClientRect(),er=el.getBoundingClientRect();sx=cx;sy=cy;ox=er.left-wr.left;oy=er.top-wr.top;el.style.cssText+=';left:'+ox+'px;top:'+oy+'px;bottom:auto;right:auto;';};
  const move=(cx,cy)=>{if(!dg)return;const wr=wrap.getBoundingClientRect();const nx=Math.max(0,Math.min(ox+(cx-sx),wr.width-el.offsetWidth));const ny=Math.max(0,Math.min(oy+(cy-sy),wr.height-el.offsetHeight));el.style.left=nx+'px';el.style.top=ny+'px';};
  const end=()=>{dg=false;el.classList.remove('drag');};
  el.onmousedown=e=>{e.preventDefault();start(e.clientX,e.clientY);};
  document.addEventListener('mousemove',e=>move(e.clientX,e.clientY));
  document.addEventListener('mouseup',end);
  el.ontouchstart=e=>{e.preventDefault();start(e.touches[0].clientX,e.touches[0].clientY);};
  document.addEventListener('touchmove',e=>move(e.touches[0].clientX,e.touches[0].clientY),{passive:true});
  document.addEventListener('touchend',end);
}

function snap(p){
  const el=document.getElementById('dcap'),wrap=document.getElementById('mwrap');
  el.style.left='0';el.style.top='0';el.style.bottom='auto';el.style.right='auto';
  requestAnimationFrame(()=>{
    const wr=wrap.getBoundingClientRect(),ew=el.offsetWidth||140,eh=el.offsetHeight||46,pad=8;
    const m={tl:{x:pad,y:pad},tc:{x:(wr.width-ew)/2,y:pad},tr:{x:wr.width-ew-pad,y:pad},ml:{x:pad,y:(wr.height-eh)/2},mc:{x:(wr.width-ew)/2,y:(wr.height-eh)/2},mr:{x:wr.width-ew-pad,y:(wr.height-eh)/2},bl:{x:pad,y:wr.height-eh-pad},bc:{x:(wr.width-ew)/2,y:wr.height-eh-pad},br:{x:wr.width-ew-pad,y:wr.height-eh-pad}};
    const pos=m[p]||m.bc;el.style.left=Math.max(0,pos.x)+'px';el.style.top=Math.max(0,pos.y)+'px';
  });
}

function onCapIn(){const v=document.getElementById('cinput').value;document.getElementById('dcap').textContent=v||'Din tekst her';}

// ============================================================
// SUBMIT MEME
// ============================================================
async function submitMeme(auto=false){
  const cap=document.getElementById('cinput').value.trim();
  if(!cap&&!auto){toast('Skriv en caption forst!');return;}
  clearInterval(S.timerIv);
  document.getElementById('cinput').disabled=true;
  document.getElementById('sbtn').disabled=true;
  try{
    const room=await fbGet('/rooms/'+S.code);if(!room)return;
    const key=S.id+'_r'+S.round;
    if(room.submissions?.[key])return; // already submitted
    const el=document.getElementById('dcap'),wrap=document.getElementById('mwrap');
    const wr=wrap.getBoundingClientRect(),er=el.getBoundingClientRect();
    const capX=((er.left-wr.left)/wr.width)*100,capY=((er.top-wr.top)/wr.height)*100;
    const ii=(S.round-1)%(room.roundImages?.length||1);
    await fbPatch('/rooms/'+S.code+'/submissions',{[key]:{playerId:S.id,playerName:S.name,round:S.round,caption:cap||'(ingen tekst)',soundId:S.selSound||null,capX,capY,imgIdx:ii}});
    await fbPatch('/rooms/'+S.code+'/gameState/submittedIds',{[S.id]:true});
    document.getElementById('subov').style.display='';
    // Check if all done
    const upd=await fbGet('/rooms/'+S.code);
    const sids=Object.keys(upd.gameState?.submittedIds||{});
    const pids=Object.keys(upd.players||{});
    document.getElementById('wait-cnt').textContent=sids.length+' av '+pids.length+' spillere har sendt inn';
    if(S.isHost&&sids.length>=pids.length){
      await fbPatch('/rooms/'+S.code,{status:'voting'});
      await fbPatch('/rooms/'+S.code+'/gameState',{phase:'voting'});
    }
  }catch(e){toast('Feil ved innlevering: '+e.message);}
}

// ============================================================
// VOTING
// ============================================================
async function startVoting(){
  const room=await fbGet('/rooms/'+S.code);if(!room)return;
  const subs=Object.values(room.submissions||{}).filter(s=>s.round===room.currentRound&&s.playerId!==S.id);
  S.votingSubs=subs;S.voteIdx=0;S.myVotes={};S.sounds=room.sounds||{};S._rimgs=room.roundImages||BIMGS;
  show('voting');
  document.getElementById('v-rnd-lbl').textContent='Stemming - Runde '+room.currentRound;
  if(!subs.length){
    document.getElementById('vcard').style.display='none';
    document.getElementById('v-done').style.display='';
    document.getElementById('show-sc').style.display='';
    return;
  }
  renderVCard();
}

function renderVCard(){
  const subs=S.votingSubs,idx=S.voteIdx;
  document.getElementById('v-prog').textContent='Meme '+(idx+1)+' av '+subs.length;
  if(idx>=subs.length){
    document.getElementById('vcard').style.display='none';
    document.getElementById('v-done').style.display='';
    document.getElementById('show-sc').style.display='';
    return;
  }
  document.getElementById('vcard').style.display='';
  document.getElementById('v-done').style.display='none';
  const sub=subs[idx];
  document.getElementById('vimg').src=(S._rimgs||BIMGS)[sub.imgIdx]||BIMGS[0];
  const vc=document.getElementById('vcap');vc.textContent=sub.caption;vc.style.left=(sub.capX||50)+'%';vc.style.top=(sub.capY||80)+'%';
  document.getElementById('vauth').textContent='av '+sub.playerName;
  const vs=document.getElementById('vsnd');
  if(sub.soundId&&soundBufs[sub.soundId]){vs.style.display='';S._vsnd=sub.soundId;}
  else{vs.style.display='none';}
  ['l','m','d'].forEach(v=>document.getElementById('v'+v).classList.remove('ch'));
  const ch=S.myVotes[sub.playerId];
  if(ch==='like')document.getElementById('vl').classList.add('ch');
  if(ch==='meh')document.getElementById('vm').classList.add('ch');
  if(ch==='dislike')document.getElementById('vd').classList.add('ch');
  document.getElementById('show-sc').style.display=idx>=subs.length-1?'':'none';
}

function playVS(){if(S._vsnd)playBuf(S._vsnd);}
function prevV(){if(S.voteIdx>0){S.voteIdx--;renderVCard();}}
function nextV(){if(S.voteIdx<S.votingSubs.length-1){S.voteIdx++;renderVCard();}}

async function castVote(type){
  const sub=S.votingSubs[S.voteIdx];if(!sub)return;
  S.myVotes[sub.playerId]=type;
  try{await fbPatch('/rooms/'+S.code+'/votes',{['r'+S.round+'_'+sub.playerId+'_'+S.id]:type});}catch{}
  ['l','m','d'].forEach(v=>document.getElementById('v'+v).classList.remove('ch'));
  if(type==='like')document.getElementById('vl').classList.add('ch');
  if(type==='meh')document.getElementById('vm').classList.add('ch');
  if(type==='dislike')document.getElementById('vd').classList.add('ch');
  setTimeout(()=>{if(S.voteIdx<S.votingSubs.length-1){S.voteIdx++;renderVCard();}},550);
}

// ============================================================
// SCORES
// ============================================================
async function showRoundScores(){
  const room=await fbGet('/rooms/'+S.code);if(!room)return;
  const players=Object.values(room.players||{});
  const rsc=Object.fromEntries(players.map(p=>[p.id,0]));
  Object.entries(room.votes||{}).forEach(([k,v])=>{
    if(!k.startsWith('r'+room.currentRound+'_'))return;
    const pid=k.split('_')[1];
    if(v==='like')rsc[pid]=(rsc[pid]||0)+3;
    else if(v==='meh')rsc[pid]=(rsc[pid]||0)+1;
  });
  const total=Object.fromEntries(players.map(p=>[p.id,(room.totalScores[p.id]||0)+(rsc[p.id]||0)]));
  if(S.isHost){try{await fbPatch('/rooms/'+S.code,{totalScores:total});}catch{}}
  S.totalScores=total;
  const sorted=[...players].sort((a,b)=>(rsc[b.id]||0)-(rsc[a.id]||0));
  show('rsc');
  document.getElementById('rsc-title').textContent='Runde '+room.currentRound+' av '+room.rounds;
  document.getElementById('rsc-list').innerHTML=sorted.map((p,i)=>{
    const sub=Object.values(room.submissions||{}).find(s=>s.playerId===p.id&&s.round===room.currentRound);
    return`<div class="srow">
      <div class="srnk ${i===0?'g':i===1?'s':i===2?'b':''}">${i+1}</div>
      <div class="pav" style="background:${p.color}22;color:${p.color};width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0">${esc(p.name[0].toUpperCase())}</div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:700">${esc(p.name)}</div>
        ${sub?`<div style="font-size:.72rem;color:var(--txt2);font-style:italic;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">"${esc(sub.caption)}"</div>`:''}
      </div>
      <div class="spts">+${rsc[p.id]||0}p</div>
    </div>`;
  }).join('');
  const isLast=room.currentRound>=room.rounds;
  document.getElementById('nxt-btn').textContent=isLast?'Se vinnerlisten':'Neste runde';
  document.getElementById('nxt-btn').onclick=isLast?showFinal:nextRound;
}

async function nextRound(){
  const room=await fbGet('/rooms/'+S.code);if(!room)return;
  await fbPatch('/rooms/'+S.code,{
    currentRound:room.currentRound+1,
    status:'playing',
    gameState:{phase:'caption',submittedIds:{}}
  });
  const r=await fbGet('/rooms/'+S.code);
  beginGame(r);
}

// ============================================================
// FINAL
// ============================================================
async function showFinal(){
  const room=await fbGet('/rooms/'+S.code);if(!room)return;
  const players=Object.values(room.players||{});
  const total=S.totalScores||room.totalScores||{};
  const sorted=[...players].sort((a,b)=>(total[b.id]||0)-(total[a.id]||0));
  show('final');spawnConfetti();
  const top=sorted.slice(0,3);
  const order=top.length>=2?[top[1],top[0],top[2]].filter(Boolean):[top[0]].filter(Boolean);
  const cls=['p2b','p1b','p3b'],lbl=['2.','1.','3.'];
  document.getElementById('podium').innerHTML=order.map((p,i)=>`
    <div class="pcol">
      <div style="width:44px;height:44px;border-radius:50%;background:${p.color}22;color:${p.color};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:.9rem">${esc(p.name[0].toUpperCase())}</div>
      <div class="pblk ${cls[i]}">
        <div class="pnm">${esc(p.name)}</div>
        <div class="ppt">${total[p.id]||0}p</div>
        <div style="font-size:.7rem;color:rgba(255,255,255,.65)">${lbl[i]}</div>
      </div>
    </div>`).join('');
  document.getElementById('final-list').innerHTML=sorted.map((p,i)=>`
    <div class="srow">
      <div class="srnk ${i===0?'g':i===1?'s':i===2?'b':''}">${i+1}</div>
      <div style="width:34px;height:34px;border-radius:50%;background:${p.color}22;color:${p.color};display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0">${esc(p.name[0].toUpperCase())}</div>
      <div style="font-weight:600">${esc(p.name)}</div>
      <div class="spts">${total[p.id]||0}p</div>
    </div>`).join('');
}

function spawnConfetti(){
  const w=document.getElementById('cwrap');w.innerHTML='';
  const c=['#f0b429','#e8364f','#3ecf6a','#60a5fa','#c084fc','#fb923c'];
  for(let i=0;i<80;i++){const e=document.createElement('div');e.className='cp';e.style.left=Math.random()*100+'vw';e.style.background=c[i%c.length];e.style.animationDuration=(2+Math.random()*3)+'s';e.style.animationDelay=(Math.random()*2)+'s';w.appendChild(e);}
  setTimeout(()=>w.innerHTML='',7000);
}

async function playAgain(){
  stopL();clearInterval(S.timerIv);
  try{await fbPatch('/rooms/'+S.code,{status:'lobby',submissions:{},votes:{},totalScores:{},currentRound:0,gameState:{phase:'lobby',submittedIds:{}}});}catch{}
  showLobby();
}

async function leaveRoom(){
  stopL();clearInterval(S.timerIv);
  try{await fbPatch('/rooms/'+S.code+'/players',{[S.id]:null});}catch{}
  show('start');
}

// ============================================================
// INIT
// ============================================================
testConn();
document.getElementById('inp-name').addEventListener('keydown',e=>{if(e.key==='Enter'){document.getElementById('t-create').classList.contains('on')?createRoom():joinRoom();}});
document.getElementById('inp-code').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase();});
