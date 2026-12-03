// run worker's applyRound and client's applyRound on identical scripted duels
const fs = require('fs');
function loadWorkerApply(){
  const src = fs.readFileSync('worker.js','utf8');
  // extract roundWinner + DMG + COST + STANCE beats + applyRound
  const ctx = {};
  const code = src.match(/const STANCE_DEFS[\s\S]*?function applyRound[\s\S]*?\n}/)[0];
  const fn = new Function('stanceArr','stanceDefs',`
    ${code.replace('const STANCE_DEFS = stanceArrPlaceholder','')}
    return applyRound;`);
  return null;
}
// simpler: eval whole worker file minus fetch wiring
const src = fs.readFileSync('worker.js','utf8');
const sandbox = { KV:{get:async()=>null,put:async()=>{}}, console, setTimeout, crypto, JSON, Math, Date, fetch:async()=>({json:async()=>({})}) };
try { eval(src); } catch(e){ console.log('worker eval err (ok if just listeners):', e.message); }
const gsrc = fs.readFileSync('game.js','utf8');
// extract client applyRound + roundWinner + beats
const ccode = gsrc.match(/const BEATES|const BEATS =[\s\S]*?function applyRound[\s\S]*?\n}/)[0];
const ceval = eval(ccode.replace(/const BEATS = Object\.fromEntries[\s\S]*?;/,'const BEATS=null;'));
console.log('extracted ok');
