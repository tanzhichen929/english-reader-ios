// Keep compressed MP3 bytes for this page session only; decode only for playback.
export class Reader {
  constructor(onState) { this.onState = onState; this.sequence = 0; this.epoch = 0; this.cache = new Map(); this.pending = new Map(); }
  stop() {
    this.sequence++;
    globalThis.ReactNativeWebView?.postMessage(JSON.stringify({type:'stopPlayback'}));
    if (this.source) { this.source.onended = null; try { this.source.stop(); } catch {} this.source.disconnect(); this.source = null; }
    clearTimeout(this.timer);
    this.onState(null, 'idle');
  }
  cancelPreload() {
    this.epoch++;
    for (const request of this.pending.values()) request.controller.abort();
    this.pending.clear();
  }
  clear() {
    this.stop(); this.cancelPreload(); this.cache.clear();
    globalThis.ReactNativeWebView?.postMessage(JSON.stringify({type:'clearPlayback'}));
    const context = this.context; this.context = null;
    if (context) context.close().catch(() => {});
  }
  load(text, rate) {
    const key = JSON.stringify([text, rate]);
    if (this.cache.has(key)) return Promise.resolve(this.cache.get(key));
    if (this.pending.has(key)) return this.pending.get(key).promise;
    const controller = new AbortController(), epoch = this.epoch;
    const request = { controller };
    const timeout = setTimeout(() => controller.abort(), 45000);
    request.promise = (async () => {
      try {
        const response = await fetch(`/api/tts?${new URLSearchParams({text, rate: String(rate)})}`, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error('Speech request failed');
        const bytes = await response.arrayBuffer();
        if (!bytes.byteLength || controller.signal.aborted || epoch !== this.epoch) throw new Error('Cancelled or empty audio');
        this.cache.set(key, bytes);
        return bytes;
      } finally {
        clearTimeout(timeout);
        if (this.pending.get(key) === request) this.pending.delete(key);
      }
    })();
    this.pending.set(key, request);
    return request.promise;
  }
  async preload(texts, rate, progress) {
    this.cancelPreload();
    const epoch = this.epoch, unique = [...new Set(texts)];
    // Keep the whole current list, without the old 32MB decoded-audio eviction.
    const keys = new Set(unique.map(text => JSON.stringify([text, rate])));
    for (const key of this.cache.keys()) if (!keys.has(key)) this.cache.delete(key);
    let next = 0, ready = 0, failed = 0;
    const report = () => { if (epoch === this.epoch) progress({ready, failed, total: unique.length}); };
    report();
    const worker = async () => {
      while (epoch === this.epoch && next < unique.length) {
        const text = unique[next++];
        let success = false;
        for (let attempt = 0; attempt < 2 && epoch === this.epoch; attempt++) {
          try { await this.load(text, rate); success = true; break; } catch {}
        }
        if (epoch !== this.epoch) return;
        if (success) ready++; else failed++;
        report();
      }
    };
    await Promise.all(Array.from({length: Math.min(3, unique.length)}, worker));
  }
  async play(text, rate, item) {
    this.stop();
    const id = this.sequence, current = () => id === this.sequence;
    try {
      if (globalThis.ReactNativeWebView) {
        this.onState(item,'loading');
        await this.load(text,rate);
        if(!current())return;
        globalThis.receivePlayback = message => {
          if(!current() || message.id !== id)return;
          if(message.state==='idle' || message.state==='error'){this.stop();if(message.state==='error')this.onState(null,'error');}
          else this.onState(item,message.state);
        };
        globalThis.ReactNativeWebView.postMessage(JSON.stringify({type:'playback',id,text,rate}));
        return;
      }
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      const context = this.context ||= new Context();
      const resumed = context.resume(); // Called in the click gesture for Safari.
      this.onState(item, 'loading');
      this.timer = setTimeout(() => { if (current()) { this.stop(); this.onState(null, 'error'); } }, 45000);
      await resumed;
      if (!current()) return;
      const bytes = await this.load(text, rate);
      if (!current()) return;
      // decodeAudioData may detach its input; preserve the cached MP3 bytes.
      const buffer = await context.decodeAudioData(bytes.slice(0));
      if (!current()) return;
      clearTimeout(this.timer);
      const source = this.source = context.createBufferSource();
      source.buffer = buffer; source.connect(context.destination);
      source.onended = () => { if (current()) this.stop(); };
      source.start(); this.onState(item, 'playing');
    } catch { if (current()) { this.stop(); this.onState(null, 'error'); } }
  }
}
