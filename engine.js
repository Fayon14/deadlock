/* ===== DEADLOCK v3 card engine (shared: worker authoritative, client mirrors for bots/animation) ===== */
const CARDS = {
  STRIKE:{n:"STRIKE",r:"common",c:1,t:"stance",dmg:16,d:"16 damage. Beats Feint and Break."},
  LUNGE:{n:"LUNGE",r:"common",c:3,t:"stance",dmg:26,d:"26 damage. Beats Strike, Guard and Break."},
  GUARD:{n:"GUARD",r:"common",c:1,t:"stance",chip:4,d:"Beats Strike and Dash. Chips the attacker 4."},
  FEINT:{n:"FEINT",r:"common",c:1,t:"stance",dmg:8,d:"Beats Guard and Lunge, deals 8."},
  DASH:{n:"DASH",r:"common",c:1,t:"stance",d:"Beats Strike, Lunge and Feint. +1 momentum."},
  BREAK:{n:"BREAK",r:"common",c:4,t:"stance",dmg:22,d:"22 damage, pierces Guard. Beats Dash and Feint."},
  SHARPEN:{n:"SHARPEN",r:"common",c:1,t:"support",fx:"sharpen",d:"+6 damage on your main attack."},
  SECOND_SLICE:{n:"SECOND SLICE",r:"rare",c:2,t:"support",fx:"slice",d:"Your attack hits twice at 60% each."},
  RIPOSTE:{n:"RIPOSTE",r:"rare",c:2,t:"support",fx:"riposte",d:"If your main loses to an attack, strike back for 18."},
  BULWARK:{n:"BULWARK",r:"rare",c:2,t:"support",fx:"bulwark",d:"Guard absorbs all damage this round."},
  POISONED_BLADE:{n:"POISONED BLADE",r:"rare",c:2,t:"support",fx:"poison",d:"6 damage per round for 3 rounds."},
  ADRENALINE:{n:"ADRENALINE",r:"rare",c:2,t:"support",fx:"adrenaline",d:"+2 energy next round."},
  SLIPSTREAM:{n:"SLIPSTREAM",r:"rare",c:1,t:"support",fx:"slipstream",d:"If you Dash, +2 momentum."},
  TWIN_FANG:{n:"TWIN FANG",r:"epic",c:3,t:"support",fx:"twin",d:"Your attack becomes two 16-damage strikes."},
  VAMPIRIC:{n:"VAMPIRIC",r:"epic",c:3,t:"support",fx:"vamp",d:"Heal half the damage you deal this round."},
  READ:{n:"READ",r:"epic",c:2,t:"support",fx:"read",d:"Peek at a random card in their hand."},
  MIRROR:{n:"MIRROR",r:"epic",c:3,t:"stance",fx:"mirror",d:"Copy their main stance at reveal."},
  SIPHON:{n:"SIPHON",r:"epic",c:2,t:"support",fx:"siphon",d:"Steal 2 momentum."},
  PHOENIX:{n:"PHOENIX",r:"legendary",c:5,t:"support",fx:"phoenix",d:"Revive once at 25 HP when KO'd."},
  RECK_SEAL:{n:"RECKONING SEAL",r:"legendary",c:3,t:"support",fx:"reckseal",d:"Start next round at full momentum."},
  BLADE_STORM:{n:"BLADE STORM",r:"legendary",c:4,t:"stance",fx:"storm",d:"Damage = 8 x your momentum rings."},
};
const STANCE_IDS = ["STRIKE","LUNGE","GUARD","FEINT","DASH","BREAK"];
const BEATS3 = {STRIKE:["FEINT","BREAK"], LUNGE:["STRIKE","GUARD","BREAK"], GUARD:["STRIKE","DASH"], FEINT:["GUARD","LUNGE"], DASH:["STRIKE","LUNGE","FEINT"], BREAK:["DASH","FEINT","GUARD"]};
const ATK = {STRIKE:16, LUNGE:26, BREAK:22, FEINT:8, BLADE_STORM:1};
const STARTER = ["STRIKE","STRIKE","LUNGE","GUARD","GUARD","FEINT","FEINT","DASH","DASH","BREAK","SHARPEN","SHARPEN"];
const HAND_SIZE = 5, ENERGY = 4, DECK_MIN = 12, RECK_AT = 6, LOCK_MS = 45000;
const RARITY_COLOR = {common:"#a8b0b8", rare:"#4fa3ff", epic:"#b26bff", legendary:"#ffb347"};
function cardBeats(a,b){ return !!(BEATS3[a]&&BEATS3[a].includes(b)); }
function playCost(p){ return CARDS[p.main].c + (p.sups||[]).reduce((s,x)=>s+CARDS[x].c,0); }
function shuffleArr(a,rng){ const r=a.slice(); for(let i=r.length-1;i>0;i--){ const j=Math.floor((rng?rng:Math.random)()*(i+1)); [r[i],r[j]]=[r[j],r[i]]; } return r; }
function freshSide(id, deckArr, rng){
  const S = {id, hp:100, energy:ENERGY, deck:shuffleArr(deckArr||STARTER.slice(),rng), hand:[], disc:[],
    m:0, poisonLeft:0, adrenaline:0, phoenix:false, wins:0, lastMain:null, dead:false};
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
  const has = (idx,card)=> (idx===1?sups1:sups2).includes(card);
  const S = idx => idx===1?s1:s2;
  const e1 = effMain(p1.main, p2.main), e2 = effMain(p2.main, p1.main);
  const mm = e1==="MIRROR";
  let w = "draw";
  if(!mm){ if(cardBeats(e1,e2)) w=1; else if(cardBeats(e2,e1)) w=2; }
  /* 1. poison ticks carried from earlier rounds */
  for(const [Sx,idx] of sides){
    if(Sx.poisonLeft>0 && !Sx.dead){
      Sx.poisonLeft--; Sx.hp-=6; e({t:"ptick", side:idx, v:6}); deathCheck(Sx,idx,e);
    }
  }
  if(s1.dead||s2.dead) return done();
  if(has(1,"MIRROR")) e({t:"mirror", side:1});
  if(has(2,"MIRROR")) e({t:"mirror", side:2});
  e({t:"beat", w, label: beatLabel(e1,e2,w)});
  const reck1 = s1.m>=RECK_AT, reck2 = s2.m>=RECK_AT;
  if(reck1) e({t:"reck", side:1});
  if(reck2) e({t:"reck", side:2});
  const dealt = {1:0, 2:0};
  function taken(idx, amount){
    const EM = idx===1?e1:e2;
    if(EM==="GUARD" && has(idx,"BULWARK")) return 0;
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
      if(has(widx,"SHARPEN")&&hits.length) hits[0].v+=6;
    }
    const mult = (widx===1?reck1:reck2)?2:1;
    if(mult>1) hits = hits.map(h=>({v:h.v*mult, chip:h.chip}));
    return hits;
  }
  function applyDmg(tidx, hits, fromIdx){
    for(const h of hits){
      const amt = taken(tidx, h.v);
      if(amt<=0) continue;
      const Sx=S(tidx);
      Sx.hp -= amt; dealt[fromIdx]+=amt;
      e({t:"hit", side:tidx, v:amt, chip:!!h.chip});
      deathCheck(Sx,tidx,e);
      if(Sx.dead) return;
    }
  }
  if(w===1) applyDmg(2, attackFrom(1), 1);
  else if(w===2) applyDmg(1, attackFrom(2), 2);
  else { applyDmg(1,[{v:5}],2); applyDmg(2,[{v:5}],1); }
  if(s1.dead||s2.dead) return done();
  /* riposte */
  if(w===1 && dealt[1]>0 && has(2,"RIPOSTE") && !s2.dead){ e({t:"rip", by:2, v:18}); applyDmg(1,[{v:18}],2); }
  if(w===2 && dealt[2]>0 && has(1,"RIPOSTE") && !s1.dead){ e({t:"rip", by:1, v:18}); applyDmg(2,[{v:18}],1); }
  if(s1.dead||s2.dead) return done();
  /* vampiric heal */
  for(const idx of [1,2]){
    if(dealt[idx]>0 && has(idx,"VAMPIRIC")){
      const Sx=S(idx), heal=Math.floor(dealt[idx]/2);
      Sx.hp = Math.min(100, Sx.hp+heal); e({t:"heal", side:idx, v:heal});
    }
  }
  /* poison application */
  if(w===1 && dealt[1]>0){ s2.poisonLeft = 3; e({t:"poison", side:2}); }
  if(w===2 && dealt[2]>0){ s1.poisonLeft = 3; e({t:"poison", side:1}); }
  /* momentum */
  const loseEff = w===1?e2:(w===2?e1:null);
  const gain = w!=="draw" && (ATK[loseEff]||0)>0 ? 3 : 2;
  if(w===1){
    s1.m = Math.min(RECK_AT, s1.m+gain); s2.m = Math.max(0, s2.m-2); s1.wins++;
    if(e1==="DASH"&&has(1,"SLIPSTREAM")){ s1.m = Math.min(RECK_AT, s1.m+2); e({t:"mom", side:1}); }
    if(has(1,"SIPHON")){ const take=Math.min(2,s2.m); s2.m-=take; s1.m=Math.min(RECK_AT,s1.m+take); e({t:"siphon", side:1}); }
    if(has(1,"ADRENALINE")){ s1.adrenaline+=2; e({t:"adr", side:1}); }
    if(has(1,"RECK_SEAL")){ s1.m=RECK_AT; e({t:"seal", side:1}); }
    if(has(1,"READ")){ const k=Math.floor(rng()*s2.hand.length); e({t:"read", viewer:1, card:s2.hand[k]||null}); }
    if(has(1,"PHOENIX")){ s1.phoenix=true; e({t:"phoenix", side:1}); }
  } else if(w===2){
    s2.m = Math.min(RECK_AT, s2.m+gain); s1.m = Math.max(0, s1.m-2); s2.wins++;
    if(e2==="DASH"&&has(2,"SLIPSTREAM")){ s2.m = Math.min(RECK_AT, s2.m+2); e({t:"mom", side:2}); }
    if(has(2,"SIPHON")){ const take=Math.min(2,s1.m); s1.m-=take; s2.m=Math.min(RECK_AT,s2.m+take); e({t:"siphon", side:2}); }
    if(has(2,"ADRENALINE")){ s2.adrenaline+=2; e({t:"adr", side:2}); }
    if(has(2,"RECK_SEAL")){ s2.m=RECK_AT; e({t:"seal", side:2}); }
    if(has(2,"READ")){ const k=Math.floor(rng()*s1.hand.length); e({t:"read", viewer:2, card:s1.hand[k]||null}); }
    if(has(2,"PHOENIX")){ s2.phoenix=true; e({t:"phoenix", side:2}); }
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
  function deathCheck(Sx, idx, e2){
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
