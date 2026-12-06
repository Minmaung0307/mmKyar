importScripts('engine.js?v=22');
onmessage=e=>{
 const {token,state,level}=e.data;
 try{
  const move=Kyar.choose(state,level,{onProgress:(move,depth)=>postMessage({token,move,depth,progress:true})});
  postMessage({token,move,done:true});
 }catch(err){postMessage({token,error:String(err?.message||err),done:true});}
};
