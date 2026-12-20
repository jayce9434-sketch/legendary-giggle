// Vorm owner authentication and signed room commands; classic script, no external libraries.
(function(V){
'use strict';
const enc=new TextEncoder();
const kinds={monster:['mimic','blood','siphus','roamer','clear','restore'],event:['black','gray','copy','fifth','stop'],audio:['drift','tension','stop_music','door','step','splash','tap2','spin','looks','stop_audio']};
const idPattern=/^[a-zA-Z0-9_-]{1,80}$/;
function b64(a){let s='';for(const x of new Uint8Array(a))s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function un64(s){let v=String(s).replace(/-/g,'+').replace(/_/g,'/');v+='='.repeat((4-v.length%4)%4);return Uint8Array.from(atob(v),c=>c.charCodeAt(0));}
const cryptoAPI=()=>globalThis.crypto;
const alg={name:'ECDSA',hash:'SHA-256'};
const validLevel=v=>Number.isInteger(v)&&v>=1&&v<=3;
const safeNum=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=4000;
function validArgs(kind,a){
 if(!Array.isArray(a))return false;
 switch(kind){
 case 'warp':return a.length===5&&validLevel(a[0])&&['spawn','point','exit'].includes(a[1])&&a.slice(2).every(safeNum);
 case 'monster':return a.length===2&&validLevel(a[0])&&kinds.monster.includes(a[1]);
 case 'event':return a.length===1&&kinds.event.includes(a[0]);
 case 'audio':return a.length===1&&kinds.audio.includes(a[0]);
 case 'message':return a.length===1&&typeof a[0]==='string'&&a[0].length>=1&&a[0].length<=72&&/^[\x20-\x7E]+$/.test(a[0]);
 default:return false;
 }
}
function payload(c){return enc.encode(JSON.stringify([1,c.room,c.sender,c.id,c.ts,c.kind,c.args]));}
function valid(c,room,sender,now=Date.now()){
 return !!c&&typeof c==='object'&&c.v===1&&c.room===room&&c.sender===sender&&idPattern.test(c.sender)&&typeof c.id==='string'&&/^[a-zA-Z0-9_-]{22}$/.test(c.id)&&Number.isInteger(c.ts)&&c.ts>=now-22000&&c.ts<=now+8000&&typeof c.sig==='string'&&/^[A-Za-z0-9_-]{86}$/.test(c.sig)&&validArgs(c.kind,c.args);
}
let pubPromise;
function publicKey(){if(!pubPromise)pubPromise=cryptoAPI().subtle.importKey('jwk',V.OWNER_PUBLIC,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);return pubPromise;}
async function checkKey(key){try{const challenge=cryptoAPI().getRandomValues(new Uint8Array(32));const sig=await cryptoAPI().subtle.sign(alg,key,challenge);return await cryptoAPI().subtle.verify(alg,await publicKey(),sig,challenge);}catch(e){return false;}}
async function importToken(token){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('Invalid owner credential format');
 const key=await cryptoAPI().subtle.importKey('jwk',{...V.OWNER_PUBLIC,d:token,ext:false},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 if(!await checkKey(key))throw Error('Owner credential does not match this build');
 return key;
}
function db(){
 return new Promise((resolve,reject)=>{const req=indexedDB.open('VormOwnerAuth',1);req.onupgradeneeded=()=>req.result.createObjectStore('keys');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
}
async function storage(mode,value){
 const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('keys',mode==='get'?'readonly':'readwrite'),s=t.objectStore('keys');let req;
 if(mode==='get')req=s.get(V.OWNER_KEY_ID);else if(mode==='put')req=s.put(value,V.OWNER_KEY_ID);else req=s.delete(V.OWNER_KEY_ID);
 let result;req.onsuccess=()=>{result=req.result;};req.onerror=()=>reject(req.error);t.oncomplete=()=>{d.close();resolve(result);};t.onerror=()=>{d.close();reject(t.error);};});
}
async function sign(key,room,sender,kind,args){
 if(!idPattern.test(sender)||!validArgs(kind,args))throw Error('Invalid owner command');
 const c={v:1,room,sender,id:b64(cryptoAPI().getRandomValues(new Uint8Array(16))),ts:Date.now(),kind,args:args.slice()};
 c.sig=b64(await cryptoAPI().subtle.sign(alg,key,payload(c)));return c;
}
async function verify(c,room,sender,now=Date.now()){
 if(!valid(c,room,sender,now))return false;
 try{return await cryptoAPI().subtle.verify(alg,await publicKey(),un64(c.sig),payload(c));}catch(e){return false;}
}
V.OwnerAuth={validArgs,valid,sign,verify,checkKey,importToken,storage,kinds};
})(globalThis.V||(globalThis.V={}));
