import test from 'node:test';
import assert from 'node:assert/strict';
import { Reader } from '../web/tts.js';
import { lines } from '../web/storage.js';
function setup() {
  const sources = [], requests = [];
  globalThis.AudioContext = class {
    resume(){return Promise.resolve()}
    close(){this.closed=true;return Promise.resolve()}
    decodeAudioData(){return Promise.resolve({length:24000,numberOfChannels:1})}
    createBufferSource(){ const source={connect(){},disconnect(){},start(){this.started=true},stop(){this.stopped=true}}; sources.push(source); return source; }
  };
  globalThis.fetch = async (url,options) => { requests.push({url,options}); return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}; };
  return {sources,requests};
}
test('each non-empty line remains whole', () => {
  assert.deepEqual(lines('apple\r\n\n take part in \nHow are you today?\napple'), ['apple','take part in','How are you today?','apple']);
});
test('repeat uses memory, rates are separate, exit clears cache', async () => {
  const {sources,requests}=setup();
  const reader=new Reader(()=>{});
  await reader.play('apple',1,'one');
  await reader.play('apple',1,'two');
  assert.equal(requests.length,1);
  assert.ok(sources[0].stopped);
  await reader.play('apple',0.8,'three');
  assert.equal(requests.length,2);
  assert.equal(reader.cache.size,2);
  reader.clear();
  assert.equal(reader.cache.size,0);

  await reader.play('apple',1,'four');
  assert.equal(requests.length,3);
  reader.clear();
});
test('late response from previous click cannot start old speech', async () => {
  const {sources}=setup();
  let resolveOld, state;
  globalThis.fetch=(url)=> url.includes('old') ? new Promise(resolve=>resolveOld=resolve) : Promise.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  const reader=new Reader((item,phase)=>state={item,phase});
  const old=reader.play('old',1,'old');
  await Promise.resolve();
  await reader.play('new',1,'new');
  resolveOld({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  await old;
  assert.equal(sources.length,1);
  assert.deepEqual(state,{item:'new',phase:'playing'});
  assert.equal(reader.cache.size,2);
  sources[0].onended();
  assert.deepEqual(state,{item:null,phase:'idle'});
  reader.clear();
});

test('preload fills all unique items with bounded concurrency, then playback makes no request', async () => {
  setup();
  let active=0, peak=0, calls=0;
  globalThis.fetch=async()=>{
    calls++; active++; peak=Math.max(peak,active);
    await new Promise(resolve=>setTimeout(resolve,5)); active--;
    return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};
  };
  let progress;
  const reader=new Reader(()=>{});
  await reader.preload(['a','b','c','d','a'],1,p=>progress=p);
  assert.equal(calls,4); assert.ok(peak<=3);
  assert.deepEqual(progress,{ready:4,failed:0,total:4});
  await reader.play('d',1,'d'); assert.equal(calls,4);
  await reader.preload(['a'],0.8,()=>{}); assert.equal(calls,5);
  assert.equal(reader.cache.size,1);
  reader.clear();
});
test('failed preloads retry once and never report all ready', async()=>{
  setup(); let calls=0, progress;
  globalThis.fetch=async()=>{calls++;return {ok:false}};
  const reader=new Reader(()=>{});
  await reader.preload(['a'],1,p=>progress=p);
  assert.equal(calls,2);
  assert.deepEqual(progress,{ready:0,failed:1,total:1});
  reader.clear();
});
test('clear prevents an unfinished preload from repopulating cache', async()=>{
  setup(); let finish;
  globalThis.fetch=()=>new Promise(resolve=>finish=resolve);
  const reader=new Reader(()=>{});
  const loading=reader.preload(['a'],1,()=>{});
  reader.clear();
  finish({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
  await loading;
  assert.equal(reader.cache.size,0);
});


test('native playback uses cached speech and ignores stale playback callbacks', async()=>{
  setup(); const messages=[]; let state;
  globalThis.ReactNativeWebView={postMessage:s=>messages.push(JSON.parse(s))};
  try {
    const reader=new Reader((item,phase)=>state={item,phase});
    await reader.play('apple',1,'first');
    const first=messages.find(m=>m.type==='playback');
    assert.ok(first);
    assert.equal(reader.context,undefined);
    globalThis.receivePlayback({id:first.id,state:'playing'});
    assert.deepEqual(state,{item:'first',phase:'playing'});
    await reader.play('pear',1,'last');
    globalThis.receivePlayback({id:first.id,state:'idle'});
    assert.deepEqual(state,{item:'last',phase:'loading'});
    const last=messages.filter(m=>m.type==='playback').at(-1);
    globalThis.receivePlayback({id:last.id,state:'playing'});
    globalThis.receivePlayback({id:last.id,state:'idle'});
    assert.deepEqual(state,{item:null,phase:'idle'});
    reader.clear();
    assert.equal(messages.at(-1).type,'clearPlayback');
  } finally {delete globalThis.ReactNativeWebView;delete globalThis.receivePlayback;}
});
