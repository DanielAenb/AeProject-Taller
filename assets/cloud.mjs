import {initializeApp,deleteApp} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {getAuth,initializeAuth,inMemoryPersistence,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,deleteUser,signOut} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import {getFirestore,doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc,query,where,writeBatch,runTransaction,onSnapshot} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.mjs';

const app=initializeApp(firebaseConfig);
const auth=getAuth(app);
const db=getFirestore(app);
const revisions=new Map();
const privateDoc=id=>doc(db,'workspaces',id);
const publicDoc=id=>doc(db,'panels',id);
async function account(code) {
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
  const address=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  return address+'@client.aeproject-database.invalid';
}
export const google=()=>signInWithPopup(auth,new GoogleAuthProvider());
export const enter=async code=>signInWithEmailAndPassword(auth,await account(code),code);
export const logout=()=>signOut(auth);
export async function session() {
  await auth.authStateReady();
  const user=auth.currentUser;
  if (!user) return null;
  if (user.providerData.some(p=>p.providerId==='google.com')) {
    const docs=await getDocs(collection(db,'workspaces'));
    return {role:'admin',clients:Object.fromEntries(docs.docs.map(d=>{
      const {workspace,revision}=d.data(); revisions.set(d.id,revision); return [d.id,workspace];
    }))};
  }
  const link=await getDoc(doc(db,'access',user.uid));
  const id=link.data()?.panel??user.uid;
  const panel=await getDoc(publicDoc(id));
  if (!panel.exists()) throw Error('La cuenta todavía no tiene panel.');
  return {role:'client',clients:{[id]:panel.data().workspace}};
}
export async function readClientCode(id) {
  return (await getDoc(privateDoc(id))).data()?.portalCode;
}
export async function write(id,state,creating=false,extraWrites,newOwner,portalCode) {
  const workspace=JSON.parse(JSON.stringify(state));
  delete workspace.clientCode; delete workspace.adminCode;
  for (const task of workspace.tasks) task.comments=(task.comments||[]).filter(c=>!c.remote);
  const visible={...workspace,projects:workspace.projects.map(({id,name})=>({id,name})),
    invoices:workspace.invoices.filter(i=>!i.draft).map(i=>({...i,items:i.items.filter(x=>x.price!=null)})).filter(i=>i.items.length)};
  delete visible.privateInfo;
  if(workspace.closed){
    visible.tasks=workspace.tasks.filter(t=>t.status==='Publicada').map(({name,project,date})=>({name,project,date,status:'Publicada'}));
    visible.projects=visible.projects.filter(p=>visible.tasks.some(t=>t.project===p.id));
    visible.invoices=visible.invoices.map(({date,type,items})=>({date,type,items:items.map(({price,payments})=>({price,payments:payments.map(({amount})=>({amount}))}))}));
    delete visible.tagLibrary;
  }
  const expected=creating?0:revisions.get(id);
  await runTransaction(db,async tx=>{
    const old=await tx.get(privateDoc(id));
    if(old.data()?.deleting) throw Error("La eliminación de este cliente está en curso.");
    if ((old.data()?.revision??0)!==expected || (creating && old.exists())) throw Error('El panel cambió en otra ventana. Recarga antes de guardar.');
    const owner=newOwner??old.data()?.owner??id;
    // Only the administrator document keeps the recoverable portal access code.
    tx.set(privateDoc(id),{workspace,revision:expected+1,owner,...(portalCode?{portalCode}:{})},{mergeFields:['workspace','revision','owner',...(portalCode?['portalCode']:[])]});
    tx.set(publicDoc(id),{workspace:visible,owner,closed:!!workspace.closed,taskIds:workspace.closed?[]:workspace.tasks.map(t=>t.id)});
    if(extraWrites) extraWrites(tx);
  });
  revisions.set(id,expected+1);
}
export async function create(code,state,existingId) {
  const secondary=initializeApp(firebaseConfig,crypto.randomUUID());
  try {
    const secondaryAuth=initializeAuth(secondary,{persistence:inMemoryPersistence});
    const {user}=await createUserWithEmailAndPassword(secondaryAuth,await account(code),code);
    try { if(existingId) await write(existingId,state,false,tx=>tx.set(doc(db,'access',user.uid),{panel:existingId}),user.uid,code);
      else await write(user.uid,state,true,undefined,undefined,code); } catch(error) { await deleteUser(user); throw error; }
    return user.uid;
  } finally { await deleteApp(secondary); }
}
export function watch(id,admin,receive,fail) {
  let stopComments=()=>{};
  const comments=()=>onSnapshot(collection(publicDoc(id),'comments'),snap=>{
    receive('comments',snap.docs.map(d=>({...d.data(),id:d.id,remote:true})));
  },err=>{if(err.code!=='permission-denied') fail(err);});
  if(admin) stopComments=comments();
  const stopPanel=admin?onSnapshot(privateDoc(id),snap=>{if(snap.exists()){
    const {workspace,revision}=snap.data();
    revisions.set(id,revision);
    receive('panel',workspace);
  }},fail):onSnapshot(publicDoc(id),snap=>{if(snap.exists()){stopComments();receive('panel',snap.data().workspace);stopComments=snap.data().closed?()=>{}:comments();}},fail);
  return ()=>{stopComments();stopPanel();};
}
export async function comment(id,taskId,c) {
  await setDoc(doc(publicDoc(id),'comments',c.id),{taskId,text:c.text,photos:c.photos,date:c.date,authorRole:'client',authorUid:auth.currentUser.uid});
}
export async function updateComment(id,c) {
  await updateDoc(doc(publicDoc(id),'comments',c.id),{text:c.text,photos:c.photos});
}
export async function deleteComment(id,commentId) {
  await deleteDoc(doc(publicDoc(id),'comments',commentId));
}
const imageConfig=doc(db,'settings','images');
// Clave compartida de ImgBB para todas las herramientas y clientes del portal.
// El navegador la utiliza directamente; no depende de datos migrados entre proyectos Firebase.
const DEFAULT_IMAGE_KEY='f9fb92f002a7223797acfb562f6e5e7f';
export async function setImageKey(key) { await setDoc(imageConfig,{key}); }
export async function upload(id,files,ids=[]) {
  if(files.some(f=>!/^image\/(jpeg|png|webp|gif|avif)$/.test(f.type)||!f.size||f.size>8*1024*1024)) throw Error('Usa imágenes de hasta 8 MB.');
  let key=DEFAULT_IMAGE_KEY;
  try { key=(await getDoc(imageConfig)).data()?.key||key; }
  catch(error) { if(error.code!=='permission-denied') throw error; }
  const refs=[];
  for(const file of files) {
    const form=new FormData(); form.append('image',file); form.append('key',key);
    const res=await fetch('https://api.imgbb.com/1/upload',{method:'POST',body:form});
    const result=await res.json();
    if(!res.ok||!result.success) throw Error(result.error?.message||'ImgBB no pudo subir la foto ('+res.status+').');
    const ref={id:ids[refs.length]??crypto.randomUUID(),name:file.name,url:result.data.url};
    const batch=writeBatch(db);
    batch.set(doc(publicDoc(id),'photos',ref.id),{url:ref.url});
    batch.set(doc(publicDoc(id),'media',ref.id),{name:file.name,url:ref.url,deleteUrl:result.data.delete_url});
    try { await batch.commit(); }
    catch(error) { throw Error('ImgBB recibió la foto, pero Firestore no pudo registrar el enlace ('+(error.code||error.message)+'). Revisa las reglas publicadas.'); }
    refs.push(ref);
  }
  return refs;
}
export async function media(id) {
  return (await getDocs(collection(publicDoc(id),'media'))).docs.map(d=>({...d.data(),id:d.id}));
}
export async function forgetPhoto(id,photo,state) {
  const remove=list=>(list||[]).filter(p=>p?.id!==photo);
  const updated={...state,tasks:state.tasks.map(t=>({...t,photos:remove(t.photos),
    comments:(t.comments||[]).map(c=>({...c,photos:remove(c.photos)}))}))};
  const remote=await getDocs(collection(publicDoc(id),'comments'));
  await write(id,updated,false,tx=>{
    for(const c of remote.docs) {
      const photos=c.data().photos;
      if(photos.some(p=>p?.id===photo)) tx.update(c.ref,{photos:remove(photos)});
    }
    tx.delete(doc(publicDoc(id),'media',photo));
    tx.delete(doc(publicDoc(id),'photos',photo));
  });
  return updated;
}

export function watchPhoto(id,photo,receive,fail){return onSnapshot(doc(publicDoc(id),'photos',photo),snap=>{if(snap.exists()) receive(snap.data().url);},fail);}

export async function removeClient(id) {
  const credentials=await runTransaction(db,async tx=>{
    const old=await tx.get(privateDoc(id));
    if(!old.exists()) throw Error('El cliente ya fue eliminado. Recarga la lista.');
    if(!old.data().deleting && old.data().revision!==revisions.get(id)) throw Error('El panel cambió. Recarga antes de eliminarlo.');
    tx.update(privateDoc(id),{deleting:true});
    tx.delete(publicDoc(id));
    return {owner:old.data().owner??id,code:old.data().portalCode};
  });
  const sources=['comments','photos','media'].map(name=>collection(publicDoc(id),name));
  sources.push(query(collection(db,'access'),where('panel','==',id)));
  for(const source of sources){
    const rows=(await getDocs(source)).docs;
    for(let start=0;start<rows.length;start+=400){
      const batch=writeBatch(db);
      rows.slice(start,start+400).forEach(row=>batch.delete(row.ref));
      await batch.commit();
    }
  }
  if(credentials.code){
    const secondary=initializeApp(firebaseConfig,crypto.randomUUID());
    try {
      const secondaryAuth=initializeAuth(secondary,{persistence:inMemoryPersistence});
      const {user}=await signInWithEmailAndPassword(secondaryAuth,await account(credentials.code),credentials.code);
      if(user.uid===credentials.owner) await deleteUser(user);
    } catch(error){
      if(!['auth/invalid-credential','auth/user-not-found','auth/user-disabled'].includes(error.code)) throw error;
    } finally {await deleteApp(secondary);}
  }
  const final=writeBatch(db);
  final.delete(privateDoc(id));
  await final.commit();
  revisions.delete(id);
}
