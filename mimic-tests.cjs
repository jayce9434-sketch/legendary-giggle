// Offline smoke/regression tests: node mimic-tests.cjs
'use strict';
const assert = require('node:assert/strict');
global.self = globalThis;
let seed=27812;
Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
for (const f of ['math','world','vents','poolrooms','loco','lines','ears','mimic','net']) require('./'+f+'.js');
const M=V.m;
let checks=0;
function test(name,fn){fn();checks++;console.log('PASS '+name);}
const intents = text => V.understand(text).intents;
test('recognizes greetings plus microphone questions',()=>assert(intents('Hey, can you hear me?').includes('hear')));
test('normalizes curly apostrophes and understands location requests',()=>assert(intents("Where’s the door?").includes('place_door')));
test('keeps movement requests separate from wait/negative commands',()=>{
  assert(intents('Could you come with me?').includes('command'));
  assert(intents('Wait for me!').includes('wait'));
  assert(!intents('Wait for me!').includes('command'));
  assert(intents("Please stop following me.").includes('leave'));
  assert(!intents("Please don't follow me.").includes('command'));
});
test('distinguishes discussion about the NPC from direct accusation',()=>{
  assert(intents('Are you the mimic?').includes('direct_accuse'));
  assert(!intents('There is a mimic over there.').includes('direct_accuse'));
});
test('duplicate display names are ambiguous, not unique identities',()=>{
  const i=V.understand('Vorm 123',['ВОРМ123','ВОРМ123']).intents;
  assert(i.includes('ambiguous_name'));assert(!i.includes('name'));
});
const w=V.buildWorld();
function brain(){
  const b=new V.MimicBrain(w,V.MIMIC_LINES);b.puppet=new V.Puppet(w);b.puppet.spawn(w.spawn[0],w.spawn[2],0);
  b.puppet.update(1/72,null,0,null,0);b.state='disguise';b.age=10;b.nextChatter=999;b.arrived=true;b.name='VORM123';return b;
}
function player(b,id,x,z,talking=false){
  const mh=b.myHead();const head=[mh[0]+x,mh[1],mh[2]+z];
  const yaw=Math.atan2(-(mh[0]-head[0]),-(mh[2]-head[2]));
  return {id,name:'VORM123',head,headQ:M.qyaw(yaw),hands:[[head[0]-.25,head[1]-.3,head[2]],[head[0]+.25,head[1]-.3,head[2]]],speed:0,handSpeed:0,talking,events:[]};
}
function ev(seq,text,to='mimic'){return {seq,intents:intents(text),age:200,sev:0,dur:1,peak:.05,to};}
test('separate simultaneous questions get targeted replies, duplicates ignored',()=>{
  const b=brain(),a=player(b,'a',0,-3),c=player(b,'c',4,0);
  a.events=[ev(4,'Can you hear me?')];c.events=[ev(4,'Where are you?')];
  b.update(1/72,10000,[a,c]);
  assert(b.queue.some(q=>q.recipient==='a'&&['yeah','yes'].includes(q.id)));
  assert(b.queue.some(q=>q.recipient==='c'&&q.id==='im_right_here'));
  const n=b.queue.length;b.update(1/72,10020,[a,c]);assert.equal(b.queue.length,n);
});
test('a different player talking to a friend cannot override current conversation',()=>{
  const b=brain(),a=player(b,'a',0,-3),c=player(b,'c',4,0);
  a.events=[ev(1,'Can you hear me?')];c.events=[ev(1,'Follow me','other')];
  b.update(1/72,10000,[a,c]);
  assert.equal(b.conv.id,'a');assert(!b.queue.some(q=>q.recipient==='c'));assert.notEqual(b.buddy,'c');
});
test('unrelated distant voice does not starve a reply',()=>{
  const b=brain(),a=player(b,'a',0,-3),c=player(b,'c',29,0,true);
  a.events=[ev(1,'Can you hear me?')];
  b.update(1/72,10000,[a,c]);b.update(1/72,12000,[a,c]);
  assert(b.line);assert.equal(b.line.to,'a');
});
test('follow-up expectation cannot be stolen by another speaker',()=>{
  const b=brain(),a=player(b,'a',0,-3),c=player(b,'c',4,0);
  b.players=[a,c];b.speakNow('so_guess_what',10000,'a');assert.equal(b.expects.a.to,'a');
  b.consumeSpeech(c,ev(1,'Yes'),13000,[a,c]);
  assert(b.expects.a);assert(!b.queue.some(q=>q.recipient==='c'&&['pickle','rory','claudes_plan'].includes(q.id)));
});
test('specific question beats generic greeting in same utterance',()=>{
  const b=brain(),a=player(b,'a',0,-3);b.consumeSpeech(a,ev(1,'Hey, can you hear me?'),10000,[a]);
  assert(['yes','yeah'].includes(b.queue[0].id));
});
test('stop and follow commands change the correct movement state',()=>{
  const b=brain(),a=player(b,'a',0,-5);b.consumeSpeech(a,ev(1,'Come with me'),10000,[a]);
  assert.equal(b.buddy,'a');assert(b.followUntil>10000);
  b.consumeSpeech(a,ev(2,'Wait for me'),11000,[a]);assert(b.waitUntil>11000);
  b.consumeSpeech(a,ev(3,'Please stop following me'),12000,[a]);assert.equal(b.followUntil,0);
});
test('out-of-order event sequence is handled once per speaker',()=>{
  const b=brain(),a=player(b,'a',0,-3);
  b.consumeSpeech(a,ev(5,'Hello'),10000,[a]);b.consumeSpeech(a,ev(3,'Can you hear me?'),10001,[a]);
  assert.equal(b.seenSpeech.get('a').size,2);const n=b.queue.length;b.consumeSpeech(a,ev(3,'Can you hear me?'),10002,[a]);assert.equal(b.queue.length,n);
});
test('stale network pose cannot overwrite newer speech metadata',()=>{
  const n=new V.Net({room:'test',name:'x',color:'#ffffff'});
  let pose=new Array(29).fill(0);pose[6]=pose[13]=pose[20]=1;
  n.pose('a',20,pose,{lv:2,e:[{s:2}]});n.pose('a',10,pose,{lv:1,e:[{s:1}]});
  assert.equal(n.remotes.get('a').x.lv,2);assert.equal(n.remotes.get('a').x.e[0].s,2);
});
test('host migration preserves disguise and acknowledged speech IDs',()=>{
  const b=brain(),a=player(b,'a',0,-3);b.players=[a];b.consumeSpeech(a,ev(1,'Can you hear me?'),10000,[a]);
  const packet=b.packet(),v=packet.v;packet.v=[...v.head,...v.headQ,...v.hands[0].pos,...v.hands[0].q,...v.hands[1].pos,...v.hands[1].q,...v.fingers[0],...v.fingers[1],1,1];
  const other=brain();other.takeover(packet,[a],10000);assert.equal(other.state,'disguise');assert(other.seenSpeech.get('a').has(1));assert(M.dist(other.myHead(),b.myHead())<1);
});
test('browser final received during active speech is attached once',()=>{
  const e=new V.Ears();e.sr={};const t=performance.now();e.startUtt(t);e.u.lastLoud=t+700;e.gotBrowser('Can you hear me?','',.9);e.endUtt(t+1200);
  const out=e.take(t+1450);assert.equal(out.length,1);assert(out[0].intents.includes('hear'));assert.equal(e.take(t+2000).length,0);
});
test('recognizer results after timeout do not duplicate a turn',()=>{
  const e=new V.Ears();e.sr={};const t=performance.now();e.startUtt(t);e.u.lastLoud=t+500;e.endUtt(t+1050);
  const a=e.take(t+4000);assert.equal(a.length,1);assert(a[0].intents.includes('nowords'));e.gotText('Follow me',a[0].seq);assert.equal(e.take(t+5000).length,0);
});
test('muted microphone ignores recognition events',()=>{
  const e=new V.Ears();e.setEnabled(false);e.gotBrowser('hello','',1);assert.equal(e.take(performance.now()).length,0);
});
for (const [name,world] of [['Grasslands',w],['Vents',V.buildVents()],['Poolrooms',V.buildPoolrooms()]]) test(name+' physics: finite poses, bounded movement and forward progress',()=>{
  const p=new V.Puppet(world);p.spawn(world.spawn[0],world.spawn[2],world.spawnYaw||0);p.update(1/72,null,0,null,0);
  const a=p.loco.headW.slice(),target=name==='Poolrooms'?world.randomSpot():[a[0],a[1],a[2]-26];let prev=a, maxStep=0;
  for(let i=0;i<720;i++){p.update(1/72,target,1,target,0);const out=p.out();assert([...out.head,...out.headQ,...out.hands.flatMap(h=>[...h.pos,...h.q])].every(Number.isFinite));maxStep=Math.max(maxStep,M.dist(out.head,prev));prev=out.head;}
  assert(M.dist(a,p.loco.headW)>3);assert(maxStep<1.3);
  for(let i=0;i<180;i++)p.update(1/72,null,0,target,0);
  assert(p.speed<.001);
});
test('all 56 recorded voice files present',()=>{const fs=require('node:fs');for(const l of V.MIMIC_LINES)assert(fs.existsSync(require('node:path').join(__dirname,l.file)),l.file);});
console.log('TOTAL '+checks+' PASSED');
