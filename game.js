'use strict';
/* ============ DEADLOCK client core ============ */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const rnd = (a,b)=>a+Math.random()*(b-a);

const STANCE_DEFS = [
  {id:"STRIKE", name:"Strike", cost:0, beats:["FEINT","BREAK"], icon:'<svg viewBox="0 0 24 24"><path d="M12 3 L12 15 M8 15 L16 15 M9 19 L15 19"/></svg>', desc:"A clean cut. Punishes feints and breaks."},
  {id:"LUNGE", name:"Lunge", cost:3, beats:["GUARD","BREAK"], icon:'<svg viewBox="0 0 24 24"><path d="M4 12 L16 12 M16 8 L20 12 L16 16 M4 9 L4 15"/></svg>', desc:"Heavy thrust. Smashes guard. Costs charge."},
  {id:"GUARD", name:"Guard", cost:0, beats:["STRIKE","DASH"], icon:'<svg viewBox="0 0 24 24"><path d="M12 3 L19 6 L19 12 C19 17 15 20 12 21 C9 20 5 17 5 12 L5 6 Z"/></svg>', desc:"Rising shield. Turns blades aside, counters strikers."},
  {id:"FEINT", name:"Feint", cost:0, beats:["GUARD","LUNGE"], icon:'<svg viewBox="0 0 24 24"><path d="M6 14 C9 9 13 9 16 12 M16 12 C13 15 9 15 6 14 M14 6 L18 6"/></svg>', desc:"A false step. Baits guards and eats lunges."},
  {id:"DASH", name:"Dash", cost:0, beats:["STRIKE","LUNGE"], icon:'<svg viewBox="0 0 24 24"><path d="M3 12 L14 12 M11 8 L15 12 L11 16 M17 7 L21 12 L17 17"/></svg>', desc:"Slip past blades. Evades strikes and lunges."},
  {id:"BREAK", name:"Break", cost:4, beats:["DASH","FEINT"], icon:'<svg viewBox="0 0 24 24"><path d="M12 4 L12 10 M7 13 L17 13 M9 18 L15 18 M12 20 L12 23"/></svg>', desc:"The ground itself. Catches dashers and feinters. Costs charge."}
];
const SDEF = Object.fromEntries(STANCE_DEFS.map(d=>[d.id,d]));
const BEATS = Object.fromEntries(STANCE_DEFS.map(d=>[d.id,d.beats]));
function beats(a,b){ return BEATS[a] && BEATS[a].includes(b); }
function roundWinner(a,b){ if(a===b) return "draw"; return beats(a,b)?"a":"b"; }
const COST = Object.fromEntries(STANCE_DEFS.map(d=>[d.id,d.cost]));
const DMG = {STRIKE:16,LUNGE:26,GUARD:0,FEINT:0,DASH:0,BREAK:22};

/* mirrors the worker: exact same arithmetic so p2p and poll resolve identically */
function applyRound(s1,s2,hp1,hp2,c1,c2,w1,w2){
  let d1=0,d2=0,nc1=1,nc2=1,nw1=0,nw2=0;
  const w=roundWinner(s1,s2);
  if(w==="draw"){ d1=5; d2=5; }
  else if(w==="a"){
    if(s1==="GUARD") d2=8; else if(s1==="FEINT") nc1+=2; else if(s1==="DASH") nc1+=1;
    else d2=DMG[s1]||0;
    nw1=1;
  } else {
    if(s2==="GUARD") d1=8; else if(s2==="FEINT") nc2+=2; else if(s2==="DASH") nc2+=1;
    else d1=DMG[s2]||0;
    nw2=1;
  }
  return {d1,d2,h1:Math.max(0,hp1-d1),h2:Math.max(0,hp2-d2),
    c1:Math.min(6,c1-COST[s1]+nc1), c2:Math.min(6,c2-COST[s2]+nc2),
    w1:w1+nw1, w2:w2+nw2, w};
}
const tierOf = elo => elo>=1300?"PYRE-KING":elo>=1200?"INFERNO":elo>=1100?"FLARE":elo>=1000?"EMBER":elo>=900?"ASH":"CINDER";

/* ============ global state ============ */
const G = {
  token: localStorage.getItem("dl_token")||null,
  me: null, opp: null,
  match: null,        // {id, seed, side:'p1'|'p2'}
  mode: null,         // 'p2p' | 'poll' | 'bot'
  phase: "title",     // title|auth|lobby|matching|intro|lock|resolve|end
  screen: "scr-title",
  duel: null,         // live duel state
  botDiff: 1,
  timer: null,
  pendingRematch: false,
};
function saveTok(t){ G.token=t; t?localStorage.setItem("dl_token",t):localStorage.removeItem("dl_token"); }

/* ============ audio engine (all synthesized) ============ */
const AE = (()=> {
  let ctx=null, master=null, ambGain=null, ambOn=false, vol=0.7;
  function ensure(){
    if(ctx) return true;
    try{ ctx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ return false; }
    master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
  }
  function setVolume(v){ vol=v; if(master) master.gain.value=v; }
  function now(){ return ctx?ctx.currentTime:0; }
  function env(g,t0,a,peak,d){ g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(peak,t0+a); g.gain.exponentialRampToValueAtTime(0.0001,t0+a+d); }
  function osc(type,f0,f1,t0,dur,peak,dest){
    const o=ctx.createOscillator(), g=ctx.createGain();
    o.type=type; o.frequency.setValueAtTime(f0,t0); if(f1!==f0) o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t0+dur);
    env(g,t0,0.005,peak,dur); o.connect(g); g.connect(dest||master); o.start(t0); o.stop(t0+dur+0.1);
  }
  function noise(t0,dur,peak,fc,q,dest){
    const len=Math.max(1,ctx.sampleRate*dur), buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
    const src=ctx.createBufferSource(); src.buffer=buf;
    const f=ctx.createBiquadFilter(); f.type="bandpass"; f.frequency.value=fc; f.Q.value=q||1;
    const g=ctx.createGain(); env(g,t0,0.005,peak,dur);
    src.connect(f); f.connect(g); g.connect(dest||master); src.start(t0);
  }
  const S = {
    tick(){ if(!ensure())return; const t=now(); osc("square",880,880,t,0.05,0.05); },
    lock(){ if(!ensure())return; const t=now(); osc("square",220,140,t,0.12,0.2); noise(t,0.08,0.1,2400,2); },
    whoosh(){ if(!ensure())return; const t=now(); noise(t,0.25,0.3,900,0.6); osc("sawtooth",300,80,t,0.25,0.08); },
    clang(){ if(!ensure())return; const t=now();
      [2470,3120,4180].forEach((f,i)=>osc("triangle",f,f*0.98,t+i*0.012,0.3-i*0.07,0.12));
      noise(t,0.1,0.18,3200,4); },
    hit(){ if(!ensure())return; const t=now(); osc("sine",180,40,t,0.28,0.5); noise(t,0.15,0.3,300,1); },
    slam(){ if(!ensure())return; const t=now(); osc("sine",90,24,t,0.6,0.6); noise(t,0.3,0.25,140,1); },
    swipe(){ if(!ensure())return; const t=now(); noise(t,0.14,0.16,1600,1.2); },
    win(){ if(!ensure())return; const t=now();
      [220,330,440,660].forEach((f,i)=>osc("triangle",f,f,t+i*0.09,0.5,0.12)); },
    lose(){ if(!ensure())return; const t=now();
      [196,147,98].forEach((f,i)=>osc("sawtooth",f,f*0.94,t+i*0.14,0.5,0.09)); },
    ui(){ if(!ensure())return; const t=now(); osc("sine",660,660,t,0.06,0.06); }
  };
  function ambient(){
    if(!ensure()||ambOn) return; ambOn=true;
    ambGain=ctx.createGain(); ambGain.gain.value=0.05; ambGain.connect(master);
    const drone=ctx.createOscillator(); drone.type="sawtooth"; drone.frequency.value=41;
    const drone2=ctx.createOscillator(); drone2.type="sine"; drone2.frequency.value=55.3;
    const df=ctx.createBiquadFilter(); df.type="lowpass"; df.frequency.value=140;
    drone.connect(df); drone2.connect(df); df.connect(ambGain);
    drone.start(); drone2.start();
    // ember crackle
    setInterval(()=>{ if(ctx && Math.random()<0.5) noise(now(),0.03,0.012,rnd(2000,5000),2,ambGain); },420);
  }
  return {ensure, setVolume, S, ambient, get vol(){return vol}};
})();

/* ============ network layer ============ */
const API = {
  async call(path, body, method){
    const opt = {method: method||"POST", headers:{}};
    if(G.token) opt.headers["Authorization"] = "Bearer "+G.token;
    if(body!==undefined){ opt.headers["Content-Type"]="application/json"; opt.body=JSON.stringify(body); }
    let r;
    try{ r = await fetch(path, opt); }catch(e){ throw new Error("the arena is out of reach"); }
    let data;
    try{ data = await r.json(); }catch(e){ throw new Error("the arena spoke nonsense"); }
    if(r.status===401){ signOut(true); throw new Error(data.error||"sign in again"); }
    if(!r.ok) throw new Error(data.error||("error "+r.status));
    return data;
  }
};
function toast(msg, ms=2600){
  const t=$("#toast"); t.textContent=msg; t.classList.add("on");
  clearTimeout(toast._h); toast._h=setTimeout(()=>t.classList.remove("on"), ms);
}
function signOut(silent){
  saveTok(null); G.me=null; updateWhoami();
  if(!silent) toast("Signed out.");
  if(G.screen!=="scr-title"){ showScreen("scr-title"); }
}

/* ============ peer layer ============ */
const NET = {
  pc:null, dc:null, lastSig:0, sigTimer:null, p2pReady:false, offered:false, timerId:null,
  reset(){
    try{ this.dc && this.dc.close(); }catch(e){}
    try{ this.pc && this.pc.close(); }catch(e){}
    this.pc=null; this.dc=null; this.lastSig=0; this.sigTimer=null; this.p2pReady=false; this.offered=false;
    clearInterval(this.sigTimer); clearInterval(this.timerId);
  },
  async pushSignal(to, payload){
    try{ await API.call("/api/signal", {matchId:G.match.id, to, payload}); }catch(e){}
  },
  startSignaling(theirId){
    clearInterval(this.sigTimer);
    this.sigTimer = setInterval(async ()=>{
      try{
        const d = await API.call(`/api/signal?matchId=${G.match.id}&after=${this.lastSig}`, undefined, "GET");
        for(const s of (d.signals||[])){
          this.lastSig = Math.max(this.lastSig, s.id);
          const pl = JSON.parse(s.payload);
          this.onSignal(pl, s.from_user);
        }
      }catch(e){}
    }, 900);
  },
  onSignal(pl, from){
    const pc=this.pc; if(!pc) return;
    if(pl.sdp && pl.sdp.type==="answer" && this.offered){
      pc.setRemoteDescription(new RTCSessionDescription(pl.sdp)).catch(()=>{});
    } else if(pl.sdp && pl.sdp.type==="offer"){
      pc.setRemoteDescription(new RTCSessionDescription(pl.sdp)).then(async ()=>{
        const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
        this.pushSignal(from, {sdp:{type:ans.type, sdp:ans.sdp}});
      }).catch(()=>{});
    } else if(pl.ice && pc.remoteDescription){
      try{ pc.addIceCandidate(new RTCIceCandidate(pl.ice)); }catch(e){}
    }
  },
  async attemptP2P(onOpen, onFail){
    this.reset();
    let done=false;
    const finish=open=>{ if(done) return; done=true;
      if(open) onOpen(); else { this.reset(); onFail(); } };
    const timeout = setTimeout(()=>finish(false), 14000);
    const pc = this.pc = new RTCPeerConnection({iceServers:[{urls:["stun:stun.l.google.com:19302","stun:stun.cloudflare.com:3478"]}]});
    pc.onicecandidate = e => { if(e.candidate && G.match) this.pushSignal(G.match.side==="p1"?"p2":"p1", {ice:e.candidate.toJSON()}); };
    pc.onconnectionstatechange = ()=>{ if(["failed","disconnected","closed"].includes(pc.connectionState)) { /* keep waiting for fallback */ } };
    const theirId = G.match.side==="p1" ? "p2":"p1";
    if(G.match.side==="p1"){
      const dc = this.dc = pc.createDataChannel("deadlock");
      dc.onopen = ()=>{ clearTimeout(timeout); this.p2pReady=true; finish(true); };
      this.startSignaling(theirId);
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      this.offered = true;
      await this.pushSignal(theirId, {sdp:{type:offer.type, sdp:offer.sdp}});
    } else {
      pc.ondatachannel = e => { this.dc = e.channel;
        this.dc.onopen = ()=>{ clearTimeout(timeout); this.p2pReady=true; finish(true); }; };
      this.startSignaling(theirId);
      const s = await API.call(`/api/signal?matchId=${G.match.id}&after=0`, undefined, "GET");
      for(const sig of (s.signals||[])){
        this.lastSig = Math.max(this.lastSig, sig.id);
        const pl = JSON.parse(sig.payload);
        if(pl.sdp && pl.sdp.type==="offer"){
          await pc.setRemoteDescription(new RTCSessionDescription(pl.sdp));
          const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
          await this.pushSignal("p1", {sdp:{type:ans.type, sdp:ans.sdp}});
        }
      }
    }
  },
  send(obj){ if(this.dc && this.dc.readyState==="open"){ try{ this.dc.send(JSON.stringify(obj)); }catch(e){} } },
  onMessage: null
};

/* ============ duel engine ============ */
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; } }
function seedToInt(hex){ let h=0; for(const c of hex){ h=(h*16 + parseInt(c,16))|0; } return h||1; }

function newDuel(){
  return {
    round:1, hp1:100, hp2:100, c1:2, c2:2, w1:0, w2:0,
    myPick:null, oppPick:null, resolved:false,
    myHist:[], oppHist:[],
    rng: mulberry32(seedToInt(G.match.seed||"deadlock")),
    finished:false, startedAt:Date.now()
  };
}
const myIdx = () => G.match.side==="p1" ? 1 : 2;
function myHP(d){ return myIdx()===1 ? d.hp1 : d.hp2; }
function oppHP(d){ return myIdx()===1 ? d.hp2 : d.hp1; }
function myCharge(d){ return myIdx()===1 ? d.c1 : d.c2; }
function oppCharge(d){ return myIdx()===1 ? d.c2 : d.c1; }

const BOT = {
  pick(){
    const d=G.duel;
    const freq={};
    for(const s of d.myHist) freq[s]=(freq[s]||0)+1;
    const ranked = Object.entries(freq).sort((a,b)=>b[1]-a[1]);
    const afford = STANCE_DEFS.filter(s=>s.cost<=d.c2).map(s=>s.id);
    const smart = G.botDiff>=1 ? 0.55+0.12*G.botDiff : 0.35;
    let pick;
    if(ranked.length && Math.random()<smart){
      const target = ranked[Math.min(1,ranked.length-1)][0];
      const counters = STANCE_DEFS.filter(s=>beats(s.id,target)&&afford.includes(s.id)).map(s=>s.id);
      pick = counters.length ? counters[Math.floor(Math.random()*counters.length)] : afford[Math.floor(Math.random()*afford.length)];
    } else {
      pick = afford[Math.floor(Math.random()*afford.length)];
    }
    if(d.w2===2 && Math.random()<0.5){ const aggro=afford.filter(s=>DMG[s]>0); if(aggro.length) pick=aggro[Math.floor(Math.random()*aggro.length)]; }
    return pick;
  }
};

async function startOnlineMatch(matchId, side, seed){
  G.match = {id:matchId, side, seed};
  showScreen("scr-duel"); showConn("THE ARENA OPENS", "finding your rival across the wire");
  resetDuelHud();
  await NET.attemptP2P(
    ()=>{ G.mode="p2p"; hideConn(); beginDuel(); },
    ()=>{ G.mode="poll"; hideConn(); toast("Direct link failed, dueling over the wire instead."); beginDuel(); }
  );
}
function replayRounds(rows){
  let hp1=100,hp2=100,c1=2,c2=2,w1=0,w2=0; const out=[];
  for(const r of rows){ const x=applyRound(r.p1_stance,r.p2_stance,hp1,hp2,c1,c2,w1,w2);
    out.push({hp1:x.h1,hp2:x.h2,c1:x.c1,c2:x.c2,w1:x.w1,w2:x.w2});
    hp1=x.h1;hp2=x.h2;c1=x.c1;c2=x.c2;w1=x.w1;w2=x.w2; }
  return out;
}
function startPollLoop(){
  clearInterval(G.pollIv);
  G.pollIv = setInterval(async ()=>{
    const d=G.duel;
    if(G.mode!=="poll" || !d || d.finished || G.screen!=="scr-duel") return;
    try{
      for(let page=0; page<3; page++){
        const after = (d.serverRounds||[]).length;
        const st = await API.call(`/api/state?matchId=${G.match.id}&after=${after}`, undefined, "GET");
        if(st.match && st.match.winner){ d.serverWinner=st.match.winner; if(G.phase!=="end") endDuel(); return; }
        if(!(st.rounds||[]).length) break;
        d.serverRounds = (d.serverRounds||[]).concat(st.rounds);
        if(st.rounds.length<6) break;
      }
      if(d.serverRounds && d.serverRounds.length){
        d.serverOut = replayRounds(d.serverRounds);
      }
      if(d.serverOut && d.serverOut.length >= d.round && G.phase==="lock" && d.myPick && !d.resolved){
        const row = d.serverRounds[d.round-1];
        d.oppPick = G.match.side==="p1" ? row.p2_stance : row.p1_stance;
        d.resolved = true; clearInterval(G.timer); G.timer=null;
        resolvePhase(d.myPick, d.oppPick);
      }
    }catch(e){}
  }, 1200);
}
function beginDuel(){
  G.duel = newDuel();
  buildWheel(); updateHud(); updateTells();
  $("#nl").textContent = G.me ? G.me.username : "you";
  $("#nr").textContent = G.opp ? G.opp.username : (G.mode==="bot" ? "THE WARDEN" : "???");
  $("#tl").textContent = G.me ? tierOf(G.me.elo) : "";
  $("#tr").textContent = G.opp && G.mode!=="bot" ? tierOf(G.opp.elo||1000) : (G.mode==="bot"?"TRAINING":"");
  NET.onMessage = onPeerMessage;
  if(G.mode==="poll") startPollLoop();
  introPhase();
}
function resetDuel(){ G.duel=newDuel(); G.pendingRematch=false; buildWheel(); updateHud(); updateTells(); introPhase(); }

function introPhase(){
  G.phase="intro"; G.duel.myPick=null; G.duel.oppPick=null; G.duel.resolved=false;
  setRoundLabels(); lockWheel(false);
  banner(`ROUND ${G.duel.round}`, subtitle());
  AE.S.tick();
  setTimeout(()=>{ if(G.phase==="intro") lockPhase(); }, 1500);
}
function subtitle(){
  const d=G.duel;
  if(d.w1===2&&d.w2===2) return "MATCH POINT FOR BOTH";
  if(d.w1===2||d.w2===2) return "MATCH POINT";
  if(d.round===1) return "READ YOUR RIVAL";
  return "";
}
function lockPhase(){
  G.phase="lock"; lockWheel(true);
  const d=G.duel; let t=10.0;
  setTimer(t);
  if(G.mode==="bot"){ setTimeout(()=>{ if(G.phase==="lock"){ d.oppPick=BOT.pick(); tryResolve(); } }, 900+Math.random()*3800); }
  const iv = setInterval(()=>{
    if(G.phase!=="lock"){ clearInterval(iv); return; }
    t-=0.1; setTimer(Math.max(0,t));
    if(t<=3.2 && Math.abs(t-Math.round(t))<0.05) AE.S.tick();
    if(t<=0){
      clearInterval(iv);
      if(!d.myPick){ d.myPick = affordPick(); commitPick(d.myPick, true); }
      if(G.mode==="bot" && !d.oppPick) d.oppPick = BOT.pick();
      tryResolve();
    }
  },100);
  G.timer=iv;
}
function affordPick(){
  const d=G.duel, afford=STANCE_DEFS.filter(s=>s.cost<=myCharge(d));
  return afford[Math.floor(d.rng()*afford.length)].id;
}
function setTimer(t){ $("#rt").textContent = G.phase==="lock" ? t.toFixed(1) : (G.phase==="resolve"?"—":Math.ceil(t||0)); }

async function commitPick(stance, isAuto){
  const d=G.duel;
  d.myPick=stance; markWheel(stance);
  AE.S.lock();
  banner("", stance+" LOCKED", false);
  if(G.mode==="p2p") NET.send({t:"stance", r:d.round, s:stance});
  else if(G.mode==="poll"){
    try{ await API.call("/api/move", {matchId:G.match.id, round:d.round, stance}); }
    catch(e){ toast(e.message); }
  }
  tryResolve();
}
function tryResolve(){
  const d=G.duel;
  if(G.phase!=="lock" || !d.myPick || !d.oppPick || d.resolved) return;
  d.resolved=true; clearInterval(G.timer); G.timer=null;
  resolvePhase(d.myPick, d.oppPick);
}
function resolvePhase(mine, theirs){
  G.phase="resolve"; lockWheel(false);
  const d=G.duel;
  const s1 = myIdx()===1?mine:theirs, s2 = myIdx()===1?theirs:mine;
  let out;
  if(G.mode==="bot"||G.mode==="p2p"){
    out = applyRound(s1,s2,d.hp1,d.hp2,d.c1,d.c2,d.w1,d.w2);
  }
  const w = roundWinner(s1,s2); // a==p1
  const iWon = w==="draw" ? null : (w==="a" ? myIdx()===1 : myIdx()!==1);
  d.myHist.push(mine); d.oppHist.push(theirs);
  // reveal cinematics
  const seq = resolveAnim(s1, s2, w, out);
  updateTells();
  const finish = ()=>{
    if(G.mode==="poll"){
      if(d.serverOut && d.serverOut[d.round-1]){
        const so=d.serverOut[d.round-1];
        d.hp1=so.hp1; d.hp2=so.hp2; d.c1=so.c1; d.c2=so.c2; d.w1=so.w1; d.w2=so.w2;
      }
    } else if(out){
      d.hp1=out.h1; d.hp2=out.h2; d.c1=out.c1; d.c2=out.c2; d.w1=out.w1; d.w2=out.w2;
    }
    updateHud();
    if(d.hp1<=0||d.hp2<=0||d.w1>=3||d.w2>=3){ endDuel(); return; }
    d.round++; introPhase();
  };
  setTimeout(finish, seq+260);
}
function onPeerMessage(msg){
  if(!G.duel) return;
  if(msg.t==="stance" && msg.r===G.duel.round){ G.duel.oppPick=msg.s; tryResolve(); }
  else if(msg.t==="taunt"){ showTaunt(msg.n, false); }
  else if(msg.t==="rematch"){ G.pendingRematch=true; toast("They want a rematch."); maybeRematchP2P(); }
  else if(msg.t==="rematch_ok"){ G.pendingRematch=true; maybeRematchP2P(); }
}
function maybeRematchP2P(){
  if(G.pendingRematch && G.phase==="end" && G.mode==="p2p"){ NET.send({t:"rematch_ok"}); resetDuel(); }
}
function endDuel(){
  G.phase="end";
  const d=G.duel;
  const myDead = myHP(d)<=0, theirDead = oppHP(d)<=0;
  let iWon = myDead&&!theirDead ? false : theirDead&&!myDead ? true : d.w1>=3&&d.w2<3 ? myIdx()===1 : d.w2>=3&&d.w1<3 ? myIdx()===2 : (myIdx()===1?d.hp1>=d.hp2:d.hp2>=d.hp1);
  if(G.mode==="poll" && d.serverWinner) iWon = d.serverWinner===G.me.id;
  G.lastWinner = iWon;
  clearInterval(G.pollIv);
  showEnd(iWon);
  if(G.mode==="bot"){ AE.S[iWon?"win":"lose"](); return; }
  // report result: only p1 reports in p2p; poll mode already handled by worker
  if(G.mode==="poll"){ refreshProfile(); return; }
  if(G.match.side==="p1"){
    const winner = iWon ? G.match.side : (G.match.side==="p1"?"p2":"p1");
    const winnerId = iWon ? (G.match.side==="p1"?"p1":"p2") : (G.match.side==="p1"?"p2":"p1");
    API.call("/api/result", {matchId:G.match.id, winner:winnerId}).catch(()=>{});
  }
  refreshProfile();
}

/* ============ renderer ============ */
const R = {
  cv:null, cx:null, bg:null, bgx:null, W:0, H:0, shake:0, flash:0,
  sparks:[], embers:[], t:0, last:0,
  init(){
    this.cv=$("#cv"); this.cx=this.cv.getContext("2d");
    this.bg=$("#bgfx"); this.bgx=this.bg.getContext("2d");
    const q = localStorage.getItem("dl_q")||"med";
    const n = q==="low"?22:q==="high"?90:48;
    for(let i=0;i<n;i++) this.embers.push({x:Math.random(),y:Math.random(),s:rnd(.4,1.6),v:rnd(.2,1),w:Math.random()*6.28});
    this.resize(); addEventListener("resize",()=>this.resize());
    requestAnimationFrame(ts=>this.loop(ts));
  },
  resize(){
    const dpr = Math.min(2, devicePixelRatio||1);
    this.W=innerWidth; this.H=innerHeight;
    for(const c of [this.cv,this.bg]){ c.width=this.W*dpr; c.height=this.H*dpr; }
    this.cx.setTransform(dpr,0,0,dpr,0,0); this.bgx.setTransform(dpr,0,0,dpr,0,0);
  },
  loop(ts){
    const dt = Math.min(0.05,(ts-this.last)/1000||0.016); this.last=ts; this.t+=dt;
    this.drawBG(dt);
    if(G.screen==="scr-duel") this.drawStage(dt);
    this.shake=Math.max(0,this.shake-dt*3.4); this.flash=Math.max(0,this.flash-dt*2.8);
    requestAnimationFrame(t2=>this.loop(t2));
  },
  drawBG(dt){
    const c=this.bgx, W=this.W, H=this.H;
    c.clearRect(0,0,W,H);
    const g=c.createRadialGradient(W/2,H*0.72,0,W/2,H*0.72,H*0.9);
    g.addColorStop(0,"#171012"); g.addColorStop(0.55,"#0d0a0b"); g.addColorStop(1,"#060506");
    c.fillStyle=g; c.fillRect(0,0,W,H);
    for(const e of this.embers){
      e.y-=dt*0.02*e.v; e.w+=dt*2; e.x+=Math.sin(e.w)*dt*0.01;
      if(e.y<-0.05){ e.y=1.05; e.x=Math.random(); }
      const a=0.25*e.s;
      c.fillStyle=`rgba(255,${120+Math.floor(e.s*40)},40,${a})`;
      c.fillRect(e.x*W, e.y*H, e.s*2.2, e.s*2.2);
    }
  },
  drawStage(dt){
    const c=this.cx, W=this.cv.clientWidth||this.W, H=this.cv.clientHeight||this.H;
    c.clearRect(0,0,W,H);
    const d=G.duel; const gy=H*0.72;
    // arena floor
    const fg=c.createLinearGradient(0,gy-10,0,H);
    fg.addColorStop(0,"rgba(30,20,22,0.9)"); fg.addColorStop(1,"rgba(8,6,7,0.2)");
    c.fillStyle=fg; c.fillRect(0,gy,W,H-gy);
    c.strokeStyle="rgba(255,90,31,0.10)"; c.lineWidth=1;
    for(let i=0;i<7;i++){ const y=gy+i*i*3.2; c.beginPath(); c.moveTo(0,y); c.lineTo(W,y); c.stroke(); }
    // center crevice glow
    const cg=c.createRadialGradient(W/2,gy,0,W/2,gy,W*0.28);
    cg.addColorStop(0,"rgba(255,90,31,0.14)"); cg.addColorStop(1,"rgba(255,90,31,0)");
    c.fillStyle=cg; c.fillRect(0,gy-40,W,120);
    const sh = this.shake>0 ? {x:rnd(-1,1)*this.shake*14, y:rnd(-1,1)*this.shake*9} : {x:0,y:0};
    c.save(); c.translate(sh.x,sh.y);
    const lx=W*0.30, rx=W*0.70;
    this.drawDuelist(c,lx,gy,-1,d?myIdx()===1?d:d:1,dt);
    this.drawDuelist(c,rx,gy,1,d?myIdx()===1?d:d:2,dt);
    // sparks
    for(let i=this.sparks.length-1;i>=0;i--){
      const p=this.sparks[i]; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=380*dt; p.life-=dt;
      if(p.life<=0){ this.sparks.splice(i,1); continue; }
      c.globalAlpha=Math.max(0,p.life*1.6);
      c.fillStyle=p.c; c.fillRect(p.x,p.y,p.s,p.s); c.globalAlpha=1;
    }
    c.restore();
  },
  drawDuelist(c,x,gy,face,side,dt){
    const d=G.duel; if(!d) return;
    const isMe = side===myIdx();
    const s = isMe ? d.myPick : d.oppPick;
    const dead = (side===1? d.hp1<=0 : d.hp2<=0);
    const breathe = Math.sin(this.t*1.6 + side)*3;
    const resolving = G.phase==="resolve";
    let dx=0, lean=0, armA=-0.5, bladeLen=52, glow=0, alpha=1;
    if(resolving && d.anim){
      const t=(performance.now()-d.anim.t0)/1000;
      const st = side===1 ? d.anim.s1 : d.anim.s2;
      const won = d.anim.w!=="draw" && ((d.anim.w==="a")==(side===1));
      const prog = clamp(t*3.2,0,1);
      if(st==="STRIKE"){ armA=-0.5+prog*1.9; dx=face*prog*22; if(t<0.14){armA=-1.2;} }
      else if(st==="LUNGE"){ dx=face*Math.sin(Math.min(1,t*2.4)*Math.PI)*95; lean=face*0.34; armA=0.05; }
      else if(st==="GUARD"){ armA=-1.5; bladeLen=34; glow=0.7; }
      else if(st==="FEINT"){ dx=-face*Math.sin(Math.min(1,t*2.2)*Math.PI)*26; lean=-face*0.14; }
      else if(st==="DASH"){ const dp=Math.min(1,t*3.4); dx=face>0?-face*0+face*Math.sin(dp*Math.PI)*120*face*(face>0?-1:1):face*Math.sin(dp*Math.PI)*120; dx=face*Math.sin(dp*Math.PI)*-70*(face>0?1:-1)*-1; dx=face*Math.sin(dp*Math.PI)*90; alpha=0.75; }
      else if(st==="BREAK"){ const bp=Math.min(1,t*2.6); glow=bp; dx=0; lean=-0.1+bp*0.2; }
      if(won && t>0.5) glow=Math.max(glow,0.9-Math.max(0,t-0.5));
      if(!won && t>0.5){ lean=-face*0.35*Math.min(1,(t-0.5)*3); }
    } else {
      armA=-0.5+Math.sin(this.t*0.8+side)*0.05;
    }
    if(dead){ alpha=0.35; lean=face*0.7; }
    c.save(); c.globalAlpha=alpha; c.translate(x+dx, gy+breathe);
    const col = side===1 ? "#ff7a3d" : "#c8b8a8";
    const eyeC = side===1 ? "#ff9d4d" : "#e8ddcf";
    // cloak silhouette
    c.fillStyle="#0a0809";
    c.strokeStyle="rgba(255,120,60,0.35)"; c.lineWidth=1.4;
    c.beginPath();
    c.moveTo(0,-86);
    c.quadraticCurveTo(20,-80, 24,-52);
    c.quadraticCurveTo(30,-20, 34+lean*10, 0);
    c.lineTo(-34-lean*10, 0);
    c.quadraticCurveTo(-30,-20, -24,-52);
    c.quadraticCurveTo(-20,-80, 0,-86);
    c.closePath(); c.fill(); c.stroke();
    // hood + eye
    c.fillStyle="#060505";
    c.beginPath(); c.ellipse(face*2,-88,15,17,0,0,6.29); c.fill();
    if(!dead){ c.fillStyle=eyeC; c.shadowColor=eyeC; c.shadowBlur=8;
      c.fillRect(face*6-3,-91,5,2.4); c.shadowBlur=0; }
    // blade
    c.save(); c.translate(face*10,-52); c.rotate(armA+lean);
    c.strokeStyle=col; c.lineWidth=2.6; c.shadowColor=col; c.shadowBlur=6+glow*18;
    c.beginPath(); c.moveTo(0,0); c.lineTo(0,-bladeLen*(1+glow*0.4)); c.stroke();
    c.shadowBlur=0; c.restore();
    // guard shield arc
    if(resolving && d.anim){
      const st = side===1 ? d.anim.s1 : d.anim.s2;
      const t=(performance.now()-d.anim.t0)/1000;
      if(st==="GUARD"){ c.strokeStyle="rgba(255,157,77,"+(0.5+0.4*Math.sin(t*20))+")"; c.lineWidth=3;
        c.beginPath(); c.arc(face*6,-55,44,face>0?-1.2:Math.PI+1.2,face>0?1.2:Math.PI-1.2); c.stroke(); }
      if(st==="BREAK" && t>0.35 && t<0.75){ c.strokeStyle="rgba(255,90,31,"+(1-(t-0.35)/0.4)+")"; c.lineWidth=2;
        c.beginPath(); c.arc(0,gy-0,120*(t-0.35)*2.4,0,6.29); c.stroke(); }
    }
    c.restore();
  },
  burst(x,y,n,c){
    for(let i=0;i<n;i++) this.sparks.push({x,y,vx:rnd(-160,160),vy:rnd(-260,-40),s:rnd(1.5,3.4),life:rnd(0.3,0.8),c:c||"#ff8a3d"});
  },
  hitFx(kind, x, y){
    if(kind==="hit"){ this.burst(x,y,26); this.shake=0.9; this.flash=0.35; }
    else if(kind==="clang"){ this.burst(x,y,20,"#ffd9a0"); this.shake=0.4; }
    else if(kind==="slam"){ this.burst(x,y,34,"#ff5a1f"); this.shake=1.2; this.flash=0.5; }
    else if(kind==="swipe"){ this.burst(x,y,10,"#8d7f74"); this.shake=0.2; }
  }
};
function resolveAnim(s1,s2,w,out){
  const d=G.duel; d.anim={t0:performance.now(), s1,s2,w};
  const cv=$("#cv"); const W=cv.clientWidth, x1=W*0.30, x2=W*0.70, y=(cv.clientHeight)*0.72-55;
  const Wp2 = cv.clientHeight*0.72-55;
  const myIdx1 = myIdx()===1;
  const myS = myIdx1?s1:s2, opS = myIdx1?s2:s1;
  banner(MAPNAME[myS], "vs  "+MAPNAME[opS]);
  const impact = 520;
  setTimeout(()=>{
    const res = w==="draw"?"draw":((w==="a")===myIdx1?"win":"loss");
    if(res==="draw"){ AE.S.swipe(); R.hitFx("swipe",W/2,y); }
    else{
      const winnerStance = res==="win"?myS:opS;
      if(winnerStance==="GUARD"){ AE.S.clang(); R.hitFx("clang",W/2,y); }
      else if(winnerStance==="BREAK"){ AE.S.slam(); R.hitFx("slam",W/2,y); }
      else if(winnerStance==="STRIKE"||winnerStance==="LUNGE"){ AE.S.whoosh(); setTimeout(()=>AE.S.hit(),120); R.hitFx("hit",W/2,y); }
      else { AE.S.swipe(); R.hitFx("swipe",W/2,y); }
      const dmg = res==="win" ? (myIdx1?out.d2:out.d1) : (myIdx1?out.d1:out.d2);
      if(dmg>0) floatMsg(W/2+rnd(-40,40), y-40, "-"+dmg, res==="win");
    }
    if(out && (out.h1<=0||out.h2<=0)){ R.flash=1; R.shake=1.6; AE.S.hit(); }
  }, impact);
  return 1600;
}
const MAPNAME = {STRIKE:"STRIKE",LUNGE:"LUNGE",GUARD:"GUARD",FEINT:"FEINT",DASH:"DASH",BREAK:"BREAK"};
function floatMsg(x,y,txt,good){
  const el=document.createElement("div"); el.className="floatmsg"; el.textContent=txt;
  el.style.left=x+"px"; el.style.top=y+"px"; if(good) el.style.color="#ffd9a0";
  $("#floats").appendChild(el); setTimeout(()=>el.remove(),1800);
}

/* ============ HUD & UI ============ */
function showScreen(id){
  $$(".screen").forEach(s=>s.classList.remove("on"));
  $("#"+id).classList.add("on"); G.screen=id;
}
function showConn(t,s){ $("#conn-t").innerHTML=t+'<span class="dots"></span>'; $("#conn-s").textContent=s||""; $("#conn").classList.add("on"); }
function hideConn(){ $("#conn").classList.remove("on"); }
function banner(t,s,pop=true){
  const b=$("#ban");
  b.innerHTML = (t?`<div class="t">${t}</div>`:"") + (s?`<div class="s">${s}</div>`:"");
  b.classList.remove("pop"); if(pop && (t||s)){ void b.offsetWidth; b.classList.add("pop"); }
}
function setRoundLabels(){
  $("#rn").textContent = "ROUND "+G.duel.round;
  $("#rt").textContent = "—";
}
function buildWheel(){
  const w=$("#wheel"); w.innerHTML="";
  STANCE_DEFS.forEach((st,i)=>{
    const el=document.createElement("div"); el.className="stance"; el.id="st-"+st.id;
    el.innerHTML = `<span class="key">${i+1}</span>${st.icon}<span class="nm">${st.name}</span>` +
      (st.cost?`<span class="cd">◆${st.cost}</span>`:"");
    el.title = st.desc + (st.cost?` (costs ${st.cost} charge)`:"");
    el.onclick = ()=>{ if(G.phase==="lock" && !el.classList.contains("dis")) commitPick(st.id,false); };
    w.appendChild(el);
  });
  const taunts=TAUNTS; const tw=$("#taunts"); tw.innerHTML="";
  taunts.forEach((t,i)=>{
    const b=document.createElement("div"); b.className="taunt"; b.textContent=t; b.style.animationDelay=(i*0.06)+"s";
    b.onclick=()=>{ showTaunt(i,true); if(G.mode==="p2p") NET.send({t:"taunt",n:i}); else if(G.mode==="poll") sendTauntPoll(i); };
    tw.appendChild(b);
  });
}
const TAUNTS = ["Dance for me.","Too slow.","Read you like a ledger.","Ember take you."];
async function sendTauntPoll(i){
  try{ await API.call("/api/signal",{matchId:G.match.id, to:G.match.side==="p1"?"p2":"p1", payload:{taunt:i}}); }catch(e){}
}
function showTaunt(i,mine){
  const t=TAUNTS[i]||"…";
  const cv=$("#cv");
  floatMsg(cv.clientWidth*(mine?0.3:0.7), cv.clientHeight*0.4, "“"+t+"”", !mine);
}
function lockWheel(on){
  $$("#wheel .stance").forEach(el=>{
    if(!on){ el.classList.remove("dis"); return; }
    const id=el.id.slice(3);
    const d=G.duel;
    el.classList.toggle("dis", SDEF[id].cost > myCharge(d));
  });
  $$("#wheel .stance").forEach(el=>el.classList.toggle("sel", el.id.slice(3)===G.duel.myPick));
}
function markWheel(id){ $$("#wheel .stance").forEach(el=>el.classList.toggle("sel", el.id.slice(3)===id)); }
function updateHud(){
  const d=G.duel; if(!d) return;
  $("#hp-l").style.width = clamp(myHP(d),0,100)+"%";
  $("#hp-r").style.width = clamp(oppHP(d),0,100)+"%";
  $("#hpn-l").textContent = Math.round(myHP(d))+" ⭑"+Math.round(myCharge(d));
  $("#hpn-r").textContent = Math.round(oppHP(d))+" ⭑"+Math.round(oppCharge(d));
  const pip=(el,n,tot)=>{ el.innerHTML=""; for(let i=0;i<3;i++){ const p=document.createElement("div"); p.className="pipr "+(i<n?"won":(d.round-1>i?"lost":"")); el.appendChild(p);} };
  pip($("#pips-l"), myIdx()===1?d.w1:d.w2);
  pip($("#pips-r"), myIdx()===1?d.w2:d.w1);
  if(G.phase==="lock") lockWheel(true);
}
function updateTells(){
  const d=G.duel; if(!d) return;
  const draw=(el, arr)=>{
    el.innerHTML="";
    for(const s of arr.slice(-8)){
      const t=document.createElement("div"); t.className="tell"; t.innerHTML=SDEF[s].icon; el.appendChild(t);
    }
  };
  draw($("#tells-l"), d.myHist);
  draw($("#tells-r"), d.oppHist);
}
function resetDuelHud(){ updateHud(); updateTells(); $("#hp-l").style.width="100%"; $("#hp-r").style.width="100%"; }

/* ============ auth ============ */
let authMode="register", authIntent=null;
function openAuth(mode, intent){
  authMode=mode; authIntent=intent||null;
  $("#a-err").textContent="";
  $("#a-user").value=""; $("#a-pass").value="";
  $("#auth-title").textContent = mode==="register"?"CARVE YOUR NAME":"RETURN, DUELIST";
  $("#auth-sub").textContent = mode==="register"?"create an account. a username and password is all it takes.":"welcome back to the ember pit.";
  $("#a-go").textContent = mode==="register"?"Enter":"Return";
  $("#a-alt").innerHTML = mode==="register"
    ? `already carved? <a id="a-swap">sign in</a>`
    : `no account yet? <a id="a-swap">carve your name</a>`;
  $("#a-swap").onclick=()=>openAuth(mode==="register"?"login":"register", authIntent);
  $("#auth").classList.add("on");
  setTimeout(()=>$("#a-user").focus(),50);
}
$("#a-go").onclick = async ()=>{
  const u=$("#a-user").value.trim(), p=$("#a-pass").value;
  $("#a-err").textContent="";
  try{
    const r = await API.call(authMode==="register"?"/api/register":"/api/login", {username:u, password:p});
    saveTok(r.token); G.me=r.profile; updateWhoami();
    $("#auth").classList.remove("on");
    AE.ambient();
    toast(`The arena knows your name, ${r.profile.username}.`);
    if(authIntent==="lobby") openLobby();
    else if(authIntent==="queue"){ openLobby(); startQueue(); }
  }catch(e){ $("#a-err").textContent=e.message; }
};
$("#a-pass").addEventListener("keydown",e=>{ if(e.key==="Enter") $("#a-go").click(); });
$("#a-user").addEventListener("keydown",e=>{ if(e.key==="Enter") $("#a-pass").focus(); });
function updateWhoami(){
  const w=$("#whoami");
  if(G.me){ w.classList.add("on"); $("#pip").textContent=G.me.username[0].toUpperCase();
    $("#who").innerHTML=`<b>${G.me.username}</b> · ${G.me.elo} ${tierOf(G.me.elo).toLowerCase()}`; }
  else { w.classList.remove("on"); }
}

/* ============ lobby & matchmaking ============ */
let queuePoll=null, challengePoll=null, myChallenge=null;
function openLobby(){
  showScreen("scr-lobby");
  $("#lobby-stats").innerHTML = G.me
    ? `<span><b>${G.me.wins}</b> won</span><span><b>${G.me.losses}</b> lost</span><span><b>${G.me.elo}</b> ${tierOf(G.me.elo).toLowerCase()}</span>`
    : "";
  $("#code-big").textContent = myChallenge || "— — — —";
  $("#queue-status").textContent = "";
}
function stopPolls(){ clearInterval(queuePoll); clearInterval(challengePoll); queuePoll=challengePoll=null; }
function startQueue(){
  if(queuePoll) return; // already waiting
  stopPolls();
  $("#queue-status").textContent="waiting for a rival to answer the horn…";
  $("#btn-queue").textContent="Cancel";
  const tick=async()=>{
    try{
      const r=await API.call("/api/queue");
      if(r.matched){ stopPolls(); $("#btn-queue").textContent="Quick match"; startOnlineMatch(r.matchId, r.side, r.seed); }
    }catch(e){ toast(e.message); stopPolls(); $("#btn-queue").textContent="Quick match"; $("#queue-status").textContent=""; }
  };
  tick(); queuePoll=setInterval(tick,2000);
}
function cancelQueue(){ stopPolls(); API.call("/api/leave_queue").catch(()=>{}); $("#btn-queue").textContent="Quick match"; $("#queue-status").textContent="stood down."; }
$("#btn-queue").onclick = ()=>{ if(!requireAuth("queue")) return; queuePoll?cancelQueue():startQueue(); };
$("#make-code").onclick = async ()=>{
  if(!requireAuth("lobby")) return;
  try{
    const r=await API.call("/api/challenge");
    myChallenge=r.code; $("#code-big").textContent=r.code;
    $("#queue-status").textContent="holding your challenge…";
    stopPolls();
    challengePoll=setInterval(async()=>{
      try{
        const s=await API.call("/api/poll_challenge",undefined,"GET");
        if(s.matched){ stopPolls(); myChallenge=null; startOnlineMatch(s.matchId,"p1",s.seed); }
      }catch(e){}
    },2000);
  }catch(e){ toast(e.message); }
};
$("#btn-join").onclick = async ()=>{
  if(!requireAuth("lobby")) return;
  const code=$("#code-in").value.trim().toUpperCase();
  if(!code) { toast("Type the five letters first."); return; }
  try{
    stopPolls(); myChallenge=null;
    const r=await API.call("/api/join",{code});
    startOnlineMatch(r.matchId, r.side, r.seed);
  }catch(e){ toast(e.message); }
};
$("#code-in").addEventListener("keydown",e=>{ if(e.key==="Enter") $("#btn-join").click(); });
function requireAuth(intent){
  if(G.me) return true;
  openAuth("register", intent);
  toast("Carve a name first — it carries your record.");
  return false;
}

/* ============ end screen ============ */
async function showEnd(iWon){
  clearInterval(G.timer);
  const d=G.duel;
  showScreen("scr-end");
  $("#verdict").textContent = iWon?"VICTORY":"DOWNFALL";
  $("#verdict").className = "verdict "+(iWon?"win":"loss");
  const rounds=d.round;
  $("#matchstats").innerHTML =
    `<span><b>${rounds}</b> rounds</span>`+
    `<span><b>${Math.round(myHP(d))}</b> hp left</span>`+
    `<span><b>${d.oppHist.filter((s,i)=>roundWinner(s,d.myHist[i])==="b").length}</b> rounds they read you</span>`;
  const before = G.me ? G.me.elo : null;
  if(G.mode==="bot"){
    $("#eloline").innerHTML = `practice duel — no rank at stake. beat THE WARDEN in a real arena to earn it.`;
    return;
  }
  $("#eloline").innerHTML = `the ledger is being written…`;
  await refreshProfile();
  if(G.me && before!==null){
    const diff=G.me.elo-before;
    $("#eloline").innerHTML = diff>=0
      ? `your rating rises <b>+${diff}</b> → ${G.me.elo} · ${tierOf(G.me.elo).toLowerCase()}`
      : `your rating falls <b>${diff}</b> → ${G.me.elo} · ${tierOf(G.me.elo).toLowerCase()}`;
  }
}
async function refreshProfile(){
  if(!G.token) return;
  try{ const r=await API.call("/api/me",undefined,"GET"); if(r.signedIn){ G.me=r.profile; updateWhoami(); } }catch(e){}
}
$("#btn-rematch").onclick = ()=>{
  if(G.mode==="bot"){ showScreen("scr-duel"); resetDuel(); return; }
  if(G.mode==="p2p"){ NET.send({t:"rematch"}); G.pendingRematch=true; toast("Rematch offered. Waiting on them."); maybeRematchP2P(); return; }
  // poll mode: re-queue
  showScreen("scr-lobby"); openLobby(); startQueue();
};

/* ============ ladder & settings ============ */
async function openLadder(){
  showScreen("scr-ladder");
  const box=$("#ladderrows"); box.innerHTML=`<div class="lrow"><span class="un" style="color:var(--dim)">reading the ledger…</span></div>`;
  try{
    const r=await API.call("/api/leaderboard",undefined,"GET");
    box.innerHTML="";
    if(!r.rows.length){ box.innerHTML=`<div class="lrow"><span class="un" style="color:var(--dim)">no names carved yet. be the first.</span></div>`; return; }
    r.rows.forEach((u,i)=>{
      const el=document.createElement("div"); el.className="lrow"+(G.me&&u.username===G.me.username?" me":"");
      el.innerHTML=`<span class="rank">${i+1}</span><span class="un">${u.username}</span>
        <span class="tierspan">${tierOf(u.elo).toLowerCase()}</span>
        <span class="rec">${u.wins}W ${u.losses}L</span><span class="elo">${u.elo}</span>`;
      box.appendChild(el);
    });
  }catch(e){ box.innerHTML=`<div class="lrow"><span class="un" style="color:var(--dim)">${e.message}</span></div>`; }
}
const HINTS = STANCE_DEFS.map(s=>`<b>${s.name}</b> beats ${s.beats.join(" and ").toLowerCase()}${s.cost?`, costs ${s.cost} charge`:""}. ${s.desc}`).join("<br>");
$("#hintbox").innerHTML = HINTS;
function initSettings(){
  const v=+(localStorage.getItem("dl_vol")??70); $("#set-vol").value=v; AE.setVolume(v/100);
  $("#set-vol").oninput=e=>{ AE.setVolume(e.target.value/100); localStorage.setItem("dl_vol",e.target.value); };
  const q=localStorage.getItem("dl_q")||"med";
  $$("#set-q div").forEach(d=>{ d.classList.toggle("on", d.dataset.q===q);
    d.onclick=()=>{ localStorage.setItem("dl_q",d.dataset.q); $$("#set-q div").forEach(x=>x.classList.remove("on")); d.classList.add("on"); reEmber(); }; });
  const h=localStorage.getItem("dl_hints")??"1";
  $$("#set-hints div").forEach(d=>{ d.classList.toggle("on", d.dataset.h===h);
    d.onclick=()=>{ localStorage.setItem("dl_hints",d.dataset.h); $$("#set-hints div").forEach(x=>x.classList.remove("on")); d.classList.add("on"); applyHints(); }; });
  applyHints();
}
function applyHints(){ const h=localStorage.getItem("dl_hints")??"1"; $$("#wheel .stance").forEach(e=>{ const k=e.querySelector(".key"); if(k) k.style.display=h==="1"?"":"none"; }); }
function reEmber(){
  const q=localStorage.getItem("dl_q")||"med";
  const n=q==="low"?22:q==="high"?90:48;
  while(R.embers.length>n) R.embers.pop();
  while(R.embers.length<n) R.embers.push({x:Math.random(),y:Math.random(),s:rnd(.4,1.6),v:rnd(.2,1),w:Math.random()*6.28});
}

/* ============ wiring ============ */
$("#m-duel").onclick=()=>{ AE.S.ui(); if(requireAuth("lobby")) openLobby(); };
$("#m-practice").onclick=()=>{
  AE.S.ui();
  G.mode="bot"; G.match={id:null, side:"p1", seed:[...crypto.getRandomValues(new Uint8Array(4))].map(b=>b.toString(16).padStart(2,"0")).join("")};
  G.opp={username:"THE WARDEN", elo:1000};
  showScreen("scr-duel"); resetDuelHud(); beginDuel();
};
$("#m-ladder").onclick=()=>{ AE.S.ui(); openLadder(); };
$("#m-settings").onclick=()=>{ AE.S.ui(); showScreen("scr-settings"); };
$("#btn-lobby-back").onclick=()=>{ stopPolls(); myChallenge=null; showScreen("scr-title"); };
$("#btn-ladder-back").onclick=()=>showScreen("scr-title");
$("#btn-settings-back").onclick=()=>showScreen("scr-title");
$("#btn-end-lobby").onclick=()=>{ NET.reset(); clearInterval(G.pollIv); G.opp=null; G.match=null; G.duel=null; showScreen("scr-title"); };
$("#whoami").onclick=()=>{ if(G.me) signOut(); else openAuth("register"); };
addEventListener("keydown",e=>{
  if(G.screen!=="scr-duel" || G.phase!=="lock") return;
  const n=parseInt(e.key); if(n>=1&&n<=6){ const el=$$("#wheel .stance")[n-1]; if(el && !el.classList.contains("dis")) el.click(); }
});
/* poll-mode taunt + incoming signal loop */
setInterval(async ()=>{
  if(G.mode==="poll" && G.match && G.duel && !G.duel.finished){
    try{
      const d=await API.call(`/api/signal?matchId=${G.match.id}&after=${NET.lastSig}`,undefined,"GET");
      for(const s of (d.signals||[])){
        NET.lastSig=Math.max(NET.lastSig,s.id);
        const pl=JSON.parse(s.payload);
        if(pl.taunt!==undefined) showTaunt(pl.taunt,false);
      }
    }catch(e){}
  }
},1600);

/* ============ boot ============ */
(async function boot(){
  R.init(); initSettings();
  addEventListener("pointerdown",()=>{ AE.ensure(); AE.ambient(); },{once:true});
  if(G.token){
    try{ const r=await API.call("/api/me",undefined,"GET");
      if(r.signedIn){ G.me=r.profile; updateWhoami(); }
      else { saveTok(null); }
    }catch(e){}
  }
})();
