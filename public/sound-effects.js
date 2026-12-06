(function(){'use strict';let enabled=true,voice=false,ctx;try{enabled=localStorage.getItem('kyar-sound')!=='off';voice=localStorage.getItem('kyar-voice')!=='off';}catch{}const language='en';let voicesReady=false;let endgameTimer=null;let promotionTimer=null;let endgameLocked=false;let voiceGeneration=0;let activeUtterance=null;const english={capture:'Capture!',kingCapture:'King captures!',promote:'King crowned!',win:'You win! Congratulations!',lose:'Game over. Better luck next time!',draw:"It's a draw! Well played!"};function audio(){if(!enabled)return null;try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume().catch(()=>{});return ctx;}catch{return null;}}function tone(c,t,f,d,g=.04){const o=c.createOscillator(),v=c.createGain();o.type='triangle';o.frequency.value=f;v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(g,t+.01);v.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(v);v.connect(c.destination);o.start(t);o.stop(t+d+.02);}function cancelSpeech(){voiceGeneration++;if(endgameTimer){clearTimeout(endgameTimer);endgameTimer=null;}try{window.speechSynthesis?.cancel();}catch{}activeUtterance=null;}
function speak(label,priority=false){
 if(!voice||!enabled||!('speechSynthesis' in window))return;
 if(endgameLocked&&!priority)return;
 try{
  const synth=window.speechSynthesis;
  cancelSpeech();
  const generation=voiceGeneration;
  const voices=synth.getVoices();
  const selected=voices.find(v=>v.lang.toLowerCase()==='en-us')||voices.find(v=>v.lang.toLowerCase().startsWith('en'));
  const parts=priority?label.match(/[^.!?]+[.!?]*/g)?.map(x=>x.trim()).filter(Boolean)||[label]:[label];
  let index=0;
  function next(){
   if(generation!==voiceGeneration||!enabled||!voice)return;
   if(index>=parts.length){activeUtterance=null;return;}
   const utterance=new SpeechSynthesisUtterance(parts[index++]);
   activeUtterance=utterance;
   if(selected)utterance.voice=selected;
   utterance.lang='en-US';utterance.rate=.9;utterance.pitch=1;utterance.volume=1;
   utterance.onend=()=>{if(generation===voiceGeneration)next();};
   utterance.onerror=()=>{if(generation===voiceGeneration)next();};
   synth.speak(utterance);
  }
  next();
 }catch(e){console.warn('Voice playback unavailable:',e);}
}
function prime(){if(!enabled)return;const c=audio();if(c){try{const silent=c.createBufferSource();silent.buffer=c.createBuffer(1,1,c.sampleRate);silent.connect(c.destination);silent.start(0);}catch{}}if('speechSynthesis'in window){try{speechSynthesis.getVoices();voicesReady=true;}catch{}}}
// Browsers require an actual user gesture before audio playback. Prime early on the first touch/click/key.
['pointerdown','touchstart','keydown'].forEach(type=>document.addEventListener(type,prime,{capture:true,once:true,passive:true}));
if('speechSynthesis'in window){try{speechSynthesis.addEventListener('voiceschanged',()=>{voicesReady=true;});speechSynthesis.getVoices();}catch{}}
function play(type,count=1){if(endgameLocked)return;const c=audio();if(!c){const fallback=english[type];if(fallback)speak(fallback);return;}const t=c.currentTime+.01;if(type==='move'){tone(c,t,215,.07);tone(c,t+.05,160,.07);}else if(type==='capture'||type==='kingCapture'){for(let i=0;i<Math.min(count,6);i++){tone(c,t+i*.12,360,.08,.05);tone(c,t+i*.12+.04,190,.09);}}else{const notes=type==='promote'?[392,494,587,784]:type==='win'?[392,494,587,784,988]:type==='lose'?[420,330,245]:[330,392,330];notes.forEach((n,i)=>tone(c,t+i*.13,n,.23));}let label=english[type];if(type==='capture'&&count>1)label=({2:'Double capture!',3:'Triple capture!',4:'Four captures!',5:'Five captures!',6:'Six captures!'}[count]||count+' captures!');if(label)speak(label);}function move(before,m,after){const count=m.hits?.length||0;const promoted=before.b[m.path[0]]<=2&&after.b[m.path.at(-1)]>2;play(count?(before.b[m.path[0]]>2?'kingCapture':'capture'):'move',count);if(promotionTimer)clearTimeout(promotionTimer);if(promoted)promotionTimer=setTimeout(()=>{promotionTimer=null;play('promote');},Math.max(220,count*120+100));}function endgame(type){if(!['win','lose','draw'].includes(type))return;endgameLocked=true;cancelSpeech();if(promotionTimer){clearTimeout(promotionTimer);promotionTimer=null;}if(endgameTimer)clearTimeout(endgameTimer);const c=audio();if(c){const t=c.currentTime+.01;const notes=type==='win'?[392,494,587,784,988]:type==='lose'?[420,330,245]:[330,392,330];notes.forEach((n,i)=>tone(c,t+i*.13,n,.23));}if(!enabled||!voice)return;endgameTimer=setTimeout(()=>{endgameTimer=null;speak(english[type],true);},700);}
function reset(){endgameLocked=false;cancelSpeech();if(promotionTimer){clearTimeout(promotionTimer);promotionTimer=null;}}function update(){const b=document.getElementById('sound'),v=document.getElementById('voice-sound');if(b)b.textContent=enabled?'🔊 အသံ ●':'🔇 အသံ ○';if(v)v.textContent=voice?'🗣 Voice ●':'🗣 Voice ○';}function toggle(){enabled=!enabled;try{localStorage.setItem('kyar-sound',enabled?'on':'off');}catch{}if(!enabled)cancelSpeech();update();if(enabled){prime();play('move');}}function toggleVoice(){voice=!voice;try{localStorage.setItem('kyar-voice',voice?'on':'off');}catch{}update();if(!voice)cancelSpeech();else if(!endgameLocked)speak('Voice enabled!');}window.KyarSound={play,move,endgame,reset,toggle,toggleVoice,update};document.addEventListener('DOMContentLoaded',update);})();