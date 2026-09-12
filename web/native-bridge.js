const initialStorage = window.__readerStorage || {};
const waiters = new Map();
let nextRequest = 0;
window.receiveSpeech = message => {
  const waiter = waiters.get(message.id);
  if (!waiter) return;
  waiter.finish();
  if (message.error) { window.lastSpeechError = message.error; waiter.reject(new Error(message.error)); }
  else {
    const binary = atob(message.audio);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0)).buffer;
    waiter.resolve({ok:true,arrayBuffer:async()=>bytes});
  }
};
export function nativeFetch(url, options) {
  const params = new URL(url,'https://local.invalid').searchParams;
  return new Promise((resolve,reject)=>{
    const id=String(++nextRequest);
    const cancel=()=>{window.ReactNativeWebView.postMessage(JSON.stringify({type:'cancel',id}));finish();reject(new Error('Cancelled'));};
    const timer=setTimeout(cancel,45000);
    const finish=()=>{clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);waiters.delete(id);};
    waiters.set(id,{resolve,reject,finish});
    options.signal?.addEventListener('abort',cancel,{once:true});
    if(options.signal?.aborted){cancel();return;}
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'speech',id,text:params.get('text'),rate:Number(params.get('rate'))}));
  });
}
export function read(key,fallback){return initialStorage[key] || fallback;}
export function save(key,value){initialStorage[key]=value;window.ReactNativeWebView.postMessage(JSON.stringify({type:'save',key,value}));return true;}
export function lines(text){return text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);}

