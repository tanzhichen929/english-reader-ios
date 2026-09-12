import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeXml,securityInput,synthesize } from '../src/edge';
test('SSML input is escaped',()=>assert.equal(escapeXml('<word & "test">'), '&lt;word &amp; &quot;test&quot;&gt;'));
test('security hash input is stable within a five-minute window',()=>assert.equal(securityInput(1700000100000),securityInput(1700000101000)));
test('invalid speech cannot connect',async()=>{
 await assert.rejects(synthesize('test',9,{hash:async()=>'',uuid:()=>'',socket:()=>{throw Error('Should not connect')}},new AbortController().signal),/Invalid/);
});
