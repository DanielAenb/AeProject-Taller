// Lectura de planes del Tarifario con la sesión administradora del portal.
import {getApp} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import {getFirestore,collection,doc,getDocs,getDoc} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';

const app=getApp();
const auth=getAuth(app);
const db=getFirestore(app);
const adminEmails=new Set(['danieel.dno@gmail.com','aeproject.ve@gmail.com']);

export async function connect() {
  await auth.authStateReady();
  const user=auth.currentUser;
  if(!user||!user.emailVerified||!adminEmails.has(user.email?.toLowerCase())||!user.providerData.some(p=>p.providerId==='google.com'))
    throw Error('Esta cuenta no tiene acceso a los planes de Tarifario.');
}
export async function clients() {
  await connect();
  const rows=await getDocs(collection(db,'clientes'));
  return rows.docs.map(row=>({id:row.id,name:row.data().nombre||row.id})).sort((a,b)=>a.name.localeCompare(b.name,'es'));
}
export async function plans(clientId) {
  await connect();
  const rows=await getDocs(collection(db,'clientes',clientId,'planes'));
  return rows.docs.map(row=>({id:row.id,title:row.data().titulo||row.id,date:row.data().fecha||''})).sort((a,b)=>b.date.localeCompare(a.date));
}
export async function plan(clientId,planId) {
  await connect();
  const row=await getDoc(doc(db,'clientes',clientId,'planes',planId));
  if(!row.exists()) throw Error('El plan ya no existe en Tarifario.');
  return {id:row.id,...row.data()};
}
