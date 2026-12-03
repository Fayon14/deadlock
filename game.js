'use strict';
/* ============ DEADLOCK client core ============ */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const rnd = (a,b)=>a+Math.random()*(b-a);

/*__ENGINE__*/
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

/* ============ audio engine (119 real CC0 recordings, streamed from the vault) ============ */
const AE_BANKS = {
  swing:"sfx_bank_swing", clash:"sfx_bank_clash", steel:"sfx_bank_steel", hit:"sfx_bank_hit",
  ko:"sfx_bank_ko", slam:"sfx_bank_slam", shatter:"sfx_bank_shatter", debris:"sfx_bank_debris",
  fx1:"sfx_bank_fx1", fx2:"sfx_bank_fx2", fx3:"sfx_bank_fx3", ui:"sfx_bank_ui",
  tools:"sfx_bank_tools", tools2:"sfx_bank_tools2", music:"sfx_bank_music"
};
const AE_POOL = {
  ui:    {bank:"ui",   gain:.22, jit:.10, names:["click_1","click_2","click_3","click_4","click_5","click_6"]},
  tick:  {bank:"ui",   gain:.10, jit:.30, names:["misc_1","misc_2","misc_3"]},
  lock:  {bank:"ui",   gain:.50, jit:.12, names:["lock_1","lock_2","lock_3"]},
  book:  {bank:"ui",   gain:.45, jit:.10, names:["book_1","book_2","book_3","book_4"]},
  hit:   {bank:"hit",  gain:.80, jit:.12, names:["hit_1","hit_2","hit_3","hit_4","hit_5","hit_6","hit_7","hit_8","hit_9"]},
  hitH:  {bank:"steel",gain:.85, jit:.12, names:["metalhit_1","metalhit_2","metalhit_3","metalhit_4","metalhit_5","metalhit_6"]},
  clang: {bank:"clash",gain:.70, jit:.10, names:["clash_1","clash_2","clash_3","clash_4","clash_5","clash_6","clash_7","clash_8","clash_9","clash_10"]},
  clangH:{bank:"steel",gain:.80, jit:.10, names:["shing_1","shing_2","shing_3"]},
  plate: {bank:"tools2",gain:.60, jit:.10, names:["hammer_1","hammer_2"]},
  dash:  {bank:"swing",gain:.55, jit:.14, names:["swing_1","swing_2","swing_3","swing_4","swing_5","swing_6","swing_7","swing_8","swing_9","swing_10"]},
  slam:  {bank:"slam", gain:.80, jit:.08, names:["slam_1","slam_2","slam_3","slam_4","slam_5"]},
  bell:  {bank:"fx2",  gain:.60, jit:.08, names:["gem_1","gem_2","gem_3","gem_4"]},
  glass: {bank:"shatter",gain:.50,jit:.10, names:["shatter_1","shatter_2","shatter_3","shatter_4","shatter_5","shatter_6"]},
  tin:   {bank:"debris",gain:.50,jit:.10, names:["metal_1","metal_2","metal_3"]},
  reck:  {bank:"fx1",  gain:.70, jit:.08, names:["rock_1","rock_2","rock_3","rock_4"]},
  hurt:  {bank:"ko",   gain:.70, jit:.10, names:["hurt_1","hurt_2"]},
  ko:    {bank:"ko",   gain:.85, jit:.08, names:["ko_1","ko_2","ko_3","ko_4","ko_5","ko_6","ko_7"]},
  fire:  {bank:"fx1",  gain:.55, jit:.10, names:["fire_1","fire_2","fire_3","fire_4","fire_5","fire_6","fire_7"]},
  poison:{bank:"fx2",  gain:.55, jit:.10, names:["poison_1","poison_2","poison_3","poison_4"]},
  chain: {bank:"fx3",  gain:.55, jit:.10, names:["chain_1","chain_2","chain_3"]},
  ward:  {bank:"fx3",  gain:.60, jit:.10, names:["ward_1","ward_2"]},
  coin:  {bank:"fx2",  gain:.55, jit:.10, names:["coins_1","coins_2","coins_3","coins_4"]},
  tool:  {bank:"tools",gain:.55, jit:.10, names:["tools_1","tools_2","tools_3","tools_4","tools_5","tools_6","tools_7","tools_8"]},
};
const AE = (()=> {
  let ctx=null, master=null, musicG=null, ambIv=null, vol=0.7;
  const bufs={}, loaded={}, loading={}, lastPick={};
  function ensure(){
    if(ctx) return true;
    try{ ctx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ return false; }
    master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
    musicG = ctx.createGain(); musicG.gain.value = 0; musicG.connect(master);
    return true;
  }
  function b64bytes(b64){
    const bin = atob(b64), n = bin.length, u = new Uint8Array(n);
    for(let i=0;i<n;i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function loadBank(bk){
    if(loaded[bk]) return Promise.resolve();
    if(!loading[bk]) loading[bk] = fetch("/sfx/bank/"+AE_BANKS[bk])
      .then(r=>{ if(!r.ok) throw new Error("bank"); return r.json(); })
      .then(obj=>{
        const jobs = Object.keys(obj).map(name=>
          ctx.decodeAudioData(b64bytes(obj[name])).then(buf=>{ bufs[name]=buf; }).catch(()=>{}));
        return Promise.all(jobs);
      })
      .then(()=>{ loaded[bk]=true; })
      .catch(()=>{ loaded[bk]=true; });
    return loading[bk];
  }
  function play(name, opts){
    if(!ensure()) return;
    if(ctx.state==="suspended") ctx.resume();
    opts = opts||{};
    const p = AE_POOL[name]; if(!p) return;
    const pr = loadBank(p.bank);
    const fire = ()=>{
      const pool = p.names.filter(n=>bufs[n]);
      if(!pool.length) return;
      let pick = pool[Math.floor(Math.random()*pool.length)];
      if(pool.length>1 && pick===lastPick[name]) pick = pool[(pool.indexOf(pick)+1)%pool.length];
      lastPick[name]=pick;
      const buf = bufs[pick]; if(!buf) return;
      const src = ctx.createBufferSource(); src.buffer = buf;
      src.playbackRate.value = (opts.rate||1) * (1 + (Math.random()*2-1)*p.jit);
      const g = ctx.createGain(); g.gain.value = (opts.gain!==undefined?opts.gain:p.gain);
      src.connect(g); g.connect(master);
      src.start(ctx.currentTime + (opts.when||0));
    };
    if(loaded[p.bank]) fire(); else pr.then(fire).catch(()=>{});
  }
  function setVolume(v){ vol=v; if(master) master.gain.value=v; }
  let musicOn=false;
  function music(on){
    if(!ensure()) return;
    musicOn = on;
    const apply = ()=>{
      const t = ctx.currentTime;
      musicG.gain.cancelScheduledValues(t);
      musicG.gain.setValueAtTime(musicG.gain.value, t);
      musicG.gain.linearRampToValueAtTime(on?0.30:0, t + (on?1.8:0.9));
    };
    if(on && !loaded.music){
      loadBank("music").then(()=>{
        if(!bufs.music_menu || !musicOn) return apply();
        try{ const s = ctx.createBufferSource(); s.buffer = bufs.music_menu; s.loop = true;
             s.connect(musicG); s.start(0); AE._musicSrc = s; }catch(e){}
        apply();
      });
      return;
    }
    apply();
  }
  const S = {
    tick(){ play("tick"); },
    lock(){ play("lock"); },
    ui(){ play("ui"); },
    book(){ play("book"); },
    whoosh(){ play("dash",{rate:1.5,gain:.22}); },
    clang(){ play("clang"); },
    clangH(){ play("clangH"); play("clang",{gain:.35,when:.05}); },
    hit(){ play("hit"); },
    hitH(){ play("hitH"); },
    plate(){ play("plate"); },
    dashstep(){ play("dash",{gain:.4}); },
    slam(){ play("slam"); play("hitH",{gain:.5,when:.05}); },
    bell(){ play("bell"); },
    reck(){ play("reck"); play("bell",{gain:.65,when:.08}); },
    swipe(){ play("dash",{rate:1.35,gain:.3}); },
    hurt(){ play("hurt"); },
    fire(){ play("fire"); },
    poison(){ play("poison"); },
    chain(){ play("chain"); },
    ward(){ play("ward"); },
    tool(){ play("tool"); },
    coin(){ play("coin"); },
    ko(){ play("ko"); play("slam",{gain:.5,when:.02}); play("glass",{gain:.55,when:.16}); },
    win(){ play("bell"); play("coin",{gain:.5,when:.1}); play("bell",{gain:.35,rate:1.5,when:.32}); },
    lose(){ play("ko",{rate:.62,gain:.7}); play("bell",{gain:.4,rate:.6,when:.2}); },
  };
  function ambient(){
    if(!ensure() || ambIv) return;
    ambIv = setInterval(()=>{ if(Math.random()<.4) play("tick",{gain:.05,rate:.8+Math.random()*1.6}); }, 900);
  }
  return {ensure, setVolume, S, ambient, music, get ready(){return !!ctx}, get vol(){return vol}};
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

/* ===== v3 CARD DUEL subsystem (replaces stance wheel) ===== */
const C = {
  mode:null, mid:null, mySide:null,
  phase:"idle", sel:[], deadline:0, timerIv:null, pollIv:null,
  seenRound:0, finished:false, myLocked:false, animating:false,
  botId:null, botDiff:1,
  fastLock: /[?&]fast=1/.test(location.search) ? 6000 : LOCK_MS,
  botMe:null, botOpp:null,
};
const ART = {
  STRIKE:{g:"\u2694", bg:"linear-gradient(160deg,#3a1408,#120806)"},
  LUNGE:{g:"\u27A4", bg:"linear-gradient(160deg,#43180a,#140806)"},
  GUARD:{g:"\u26E8", bg:"linear-gradient(160deg,#20242a,#0b0d10)"},
  FEINT:{g:"\u2727", bg:"linear-gradient(160deg,#332013,#120b07)"},
  DASH:{g:"\u26A1", bg:"linear-gradient(160deg,#2b2313,#100d07)"},
  BREAK:{g:"\u2604", bg:"linear-gradient(160deg,#4a1505,#150606)"},
  SHARPEN:{g:"\u2726", bg:"linear-gradient(160deg,#33281a,#100c08)"},
  SECOND_SLICE:{g:"\u2694", bg:"linear-gradient(160deg,#12314a,#070e14)"},
  RIPOSTE:{g:"\u21A9", bg:"linear-gradient(160deg,#123148,#070d14)"},
  BULWARK:{g:"\u26E8", bg:"linear-gradient(160deg,#14304a,#070d14)"},
  POISONED_BLADE:{g:"\u2620", bg:"linear-gradient(160deg,#153a1c,#071409)"},
  ADRENALINE:{g:"\u26A1", bg:"linear-gradient(160deg,#3a3212,#131006)"},
  SLIPSTREAM:{g:"\u2248", bg:"linear-gradient(160deg,#2b3a12,#0d1306)"},
  TWIN_FANG:{g:"\u27D0", bg:"linear-gradient(160deg,#2a1245,#0d0616)"},
  VAMPIRIC:{g:"\u2697", bg:"linear-gradient(160deg,#45122a,#160711)"},
  READ:{g:"\u25C9", bg:"linear-gradient(160deg,#22123a,#0b0616)"},
  MIRROR:{g:"\u25CE", bg:"linear-gradient(160deg,#3a2c12,#130d06)"},
  SIPHON:{g:"\u2B95", bg:"linear-gradient(160deg,#2c1245,#0e0616)"},
  PHOENIX:{g:"\u2600", bg:"linear-gradient(160deg,#4a2605,#160c06)"},
  RECK_SEAL:{g:"\u25C8", bg:"linear-gradient(160deg,#4a1a05,#160906)"},
  BLADE_STORM:{g:"\u2734", bg:"linear-gradient(160deg,#451205,#160606)"},
  PARRY:{g:"\u271E", bg:"linear-gradient(160deg,#1a3a33,#07110e)"},
  DOUBLE_EDGE:{g:"\u2694", bg:"linear-gradient(160deg,#33281a,#100c08)"},
  SECOND_BREATH:{g:"\u2665", bg:"linear-gradient(160deg,#2c1230,#100614)"},
  WARCRY:{g:"\u266A", bg:"linear-gradient(160deg,#3a2012,#130a06)"},
  TEMPO:{g:"\u2261", bg:"linear-gradient(160deg,#12314a,#070e14)"},
  SMOKE_BOMB:{g:"\u25EC", bg:"linear-gradient(160deg,#2b2313,#100d07)"},
  GLASS_CANNON:{g:"\u26A1", bg:"linear-gradient(160deg,#2a1245,#0d0616)"},
  FRENZY:{g:"\u2666", bg:"linear-gradient(160deg,#4a1505,#150606)"},
  LAST_LAUGH:{g:"\u263A", bg:"linear-gradient(160deg,#2a1245,#0d0616)"},
};
function newDuel(){ return {round:1, anim:null}; }
const myIdx = () => G.match.side==="p1" ? 1 : 2;
function myState(){ return C.mode==="bot" ? C.botMe : null; }

/* ---------- card DOM ---------- */
function cardEl(id, mini){
  const cd = CARDS[id], a = ART[id]||{g:"\u2726", bg:"#1a1210"};
  const el = document.createElement("div");
  el.className = "card r-"+cd.r + (mini?" mini":"");
  el.dataset.id = id;
  el.innerHTML = `<span class="ccost">${cd.c}</span><div class="cart" style="background:${a.bg}"><b>${a.g}</b></div>`
    + `<span class="cname">${cd.n}</span><span class="cdesc">${cd.d}</span><span class="corder"></span>`;
  return el;
}
function selCost(){ return C.sel.reduce((s,x)=>s+CARDS[x].c,0); }
function canAfford(id){ return selCost()+CARDS[id].c <= energyNow(); }
function energyNow(){ return C.mode==="bot" ? (C.botMe?C.botMe.energy:ENERGY) : (C.me?C.me.energy:ENERGY); }

function renderHand(){
  const wrap = $("#hand"); if(!wrap) return;
  wrap.innerHTML = "";
  const hand = C.mode==="bot" ? (C.botMe?C.botMe.hand:[]) : (C.me?C.me.hand:[]);
  const fresh = C._handKey !== hand.join("|");
  C._handKey = hand.join("|");
  const n = hand.length, mid = (n-1)/2;
  hand.forEach((id,i)=>{
    const el = cardEl(id);
    if(fresh){ el.classList.add("deal"); el.style.animationDelay = (i*55)+"ms"; }
    el.style.transform = `rotate(${(i-mid)*3.4}deg) translateY(${Math.abs(i-mid)*7}px)`;
    const pickedAt = C.sel.indexOf(id);
    if(pickedAt>=0){
      el.classList.add("picked");
      el.querySelector(".corder").textContent = pickedAt===0 ? "MAIN" : "S"+pickedAt;
      el.style.transform += " translateY(-22px)";
    } else if(!canAfford(id)){
      el.classList.add("cant");
    }
    el.onclick = ()=>pickCard(id);
    wrap.appendChild(el);
  });
  const en = energyNow();
  $("#mypips").innerHTML = Array.from({length:Math.max(ENERGY,en)},(_,i)=>`<i class="${i<en?"on":""}"></i>`).join("");
  const S = C.mode==="bot" ? C.botMe : C.me;
  if(S && S.deck){ $("#deckme").textContent = S.deck.length; $("#discme").textContent = S.disc.length; }
  $("#lockbtn").disabled = !(C.sel.length && C.phase==="lock");
  $("#lockbtn").textContent = C.sel.length===0 ? "PICK A MAIN" : "LOCK IN \u26A1"+selCost();
}
function pickCard(id){
  if(C.phase!=="lock" || C.animating) return;
  const at = C.sel.indexOf(id);
  if(at>=0){ C.sel.splice(at,1); AE.S.ui(); }
  else {
    if(C.sel.length>=3 || !canAfford(id)){ AE.S.ui(); return; }
    C.sel.push(id); AE.S.ui();
  }
  renderHand();
}

/* ---------- HUD ---------- */
function ringFill(el, m){
  const deg = Math.round(360*clamp(m/RECK_AT,0,1));
  el.style.background = m>0 ? `conic-gradient(#ff7a3d ${deg}deg, #2a1a12 ${deg}deg)` : "#2a1a12";
  el.classList.toggle("armed", m>=RECK_AT);
}
function updateCardHud(view){
  const S = C.mode==="bot" ? C.botMe : C.me;
  const O = C.mode==="bot" ? C.botOpp : C.opp;
  if(!S||!O) return;
  const me1 = myIdx()===1;
  const myHPv = me1?S.hp:O.hp, opHPv = me1?O.hp:S.hp;
  const myM = me1?S.m:O.m, opM = me1?O.m:S.m;
  const myW = me1?S.wins:O.wins, opW = me1?O.wins:S.wins;
  $("#hp-l").style.width = clamp(myHPv,0,100)+"%";
  $("#hp-r").style.width = clamp(opHPv,0,100)+"%";
  $("#hpn-l").textContent = Math.max(0,Math.round(myHPv));
  $("#hpn-r").textContent = Math.max(0,Math.round(opHPv));
  ringFill($("#ring-l"), myM); ringFill($("#ring-r"), opM);
  $("#ringv-l").textContent = myM; $("#ringv-r").textContent = opM;
  pip($("#pips-l"), myW); pip($("#pips-r"), opW);
  const flag = (el, S2)=>{
    let h = "";
    if(S2.poisonLeft>0) h += `<i class="fl poison" title="poisoned">poison ${S2.poisonLeft}</i>`;
    if(S2.adrenaline>0) h += `<i class="fl adr" title="adrenaline">+${S2.adrenaline} next</i>`;
    if(S2.phoenix) h += `<i class="fl phx" title="phoenix armed">phoenix</i>`;
    el.innerHTML = h;
  };
  flag($("#flags-l"), me1?S:O); flag($("#flags-r"), me1?O:S);
}
function pip(w, n){ w.innerHTML = Array.from({length:3},(_,i)=>`<i class="${i<n?"on":""}"></i>`).join(""); }
function setRoundLabels(){
  $("#rn").textContent = "ROUND "+C.round;
}
function setTimer(t){
  $("#rt").textContent = C.phase==="lock" ? Math.max(0,t).toFixed(1) : (C.phase==="resolve"?"\u2014":"\u2014");
  $("#rt").classList.toggle("low", C.phase==="lock" && t<8);
}
function startTimer(){
  clearInterval(C.timerIv);
  const t0 = performance.now();
  const win = C.mode==="bot" ? C.fastLock : Math.max(1000, (C.deadline||0)-Date.now());
  C.timerIv = setInterval(()=>{
    const left = (win - (performance.now()-t0))/1000;
    setTimer(left);
    if(left<=0){
      clearInterval(C.timerIv);
      if(C.phase==="lock" && !C.myLocked) autoLock();
    }
  }, 100);
  setTimer(win/1000);
}
function resetDuelHud(){
  $("#hp-l").style.width="100%"; $("#hp-r").style.width="100%";
  $("#hpn-l").textContent="100"; $("#hpn-r").textContent="100";
  ringFill($("#ring-l"),0); ringFill($("#ring-r"),0);
  pip($("#pips-l"),0); pip($("#pips-r"),0);
  $("#slot-me").innerHTML=""; $("#slot-opp").innerHTML="";
  $("#flags-l").innerHTML=""; $("#flags-r").innerHTML="";
  $("#hand").innerHTML=""; $("#mypips").innerHTML="";
  $("#oppchip").classList.remove("on");
}

/* ---------- flow ---------- */
function beginDuel(){
  C.round=1; C.phase="intro"; C.sel=[]; C.seenRound=0; C.finished=false; C.myLocked=false;
  G.duel = newDuel(); G.phase="intro";
  $("#nl").textContent = G.me ? (G.me.disp||G.me.username) : "you";
  $("#nr").textContent = G.opp ? G.opp.username : "THE WARDEN";
  $("#tl").textContent = (G.me ? tierOf(G.me.elo) : "") + (streakTitle()?" \u00B7 "+streakTitle():"");
  $("#tr").textContent = G.opp && G.mode!=="bot" ? tierOf(G.opp.elo||1000) : (G.mode==="bot"?"TRAINING":"");
  resetDuelHud(); setRoundLabels();
  banner(`ROUND 1`, subtitle());
  setTimeout(()=>{ if(C.phase==="intro") roundStart(); }, 1400);
}
function subtitle(){
  if(C.mode==="bot"){ const S=C.botMe,O=C.botOpp; if(S.wins===2&&O.wins===2) return "MATCH POINT FOR BOTH"; if(S.wins===2||O.wins===2) return "MATCH POINT"; }
  else { if(C.me.wins===2&&C.opp.wins===2) return "MATCH POINT FOR BOTH"; if(C.me.wins===2||C.opp.wins===2) return "MATCH POINT"; }
  return C.round===1 ? "BUILD YOUR PLAY \u00B7 READ YOUR RIVAL" : "45 SECONDS. BUILD YOUR PLAY.";
}
function roundStart(){
  C.phase="lock"; C.sel=[]; C.myLocked=false; C.oppLocked=false;
  G.phase="lock"; setRoundLabels(); setTimer(45);
  $("#slot-me").innerHTML=""; $("#slot-opp").innerHTML="";
  $("#beatword").textContent="";
  renderHand(); startTimer();
}
function lockStanceFromPlay(){ /* noop, kept name-free */ }
function autoLock(){
  const S = C.mode==="bot" ? C.botMe : C.me;
  let best=null, bc=-1;
  for(const cid of new Set(S.hand)){ const c=CARDS[cid]; if(c && c.t==="stance" && c.c>bc){ bc=c.c; best=cid; } }
  if(!best) best = S.hand[0];
  C.sel=[best]; renderHand();
  lockIn(true);
}
async function lockIn(isAuto){
  if(C.phase!=="lock" || !C.sel.length) return;
  const play = {main:C.sel[0], sups:C.sel.slice(1)};
  C.phase="locking"; G.phase="locking"; clearInterval(C.timerIv);
  C.myLocked=true; setTimer(0);
  $("#oppchip").classList.add("on");
  banner("", CARDS[play.main].n+" locked", false);
  if(C.mode==="bot"){
    setTimeout(()=>botResolve(play), 1200+Math.random()*3600);
  } else {
    try{
      await API.call("/api/lock", {matchId:C.mid, main:play.main, sups:play.sups});
    }catch(e){ toast(e.message||"Could not lock. Try again."); C.phase="lock"; C.myLocked=false; renderHand(); startTimer(); }
  }
}
/* bot duel: local resolution with the shared engine */
function botResolve(myPlay){
  C.lastMains.push(myPlay.main);
  const bot = botPlay(C.botOpp, {lastMains:C.lastMains});
  const res = resolveRound(C.botMe, C.botOpp, myPlay, bot, Math.random);
  const plays = {me:myPlay, opp:bot};
  animateRound(res, plays, ()=>{ botAfterRound(res); });
}
function botAfterRound(res){
  if(res.ko || C.botMe.wins>=3 || C.botOpp.wins>=3){
    const iWon = res.ko===1 ? true : res.ko===2 ? false : C.botMe.wins>=3;
    endDuel(iWon); return;
  }
  C.round++; beginRoundBot();
}
function beginRoundBot(){
  C.phase="intro"; G.phase="intro";
  setRoundLabels(); banner(`ROUND ${C.round}`, subtitle());
  setTimeout(()=>{ if(C.phase==="intro") roundStart(); }, 1100);
}
/* ---------- animation driver ---------- */
function animStance(id){ return id==="BLADE_STORM"?"LUNGE":id==="MIRROR"?"GUARD":id; }
function animateRound(res, plays, onDone){
  C.phase="resolve"; G.phase="resolve"; C.animating=true;
  clearInterval(C.timerIv);
  const ev = res.ev||[];
  const e1 = res.e1||plays.me.main, e2 = res.e2||plays.opp.main;
  const a1 = animStance(e1), a2 = animStance(e2);
  const hurt = {1:(res.w!==2 && (ATK[e2]>0)), 2:(res.w!==1 && (ATK[e1]>0))};
  G.duel.anim = {t0:performance.now(), s1:a1, s2:a2, w:res.w==="draw"?"draw":(res.w===1?"a":"b"), hurt};
  /* reveal opp cards in the center slots */
  const slotMe = $("#slot-me"), slotOpp = $("#slot-opp");
  slotMe.innerHTML=""; slotOpp.innerHTML="";
  const mine = cardEl(plays.me.main, true); slotMe.appendChild(mine);
  for(const s of (plays.me.sups||[])) slotMe.appendChild(cardEl(s,true));
  const theirs = cardEl(plays.opp.main, true); theirs.classList.add("facedown"); slotOpp.appendChild(theirs);
  for(const s of (plays.opp.sups||[])){ const sc = cardEl(s,true); sc.classList.add("facedown"); slotOpp.appendChild(sc); }
  setTimeout(()=>{ slotOpp.querySelectorAll(".facedown").forEach((el,k)=>setTimeout(()=>el.classList.add("flip"), k*90)); }, 380);
  slotMe.classList.add("on"); slotOpp.classList.add("on");
  const cv=$("#cv"), W=cv.clientWidth, y=cv.clientHeight*0.74-55;
  const windMap = {STRIKE:"whoosh", LUNGE:"swipe", DASH:"dashstep", BREAK:"slam"};
  if(windMap[a1]) AE.S[windMap[a1]]();
  if(a2!==a1 && windMap[a2]) setTimeout(()=>AE.S[windMap[a2]](), 120);
  const tot = {1:0,2:0};
  /* sequence events with delays */
  let t = 700;
  const beat = ev.find(x=>x.t==="beat");
  setTimeout(()=>{ if(beat){ $("#beatword").textContent = beat.label.toUpperCase(); AE.S.ui(); } }, t);
  t += 650;
  const seq = [];
  for(const x of ev){
    if(x.t==="hit"){ seq.push(()=>{ 
      const sideMe = x.side===myIdx();
      tot[x.side]+=x.v;
      if(x.chip){ AE.S.plate(); R.hitFx("clang", W/2, y); floatMsg(W/2+(sideMe?-60:60), y-40, "-"+x.v, sideMe); }
      else {
        const map = {STRIKE:"hit", LUNGE:"hitH", BREAK:"slam"};
        const ws = x.side===1?a1:a2;
        (AE.S[map[ws]]||AE.S.hit)();
        R.hitFx(x.v>=24?"slam":"hit", W/2, y);
        floatMsg(W/2+(sideMe?-60:60), y-40, "-"+x.v, sideMe);
        if(x.v>=20) R.hitstop(90);
        R.shake = Math.min(1.6, x.v/22);
      }
    }); t+=240; }
    else if(x.t==="ptick"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "-6 poison", x.side===myIdx()); AE.S.hit(); }); t+=180; }
    else if(x.t==="rip"){ seq.push(()=>{ floatMsg(W/2+(x.by===myIdx()?60:-60), y-40, "RIPOSTE -"+x.v, x.by===myIdx()); AE.S.slam(); R.hitFx("hit", W/2, y); }); t+=260; }
    else if(x.t==="selfhit"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-40, "-"+x.v+" self", x.side===myIdx()); AE.S.hurt(); }); t+=200; }
    else if(x.t==="parry"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?60:-60), y-40, "PARRY -5", x.side===myIdx()); AE.S.clangH(); R.hitFx("clang", W/2, y); }); t+=220; }
    else if(x.t==="smoke"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?60:-60), y-70, "SMOKED", x.side===myIdx()); AE.S.tick(); }); t+=200; }
    else if(x.t==="tempo"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "+2 CARDS", x.side===myIdx()); AE.S.book(); }); t+=200; }
    else if(x.t==="warcry"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "+1 MOMENTUM", x.side===myIdx()); AE.S.ward(); }); t+=200; }
    else if(x.t==="heal"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "+"+x.v, true); }); t+=180; }
    else if(x.t==="reck"){ seq.push(()=>{ AE.S.reck(); R.hitFx("reck", W/2, y); banner(x.side===myIdx()?"RECKONING":"THEIR RECKONING", x.side===myIdx()?"your meter burns dry":"their meter burns dry"); }); t+=420; }
    else if(x.t==="revive"){ seq.push(()=>{ banner("PHOENIX RISES", "back on your feet at 25"); AE.S.reck(); R.flash=0.7; }); t+=500; }
    else if(x.t==="ko"){ seq.push(()=>{ R.flash=1; R.shake=1.6; AE.S.ko(); R.slowmo(900); }); t+=400; }
  }
  const flushHud = ()=>{ updateCardHud(); };
  t = Math.max(t, 1350);
  for(const fn of seq){ setTimeout(()=>{ fn(); flushHud(); }, t); t+=240; }
  setTimeout(flushHud, t+60);
  setTimeout(()=>{
    G.duel.anim=null; slotMe.classList.remove("on"); slotOpp.classList.remove("on");
    C.animating=false;
    onDone && onDone();
  }, t+900);
  return t+900;
}
function showTaunt(i, mine){
  const t = TAUNTS[Math.max(0,Math.min(TAUNTS.length-1,i))];
  const cv=$("#cv");
  floatMsg(cv.clientWidth*(mine?0.3:0.7), cv.clientHeight*0.35, "\u201C"+t+"\u201D", !mine);
}
/* ---------- bot brain (card-based) ---------- */
function botPlay(B, human){
  const id = C.botId||"warden", diff = C.botDiff||1;
  const rng = Math.random;
  const smart = id==="warden" ? 0.5+0.16*diff : id==="ronin" ? 0.35+0.1*diff : 0.75;
  const hand = B.hand, en = B.energy;
  const uniq = [...new Set(hand)];
  const mains = uniq.filter(x=>CARDS[x].t==="stance");
  const hist = (human.lastMains||[]).slice(-4);
  const freq={}; for(const s of hist) freq[s]=(freq[s]||0)+1;
  let main=null;
  const countersOf = (target)=>mains.filter(s=>cardBeats(s,target));
  if(hist.length && rng()<smart){
    const target = id==="oracle" ? hist[hist.length-1] : Object.entries(freq).sort((a,b)=>b[1]-a[1])[0][0];
    const cs = countersOf(target);
    if(cs.length) main = cs[Math.floor(rng()*cs.length)];
  }
  if(!main && id==="ronin" && rng()<0.55){
    const aggro = mains.filter(s=>ATK[s]);
    if(aggro.length) main = aggro[Math.floor(rng()*aggro.length)];
  }
  if(!main && B.wins===2){
    const fin = mains.filter(s=>ATK[s]);
    if(fin.length && rng()<0.6) main = fin[Math.floor(rng()*fin.length)];
  }
  if(!main) main = mains[Math.floor(rng()*mains.length)];
  const sups=[];
  const sharpen = uniq.filter(x=>x==="SHARPEN");
  if(sharpen.length && ATK[main] && CARDS[main].c+CARDS.SHARPEN.c<=en && rng()<(id==="oracle"?0.9:0.45+0.15*diff)) sups.push("SHARPEN");
  const pool = uniq.filter(x=>["WARCRY","TEMPO","SMOKE_BOMB","GLASS_CANNON","FRENZY","LAST_LAUGH","DOUBLE_EDGE","SECOND_BREATH"].includes(x)
    && CARDS[main].c + CARDS[x].c + sups.reduce((s,y)=>s+CARDS[y].c,0) <= en);
  if(pool.length && rng()<0.32+0.1*diff) sups.push(pool[Math.floor(rng()*pool.length)]);
  return {main, sups};
}
/* ---------- live (worker-authoritative) ---------- */
async function startOnlineMatch(matchId, side, seed){
  G.match = {id:matchId, side, seed};
  C.mode="live"; C.mid=matchId; C.mySide = side==="p1"?"s1":"s2";
  showScreen("scr-duel");
  showConn("THE ARENA OPENS", "drawing your hands");
  await loadLiveState();
  hideConn();
  beginDuelLive();
  startLivePoll();
}
async function loadLiveState(){
  const v = await API.call(`/api/duel_state?matchId=${C.mid}&after=${C.seenRound}`, undefined, "GET");
  applyLiveView(v);
  return v;
}
function applyLiveView(v){
  C.me = {hp:v.me.hp, m:v.me.m, wins:v.me.wins, hand:v.me.hand, energy:v.me.energy,
    poisonLeft:v.me.poisonLeft, adrenaline:v.me.adrenaline, phoenix:v.me.phoenix,
    deck:v.me.deckLeft?new Array(v.me.deckLeft).fill("_"):[], disc:new Array(v.me.discLeft).fill("_")};
  C.opp = {hp:v.opp.hp, m:v.opp.m, wins:v.opp.wins, poisonLeft:v.opp.poisonLeft, handCount:v.opp.handCount};
  C.deadline = v.deadline; C.round = v.round;
  if(v.finished){ C.finished=true; }
}
function beginDuelLive(){
  C.phase="intro"; G.phase="intro";
  resetDuelHud(); setRoundLabels(); updateCardHud();
  banner(`ROUND ${C.round}`, subtitle());
  setTimeout(()=>{ if(C.phase==="intro") roundStart(); }, 1200);
}
function startLivePoll(){
  clearInterval(C.pollIv);
  C.pollIv = setInterval(async ()=>{
    if(C.mode!=="live" || C.finished || C.animating || !G.me) return;
    try{
      const v = await API.call(`/api/duel_state?matchId=${C.mid}&after=${C.seenRound}`, undefined, "GET");
      handleLiveView(v);
    }catch(e){}
  }, 1300);
}
async function handleLiveView(v){
  for(const em of (v.emotes||[])){
    if(em.seen) continue;
    em.seen = true;
    if(em.side!==C.mySide) showTaunt(em.i, false);
  }
  for(const r of (v.rounds||[])){
    if(r.n<=C.seenRound) continue;
    C.seenRound = r.n;
    await new Promise(done=>animateRound({ev:r.ev, w:r.w, e1:null, e2:null, ko:null},
      {me:r.plays.me, opp:r.plays.opp}, done));
    C.me.hp = myIdx()===1?r.hp1:r.hp2;
    C.opp.hp = myIdx()===1?r.hp2:r.hp1;
    C.me.m = myIdx()===1?r.m1:r.m2; C.opp.m = myIdx()===1?r.m2:r.m1;
    C.me.wins = myIdx()===1?r.w1:r.w2; C.opp.wins = myIdx()===1?r.w2:r.w1;
    updateCardHud();
  }
  if(v.finished && !C.finished){
    applyLiveView(v);
    endDuel(v.winner===G.me.id);
    return;
  }
  applyLiveView(v);
  if(v.round > C.round){ C.round = v.round; roundStart(); }
  else if(v.me.locked && C.phase==="lock"){
    C.myLocked = true; C.phase = "locking"; G.phase = "locking";
    $("#oppchip").classList.add("on"); renderHand(); clearInterval(C.timerIv);
  }
  else if(C.myLocked){ $("#oppchip").classList.add("on"); }
  updateCardHud();
}
function stopLivePoll(){ clearInterval(C.pollIv); C.pollIv=null; }
/* ---------- end ---------- */
function endDuel(iWon){
  C.phase="end"; G.phase="end"; C.finished=true;
  clearInterval(C.timerIv); stopLivePoll();
  G.lastWinner = iWon;
  R.endFx = {t0:performance.now(), winnerSide: iWon?myIdx():(3-myIdx())};
  bumpStreak(iWon);
  const d = G.duel;
  setTimeout(()=>showEnd(iWon), 1400);
  if(C.mode==="bot"){
    AE.S[iWon?"win":"lose"]();
    if(G.token && !C.awardDone){ C.awardDone=true;
      API.call("/api/award",{win:!!iWon},"POST").then(r=>{
        if(r && r.ember!=null){ G.awardDelta = iWon?25:8; if(G.col) G.col.ember=r.ember; updateWhoami(); }
      }).catch(()=>{});
    }
    return;
  }
  refreshProfile();
}

const TAUNTS = ["Dance for me.","Too slow.","Read you like a ledger.","Ember take you."];
const BOTS = {
  warden:{name:"THE WARDEN", style:"Reads your habits and answers them. Three tiers of patience."},
  ronin:{name:"THE RONIN", style:"Pure aggression. Hunts your guard, never stops coming."},
  oracle:{name:"THE ORACLE", style:"Waits. Watches. Punishes every tell you show."},
};
function startBot(botId, diff){
  AE.S.ui();
  C.mode="bot"; C.botId=botId; C.botDiff=diff||1; G.mode="bot";
  G.match={id:null, side:"p1", seed:"deadlock"};
  G.opp={username:BOTS[botId].name, elo:1000};
  C.lastMains=[];
  C.botMe = freshSide(1, myDeck(), Math.random);
  C.botOpp = freshSide(2, myDeck(), Math.random);
  showScreen("scr-duel"); resetDuelHud(); beginDuel();
}
function openBots(){
  AE.S.ui();
  const box=$("#botcards"); box.innerHTML="";
  const mk=(id,diff,label)=>{
    const el=document.createElement("div"); el.className="botcard";
    el.innerHTML=`<div class="bname">${BOTS[id].name}</div><div class="bstyle">${BOTS[id].style}</div><div class="bdiff">${label}</div>`;
    el.onclick=()=>startBot(id,diff);
    box.appendChild(el);
  };
  mk("warden",1,"tier I"); mk("warden",2,"tier II"); mk("warden",3,"tier III");
  mk("ronin",1,"always aggressive"); mk("oracle",1,"always reading");
  showScreen("scr-bots");
}
function initDuel3(){
  $("#lockbtn").onclick=()=>lockIn();
  const pop=$("#emotepop");
  $("#emotebtn").onclick=()=>{ AE.S.ui(); pop.classList.toggle("on"); };
  pop.innerHTML = TAUNTS.map((t,i)=>`<button class="btn ghost" data-i="${i}">${t}</button>`).join("");
  $$("#emotepop button").forEach(b=>b.onclick=()=>{
    const i=+b.dataset.i; pop.classList.remove("on");
    showTaunt(i, true);
    if(C.mode==="live" && C.mid) API.call("/api/emote", {matchId:C.mid, i}).catch(()=>{});
  });
}

/* ============ renderer: arena + animated fighters ============ */
/*__FIGHT__*/
const R = {
  cv:null, cx:null, bg:null, bgx:null, W:0, H:0, shake:0, flash:0,
  sparks:[], embers:[], t:0, last:0, tscale:1, slowUntil:0, freezeUntil:0,
  endFx:null, fs:{},
  init(){
    this.cv=$("#cv"); this.cx=this.cv.getContext("2d");
    this.bg=$("#bgfx"); this.bgx=this.bg.getContext("2d");
    const q = localStorage.getItem("dl_q")||"med";
    const n = q==="low"?22:q==="high"?90:48;
    for(let i=0;i<n;i++) this.embers.push({x:Math.random(),y:Math.random(),s:rnd(.4,1.6),v:rnd(.2,1),w:Math.random()*6.28});
    this.fs={1:this.newF(),2:this.newF()};
    this.resize(); addEventListener("resize",()=>this.resize());
    requestAnimationFrame(ts=>this.loop(ts));
  },
  newF(){ return {trail:[], ghosts:[], lastGhost:0, dustHi:false, lastGStep:0}; },
  resize(){
    const dpr = Math.min(2, devicePixelRatio||1);
    this.W=innerWidth; this.H=innerHeight;
    for(const c of [this.cv,this.bg]){ c.width=this.W*dpr; c.height=this.H*dpr; }
    this.cx.setTransform(dpr,0,0,dpr,0,0); this.bgx.setTransform(dpr,0,0,dpr,0,0);
  },
  hitstop(ms){ this.freezeUntil=performance.now()+(ms||90); },
  slowmo(ms){ this.slowUntil=performance.now()+(ms||700); },
  loop(ts){
    const raw = Math.min(0.05,(ts-this.last)/1000||0.016); this.last=ts;
    const now=performance.now();
    let dt=raw;
    if(now<this.freezeUntil) dt=0;
    else if(now<this.slowUntil) dt*=0.35;
    this.t+=dt;
    this.drawBG(raw);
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
    // distant pillars
    c.fillStyle="rgba(20,13,15,0.9)";
    const pw=W*0.06;
    for(let i=0;i<4;i++){ const px=(i+0.5)*W/4 - pw/2; c.fillRect(px, H*0.18, pw, H*0.55); }
    c.fillStyle="rgba(255,90,31,0.05)";
    for(let i=0;i<4;i++){ const px=(i+0.5)*W/4 - pw/2; c.fillRect(px, H*0.18, 2, H*0.55); }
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
    const d=G.duel; const gy=H*0.74;
    const fg=c.createLinearGradient(0,gy-10,0,H);
    fg.addColorStop(0,"rgba(30,20,22,0.9)"); fg.addColorStop(1,"rgba(8,6,7,0.2)");
    c.fillStyle=fg; c.fillRect(0,gy,W,H-gy);
    c.strokeStyle="rgba(255,90,31,0.10)"; c.lineWidth=1;
    for(let i=0;i<7;i++){ const y=gy+i*i*3.2; c.beginPath(); c.moveTo(0,y); c.lineTo(W,y); c.stroke(); }
    const cg=c.createRadialGradient(W/2,gy,0,W/2,gy,W*0.28);
    cg.addColorStop(0,"rgba(255,90,31,0.14)"); cg.addColorStop(1,"rgba(255,90,31,0)");
    c.fillStyle=cg; c.fillRect(0,gy-40,W,120);
    const sh = this.shake>0 ? {x:rnd(-1,1)*this.shake*14, y:rnd(-1,1)*this.shake*9} : {x:0,y:0};
    c.save(); c.translate(sh.x,sh.y);
    const lx=W*0.31, rx=W*0.69;
    this.drawFighter(c,lx,gy, 1,1,dt);
    this.drawFighter(c,rx,gy,-1,2,dt);
    for(let i=this.sparks.length-1;i>=0;i--){
      const p=this.sparks[i]; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=380*dt; p.life-=dt;
      if(p.life<=0){ this.sparks.splice(i,1); continue; }
      c.globalAlpha=Math.max(0,p.life*1.6);
      c.fillStyle=p.c; c.fillRect(p.x,p.y,p.s,p.s); c.globalAlpha=1;
    }
    c.restore();
  },
  sideState(side){
    const d=G.duel; const now=performance.now();
    if(!d) return {act:"idle", tt:0};
    if(R.endFx){
      const tt=(now-R.endFx.t0)/1000;
      if(R.endFx.winnerSide===null) return {act:"idle", tt:0};
      if(side===R.endFx.winnerSide) return {act:"victory", tt};
      return {act:"ko", tt};
    }
    if(d.anim){
      const tt=(now-d.anim.t0)/1000;
      const st = side===1?d.anim.s1:d.anim.s2;
      const oppSt = side===1?d.anim.s2:d.anim.s1;
      const won = d.anim.w==="draw"?null:((d.anim.w==="a")==(side===1));
      if(tt>=0.52 && won===false && d.anim.hurt && d.anim.hurt[side]) return {act:"hurt", tt:tt-0.52};
      if(tt>=0.52 && won===null) return {act:"recoil", tt:tt-0.52};
      return {act:st, tt};
    }
    return {act:"idle", tt:0};
  },
  fScale(){ return clamp(this.H/760,0.62,1.3)*1.55; },
  drawFighter(c,x0,gy,dir,side,dt){
    const d=G.duel; if(!d) return;
    const f=this.fs[side]||(this.fs[side]=this.newF());
    const st=this.sideState(side);
    const s=this.fScale(), t=this.t;
    const isMe = side===myIdx();
    const col = side===1 ? "#ff7a3d" : "#cfc0b0";
    const eyeC = side===1 ? "#ff9d4d" : "#e8ddcf";
    const P = FIGHT.pose(st.act, st.tt, t, side, dir);
    const x = x0 + P.bx*dir;
    // dash afterimages
    if(st.act==="DASH"){
      if(performance.now()-f.lastGhost>55){ f.lastGhost=performance.now(); f.ghosts.push({x, a:.22}); }
    }
    for(let i=f.ghosts.length-1;i>=0;i--){ const gh=f.ghosts[i]; gh.a-=dt*1.1; if(gh.a<=0) f.ghosts.splice(i,1); }
    for(const gh of f.ghosts){
      c.save(); c.globalAlpha=gh.a*0.7; FIGHT.draw(c,gh.x,gy,dir,s,P,side); c.restore();
    }
    // shadow
    c.save(); c.globalAlpha=0.34;
    c.fillStyle="#000";
    c.beginPath(); c.ellipse(x0+P.bx*dir*0.4, gy+4, (30-Math.abs(P.lean)*8)*s, 7*s, 0,0,6.29); c.fill();
    c.restore();
    // hurt glow
    if(P.flash>0){
      c.save(); c.globalAlpha=P.flash*0.5;
      const hg=c.createRadialGradient(x,gy-55*s,0,x,gy-55*s,70*s);
      hg.addColorStop(0,"rgba(255,60,20,0.55)"); hg.addColorStop(1,"rgba(255,60,20,0)");
      c.fillStyle=hg; c.fillRect(x-80*s,gy-130*s,160*s,150*s); c.restore();
    }
    // blade trail
    if(P.trailOn && P.tip){
      f.trail.push({x:P.tip.x,y:P.tip.y,life:1});
      for(let i=f.trail.length-1;i>=0;i--){ f.trail[i].life-=dt*3.2; if(f.trail[i].life<=0) f.trail.splice(i,1); }
    } else {
      for(let i=f.trail.length-1;i>=0;i--){ f.trail[i].life-=dt*3.2; if(f.trail[i].life<=0) f.trail.splice(i,1); }
    }
    if(f.trail.length>1){
      c.save(); c.lineCap="round";
      for(let i=1;i<f.trail.length;i++){
        const a=f.trail[i], b=f.trail[i-1];
        c.globalAlpha=a.life*0.5; c.strokeStyle=col; c.lineWidth=(3.5-i*0.18)*s;
        c.beginPath(); c.moveTo(b.x,b.y); c.lineTo(a.x,a.y); c.stroke();
      }
      c.restore(); c.globalAlpha=1;
    }
    c.save(); c.globalAlpha=P.alpha;
    if(P.rot) { c.translate(x,gy); c.rotate(P.rot); c.translate(-x,-gy); }
    FIGHT.draw(c,x,gy,dir,s,P,side,col,eyeC,true);
    c.restore();
  },
  burst(x,y,n,c){
    for(let i=0;i<n;i++) this.sparks.push({x,y,vx:rnd(-160,160),vy:rnd(-260,-40),s:rnd(1.5,3.4),life:rnd(0.3,0.8),c:c||"#ff8a3d"});
  },
  dust(x,y,n){
    for(let i=0;i<(n||8);i++) this.sparks.push({x:x+rnd(-14,14),y,vx:rnd(-70,70),vy:rnd(-70,-15),s:rnd(1.4,3),life:rnd(0.3,0.6),c:"#6b5f57"});
  },
  hitFx(kind, x, y){
    if(kind==="hit"){ this.burst(x,y,26); this.shake=0.9; this.flash=0.35; this.hitstop(70); }
    else if(kind==="clang"){ this.burst(x,y,20,"#ffd9a0"); this.shake=0.4; this.hitstop(45); }
    else if(kind==="slam"){ this.burst(x,y,34,"#ff5a1f"); this.dust(x,y+46,14); this.shake=1.2; this.flash=0.5; this.hitstop(90); }
    else if(kind==="swipe"){ this.burst(x,y,10,"#8d7f74"); this.shake=0.2; }
    else if(kind==="reck"){ this.burst(x,y,46,"#ff5a1f"); this.burst(x,y,20,"#ffd9a0"); this.shake=1.5; this.flash=0.7; this.hitstop(120); this.slowmo(800); }
  }
};

function floatMsg(x,y,txt,good){
  const el=document.createElement("div"); el.className="floatmsg"; el.textContent=txt;
  el.style.left=x+"px"; el.style.top=y+"px"; if(good) el.style.color="#ffd9a0";
  $("#floats").appendChild(el); setTimeout(()=>el.remove(),1800);
}

/* ============ HUD & UI ============ */
function showScreen(id){
  $$(".screen").forEach(s=>s.classList.remove("on"));
  $("#"+id).classList.add("on"); G.screen=id;
  document.body.classList.toggle("induel", id==="scr-duel");
  try{ AE.music(id==="scr-title"); }catch(e){}
}
function resetArena(){ R.endFx=null; R.fs={}; R.sparks=[]; R.flash=0; R.shake=0; R.slowUntil=0; R.freezeUntil=0; }
function showConn(t,s){ $("#conn-t").innerHTML=t+'<span class="dots"></span>'; $("#conn-s").textContent=s||""; $("#conn").classList.add("on"); }
function hideConn(){ $("#conn").classList.remove("on"); }
function banner(t,s,pop=true){
  const b=$("#ban");
  b.innerHTML = (t?`<div class="t">${t}</div>`:"") + (s?`<div class="s">${s}</div>`:"");
  b.classList.remove("pop"); if(pop && (t||s)){ void b.offsetWidth; b.classList.add("pop"); }
}
let authMode=null, authIntent=null;
function openAuth(mode, intent){
  authMode=mode||"register"; authIntent=intent||null;
  $("#a-err").textContent="";
  $("#a-user").value=""; $("#a-pass").value="";
  $("#auth-title").textContent = authMode==="register"?"CARVE YOUR NAME":"RETURN, DUELIST";
  $("#auth-sub").textContent = authMode==="register"?"create an account. a username and password is all it takes.":"welcome back to the ember pit.";
  $("#a-go").textContent = authMode==="register"?"Enter":"Return";
  $("#a-alt").innerHTML = authMode==="register"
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
    saveTok(r.token); G.me=r.profile; updateWhoami(); refreshProfile();
    $("#auth").classList.remove("on");
    AE.ambient();
    toast(`The arena knows your name, ${r.profile.username}.`);
    if(authIntent==="lobby") openLobby();
    else if(authIntent==="queue"){ openLobby(); startQueue(); }
  }catch(e){ $("#a-err").textContent=e.message; }
};
$("#a-pass").addEventListener("keydown",e=>{ if(e.key==="Enter") $("#a-go").click(); });
$("#a-user").addEventListener("keydown",e=>{ if(e.key==="Enter") $("#a-pass").focus(); });
function myDeck(){ return (G.col && Array.isArray(G.col.deck) && G.col.deck.length>=DECK_MIN) ? G.col.deck.slice() : STARTER.slice(); }
function updateWhoami(){
  const w=$("#whoami");
  if(G.me){ w.classList.add("on"); $("#pip").textContent=G.me.username[0].toUpperCase();
    $("#who").innerHTML=`<b>${G.me.username}</b> · ${G.me.elo} ${tierOf(G.me.elo).toLowerCase()}${G.col?` · ◆${G.col.ember}`:""}`; }
  else { w.classList.remove("on"); }
}

/* ============ streaks & titles ============ */
function bumpStreak(won){
  if(!G.me) return;
  const k="dl_streak_"+G.me.username;
  let s=+(localStorage.getItem(k)||0);
  s = won? s+1 : 0;
  localStorage.setItem(k,s); G.streak=s;
}
function streakTitle(){
  const s=G.streak||0;
  return s>=7?"UNBROKEN":s>=5?"BLAZING":s>=3?"ON FIRE":s>=2?"WARMING":"";
}
function loadStreak(){ if(G.me){ G.streak=+(localStorage.getItem("dl_streak_"+G.me.username)||0); } }

/* ============ lobby & matchmaking ============ */
let queuePoll=null, challengePoll=null, myChallenge=null;
function openLobby(){
  showScreen("scr-lobby");
  loadStreak();
  const stTitle = streakTitle();
  $("#lobby-stats").innerHTML = G.me
    ? `<span><b>${G.me.wins}</b> won</span><span><b>${G.me.losses}</b> lost</span><span><b>${G.me.elo}</b> ${tierOf(G.me.elo).toLowerCase()}</span>`+(stTitle?`<span class="streakchip">${G.streak} streak · ${stTitle}</span>`:"")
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
    const myS = C.mode==="bot" ? C.botMe : C.me, opS = C.mode==="bot" ? C.botOpp : C.opp;
  $("#matchstats").innerHTML =
    `<span><b>${Math.max(0,C.round-1)}</b> rounds</span>`+
    `<span><b>${Math.max(0,Math.round(myS.hp))}</b> hp left</span>`+
    `<span><b>${opS.wins}</b> rounds they took</span>`;
  if(G.awardDelta){ $("#matchstats").innerHTML += `<span><b>+${G.awardDelta}</b> ◆ earned</span>`; G.awardDelta=0; }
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
  try{ const r=await API.call("/api/me",undefined,"GET"); if(r.signedIn){
    G.me=r.profile; G.col=r.col||{ember:0,cards:{},deck:STARTER.slice()}; updateWhoami();
    if(typeof renderShop==="function") renderShop();
    if(typeof renderDeckEditor==="function") renderDeckEditor();
  } }catch(e){}
}
$("#btn-rematch").onclick = ()=>{
  if(G.mode==="bot"){ if(C.botId) startBot(C.botId, C.botDiff); else startBot("warden",1); return; }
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
const HINTS = Object.values(CARDS).map(c=>`<b>${c.n}</b> (${c.c} energy, ${c.r}): ${c.d}`).join("<br>");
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
function applyHints(){ const h=localStorage.getItem("dl_hints")??"1"; document.body.classList.toggle("nohints", h!=="1"); }
function reEmber(){
  const q=localStorage.getItem("dl_q")||"med";
  const n=q==="low"?22:q==="high"?90:48;
  while(R.embers.length>n) R.embers.pop();
  while(R.embers.length<n) R.embers.push({x:Math.random(),y:Math.random(),s:rnd(.4,1.6),v:rnd(.2,1),w:Math.random()*6.28});
}

/* ============ wiring ============ */
$("#m-duel").onclick=()=>{ AE.S.ui(); if(requireAuth("lobby")) openLobby(); };
$("#m-practice").onclick=()=>openBots();
$("#m-patch").onclick=()=>{ AE.S.ui(); showScreen("scr-patch"); };
$("#m-ladder").onclick=()=>{ AE.S.ui(); openLadder(); };
$("#m-settings").onclick=()=>{ AE.S.ui(); showScreen("scr-settings"); };
$("#btn-lobby-back").onclick=()=>{ stopPolls(); myChallenge=null; showScreen("scr-title"); };
$("#btn-ladder-back").onclick=()=>showScreen("scr-title");
$("#btn-settings-back").onclick=()=>showScreen("scr-title");
$("#btn-bots-back").onclick=()=>showScreen("scr-title");
$("#btn-patch-back").onclick=()=>showScreen("scr-title");
$("#btn-end-lobby").onclick=()=>{ NET.reset(); clearInterval(G.pollIv); G.opp=null; G.match=null; G.duel=null; showScreen("scr-title"); };
$("#whoami").onclick=()=>{ if(G.me) signOut(); else openAuth("register"); };
addEventListener("keydown",e=>{
  if(G.screen!=="scr-duel" || G.phase!=="lock") return;
  if(e.key===" "||e.key==="Enter"){ e.preventDefault(); lockIn(); return; }
  const n=parseInt(e.key); if(n>=1&&n<=5){ const el=$$("#hand .card")[n-1]; if(el && !el.classList.contains("cant")) el.click(); }
});
/* ============ boot ============ */
(async function boot(){
  R.init(); initSettings(); initDuel3();
  addEventListener("pointerdown",()=>{ AE.ensure(); AE.ambient(); AE.music(G.screen==="scr-title"); },{once:true});
  if(G.token){
    try{ const r=await API.call("/api/me",undefined,"GET");
      if(r.signedIn){ G.me=r.profile; G.col=r.col||{ember:0,cards:{},deck:STARTER.slice()}; updateWhoami(); }
      else { saveTok(null); }
    }catch(e){}
  }
})();

/*__SHOP__*/
