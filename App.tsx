import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { setAudioModeAsync } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { cacheNative, clearNative, playNative, stopNative } from './src/nativePlayer';
import { requestSpeech } from './src/nativeSpeech';
import { html } from './src/generated-web';
import { smokeScript } from './src/smoke';
const SMOKE = process.env.EXPO_PUBLIC_IOS_SMOKE_TEST === '1';
const configureAudio = () => setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, shouldPlayInBackground: false, interruptionMode: 'mixWithOthers' });
const KEYS = ['reader.text','reader.rate'];
export default function App() {
  const web = useRef<WebView>(null);
  const requests = useRef(new Map<string,AbortController>());
  const [source,setSource] = useState<{html:string}|null>(null);
  const [audioError,setAudioError] = useState(false);
  const storageQueue = useRef(Promise.resolve());
  const cancelAll=()=>{for(const c of requests.current.values())c.abort();requests.current.clear();};
  useEffect(()=>{
    let mounted=true; clearNative();
    Promise.all([AsyncStorage.multiGet(KEYS), configureAudio()]).then(([entries])=>{
      if(mounted)setSource({html:html.replace('__INITIAL_STORAGE__',JSON.stringify(Object.fromEntries(entries.map(([k,v])=>[k,v??'']))).replace(/</g,'\\u003c'))});
    }).catch(()=>{if(mounted)setAudioError(true)});
    const subscription=AppState.addEventListener('change',state=>{
      if(state==='background') { cancelAll();clearNative();web.current?.injectJavaScript('window.readerLifecycle?.("background");true;'); }
      if(state==='active') void configureAudio().then(()=>web.current?.injectJavaScript('window.readerLifecycle?.("active");true;')).catch(()=>setAudioError(true));
    });
    return()=>{mounted=false;subscription.remove();cancelAll();clearNative()};
  },[]);
  const onMessage=async(event:WebViewMessageEvent)=>{
    let message;
    try { message=JSON.parse(event.nativeEvent.data); } catch { return; }
    if(SMOKE && message.type==='smoke'){await AsyncStorage.setItem('reader.smoke',JSON.stringify(message));return;}
    if(message.type==='save' && KEYS.includes(message.key) && typeof message.value==='string') {
      storageQueue.current=storageQueue.current.then(()=>AsyncStorage.setItem(message.key,message.value)).catch(()=>{});return;
    }
    if(message.type==='stopPlayback'){stopNative();return;}
    if(message.type==='clearPlayback'){clearNative();return;}
    if(message.type==='playback' && typeof message.text==='string' && typeof message.rate==='number' && typeof message.id==='number'){
      void playNative(message.text,message.rate,state=>web.current?.injectJavaScript(`window.receivePlayback?.(${JSON.stringify({id:message.id,state})});true;`));return;
    }
    if(message.type==='cancel'){requests.current.get(message.id)?.abort();return;}
    if(message.type!=='speech'||typeof message.id!=='string'||typeof message.text!=='string'||typeof message.rate!=='number')return;
    if(requests.current.has(message.id)||requests.current.size>=6)return;
    const controller=new AbortController();requests.current.set(message.id,controller);
    try {
      const audio=await requestSpeech(message.text,message.rate,controller.signal);
      if(!controller.signal.aborted){cacheNative(message.text,message.rate,audio);web.current?.injectJavaScript(`window.receiveSpeech(${JSON.stringify({id:message.id,audio})});true;`);}
    } catch (error) {
      if(!controller.signal.aborted)web.current?.injectJavaScript(`window.receiveSpeech(${JSON.stringify({id:message.id,error:error instanceof Error?error.message:'无法获取微软语音，请重试。'})});true;`);
    } finally {requests.current.delete(message.id);}
  };
  return <SafeAreaProvider><SafeAreaView style={styles.container} edges={['top','bottom']}>
    {audioError?<Text>{'音频初始化失败，请重新打开 App。'}</Text>:source?<WebView ref={web} source={source} originWhitelist={['*']} onMessage={onMessage}
      onLoadEnd={()=>{if(SMOKE)web.current?.injectJavaScript(smokeScript)}}
      javaScriptEnabled mediaPlaybackRequiresUserAction={false} allowsInlineMediaPlayback
      onShouldStartLoadWithRequest={request=>request.url==='about:blank'||request.url.startsWith('about:blank#')}
      onContentProcessDidTerminate={()=>{cancelAll();web.current?.reload()}}
      style={styles.container}/>:<View style={styles.container}/>}
  </SafeAreaView></SafeAreaProvider>;
}
const styles=StyleSheet.create({container:{flex:1,backgroundColor:'#f4f6fc'}});

