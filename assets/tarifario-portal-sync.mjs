// Publica una cotización aprobada con la misma sesión y base de datos del taller.
// Firestore transaction: nunca reemplaza los proyectos, fichas o facturas previos.
import {getApp} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import {getFirestore,collection,doc,getDocs,runTransaction} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';

const app=getApp();
const auth=getAuth(app);
const db=getFirestore(app);
const admins=new Set(['danieel.dno@gmail.com','aeproject.ve@gmail.com']);
const privateDoc=id=>doc(db,'workspaces',id);
const publicDoc=id=>doc(db,'panels',id);
const clean=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('es');

async function connect(){
  await auth.authStateReady();
  const user=auth.currentUser;
  if(!user||!user.emailVerified||!admins.has(user.email?.toLowerCase())||!user.providerData.some(p=>p.providerId==='google.com'))
    throw Error('Esta cuenta no tiene acceso de administrador al portal.');
}
export async function portalClients(suggestedName=''){
  await connect();
  const rows=await getDocs(collection(db,'workspaces'));
  const clients=rows.docs.map(row=>({id:row.id,name:row.data().workspace?.company||row.id,closed:!!row.data().workspace?.closed}));
  clients.sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return {clients,suggested:clients.filter(c=>!c.closed&&clean(c.name)===clean(suggestedName)).length===1?
    clients.find(c=>!c.closed&&clean(c.name)===clean(suggestedName)).id:''};
}
export async function sendProposal({clientId,planId,sourceClientId,title,notes,startDate,spacingDays,lines}){
  await connect();
  if(!clientId||!planId||!sourceClientId||!lines.length)throw Error('Selecciona un cliente y al menos un ítem para programar.');
  const projectId=crypto.randomUUID();
  const createdAt=new Date().toISOString();
  const start=new Date(startDate+'T12:00:00');
  if(Number.isNaN(start.getTime()))throw Error('Indica una fecha de inicio válida.');
  let taskIndex=0;
  const tasks=lines.flatMap(line=>{
    const count=Math.min(100,Math.max(1,Math.floor(Number(line.quantity)||1)));
    return Array.from({length:count},(_,index)=>{
      const date=new Date(start); date.setDate(date.getDate()+Number(spacingDays||0)*taskIndex++);
      const stamp=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
      return {id:crypto.randomUUID(),name:count===1?line.name:`${line.name} ${index+1}`,date:stamp,project:projectId,
        status:'Planificada',tags:[],notes:line.description||'',quotedPrice:Math.round(Number(line.unitPrice)*100),
        proposalSource:{clientId:sourceClientId,planId,itemKey:line.key,unit:index}};
    });
  });
  const newProject={id:projectId,name:title,autoInvoice:true,proposalSource:{clientId:sourceClientId,planId,createdAt},
    plan:{title,lines:lines.map(line=>({name:line.name,price:Math.round(Number(line.unitPrice)*100)}))}};
  const draft={id:crypto.randomUUID(),name:title,date:startDate,project:projectId,type:'Servicio',notes:notes||'',draft:true,
    items:tasks.map(task=>({id:crypto.randomUUID(),taskId:task.id,name:task.name,price:task.quotedPrice,payments:[]}))};
  let result;
  await runTransaction(db,async tx=>{
    const ref=privateDoc(clientId);
    const snapshot=await tx.get(ref);
    if(!snapshot.exists())throw Error('El cliente ya no existe en el portal.');
    const current=snapshot.data();
    const workspace=current.workspace;
    if(workspace.closed)throw Error('Este cliente tiene el panel cerrado. Reábrelo antes de enviar la propuesta.');
    if(workspace.projects.some(project=>project.proposalSource?.clientId===sourceClientId&&project.proposalSource?.planId===planId))
      throw Error('Esta propuesta ya fue enviada a este cliente. Abre su proyecto en el portal para editarla.');
    const next={...workspace,projects:[...workspace.projects,newProject],tasks:[...workspace.tasks,...tasks],invoices:[...workspace.invoices,draft]};
    const cleanWorkspace=JSON.parse(JSON.stringify(next));
    delete cleanWorkspace.clientCode; delete cleanWorkspace.adminCode;
    for(const task of cleanWorkspace.tasks) task.comments=(task.comments||[]).filter(comment=>!comment.remote);
    const visible={...cleanWorkspace,projects:cleanWorkspace.projects.map(({id,name})=>({id,name})),
      invoices:cleanWorkspace.invoices.filter(invoice=>!invoice.draft).map(invoice=>({...invoice,items:invoice.items.filter(item=>item.price!=null)})).filter(invoice=>invoice.items.length)};
    delete visible.privateInfo;
    const owner=current.owner??clientId;
    tx.set(ref,{workspace:cleanWorkspace,revision:(current.revision??0)+1,owner},{mergeFields:['workspace','revision','owner']});
    tx.set(publicDoc(clientId),{workspace:visible,owner,closed:false,taskIds:cleanWorkspace.tasks.map(task=>task.id)});
    result={projectId,count:tasks.length};
  });
  return result;
}
