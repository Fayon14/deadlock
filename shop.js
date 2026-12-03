/* ===== v3.1 forge & deck editor ===== */
const PACKORDER = ["blade","reckoning"];
const DECKED = {work:[]};
function emberStr(){ return "◆ "+((G.col&&G.col.ember)||0); }
function openShop(){ if(!G.token){ openAuth(); return; } renderShop(); showScreen("scr-shop"); }
function renderShop(){
  const se=$("#shop-ember"); if(se) se.textContent=emberStr();
  const row=$("#packrow"); if(!row||!G.col) return;
  row.innerHTML="";
  for(const k of PACKORDER){
    const p=PACKS[k];
    const el=document.createElement("div"); el.className="packcard";
    el.innerHTML=`<h3>${p.name}</h3><div class="pd">${p.d}</div><div class="price">◆ ${p.cost}</div>`;
    const b=document.createElement("button"); b.className="btn primary buy"; b.textContent="BUY & OPEN";
    b.onclick=async()=>{
      if((G.col.ember||0)<p.cost){ toast("Not enough ember. Win duels to earn more."); AE.S.ui(); return; }
      b.disabled=true; b.textContent="FORGING…";
      try{
        const r=await API.call("/api/buy_pack",{pack:k});
        if(r.ember!=null) G.col.ember=r.ember;
        if(r.cards) G.col.cards=r.cards;
        updateWhoami(); openPackReveal(r.pulled||[]); renderShop();
      }catch(e){ toast(e.message||"The forge refused."); }
      b.disabled=false; b.textContent="BUY & OPEN";
    };
    el.appendChild(b); row.appendChild(el);
  }
}
function openPackReveal(ids){
  const ov=$("#packopen"), rv=$("#packreveal"); if(!ov||!rv) return;
  rv.innerHTML="";
  for(const id of ids) rv.appendChild(cardEl(id));
  ov.classList.add("on");
  AE.S.win();
  ov.onclick=()=>{ ov.classList.remove("on"); rv.innerHTML=""; };
}
function openDeckEditor(){
  if(!G.token){ openAuth(); return; }
  DECKED.work = (G.col && Array.isArray(G.col.deck) && G.col.deck.length>=DECK_MIN) ? G.col.deck.slice() : STARTER.slice();
  renderDeckEditor(); showScreen("scr-deck");
}
function renderDeckEditor(){
  const strip=$("#deckstrip"), grid=$("#collgrid"), msg=$("#deckmsg"), save=$("#btn-deck-save");
  if(!strip||!grid) return;
  strip.innerHTML="";
  DECKED.work.forEach((id,i)=>{
    const c=cardEl(id);
    c.onclick=()=>{ DECKED.work.splice(i,1); AE.S.ui(); renderDeckEditor(); };
    strip.appendChild(c);
  });
  for(let i=DECKED.work.length;i<12;i++){
    const ph=document.createElement("div"); ph.className="card emptyslot";
    ph.innerHTML=`<span class="cname">empty</span>`;
    strip.appendChild(ph);
  }
  const cnt={}; for(const c of DECKED.work) cnt[c]=(cnt[c]||0)+1;
  grid.innerHTML="";
  for(const id of Object.keys(CARDS)){
    const owned=(G.col&&G.col.cards&&G.col.cards[id])||0;
    const wrap=document.createElement("div"); wrap.className="cardwrap";
    const c=cardEl(id);
    if(!owned) c.classList.add("dimmed");
    c.onclick=()=>{
      if(!owned) return;
      if(cnt[id]>=2){ toast("Two copies max in a deck."); return; }
      if(DECKED.work.length>=16){ toast("Deck is full."); return; }
      DECKED.work.push(id); AE.S.ui(); renderDeckEditor();
    };
    wrap.appendChild(c);
    if(owned){ const badge=document.createElement("span"); badge.className="cown"; badge.textContent="×"+owned; wrap.appendChild(badge); }
    grid.appendChild(wrap);
  }
  const n=DECKED.work.length;
  $("#deckcount").textContent = n<DECK_MIN ? `${n} / 12 cards — add ${DECK_MIN-n} more` : `${n} cards · two copies max`;
  save.disabled = n<DECK_MIN;
  msg.textContent="";
}
$("#btn-deck-save").onclick=async()=>{
  const msg=$("#deckmsg"); msg.textContent="saving…";
  try{
    const r=await API.call("/api/deck",{deck:DECKED.work});
    if(r.deck) G.col.deck=r.deck;
    msg.textContent="deck saved."; toast("Deck saved."); AE.S.win();
  }catch(e){ msg.textContent=e.message||"save failed."; }
};
$("#btn-deck-back").onclick=()=>{ AE.S.ui(); showScreen("scr-title"); };
$("#btn-shop-back").onclick=()=>{ AE.S.ui(); showScreen("scr-title"); };
$("#btn-shop-deck").onclick=()=>{ AE.S.ui(); openDeckEditor(); };
$("#m-shop").onclick=()=>openShop();
$("#m-deck").onclick=()=>openDeckEditor();
