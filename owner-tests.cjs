'use strict';
// Run with Node.js 22+: no private production key is required.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
global.V={};global.self=globalThis;
const {publicKey,privateKey}=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
V.OWNER_PUBLIC=publicKey.export({format:'jwk'});V.OWNER_KEY_ID='test-only';
const token=privateKey.export({format:'jwk'}).d;
require('./math.js');require('./ui.js');require('./admin-auth.js');require('./admin.js');
const A=V.OwnerAuth;let checks=0;
async function test(name,fn){await fn();checks++;console.log('PASS '+name);}
const makeApp=()=>({S:{room:'test'},level:1,net:{myId:()=> 'owner-id',players:2,remotes:new Map()},hud:{say(){}},panel:{open:false},loco:{headW:[0,1,0],rigYaw:0}});
(async()=>{
 const key=await A.importToken(token),signed=await A.sign(key,'test','owner-id','message',['HELLO']);
 await test('owner token imports as a nonextractable private key',async()=>{assert(!key.extractable);assert(await A.checkKey(key));});
 await test('valid signed command passes verification',async()=>assert(await A.verify(signed,'test','owner-id')));
 await test('changing the command payload fails verification',async()=>assert(!await A.verify({...signed,args:['CHANGED']},'test','owner-id')));
 await test('cross-room and sender impersonation fail',async()=>{assert(!await A.verify(signed,'another','owner-id'));assert(!await A.verify(signed,'test','different'));});
 await test('expired and future commands are rejected',async()=>{assert(!await A.verify(signed,'test','owner-id',signed.ts+23000));assert(!await A.verify(signed,'test','owner-id',signed.ts-9000));});
 await test('forged signature rejected',async()=>assert(!await A.verify({...signed,sig:'A'.repeat(86)},'test','owner-id')));
 await test('different private credential cannot authorize this build',async()=>{const foreign=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'}).d;await assert.rejects(A.importToken(foreign));});
 await test('command schema rejects unsafe / unknown arguments',async()=>{assert(!A.validArgs('warp',[4,'spawn',0,0,0]));assert(!A.validArgs('warp',[1,'point',NaN,0,0]));assert(!A.validArgs('audio',['arbitrary-url']));assert(!A.validArgs('message',['a'.repeat(73)]));assert(!A.validArgs('unknown',[]));});
 await test('computer code alone cannot unlock owner mode',async()=>{const o=new V.OwnerConsole(makeApp());A.storage=async()=>null;assert(!await o.unlock('OISH54T6'));assert(!o.unlocked);});
 await test('verified key and correct computer code both required',async()=>{const o=new V.OwnerConsole(makeApp());A.storage=async()=>key;assert(!await o.unlock('INVALID'));assert(await o.unlock('OISH54T6'));assert(o.unlocked);o.lock();assert(!o.unlocked);assert(!await o.emit('message',['HI']));});
 await test('local verified commands broadcast and apply once',async()=>{const o=new V.OwnerConsole(makeApp());A.storage=async()=>key;await o.unlock('OISH54T6');assert(await o.emit('message',['TEST']));assert.equal(o.packets().length,1);let count=0;o.drain(0,()=>count++);o.accept(o.out[0]);o.drain(1,()=>count++);assert.equal(count,1);});
 await test('remote verification accepts legitimate sender, blocks tampering and replay',async()=>{
  const app=makeApp(),o=new V.OwnerConsole(app);
  app.net.remotes.set('owner-id',{x:{ad:[signed,{...signed,id:'B'.repeat(22),args:['FAKE']}]}});o.poll(1000);
  for(let i=0;i<50&&o.inflight.size;i++)await new Promise(r=>setTimeout(r,5));
  let count=0;o.drain(1000,c=>{assert.equal(c.args[0],'HELLO');count++;});o.poll(2000);o.drain(2000,()=>count++);assert.equal(count,1);
 });
 await test('monster action routed to current-level authority only',async()=>{
  const a=makeApp(),o=new V.OwnerConsole(a),c=await A.sign(key,'test','owner-id','monster',[1,'mimic']);o.accept(c);o.drain(0,()=>{});let n=0;o.drainWorld('other','owner-id',()=>n++);assert.equal(n,0);
  const c2=await A.sign(key,'test','owner-id','monster',[1,'mimic']);o.accept(c2);o.drain(0,()=>{});o.drainWorld('owner-id','owner-id',()=>n++);assert.equal(n,1);
 });
 await test('global teleport requires a second confirmation click',async()=>{
  const panel=Object.create(V.OwnerPanel.prototype),app=makeApp();const sent=[];panel.app=app;panel.owner={emit:(k,v)=>sent.push([k,v])};panel.page='global';panel.confirm=null;
  const row=panel.items()[0];row.act();assert.equal(sent.length,0);row.act();assert.equal(sent.length,1);assert.equal(sent[0][0],'warp');
 });
 await test('all owner menu pages fit the in-headset panel',async()=>{
  const panel=Object.create(V.OwnerPanel.prototype);panel.app=makeApp();panel.owner={};for(const page of ['home','spawn','teleport','global','events','audio','sounds','messages']){panel.page=page;const rows=panel.items();assert(rows.length>0);assert(rows.at(-1).y+53<625);}
 });
 await test('room change clears pending and outgoing commands',async()=>{const o=new V.OwnerConsole(makeApp());o.out=[signed];o.pending=[signed];o.changeRoom();assert.equal(o.out.length,0);assert.equal(o.pending.length,0);});
 console.log('TOTAL '+checks+' PASSED');
})().catch(e=>{console.error(e);process.exitCode=1;});
