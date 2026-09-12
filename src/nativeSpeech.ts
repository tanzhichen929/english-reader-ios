import * as Crypto from 'expo-crypto';
import { synthesize } from './edge';
// React Native supports native HTTP headers as its third WebSocket argument.
// The DOM WebSocket declaration exposed by Expo does not include this extension.
const NativeWebSocket = WebSocket as unknown as {
  new(url: string, protocols: string[] | undefined, options: {headers: Record<string,string>}): WebSocket;
};
export function requestSpeech(text: string, rate: number, signal: AbortSignal) {
  return synthesize(text,rate,{
    hash: value=>Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,value),
    uuid: ()=>Crypto.randomUUID(),
    socket: (url,headers)=>new NativeWebSocket(url,undefined,{headers}),
  },signal);
}
