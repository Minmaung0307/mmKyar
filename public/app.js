'use strict';
const $=id=>document.getElementById(id);let state=Kyar.initial(),mode='ai',level='medium',prefix=[],history=[],last=[],flipped=false,worker=null,aiTimer=null,token=0,busy=false,sound=true,shown=-1,peer=null,conn=null,mySide=1,isHost=false,session=0,netReady=false,pending=false,netTimer,round=0,hostSide=1,rematchChoice=null,localOneSide=1,finalResult=null,endReason="",promptOpen=false,nextPromptQuiet=20;
const names={1:'ကစားသူ ၁',2:'ကစားသူ ၂'};
const piecePalette={'#171717':'အနက်ရောင်','#c83b32':'အနီရောင်','#1769aa':'အပြာရောင်','#238653':'အစိမ်းရောင်','#d6a52b':'ရွှေရောင်','#8848b8':'ခရမ်းရောင်','#f08a24':'လိမ္မော်ရောင်','#f1eee7':'အဖြူရောင်'};
let moveAnimationActive=false,moveAnimationEpoch=0;
let pieceColors={1:'#c83b32',2:'#171717'};
try{const saved=JSON.parse(localStorage.getItem('myKyarPieceColors')||'null');if(saved&&/^#[0-9a-f]{6}$/i.test(saved[1])&&/^#[0-9a-f]{6}$/i.test(saved[2])&&saved[1]!==saved[2])pieceColors=saved;}catch{}
function applyPieceColors(){document.documentElement?.style?.setProperty('--piece-one',pieceColors[1]);document.documentElement?.style?.setProperty('--piece-two',pieceColors[2]);if($('red-color'))$('red-color').value=pieceColors[1];if($('black-color'))$('black-color').value=pieceColors[2];if($('red-color-name'))$('red-color-name').textContent=piecePalette[pieceColors[1]]||'စိတ်ကြိုက်';if($('black-color-name'))$('black-color-name').textContent=piecePalette[pieceColors[2]]||'စိတ်ကြိုက်';}
function choosePieceColor(side,value){const other=3-side;if(value===pieceColors[other]){message('ကစားသူနှစ်ဦး အရောင်မတူအောင် ရွေးပေးပါ။');if($(side===1?'red-color':'black-color'))$(side===1?'red-color':'black-color').value=pieceColors[side];return;}pieceColors[side]=value;try{localStorage.setItem('myKyarPieceColors',JSON.stringify(pieceColors));}catch{}applyPieceColors();render();if(mode==='remote'&&isHost&&netReady)sendState();}

function gameOutcome(){return finalResult===null?Kyar.outcome(state):finalResult;}
function message(t){$('status').textContent=t;}
function beep(win=false){if(window.KyarSound)return;if(!sound)return;try{let C=window.AudioContext||window.webkitAudioContext;let a=beep.ctx||(beep.ctx=new C());a.resume();for(let k=0;k<(win?4:1);k++){let o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.frequency.value=win?440+k*110:330;let t=a.currentTime+k*.13;g.gain.setValueAtTime(.04,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.start(t);o.stop(t+.13);}}catch{}}
function cancelAI(){token++;clearTimeout(aiTimer);aiTimer=null;worker?.terminate();worker=null;busy=false;}
// Animate a completed move along its actual route after the board has re-rendered.
function animatePieceMove(path,done=()=>{}){
 const board=$('board');
 const finish=()=>{moveAnimationActive=false;done();};
 if(!Array.isArray(path)||path.length<2||window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
 const dest=board.querySelector(`.square[data-index="${path[path.length-1]}"] .piece`);
 if(!dest||typeof dest.animate!=='function'){finish();return;}
 const end=dest.getBoundingClientRect(),cx=end.left+end.width/2,cy=end.top+end.height/2;
 const frames=path.map((square,step)=>{const cell=board.querySelector(`.square[data-index="${square}"]`);if(!cell)return null;const r=cell.getBoundingClientRect();return {offset:step/(path.length-1),transform:`translate3d(${r.left+r.width/2-cx}px,${r.top+r.height/2-cy}px,0)`};}).filter(Boolean);
 if(frames.length!==path.length){finish();return;}
 const epoch=++moveAnimationEpoch;
 moveAnimationActive=true;
 dest.classList.add('piece-moving');
 const duration=Math.min(1400,Math.max(520,(path.length-1)*300));
 const animation=dest.animate(frames,{duration,easing:'cubic-bezier(.25,.1,.25,1)',fill:'both'});
 const complete=()=>{dest.classList.remove('piece-moving');if(epoch!==moveAnimationEpoch)return;finish();};
 animation.onfinish=complete;
 animation.oncancel=complete;
}
function stopMoveAnimation(){moveAnimationEpoch++;moveAnimationActive=false;}

function canPlay(){return !moveAnimationActive&&gameOutcome()===null&&!promptOpen&&!busy&&(mode!=='remote'||(netReady&&!pending&&state.turn===mySide))&&(mode!=='ai'||state.turn===1);}
function render(){applyPieceColors();let legal=Kyar.moves(state),end=gameOutcome(),candidates=legal.filter(m=>prefix.every((x,i)=>m.path[i]===x));let targets=prefix.length?new Set(candidates.map(m=>m.path[prefix.length]).filter(x=>x!==undefined)):new Set();let display=state.b.slice();if(prefix.length>1){let m=candidates[0];if(m)for(let k=1;k<prefix.length;k++){let from=prefix[k-1],to=prefix[k],p=display[from];display[from]=0;if(m.hits[k-1]!==undefined)display[m.hits[k-1]]=0;if(p===1&&to<8)p=3;if(p===2&&to>=56)p=4;display[to]=p;}}
 document.querySelectorAll('[data-mode]').forEach(button=>{button.classList.toggle('active',button.dataset.mode===mode);button.setAttribute('aria-pressed',String(button.dataset.mode===mode));});$('board').replaceChildren();for(let v=0;v<64;v++){let base=(v>>3)*8+7-v%8,i=flipped?63-base:base,r=i>>3,c=i%8,p=display[i],el=document.createElement('button');el.className='square '+((r+c)%2?'dark':'light');el.dataset.index=String(i);if(prefix.at(-1)===i)el.classList.add('selected');if(targets.has(i))el.classList.add('target');if(!prefix.length&&legal.some(m=>m.path[0]===i&&m.hits.length))el.classList.add('forced');if(last.includes(i))el.classList.add('last');el.setAttribute('aria-label',`${String.fromCharCode(104-c)}${8-r} ${p?names[Kyar.side(p)]+(p>2?' ဒမ်':' ကျား'):'အလွတ်'}${targets.has(i)?' သွားနိုင်သည်':''}`);el.onclick=()=>clickSquare(i);if(p){let piece=document.createElement('span');piece.className='piece '+(Kyar.side(p)===1?'red':'black');piece.textContent=p>2?'♛':'';el.append(piece);}if(v%8===0||v>=56){let coord=document.createElement('span');coord.className='coord';coord.textContent=v>=56?String.fromCharCode(104-c):8-r;el.append(coord);} $('board').append(el);}
 $('red-count').textContent=state.b.filter(p=>Kyar.side(p)===1).length;$('black-count').textContent=state.b.filter(p=>Kyar.side(p)===2).length;$('turn').textContent=end!==null?'ပွဲပြီးပါပြီ':busy?'စဉ်းစားနေပါတယ်…':names[state.turn]+' အလှည့်';$('opponent').textContent=mode==='ai'?'စက်ရုပ်':mode==='remote'?(mySide===2?'သင်':'သူငယ်ချင်း'):(localOneSide===2?'ကစားသမား ၁':'ကစားသမား ၂');$('you').textContent=mode==='remote'?(mySide===1?'သင်':'သူငယ်ချင်း'):mode==='ai'?'သင်':(localOneSide===1?'ကစားသမား ၁':'ကစားသမား ၂');$('level-label').textContent=mode==='ai'?level.toUpperCase():mode==='remote'?'ONLINE':'LOCAL';$('undo').disabled=mode==='remote'||!history.length;$('new').disabled=mode==='remote'&&(!netReady||end===null);$('again').disabled=mode==='remote';$('rematch-options').hidden=mode==='ai'||end===null;let canChoose=mode==='local'&&end!==null||mode==='remote'&&netReady&&(end===mySide||(end===0&&isHost));$('choose-red').disabled=!canChoose;$('choose-black').disabled=!canChoose;$('rematch-help').textContent=canChoose?'နောက်ပွဲအတွက် ကိုယ့်အရောင်ရွေးပါ။ အနီက အရင်စရွှေ့ပါတယ်။':'အနိုင်ရသူ အရောင်ရွေးတာကို စောင့်ပါ။ သရေဆိုရင် Room ဖွင့်သူ ရွေးပါမယ်။';$('end-options').disabled=mode==='remote'||end!==null||busy||prefix.length>1;$('rule').disabled=mode==='remote'&&!!peer;$('levels').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.level===level));
 if(end!==null&&shown!==state.ply){shown=state.ply;window.KyarSound?.endgame(end===0?'draw':(end===(mode==='ai'?1:mode==='remote'?mySide:localOneSide)?'win':'lose'));$('result-text').textContent=end===0?'သရေကျပါတယ်':names[end]+' နိုင်ပါတယ်!';$('result-reason').textContent=endReason||(end===0?'ကွက်တူ ၃ ကြိမ် သို့မဟုတ် မစား/ကင်းမတက်ဘဲ အလှည့် ၈၀ ပြည့်ပါပြီ။':'');$('result').showModal();beep(true);if(!matchMedia('(prefers-reduced-motion: reduce)').matches)for(let i=0;i<40;i++){let s=document.createElement('i');s.className='spark';s.style.left=Math.random()*100+'vw';s.style.top='0';s.style.background=['#dfbc73','#9fe2bd','#ef9678'][i%3];s.style.animationDelay=Math.random()*.5+'s';document.body.append(s);setTimeout(()=>s.remove(),2500);}}
 if(end===null)message(prefix.length>1?'ဆက်စားရမယ့်ကွက်ကို ရွေးပါ။':mode==='remote'&&!netReady?'သူငယ်ချင်းနဲ့ ချိတ်ဆက်ပြီးမှ ကစားနိုင်ပါမယ်။':pending?'အကွက်ကို ပို့နေပါတယ်…':legal.some(m=>m.hits.length)?'စားကွက်ရှိပါတယ်။ ရွှေရောင်ဝိုင်းထားတဲ့ ကျားကို ရွေးပါ။':'ကျားကိုနှိပ်ပြီး သွားကွက်ကို ရွေးပါ။');maybeAskDraw();}
function clickSquare(i){if(!canPlay())return;let legal=Kyar.moves(state),matches=legal.filter(m=>prefix.every((x,k)=>m.path[k]===x)&&m.path[prefix.length]===i);if(prefix.length&&matches.length){prefix.push(i);let complete=matches.find(m=>m.path.length===prefix.length);if(complete)submit(complete);else render();return;}if(prefix.length>1)return;if(legal.some(m=>m.path[0]===i)){prefix=[i];render();}else{prefix=[];render();}}
function commit(m){const before=state;history.push(state);state=Kyar.apply(state,m);window.KyarSound?.move(before,m,state);last=m.path;prefix=[];beep();render();animatePieceMove(m.path,()=>runAI());}
function submit(m){if(mode==='remote'){if(isHost){commit(m);sendState();}else{pending=true;prefix=[];conn.send({type:'move',version:4,round,ply:state.ply,path:m.path});render();}}else commit(m);}
function runAI(){
 if(promptOpen||mode!=='ai'||state.turn!==2||gameOutcome()!==null)return;
 cancelAI();busy=true;const t=token,position=state;
 const legal=Kyar.moves(position);
 if(!legal.length){busy=false;render();return;}
 let best=legal[0],completedDepth=0,finished=false;
 const accept=()=>{
  if(finished||t!==token||state!==position)return;
  finished=true;
  const chosen=best;
  cancelAI();
  commit(chosen);
 };
 render();
 // A worker can overrun its internal search deadline during a very large
 // capture-tree expansion. This wall-clock limit keeps the game responsive.
 aiTimer=setTimeout(accept,2200);
 try{
  worker=new Worker('ai-worker.js?v=11');
  worker.onmessage=e=>{
   if(finished||e.data.token!==token||state!==position)return;
   if(e.data.move){
    const candidate=legal.find(x=>x.path.length===e.data.move.path?.length&&x.path.every((v,i)=>v===e.data.move.path[i]));
    if(candidate&&(!e.data.progress||e.data.depth>=completedDepth)){
     best=candidate;
     if(e.data.progress)completedDepth=e.data.depth;
    }
   }
   if(e.data.done)accept();
  };
  worker.onerror=()=>accept();
  worker.postMessage({token:t,state:position,level});
 }catch{accept();}
}
function fresh(){window.KyarSound?.reset();stopMoveAnimation();cancelAI();finalResult=null;endReason="";promptOpen=false;nextPromptQuiet=20;$('draw-choice').close();state=Kyar.initial($('rule').value);history=[];last=[];prefix=[];shown=-1;pending=false;$('result').close();render();}
$('new').onclick=()=>{if(mode==='remote'&&netReady&&gameOutcome()!==null){$('result').showModal();return;}if(mode!=='remote'&&(!state.ply||confirm('လက်ရှိပွဲကို ရပ်ပြီး ပွဲအသစ်စမလား။')))fresh();};$('again').onclick=()=>{if(mode!=='remote')fresh();};$('close-result').onclick=()=>$('result').close();$('flip').onclick=()=>{flipped=!flipped;render();};$('undo').onclick=()=>{if(mode==='remote'||!history.length)return;window.KyarSound?.reset();stopMoveAnimation();cancelAI();finalResult=null;endReason='';promptOpen=false;$('draw-choice').close();if(mode==='ai'){state=history.pop();if(state.turn===2&&history.length)state=history.pop();}else state=history.pop();last=[];prefix=[];shown=-1;nextPromptQuiet=state.quiet+20;$('result').close();render();};$('mode').onchange=()=>{disconnect();mode=$('mode').value;localOneSide=1;$('ai-options').hidden=mode!=='ai';$('remote-options').hidden=mode!=='remote';fresh();};$('rule').onchange=fresh;$('red-color').onchange=e=>choosePieceColor(1,e.target.value);$('black-color').onchange=e=>choosePieceColor(2,e.target.value);$('levels').onclick=e=>{if(e.target.dataset.level){level=e.target.dataset.level;render();if(busy){cancelAI();runAI();}}};$('sound').onclick=()=>window.KyarSound?.toggle();$('voice-sound').onclick=()=>window.KyarSound?.toggleVoice();$('fullscreen').onclick=()=>window.KyarView?.toggle();
// An offer is not a claim that the current position is a proven draw.
function openEndOptions(){if(mode==='remote'||gameOutcome()!==null||busy||prefix.length>1)return;promptOpen=true;prefix=[];$('draw-choice-text').textContent='မစား/ကင်းမတက်ဘဲ ဆက်ရွှေ့ထားတဲ့အလှည့် '+state.quiet+' ရှိပါပြီ။ ဒီအနေအထားက သရေသေချာတယ်လို့ မဆိုလိုပါ။ '+(mode==='local'?'သရေရွေးရင် နှစ်ဦးသဘောတူပါ။ အရှုံးပေးရင် လက်ရှိအလှည့်ရဲ့အရောင် အရှုံးဖြစ်ပါတယ်။':'သရေနဲ့ ပွဲရပ်နိုင်ပါတယ်။ အရှုံးပေးရင် သင် (အနီ) ရှုံးပါတယ်။');$('draw-choice').showModal();message('ပွဲကို ဘယ်လိုဆက်လုပ်မလဲ ရွေးပါ။');}
function maybeAskDraw(){if(mode==='remote'||gameOutcome()!==null||promptOpen||busy||prefix.length>1)return;if(state.quiet===0)nextPromptQuiet=20;if(state.quiet<nextPromptQuiet)return;if(mode==='ai'&&state.turn!==1)return;openEndOptions();}
function keepPlaying(){if(!promptOpen)return;promptOpen=false;nextPromptQuiet=state.quiet+20;$('draw-choice').close();render();runAI();}
function finishByChoice(draw){if(!promptOpen||mode==='remote')return;let loser=mode==='ai'?1:state.turn;if(mode==='local'&&!confirm(draw?'နှစ်ဦးစလုံး သရေပွဲအဖြစ် ရပ်ဖို့ သဘောတူပါသလား။':names[loser]+' အရှုံးပေးမှာ သေချာပါသလား။'))return;cancelAI();finalResult=draw?0:3-loser;endReason=draw?'သရေပွဲအဖြစ် ရပ်ရန် ရွေးထားပါတယ်။':names[loser]+' အရှုံးပေးထားပါတယ်။';promptOpen=false;prefix=[];$('draw-choice').close();render();}
$('end-options').onclick=openEndOptions;$('draw-accept').onclick=()=>finishByChoice(true);$('resign-accept').onclick=()=>finishByChoice(false);$('continue-play').onclick=keepPlaying;$('draw-choice').addEventListener('cancel',e=>{e.preventDefault();keepPlaying();});
function net(t){$('network').textContent=t;}
function disconnect(){session++;clearTimeout(netTimer);netReady=false;pending=false;conn?.close();peer?.destroy();conn=null;peer=null;mySide=1;hostSide=1;round=0;rematchChoice=null;isHost=false;$('host').disabled=false;$('join').disabled=false;net('ချိတ်ဆက်ထားခြင်း မရှိသေးပါ။');}
let loadingPeer;
function loadPeer(){if(window.Peer)return Promise.resolve();if(loadingPeer)return loadingPeer;loadingPeer=new Promise((resolve,reject)=>{let script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';script.onload=resolve;script.onerror=()=>{script.remove();loadingPeer=null;reject(Error('PeerJS download failed'));};document.head.append(script);});return loadingPeer;}
async function startNetwork(host){disconnect();fresh();isHost=host;mySide=host?1:2;flipped=!host;let attempt=session;let code=$('code').value.trim();if(!host&&!/^[a-zA-Z0-9-]{8,60}$/.test(code)){net('Room code ကို မှန်ကန်စွာ ထည့်ပါ။');return;}$('host').disabled=true;$('join').disabled=true;net('ချိတ်ဆက်နေပါတယ်…');try{await loadPeer();if(attempt!==session)return;let id=host?'kyar-'+crypto.randomUUID():undefined;peer=new Peer(id,window.KYAR_PEER_OPTIONS);netTimer=setTimeout(()=>{if(attempt===session&&!netReady){disconnect();net('ချိတ်ဆက်မရပါ။ Room code၊ internet ကိုစစ်ပြီး ပြန်ချိတ်ပါ။');render();}},25000);peer.on('open',id=>{if(attempt!==session)return;if(host){clearTimeout(netTimer);$('code').value=id;net('Room ဖွင့်ပြီးပါပြီ။ Link ကူးပြီး သူငယ်ချင်းဆီ ပို့ပေးပါ။');}else attach(peer.connect(code,{reliable:true}),attempt);});peer.on('connection',c=>{if(!host||conn?.open){c.on('open',()=>c.close());return;}attach(c,attempt);});peer.on('error',()=>{if(attempt!==session)return;disconnect();net('ချိတ်ဆက်မရပါ။ code မှန်မမှန်နှင့် internet ကို စစ်ပါ။');render();});peer.on('disconnected',()=>{if(attempt===session)net('Room server နဲ့ အဆက်အသွယ်ပြတ်နေပါတယ်။ ပွဲအသစ်အတွက် ပြန်ချိတ်ပါ။');});render();}catch{disconnect();net('Online library ကို ဖွင့်မရပါ။ Internet/CDN ခွင့်ပြုချက်ကို စစ်ပါ။');render();}}
function sendState(){if(conn?.open)conn.send({type:'state',version:4,round,hostSide,state,pieceColors});}
function attach(c,attempt){conn=c;c.on('open',()=>{if(attempt!==session){c.close();return;}clearTimeout(netTimer);if(isHost){netReady=true;sendState();net('သူငယ်ချင်း ရောက်ပါပြီ။ သင်က အနီပါ။');render();}});c.on('data',data=>{if(attempt!==session||!data||typeof data!=='object')return;if(data.version!==4){net('မကိုက်ညီတဲ့ network message ကို လျစ်လျူရှုထားပါတယ်။ နှစ်ဦးစလုံး website ကို refresh လုပ်ပါ။');render();return;}if(data.type==='rematch-request'&&isHost){if(data.round===round&&[1,2].includes(data.side)&&gameOutcome()===3-hostSide)startRematch(3-data.side);return;}if(data.type==='rematch'&&!isHost){let end=gameOutcome(),allowed=end===hostSide||(end===0)|| (end===mySide&&rematchChoice!==null&&data.hostSide===3-rematchChoice);if(!allowed||data.round!==round+1||![1,2].includes(data.hostSide))return;round=data.round;hostSide=data.hostSide;mySide=3-hostSide;flipped=mySide===2;fresh();rematchChoice=null;net('နောက်ပွဲ စပါပြီ။ သင်က '+names[mySide]+' ပါ။');return;}if(data.round!==round)return;if(isHost&&data.type==='move'){if(state.turn!==3-hostSide||data.ply!==state.ply||gameOutcome()!==null){sendState();return;}let m=Kyar.moves(state).find(x=>JSON.stringify(x.path)===JSON.stringify(data.path));if(m)commit(m);sendState();}else if(!isHost&&data.type==='state'&&validState(data.state)){let next=data.state;const previousRemote=state;let remoteMove=null;if(![1,2].includes(data.hostSide))return;if(!netReady){if(next.ply!==0||JSON.stringify(next)!==JSON.stringify(Kyar.initial(next.rule)))return;hostSide=data.hostSide;mySide=3-hostSide;flipped=mySide===2;}else if(data.hostSide!==hostSide)return;if(netReady){if(next.rule!==state.rule)return;if(next.ply===state.ply){pending=false;render();return;}if(next.ply!==state.ply+1)return;let m=Kyar.moves(state).find(m=>JSON.stringify(Kyar.apply(state,m))===JSON.stringify(next));if(!m){net('ကစားအချက်အလက် မကိုက်ညီပါ။ Room အသစ်ဖွင့်ပါ။');return;}last=m.path;remoteMove=m;}if(data.pieceColors&&/^#[0-9a-f]{6}$/i.test(data.pieceColors[1])&&/^#[0-9a-f]{6}$/i.test(data.pieceColors[2])&&data.pieceColors[1]!==data.pieceColors[2]){pieceColors={1:data.pieceColors[1],2:data.pieceColors[2]};try{localStorage.setItem('myKyarPieceColors',JSON.stringify(pieceColors));}catch{}applyPieceColors();}state=next;$('rule').value=state.rule;netReady=true;pending=false;prefix=[];net('ချိတ်ဆက်ပြီးပါပြီ။ သင်က '+names[mySide]+' ပါ။');if(remoteMove)window.KyarSound?.move(previousRemote,remoteMove,next);render();if(netReady&&last.length>1)animatePieceMove(last);}});c.on('close',()=>{if(attempt!==session)return;if(conn===c)conn=null;netReady=false;pending=false;prefix=[];net('သူငယ်ချင်းနဲ့ အဆက်အသွယ်ပြတ်သွားပါပြီ။ Room code ကို ပြန်ပို့ပြီး ပြန်ချိတ်နိုင်ပါတယ်။');$('host').disabled=false;$('join').disabled=false;render();});c.on('error',()=>{if(attempt===session){if(conn===c)conn=null;netReady=false;pending=false;$('host').disabled=false;$('join').disabled=false;net('ချိတ်ဆက်မှု အမှားရှိပါတယ်။ Room code နဲ့ internet ကိုစစ်ပြီး ပြန်ချိတ်ပါ။');render();}});}
function startRematch(chosenHostSide){if(!isHost||!netReady)return;hostSide=chosenHostSide;mySide=hostSide;round++;flipped=mySide===2;fresh();conn.send({type:'rematch',version:4,round,hostSide});net('နောက်ပွဲ စပါပြီ။ သင်က '+names[mySide]+' ပါ။');}
function chooseColor(side){let end=gameOutcome();if(mode==='local'&&end!==null){localOneSide=end===0||end===localOneSide?side:3-side;fresh();return;}if(mode!=='remote'||!netReady||!(end===mySide||(end===0&&isHost)))return;if(isHost)startRematch(side);else{rematchChoice=side;conn.send({type:'rematch-request',version:4,round,side});}}
$('choose-red').onclick=()=>chooseColor(1);$('choose-black').onclick=()=>chooseColor(2);
function validState(s){return s&&Array.isArray(s.b)&&s.b.length===64&&s.b.every((p,i)=>Number.isInteger(p)&&p>=0&&p<=4&&(!p||((i>>3)+i%8)%2===1))&&[1,2].includes(s.turn)&&['standard','suicide'].includes(s.rule)&&Number.isInteger(s.ply)&&s.ply>=0&&Number.isInteger(s.quiet)&&s.quiet>=0&&s.seen&&typeof s.seen==='object'&&!Array.isArray(s.seen)&&Object.keys(s.seen).length<=10000;}
document.querySelectorAll('[data-mode]').forEach(button=>{button.onclick=()=>{if($('mode').value===button.dataset.mode)return;$('mode').value=button.dataset.mode;$('mode').onchange();};});
$('host').onclick=()=>startNetwork(true);$('join').onclick=()=>startNetwork(false);$('leave').onclick=()=>{disconnect();fresh();};$('copy').onclick=async()=>{if(!isHost||!peer?.id){net('Room ကို အရင်ဖွင့်ပါ။');return;}let url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',peer.id);try{await navigator.clipboard.writeText(url.href);net('ဖိတ်ခေါ် Link ကူးပြီးပါပြီ။');}catch{prompt('ဒီ Link ကို ကူးပြီး ပို့ပေးပါ။',url.href);}};
window.addEventListener('beforeunload',()=>peer?.destroy());let invite=new URL(location.href).searchParams.get('room');if(invite){mode='remote';$('mode').value=mode;$('ai-options').hidden=true;$('remote-options').hidden=false;$('code').value=invite;net('ဖိတ်ခေါ်ထားတဲ့ Room ကို “ဝင်မယ်” နှိပ်ပြီး ဝင်ပါ။');}render();

// Board-adjacent shortcuts reuse the existing game actions and their safeguards.
(function setupCompactControls(){
 const panel=$('game-settings'), open=$('open-settings'), close=$('close-settings');
 const scrim=document.createElement('button');
 scrim.type='button';scrim.className='settings-scrim';scrim.hidden=true;
 scrim.setAttribute('aria-label','စက်တင် ပိတ်ရန်');document.body.append(scrim);
 let previousFocus=null;
 function showSettings(){
   previousFocus=document.activeElement;
   document.body.classList.add('settings-open');
   panel.setAttribute('aria-hidden','false');open.setAttribute('aria-expanded','true');
   scrim.hidden=false;close.focus();
 }
 function hideSettings(){
   document.body.classList.remove('settings-open');
   panel.setAttribute('aria-hidden','true');open.setAttribute('aria-expanded','false');
   scrim.hidden=true;previousFocus?.focus?.();
 }
 open.addEventListener('click',showSettings);
 close.addEventListener('click',hideSettings);
 scrim.addEventListener('click',hideSettings);
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&document.body.classList.contains('settings-open')){e.preventDefault();hideSettings();}
   if(e.key==='Tab'&&document.body.classList.contains('settings-open')){
     const items=[...panel.querySelectorAll('button:not(:disabled),a[href],select:not(:disabled),input:not(:disabled),summary')].filter(el=>el.getClientRects().length);
     if(items.length){const first=items[0],last=items.at(-1);
       if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
       else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
     }
   }
 });
 const shortcuts=[...document.querySelectorAll('[data-quick]')];
 function syncShortcuts(){
   shortcuts.forEach(b=>{const target=$(b.dataset.quick);if(target)b.disabled=target.disabled;});
 }
 shortcuts.forEach(b=>b.addEventListener('click',()=>{const target=$(b.dataset.quick);if(target&&!target.disabled)target.click();syncShortcuts();}));
 const observer=new MutationObserver(syncShortcuts);
 ['undo','new','flip','end-options'].forEach(id=>observer.observe($(id),{attributes:true,attributeFilter:['disabled']}));
 syncShortcuts();
})();
