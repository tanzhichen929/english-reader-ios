import { Buffer } from 'buffer';
export const VOICE = 'en-GB-SoniaNeural';
const TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
export interface Transport {
  hash: (text: string) => Promise<string>;
  uuid: () => string;
  socket: (url: string, headers: Record<string,string>) => WebSocket;
}
export function securityInput(now = Date.now()) {
  const seconds = Math.floor(now / 1000) + 11644473600;
  return (Math.floor(seconds / 300) * 300 * 10000000).toFixed(0) + TOKEN;
}
export function escapeXml(text: string) {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
}
export function readPath(headers: string) {
  return headers.split(/\r?\n/).find(line=>/^path\s*:/i.test(line))?.replace(/^path\s*:\s*/i,'').trim() || '';
}
export function parseAudioFrame(input: ArrayBuffer | ArrayBufferView) {
  const bytes = ArrayBuffer.isView(input)
    ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    : new Uint8Array(input);
  if (bytes.length < 2) throw new Error('Invalid audio frame');
  const offset = bytes[0] * 256 + bytes[1] + 2;
  if (offset > bytes.length) throw new Error('Invalid audio header');
  // Protocol headers are ASCII. Do not rely on Buffer/TypedArray species:
  // Hermes can return Uint8Array from Buffer.subarray(), whose toString()
  // produces comma-separated byte values instead of decoded header text.
  let headers = '';
  for (let i = 2; i < offset; i++) headers += String.fromCharCode(bytes[i]);
  return { path: readPath(headers), payload: Buffer.from(bytes.slice(offset)) };
}
export async function synthesize(text: string, rate: number, transport: Transport, signal: AbortSignal): Promise<string> {
  if (!text.trim() || text.length > 12000 || ![0.8,1,1.2].includes(rate)) throw new Error('Invalid speech input');
  const digest = (await transport.hash(securityInput())).toUpperCase();
  if (signal.aborted) throw new Error('Cancelled');
  const id = () => transport.uuid().replace(/-/g,'');
  const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TOKEN}&Sec-MS-GEC=${digest}&Sec-MS-GEC-Version=1-143.0.3650.75&ConnectionId=${id()}`;
  return new Promise((resolve,reject) => {
    const socket = transport.socket(url, {
      Origin:'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
      'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
      'Accept-Language':'en-US,en;q=0.9', Cookie:`muid=${id().toUpperCase()};`,
      'Cache-Control':'no-cache', Pragma:'no-cache'
    });
    let done=false;
    const chunks: Buffer[]=[];
    const frames: string[]=[];
    const finish=(error?: Error) => {
      if(done)return; done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);
      socket.onopen=null;socket.onmessage=null;socket.onerror=null;socket.onclose=null;
      try{socket.close()}catch{}
      if(error)reject(error);else if(chunks.length)resolve(Buffer.concat(chunks).toString('base64'));else reject(new Error('No Microsoft audio received: '+frames.join(' | ')));
    };
    const abort=()=>finish(new Error('Cancelled'));
    const timer=setTimeout(()=>finish(new Error('Microsoft speech timeout')),40000);
    signal.addEventListener('abort',abort,{once:true});
    socket.binaryType='arraybuffer';
    socket.onopen=()=>{
      const timestamp=new Date().toUTCString().replace('GMT','GMT+0000 (Coordinated Universal Time)');
      const percent=Math.round((rate-1)*100);
      socket.send(`X-Timestamp:${timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${JSON.stringify({context:{synthesis:{audio:{metadataoptions:{sentenceBoundaryEnabled:'false',wordBoundaryEnabled:'false'},outputFormat:'audio-24khz-48kbitrate-mono-mp3'}}}})}\r\n`);
      socket.send(`X-RequestId:${id()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${timestamp}Z\r\nPath:ssml\r\n\r\n<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${VOICE}'><prosody pitch='+0Hz' rate='${percent>=0?'+':''}${percent}%' volume='+0%'>${escapeXml(text)}</prosody></voice></speak>`);
    };
    socket.onmessage=event=>{
      try {
        if(typeof event.data==='string') {
          const path=readPath(event.data);
          if(frames.length<8)frames.push('text:'+path);
          if(path==='turn.end') finish();
          return;
        }
        const frame=parseAudioFrame(event.data as ArrayBuffer);
        if(frames.length<8)frames.push('binary:'+frame.path+':'+frame.payload.length);
        if(frame.path==='audio' && frame.payload.length) chunks.push(frame.payload);
      }catch(error){finish(error instanceof Error?error:new Error('Invalid audio'))}
    };
    socket.onerror=event=>finish(new Error('Microsoft connection: '+((event as unknown as {message?:string}).message || 'network error')));
    socket.onclose=event=>finish(new Error('Microsoft closed connection: '+event.code+' '+event.reason));
    if(signal.aborted)abort();
  });
}



