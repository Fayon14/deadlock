/* ===== DEADLOCK v4 card engine (shared: worker authoritative, client mirrors for bots/animation) ===== */
const CARDS = {
  /* --- stances: the rock-paper-scissors web --- */
  STRIKE:{n:"STRIKE",r:"common",c:1,t:"stance",dmg:16,d:"16 damage. Beats Feint and Break."},
  LUNGE:{n:"LUNGE",r:"common",c:3,t:"stance",dmg:26,d:"26 damage. Beats Strike, Guard and Break."},
  GUARD:{n:"GUARD",r:"common",c:1,t:"stance",chip:4,d:"Beats Strike, Dash and Thrust. Chips the attacker 4."},
  FEINT:{n:"FEINT",r:"common",c:1,t:"stance",dmg:8,d:"Beats Guard, Lunge and Cleave. Deals 8."},
  DASH:{n:"DASH",r:"common",c:1,t:"stance",d:"Beats Strike, Lunge and Feint. Wins +1 momentum."},
  BREAK:{n:"BREAK",r:"common",c:4,t:"stance",dmg:22,d:"22 damage, pierces Guard. Beats Dash, Feint and Guard."},
  THRUST:{n:"THRUST",r:"common",c:2,t:"stance",dmg:19,d:"19 damage. Beats Guard, Dash and Cleave."},
  CLEAVE:{n:"CLEAVE",r:"common",c:2,t:"stance",dmg:20,d:"20 damage. Beats Break, Thrust and Strike."},
  MIRROR:{n:"MIRROR",r:"epic",c:3,t:"stance",fx:"mirror",d:"Copy their main stance at reveal."},
  BLADE_STORM:{n:"BLADE STORM",r:"legendary",c:4,t:"stance",fx:"storm",dmg:1,d:"Damage = 8 x your momentum. Storms through Guard."},
  /* --- supports --- */
  SHARPEN:{n:"SHARPEN",r:"common",c:1,t:"support",fx:"sharpen",d:"+6 damage on your main attack."},
  FOCUS:{n:"FOCUS",r:"common",c:1,t:"support",fx:"focus",d:"+1 momentum."},
  EMBER_RUSH:{n:"EMBER RUSH",r:"common",c:1,t:"support",fx:"rush",d:"+2 momentum."},
  SURGE:{n:"SURGE",r:"common",c:1,t:"support",fx:"surge",d:"Your play costs 1 less this round."},
  SECOND_SLICE:{n:"SECOND SLICE",r:"rare",c:2,t:"support",fx:"slice",d:"Your attack hits twice at 60% each."},
  RIPOSTE:{n:"RIPOSTE",r:"rare",c:2,t:"support",fx:"riposte",d:"If your main loses to an attack, strike back for 18."},
  BULWARK:{n:"BULWARK",r:"rare",c:2,t:"support",fx:"bulwark",d:"Guard absorbs all damage this round."},
  POISONED_BLADE:{n:"POISONED BLADE",r:"rare",c:2,t:"support",fx:"poison",d:"Your attack leaves poison: 6 damage per round, 3 rounds."},
  ADRENALINE:{n:"ADRENALINE",r:"rare",c:2,t:"support",fx:"adrenaline",d:"+2 energy next round."},
  SLIPSTREAM:{n:"SLIPSTREAM",r:"rare",c:1,t:"support",fx:"slipstream",d:"If you Dash and win, +2 more momentum."},
  SECOND_WIND:{n:"SECOND WIND",r:"rare",c:2,t:"support",fx:"wind",d:"Restore 14 HP now."},
  WEIGHT_OF_STEEL:{n:"WEIGHT OF STEEL",r:"rare",c:2,t:"support",fx:"steel",d:"Your attacks deal +3 damage."},
  REND:{n:"REND",r:"rare",c:2,t:"support",fx:"rend",d:"Your attack leaves bleed: 4 damage per round, 3 rounds."},
  IGNITE:{n:"IGNITE",r:"rare",c:2,t:"support",fx:"ignite",d:"Your attack leaves burn: 4 damage per round, 2 rounds."},
  STAGGER:{n:"STAGGER",r:"rare",c:2,t:"support",fx:"stagger",d:"When you win the exchange, they lose 2 extra momentum."},
  EMBER_WARD:{n:"EMBER WARD",r:"rare",c:2,t:"support",fx:"ward",d:"Ward: the next poison, bleed or burn aimed at you is blocked."},
  THORN_MAIL:{n:"THORN MAIL",r:"rare",c:2,t:"support",fx:"thorns",d:"When an attack damages you, 5 damage strikes back."},
  TWIN_FANG:{n:"TWIN FANG",r:"epic",c:3,t:"support",fx:"twin",d:"Your attack becomes two 16-damage strikes."},
  VAMPIRIC:{n:"VAMPIRIC",r:"epic",c:3,t:"support",fx:"vamp",d:"Heal half the damage you deal this round."},
  READ:{n:"READ",r:"epic",c:2,t:"support",fx:"read",d:"Peek at a random card in their hand."},
  SIPHON:{n:"SIPHON",r:"epic",c:2,t:"support",fx:"siphon",d:"Steal 2 momentum."},
  SUNDER:{n:"SUNDER",r:"epic",c:2,t:"support",fx:"sunder",d:"Your attacks strike through Guard: it blocks only 40%."},
  CHAIN_SLASH:{n:"CHAIN SLASH",r:"epic",c:3,t:"support",fx:"chain",d:"Your attack lands a linked strike for 12."},
  COUNTER_STANCE:{n:"COUNTER STANCE",r:"epic",c:3,t:"support",fx:"counter",d:"Whenever you lose the exchange, strike back for 12."},
  VOID_STEP:{n:"VOID STEP",r:"epic",c:3,t:"support",fx:"void",d:"If you lose the exchange, you take no damage this round."},
  OVERWHELM:{n:"OVERWHELM",r:"epic",c:3,t:"support",fx:"owh",d:"Your attack gains +2 damage per momentum you hold."},
  BLOOD_PACT:{n:"BLOOD PACT",r:"legendary",c:3,t:"support",fx:"blood",d:"Pay 10 HP: your play costs 3 less this round."},
  EXECUTIONER:{n:"EXECUTIONER",r:"legendary",c:4,t:"support",fx:"exec",d:"If their HP is 35 or below, your main attack deals double."},
  PHOENIX:{n:"PHOENIX",r:"legendary",c:5,t:"support",fx:"phoenix",d:"Revive once at 25 HP when KO'd."},
  RECK_SEAL:{n:"RECKONING SEAL",r:"legendary",c:3,t:"support",fx:"reckseal",d:"Start next round at full momentum."},
  PARRY:{n:"PARRY",r:"rare",c:2,t:"stance",d:"Beats Lunge, Break and Blade Storm. On a win, they take 5 back."},
  DOUBLE_EDGE:{n:"DOUBLE EDGE",r:"common",c:1,t:"support",fx:"dedge",d:"+4 damage on your attack. You take 3."},
  SECOND_BREATH:{n:"SECOND BREATH",r:"common",c:1,t:"support",fx:"sbreath",d:"Took damage this round? Heal 8 after the exchange."},
  WARCRY:{n:"WARCRY",r:"rare",c:2,t:"support",fx:"warcry",d:"Gain 1 momentum the moment you play it."},
  TEMPO:{n:"TEMPO",r:"rare",c:1,t:"support",fx:"tempo",d:"Draw 2 extra cards this round."},
  SMOKE_BOMB:{n:"SMOKE BOMB",r:"rare",c:2,t:"support",fx:"smoke",d:"Their supports do nothing this round."},
  GLASS_CANNON:{n:"GLASS CANNON",r:"epic",c:2,t:"support",fx:"glass",d:"Your attack deals +10. You take 5."},
  FRENZY:{n:"FRENZY",r:"epic",c:3,t:"support",fx:"frenzy",d:"Won last round? Your attack deals +8."},
  LAST_LAUGH:{n:"LAST LAUGH",r:"epic",c:2,t:"support",fx:"laugh",d:"At 30 HP or less, attacks deal +12."},
};
const STANCE_IDS = ["STRIKE","LUNGE","GUARD","FEINT","DASH","BREAK","THRUST","CLEAVE","MIRROR","BLADE_STORM"];
const BEATS3 = {STRIKE:["FEINT","BREAK"], LUNGE:["STRIKE","GUARD","BREAK"], GUARD:["STRIKE","DASH","THRUST","PARRY"],
  FEINT:["GUARD","LUNGE","CLEAVE"], DASH:["STRIKE","LUNGE","FEINT","PARRY"], BREAK:["DASH","FEINT","GUARD"],
  THRUST:["GUARD","DASH","CLEAVE"], CLEAVE:["BREAK","THRUST","STRIKE","PARRY"], MIRROR:[], BLADE_STORM:["GUARD"], PARRY:["LUNGE","BREAK","BLADE_STORM"]};
const ATK = {STRIKE:16, LUNGE:26, BREAK:22, FEINT:8, THRUST:19, CLEAVE:20, BLADE_STORM:1, PARRY:0};
const STARTER = ["STRIKE","STRIKE","LUNGE","GUARD","GUARD","FEINT","FEINT","DASH","DASH","BREAK","SHARPEN","SHARPEN"];
const HAND_SIZE = 5, ENERGY = 4, DECK_MIN = 12, RECK_AT = 6, LOCK_MS = 90000, PICK_WINDOW = 10000;
const RARITY_COLOR = {common:"#a8b0b8", rare:"#4fa3ff", epic:"#b26bff", legendary:"#ffb347"};
function cardBeats(a,b){ return !!(BEATS3[a]&&BEATS3[a].includes(b)); }
function playCost(p){
  let c = CARDS[p.main].c + (p.sups||[]).reduce((s,x)=>s+CARDS[x].c,0);
  if((p.sups||[]).includes("SURGE")) c-=1;
  if((p.sups||[]).includes("BLOOD_PACT")) c-=3;
  return Math.max(0,c);
}
function shuffleArr(a,rng){ const r=a.slice(); for(let i=r.length-1;i>0;i--){ const j=Math.floor((rng?rng:Math.random)()*(i+1)); [r[i],r[j]]=[r[j],r[i]]; } return r; }
function freshSide(id, deckArr, rng){
  const S = {id, hp:100, energy:ENERGY, deck:shuffleArr(deckArr||STARTER.slice(),rng), hand:[], disc:[],
    m:0, streak:0, poisonLeft:0, bleedLeft:0, burnLeft:0, warded:false, adrenaline:0, phoenix:false, wins:0, lastMain:null, dead:false};
  drawUp(S,rng); return S;
}
function drawUp(S,rng){
  while(S.hand.length<HAND_SIZE){
    if(!S.deck.length){ S.deck = shuffleArr(S.disc.splice(0),rng); }
    if(!S.deck.length) break;
    S.hand.push(S.deck.pop());
  }
}
function effMain(myMain, oppMain){ return myMain==="MIRROR" ? (oppMain==="MIRROR"?"MIRROR":oppMain) : myMain; }
function beatLabel(a,b,w){
  if(w==="draw") return a===b ? "MUTUAL "+a : "deadlock";
  const win = w===1?a:b, lose = w===1?b:a;
  return win+" beats "+lose;
}
/* resolveRound: mutates s1,s2; returns {ev, w, ko} */
function resolveRound(s1, s2, p1, p2, rng){
  const ev=[]; const e=o=>ev.push(o);
  e({t:"reveal", a:{main:p1.main,sups:p1.sups||[]}, b:{main:p2.main,sups:p2.sups||[]}});
  const sides = [[s1,1],[s2,2]];
  const sups1 = p1.sups||[], sups2 = p2.sups||[];
  const smoked1 = sups2.includes("SMOKE_BOMB"), smoked2 = sups1.includes("SMOKE_BOMB");
  const sups1e = smoked1 ? [] : sups1, sups2e = smoked2 ? [] : sups2;
  const has = (idx,card)=> (idx===1?sups1e:sups2e).includes(card);
  const S = idx => idx===1?s1:s2;
  const e1 = effMain(p1.main, p2.main), e2 = effMain(p2.main, p1.main);
  const mm = e1==="MIRROR";
  let w = "draw";
  if(!mm){ if(cardBeats(e1,e2)) w=1; else if(cardBeats(e2,e1)) w=2; }
  /* 1. blood pact: pay HP up front */
  for(const [Sx,idx] of sides){
    if(has(idx,"BLOOD_PACT") && !Sx.dead){ Sx.hp = Math.max(1, Sx.hp-10); e({t:"bloodpact", side:idx}); }
  }
  /* 2. status ticks carried from earlier rounds */
  const tick = (Sx,idx,key,val,tag)=>{
    if(Sx[key]>0 && !Sx.dead){ Sx[key]--; Sx.hp-=val; e({t:tag, side:idx, v:val}); deathCheck(Sx,idx); }
  };
  for(const [Sx,idx] of sides){ tick(Sx,idx,"poisonLeft",6,"ptick"); }
  for(const [Sx,idx] of sides){ tick(Sx,idx,"bleedLeft",4,"bltick"); }
  for(const [Sx,idx] of sides){ tick(Sx,idx,"burnLeft",4,"brtick"); }
  if(s1.dead||s2.dead) return done();
  if(has(1,"MIRROR")) e({t:"mirror", side:1});
  if(has(2,"MIRROR")) e({t:"mirror", side:2});
  if(smoked1) e({t:"smoke", side:1});
  if(smoked2) e({t:"smoke", side:2});
  e({t:"beat", w, label: beatLabel(e1,e2,w)});
  /* 3. second wind heals after the reveal */
  for(const [Sx,idx] of sides){
    if(has(idx,"SECOND_WIND") && !Sx.dead && Sx.hp<100){
      const heal = Math.min(14, 100-Sx.hp); Sx.hp+=heal; e({t:"heal", side:idx, v:heal});
    }
  }
  /* tempo: draw 2 extra cards (hand may exceed HAND_SIZE, capped) */
  for(const [Sx,idx] of sides){
    if(has(idx,"TEMPO") && !Sx.dead){
      for(let k=0;k<2 && Sx.hand.length<8;k++){
        if(!Sx.deck.length){ Sx.deck = shuffleArr(Sx.disc.splice(0),rng); }
        if(!Sx.deck.length) break;
        Sx.hand.push(Sx.deck.pop());
      }
      e({t:"tempo", side:idx});
    }
  }
  const reck1 = s1.m>=RECK_AT, reck2 = s2.m>=RECK_AT;
  if(reck1) e({t:"reck", side:1});
  if(reck2) e({t:"reck", side:2});
  const dealt = {1:0, 2:0}, tookAtk = {1:0, 2:0};
  function taken(tidx, amount, isAtk, fromIdx){
    if(tidx===1 ? w===2 : w===1){ if(has(tidx,"VOID_STEP")) return 0; }
    const EM = tidx===1?e1:e2;
    if(EM==="GUARD" && has(tidx,"BULWARK")) return 0;
    if(EM==="GUARD" && isAtk && has(fromIdx,"SUNDER")) return Math.ceil(amount*0.6);
    return amount;
  }
  function attackFrom(widx){
    const Sx=S(widx), EM = widx===1?e1:e2;
    let hits=[];
    if(EM==="GUARD") hits=[{v:4,chip:true}];
    else if(EM==="DASH") hits=[];
    else if(EM==="FEINT") hits=[{v:8}];
    else if(EM==="BLADE_STORM") hits=[{v:8*Sx.m}];
    else {
      const base = ATK[EM]||0;
      if(has(widx,"TWIN_FANG")) hits=[{v:16},{v:16}];
      else if(has(widx,"SECOND_SLICE")) hits=[{v:Math.round(base*0.6)},{v:Math.round(base*0.6)}];
      else hits=[{v:base}];
      if(hits.length){
        let bonus = 0;
        if(has(widx,"SHARPEN")) bonus+=6;
        if(has(widx,"WEIGHT_OF_STEEL")) bonus+=3;
        if(has(widx,"OVERWHELM")) bonus+=2*Sx.m;
        if(has(widx,"DOUBLE_EDGE")) bonus+=4;
        if(has(widx,"GLASS_CANNON")) bonus+=10;
        if(has(widx,"FRENZY") && (Sx.streak||0)>=1) bonus+=8;
        if(has(widx,"LAST_LAUGH") && Sx.hp<=30) bonus+=12;
        if(has(widx,"EXECUTIONER") && S(3-widx).hp<=35) { bonus=0; hits=[{v:hits[0].v*2}]; e({t:"exec", side:widx}); }
        hits[0].v+=bonus;
      }
    }
    const mult = (widx===1?reck1:reck2)?2:1;
    if(mult>1) hits = hits.map(h=>({v:h.v*mult, chip:h.chip}));
    return hits;
  }
  function applyDmg(tidx, hits, fromIdx){
    for(const h of hits){
      const amt = taken(tidx, h.v, !h.chip && (ATK[fromIdx===1?e1:e2]||0)>0, fromIdx);
      if(amt<=0) continue;
      const Sx=S(tidx);
      Sx.hp -= amt; dealt[fromIdx]+=amt;
      if(!h.chip && (ATK[fromIdx===1?e1:e2]||0)>0) tookAtk[tidx]+=amt;
      e({t:"hit", side:tidx, v:amt, chip:!!h.chip});
      deathCheck(Sx,tidx);
      if(Sx.dead) return;
    }
  }
  if(w===1) applyDmg(2, attackFrom(1), 1);
  else if(w===2) applyDmg(1, attackFrom(2), 2);
  else { applyDmg(1,[{v:5}],2); applyDmg(2,[{v:5}],1); }
  if(s1.dead||s2.dead) return done();
  /* 3b. self-cost supports and parry reflect */
  if(w!=="draw"){
    const widx = w, Sx = S(widx);
    if(!Sx.dead){
      const selfV = (has(widx,"GLASS_CANNON")?5:0) + (has(widx,"DOUBLE_EDGE")?3:0);
      if(selfV){ Sx.hp = Math.max(0, Sx.hp-selfV); e({t:"selfhit", side:widx, v:selfV}); deathCheck(Sx,widx); }
    }
    if(!Sx.dead && (widx===1?e1:e2)==="PARRY" && !S(3-widx).dead){
      e({t:"parry", side:widx}); applyDmg(3-widx,[{v:5}],widx);
    }
  }
  if(s1.dead||s2.dead) return done();
  /* 3c. second breath */
  for(const idx of [1,2]){
    if(has(idx,"SECOND_BREATH") && tookAtk[idx]>0 && !S(idx).dead && S(idx).hp<100){
      const heal = Math.min(8, 100-S(idx).hp); S(idx).hp+=heal; e({t:"heal", side:idx, v:heal});
    }
  }
  if(s1.dead||s2.dead) return done();
  /* 4. chain slash: linked strike after a landed attack */
  for(const idx of [1,2]){
    if(dealt[idx]>0 && has(idx,"CHAIN_SLASH") && !S(3-idx).dead && (ATK[idx===1?e1:e2]||0)>0){
      e({t:"chain", by:idx}); applyDmg(3-idx,[{v:12}],idx);
      if(s1.dead||s2.dead) return done();
    }
  }
  /* 5. thorn mail strikes back once per side */
  for(const idx of [1,2]){
    if(tookAtk[idx]>0 && has(idx,"THORN_MAIL") && !S(3-idx).dead && !S(idx).dead){
      e({t:"thorns", by:idx}); applyDmg(3-idx,[{v:5}],idx);
      if(s1.dead||s2.dead) return done();
    }
  }
  /* 6. riposte / counter stance */
  if(w!== "draw"){
    const lidx = w===1?2:1, widx = w;
    const loseEff = w===1?e2:e1;
    if(has(lidx,"RIPOSTE") && (ATK[loseEff]||0)>0 && !s1.dead && !s2.dead){
      e({t:"rip", by:lidx, v:18}); applyDmg(widx,[{v:18}],lidx);
    } else if(has(lidx,"COUNTER_STANCE") && !s1.dead && !s2.dead){
      e({t:"rip", by:lidx, v:12}); applyDmg(widx,[{v:12}],lidx);
    }
  }
  if(s1.dead||s2.dead) return done();
  /* 7. vampiric heal */
  for(const idx of [1,2]){
    if(dealt[idx]>0 && has(idx,"VAMPIRIC")){
      const Sx=S(idx), heal=Math.floor(dealt[idx]/2);
      Sx.hp = Math.min(100, Sx.hp+heal); e({t:"heal", side:idx, v:heal});
    }
  }
  /* 8. status application (ward blocks the first one) */
  function applyStatus(tidx, kind, rounds){
    const Sx = S(tidx);
    if(Sx.dead) return;
    if(Sx.warded){ Sx.warded=false; e({t:"ward", side:tidx}); return; }
    Sx[kind]=rounds; e({t:kind==="poisonLeft"?"poison":(kind==="bleedLeft"?"bleed":"burn"), side:tidx});
  }
  for(const idx of [1,2]) if(has(idx,"EMBER_WARD")) S(idx).warded = true;
  for(const idx of [1,2]){
    if(w!=="draw" && dealt[idx]>0 && (ATK[idx===1?e1:e2]||0)>0){
      if(has(idx,"POISONED_BLADE")) applyStatus(3-idx,"poisonLeft",3);
      if(has(idx,"REND")) applyStatus(3-idx,"bleedLeft",3);
      if(has(idx,"IGNITE")) applyStatus(3-idx,"burnLeft",2);
    }
  }
  /* 9. momentum */
  const loseEff2 = w===1?e2:(w===2?e1:null);
  const gain = w!=="draw" && (ATK[loseEff2]||0)>0 ? 3 : 2;
  if(w===1 || w===2){
    const wI=w, lI=3-w;
    const Sw=S(wI), Sl=S(lI), ew=wI===1?e1:e2;
    Sw.m = Math.min(RECK_AT, Sw.m+gain); Sl.m = Math.max(0, Sl.m-2); Sw.wins++;
    if(ew==="DASH"){ Sw.m = Math.min(RECK_AT, Sw.m+1); e({t:"mom", side:wI}); }
    if(has(wI,"STAGGER")){ Sl.m = Math.max(0, Sl.m-2); e({t:"stag", side:wI}); }
    if(has(wI,"FOCUS")){ Sw.m = Math.min(RECK_AT, Sw.m+1); }
    if(has(wI,"EMBER_RUSH")){ Sw.m = Math.min(RECK_AT, Sw.m+2); }
    if(has(wI,"WARCRY")){ Sw.m = Math.min(RECK_AT, Sw.m+1); e({t:"warcry", side:wI}); }
    Sw.streak = (Sw.streak||0)+1; Sl.streak = 0;
    if(ew==="DASH"&&has(wI,"SLIPSTREAM")){ Sw.m = Math.min(RECK_AT, Sw.m+2); e({t:"mom", side:wI}); }
    if(has(wI,"SIPHON")){ const take=Math.min(2,Sl.m); Sl.m-=take; Sw.m=Math.min(RECK_AT,Sw.m+take); e({t:"siphon", side:wI}); }
    if(has(wI,"ADRENALINE")){ Sw.adrenaline+=2; e({t:"adr", side:wI}); }
    if(has(wI,"RECK_SEAL")){ Sw.m=RECK_AT; e({t:"seal", side:wI}); }
    if(has(wI,"READ")){ const k=Math.floor(rng()*Sl.hand.length); e({t:"read", viewer:wI, card:Sl.hand[k]||null}); }
    if(has(wI,"PHOENIX")){ Sw.phoenix=true; e({t:"phoenix", side:wI}); }
  } else {
    s1.m = Math.min(RECK_AT, s1.m+1); s2.m = Math.min(RECK_AT, s2.m+1);
  }
  e({t:"mom", side:1, v:s1.m}); e({t:"mom", side:2, v:s2.m});
  s1.lastMain = p1.main==="MIRROR"?"?":p1.main;
  s2.lastMain = p2.main==="MIRROR"?"?":p2.main;
  /* discard played, draw up, refresh energy */
  for(const [Sx,P] of [[s1,p1],[s2,p2]]){
    const played=[P.main,...(P.sups||[])];
    for(const cid of played){ const i=Sx.hand.indexOf(cid); if(i>=0){ Sx.hand.splice(i,1); Sx.disc.push(cid); } }
    drawUp(Sx, rng);
    Sx.energy = ENERGY + Sx.adrenaline; Sx.adrenaline = 0;
  }
  return done();
  function deathCheck(Sx, idx){
    if(Sx.hp>0 || Sx.dead) return;
    if(Sx.phoenix){ Sx.phoenix=false; Sx.hp=25; e({t:"revive", side:idx}); }
    else { Sx.dead=true; e({t:"ko", side:idx}); }
  }
  function done(){
    const ko = s1.dead?1:(s2.dead?2:null);
    return {ev, w, ko, e1: mm?null:e1, e2: mm?null:e2};
  }
}

/* ===== v3.1 forge: card packs ===== */
const PACKS = {
  blade:{key:"blade", name:"BLADE PACK", cost:120, n:3, w:{common:64, rare:24, epic:10, legendary:2}, g:0,
    d:"Three cards from the armory. A slim chance at a legendary."},
  reckoning:{key:"reckoning", name:"RECKONING PACK", cost:300, n:5, w:{common:48, rare:28, epic:17, legendary:7}, g:1,
    d:"Five cards, at least one epic or better. The warden's own stash."},
};
