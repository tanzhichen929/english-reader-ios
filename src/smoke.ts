// Used only by the simulator test build; disabled in the distributed IPA.
export const smokeScript = `
(function(){
 if(window.__smokeStarted)return;window.__smokeStarted=true;
 const send=(data)=>window.ReactNativeWebView.postMessage(JSON.stringify({type:'smoke',...data}));
 const start=Date.now();let clicked=false,playingAt=0;
 window.addEventListener('error',e=>send({state:'failed',error:e.message}));
 window.addEventListener('unhandledrejection',e=>send({state:'failed',error:String(e.reason)}));
 send({state:'started'});
 const text=document.querySelector('#text');
 if(!text){send({state:'failed',error:'Input UI missing'});return;}
 text.value='apple';
 text.dispatchEvent(new Event('input',{bubbles:true}));
 document.querySelector('#generate').click();
 const timer=setInterval(()=>{
  const progress=document.querySelector('#preload-status')?.textContent || '';
  const status=document.querySelector('#status')?.textContent || '';
  if(progress.includes('已全部就绪') && !clicked){clicked=true;document.querySelector('.item').click();}
  if(document.querySelector('.playing') && !playingAt)playingAt=Date.now();
  if(playingAt && !document.querySelector('.playing') && !status){clearInterval(timer);send({state:'passed',progress,playback:true,completed:true,elapsedMs:Date.now()-playingAt});return;}
  if(progress.includes('失败') || status.includes('失败') || status.includes('Microsoft') || Date.now()-start>100000){clearInterval(timer);send({state:'failed',progress,status});}
 },100);
})();true;
`;
