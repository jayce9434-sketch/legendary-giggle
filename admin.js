// Private owner console. Room-wide actions are accepted only after signature verification.
(function(V){
'use strict';
const M=V.m,A=V.OwnerAuth;
const LV={1:'Grasslands',2:'Vents',3:'Poolrooms'};
class OwnerConsole {
 constructor(app){this.app=app;this.key=null;this.unlocked=false;this.checking=false;this.out=[];this.pending=[];this.world=[];this.seen=new Map();try{const entries=JSON.parse(sessionStorage.getItem('vorm.owner.seen')||'[]');this.seen=new Map(entries.filter(e=>Array.isArray(e)&&typeof e[0]==='string'&&Date.now()-e[1]<40000).slice(-128));}catch(e){}this.failed=new Map();this.inflight=new Set();this.nextPoll=0;this.lastSend=0;this.generation=0;this.panel=null;}
 note(t){if(this.panel){this.panel.status=t;this.panel.dirty=true;}if(this.app.hud)this.app.hud.say(t,3500);}
 async unlock(code){
  if(code!=='OISH54T6'){this.note('INVALID CODE');return false;}
  if(this.checking)return false;
  this.checking=true;
  try{
   let key=await A.storage('get');
   if(!key||!await A.checkKey(key)){this.note('OWNER VERIFICATION REQUIRED');return false;}
   this.key=key;this.unlocked=true;this.note('OWNER VERIFIED');
   if(this.panel&&!this.panel.open)this.panel.toggle(this.app.headL,this.app.headQL);
   if(this.app.panel)this.app.panel.open=false;
   return true;
  }catch(e){this.note('OWNER KEY NOT AVAILABLE');return false;}finally{this.checking=false;}
 }
 lock(){this.unlocked=false;this.key=null;if(this.panel)this.panel.open=false;this.note('OWNER MENU LOCKED');}
 room(){return this.app.S.room;}
 sender(){return this.app.net?this.app.net.myId():'solo';}
 changeRoom(){this.generation++;this.out=[];this.pending=[];this.world=[];this.inflight.clear();}
 remember(c){const key=c.room+':'+c.id;if(this.seen.has(key))return false;this.seen.set(key,c.ts);try{sessionStorage.setItem('vorm.owner.seen',JSON.stringify([...this.seen].slice(-128)));}catch(e){}return true;}
 prune(){
  const now=Date.now();
  for(const [id,t] of this.seen)if(now-t>40000)this.seen.delete(id);
  for(const [id,t] of this.failed)if(now-t>30000)this.failed.delete(id);
  this.out=this.out.filter(c=>now-c.ts<14000&&c.room===this.room()&&c.sender===this.sender()).slice(-8);
 }
 async emit(kind,args){
  if(!this.unlocked||!this.key){this.note('OWNER MENU LOCKED');return false;}
  if(Date.now()-this.lastSend<350){this.note('PLEASE WAIT A MOMENT');return false;}
  this.lastSend=Date.now();const gen=this.generation,room=this.room(),sender=this.sender();
  try{
   const c=await A.sign(this.key,room,sender,kind,args);
   if(gen!==this.generation||!this.unlocked||room!==this.room()||sender!==this.sender())return false;
   if(!await A.verify(c,room,sender))throw Error('Could not verify command');
   this.prune();this.out.push(c);this.accept(c);this.note('OWNER COMMAND SENT');return true;
  }catch(e){this.note('COMMAND FAILED');return false;}
 }
 accept(c){if(!this.remember(c))return;this.pending.push(c);}
 packets(){this.prune();return this.out;}
 poll(now){
  if(now<this.nextPoll)return;this.nextPoll=now+120;this.prune();
  const room=this.room(),gen=this.generation,tm=Date.now();
  if(!this.app.net)return;
  let budget=5;
  for(const [id,r] of this.app.net.remotes){
   const commands=r.x&&r.x.ad;if(!Array.isArray(commands))continue;
   for(const c of commands.slice(-8)){
    if(budget<=0||this.inflight.size>=8)return;
    if(!A.valid(c,room,id,tm)||this.seen.has(room+':'+c.id))continue;
    const token=id+':'+c.id+':'+c.sig;
    if(this.failed.has(token)||this.inflight.has(token))continue;
    budget--;this.inflight.add(token);
    A.verify(c,room,id,tm).then(ok=>{
      if(gen!==this.generation||room!==this.room())return;
      if(ok&&A.valid(c,room,id))this.accept(c);
      else this.failed.set(token,Date.now());
    }).catch(()=>{}).finally(()=>this.inflight.delete(token));
   }
  }
 }
 // Run on the XR frame, never from an asynchronous crypto callback.
 drain(now,apply){
  this.pending.sort((a,b)=>a.ts-b.ts||a.id.localeCompare(b.id));
  const list=this.pending.splice(0);
  for(const c of list){
   if(c.room!==this.room()||Date.now()-c.ts>22000)continue;
   if(c.kind==='monster'){this.world.push(c);if(c.args[1]==='roamer'||c.args[1]==='clear')apply(c,now);}
   else apply(c,now);
  }
 }
 drainWorld(authority,myId,apply){
  const list=this.world.splice(0);
  for(const c of list)if(authority===myId&&c.room===this.room()&&c.args[0]===this.app.level&&Date.now()-c.ts<22000)apply(c);
 }
 localWarp(level,destination='spawn',x=0,z=0,yaw=0){
  if(this.unlocked&&this.app.ownerWarpRequest)this.app.ownerWarpRequest([level,destination,x,z,yaw],false);
 }
}
class OwnerPanel extends V.Panel{
 constructor(gfx,app,owner){super(gfx,app);this.owner=owner;owner.panel=this;this.w=.52;this.h=this.w*704/512;this.page='home';this.status='VERIFIED DEVICE';this.confirm=null;this.hoverIndex=-1;}
 toggle(headL,headQL){if(!this.owner.unlocked){this.open=false;return;}if(!this.open){this.page='home';this.confirm=null;this.status='VERIFIED DEVICE';}super.toggle(headL,headQL||[0,0,0,1]);}
 go(name){this.page=name;this.hoverIndex=-1;this.confirm=null;this.dirty=true;}
 confirmAction(label,fn){const now=performance.now();if(this.confirm&&this.confirm.label===label&&now<this.confirm.until){this.confirm=null;fn();}else{this.confirm={label,until:now+6000};this.status='PRESS AGAIN TO CONFIRM';this.dirty=true;}}
 items(){
  const a=this.app,o=this.owner,go=p=>this.go(p),send=(k,v)=>()=>o.emit(k,v),btn=(label,act)=>({label,act}),back=()=>btn('‹  BACK',()=>go('home'));
  const level=a.level, warp=(lv,d='spawn')=>()=>o.localWarp(lv,d);
  const monster=m=>send('monster',[level,m]),ev=e=>send('event',[e]),audio=x=>send('audio',[x]);
  const globalWarp=(lv,d='spawn')=>()=>this.confirmAction(LV[lv]+' '+d,()=>{const p=a.loco.headW||[0,0,0];o.emit('warp',[lv,d,Math.round(p[0]*100)/100,Math.round(p[2]*100)/100,a.loco.rigYaw||0]);});
  let list;
  switch(this.page){
   case 'spawn':list=[btn('Spawn Mimic',monster('mimic')),btn('Spawn Blood',monster('blood')),btn('Spawn Siphus pair (Poolrooms)',level===3?monster('siphus'):()=>o.note('SIPHUS IS ONLY IN POOLROOMS')),btn('Roamer watcher (L2 / L3)',level>1?monster('roamer'):()=>o.note('ROAMER IS IN VENTS / POOLROOMS')),btn('Clear active monsters',monster('clear')),btn('Restore normal spawns',monster('restore')),back()];break;
   case 'teleport':list=[btn('Grasslands spawn',warp(1)),btn('Vents spawn',warp(2)),btn('Poolrooms spawn',warp(3)),btn('Current level exit',warp(level,'exit')),btn('Local respawn',warp(level)),back()];break;
   case 'global':list=[btn('Everyone → Grasslands',globalWarp(1)),btn('Everyone → Vents',globalWarp(2)),btn('Everyone → Poolrooms',globalWarp(3)),btn('Everyone → my location',globalWarp(level,'point')),btn('Everyone → current exit',globalWarp(level,'exit')),back()];break;
   case 'events':list=[btn('Blackout',ev('black')),btn('Everyone looks at you',ev('gray')),btn('Copy event',ev('copy')),btn('Level-specific event',ev('fifth')),btn('End active events',ev('stop')),back()];break;
   case 'audio':list=[btn('Music · VORM DRIFT',audio('drift')),btn('Music · VORM TENSION',audio('tension')),btn('Stop music',audio('stop_music')),btn('Sound effects ›',()=>go('sounds')),btn('Stop owner audio',audio('stop_audio')),back()];break;
   case 'sounds':list=[btn('Door',audio('door')),btn('Footstep',audio('step')),btn('Splash',audio('splash')),btn('Vent knock',audio('tap2')),btn('Dreidel',audio('spin')),btn('Event sound',audio('looks')),btn('‹  AUDIO',()=>go('audio'))];break;
   case 'messages':list=[btn('Compose custom global message',()=>{if(a.level!==1){o.note('CUSTOM MESSAGES: USE GRASSLANDS COMPUTER');return;}a.computer.mode='message';a.computer.buf='';a.computer.drawKeys();this.open=false;o.note('TYPE MESSAGE AT COMPUTER');}),btn('Welcome to Vorm!',send('message',['WELCOME TO VORM!'])),btn('Event starting soon',send('message',['EVENT STARTING SOON'])),btn('Meet at spawn',send('message',['MEET AT SPAWN'])),btn('Thanks for playing',send('message',['THANKS FOR PLAYING VORM'])),back()];break;
   default:list=[btn('Spawns ›',()=>go('spawn')),btn('Teleports ›',()=>go('teleport')),btn('Global teleports ›',()=>go('global')),btn('Events ›',()=>go('events')),btn('Music & sounds ›',()=>go('audio')),btn('Global messages ›',()=>go('messages')),btn('Close menu',()=>{this.open=false;}),btn('Lock owner menu',()=>o.lock())];
  }
  return list.map((r,i)=>({...r,y:112+i*63}));
 }
 draw(){
  const x=this.cx,a=this.app;
  x.clearRect(0,0,512,704);x.fillStyle='#0b1712';x.fillRect(0,0,512,704);
  x.strokeStyle='#58ca87';x.lineWidth=5;x.strokeRect(3,3,506,698);
  x.fillStyle='#a1f9bd';x.font='bold 31px monospace';x.textAlign='left';x.textBaseline='middle';x.fillText('VORM / OWNER',25,36);
  x.fillStyle='#8ba89a';x.font='19px monospace';x.fillText(this.page.toUpperCase()+'  •  '+LV[a.level].toUpperCase(),25,77);
  this.rows=this.items();
  this.rows.forEach((r,i)=>{const hot=i===this.hoverIndex;x.fillStyle=hot?'#24583b':'#142d22';x.fillRect(24,r.y,464,53);
   x.strokeStyle=hot?'#b8ffce':'#37674e';x.lineWidth=2;x.strokeRect(24,r.y,464,53);
   x.fillStyle='#e2f9e8';x.font='bold '+(r.label.length>29?19:22)+'px monospace';x.fillText(r.label,40,r.y+26);});
  x.fillStyle='#88e9ac';x.font='18px monospace';x.fillText(String(this.status||'VERIFIED DEVICE').slice(0,43),25,632);
  x.fillStyle='#789e87';x.font='17px monospace';x.fillText('ROOM: '+a.S.room.toUpperCase()+'   '+(a.net?a.net.players:1)+' PLAYER(S)',25,663);
  x.fillText('RIGHT STICK TO CLOSE',25,685);
  this.g.updateTexture(this.tex,this.cv);this.dirty=false;
 }
 pointer(loco,o,d,click){
  const f=this.frame(loco);if(!f)return null;
  const den=M.dot(d,f.n);if(Math.abs(den)<1e-4)return null;
  const t=M.dot(M.sub(f.c,o),f.n)/den;if(t<0||t>4){this.hoverIndex=-1;this.dirty=true;return null;}
  const hit=M.addScaled(o,d,t),rel=M.sub(hit,f.c),px=(M.dot(rel,f.right)/this.w+.5)*512,py=(.5-M.dot(rel,f.up)/this.h)*704;
  let idx=-1;if(px>=24&&px<=488)idx=(this.rows||[]).findIndex(r=>py>=r.y&&py<=r.y+53);
  if(idx!==this.hoverIndex){this.hoverIndex=idx;this.dirty=true;}
  if(click&&idx>=0&&this.owner.unlocked){this.rows[idx].act();this.dirty=true;this.app.buzz(1,.3,30);}
  if(px<0||px>512||py<0||py>704)return null;return {hit,t};
 }
}
V.OwnerConsole=OwnerConsole;V.OwnerPanel=OwnerPanel;
})(globalThis.V||(globalThis.V={}));
