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
  THRUST:{g:"\u27B3", bg:"linear-gradient(160deg,#3a2408,#120a06)"},
  CLEAVE:{g:"\u271C", bg:"linear-gradient(160deg,#421a08,#140a06)"},
  FOCUS:{g:"\u25CE", bg:"linear-gradient(160deg,#33281a,#100c08)"},
  EMBER_RUSH:{g:"\u2726", bg:"linear-gradient(160deg,#3a2c12,#130d06)"},
  SURGE:{g:"\u21E7", bg:"linear-gradient(160deg,#33281a,#100c08)"},
  SECOND_WIND:{g:"\u271A", bg:"linear-gradient(160deg,#123148,#070d14)"},
  WEIGHT_OF_STEEL:{g:"\u27A4", bg:"linear-gradient(160deg,#12314a,#070e14)"},
  REND:{g:"\u2749", bg:"linear-gradient(160deg,#123148,#070d14)"},
  IGNITE:{g:"\u2737", bg:"linear-gradient(160deg,#451205,#160606)"},
  STAGGER:{g:"\u292B", bg:"linear-gradient(160deg,#12314a,#070e14)"},
  EMBER_WARD:{g:"\u25C8", bg:"linear-gradient(160deg,#14304a,#070d14)"},
  THORN_MAIL:{g:"\u2748", bg:"linear-gradient(160deg,#153a1c,#071409)"},
  SUNDER:{g:"\u2301", bg:"linear-gradient(160deg,#2a1245,#0d0616)"},
  CHAIN_SLASH:{g:"\u221E", bg:"linear-gradient(160deg,#2a1245,#0d0616)"},
  COUNTER_STANCE:{g:"\u21C4", bg:"linear-gradient(160deg,#2a1245,#0d0616)"},
  VOID_STEP:{g:"\u25CC", bg:"linear-gradient(160deg,#22123a,#0b0616)"},
  OVERWHELM:{g:"\u2261", bg:"linear-gradient(160deg,#2a1245,#0d0616)"},
  BLOOD_PACT:{g:"\u2719", bg:"linear-gradient(160deg,#4a2605,#160c06)"},
  EXECUTIONER:{g:"\u2715", bg:"linear-gradient(160deg,#4a1a05,#160906)"},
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
  const n = hand.length, mid = (n-1)/2;
  hand.forEach((id,i)=>{
    const el = cardEl(id);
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
    if(S2.bleedLeft>0) h += `<i class="fl bleed" title="bleeding">bleed ${S2.bleedLeft}</i>`;
    if(S2.burnLeft>0) h += `<i class="fl burn" title="burning">burn ${S2.burnLeft}</i>`;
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
  $("#rt").classList.toggle("low", C.phase==="lock" && t<=10);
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
  return C.round===1 ? "BUILD YOUR PLAY \u00B7 READ YOUR RIVAL" : "90 SECONDS. BUILD YOUR PLAY.";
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
  for(const cid of new Set(S.hand)){ const c=CARDS[cid]; if(c && c.t==="stance" && canAfford(cid) && c.c>bc){ bc=c.c; best=cid; } }
  if(!best){ for(const cid of new Set(S.hand)){ const c=CARDS[cid]; if(c && c.t==="stance"){ best=cid; break; } } }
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
  const theirs = cardEl(plays.opp.main, true); slotOpp.appendChild(theirs);
  for(const s of (plays.opp.sups||[])) slotOpp.appendChild(cardEl(s,true));
  slotMe.classList.add("on"); slotOpp.classList.add("on");
  const cv=$("#cv"), W=cv.clientWidth, y=cv.clientHeight*0.74-55;
  const windMap = {STRIKE:"whoosh", LUNGE:"swipe", DASH:"dashstep", BREAK:"slam", THRUST:"swipe", CLEAVE:"whoosh", FEINT:"dashstep"};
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
        const map = {STRIKE:"hit", LUNGE:"hitH", BREAK:"slam", THRUST:"hitH", CLEAVE:"slam"};
        const ws = x.side===1?a1:a2;
        (AE.S[map[ws]]||AE.S.hit)();
        R.hitFx(x.v>=24?"slam":"hit", W/2, y);
        floatMsg(W/2+(sideMe?-60:60), y-40, "-"+x.v, sideMe);
        if(x.v>=20) R.hitstop(90);
        R.shake = Math.min(1.6, x.v/22);
      }
    }); t+=240; }
    else if(x.t==="ptick"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "-6 poison", x.side===myIdx()); AE.S.hit(); }); t+=180; }
    else if(x.t==="bltick"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "-4 bleed", x.side===myIdx()); AE.S.hit(); }); t+=180; }
    else if(x.t==="brtick"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "-4 burn", x.side===myIdx()); AE.S.hit(); }); t+=180; }
    else if(x.t==="ward"){ seq.push(()=>{ banner("WARDED", "the ember ward swallows it"); }); t+=240; }
    else if(x.t==="thorns"){ seq.push(()=>{ floatMsg(W/2+(x.by===myIdx()?60:-60), y-40, "THORNS -"+x.v, x.by===myIdx()); AE.S.hit(); R.hitFx("hit", W/2, y); }); t+=240; }
    else if(x.t==="bloodpact"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, "BLOOD PACT -10", x.side===myIdx()); AE.S.slam(); }); t+=220; }
    else if(x.t==="exec"){ seq.push(()=>{ banner("EXECUTED", "the blade falls twice as hard"); }); t+=260; }
    else if(x.t==="chain"){ seq.push(()=>{ floatMsg(W/2+(x.by===myIdx()?-60:60), y-40, "CHAIN -"+x.v, x.by===myIdx()); AE.S.hit(); R.hitFx("hit", W/2, y); }); t+=240; }
    else if(x.t==="bleed"||x.t==="burn"){ seq.push(()=>{ floatMsg(W/2+(x.side===myIdx()?-60:60), y-70, x.t.toUpperCase()+" SET", x.side===myIdx()); }); t+=180; }
    else if(x.t==="rip"){ seq.push(()=>{ floatMsg(W/2+(x.by===myIdx()?60:-60), y-40, "RIPOSTE -"+x.v, x.by===myIdx()); AE.S.slam(); R.hitFx("hit", W/2, y); }); t+=260; }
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
  const sups = botSups(B, main, en, uniq, rng, smart);
  return {main, sups};
}
function botSups(B, main, en, uniq, rng, smart){
  const sups=[]; const opp = C.botMe;
  const has = x=>uniq.includes(x);
  const atk = !!ATK[main];
  const cand=[];
  if(atk){
    if(has("SHARPEN")) cand.push(["SHARPEN",2.2]);
    if(has("WEIGHT_OF_STEEL")) cand.push(["WEIGHT_OF_STEEL",1.8]);
    if(has("EXECUTIONER") && opp.hp<=35) cand.push(["EXECUTIONER",3]);
    if(has("CHAIN_SLASH")) cand.push(["CHAIN_SLASH",1.6]);
    if(has("TWIN_FANG")) cand.push(["TWIN_FANG",1.5]);
    if(has("REND")) cand.push(["REND",1.5]);
    if(has("POISONED_BLADE")) cand.push(["POISONED_BLADE",1.4]);
    if(has("SECOND_SLICE")) cand.push(["SECOND_SLICE",1.3]);
    if(has("IGNITE")) cand.push(["IGNITE",1.2]);
    if(has("OVERWHELM") && B.m>=2) cand.push(["OVERWHELM",1.2+B.m*0.2]);
    if(has("VAMPIRIC") && B.hp<75) cand.push(["VAMPIRIC",1.2]);
  }
  if(B.hp<55 && has("SECOND_WIND")) cand.push(["SECOND_WIND",2.4]);
  if(B.hp<70 && has("RIPOSTE")) cand.push(["RIPOSTE",1.3]);
  if(B.hp<70 && has("COUNTER_STANCE")) cand.push(["COUNTER_STANCE",1.3]);
  if(B.hp<45 && has("VOID_STEP")) cand.push(["VOID_STEP",1.6]);
  if(B.hp<45 && has("BULWARK")) cand.push(["BULWARK",1.4]);
  if(B.hp<60 && has("THORN_MAIL")) cand.push(["THORN_MAIL",1.2]);
  if(has("EMBER_WARD") && (opp.poisonLeft||opp.bleedLeft||opp.burnLeft)) cand.push(["EMBER_WARD",2]);
  else if(has("EMBER_WARD")) cand.push(["EMBER_WARD",0.8]);
  if(has("EMBER_RUSH")) cand.push(["EMBER_RUSH",1.4]);
  if(has("FOCUS")) cand.push(["FOCUS",1.2]);
  if(has("RECK_SEAL") && B.m>=3) cand.push(["RECK_SEAL",1.5]);
  if(has("ADRENALINE")) cand.push(["ADRENALINE",1.0]);
  if(has("SURGE")) cand.push(["SURGE",0.9]);
  if(has("BLOOD_PACT") && B.hp>40) cand.push(["BLOOD_PACT",1.1]);
  if(has("SIPHON")) cand.push(["SIPHON",0.8]);
  if(has("READ")) cand.push(["READ",0.7]);
  cand.sort((a,b)=>b[1]-a[1]);
  let cost = CARDS[main].c;
  for(const [cid,wgt] of cand){
    if(sups.length>=2) break;
    if(rng()>Math.min(1,wgt*smart)) continue;
    if(cost+CARDS[cid].c<=en){ sups.push(cid); cost+=CARDS[cid].c; }
  }
  return sups;
}
/* ---------- live (worker-authoritative) ---------- */
async function startOnlineMatch(matchId, side, seed){
  G.match = {id:matchId, side, seed};
  C.mode="live"; C.mid=matchId; C.mySide = side==="p1"?"s1":"s2";
  showScreen("scr-duel");
  resetArena();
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
    poisonLeft:v.me.poisonLeft, bleedLeft:v.me.bleedLeft||0, burnLeft:v.me.burnLeft||0, warded:!!v.me.warded, adrenaline:v.me.adrenaline, phoenix:v.me.phoenix,
    deck:v.me.deckLeft?new Array(v.me.deckLeft).fill("_"):[], disc:new Array(v.me.discLeft).fill("_")};
  C.opp = {hp:v.opp.hp, m:v.opp.m, wins:v.opp.wins, poisonLeft:v.opp.poisonLeft, bleedLeft:v.opp.bleedLeft||0, burnLeft:v.opp.burnLeft||0, handCount:v.opp.handCount};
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
  if(C.phase==="lock" && !C.myLocked && v.deadline && v.deadline!==C.deadline){
    C.deadline = v.deadline; startTimer();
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
  if(C.mode==="bot"){ AE.S[iWon?"win":"lose"](); return; }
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
  C.lastMains=[]; C.awardDone=false;
  C.botMe = freshSide(1, myDeck(), Math.random);
  C.botOpp = freshSide(2, myDeck(), Math.random);
  showScreen("scr-duel"); resetArena(); resetDuelHud(); beginDuel();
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
