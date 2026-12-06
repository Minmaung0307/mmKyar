'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const K=require('../public/engine.js');
const base=path.join(__dirname,'../public');
const levels=['easy','medium','difficult','advanced'];
const results=[];
function test(name,fn){try{const info=fn();results.push({name,status:'PASS',info});}catch(e){results.push({name,status:'FAIL',info:e.message});}}
test('Level configuration strictly increases',()=>{for(let i=1;i<levels.length;i++){assert(K.levels[levels[i]].depth>K.levels[levels[i-1]].depth);assert(K.levels[levels[i]].time>K.levels[levels[i-1]].time);}return levels.map(x=>`${x}: depth ${K.levels[x].depth}, ${K.levels[x].time}ms`).join(' | ')});
const positions=[K.initial()];for(let n=0;n<5;n++){let s=K.initial();for(let j=0;j<4+n*3&&K.outcome(s)===null;j++){const ms=K.moves(s);s=K.apply(s,ms[(j*7+n*3)%ms.length]);}if(K.outcome(s)===null)positions.push(s);}
for(let p=0;p<positions.length;p++)test(`Legal AI decisions, position ${p+1}`,()=>{const s=positions[p],legal=K.moves(s);const reports=[];for(const level of levels){const t=Date.now();const m=K.choose(s,level);const ms=Date.now()-t;assert(m&&legal.some(x=>JSON.stringify(x)===JSON.stringify(m)),`${level} returned illegal move`);reports.push(`${level}: depth ${K.choose.lastStats.depth}/${K.levels[level].depth}, ${ms}ms, ${K.choose.lastStats.nodes} nodes`);}return reports.join(' | ')});
test('Sound events remain wired',()=>{const s=fs.readFileSync(path.join(base,'sound-effects.js'),'utf8');for(const event of ['capture','kingCapture','promote','win','lose','draw'])assert(s.includes(event),`missing ${event}`);assert(s.includes('endgameLocked'),'missing endgame voice protection');return 'capture, king capture, promotion, win, lose, draw; endgame voice lock present (static check only)'});
test('Worker and offline assets exist',()=>{for(const f of ['ai-worker.js','sw.js','engine.js','app.js','index.html'])assert(fs.existsSync(path.join(base,f)),`missing ${f}`);return 'AI worker, service worker and core game files present (offline behavior not browser-tested)'});
console.log(JSON.stringify({generated:new Date().toISOString(),results},null,2));if(results.some(x=>x.status==='FAIL'))process.exitCode=1;
