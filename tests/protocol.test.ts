import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeXml,securityInput,synthesize,readPath,parseAudioFrame } from '../src/edge';
test('SSML input is escaped',()=>assert.equal(escapeXml('<word & "test">'), '&lt;word &amp; &quot;test&quot;&gt;'));
test('security hash input is stable within a five-minute window',()=>assert.equal(securityInput(1700000100000),securityInput(1700000101000)));
test('invalid speech cannot connect',async()=>{
 await assert.rejects(synthesize('test',9,{hash:async()=>'',uuid:()=>'',socket:()=>{throw Error('Should not connect')}},new AbortController().signal),/Invalid/);
});

test('response path accepts whitespace and header casing',()=>{assert.equal(readPath('Content-Type:audio/mpeg\r\nPath: audio\r\n'),'audio');assert.equal(readPath('path:turn.end'),'turn.end');});


test('audio frame parsing works with ordinary Uint8Array, preserving exact MP3 bytes',()=>{
 const header=Buffer.from('X-RequestId:test\r\nContent-Type:audio/mpeg\r\nPath:audio\r\n');
 const audio=Uint8Array.from([255,243,68,192,0,13,10,255]);
 const frame=new Uint8Array(2+header.length+audio.length);
 frame[0]=header.length>>8;frame[1]=header.length&255;frame.set(header,2);frame.set(audio,2+header.length);
 assert.equal(frame.subarray(2,2+header.length).toString().includes('Path'),false);
 const parsed=parseAudioFrame(frame);
 assert.equal(parsed.path,'audio');assert.deepEqual([...parsed.payload],[...audio]);
 const padded=new Uint8Array(frame.length+7);padded.set(frame,3);
 assert.deepEqual([...parseAudioFrame(padded.subarray(3,3+frame.length)).payload],[...audio]);
 assert.equal(parseAudioFrame(frame.buffer).path,'audio');
});
test('malformed binary headers are rejected',()=>{
 assert.throws(()=>parseAudioFrame(new Uint8Array([0])),/Invalid audio frame/);
 assert.throws(()=>parseAudioFrame(new Uint8Array([0,20,1])),/Invalid audio header/);
});
