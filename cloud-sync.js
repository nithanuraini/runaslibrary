// The SDK is loaded only when the owner has configured a Firebase web project.
// Firestore stores UTF-8 payload chunks, each safely below its 1 MiB document limit.
import {firebaseConfig} from "./firebase-config.js";
export const cloudConfigured=!!(firebaseConfig&&firebaseConfig.apiKey&&firebaseConfig.projectId&&firebaseConfig.authDomain&&firebaseConfig.appId);
const SDK="https://www.gstatic.com/firebasejs/13.5.1/";
const CHUNK_BYTES=350_000, MAX_BYTES=35*1024*1024;
const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
function encode64(bytes){
  let binary="";
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
}
function decode64(s){
  const bin=atob(s),out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
  return out;
}
export function chunkPayload(value){
  const bytes=encoder.encode(JSON.stringify(value));
  if(bytes.length>MAX_BYTES)throw new Error("This book exceeds the 35 MB cloud sync limit. Try a smaller cover or manuscript; your local copy is retained.");
  const chunks=[];
  for(let i=0;i<bytes.length;i+=CHUNK_BYTES)chunks.push(encode64(bytes.subarray(i,i+CHUNK_BYTES)));
  return chunks;
}
export function decodePayload(chunks){
  const decoded=chunks.map(decode64),len=decoded.reduce((sum,b)=>sum+b.length,0);
  if(len>MAX_BYTES)throw new Error("Cloud payload is larger than the supported limit.");
  const bytes=new Uint8Array(len);let off=0;
  for(const part of decoded){bytes.set(part,off);off+=part.length;}
  return JSON.parse(decoder.decode(bytes));
}
function newerOrEqual(a,b){
  if(!a)return false;
  if(a.updated!==b.updated)return Number(a.updated)>Number(b.updated);
  return String(a.mutationId||"")>=String(b.mutationId||"");
}
export async function createCloud(options={}){
  const config=options.config||firebaseConfig;
  if(!config?.apiKey||!config.projectId||!config.authDomain||!config.appId)return null;
  const [appSDK,authSDK,fs]=options.modules||await Promise.all([import(SDK+"firebase-app.js"),import(SDK+"firebase-auth.js"),import(SDK+"firebase-firestore.js")]);
  const app=appSDK.initializeApp(config),auth=authSDK.getAuth(app),db=fs.getFirestore(app);
  try{await authSDK.setPersistence(auth,authSDK.browserLocalPersistence);}catch{/* Some private browsers only support session persistence. */}
  const scopeFor=user=>config.projectId+":"+user.uid;
  const root=(uid,id)=>fs.doc(db,"users",uid,"books",id);
  const chunkRef=(uid,id,rev,i)=>fs.doc(db,"users",uid,"books",id,"revisions",rev,"chunks",String(i).padStart(5,"0"));
  const progressRef=(uid,id)=>fs.doc(db,"users",uid,"progress",id);
  async function eraseRevision(uid,id,manifest){
    if(!manifest?.revision||!Number.isInteger(manifest.chunkCount)||manifest.chunkCount<1||manifest.chunkCount>120)return;
    try{
      for(let i=0;i<manifest.chunkCount;i+=30){
        const batch=fs.writeBatch(db);
        for(let j=i;j<Math.min(i+30,manifest.chunkCount);j++)batch.delete(chunkRef(uid,id,manifest.revision,j));
        await batch.commit();
      }
    }catch(e){console.warn("Previous cloud revision cleanup was deferred.",e.code||e.message);}
  }
  async function writeBook(user,op){
    const uid=user.uid,id=op.id,ref=root(uid,id);
    const candidate={updated:op.updated,mutationId:op.token};
    const before=await fs.getDocFromServer(ref),previous=before.exists()?before.data():null;
    if(newerOrEqual(previous,candidate))return {accepted:previous.mutationId===candidate.mutationId,manifest:previous};
    let staged=null;
    if(op.kind==="book"){
      const chunks=chunkPayload(op.book);
      const revision=op.token;staged={revision,chunkCount:chunks.length};
      try{
        for(let i=0;i<chunks.length;i+=8){
          const batch=fs.writeBatch(db);
          for(let j=i;j<Math.min(i+8,chunks.length);j++)batch.set(chunkRef(uid,id,revision,j),{index:j,data:chunks[j]});
          await batch.commit();
        }
      }catch(err){throw err;}
    }
    const next={...candidate,deleted:op.kind==="delete",revision:staged?.revision||"",chunkCount:staged?.chunkCount||0};
    let result=await fs.runTransaction(db,async tx=>{
      const snap=await tx.get(ref),prior=snap.exists()?snap.data():null;
      if(newerOrEqual(prior,candidate))return {accepted:prior.mutationId===candidate.mutationId,manifest:prior,previous:null};
      tx.set(ref,next);return {accepted:true,manifest:next,previous:prior};
    });
    // Manifest publication happens only after every chunk is committed.
    if(result.accepted && result.previous?.revision!==next.revision)await eraseRevision(uid,id,result.previous);
    else if(!result.accepted && staged?.revision!==result.manifest?.revision)await eraseRevision(uid,id,staged);
    return result;
  }
  async function readBook(user,id,manifest){
    if(manifest.deleted)return null;
    if(typeof manifest.revision!=="string"||!Number.isInteger(manifest.chunkCount)||manifest.chunkCount<1||manifest.chunkCount>120)throw new Error("Invalid book manifest.");
    const col=fs.collection(db,"users",user.uid,"books",id,"revisions",manifest.revision,"chunks");
    const snapshot=await fs.getDocsFromServer(col);
    const records=snapshot.docs.map(doc=>doc.data()).sort((a,b)=>a.index-b.index);
    if(records.length!==manifest.chunkCount||records.some((r,i)=>r.index!==i||typeof r.data!=="string"))throw new Error("Book revision changed during download. Retry sync.");
    return decodePayload(records.map(r=>r.data));
  }
  async function writeProgress(user,op){
    const ref=progressRef(user.uid,op.id),next={chapter:op.chapter,ratio:op.ratio,updated:op.updated,mutationId:op.token};
    return fs.runTransaction(db,async tx=>{
      const s=await tx.get(ref),old=s.exists()?s.data():null;
      if(newerOrEqual(old,next))return old;
      tx.set(ref,next);return next;
    });
  }
  return {
    scopeFor,
    onAuth:fn=>authSDK.onAuthStateChanged(auth,fn),
    signIn:()=>authSDK.signInWithPopup(auth,new authSDK.GoogleAuthProvider()),
    signOut:()=>authSDK.signOut(auth),
    watchBooks:(user,receive,error)=>fs.onSnapshot(fs.collection(db,"users",user.uid,"books"),{includeMetadataChanges:true},s=>{
      if(!s.metadata.fromCache)receive(s.docs.map(doc=>({...doc.data(),id:doc.id})));
    },error),
    fetchManifests:async user=>(await fs.getDocsFromServer(fs.collection(db,"users",user.uid,"books"))).docs.map(doc=>({...doc.data(),id:doc.id})),
    watchProgress:(user,receive,error)=>fs.onSnapshot(fs.collection(db,"users",user.uid,"progress"),{includeMetadataChanges:true},s=>{
      if(!s.metadata.fromCache)receive(s.docs.map(doc=>({...doc.data(),id:doc.id})));
    },error),
    writeBook,readBook,writeProgress
  };
}
