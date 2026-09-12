import { createHash,randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import { synthesize } from '../src/edge';
async function main() { const controller=new AbortController();
const audio=await synthesize('How are you today?',1,{
  hash:async text=>createHash('sha256').update(text).digest('hex'),uuid:randomUUID,
  socket:(url,headers)=>new WebSocket(url,{headers}) as unknown as globalThis.WebSocket
},controller.signal);
if(Buffer.from(audio,'base64').length<1000)throw new Error('No MP3');
console.log('Direct Microsoft protocol returned '+Buffer.from(audio,'base64').length+' MP3 bytes');

}
main().catch(error=>{console.error(error);process.exitCode=1});

