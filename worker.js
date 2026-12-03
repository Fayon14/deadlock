/* DEADLOCK backend - Cloudflare Worker (classic syntax) + Workers KV */
const GAME_B64 = "__GAME_B64__";
__ENGINE__
const STANCES = ["STRIKE","LUNGE","GUARD","FEINT","DASH","BREAK"];
const BEATS = {STRIKE:["FEINT","BREAK"], LUNGE:["GUARD","BREAK"], GUARD:["STRIKE","DASH"], FEINT:["GUARD","LUNGE"], DASH:["STRIKE","LUNGE"], BREAK:["DASH","FEINT"]};
const COST = {STRIKE:0,LUNGE:3,GUARD:0,FEINT:0,DASH:0,BREAK:4};
const DMG = {STRIKE:16,LUNGE:26,GUARD:0,FEINT:0,DASH:0,BREAK:22};

const H = {
  "Content-Type":"application/json; charset=utf-8",
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"Authorization, Content-Type",
  "Access-Control-Allow-Methods":"GET, POST, OPTIONS"
};
const j = (obj, status=200) => new Response(JSON.stringify(obj), {status, headers:H});
const bad = (m, s=400) => j({error:m}, s);
const id = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b=>"0123456789abcdef"[b&15]).join("");
const now = () => Date.now();
const hashish = s => { let h=0; for(let i=0;i<s.length;i++){ h=(h*31 + s.charCodeAt(i))|0; } return (h>>>0).toString(16).padStart(8,"0"); };

function beats(a,b){ return BEATS[a].includes(b); }
function roundWinner(a,b){ if(a===b) return "draw"; if(beats(a,b)) return "a"; return "b"; }
function applyRound(s1, s2, hp1, hp2, ch1, ch2, w1, w2, m1, m2){
  m1 = m1||0; m2 = m2||0;
  const RECK_AT = 6;
  let rk1 = m1>=RECK_AT, rk2 = m2>=RECK_AT;
  let d1=0, d2=0, nc1=1, nc2=1, nw1=0, nw2=0;
  const w = roundWinner(s1,s2);
  if(w==="draw"){ d1=5; d2=5; }
  else if(w==="a"){
    let dm = DMG[s1]||0;
    if(rk1 && dm>0) dm*=2;
    if(s1==="GUARD") d2=8;
    else if(s1==="FEINT") nc1+=2;
    else if(s1==="DASH") nc1+=1;
    else d2 = dm;
    nw1=1;
  } else {
    let dm = DMG[s2]||0;
    if(rk2 && dm>0) dm*=2;
    if(s2==="GUARD") d1=8;
    else if(s2==="FEINT") nc2+=2;
    else if(s2==="DASH") nc2+=1;
    else d1 = dm;
    nw2=1;
  }
  if(w==="draw"){ m1=Math.min(RECK_AT,m1+1); m2=Math.min(RECK_AT,m2+1); }
  else {
    const loseS = w==="a"?s2:s1;
    const gain = DMG[loseS]>0 ? 3 : 2;
    if(w==="a"){ m1=Math.min(RECK_AT,m1+gain); m2=Math.max(0,m2-2); }
    else { m2=Math.min(RECK_AT,m2+gain); m1=Math.max(0,m1-2); }
  }
  return {d1,d2,h1:Math.max(0,hp1-d1),h2:Math.max(0,hp2-d2),
    c1:Math.min(6,ch1-COST[s1]+nc1), c2:Math.min(6,ch2-COST[s2]+nc2),
    w1:w1+nw1, w2:w2+nw2, w, m1, m2};
}
function eloPair(ra, rb, aWon){
  const ea = 1/(1+Math.pow(10,(rb-ra)/400));
  const da = Math.round(32*((aWon?1:0)-ea));
  return [ra+da, rb-da];
}
async function hashPw(pw, saltHex){
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map(h=>parseInt(h,16)));
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2", hash:"SHA-256", salt, iterations:100000}, key, 256);
  return [...new Uint8Array(bits)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
const clean = (u) => ({id:u.id, username:u.disp||u.un, elo:u.elo, wins:u.wins, losses:u.losses, emblem:u.emblem||"ember", settings:u.settings||{}, ember:u.ember||0});

async function auth(req){
  const h = req.headers.get("Authorization")||"";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : null;
  if(!tok) return null;
  const s = await KV.get("s/"+tok, "json");
  if(!s || s.exp < now()){ if(s) KV.delete("s/"+tok); return null; }
  const u = await KV.get("u/"+s.u, "json");
  return u || null;
}

/* finish a match: deterministic, safe to run twice */
async function finishMatch(m, winnerId){
  if(!m || m.finished) return;
  if(winnerId!==m.p1 && winnerId!==m.p2) return;
  const [e1, e2] = eloPair(m.elo1, m.elo2, winnerId===m.p1);
  const d1 = e1 - m.elo1, d2 = e2 - m.elo2;
  await KV.put("res/"+m.id, JSON.stringify({winner:winnerId, e1, e2, d1, d2, ts:now()}));
  for(const side of ["p1","p2"]){
    const uid = side==="p1"?m.p1:m.p2;
    const u = await KV.get("u/byid/"+uid, "json") || await KV.get("u/"+(side==="p1"?m.n1:m.n2), "json");
    if(!u || u.lastM===m.id) continue;
    const won = uid===winnerId;
    u.elo = side==="p1" ? e1 : e2;
    if(won) u.wins=(u.wins||0)+1; else u.losses=(u.losses||0)+1;
    u.lastM = m.id;
    u.ember = (u.ember==null?250:u.ember) + (won?60:20);
    u.hist = (u.hist||[]);
    u.hist.unshift({mid:m.id, opp: side==="p1"?m.n2:m.n1, won, delta: side==="p1"?d1:d2, at:now()});
    u.hist = u.hist.slice(0,8);
    await KV.put("u/"+u.un, JSON.stringify(u));
    await KV.put("u/byid/"+uid, JSON.stringify(u));
  }
  const lad = (await KV.get("ladder","json")) || {rows:{}};
  lad.rows = lad.rows||{};
  for(const side of ["p1","p2"]){
    const un = side==="p1"?m.n1:m.n2;
    const u = await KV.get("u/"+un, "json");
    if(u) lad.rows[un] = {username:u.disp||u.un, elo:u.elo, wins:u.wins||0, losses:u.losses||0, emblem:u.emblem||"ember"};
  }
  await KV.put("ladder", JSON.stringify(lad));
}


/* ===== v3 card duel: persistent match state ===== */
function loadCol(me){
  if(!me.col){ const c0={}; for(const c of STARTER) c0[c]=(c0[c]||0)+1; me.col={cards:c0, deck:STARTER.slice()}; }
  if(me.ember==null) me.ember=250;
  return me.col;
}
function saveUser(u){ return Promise.all([KV.put("u/"+u.un, JSON.stringify(u)), KV.put("u/byid/"+u.id, JSON.stringify(u))]); }
function rollRarity(w){ let r=Math.random()*100, acc=0; for(const k of ["common","rare","epic","legendary"]){ acc+=(w[k]||0); if(r<acc) return k; } return "common"; }
function validDeck(user){
  const d = (user && user.col && user.col.deck) || [];
  if(!Array.isArray(d) || d.length<DECK_MIN || !d.every(c=>CARDS[c])) return STARTER.slice();
  const cnt={}; for(const c of d) cnt[c]=(cnt[c]||0)+1;
  const own=(user.col&&user.col.cards)||{};
  for(const c in cnt){ if(cnt[c]>2 || cnt[c]>(own[c]||0)) return STARTER.slice(); }
  return d.slice();
}
function autoPlay(S){
  const stances = S.hand.filter(cid=>CARDS[cid] && CARDS[cid].t==="stance");
  const afford = stances.filter(cid=>CARDS[cid].c<=S.energy);
  const pool = afford.length ? afford : stances;
  let best=null;
  if(S.lastMain){
    const cs = pool.filter(c=>cardBeats(c,S.lastMain));
    if(cs.length) best = cs[Math.floor(Math.random()*cs.length)];
  }
  if(!best) best = pool.sort((a,b)=>CARDS[b].c-CARDS[a].c)[0];
  return {main:best, sups:[]};
}
async function createMatchState(m){
  if(!m) return null;
  const u1 = await KV.get("u/"+m.n1,"json"), u2 = await KV.get("u/"+m.n2,"json");
  const st = {id:m.id, p1:m.p1, p2:m.p2, n1:m.n1, n2:m.n2, created:now(),
    round:1, deadline:now()+LOCK_MS, plays:{}, finished:false, winner:null,
    s1:freshSide(1, validDeck(u1)), s2:freshSide(2, validDeck(u2)), rounds:[], emotes:[]};
  await KV.put("ms/"+m.id, JSON.stringify(st), {expirationTtl:7200});
  return st;
}
async function getMatchState(mid){
  let st = await KV.get("ms/"+mid, "json");
  if(!st){
    const m = await KV.get("mat/"+mid, "json");
    if(m) st = await createMatchState(m);
  }
  return st;
}
async function resolveNow(st){
  const rng = () => { const a=new Uint32Array(1); crypto.getRandomValues(a); return a[0]/4294967296; };
  const r = resolveRound(st.s1, st.s2, st.plays.s1, st.plays.s2, rng);
  st.rounds.push({n:st.round, plays:{s1:st.plays.s1, s2:st.plays.s2}, ev:r.ev, w:r.w,
    hp1:st.s1.hp, hp2:st.s2.hp, m1:st.s1.m, m2:st.s2.m, w1:st.s1.wins, w2:st.s2.wins});
  if(st.rounds.length>24) st.rounds = st.rounds.slice(-24);
  st.plays = {};
  st.round++;
  st.deadline = now()+LOCK_MS;
  if(r.ko || st.s1.wins>=3 || st.s2.wins>=3){
    st.finished = true;
    let winner;
    if(r.ko===1) winner = st.p2;
    else if(r.ko===2) winner = st.p1;
    else if(st.s1.wins>=3 && st.s2.wins>=3) winner = st.s1.hp>=st.s2.hp ? st.p1 : st.p2;
    else if(st.s1.wins>=3) winner = st.p1;
    else winner = st.p2;
    st.winner = winner;
    const m = await KV.get("mat/"+st.id, "json");
    if(m){ await finishMatch(m, winner); await KV.delete("mq/"+m.p1); await KV.delete("mq/"+m.p2); }
  }
  await KV.put("ms/"+st.id, JSON.stringify(st), {expirationTtl:7200});
  return r;
}
function stripReads(ev, mySide){
  return (ev||[]).map(x => (x.t==="read" && x.viewer!==mySide) ? {t:"read", viewer:x.viewer, card:null} : x);
}
function matchView(st, mySide, after){
  const mine = mySide==="s1" ? st.s1 : st.s2;
  const opp  = mySide==="s1" ? st.s2 : st.s1;
  const myPlayKey = mySide, oppKey = mySide==="s1"?"s2":"s1";
  return {
    round: st.round, deadline: st.deadline, finished: !!st.finished, winner: st.winner,
    myId: mine.id, oppId: opp.id,
    me: {un: mySide==="s1"?st.n1:st.n2, hp:mine.hp, m:mine.m, wins:mine.wins, hand:mine.hand.slice(), energy:mine.energy,
         poisonLeft:mine.poisonLeft, bleedLeft:mine.bleedLeft||0, burnLeft:mine.burnLeft||0, warded:!!mine.warded, adrenaline:mine.adrenaline, phoenix:mine.phoenix,
         deckLeft:mine.deck.length, discLeft:mine.disc.length, locked:!!st.plays[myPlayKey],
         myPlay: st.plays[myPlayKey]||null},
    opp:{un: mySide==="s1"?st.n2:st.n1, hp:opp.hp, m:opp.m, wins:opp.wins, handCount:opp.hand.length,
         poisonLeft:opp.poisonLeft, bleedLeft:opp.bleedLeft||0, burnLeft:opp.burnLeft||0, locked:!!st.plays[oppKey]},
    rounds: st.rounds.filter(r=>r.n>after).map(r=>({
      n:r.n, w:r.w, plays:{me:r.plays[myPlayKey], opp:r.plays[oppKey]},
      ev:stripReads(r.ev, mySide==="s1"?1:2),
      hp1:r.hp1, hp2:r.hp2, m1:r.m1, m2:r.m2, w1:r.w1, w2:r.w2})),
    emotes: (st.emotes||[]).slice(-6)
  };
}

function makeMatchId(pairKey){ return "m"+hashish(pairKey+now().toString(36))+id(2); }

async function handle(req){
  const url = new URL(req.url);
  const p = url.pathname;
  if(req.method==="OPTIONS") return new Response(null, {status:204, headers:H});
  if(req.method==="GET" && (p==="/" || p==="/index.html")){
    const bin = atob(GAME_B64); const bytes = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    return new Response(bytes, {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
  }
  if(req.method==="GET" && p.startsWith("/sfx/bank/")){
    const name = p.slice("/sfx/bank/".length);
    if(!/^[a-z0-9_]{3,32}$/.test(name)) return new Response("bad name", {status:400});
    const v = await KV.get(name);
    if(v==null) return new Response("missing", {status:404});
    return new Response(v, {headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"public, max-age=86400, immutable"}});
  }
  if(!p.startsWith("/api/")) return new Response("Not found", {status:404});
  let b = {};
  try{ b = await req.json(); }catch(e){}

  if(p==="/api/register" && req.method==="POST"){
    const u = String(b.username||"").trim(), pw = String(b.password||"");
    if(!/^[A-Za-z0-9_\-\.]{3,16}$/.test(u)) return bad("Username: 3-16 letters, numbers, _ - .");
    if(pw.length<6) return bad("Password needs at least 6 characters.");
    const lc = u.toLowerCase();
    const ex = await KV.get("u/"+lc);
    if(ex) return bad("That name is already carved into the arena.");
    const uid = id(16), salt = id(16), hash = await hashPw(pw, salt);
    const col0 = {}; for(const c of STARTER) col0[c]=(col0[c]||0)+1;
    const user = {id:uid, un:lc, disp:u, hash, salt, elo:1000, wins:0, losses:0, emblem:"ember", settings:{}, created:now(), lastM:null, hist:[], ember:250, col:{cards:col0, deck:STARTER.slice()}};
    await KV.put("u/"+lc, JSON.stringify(user));
    await KV.put("u/byid/"+uid, JSON.stringify(user));
    const tok = id(32);
    await KV.put("s/"+tok, JSON.stringify({u:lc, exp:now()+86400e3*30}));
    return j({token:tok, profile:clean(user)});
  }
  if(p==="/api/login" && req.method==="POST"){
    const u = String(b.username||"").trim(), pw = String(b.password||"");
    const r = await KV.get("u/"+u.toLowerCase(), "json");
    if(!r) return bad("No such duelist.", 401);
    const h = await hashPw(pw, r.salt);
    if(h!==r.hash) return bad("Wrong password.", 401);
    const tok = id(32);
    await KV.put("s/"+tok, JSON.stringify({u:r.un, exp:now()+86400e3*30}));
    return j({token:tok, profile:clean(r)});
  }
  if(p==="/api/queue" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const mq = await KV.get("mq/"+me.id, "json");
    if(mq && now()-mq.ts < 300e3){
      const m = await KV.get("mat/"+mq.pk, "json");
      if(m && !m.finished) return j({matched:true, matchId:m.id, seed:m.seed, side: me.id===m.p1?"p1":"p2"});
      await KV.delete("mq/"+me.id);
    }
    let q = (await KV.get("qlist","json")) || {list:[]};
    q.list = (q.list||[]).filter(x=>x && now()-(x.ts||0) < 900e3 && x.uid!==me.id);
    const other = q.list.shift();
    if(!other){
      q.list.push({uid:me.id, un:me.un, ts:now()});
      await KV.put("qlist", JSON.stringify(q));
      return j({waiting:true});
    }
    await KV.put("qlist", JSON.stringify(q));
    const pairKey = [me.id, other.uid].sort().join("__");
    let idx = await KV.get("mp/"+pairKey, "json");
    let mid=null, m=null;
    if(idx){ mid = idx.mid; m = await KV.get("mat/"+mid, "json"); if(m && m.finished) { mid=null; m=null; } }
    if(!m){
      mid = "m"+hashish(pairKey+now().toString(36))+id(2);
      const seed = hashish(mid)+"deadlock";
      const ou = await KV.get("u/byid/"+other.uid, "json") || await KV.get("u/"+(other.un||""), "json");
      m = {id:mid, p1:me.id, p2:other.uid, n1:me.un, n2:(ou&&ou.un)||other.un||"rival",
           elo1:me.elo, elo2:(ou&&ou.elo)||1000, seed, created:now()};
      await KV.put("mp/"+pairKey, JSON.stringify({mid, ts:now()}), {expirationTtl:7200});
      await KV.put("mat/"+mid, JSON.stringify(m), {expirationTtl:7200});
      m = await KV.get("mat/"+mid, "json") || m;
      await createMatchState(m);
    }
    await KV.put("mq/"+me.id, JSON.stringify({pk:mid, ts:now()}), {expirationTtl:7200});
    await KV.put("mq/"+other.uid, JSON.stringify({pk:mid, ts:now()}), {expirationTtl:7200});
    return j({matched:true, matchId:m.id, seed:m.seed, side: me.id===m.p1?"p1":"p2"});
  }
  if(p==="/api/leave_queue" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const q = (await KV.get("qlist","json")) || {list:[]};
    q.list = (q.list||[]).filter(x=>x && x.uid!==me.id);
    await KV.put("qlist", JSON.stringify(q));
    return j({ok:true});
  }
  if(p==="/api/challenge" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let code = "";
    for(let i=0;i<5;i++) code += abc[Math.floor(Math.random()*abc.length)];
    await KV.put("ch/"+code, JSON.stringify({host:me.id, hun:me.un, ts:now()}));
    await KV.put("chh/"+me.id, JSON.stringify({code, ts:now()}));
    return j({code});
  }
  if(p==="/api/poll_challenge" && req.method==="GET"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const chh = await KV.get("chh/"+me.id, "json");
    if(!chh || now()-chh.ts > 900e3) return j({waiting:true});
    const ch = await KV.get("ch/"+chh.code, "json");
    if(ch && ch.mid){
      const m = await KV.get("mat/"+ch.mid, "json");
      if(m && !m.finished) return j({matched:true, matchId:m.id, seed:m.seed, side:"p1"});
    }
    return j({waiting:true});
  }
  if(p==="/api/join" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const code = String(b.code||"").toUpperCase().trim();
    const ch = await KV.get("ch/"+code, "json");
    if(!ch) return bad("No arena under that code.");
    if(ch.mid) return bad("That challenge was already answered.");
    if(ch.host===me.id) return bad("That is your own challenge.");
    const host = await KV.get("u/byid/"+ch.host, "json") || await KV.get("u/"+ch.hun, "json");
    const pairKey = [me.id, ch.host].sort().join("__");
    const mid = makeMatchId(pairKey);
    const seed = hashish(mid)+"deadlock";
    const m = {id:mid, p1:ch.host, p2:me.id, n1:(host&&host.un)||ch.hun, n2:me.un,
               elo1:(host&&host.elo)||1000, elo2:me.elo, seed, created:now()};
    await KV.put("mat/"+mid, JSON.stringify(m), {expirationTtl:7200});
    const back = await KV.get("mat/"+mid, "json") || m;
    await createMatchState(m);
    await KV.put("ch/"+code, JSON.stringify({...ch, mid}));
    await KV.put("mq/"+me.id, JSON.stringify({pk:mid, ts:now()}), {expirationTtl:7200});
    await KV.put("mq/"+ch.host, JSON.stringify({pk:mid, ts:now()}));
    return j({matchId:back.id, seed:back.seed, side:"p2"});
  }
  if(p==="/api/signal" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const m = await KV.get("mat/"+b.matchId, "json");
    if(!m || (m.p1!==me.id && m.p2!==me.id)) return bad("Not your duel.");
    const key = `sig/${b.matchId}/to-${b.to}`;
    const cur = (await KV.get(key, "json")) || {ices:[], ts:0};
    if(b.payload && b.payload.sdp) cur.sdp = b.payload.sdp;
    if(b.payload && b.payload.ice){
      cur.ices = (cur.ices||[]).slice(-4);
      cur.ices.push({cand:b.payload.ice, ts:now()});
    }
    cur.ts = now();
    await KV.put(key, JSON.stringify(cur));
    return j({ok:true});
  }
  if(p==="/api/signal" && req.method==="GET"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const mid = url.searchParams.get("matchId"), after = +(url.searchParams.get("after")||0);
    const m = await KV.get("mat/"+mid, "json");
    if(!m || (m.p1!==me.id && m.p2!==me.id)) return bad("Not your duel.");
    const mySide = me.id===m.p1 ? "p1" : "p2";
    const otherSide = mySide==="p1" ? "p2" : "p1";
    const box = await KV.get(`sig/${mid}/to-${mySide}`, "json");
    const out = [];
    if(box){
      if(box.sdp && box.ts>after) out.push({id:box.ts, from_user:otherSide, payload:{sdp:box.sdp}});
      for(const ic of (box.ices||[])) if(ic.ts>after) out.push({id:ic.ts, from_user:otherSide, payload:{ice:ic.cand}});
    }
    out.sort((a,b2)=>a.id-b2.id);
    return j({signals:out});
  }
  if(p==="/api/move" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const m = await KV.get("mat/"+b.matchId, "json");
    if(!m || (m.p1!==me.id && m.p2!==me.id)) return bad("Not your duel.");
    if(m.finished){ const res = await KV.get("res/"+m.id, "json"); return j({finished:true, winner:res?res.winner:null}); }
    const rd = Math.max(1, Math.min(20, +b.round||1));
    const st = STANCES.includes(b.stance) ? b.stance : null;
    if(!st) return bad("Bad stance.");
    await KV.put(`mv/${m.id}/${rd}/${me.id}`, JSON.stringify({s:st, ts:now()}));
    const s1v = await KV.get(`mv/${m.id}/${rd}/${m.p1}`, "json");
    const s2v = await KV.get(`mv/${m.id}/${rd}/${m.p2}`, "json");
    if(!s1v || !s2v) return j({locked:true});
    // replay chain from summaries
    let hp1=100,hp2=100,c1=2,c2=2,w1=0,w2=0,m1=0,m2=0;
    for(let i=1;i<rd;i++){
      const r = await KV.get(`rd/${m.id}/${i}`, "json");
      if(r){ hp1=r.hp1; hp2=r.hp2; c1=r.c1; c2=r.c2; w1=r.w1; w2=r.w2; m1=r.m1||0; m2=r.m2||0; }
    }
    const x = applyRound(s1v.s, s2v.s, hp1, hp2, c1, c2, w1, w2, m1, m2);
    let finished=false, winner=null;
    if(x.h1<=0 || x.h2<=0 || x.w1>=3 || x.w2>=3){
      finished=true;
      winner = (x.h1<=0 && x.h2<=0) ? (x.w1>=x.w2?m.p1:m.p2) : (x.h1<=0 ? m.p2 : m.p1);
      if(x.w1>=3 && x.w2<3) winner=m.p1;
      if(x.w2>=3 && x.w1<3) winner=m.p2;
      if(x.w1>=3 && x.w2>=3) winner = x.h1>=x.h2 ? m.p1 : m.p2;
      await finishMatch(m, winner);
      await KV.delete("mq/"+m.p1); await KV.delete("mq/"+m.p2);
    }
    await KV.put(`rd/${m.id}/${rd}`, JSON.stringify({p1_stance:s1v.s, p2_stance:s2v.s, winner: x.w1>x.w2?"p1":(x.w2>x.w1?"p2":"draw"),
      hp1:x.h1, hp2:x.h2, c1:x.c1, c2:x.c2, w1:x.w1, w2:x.w2, m1:x.m1, m2:x.m2}));
    return j({resolved:true, roundWinner: x.w1>x.w2?"p1":(x.w2>x.w1?"p2":"draw"),
      hp1:x.h1, hp2:x.h2, c1:x.c1, c2:x.c2, w1:x.w1, w2:x.w2, finished, winner});
  }
  if(p==="/api/state" && req.method==="GET"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const mid = url.searchParams.get("matchId"), after = +(url.searchParams.get("after")||0);
    const res = await KV.get("res/"+mid, "json");
    const rounds = [];
    for(let n=after+1; n<=after+6; n++){
      const r = await KV.get(`rd/${mid}/${n}`, "json");
      if(!r) break;
      rounds.push(r);
    }
    return j({match:{winner: res?res.winner:null}, rounds});
  }
  if(p==="/api/result" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const m = await KV.get("mat/"+b.matchId, "json");
    if(!m || (m.p1!==me.id && m.p2!==me.id)) return bad("Not your duel.");
    if(await KV.get("res/"+m.id, "json")) return j({ok:true, already:true});
    const winner = b.winner;
    if(winner!==m.p1 && winner!==m.p2) return bad("Bad winner.");
    await finishMatch(m, winner);
    await KV.delete("mq/"+m.p1); await KV.delete("mq/"+m.p2);
    return j({ok:true});
  }
  if(p==="/api/me" && req.method==="GET"){
    const me = await auth(req); if(!me) return j({signedIn:false});
    const history = (me.hist||[]).map(h=>({winner:h.won?(me.disp||me.un):h.opp, won:h.won, delta:h.delta, at:h.at}));
    const col = await loadCol(me); await saveUser(me);
    return j({signedIn:true, profile:clean(me), history, col:{cards:col.cards, deck:col.deck, ember:me.ember}});
  }
  if(p==="/api/settings" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    me.settings = b.settings||{};
    me.emblem = String(b.emblem||me.emblem).slice(0,16);
    await KV.put("u/"+me.un, JSON.stringify(me));
    await KV.put("u/byid/"+me.id, JSON.stringify(me));
    return j({ok:true});
  }

  if(p==="/api/collection" && req.method==="GET"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const col = await loadCol(me); await saveUser(me);
    return j({ember:me.ember, cards:col.cards, deck:col.deck});
  }
  if(p==="/api/buy_pack" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const col = await loadCol(me);
    const def = PACKS[String(b.pack||"")]; if(!def) return bad("Unknown pack.");
    if((me.ember||0) < def.cost) return bad("Not enough ember. Win duels to earn more.");
    me.ember -= def.cost;
    const pools = {common:[], rare:[], epic:[], legendary:[]};
    for(const k in CARDS) pools[CARDS[k].r].push(k);
    const rolls=[];
    for(let i=0;i<def.n;i++) rolls.push(rollRarity(def.w));
    if(def.g && !rolls.some(r=>r==="epic"||r==="legendary")) rolls[0] = Math.random()<0.78?"epic":"legendary";
    const out=[];
    for(const r of rolls){ const pool=pools[r]; const cid=pool[Math.floor(Math.random()*pool.length)]; col.cards[cid]=(col.cards[cid]||0)+1; out.push(cid); }
    await saveUser(me);
    return j({ember:me.ember, pulled:out, cards:col.cards});
  }
  if(p==="/api/deck" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const col = await loadCol(me);
    const d = Array.isArray(b.deck)?b.deck.map(x=>String(x)):[];
    if(d.length<DECK_MIN) return bad("A deck needs at least 12 cards.");
    if(!d.every(c=>CARDS[c])) return bad("Unknown card in deck.");
    const cnt={}; for(const c of d) cnt[c]=(cnt[c]||0)+1;
    for(const c in cnt){
      if(cnt[c]>2) return bad("Two copies max of any card.");
      if(cnt[c] > (col.cards[c]||0)) return bad("You don't own that many copies of "+CARDS[c].n+".");
    }
    col.deck = d.slice(); await saveUser(me);
    return j({ok:true, deck:col.deck});
  }
  if(p==="/api/award" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    await loadCol(me);
    const win = !!b.win;
    me.ember = (me.ember||0) + (win?25:8);
    await saveUser(me);
    return j({ember:me.ember});
  }
  if(p==="/api/lock" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const m = await KV.get("mat/"+b.matchId, "json");
    if(!m || (m.p1!==me.id && m.p2!==me.id)) return bad("Not your duel.");
    const st = await getMatchState(b.matchId);
    if(!st) return bad("Duel not found.",404);
    if(st.finished) return j({finished:true, winner:st.winner});
    const side = me.id===m.p1 ? "s1" : "s2";
    if(st.plays[side]) return j({locked:true, deadline:st.deadline});
    const S = side==="s1"?st.s1:st.s2;
    const main = CARDS[b.main] ? b.main : null;
    const sups = Array.isArray(b.sups) ? b.sups.filter(x=>CARDS[x]).slice(0,2) : [];
    if(!main || !S.hand.includes(main)) return bad("That card is not in your hand.");
    for(const s of sups){ if(!S.hand.includes(s)) return bad("That card is not in your hand."); }
    if(new Set(sups).size!==sups.length) return bad("No duplicate supports.");
    const cost = playCost({main, sups});
    if(cost > S.energy) return bad("Not enough energy.");
    st.plays[side] = {main, sups};
    const other = side==="s1" ? "s2" : "s1";
    if(!st.plays[other]) st.deadline = Math.min(st.deadline, now()+PICK_WINDOW);
    await KV.put("ms/"+st.id, JSON.stringify(st), {expirationTtl:7200});
    if(st.plays.s1 && st.plays.s2) await resolveNow(st);
    return j({locked:true, deadline:st.deadline, resolved:!!(st.plays.s1&&st.plays.s2)});
  }
  if(p==="/api/duel_state" && req.method==="GET"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const mid = url.searchParams.get("matchId"), after = +(url.searchParams.get("after")||0);
    const m = await KV.get("mat/"+mid, "json");
    if(!m || (m.p1!==me.id && m.p2!==me.id)) return bad("Not your duel.");
    const st = await getMatchState(mid);
    if(!st) return bad("Duel not found.",404);
    const mySide = me.id===m.p1 ? "s1" : "s2";
    if(!st.finished && now()>st.deadline){
      for(const sd of ["s1","s2"]){ if(!st.plays[sd]) st.plays[sd] = autoPlay(st[sd]); }
    }
    if(!st.finished && st.plays.s1 && st.plays.s2) await resolveNow(st);
    const view = matchView(st, mySide, after);
    try{
      const lad = (await KV.get("ladder","json")) || {rows:{}};
      const r1 = lad.rows[st.n1], r2 = lad.rows[st.n2];
      if(view.me)  view.me.elo  = (mySide==="s1"?r1:r2) ? (mySide==="s1"?r1:r2).elo : 1000;
      if(view.opp) view.opp.elo = (mySide==="s1"?r2:r1) ? (mySide==="s1"?r2:r1).elo : 1000;
    }catch(e){}
    return j(view);
  }
  if(p==="/api/emote" && req.method==="POST"){
    const me = await auth(req); if(!me) return bad("Not signed in.",401);
    const m = await KV.get("mat/"+b.matchId, "json");
    if(!m || (m.p1!==me.id && m.p2!==me.id)) return bad("Not your duel.");
    const st = await getMatchState(b.matchId); if(!st) return bad("Duel not found.",404);
    const side = me.id===m.p1 ? "s1" : "s2";
    st.emotes = (st.emotes||[]).slice(-6);
    st.emotes.push({side, i:Math.max(0,Math.min(3,+b.i||0)), ts:now()});
    await KV.put("ms/"+st.id, JSON.stringify(st), {expirationTtl:7200});
    return j({ok:true});
  }
  if(p==="/api/leaderboard" && req.method==="GET"){
    const lad = (await KV.get("ladder","json")) || {rows:{}};
    const rows = Object.values(lad.rows||{}).sort((a,b)=>b.elo-a.elo).slice(0,25);
    return j({rows});
  }
  return bad("Unknown route", 404);
}
addEventListener("fetch", event => {
  event.respondWith(handle(event.request).catch(e => {
    return j({error:"Arena fault: " + (e && e.message || "unknown")}, 500);
  }));
});
