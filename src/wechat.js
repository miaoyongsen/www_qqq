import {applyMessage} from './family.js';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const b64=b=>btoa(Array.from(b,c=>String.fromCharCode(c)).join(''));
const cat=(...a)=>{const out=new Uint8Array(a.reduce((n,b)=>n+b.length,0));let i=0;for(const b of a){out.set(b,i);i+=b.length}return out};
export async function sign(...a){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',enc.encode(a.sort().join('')))),v=>v.toString(16).padStart(2,'0')).join('')}
const eq=(a,b)=>{if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
async function keyOf(s){if(!/^[A-Za-z0-9+/]{43}$/.test(s))throw Error('invalid key');const raw=bytes(s+'=');if(raw.length!==32)throw Error('invalid key');return {key:await crypto.subtle.importKey('raw',raw,'AES-CBC',false,['encrypt','decrypt']),iv:raw.slice(0,16)}}
export async function encryptXML(xml,appid,secret){
 const {key,iv}=await keyOf(secret),body=enc.encode(xml),length=new Uint8Array(4);new DataView(length.buffer).setUint32(0,body.length);
 let data=cat(crypto.getRandomValues(new Uint8Array(16)),length,body,enc.encode(appid));const pad=32-data.length%32;data=cat(data,new Uint8Array(pad).fill(pad));
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},key,data));
 return b64(encrypted.slice(0,-16));
}
export async function decryptXML(cipher,appid,secret){
 const {key,iv}=await keyOf(secret),encrypted=bytes(cipher);
 if(!encrypted.length||encrypted.length%32)throw Error('invalid ciphertext');
 // Add a synthetic 16-byte padding block to allow WebCrypto to remove its own padding, then check WeChat's 32-byte padding.
 const tail=new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv:encrypted.slice(-16)},key,new Uint8Array(0)));
 let plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-CBC',iv},key,cat(encrypted,tail)));
 const pad=plain.at(-1);if(pad<1||pad>32||!plain.slice(-pad).every(x=>x===pad))throw Error('invalid padding');
 plain=plain.slice(0,-pad);if(plain.length<20)throw Error('invalid length');
 const len=new DataView(plain.buffer,plain.byteOffset,plain.byteLength).getUint32(16);
 if(len>plain.length-20||dec.decode(plain.slice(20+len))!==appid)throw Error('invalid appid');
 return dec.decode(plain.slice(20,20+len));
}
function field(xml,name){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('invalid xml');
 const re=new RegExp('<'+name+'>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))<\\/'+name+'>','g');
 const hits=[...xml.matchAll(re)];if(hits.length!==1)throw Error('missing or ambiguous field');return hits[0][1]??hits[0][2];
}
const cdata=s=>'<![CDATA['+String(s).replaceAll(']]>',']]]]><![CDATA[>')+']]>';
const xmlResponse=s=>new Response(s,{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store'}});
const deny=()=>new Response('forbidden',{status:403});
export async function wechatCallback(req,env){
 try{
  const token=env.WECHAT_TOKEN||'',secret=env.WECHAT_AES_KEY||'',appid=env.WECHAT_APP_ID||'';
  if(!/^[A-Za-z0-9]{24,32}$/.test(token)||!secret||!appid)return new Response('not configured',{status:503});
  const q=new URL(req.url).searchParams,ts=q.get('timestamp')||'',nonce=q.get('nonce')||'';
  if(!/^\d{10}$/.test(ts)||Math.abs(Date.now()/1000-Number(ts))>300||!nonce||nonce.length>128)return deny();
  if(req.method==='GET'){
   if(!eq(await sign(token,ts,nonce),q.get('signature')||''))return deny();
   return new Response(q.get('echostr')||'',{headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}});
  }
  if(req.method!=='POST')return new Response('method not allowed',{status:405});
  const reader=req.body?.getReader();if(!reader)return deny();let total=0,parts=[];
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>65536){await reader.cancel();return deny()}parts.push(value)}
  const cipher=field(dec.decode(cat(...parts)),'Encrypt');
  if(!eq(await sign(token,ts,nonce,cipher),q.get('msg_signature')||''))return deny();
  const xml=await decryptXML(cipher,appid,secret),from=field(xml,'FromUserName'),to=field(xml,'ToUserName'),kind=field(xml,'MsgType');
  if(kind!=='text')return new Response('success');
  const text=field(xml,'Content'),msgid=field(xml,'MsgId');if(!/^\d{1,30}$/.test(msgid))return deny();
  const members=JSON.parse(env.WECHAT_MEMBERS||'{}');
  const allowed=Object.prototype.hasOwnProperty.call(members,from)&&typeof members[from]==='string'&&members[from].length>0;
  let reply;
  if(!allowed){reply='未绑定家庭账本。若为本人，请在服务器端配置成员授权。';if(text.trim()==='我的ID')reply='你的授权ID：'+from}
  else reply=await applyMessage(env.DB,msgid,text,members[from].slice(0,30),env);
  const rts=String(Math.floor(Date.now()/1000)),rn=String(crypto.getRandomValues(new Uint32Array(1))[0]);
  const plain='<xml><ToUserName>'+cdata(from)+'</ToUserName><FromUserName>'+cdata(to)+'</FromUserName><CreateTime>'+rts+'</CreateTime><MsgType><![CDATA[text]]></MsgType><Content>'+cdata(reply)+'</Content></xml>';
  const encrypted=await encryptXML(plain,appid,secret),signature=await sign(token,rts,rn,encrypted);
  return xmlResponse('<xml><Encrypt>'+cdata(encrypted)+'</Encrypt><MsgSignature>'+cdata(signature)+'</MsgSignature><TimeStamp>'+rts+'</TimeStamp><Nonce>'+cdata(rn)+'</Nonce></xml>');
 }catch{return new Response('request failed',{status:400})}
}
