import { createAudioPlayer, setAudioModeAsync, setIsAudioActiveAsync } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { Buffer } from 'buffer';
const folder = new Directory(Paths.cache, 'reader-audio');
const files = new Map<string,File>();
let player: ReturnType<typeof createAudioPlayer> | null = null;
let subscription: {remove():void} | null = null;
let generation = 0, serial = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
export function stopNative() {
  generation++; clearTimeout(timer); subscription?.remove(); subscription=null;
  player?.pause(); player?.remove(); player=null;
}
export function clearNative() {
  stopNative(); files.clear();
  if(folder.exists)folder.delete();
}
export function cacheNative(text:string,rate:number,audio:string) {
  folder.create({idempotent:true,intermediates:true});
  const key=JSON.stringify([text,rate]);
  files.get(key)?.delete();
  const file=new File(folder, `${++serial}.mp3`);
  file.write(new Uint8Array(Buffer.from(audio,'base64')));
  files.set(key,file);
}
export async function playNative(text:string,rate:number,report:(state:string)=>void) {
  stopNative(); const id=generation;
  try {
    const file=files.get(JSON.stringify([text,rate]));
    if(!file?.exists)throw Error('Audio cache missing');
    await setAudioModeAsync({playsInSilentMode:true,allowsRecording:false,shouldPlayInBackground:false,interruptionMode:'mixWithOthers'});
    await setIsAudioActiveAsync(true);
    if(id!==generation)return;
    const current=player=createAudioPlayer({uri:file.uri},{updateInterval:100});
    current.volume=1; current.muted=false;
    timer=setTimeout(()=>{if(id===generation){stopNative();report('error');}},15000);
    subscription=current.addListener('playbackStatusUpdate',status=>{
      if(id!==generation)return;
      if(status.didJustFinish){stopNative();report('idle');}
      else if(status.playing && status.currentTime>0){clearTimeout(timer);report('playing');}
    });
    current.play();
  } catch {if(id===generation){stopNative();report('error');}}
}
