'use strict';
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const photoLightbox=document.createElement('dialog');
photoLightbox.className='photo-lightbox';
photoLightbox.setAttribute('aria-label','Visor de fotografías');
document.body.append(photoLightbox);
const notice = document.querySelector('#notice');
const key = 'ae-portal-v1';
const dayName = new Intl.DateTimeFormat('es', {day:'numeric', month:'short'});
const taskDate = new Intl.DateTimeFormat('es', {weekday:'long',day:'numeric',month:'short'});
function displayDate(stamp) {
  const parts = Object.fromEntries(taskDate.formatToParts(date(stamp)).map(({type,value})=>[type,value]));
  const capital = text=>text[0].toUpperCase()+text.slice(1);
  return capital(parts.weekday)+', '+parts.day+' '+capital(parts.month.replace(/\.$/,''));
}
const monthName = new Intl.DateTimeFormat('es', {month:'long', year:'numeric'});
const cash = new Intl.NumberFormat('es-VE', {style:'currency', currency:'USD'});
const statuses = ['Planificada','En producción','En revisión','Publicada','Bloqueada','Aprobada'];
const tones = {'Planificada':'gris','En producción':'azul','En revisión':'naranja','Publicada':'verde','Bloqueada':'rojo','Aprobada':'morado'};
const overdue = task => task.status!=='Publicada' && task.date<iso(new Date());
const paths = {
 board:'M3 3h18v18H3zM3 9h18M9 9v12', file:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
 user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  exit:'M10 17l5-5-5-5m5 5H3m8-9h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-8',
  image:'M3 4h18v16H3zM7 8h.01M3 16l5-5 4 4 3-3 6 6',
 plus:'M12 5v14M5 12h14', back:'m15 18-6-6 6-6', next:'m9 18 6-6-6-6', close:'m6 6 12 12M18 6 6 18',
 calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4', layers:'m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',
 bell:'M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9M10 21h4',
  check:'m5 12 4 4L19 6', settings:'M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4',
  moon:'M20 15.3A9 9 0 0 1 8.7 4 9 9 0 1 0 20 15.3Z',
  sun:'M12 2v2m0 16v2m10-10h-2M4 12H2m17.1-7.1-1.4 1.4M6.3 17.7l-1.4 1.4m14.2 0-1.4-1.4M6.3 6.3 4.9 4.9M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
};
const icon = name => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = iso => new Date(iso+'T12:00:00');
function iso(d) {
  return [String(d.getFullYear()).padStart(4,'0'), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
const now = new Date();
const thisMonth = new Date(now.getFullYear(),now.getMonth(),1);
let month = thisMonth;
let role = null;
const onlinePortal=typeof location!=='undefined' && /^https?:$/.test(location.protocol) && !new URLSearchParams(location.search).has('local');
let cloud,stopWatch,networkBusy=false;
const blankPanel=()=>({company:'Clientes',projects:[],tasks:[],invoices:[]});
async function network(action) {
  if(networkBusy) return false;
  networkBusy=true;
  document.body.inert=true;
  try { await action(); return true; }
  catch(error) {
    const messages={'permission-denied':role==='client'?'No se pudo guardar. Comprueba que publicaste las reglas actuales de Firestore y que el navegador no bloquea firestore.googleapis.com.':'Acceso denegado. Comprueba el correo administrador y las reglas actuales de Firestore.','auth/invalid-credential':'La clave personal no coincide.','auth/email-already-in-use':'Esta clave ya está asignada.','auth/unauthorized-domain':'Autoriza este dominio en Firebase Authentication.','auth/operation-not-allowed':'Activa Correo electrónico/contraseña en Firebase Authentication → Sign-in method para crear clientes.'};
    reportError(messages[error.code]||error.message||'No se pudo conectar.'); return false;
  } finally { document.body.inert=false; networkBusy=false; }
}
async function connectPortal(method,code) {
  cloud=await import('./cloud.mjs');
  if(method==='google') await cloud.google();
  if(method==='client') await cloud.enter(code);
  const session=await cloud.session();
  if(!session) return;
  clients=session.clients; role=session.role;
  notificationClearedAt=readNotificationClear();
  notificationReadIds=readNotificationReads();
  const first=Object.keys(clients)[0];
  if(first) openClient(first);
  else {activeClient=''; data=blankPanel();render();}
  syncNotificationWatches();
}
function watchPanel(id) {
  stopWatch?.();
  let incoming=[];
  stopWatch=cloud.watch(id,role==='admin',(kind,value)=>{
    if(activeClient!==id||!role) return;
    if(kind==='comments') incoming=value;
    if(kind==='panel' && value.closed){incoming=[];dialog.close();view='board';}
    const base=kind==='panel'?value:clients[id];
    const tasks=base.tasks.map(t=>({...t,comments:[...(t.comments||[]).filter(c=>!c.remote),
      ...incoming.filter(c=>c.taskId===t.id).map(c=>({...c,author:base.company}))].sort((a,b)=>a.date.localeCompare(b.date))}));
    clients[id]=data={...base,tasks};
    refreshNotifications();
    if(!dialog.open) render();
    else {
      const thread=dialog.querySelector('[data-thread]');
      const task=tasks.find(t=>t.id===thread?.dataset.thread);
      if(task){draftComments=task.comments;if(role==='client') taskPhotos=[...(task.photos||[])];thread.querySelector('[data-comments]').innerHTML=commentsHtml();loadPhotos();}
    }
  },e=>{if(role==='client' && e.code==='permission-denied'){stopWatch?.();role=null;clients={};data=blankPanel();dialog.close();render();cloud.logout();}tell(e.message);});
}
let view = 'board';
let activeTag = '';
let scheduleMode = 'pending';
let scheduleExpanded = false;
let scheduleProject = '';
let scheduleVisible = false;
let draftTags = [];
let draftComments = [];
let pendingTaskDate = '';
let commentReads = {};
let notificationClearedAt='';
let notificationReadIds=new Set();
const notificationPanels=new Map();
const notificationStops=new Map();
let taskPhotos = [];
let commentPhotos = [];
let lightboxPhotos=[];
let lightboxIndex=0;
let editingCommentId = null;
const photoUrls = new Map();
const photoListeners=new Map();
let invoiceDrafts = new Map();
let dark = false;
let filters = {month:'', project:'', search:''};
let invoiceType = 'Servicio';
let activeClient = 'principal';
let clients = {};
let adminCode = 'admin123';
let adminClient = 'principal';
let timer;
let dragId;
const uid = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+Math.random().toString(36).slice(2);
function seed() {
  const stamp = n => iso(new Date(thisMonth.getFullYear(),thisMonth.getMonth(),n));
  const projects = [{id:'p1',name:'Contenido orgánico'},{id:'p2',name:'Campaña de temporada'},{id:'p3',name:'Identidad visual'}];
  const rows = [
    ['Reel de lanzamiento', 4,'p2',3,'Reel, Instagram'],
    ['Carrusel de producto', 8,'p1',3,'Carrusel, Instagram'],
    ['Historias del equipo', 11,'p1',2,'Historias'],
    ['Sesión de producto', 13,'p3',3,'Fotografía'],
    ['Reel detrás de cámaras', 17,'p1',1,'Reel, Instagram'],
    ['Anuncio de temporada', 19,'p2',2,'Meta Ads, Publicidad'],
    ['Kit de plantillas', 22,'p3',1,'Diseño'],
    ['Resumen del mes', 27,'p1',0,'Carrusel, Instagram']
  ];
  return {company:'Estudio Áurea', clientCode:'cliente123', adminCode:'admin123',projects,
    tasks:rows.map(([name,day,project,index,tags],i)=>({id:'t'+i,name,date:stamp(day),project,status:statuses[index],tags:tags.split(', '),notes:''})),
    invoices:[
      {id:'i1',name:'Plan mensual de contenido',date:stamp(3),project:'p1',type:'Servicio',notes:'Plan editorial y producción de contenido para redes.',
        items:[{id:'l1',name:'Planificación editorial',price:12000,payments:[{amount:12000,date:stamp(3)}]},{id:'l2',name:'Producción de reels y carruseles',price:36000,payments:[{amount:36000,date:stamp(3)}]}]},
      {id:'i2',name:'Diseño de identidad visual',date:stamp(8),project:'p3',type:'Servicio',notes:'Diseño y entrega de plantillas.',
        items:[{id:'l1',name:'Diseño de identidad',price:20000,payments:[{amount:10000,date:stamp(8)}]},{id:'l2',name:'Kit de plantillas',price:12000,payments:[]}]},
      {id:'i3',name:'Anuncio de temporada',date:stamp(15),project:'p2',type:'Publicidad',notes:'Pauta de la campaña en Meta Ads.',
        items:[{id:'l1',name:'Configuración de campaña',price:5000,payments:[]},{id:'l2',name:'Pauta en Meta Ads',price:12500,payments:[]}]}
    ]};
}
let data = seed();
let storageReady = true;
try {
  dark = localStorage.getItem(key+'-theme')==='dark';
  const saved = !onlinePortal && localStorage.getItem(key);
  if (saved) {
    const snapshot=JSON.parse(saved);
    if (snapshot.clients) {
      clients=snapshot.clients;
      adminCode=snapshot.adminCode;
      adminClient=Object.hasOwn(clients,snapshot.adminClient)?snapshot.adminClient:Object.keys(clients)[0];
      activeClient=adminClient||'';
      data=clients[activeClient]??blankPanel();
    } else {
      data=snapshot;
      adminCode=data.adminCode||adminCode;
    }
    data.invoices = data.invoices.map(invoice=>{
      if (invoice.items) return invoice;
      const price = Math.round(invoice.amount*100);
      const payments = price>0 && invoice.status==='Pagada'?[{amount:price,date:invoice.date}]:[];
      return {...invoice,items:[{id:'legacy',name:invoice.name,price,payments}]};
    });
  }
} catch { storageReady = false; }
if(activeClient) clients[activeClient]=data;
document.documentElement.dataset.theme = dark?'dark':'light';
const decision=document.querySelector('#decision');
function confirmAction(message,label,destructive=true){
  if(decision.open) return Promise.resolve(false);
  decision.querySelector('h2').textContent=label;
  decision.querySelector('p').textContent=message;
  const [cancel,accept]=decision.querySelectorAll('button');
  cancel.onclick=()=>decision.close('cancel');
  accept.textContent=label;
  accept.className='btn '+(destructive?'btn-danger':'btn-primary');
  accept.onclick=()=>decision.close('confirm');
  decision.returnValue='';
  return new Promise(resolve=>{
    decision.addEventListener('close',()=>{syncBackNavigation();resolve(decision.returnValue==='confirm');},{once:true});
    decision.showModal();syncBackNavigation();
  });
}
function reportError(message){tell(message,true);}
function tell(message,isError=false) {
  notice.dataset.kind=isError?'error':'status';
  notice.setAttribute?.('role',isError?'alert':'status');
  notice.textContent = message;
  clearTimeout(timer);
  notice.setAttribute('popover','manual');
  if(notice.isConnected && typeof notice.showPopover==='function') notice.showPopover();
  timer=setTimeout(()=>{notice.hidePopover?.();notice.textContent='';},3000);
}
async function save(update,message) {
  if (role !== 'admin') return false;
  const previousProjects=new Map(data.tasks.map(task=>[task.id,task.project]));
  const newItems=new Set(update.tasks.filter(task=>previousProjects.get(task.id)!==task.project).map(task=>task.id));
  const updated=syncDraftInvoices(update,newItems);
  if(onlinePortal) {
    if(!await network(()=>cloud.write(activeClient,updated))) return false;
    clients[activeClient]=data=updated;
  } else if(!persistClient(updated)) return false;
  dialog.close();
  render();
  tell(message);
  return true;
}
function storeClients(next,code=adminCode,selected=adminClient) {
  try {
    localStorage.setItem(key,JSON.stringify({clients:next,adminCode:code,adminClient:selected}));
    clients=next;
    adminCode=code;
    adminClient=selected;
    storageReady = true;
    return true;
  } catch {
    tell('El navegador no pudo guardar los cambios. Revisa el almacenamiento local.');
    return false;
  }
}
function latestClients() {
  if(onlinePortal) return clients;
  try { return JSON.parse(localStorage.getItem(key))?.clients??clients; }
  catch { return clients; }
}
function persistClient(update,code=adminCode) {
  if (!storeClients({...latestClients(),[activeClient]:update},code)) return false;
  data=update;
  return true;
}
function openClient(id) {
  clients=latestClients();
  if (!Object.hasOwn(clients,id)) return;
  activeClient=id;
  data=clients[id];
  if(role==='client'){notificationClearedAt=readNotificationClear();notificationReadIds=readNotificationReads();}
  try { commentReads=JSON.parse(localStorage.getItem(commentReadKey()))??{}; }
  catch { commentReads={}; }
  view='board'; month=thisMonth; activeTag=''; scheduleMode='pending'; scheduleExpanded=false; scheduleProject=''; scheduleVisible=false; invoiceType='Servicio'; filters={month:'',project:'',search:''};
  if(onlinePortal) watchPanel(id); else if (role==='admin') storeClients(clients,adminCode,id);
  dialog.close();
  render();
}
const instagram = 'https://www.instagram.com/aeproject.ve/';
const brand = '<a class="brandline brand-link" href="'+instagram+'" target="_blank" rel="noopener noreferrer" aria-label="Ae Project Studio en Instagram"><span class="brandmark">Ae</span><span>Ae Project <small>Studio</small></span></a>';
const button = (name,label,action,extra='') => '<button type="button" class="square" aria-label="'+label+'" title="'+label+'" data-action="'+action+'" '+extra+'>'+icon(name)+'</button>';
const options = (list, active) => list.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===active?' selected':'')+'>'+esc(label)+'</option>').join('');
const projectOptions = () => data.projects.map(p=>[p.id,p.name]);
const projectName = id => data.projects.find(p=>p.id===id)?.name ?? 'Sin proyecto';
const tags = task => task.tags.map(tag=>'<span class="chip">'+esc(tag)+'</span>').join('');
const warning = task => overdue(task)?'<span class="overdue" role="img" aria-label="Contenido atrasado" title="Contenido atrasado"></span>':'';
const commentReadKey = () => key+'-comments-'+activeClient+'-'+role;
const notificationKey=()=>key+'-notifications-'+role+(role==='client'?'-'+activeClient:'');
function readNotificationClear(){try{return localStorage.getItem(notificationKey())||'';}catch{return '';}}
function readNotificationReads(){try{return new Set(JSON.parse(localStorage.getItem(notificationKey()+'-read'))||[]);}catch{return new Set();}}
function notificationId(clientId,comment){return clientId+':'+(comment.id||comment.date);}
function notificationStamp(comment){return comment.notifiedAt||comment.date||'';}
function saveNotificationReads(){try{localStorage.setItem(notificationKey()+'-read',JSON.stringify([...notificationReadIds].slice(-120)));}catch{}}
function notificationSources(){
  if(role==='admin') return [...new Set([...Object.keys(clients),...notificationPanels.keys()])].map(id=>[id,notificationPanels.get(id)||clients[id]]).filter(([,panel])=>panel);
  return [[activeClient,data]];
}
function notificationItems(){
  if(!role) return [];
  return notificationSources().flatMap(([clientId,panel])=>(panel.tasks||[]).flatMap(task=>(task.comments||[])
    .filter(comment=>commentRole(comment)!==role && (role==='admin'||comment.notifyClient===true) && notificationStamp(comment)>notificationClearedAt && !notificationReadIds.has(notificationId(clientId,comment)))
    .map(comment=>({clientId,company:panel.company,task,comment})))).sort((a,b)=>notificationStamp(b.comment).localeCompare(notificationStamp(a.comment))).slice(0,12);
}
function notificationPanelHtml(){
  const items=notificationItems();
  return `<div class="notification-popover"><div class="notification-head"><strong>Notificaciones</strong>${items.length?'<button type="button" data-action="notifications-clear">Borrar todo</button>':''}</div>
    ${items.length?`<div class="notification-list">${items.map(({clientId,company,task,comment})=>`<button type="button" class="notification-item" data-action="notification-open" data-client="${esc(clientId)}" data-id="${esc(task.id)}" data-comment="${esc(comment.id)}"><strong>${esc(role==='admin'?company:'Daniel Ae')} · ${esc(task.name)}</strong><span>${esc((comment.text||'Foto adjunta').slice(0,110))}</span><time datetime="${esc(notificationStamp(comment))}">${new Date(notificationStamp(comment)).toLocaleString('es',{dateStyle:'short',timeStyle:'short'})}</time></button>`).join('')}</div>`:'<p class="notification-empty">No hay avisos nuevos.</p>'}</div>`;
}
function notificationControl(){
  const count=notificationItems().length;
  return `<details class="notifications"><summary class="square" aria-label="Notificaciones${count?' ('+count+')':''}" title="Notificaciones">${icon('bell')}${count?`<span class="notification-count">${count}</span>`:''}</summary>${notificationPanelHtml()}</details>`;
}
function refreshNotifications(){
  const control=app.querySelector('.notifications');
  if(!control) return;
  const count=notificationItems().length;
  control.querySelector('summary').setAttribute('aria-label',`Notificaciones${count?' ('+count+')':''}`);
  control.querySelector('.notification-count')?.remove();
  if(count) control.querySelector('summary').insertAdjacentHTML('beforeend',`<span class="notification-count">${count}</span>`);
  control.querySelector('.notification-popover').outerHTML=notificationPanelHtml();
}
function syncNotificationWatches(){
  if(!onlinePortal||role!=='admin'||!cloud) return;
  for(const [id,stop] of notificationStops) if(!Object.hasOwn(clients,id)){stop();notificationStops.delete(id);notificationPanels.delete(id);}
  for(const id of Object.keys(clients)) {
    if(notificationStops.has(id)) continue;
    let workspace=clients[id],incoming=[];
    notificationStops.set(id,cloud.watch(id,true,(kind,value)=>{
      if(kind==='panel') workspace=value;
      else incoming=value;
      if(!workspace)return;
      notificationPanels.set(id,{...workspace,tasks:(workspace.tasks||[]).map(task=>({...task,comments:[...(task.comments||[]).filter(c=>!c.remote),...incoming.filter(c=>c.taskId===task.id).map(c=>({...c,author:workspace.company}))]}))});
      refreshNotifications();
    },error=>console.error('[Notificaciones]',error)));
  }
}
function stopNotificationWatches(){for(const stop of notificationStops.values())stop();notificationStops.clear();notificationPanels.clear();}
function latestIncomingComment(task) {
  const comments=task.comments??[];
  for (let i=comments.length-1;i>=0;i--) {
    const comment=comments[i];
    const authorRole=commentRole(comment);
    if (authorRole!==role && (role==='admin'||comment.notifyClient===true) && notificationStamp(comment)>notificationClearedAt && !notificationReadIds.has(notificationId(activeClient,comment))) return comment.id??comment.date+'-'+i;
  }
  return null;
}
function unreadCommentDot(task) {
  const incoming=latestIncomingComment(task);
  return incoming&&incoming!==commentReads[task.id]?`<span class="unread-comment" data-unread-task="${esc(task.id)}" role="img" aria-label="Comentarios sin leer" title="Comentarios sin leer"></span>`:'';
}
function readComments(task) {
  const incoming=latestIncomingComment(task);
  for(const comment of task.comments||[]) if(commentRole(comment)!==role && (role==='admin'||comment.notifyClient===true)) notificationReadIds.add(notificationId(activeClient,comment));
  saveNotificationReads();refreshNotifications();
  if(incoming){commentReads[task.id]=incoming;try {localStorage.setItem(commentReadKey(),JSON.stringify(commentReads));} catch {}}
  app.querySelectorAll('[data-unread-task="'+CSS.escape(task.id)+'"]').forEach(dot=>dot.remove());
  dialog.querySelectorAll('[data-unread-task="'+CSS.escape(task.id)+'"]').forEach(dot=>dot.remove());
}
function refreshCommentIndicators() {
  if (!role||view!=='board'||backLayer()) return;
  const latest=latestClients()[activeClient];
  if (!latest) return;
  const byTask=new Map(latest.tasks.map(task=>[task.id,task.comments]));
  let changed=false;
  const tasks=data.tasks.map(task=>{
    const comments=byTask.get(task.id);
    if (!comments||comments.length===(task.comments?.length??0)) return task;
    changed=true;
    return {...task,comments};
  });
  if (changed) {
    data={...data,tasks};
    render();
  }
}
window.addEventListener('storage',event=>{ if(event.key!==key) return;
  if(!onlinePortal && role==='client'){const latest=latestClients()[activeClient];
    if(!latest){role=null;data=blankPanel();dialog.close();render();return;}
    if(!!latest.closed!==!!data.closed){data=latest;dialog.close();view='board';render();return;}}
  refreshCommentIndicators(); });
const themeButton = () => button(dark?'sun':'moon',dark?'Activar modo claro':'Activar modo oscuro','theme','aria-pressed="'+dark+'"');
const empty = message => '<p class="empty">'+message+'</p>';
function login() {
  const demoClient = Object.values(clients).some(client=>client.clientCode==='cliente123');
  const demo = !onlinePortal && (demoClient || adminCode==='admin123');
  app.innerHTML = `<div class="login"><section class="login-art">${brand}<div><h1>Portal de clientes</h1><p>Calendario, proyectos y facturas en un solo lugar.</p></div><footer><a href="${instagram}" target="_blank" rel="noopener noreferrer" aria-label="Ae Project Studio en Instagram">Ae Project Studio</a></footer></section>
    <main class="login-main"><div class="login-theme">${themeButton()}</div><form id="login"><span class="eyebrow">Acceso al portal</span><h2>Inicia sesión</h2><p class="intro">Introduce tu clave personal para continuar.</p>
    <label class="field">Clave personal<input type="password" name="code" placeholder="Tu clave de acceso" required autocomplete="current-password"></label>
    <p id="login-error" role="alert" hidden>La clave no coincide. Inténtalo de nuevo.</p><button class="btn btn-primary">Entrar al portal</button>
    ${!storageReady ? '<p class="empty">El almacenamiento local está deshabilitado en este navegador.</p>' : ''}
    ${demo?`<div class="demo"><strong>Claves de prueba</strong>${demoClient?'<div><span>Cliente</span><code>cliente123</code></div>':''}${adminCode==='admin123'?'<div><span>Administrador</span><code>admin123</code></div>':''}</div>`:''}</form>
    ${onlinePortal?'<div class="login-admin"><details><summary>Acceso al equipo</summary><div class="login-admin-menu"><p>Solo para administración</p><button type="button" class="btn btn-secondary" data-action="google">Entrar con Google</button></div></details></div>':''}</main></div>`;
}
function accountMenu(admin) {
  return `<details class="account"><summary class="avatar profile-button" aria-label="Menú de usuario" title="Menú de usuario">${icon('user')}</summary>
    <div class="account-backdrop" data-account-backdrop aria-hidden="true"></div>
    <nav class="account-popover" aria-label="Menú de usuario">
    <button data-action="board" ${view==='board'?'aria-current="page"':''}>${icon('board')} Panel</button>
    <button data-action="profile" ${view==='profile'?'aria-current="page"':''}>${icon('file')} Facturas</button>
    ${admin?`<button data-action="clients">${icon('user')} Clientes</button><button data-action="settings">${icon('settings')} Ajustes</button>`:''}
    <button data-action="logout">${icon('exit')} Cerrar sesión</button></nav></details>`;
}
function render(transition=false) {
  if (!role) login();
  else if(role==='admin' && !activeClient) {
    app.innerHTML='<main class="content"><h1>Clientes</h1><p>Crea el primer cliente para abrir su panel.</p><button class="btn btn-primary" data-action="client-new">Nuevo cliente</button> <button class="btn btn-secondary" data-action="logout">Cerrar sesión</button></main>';
  } else {
    const admin = role==='admin';
    app.innerHTML = `<main class="content${transition?' view-enter':''}">${!admin&&data.closed?closedSummary():view==='board'?board(admin):billing(admin)}</main>`;
  }
  if(role==='admin') syncNotificationWatches();
  syncBackNavigation();
}
// An extra same-URL entry exists only while there is a layer to dismiss.
// Removing it after an explicit close keeps browser Back free on the home screen.
const backMarker = 'aePortalBack';
let removingBackEntry = false;
function backLayer() {
  if(photoLightbox.open) return photoLightbox;
  if(decision?.open) return decision;
  if (dialog.open) return dialog.querySelector('.floating-control[open]')??dialog;
  return app.querySelector('.floating-control[open],.account[open],.notifications[open]');
}
function syncBackNavigation() {
  if (removingBackEntry) return;
  const guarded=Boolean(history.state?.[backMarker]);
  const needsGuard=Boolean(role && (backLayer()||view!=='board'));
  if (needsGuard&&!guarded) history.pushState({...history.state,[backMarker]:true},'');
  else if (!needsGuard&&guarded) {
    removingBackEntry=true;
    history.back();
  }
}
window.addEventListener('popstate',()=>{
  if (removingBackEntry) {
    removingBackEntry=false;
    syncBackNavigation();
    return;
  }
  if (!role||history.state?.[backMarker]) {
    syncBackNavigation();
    return;
  }
  const layer=backLayer();
  if (layer===photoLightbox) photoLightbox.close();
  else if (layer===decision && decision) decision.close('cancel');
  else if (layer===dialog) dialog.close();
  else if (layer) {
    layer.open=false;
    layer.querySelector('summary')?.focus();
  } else if (view!=='board') {
    view='board';
    render(true);
    app.querySelector('.account summary')?.focus();
  }
  syncBackNavigation();
});
const tagKey = tag => tag.toLocaleLowerCase('es');
function tagCatalog() {
  const catalog = new Map((data.tagLibrary??[]).map(label=>[tagKey(label),{key:tagKey(label),label,count:0}]));
  for (const task of data.tasks) {
    for (const [key,label] of new Map(task.tags.map(tag=>[tagKey(tag),tag]))) {
      const entry = catalog.get(key);
      if (entry) entry.count++;
      else catalog.set(key,{key,label,count:1});
    }
  }
  return [...catalog.values()].sort((a,b)=>a.label.localeCompare(b.label,'es'));
}
function matchesTag(task) {
  return !activeTag || task.tags.some(tag=>tagKey(tag)===activeTag);
}
const matchesSchedule = task => matchesTag(task) && (scheduleMode==='published' ? task.status==='Publicada' && (!scheduleProject||task.project===scheduleProject) : task.status!=='Publicada');
function tagFilters(catalog) {
  if (!catalog.length) return '';
  return `<div class="tag-filter"><span class="tag-filter-icon" aria-hidden="true">#</span>${styledSelect('Filtrar fichas por etiqueta',[['','Todas las etiquetas'],...catalog.map(({key,label})=>[key,label])],activeTag,'id="tag-filter"')}</div>`;
}
function board(admin) {
  const catalog = tagCatalog().filter(tag=>tag.count);
  if (activeTag && !catalog.some(tag=>tag.key===activeTag)) activeTag='';
  const visible = data.tasks.filter(matchesTag);
  const scheduleProjects=data.projects.filter(project=>visible.some(task=>task.project===project.id));
  if(scheduleProject&&!scheduleProjects.some(project=>project.id===scheduleProject)) scheduleProject='';
  const scheduleScope=visible.filter(task=>scheduleMode!=='published'||!scheduleProject||task.project===scheduleProject);
  const scheduleAll = visible.filter(matchesSchedule);
  const scheduleShown = scheduleExpanded?scheduleAll:scheduleAll.slice(0,8);
  const publishedTotal=scheduleScope.filter(task=>task.status==='Publicada').length;
  const pendingTotal=scheduleScope.length-publishedTotal;
  const projectCards=data.projects.map(p=>{
    const tasks=data.tasks.filter(t=>t.project===p.id);
    const done=tasks.filter(t=>t.status==='Publicada').length;
    const percent=tasks.length?Math.round(done/tasks.length*100):0;
    return {complete:tasks.length>0&&done===tasks.length,html:`<button type="button" class="project" data-action="project-open" data-id="${esc(p.id)}"><span class="project-head"><strong>${esc(p.name)}</strong><span>${percent}%</span></span><progress value="${percent}" max="100" aria-label="Progreso de ${esc(p.name)}"></progress><small>${done} de ${tasks.length} publicadas</small></button>`};
  });
  const openProjects=projectCards.filter(p=>!p.complete);
  const completedProjects=projectCards.filter(p=>p.complete);
  const active = data.tasks.filter(t=>t.date.slice(0,7)===iso(month).slice(0,7));
  const published = active.filter(t=>t.status==='Publicada').length;
  const pending = data.invoices.filter(i=>missingPrices(i)).length;
  const metrics = [['calendar',active.length,'Fichas del mes'],['check',published,'Publicadas este mes'],['layers',data.projects.length,'Proyectos']];
  return `<div class="hero"><div><p class="eyebrow">Panel de contenido</p><h1>${esc(data.company)}</h1><p>Planificación editorial y avance de proyectos</p></div>
    <div class="hero-tools">${admin?'<button class="btn btn-primary" data-action="task-new">'+icon('plus')+' Nueva ficha</button>':''}${themeButton()}${notificationControl()}${accountMenu(admin)}</div></div>
    <div class="metrics">${metrics.map(([glyph,count,label])=>`<div class="card metric"><div class="metric-icon">${icon(glyph)}</div><div><strong>${count}</strong><p>${label}</p></div></div>`).join('')}</div>
    ${admin&&pending?`<button class="invoice-alert" data-action="invoice-alert"><span class="overdue" aria-hidden="true"></span>${pending} ${pending===1?'factura con precios pendientes':'facturas con precios pendientes'}</button>`:''}
    ${tagFilters(catalog)}
    <div class="board"><button type="button" class="btn btn-secondary mobile-schedule-button" data-action="schedule-toggle" aria-expanded="${scheduleVisible}">${scheduleVisible?'Ocultar':'Ver'} agenda de trabajo</button><section class="card panel schedule-panel" data-mobile-visible="${scheduleVisible}"><div class="panel-head"><div><h2>Agenda de trabajo</h2><p>${pendingTotal} pendientes · ${publishedTotal} publicadas</p></div>
    ${admin?button('plus','Añadir ficha','task-new'):''}</div>
    <div class="schedule-filters" role="group" aria-label="Mostrar fichas en la agenda"><button type="button" data-action="schedule-mode" data-id="pending" aria-pressed="${scheduleMode==='pending'}">Pendientes</button><button type="button" data-action="schedule-mode" data-id="published" aria-pressed="${scheduleMode==='published'}">Publicadas</button></div>
    ${scheduleMode==='published'&&scheduleProjects.length>1?`<div class="schedule-project"><span>Proyecto</span>${styledSelect('Filtrar agenda por proyecto',[['','Todos los proyectos'],...scheduleProjects.map(project=>[project.id,project.name])],scheduleProject,'id="schedule-project"')}</div>`:''}
    <div class="task-list">${scheduleShown.map((t,i)=>`<article class="task" data-task="${esc(t.id)}" data-color="${tones[t.status]}" draggable="${admin}">
      <button class="task-main" data-action="task" data-id="${esc(t.id)}"><strong>${warning(t)}${unreadCommentDot(t)}${esc(t.name)}</strong><time datetime="${esc(t.date)}">${displayDate(t.date)}</time> · <span>${statusMark(t.status)}</span><div>${tags(t)}</div></button>
      ${admin?`<div class="task-controls"><button aria-label="Subir ${esc(t.name)}" data-action="up" data-id="${esc(t.id)}" ${i===0?'disabled':''}>↑</button>
      <button aria-label="Bajar ${esc(t.name)}" data-action="down" data-id="${esc(t.id)}" ${i===scheduleShown.length-1?'disabled':''}>↓</button></div>`:''}</article>`).join('') || empty(scheduleMode==='published'?'Todavía no hay fichas publicadas.':'No hay fichas pendientes.')}</div>
    ${scheduleAll.length>8?`<button type="button" class="btn btn-secondary schedule-more" data-action="schedule-more">${scheduleExpanded?'Mostrar menos':'Ver todas las '+scheduleAll.length+' fichas'}</button>`:''}</section>
    <div><section class="card panel calendar-panel"><div class="panel-head"><div><h2>Calendario de contenido</h2>${admin?'<p>Selecciona un día para crear una ficha o arrastra una ficha para reprogramarla.</p>':''}</div></div>
    <div class="panel-head"><span class="month">${monthName.format(month)}</span><div class="actions">
    ${button('back','Mes anterior','prev')}<button class="btn btn-secondary btn-sm" data-action="today">Hoy</button>${button('next','Mes siguiente','next')}</div></div>
    ${calendar(admin,visible)}
    </section><section class="card panel projects"><div class="panel-head"><div><h2>Progreso por proyecto</h2><p>Fichas publicadas sobre el total de cada proyecto</p></div>
    ${admin?button('plus','Añadir proyecto','project-new'):''}</div><div class="projects-grid">${openProjects.map(p=>p.html).join('')||empty(completedProjects.length?'Todos los proyectos tienen sus fichas publicadas.':'Todavía no hay proyectos.')}</div>
    ${completedProjects.length?`<details class="completed-projects"><summary>Proyectos finalizados <span>${completedProjects.length}</span></summary><div class="projects-grid">${completedProjects.map(p=>p.html).join('')}</div></details>`:''}</section></div></div>`;
}
function calendar(admin,visible) {
  const first = new Date(+month);
  first.setDate(1-(month.getDay()+6)%7);
  const length = new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const count = Math.ceil((length+(month.getDay()+6)%7)/7)*7;
  const days = Array.from({length:count},(_,i)=>{
    const d = new Date(+first);
    d.setDate(first.getDate()+i);
    const stamp = iso(d);
    const today = stamp===iso(now);
    const number=`<time class="day-number ${today?'today':''}" datetime="${stamp}" ${today?'aria-current="date"':''} title="${dayName.format(d)}">${d.getDate()}</time>`;
    const label='Crear ficha para '+displayDate(stamp);
    return `<div class="day ${d.getMonth()===month.getMonth()?'':'outside'}" data-day="${stamp}">${admin?
      `<button type="button" class="day-add" data-action="task-new" data-date="${stamp}" aria-label="${label}" title="${label}">${number}<span aria-hidden="true">+</span></button>`:number}
    ${visible.filter(t=>t.date===stamp).map(t=>`<button class="event" data-task="${esc(t.id)}" data-id="${esc(t.id)}" data-action="task" data-color="${tones[t.status]}" draggable="${admin}" title="${esc(t.name)}${overdue(t)?' · Contenido atrasado':''}">${warning(t)}${unreadCommentDot(t)}${esc(t.name)}</button>`).join('')}</div>`;
  });
  return `<div class="calendar-wrap" tabindex="0" aria-label="Calendario de ${esc(monthName.format(month))}"><div class="calendar">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d=>'<div class="weekday">'+d+'</div>').join('')}${days.join('')}</div></div>`;
}
function billing(admin) {
  const category = visibleInvoices().filter(invoiceInCategory);
  const drafts = data.invoices.filter(i=>i.draft).length;
  const months = [...new Set(category.map(i=>i.date.slice(0,7)))].sort().reverse();
  const projects = projectOptions().filter(([id])=>category.some(i=>i.project===id));
  return `<div class="hero"><div><p class="eyebrow">Perfil del cliente</p><h1>Facturas</h1><p>${esc(data.company)}</p></div><div class="hero-tools">${admin?'<button class="btn btn-primary" data-action="invoice-new">'+icon('plus')+' Nueva factura</button>':''}${themeButton()}${notificationControl()}${accountMenu(admin)}</div></div>
    <div class="billing"><section class="card panel billing-controls">
    <div class="invoice-segments${admin?' with-drafts':''}" role="group" aria-label="Categoría de facturas">${[['Servicio','Planes y proyectos'],['Publicidad','Campañas de publicidad'],...(admin?[['Borradores','Borradores · '+drafts]]:[])].map(([id,label])=>
      `<button type="button" data-action="invoice-category" data-id="${id}" aria-pressed="${id===invoiceType}">${label}</button>`).join('')}</div>
    <div class="filters" aria-label="Filtros de facturas"><label class="field invoice-search">Buscar<input type="search" id="invoice-search" value="${esc(filters.search)}" placeholder="Factura, proyecto o trabajo"></label>
    <div class="field"><span>Mes</span>${styledSelect('Mes',[['','Todos los meses'],...months.map(m=>[m,monthName.format(date(m+'-01'))])],filters.month,'data-filter="month"')}</div>
    <div class="field"><span>Proyecto</span>${styledSelect('Proyecto',[['','Todos los proyectos'],...projects],filters.project,'data-filter="project"')}</div>
    <button type="button" class="btn btn-secondary" data-action="invoice-clear"${filters.month||filters.project||filters.search?'':' hidden'}>Limpiar filtros</button></div></section>
    <section id="invoice-results" aria-label="${invoiceType==='Borradores'?'Borradores':'Facturas emitidas'}">${invoiceResults()}</section></div>`;
}
const invoiceInCategory = invoice => invoiceType==='Borradores'?Boolean(invoice.draft):!invoice.draft&&invoice.type===invoiceType;
const searchKey = value => value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu,'');
function invoiceResults() {
  const query = searchKey(filters.search).trim().split(/\s+/).filter(Boolean);
  const list = visibleInvoices().filter(i=>{
    if (!invoiceInCategory(i) || (filters.month&&!i.date.startsWith(filters.month)) || (filters.project&&i.project!==filters.project)) return false;
    const text = searchKey([i.name,projectName(i.project),...i.items.map(item=>item.name)].join(' '));
    return query.every(term=>text.includes(term));
  }).sort((a,b)=>Number(Boolean(b.draft))-Number(Boolean(a.draft))||b.date.localeCompare(a.date));
  const noun=invoiceType==='Borradores'?(list.length===1?'borrador':'borradores'):invoiceType==='Publicidad'?(list.length===1?'gasto registrado':'gastos registrados'):(list.length===1?'factura emitida':'facturas emitidas');
  return `<p class="result-count" role="status">${list.length} ${noun}</p><div class="invoice-grid">${list.map(invoiceCard).join('')||empty('No hay resultados para esta selección.')}</div>`;
}
const money = cents => cash.format(cents/100);
const paid = item => item.payments.reduce((sum,p)=>sum+p.amount,0);
function visibleInvoices() {
  if (role==='admin') return data.invoices;
  return data.invoices.filter(invoice=>!invoice.draft)
    .map(invoice=>({...invoice,items:invoice.items.filter(item=>item.price!=null)}))
    .filter(invoice=>invoice.items.length);
}
const missingPrices = invoice => invoice.items.filter(item=>item.price===null).length;
const itemPrice = item => item.price===null?'Sin precio':money(item.price);
function invoiceTotals(invoice) {
  const total = invoice.items.reduce((sum,item)=>sum+item.price,0);
  // Publicidad registra un gasto pagado directamente por el cliente; no genera saldo a cobrar.
  if(invoice.type==='Publicidad') return {total,received:0,due:0,credit:0};
  const received = invoice.items.reduce((sum,item)=>sum+paid(item),0);
  return {total,received,due:Math.max(0,total-received),credit:Math.max(0,received-total)};
}
function invoiceBadge(totals,invoice) {
  const missing=missingPrices(invoice);
  if (missing) return `<span class="badge warning">${invoice.draft?'':'Requiere revisión · '}${missing} ${missing===1?'precio pendiente':'precios pendientes'}</span>`;
  if (invoice.draft) {
    return '<span class="badge info">Borrador listo para revisar</span>';
  }
  if (invoice.type==='Publicidad') return '<span class="badge info">Gasto registrado</span>';
  if (totals.credit>0) return '<span class="badge info">Saldo a favor</span>';
  const status = totals.due===0?'Pagada':totals.received?'Abonada':'Pendiente';
  return `<span class="badge ${totals.due===0?'success':'warning'}">${status}</span>`;
}
function invoiceCard(i) {
  const totals = invoiceTotals(i);
  if (i.draft) return `<article class="draft-card"><div><p class="eyebrow">Borrador</p><h3>${esc(i.name)}</h3>
    <p>${esc(projectName(i.project))} · ${i.items.length} ${i.items.length===1?'ítem':'ítems'}</p></div>
    <div>${invoiceBadge(totals,i)}<p>${missingPrices(i)?'Subtotal con precio':'Total previsto'} · ${money(totals.total)}</p></div>
    <button class="btn btn-primary draft-review" data-action="invoice-edit" data-id="${esc(i.id)}">Revisar borrador</button></article>`;
  return `<article class="invoice invoice-card"><div class="invoice-identity"><div class="invoice-glyph">${icon('file')}</div><div>
    <p class="invoice-project">${esc(projectName(i.project))}</p><h3>${esc(i.name)}</h3><p>${displayDate(i.date)} · ${i.items.length} ${i.items.length===1?'ítem':'ítems'}</p>${invoiceBadge(totals,i)}</div></div>
      <div class="invoice-work"><h4>Trabajos</h4>
      <ul class="invoice-preview">${i.items.slice(0,3).map(item=>`<li><span>${esc(item.name)}</span><strong>${itemPrice(item)}</strong></li>`).join('')}</ul>
      ${i.items.length>3?`<p>+ ${i.items.length-3} más</p>`:''}</div>
      <footer><div class="invoice-amount">${i.type==='Publicidad'?`<p>Gasto de publicidad</p><strong>${money(totals.total)}</strong><p>Pagado directamente por el cliente</p>`:`<p>Total por pagar</p><strong>${money(totals.due)}</strong><p>${missingPrices(i)?'Subtotal con precio':'Importe original'} · ${money(totals.total)}</p><p>Abonado · ${money(totals.received)}</p>${totals.credit?`<p>Saldo a favor · ${money(totals.credit)}</p>`:''}`}</div><button class="btn btn-primary" data-action="${role==='admin'&&missingPrices(i)?'invoice-edit':'invoice'}" data-id="${esc(i.id)}">${role==='admin'&&missingPrices(i)?'Revisar registro':i.type==='Publicidad'?'Ver gasto':'Ver factura'}</button></footer></article>`;
}
function modal(title,body,layout='') {
  clearPhotoUrls();
  dialog.className = layout;
  dialog.innerHTML = `<div class="dialog-inner${dialog.open?' dialog-step':''}"><div class="panel-head"><h2 id="dialog-title">${esc(title)}</h2><div class="actions">${button('close','Cerrar','close')}</div></div>${body}</div>`;
  if (!dialog.open) dialog.showModal();
  syncBackNavigation();
  loadPhotos();
  dialog.querySelector('input,select,textarea,button')?.focus();
}
function clearPhotoUrls() {
  for(const stop of photoListeners.values()) stop();
  photoListeners.clear();
  for (const url of photoUrls.values()) URL.revokeObjectURL(url);
  photoUrls.clear();
}
dialog.addEventListener('close',()=>{
  if(photoLightbox.open)photoLightbox.close();
  if (!dialog.open) { clearPhotoUrls(); pendingTaskDate=''; }
  syncBackNavigation();
  refreshCommentIndicators();
  if(onlinePortal && role && !dialog.open) render();
});
function loadPhotos() {
  const clientId=activeClient;
  for(const [img,stop] of photoListeners) if(!img.isConnected){stop();photoListeners.delete(img);}
  for (const [img,url] of photoUrls) {
    if (!img.isConnected) { URL.revokeObjectURL(url); photoUrls.delete(img); }
  }
  document.querySelectorAll('#dialog img[data-photo]:not([data-photo-loaded]),.photo-lightbox img[data-photo]:not([data-photo-loaded])').forEach(async img=>{
    img.dataset.photoLoaded='true';
    try {
      if(onlinePortal){
        const stop=cloud.watchPhoto(clientId,img.dataset.photo,url=>{img.src=url;stop();photoListeners.delete(img);},()=>{img.alt='Foto no disponible';});
        photoListeners.set(img,stop);return;
      }
      const blob=await photoStore.get(clientId,img.dataset.photo);
      if (blob&&img.isConnected&&dialog.open&&activeClient===clientId) {
        const url=URL.createObjectURL(blob);
        photoUrls.set(img,url); img.src=url;
      }
    } catch { /* The attachment name remains visible if local storage is unavailable. */ }
  });
}
function photoGallery(photos=[],scope='') {
  photos=photos.filter(p=>p && typeof p.id==='string' && typeof p.name==='string');
  if (!photos.length) return '';
  return `<div class="photo-gallery">${photos.map(p=>`<figure><img ${onlinePortal&&/^https:\/\/i\.ibb\.co\//.test(p.url)?'src="'+esc(p.url)+'" loading="lazy"':'data-photo="'+esc(p.id)+'"'} alt="${esc(p.name)}">
    <figcaption>${esc(p.name)}</figcaption>
    ${scope?`<button class="square photo-remove" type="button" data-action="photo-remove" data-id="${esc(p.id)}" data-scope="${scope}" aria-label="Quitar ${esc(p.name)}">${icon('close')}</button>`:''}
    </figure>`).join('')}</div>`;
}
function attachmentList(photos=[],editable=false) {
  const items=photos.filter(p=>p && typeof p.id==='string' && typeof p.name==='string');
  return `<section class="task-attachments" data-attachments><div class="attachment-heading"><h3>Adjuntos <span>${items.length||''}</span></h3>${editable?'<button type="button" class="btn btn-secondary btn-sm" data-action="task-attach">Añadir</button>':''}</div>
    ${items.length?`<div class="attachment-list">${items.map(p=>`<div class="attachment-row"><button type="button" class="attachment-focus" data-action="attachment-focus" data-id="${esc(p.id)}" aria-label="Ver ${esc(p.name)}"><img ${onlinePortal&&/^https:\/\/i\.ibb\.co\//.test(p.url)?'src="'+esc(p.url)+'" loading="lazy"':'data-photo="'+esc(p.id)+'"'} alt=""><span>${esc(p.name)}</span></button>${editable?`<button type="button" class="attachment-remove" data-action="photo-remove" data-id="${esc(p.id)}" data-scope="task" aria-label="Quitar ${esc(p.name)}">×</button>`:''}</div>`).join('')}</div>`:'<p class="attachment-empty">Todavía no hay adjuntos.</p>'}</section>`;
}
function taskPhotoGroups(photos) {
  const groups=[];
  for(const photo of photos.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string')){
    const previous=groups.at(-1);
    const closeInTime=photo.addedAt&&previous?.stamp&&Math.abs(Date.parse(photo.addedAt)-Date.parse(previous.stamp))<1000;
    const sameBatch=photo.batchId&&previous?.batchId===photo.batchId;
    if(previous&&(sameBatch||(!photo.batchId&&!previous.batchId&&(closeInTime||!photo.addedAt&&!previous.stamp))))previous.photos.push(photo);
    else groups.push({photos:[photo],stamp:photo.addedAt||'',batchId:photo.batchId||''});
  }
  return groups.flatMap(group=>group.photos.length>2?[group]:group.photos.map(photo=>({photos:[photo],stamp:photo.addedAt||'',batchId:photo.batchId||''})));
}
function taskPhotoActivity(group) {
  const photos=group.photos;
  return `<article class="task-photo-feed"><div class="comment-meta"><button type="button" class="photo-group-open" data-action="photo-lightbox" data-id="${esc(photos[0].id)}" aria-label="Abrir ${photos.length} ${photos.length===1?'foto':'fotos'} en grande">Daniel Ae adjuntó ${photos.length===1?'una foto':photos.length+' fotos'}</button>${group.stamp?`<time datetime="${esc(group.stamp)}">${new Date(group.stamp).toLocaleString('es',{dateStyle:'short',timeStyle:'short'})}</time>`:''}</div>
    <div class="photo-carousel" data-carousel>${photos.map((p,i)=>`<figure class="task-photo-card" data-attachment-photo="${esc(p.id)}" ${i?'hidden':''}><img ${onlinePortal&&/^https:\/\/i\.ibb\.co\//.test(p.url)?'src="'+esc(p.url)+'" loading="lazy"':'data-photo="'+esc(p.id)+'"'} alt="${esc(p.name)}"><figcaption>${esc(p.name)}</figcaption></figure>`).join('')}
    ${photos.length>2?`<div class="photo-carousel-controls"><button type="button" data-action="photo-prev" aria-label="Foto anterior">‹</button><span data-carousel-count>1 de ${photos.length}</span><button type="button" data-action="photo-next" aria-label="Foto siguiente">›</button></div>`:''}</div></article>`;
}
function showCarouselPhoto(carousel,index) {
  const cards=[...carousel.querySelectorAll('[data-attachment-photo]')];
  if(!cards.length)return;
  const selected=(index+cards.length)%cards.length;
  cards.forEach((card,i)=>card.hidden=i!==selected);
  const count=carousel.querySelector('[data-carousel-count]');
  if(count)count.textContent=`${selected+1} de ${cards.length}`;
}
function renderPhotoLightbox(){
  const photo=lightboxPhotos[lightboxIndex];
  if(!photo)return;
  photoLightbox.innerHTML=`<div class="photo-lightbox-inner"><header><div><small>Adjunto ${lightboxIndex+1} de ${lightboxPhotos.length}</small><h2>${esc(photo.name)}</h2></div><button type="button" class="square" data-lightbox="close" aria-label="Cerrar visor">${icon('close')}</button></header>
    <div class="photo-lightbox-stage">${lightboxPhotos.length>1?'<button type="button" data-lightbox="prev" aria-label="Foto anterior">‹</button>':''}<img ${onlinePortal&&/^https:\/\/i\.ibb\.co\//.test(photo.url)?'src="'+esc(photo.url)+'"':'data-photo="'+esc(photo.id)+'"'} alt="${esc(photo.name)}">${lightboxPhotos.length>1?'<button type="button" data-lightbox="next" aria-label="Foto siguiente">›</button>':''}</div></div>`;
  loadPhotos();
}
function openPhotoLightbox(id){
  const group=taskPhotoGroups(taskPhotos).find(batch=>batch.photos.some(photo=>photo.id===id));
  if(!group)return;
  lightboxPhotos=group.photos;
  lightboxIndex=Math.max(0,group.photos.findIndex(photo=>photo.id===id));
  renderPhotoLightbox();
  photoLightbox.showModal();
  syncBackNavigation();
  photoLightbox.querySelector('[data-lightbox="close"]')?.focus();
}
photoLightbox.addEventListener('click',event=>{
  if(event.target===photoLightbox){photoLightbox.close();return;}
  const action=event.target.closest('[data-lightbox]')?.dataset.lightbox;
  if(action==='close')photoLightbox.close();
  else if(action==='prev'||action==='next'){
    lightboxIndex=(lightboxIndex+(action==='next'?1:-1)+lightboxPhotos.length)%lightboxPhotos.length;
    renderPhotoLightbox();
  }
});
photoLightbox.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    event.preventDefault();lightboxIndex=(lightboxIndex+(event.key==='ArrowRight'?1:-1)+lightboxPhotos.length)%lightboxPhotos.length;renderPhotoLightbox();
  }
});
photoLightbox.addEventListener('close',()=>{if(dialog.open)loadPhotos();syncBackNavigation();});
function photoControl(scope) {
  const label=scope==='task'?'Adjuntar fotos a la ficha':'Adjuntar fotos al comentario';
  return `<input type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-photo-scope="${scope}" aria-label="${label}">`;
}
function updatePhotoEditor(scope) {
  const container=dialog.querySelector(scope==='task'?'[data-comments]':'[data-photo-preview="comment"]');
  if (!container) return;
  if(scope==='task') {
    container.innerHTML=commentsHtml();
    const list=dialog.querySelector('[data-attachments]');
    if(list) list.outerHTML=attachmentList(taskPhotos,true);
  } else container.innerHTML=photoGallery(commentPhotos,scope);
  loadPhotos();
  updateCommentButton();
}
async function attachPhotos(field) {
  const scope=field.dataset.photoScope;
  if (!role || (scope==='task'&&role!=='admin')) return;
  const clientId=activeClient;
  const files=[...field.files];
  if (!files.length) return;
  if(onlinePortal && scope==='comment' && files.length+commentPhotos.length>10){
    tell('Cada comentario admite hasta diez fotos.');field.value='';return;
  }
  const selected=scope==='task'?taskPhotos:commentPhotos;
  for(const file of files){
    if(!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)||!file.size||file.size>8*1024*1024){tell('Usa imágenes válidas de hasta 8 MB.');return;}
  }
  const addedAt=Date.now(),batchId=uid();
  const refs=files.map((file,i)=>({id:uid(),name:file.name,type:file.type,size:file.size,...(scope==='task'?{addedAt:new Date(addedAt+i).toISOString(),batchId}:{})}));
  selected.push(...refs);
  field.value='';
  updatePhotoEditor(scope);
  tell('Subiendo fotos en segundo plano.');
  const results=await Promise.allSettled(files.map((file,i)=>onlinePortal?cloud.upload(clientId,[file],[refs[i].id]):photoStore.put(clientId,[file],[refs[i].id])));
  const failed=refs.filter((ref,i)=>results[i].status==='rejected');
  const failedIds=new Set(failed.map(ref=>ref.id));
  if(failedIds.size){
    if(scope==='task') taskPhotos=taskPhotos.filter(ref=>!failedIds.has(ref.id));
    else commentPhotos=commentPhotos.filter(ref=>!failedIds.has(ref.id));
  }
  if(field.isConnected && activeClient===clientId){
    updatePhotoEditor(scope);
  }
  const reason=results.find(result=>result.status==='rejected')?.reason;
  if(reason) console.error('[Fotos] Error al subir',reason);
  tell(failed.length?'No se pudo subir '+failed.map(p=>p.name).join(', ')+'. '+(reason?.message||'Inténtalo de nuevo.'):'Fotos guardadas.');

}
function updateCommentButton() {
  const field=dialog.querySelector('#comment-input');
  const submit=dialog.querySelector('[data-action="comment-add"]');
  if (field&&submit) {
    submit.hidden=!(field.value.trim()||commentPhotos.length);
    submit.textContent=editingCommentId?'Guardar cambios':'Guardar comentario';
  }
}
function richEditorElement(scope){return dialog.querySelector('[data-editor="'+scope+'"]');}
function openRichEditor(scope){
  const editor=richEditorElement(scope);if(!editor)return;
  const text=editor.querySelector('textarea');
  editor.dataset.original=text.value;
  editor.querySelector('.editor-collapsed').hidden=true;
  editor.querySelector('.editor-expanded').hidden=false;
  text.focus();
}
function closeRichEditor(scope,restore=false){
  const editor=richEditorElement(scope);if(!editor)return;
  const text=editor.querySelector('textarea');
  if(restore)text.value=editor.dataset.original||'';
  const preview=editor.querySelector('.editor-collapsed');
  preview.innerHTML=editorPreview(scope,text.value);
  editor.querySelector('.editor-expanded').hidden=true;
  preview.hidden=false;
  preview.querySelector('[data-action="editor-open"]')?.focus();
  updateCommentButton();
}
function formatEditor(scope,format){
  const field=richEditorElement(scope)?.querySelector('textarea');if(!field)return;
  const start=field.selectionStart,end=field.selectionEnd,selection=field.value.slice(start,end);
  let replacement=selection,inside=0;
  if(format==='clear') replacement=selection.replace(/\*\*|~~|`|\*/g,'').replace(/^(?:\s*[-*]\s+|\s*\d+\.\s+)/gm,'');
  else if(format==='bullet'||format==='number') replacement=(selection||'Elemento').split('\n').map((line,i)=>(format==='bullet'?'- ':(i+1)+'. ')+line).join('\n');
  else {const marker={bold:'**',italic:'*',strike:'~~',code:'`'}[format];if(!marker)return;replacement=marker+selection+marker;inside=marker.length;}
  field.setRangeText(replacement,start,end,'end');
  if(inside&&!selection)field.setSelectionRange(start+inside,start+inside);
  field.focus();field.dispatchEvent(new Event('input',{bubbles:true}));
}
const field = (label,control) => control.startsWith('<details')?'<div class="field"><span>'+label+'</span>'+control+'</div>':'<label class="field">'+label+control+'</label>';
const input = (name,value,attrs='required') => '<input name="'+name+'" value="'+esc(value)+'" '+attrs+'>';
const select = (name,items,value) => styledSelect(name==='project'?'Proyecto':'Tipo',items,value,'name="'+name+'"');
function styledSelect(label,items,value,attributes) {
  const selected=items.find(([id])=>id===value)??items[0];
  return `<details class="styled-select floating-control" data-label="${esc(label)}">
    <summary aria-label="${esc(label+': '+selected[1])}"><span>${esc(selected[1])}</span></summary>
    <select hidden ${attributes}>${options(items,selected[0])}</select>
    <div class="choice-options">${items.map(([id,text])=>`<button type="button" data-action="select-option" data-value="${esc(id)}" aria-pressed="${id===selected[0]}">${esc(text)}</button>`).join('')}</div></details>`;
}
const area = notes => '<textarea name="notes" maxlength="1500">'+esc(notes)+'</textarea>';
function formatInline(value){
  const protectedHtml=[];
  const keep=html=>{protectedHtml.push(html);return '\u0000'+(protectedHtml.length-1)+'\u0000';};
  let html=String(value).replace(/`([^`\n]+)`/g,(_,body)=>keep('<code>'+esc(body)+'</code>'));
  html=html.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi,(match,label,markdownUrl,bare)=>{
    let url=markdownUrl||bare,suffix='';
    if(bare)while(/[.,!?;:)\]]$/.test(url)){suffix=url.slice(-1)+suffix;url=url.slice(0,-1);}
    try{
      const target=new URL(url.startsWith('www.')?'https://'+url:url);
      if(target.protocol!=='https:'&&target.protocol!=='http:')return match;
      return keep('<a href="'+esc(target.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label||url)+'</a>')+suffix;
    }catch{return match;}
  });
  html=esc(html);
  html=html.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g,'<em>$1</em>')
    .replace(/~~([^~\n]+)~~/g,'<s>$1</s>');
  return html.replace(/\u0000(\d+)\u0000/g,(_,index)=>protectedHtml[Number(index)]);
}
function renderFormatted(value){
  const lines=String(value||'').split(/\r?\n/);
  let html='',list='';
  const close=()=>{if(list){html+='</'+list+'>';list='';}};
  for(const line of lines){
    const ordered=line.match(/^\s*\d+\.\s+(.+)$/);
    const bullet=line.match(/^\s*[-*]\s+(.+)$/);
    const kind=ordered?'ol':bullet?'ul':'';
    if(kind){if(list!==kind){close();html+='<'+kind+'>';list=kind;}html+='<li>'+formatInline((ordered||bullet)[1])+'</li>';continue;}
    close();
    if(line.trim())html+='<p>'+formatInline(line)+'</p>';
  }
  close();return html;
}
function editorPreview(scope,value){
  const label=scope==='comment'?'Escribe un comentario…':'Añade una descripción más detallada…';
  if(!value.trim())return '<button type="button" class="editor-empty" data-action="editor-open" data-scope="'+scope+'">'+label+'</button>';
  return '<div class="formatted-copy editor-preview-copy">'+renderFormatted(value)+'</div><button type="button" class="editor-edit" data-action="editor-open" data-scope="'+scope+'">Editar '+(scope==='comment'?'comentario':'descripción')+'</button>';
}
function editorToolbar(scope){
  const tools=[['bold','B','Negrita'],['italic','I','Cursiva'],['strike','S','Tachado'],['code','&lt;/&gt;','Código'],['clear','Tx','Quitar formato'],['bullet','• ≡','Lista con viñetas'],['number','1. ≡','Lista numerada']];
  return '<div class="editor-toolbar" role="toolbar" aria-label="Formato del texto">'+tools.map(([format,face,label])=>
    '<button type="button" data-action="editor-format" data-format="'+format+'" data-scope="'+scope+'" aria-label="'+label+'" title="'+label+'">'+face+'</button>').join('')+
    '<button type="button" data-action="editor-image" data-scope="'+scope+'" aria-label="Adjuntar imagen" title="Adjuntar imagen">'+icon('image')+'</button></div>';
}
function richEditor(scope,value='',limit=1500){
  const comment=scope==='comment';
  const placeholder=comment?'Escribe un comentario…':'Añade una descripción más detallada…';
  return '<div class="rich-editor" data-editor="'+scope+'"><div class="editor-collapsed">'+editorPreview(scope,value)+'</div>'+
    '<div class="editor-expanded" hidden>'+editorToolbar(scope)+'<textarea '+(comment?'id="comment-input"':'name="notes"')+' maxlength="'+limit+'" aria-label="'+(comment?'Escribe un comentario':'Descripción de la ficha')+'" placeholder="'+placeholder+'">'+esc(value)+'</textarea>'+
    '<div data-photo-preview="'+scope+'"></div><p class="photo-feedback" data-photo-feedback="'+scope+'" role="status"></p>'+photoControl(scope)+
    '<div class="editor-actions">'+(comment&&role==='admin'?'<label class="comment-notify"><input type="checkbox" data-notify-client> Avisar al cliente</label>':'')+(comment?'<button type="button" class="btn btn-primary btn-sm" data-action="comment-add" hidden>Guardar comentario</button>':'<button type="button" class="btn btn-primary btn-sm" data-action="editor-done" data-scope="task">Listo</button>')+
    '<button type="button" class="btn btn-secondary btn-sm" data-action="editor-cancel" data-scope="'+scope+'">Cancelar</button></div></div></div>';
}
const privateArea = (name,value) => '<textarea name="'+name+'" maxlength="3000" autocomplete="off">'+esc(value)+'</textarea>';
const pairs = values => values.map(x=>[x,x]);
const form = (type,id,fields,removable=false,submit='') => `<form data-form="${type}" data-id="${esc(id)}">${fields}<div class="dialog-actions">
  ${removable?`<button type="button" class="btn btn-danger" data-action="delete-${type}" data-id="${esc(id)}">Eliminar</button>`:''}
  <button type="button" class="btn btn-secondary" data-action="close">Cancelar</button>${submit||'<button class="btn btn-primary">Guardar</button>'}</div></form>`;
const info = (label,value) => '<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
function taskDetail(t) {
  draftComments=[...(t.comments||[])];
  taskPhotos=[...(t.photos||[])];
  editingCommentId=null;
  commentPhotos=[];
  modal('Detalle de ficha',`<div class="task-editor"><div class="detail task-detail" data-color="${tones[t.status]}">
    <div class="detail-cover"><span class="detail-glyph">${icon('file')}</span><div>
    <p class="detail-kicker">${esc(projectName(t.project))}</p><h3>${esc(t.name)}</h3></div>
    <span class="detail-status">${statusMark(t.status)}</span></div>
    <div class="detail-meta"><span class="detail-glyph">${icon('calendar')}</span><div><small>Fecha programada</small><p>${displayDate(t.date)}</p></div>
    ${overdue(t)?'<span class="badge warning">Atrasada</span>':''}</div>
    ${t.tags.length?`<section class="detail-section"><h4>Etiquetas</h4><div class="tag-list">${tags(t)}</div></section>`:''}
    ${t.notes?`<section class="detail-section"><h4>Descripción</h4><div class="formatted-copy long-copy">${renderFormatted(t.notes)}</div></section>`:''}
    ${attachmentList(t.photos)}</div><div class="task-side"><div class="task-side-heading"><h3>Actividad y fotos</h3><button type="button" class="btn btn-secondary btn-sm" data-action="toggle-details" aria-pressed="false">Ocultar imágenes</button></div>${commentPanel(t)}</div></div>`,'detail-dialog wide');
}
const statusMark = status => `<i class="tone-dot" data-color="${tones[status]}" aria-hidden="true"></i>${esc(status)}`;
function choice(name,label,items,current) {
  const active = items.find(([value])=>value===current) ?? items[0];
  return `<details class="choice floating-control"><summary class="btn btn-secondary"><small>${label}</small><span>${name==='status'?statusMark(active[1]):esc(active[1])}</span></summary>
    <input type="hidden" name="${name}" value="${esc(active[0])}"><div class="choice-options">${items.map(([value,text])=>
    `<button type="button" data-action="choose" data-value="${esc(value)}" aria-pressed="${value===active[0]}">${name==='status'?'<i class="tone-dot" data-color="'+tones[value]+'"></i>':''}${esc(text)}</button>`
  ).join('')}</div></details>`;
}
function commentsHtml(comments=draftComments,photos=taskPhotos) {
  const events=[...comments.map((c,i)=>({kind:'comment',item:c,stamp:c.date||'',order:i})),
    ...taskPhotoGroups(photos).map((group,i)=>({kind:'photo',item:group,stamp:group.stamp,order:i}))];
  events.sort((a,b)=>b.stamp.localeCompare(a.stamp)||b.order-a.order);
  return events.map(({kind,item:c})=>kind==='photo'?taskPhotoActivity(c):`<article class="comment" data-comment-id="${esc(c.id)}"><div class="comment-meta"><strong>${esc(commentAuthor(c))}</strong><div class="comment-meta-actions"><time datetime="${esc(c.date)}">${new Date(c.date).toLocaleString('es',{dateStyle:'short',timeStyle:'short'})}</time>${canEditComment(c)?`<button type="button" class="comment-edit" data-action="comment-edit" data-id="${esc(c.id)}">Editar</button>`:''}${canDeleteComment(c)?`<button type="button" class="comment-edit comment-delete" data-action="comment-delete" data-id="${esc(c.id)}">Eliminar</button>`:''}</div></div>
    ${c.text?`<div class="formatted-copy">${renderFormatted(c.text)}</div>`:''}${photoGallery(c.photos)}</article>`).join('')||empty('Todavía no hay actividad.');
}
function commentRole(c) {
  return c.authorRole??(c.remote||c.author&&!['Administración','Daniel A E','Daniel Ae'].includes(c.author)?'client':'admin');
}
function commentAuthor(c) {
  return commentRole(c)==='admin'?'Daniel Ae':data.company;
}
function canEditComment(c) {
  return role==='admin' ? !c.remote && commentRole(c)==='admin' : role==='client' && c.remote && commentRole(c)==='client';
}
function canDeleteComment(c) {
  return role==='admin'||(role==='client'&&c.remote&&commentRole(c)==='client');
}
function startCommentEdit(id) {
  const comment=draftComments.find(c=>c.id===id);
  if(!comment||!canEditComment(comment)) return;
  editingCommentId=id;
  commentPhotos=[...(comment.photos||[])];
  const field=dialog.querySelector('#comment-input');
  field.value=comment.text||'';
  const notify=dialog.querySelector('[data-notify-client]');
  if(notify) notify.checked=comment.notifyClient===true;
  openRichEditor('comment');
  updatePhotoEditor('comment');
  updateCommentButton();
}
function cancelCommentEdit() {
  editingCommentId=null;
  commentPhotos=[];
  const field=dialog.querySelector('#comment-input');
  if(field) field.value='';
  const notify=dialog.querySelector('[data-notify-client]');
  if(notify) notify.checked=false;
  updatePhotoEditor('comment');
  closeRichEditor('comment');
}
async function deleteComment(id) {
  const original=draftComments.find(c=>c.id===id);
  if(!original||!canDeleteComment(original)) return;
  if(!await confirmAction('¿Eliminar este comentario? Esta acción no se puede deshacer.','Eliminar comentario')) return;
  const thread=dialog.querySelector('[data-thread]');
  if(!thread?.isConnected||!draftComments.some(c=>c.id===id)) return;
  const taskId=thread.dataset.thread;
  if(taskId){
    const latest=latestClients()[activeClient]??data;
    const task=latest.tasks.find(t=>t.id===taskId);
    if(!task||!task.comments?.some(c=>c.id===id&&canDeleteComment(c))) return;
    const comments=task.comments.filter(c=>c.id!==id);
    const updated={...latest,tasks:latest.tasks.map(t=>t.id===taskId?{...t,comments}:t)};
    if(onlinePortal){
      if(original.remote){
        if(!await network(()=>cloud.deleteComment(activeClient,id))) return;
      } else if(!await network(()=>cloud.write(activeClient,updated))) return;
      clients[activeClient]=data=updated;
    } else if(!persistClient(updated)) return;
    draftComments=comments;
    readComments({...task,comments});
  } else draftComments=draftComments.filter(c=>c.id!==id);
  thread.querySelector('[data-comments]').innerHTML=commentsHtml();
  if(editingCommentId===id) cancelCommentEdit();
  tell('Comentario eliminado.');
}
function commentPanel(t) {
  return `<section class="comments" data-thread="${esc(t?.id)}"><h3>Comentarios y actividad</h3>${richEditor('comment','',1000)}<div data-comments>${commentsHtml(t?.comments??[],t?.photos??taskPhotos)}</div></section>`;
}
function newComment(text) {
  const date=new Date().toISOString();
  const notifyClient=role==='admin'&&dialog.querySelector('[data-notify-client]')?.checked===true;
  return {id:uid(),text,photos:[...commentPhotos],date,
    authorRole:role,author:role==='admin'?'Daniel Ae':data.company,
    ...(role==='admin'?{notifyClient,...(notifyClient?{notifiedAt:date}:{})}:{})};
}
async function postComment() {
  const field=dialog.querySelector('#comment-input');
  if (!field||(!field.value.trim()&&!commentPhotos.length)) return;
  const id=field.closest('[data-thread]').dataset.thread;
  const original=editingCommentId&&draftComments.find(c=>c.id===editingCommentId);
  if(editingCommentId&&(!original||!canEditComment(original))){tell('No puedes editar este comentario.');return;}
  const notifyClient=role==='admin'&&dialog.querySelector('[data-notify-client]')?.checked===true;
  const comment=original?{...original,text:field.value.trim(),photos:[...commentPhotos],...(role==='admin'?{notifyClient,...(notifyClient&&!original.notifyClient?{notifiedAt:new Date().toISOString()}:{})}:{})}:newComment(field.value.trim());
  if (id) {
    const latest=latestClients()[activeClient]??data;
    const task=latest.tasks.find(t=>t.id===id);
    if (!task) { tell('La ficha ya no está disponible.'); return; }
    const comments=original?(task.comments??[]).map(c=>c.id===original.id?comment:c):[...(task.comments??[]),comment];
    const updated={...latest,tasks:latest.tasks.map(t=>t.id===id?{...t,comments}:t)};
    if(onlinePortal){
      if(role==='client'){
        comment.remote=true;
        if(!await network(()=>original?cloud.updateComment(activeClient,comment):cloud.comment(activeClient,id,comment))) return;
      } else if(!await network(()=>cloud.write(activeClient,updated))) return;
      clients[activeClient]=data=updated;
    } else if(!persistClient(updated)) return;
    readComments({...task,comments});
    draftComments=comments;
  } else {
    if (role!=='admin') return;
    if(original) draftComments=draftComments.map(c=>c.id===original.id?comment:c);
    else draftComments.push(comment);
  }
  dialog.querySelector('[data-comments]').innerHTML=commentsHtml();
  cancelCommentEdit();
}
function taskForm(t,selectedDate) {
  editingCommentId=null;
  draftTags = [...(t?.tags ?? [])];
  draftComments = [...(t?.comments ?? [])];
  taskPhotos=[...(t?.photos??[])]; commentPhotos=[];
  const stamp = t?.date??selectedDate??iso(month===thisMonth?now:month);
  modal(t?'Editar ficha':'Nueva ficha',form('task',t?.id,
    '<div class="task-editor task-editor-form"><div class="task-fields"><label class="task-title-field"><span class="sr-only">Nombre de la ficha</span>'+input('name',t?.name,'required maxlength="100" placeholder="Nombre de la ficha" aria-label="Nombre de la ficha"')+'</label>'+
    `<div class="task-choices"><label class="btn btn-secondary date-choice"><small>Fecha</small><span data-date-label>${displayDate(stamp)}</span>${input('date',stamp,'required type="date" aria-label="Fecha"')}</label>
    ${choice('status','Estado',pairs(statuses),t?.status)}
    ${choice('project','Proyecto',projectOptions(),t?.project)}
      <details class="tag-manager floating-control"><summary class="btn btn-secondary"><small>Etiquetas</small><span data-tag-count>Elegir</span></summary>
      <div class="tag-popover"><div class="panel-head"><h3>Etiquetas</h3>${button('close','Cerrar etiquetas','close-tags')}</div>
      <div class="tag-options" data-tag-suggestions></div>
      <details class="tag-create"><summary class="btn btn-secondary btn-sm">Crear una etiqueta nueva</summary>
      <div class="tag-entry"><input id="tag-input" aria-label="Nombre de la etiqueta" placeholder="Nombre de la etiqueta" maxlength="60" autocomplete="off">
      <button type="button" class="btn btn-primary btn-sm" data-action="add-tag">Crear</button></div></details>
      <p class="tag-feedback" role="status"></p></div></details></div>
    <div class="tag-list task-selected-tags" data-tag-selected></div>`+
    '<section class="task-description"><h3>Descripción</h3>'+richEditor('task',t?.notes||'')+'</section>'+attachmentList(taskPhotos,true)+
    '</div><div class="task-side"><div class="task-side-heading"><h3>Actividad y fotos</h3><button type="button" class="btn btn-secondary btn-sm" data-action="toggle-details" aria-pressed="false">Ocultar imágenes</button></div>'+ 
    commentPanel(t)+'</div></div>',Boolean(t)), 'wide task-form-dialog');
  renderTagEditor();
}
const tagColors = ['gris','rojo','verde','naranja','azul','morado'];
const tagTone = tag => tagColors[[...tagKey(tag)].reduce((sum,char)=>sum+char.codePointAt(0),0)%tagColors.length];
function renderTagEditor(updateOptions=true) {
  const count=dialog.querySelector('[data-tag-count]');
  if(count) count.textContent=draftTags.length?draftTags.length+' '+(draftTags.length===1?'elegida':'elegidas'):'Elegir';
  dialog.querySelector('[data-tag-selected]').innerHTML = draftTags.map((tag,index)=>
    `<button type="button" class="chip tag-selected" data-color="${tagTone(tag)}" data-action="remove-tag" data-id="${index}" aria-label="Quitar etiqueta ${esc(tag)}">${esc(tag)} <span aria-hidden="true">×</span></button>`
  ).join('') || '<span class="tag-hint">Sin etiquetas asignadas</span>';
  if (!updateOptions) return;
  const selected = new Set(draftTags.map(tagKey));
  const labels = new Map([...tagCatalog().map(tag=>[tag.key,tag.label]),...draftTags.map(tag=>[tagKey(tag),tag])]);
  const suggestions = [...labels];
  dialog.querySelector('[data-tag-suggestions]').innerHTML = suggestions.map(([key,label])=>
    `<label class="tag-option"><input type="checkbox" data-tag-toggle="${esc(label)}"${selected.has(key)?' checked':''}><span data-color="${tagTone(label)}">${esc(label)}</span></label>`
  ).join('') || '<p class="tag-hint">Todavía no hay etiquetas. Crea una nueva.</p>';
}
function addTag(raw) {
  const tag = raw.trim();
  const field = dialog.querySelector('#tag-input');
  const feedback = dialog.querySelector('.tag-feedback');
  if (!tag || draftTags.some(value=>tagKey(value)===tagKey(tag))) {
    feedback.textContent = tag?'La ficha ya tiene esa etiqueta.':'Escribe un nombre para la etiqueta.';
    field.focus();
    return;
  }
  const known = tagCatalog().find(item=>item.key===tagKey(tag));
  draftTags.push(known?.label ?? tag);
  field.value='';
  renderTagEditor();
  feedback.textContent='Etiqueta añadida.';
  field.closest('details').open=false;
  dialog.querySelector('.tag-manager>summary').focus();
}
function projectDetail(p) {
  const tasks = data.tasks.filter(t=>t.project===p.id);
  const published = tasks.filter(t=>t.status==='Publicada').length;
  const percent = tasks.length?Math.round(published/tasks.length*100):0;
  modal('Detalle del proyecto',`<div class="detail project-detail">
    <div class="detail-cover"><span class="detail-glyph">${icon('layers')}</span><div><h3>${esc(p.name)}</h3>
    <p>${published} de ${tasks.length} ${tasks.length===1?'ficha publicada':'fichas publicadas'}</p></div><strong class="project-percent">${percent}%</strong>
    <progress value="${percent}" max="100" aria-label="Progreso del proyecto"></progress></div>
    <section class="detail-section"><h4>Fichas del proyecto</h4><div class="project-fiches">${tasks.map(t=>
    `<button type="button" class="project-fiche" data-action="task" data-id="${esc(t.id)}" data-color="${tones[t.status]}"><span class="detail-glyph">${icon('file')}</span><span class="project-fiche-text"><strong>${warning(t)}${unreadCommentDot(t)}${esc(t.name)}</strong><small>${displayDate(t.date)}</small></span><span class="detail-status">${statusMark(t.status)}</span></button>`
  ).join('')||empty('Este proyecto aún no tiene fichas.')}</div></section>
  ${role==='admin'?`<section class="project-plan"><div><h4>Plan del tarifario</h4><p>${p.plan?esc(p.plan.title):'Elige un plan guardado para sugerir precios en las fichas.'}</p></div>
    <div class="dialog-actions">${onlinePortal?`<button class="btn btn-primary" data-action="tariff-connect" data-id="${esc(p.id)}">${p.plan?'Cambiar plan':'Elegir plan guardado'}</button>`:''}
    <label class="btn btn-secondary plan-upload">Importar JSON<input type="file" accept=".json,application/json" data-plan-project="${esc(p.id)}" aria-label="Importar plan por JSON"></label></div></section>
    <div class="dialog-actions"><button class="btn btn-secondary" data-action="project-edit" data-id="${esc(p.id)}">Editar nombre</button>
    ${!p.plan&&!p.autoInvoice?`<button class="btn btn-secondary" data-action="project-draft" data-id="${esc(p.id)}">Activar borrador automático</button>`:''}</div>`:''}</div>`,'detail-dialog');
}
function projectForm(p) {
  modal(p?'Editar proyecto':'Nuevo proyecto',form('project',p?.id,field('Nombre del proyecto',input('name',p?.name,'required maxlength="80"')),Boolean(p)));
}
function invoicePrintDocument(invoice) {
  const items=invoice.items.filter(item=>item.price!=null);
  const totals=invoiceTotals({...invoice,items});
  const advertising=invoice.type==='Publicidad';
  const row=(label,value)=>'<div class="row"><span class="k">'+label+'</span><span class="v">'+esc(value)+'</span></div>';
  return `<article class="print-doc"><header class="print-header"><div class="print-brand-name">Ae Project <span>Studio</span></div></header>
    <div class="print-title-block"><div class="print-eyebrow">${advertising?'Resumen de gasto · Publicidad':'Factura · '+esc(invoice.type)}</div><h1 class="print-title">${esc(invoice.name)}</h1>
    <div class="print-meta">${row('Cliente',data.company)}${row('Proyecto',projectName(invoice.project))}${row('Fecha',date(invoice.date).toLocaleDateString('es',{dateStyle:'long'}))}</div></div>
    <table class="print-table"><thead><tr><th>Concepto</th><th class="num">${advertising?'Gasto':'Precio'}</th>${advertising?'':'<th class="num">Abonado</th><th class="num">Saldo</th>'}</tr></thead><tbody>
    ${items.map(item=>`<tr><td class="c-name">${esc(item.name)}</td><td class="num">${money(item.price)}</td>${advertising?'':`<td class="num">${money(paid(item))}</td><td class="num">${money(Math.max(0,item.price-paid(item)))}</td>`}</tr>`).join('')}</tbody></table>
    <div class="print-totals">${advertising?`<div class="l big"><span>Total gastado por el cliente</span><strong>${money(totals.total)}</strong></div>`:`<div class="l"><span>Importe facturado</span><strong>${money(totals.total)}</strong></div><div class="l"><span>Abonado</span><strong>${money(totals.received)}</strong></div><div class="l big"><span>Total por pagar</span><strong>${money(totals.due)}</strong></div>${totals.credit?`<div class="l"><span>Saldo a favor</span><strong>${money(totals.credit)}</strong></div>`:''}`}</div>
    ${invoice.notes?'<div class="print-notes"><strong>Descripción</strong>'+esc(invoice.notes)+'</div>':''}</article>`;
}
function prepareInvoicePrint(){
  const area=document.querySelector('#printArea');
  const trigger=dialog.open && dialog.querySelector('[data-action="print"]');
  const invoice=trigger && role && visibleInvoices().find(i=>i.id===trigger.dataset.id && !i.draft);
  area.innerHTML=invoice?invoicePrintDocument(invoice):'';
  return Boolean(invoice);
}
window.addEventListener('beforeprint',prepareInvoicePrint);
window.addEventListener('afterprint',()=>{document.querySelector('#printArea').replaceChildren();});
function invoiceDetail(i,showHistory=false) {
  const totals = invoiceTotals(i);
  const advertising=i.type==='Publicidad';
  modal(advertising?'Gasto de publicidad':'Detalle de factura',`<div class="detail">
    <section class="invoice-cover"><div><p class="eyebrow">${esc(i.type)} · ${esc(projectName(i.project))}</p><h3>${esc(i.name)}</h3><p>${esc(data.company)} · ${esc(date(i.date).toLocaleDateString('es',{dateStyle:'long'}))}</p></div>${invoiceBadge(totals,i)}</section>
    <dl class="invoice-summary">${advertising?info('Gasto de publicidad pagado por el cliente',money(totals.total)):info(missingPrices(i)?'Subtotal con precio':'Importe original',money(totals.total))+info('Abonado',money(totals.received))+info('Total por pagar',money(totals.due))+(totals.credit?info('Saldo a favor',money(totals.credit)):'')}</dl>
    ${i.notes?`<p class="invoice-description long-copy">${esc(i.notes)}</p>`:''}
    <section class="invoice-breakdown"><h3>${advertising?'Gastos de la campaña':'Ítems y abonos'}</h3><div class="invoice-items">${i.items.map(item=>`<article class="invoice-item">
      <h4>${esc(item.name)}</h4><dl>${advertising?info('Gasto',itemPrice(item)):info('Precio',itemPrice(item))+info('Abonado',money(paid(item)))+info('Saldo',item.price===null?'Por definir':money(Math.max(0,item.price-paid(item))))+(item.price!==null&&paid(item)>item.price?info('A favor',money(paid(item)-item.price)):'')}</dl>
      ${!advertising&&role==='admin'&&item.price>paid(item)?`<button class="btn btn-secondary btn-sm" data-action="payment-new" data-id="${esc(i.id)}" data-item="${esc(item.id)}">Abonar</button>`:''}</article>`).join('')}</div></section>
    ${!advertising&&i.items.some(item=>item.payments.length)?`<details class="payment-history"${showHistory?' open':''}><summary>Historial de abonos</summary><ul>${i.items.flatMap(item=>item.payments.map(p=>({name:item.name,itemId:item.id,...p}))).sort((a,b)=>b.date.localeCompare(a.date)).map(p=>`<li><span>${dayName.format(date(p.date))} · ${esc(p.name)}</span><div class="payment-history-actions"><strong>${money(p.amount)}</strong>
    ${role==='admin'?`<button class="btn btn-secondary btn-sm" data-action="payment-edit" ${paymentAttrs(i.id,p.itemId,p.id)}>Editar abono</button>
    <button class="btn btn-secondary btn-sm payment-delete" data-action="payment-delete" ${paymentAttrs(i.id,p.itemId,p.id)}>Eliminar</button>`:''}</div></li>`).join('')}</ul></details>`:''}
    <div class="dialog-actions">${!advertising&&role==='admin'&&totals.due>0?`<button class="btn btn-primary" data-action="payment-general" data-id="${esc(i.id)}">Abono general</button>`:''}<button class="btn btn-secondary" data-action="print" data-id="${esc(i.id)}">${advertising?'Imprimir resumen':'Imprimir factura'}</button>
    ${role==='admin'?`<button class="btn btn-primary" data-action="invoice-edit" data-id="${esc(i.id)}">${advertising?'Editar gasto':'Editar factura'}</button>`:''}</div></div>`,'wide invoice-dialog'+(advertising?' advertising-dialog':''));
}
function parseTariffPlan(raw) {
  if (!Array.isArray(raw?.secciones)) throw new Error('Selecciona un JSON exportado desde el tarifario.');
  const discount=Math.max(0,Math.min(100,Number(raw.descuento)||0));
  const lines=raw.secciones.flatMap(section=>(Array.isArray(section?.items)?section.items:[]).flatMap(item=>{
    if (typeof item?.nombre!=='string'||!item.nombre.trim()) return [];
    const unit=Number(item.precio);
    const price=Math.round(unit*(100-discount));
    return [{name:item.nombre.trim(),price:Number.isSafeInteger(price)&&unit>0?price:null}];
  }));
  if (!lines.length) throw new Error('El plan exportado no contiene ítems.');
  return {title:typeof raw.titulo==='string'&&raw.titulo.trim()?raw.titulo.trim():'Plan del tarifario',lines};
}
function tariffPicker(projectId) {
  modal('Plan de Tarifario',`<div class="detail" data-tariff-project="${esc(projectId)}">
    <p>Selecciona el cliente y el plan guardado en Tarifario. Se copiarán sus precios a este proyecto.</p>
    <p id="tariff-status" role="status">Conectando con Tarifario…</p>
    <label class="field">Cliente de Tarifario<select id="tariff-client" disabled><option value="">Cargando…</option></select></label>
    <label class="field">Plan guardado<select id="tariff-plan" disabled><option value="">Selecciona un cliente</option></select></label>
    <div class="dialog-actions"><button class="btn btn-secondary" data-action="project-open" data-id="${esc(projectId)}">Volver</button>
    <button class="btn btn-primary" data-action="tariff-apply" disabled>Vincular plan</button></div></div>`);
}
async function loadTariffClients(projectId) {
  tariffPicker(projectId);
  try {
    const bridge=await import('./studio-tariff.mjs');
    const rows=await bridge.clients();
    const picker=dialog.querySelector('[data-tariff-project="'+CSS.escape(projectId)+'"]');
    if(!picker) return;
    const select=picker.querySelector('#tariff-client');
    select.innerHTML='<option value="">Selecciona un cliente…</option>'+rows.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    select.disabled=!rows.length;
    picker.querySelector('#tariff-status').textContent=rows.length?'Elige el cliente y luego el plan.':'No hay clientes guardados en Tarifario.';
  } catch(error) { const status=dialog.querySelector('#tariff-status'); if(status) status.textContent=error.message||'No se pudo conectar con Tarifario.'; }
}
async function loadTariffPlans(select) {
  const picker=select.closest('[data-tariff-project]');
  const plans=picker.querySelector('#tariff-plan');
  const apply=picker.querySelector('[data-action="tariff-apply"]');
  apply.disabled=true; plans.disabled=true;
  if(!select.value){plans.innerHTML='<option value="">Selecciona un cliente</option>';return;}
  plans.innerHTML='<option value="">Cargando planes…</option>';
  try {
    const bridge=await import('./studio-tariff.mjs');
    const rows=await bridge.plans(select.value);
    if(!picker.isConnected||picker.querySelector('#tariff-client').value!==select.value)return;
    plans.innerHTML='<option value="">Selecciona un plan…</option>'+rows.map(p=>`<option value="${esc(p.id)}">${esc(p.title)}${p.date?' · '+esc(p.date):''}</option>`).join('');
    plans.disabled=!rows.length;
    picker.querySelector('#tariff-status').textContent=rows.length?'Selecciona el plan que corresponde a este proyecto.':'Este cliente no tiene planes guardados.';
  } catch(error){picker.querySelector('#tariff-status').textContent=error.message||'No se pudieron cargar los planes.';}
}
async function applyTariffPlan(trigger) {
  const picker=trigger.closest('[data-tariff-project]');
  const projectId=picker.dataset.tariffProject;
  const clientId=picker.querySelector('#tariff-client').value;
  const planId=picker.querySelector('#tariff-plan').value;
  if(!clientId||!planId)return;
  trigger.disabled=true;
  try {
    const bridge=await import('./studio-tariff.mjs');
    const raw=await bridge.plan(clientId,planId);
    const plan=parseTariffPlan(raw);
    const project=data.projects.find(p=>p.id===projectId);
    if(!project||role!=='admin')return;
    const updated={...project,plan,tariffSource:{clientId,planId}};
    if(!await save({...data,projects:data.projects.map(p=>p.id===projectId?updated:p)},'Plan de Tarifario vinculado al proyecto.')) trigger.disabled=false;
  } catch(error){reportError(error.message||'No se pudo vincular el plan.');trigger.disabled=false;}
}
function suggestedPrice(task,plan) {
  if(Number.isSafeInteger(task.quotedPrice)&&task.quotedPrice>=0) return task.quotedPrice;
  const lines=plan?.lines??[];
  const byName=lines.filter(line=>searchKey(line.name)===searchKey(task.name));
  const matches=byName.length?byName:lines.filter(line=>task.tags.some(tag=>searchKey(line.name)===searchKey(tag)));
  const prices=[...new Set(matches.map(line=>line.price))];
  return prices.length===1?prices[0]:null;
}
function syncDraftInvoices(state,newItems=new Set()) {
  const issued=state.invoices.filter(invoice=>!invoice.draft).map(invoice=>({...invoice,items:invoice.items.map(item=>({...item,
    payments:item.payments.map(payment=>payment.id?payment:{...payment,id:uid()})}))}));
  const drafts=state.projects.flatMap(project=>{
    const current=state.invoices.find(i=>i.draft&&i.project===project.id);
    const enabled=project.plan||project.autoInvoice;
    const reviewed=current?.reviewed||current?.items.some(item=>item.priceOrigin==='manual'||!item.taskId);
    const prior=enabled||reviewed?current:null;
    const projectTasks=state.tasks.filter(task=>task.project===project.id);
    const projectInvoices=issued.filter(i=>i.project===project.id&&i.type==='Servicio');
    const billed=new Set(projectInvoices.flatMap(i=>i.items.flatMap(item=>{
      if (item.taskId) return [item.taskId];
      const matches=projectTasks.filter(task=>searchKey(task.name)===searchKey(item.name));
      return matches.length===1?[matches[0].id]:[];
    })));
    const latest=projectInvoices.reduce((recent,invoice)=>!recent||invoice.date>=recent.date?invoice:recent,null);
    if (!latest&&!enabled&&!reviewed) return [];
    const tasks=projectTasks.filter(task=>!billed.has(task.id)&&(!latest||newItems.has(task.id)||prior?.items.some(item=>item.taskId===task.id)));
    const extras=(prior?.items??[]).filter(item=>!item.taskId);
    const items=tasks.map(task=>{
      const existing=prior?.items.find(item=>item.taskId===task.id);
      return {...(existing??{id:uid(),payments:[]}),taskId:task.id,name:task.name,
        price:existing?.priceOrigin==='manual'?existing.price:suggestedPrice(task,project.plan)};
    }).concat(extras);
    if (!items.length) return [];
    if (latest) {
      const additions=items.filter(item=>!latest.items.some(existing=>existing.id===item.id));
      issued[issued.indexOf(latest)]={...latest,items:[...latest.items,...additions]};
      return [];
    }
    return [{...(prior??{id:uid(),name:project.name,date:iso(new Date()),project:project.id,type:'Servicio',notes:'',draft:true}),items}];
  });
  return {...state,invoices:[...issued,...drafts]};
}
async function importTariffPlan(field) {
  const file=field.files[0];
  if (!file || role!=='admin') return;
  try {
    const plan=parseTariffPlan(JSON.parse(await file.text()));
    if (role!=='admin') return;
    const id=field.dataset.planProject;
    const project=data.projects.find(p=>p.id===id);
    if (!project) return;
    const updated={...project,plan,tariffSource:null};
    if (await save({...data,projects:data.projects.map(p=>p.id===id?updated:p)},'Plan vinculado al proyecto.')) projectDetail(updated);
  } catch (error) {
    reportError(error instanceof SyntaxError?'El archivo no contiene un JSON válido.':error.message);
    field.value='';
  }
}
function invoiceItemsFor(project,existing) {
  const remaining = [...existing];
  const tasks = data.tasks.filter(task=>task.project===project);
  const linked = tasks.map(task=>{
    const exact = remaining.findIndex(item=>item.taskId===task.id);
    const legacy = remaining.findIndex(item=>!item.taskId && tagKey(item.name)===tagKey(task.name));
    const match = exact>=0?exact:tasks.filter(other=>tagKey(other.name)===tagKey(task.name)).length===1?legacy:-1;
    const item = match>=0?remaining.splice(match,1)[0]:{id:uid(),price:suggestedPrice(task,data.projects.find(p=>p.id===project)?.plan),payments:[]};
    return {...item,taskId:task.id,name:task.name};
  });
  return [...linked,...remaining];
}
function invoiceRow(item={id:uid(),name:'',price:null,payments:[]}) {
  const received = paid(item);
  return `<div class="invoice-row" data-line="${esc(item.id)}" data-task-id="${esc(item.taskId)}">
    ${item.taskId?`<div class="invoice-linked"><label class="invoice-include"><input type="checkbox" data-include checked><span>Incluir en publicidad</span></label><small>Ficha del proyecto</small><strong>${esc(item.name)}</strong><input type="hidden" name="lineName" value="${esc(item.name)}">
      </div>`:`<label class="invoice-row-input"><span class="sr-only">Nombre del ítem</span>${input('lineName',item.name,'required maxlength="120" placeholder="Nombre del ítem" aria-label="Nombre del ítem"')}</label>`}
    <label class="invoice-row-input"><span class="sr-only">Precio en USD</span>${input('linePrice',item.price==null?'':(item.price/100).toFixed(2),'type="text" inputmode="decimal" autocomplete="off" placeholder="Precio en USD" aria-label="Precio en USD"')}</label>
    ${item.taskId?'':`<button type="button" class="square" data-action="line-remove" aria-label="Quitar ítem" ${received?'disabled title="Este ítem tiene abonos"':''}>${icon('close')}</button>`}</div>`;
}
function parseUsdCents(value) {
  const raw=String(value).trim().replace(/\s/g,'');
  if(!raw)return null;
  const comma=raw.lastIndexOf(','),dot=raw.lastIndexOf('.');
  const normalized=comma>=0&&dot>=0?(comma>dot?raw.replace(/\./g,'').replace(',','.'):raw.replace(/,/g,'')):
    comma>=0?raw.replace(',','.'):raw;
  if(!/^\d+(?:\.\d{1,2})?$/.test(normalized))return NaN;
  const [whole,decimals='']=normalized.split('.');
  const cents=Number(whole)*100+Number(decimals.padEnd(2,'0'));
  return Number.isSafeInteger(cents)&&cents<=99999999900?cents:NaN;
}
function readInvoiceLines(form) {
  const invoice=data.invoices.find(i=>i.id===form.dataset.id);
  return [...form.querySelectorAll('[data-line]')].filter(row=>form.dataset.advertising!=='true'||!row.dataset.taskId||row.querySelector('[data-include]')?.checked).map(row=>{
    const id=row.dataset.line;
    const name=row.querySelector('[name="lineName"]').value.trim();
    const price=parseUsdCents(row.querySelector('[name="linePrice"]').value);
    const original=invoice?.items.find(item=>item.id===id);
    return {id,name,price,
      ...(row.dataset.taskId?{taskId:row.dataset.taskId}:{}),
      ...(row.dataset.taskId&&invoice?.draft&&(original?.priceOrigin==='manual'||original?.price!==price)?{priceOrigin:'manual'}:{}),
      payments:original?.payments??[]};
  });
}
function invoiceRows(items,project) {
  return items.map(item=>invoiceRow(item)).join('')||empty('Este proyecto aún no tiene fichas. Puedes añadir un ítem manual.');
}
function invoiceForm(i) {
  const project=i?.project??data.projects[0].id;
  const lines=i?.items??invoiceItemsFor(project,[]);
  invoiceDrafts=new Map();
  modal(i?.draft?'Revisar factura automática':i?'Editar factura':'Nueva factura',form('invoice',i?.id,
    field('Concepto',input('name',i?.name,'required maxlength="100"'))+
    '<div class="form-grid">'+field('Fecha',input('date',i?.date??iso(new Date()),'required type="date"'))+
    (i?.draft?field('Proyecto',`<span class="invoice-linked">${esc(projectName(project))}</span>`+input('project',project,'type="hidden"')):field('Proyecto',select('project',projectOptions(),project)))+
    (i?.draft?input('type','Servicio','type="hidden"'):field('Tipo',select('type',pairs(['Servicio','Publicidad']),i?.type??(invoiceType==='Publicidad'?'Publicidad':'Servicio'))))+
    '</div>'+field('Descripción',area(i?.notes))+
    `<fieldset class="tag-editor invoice-lines"><legend>Ítems</legend><div data-lines data-project="${esc(project)}">${invoiceRows(lines,project)}</div>
    <button type="button" class="btn btn-secondary btn-sm" data-action="line-add">${icon('plus')} Añadir ítem manual</button></fieldset>`,
    Boolean(i&&!i.draft),i?.draft?'<button class="btn btn-secondary" value="draft">Guardar borrador</button><button class="btn btn-primary" value="issue">Emitir factura</button>':''),'wide');
  const formEl=dialog.querySelector('form[data-form="invoice"]');
  formEl.noValidate=true;
  formEl.dataset.advertising=String((i?.type??(invoiceType==='Publicidad'?'Publicidad':'Servicio'))==='Publicidad');
  if(!i&&formEl.dataset.advertising==='true')formEl.querySelectorAll('[data-include]').forEach(box=>box.checked=false);
}
const paymentAttrs = (invoiceId,itemId,paymentId) => `data-id="${esc(invoiceId)}" data-item="${esc(itemId)}"${paymentId?` data-payment="${esc(paymentId)}"`:''}`;
function paymentForm(invoice,item,paymentId=null) {
  const payment=paymentId===null?null:item.payments.find(p=>p.id===paymentId);
  if (paymentId!==null&&!payment) return;
  const available=Math.max(0,item.price-paid(item))+(payment?.amount??0);
  if (available<=0) return;
  const action=payment?'Guardar cambios':'Registrar abono';
  modal(payment?'Editar abono':action,`<form data-form="payment" ${paymentAttrs(invoice.id,item.id,paymentId)}>
    <p>${esc(item.name)} · ${payment?'Monto máximo':'Saldo'} ${money(available)}</p>
    ${payment?field('Asignar a ítem',select('moveTo',invoice.items.filter(line=>line.price!==null&&Math.max(0,line.price-paid(line))+(line.id===item.id?payment.amount:0)>=payment.amount).map(line=>[line.id,line.name]),item.id)):''}
    ${field('Monto en USD',input('amount',payment?payment.amount/100:'', 'required type="number" step="0.01" min="0.01" max="'+available/100+'"'))}
    ${field('Fecha del abono',input('date',payment?.date??iso(new Date()),'required type="date" max="'+iso(new Date())+'"'))}
    <div class="dialog-actions"><button type="button" class="btn btn-secondary" data-action="invoice" data-id="${esc(invoice.id)}"${payment?' data-history="true"':''}>Volver</button><button class="btn btn-primary">${action}</button></div></form>`);
}
function generalPaymentForm(invoice) {
  const due=invoiceTotals(invoice).due;
  if(due<=0)return;
  modal('Abono general',`<form data-form="payment-general" data-id="${esc(invoice.id)}"><p>Se distribuirá entre los ítems pendientes en su orden actual. Cada parte podrá moverse desde el historial.</p>
    ${field('Monto en USD',input('amount','','required type="number" step="0.01" min="0.01" max="'+due/100+'"'))}
    ${field('Fecha del abono',input('date',iso(new Date()),'required type="date" max="'+iso(new Date())+'"'))}
    <div class="dialog-actions"><button type="button" class="btn btn-secondary" data-action="invoice" data-id="${esc(invoice.id)}">Volver</button><button class="btn btn-primary">Registrar abono</button></div></form>`);
}
function confirmPaymentDelete(invoice,item,payment) {
  const without={...invoice,items:invoice.items.map(line=>line.id===item.id?{...line,payments:line.payments.filter(entry=>entry.id!==payment.id)}:line)};
  modal('Eliminar abono',`<div class="detail"><p>¿Eliminar el abono de <strong>${money(payment.amount)}</strong> del ${displayDate(payment.date)} para <strong>${esc(item.name)}</strong>?</p>
    <p>El total por pagar quedará en <strong>${money(invoiceTotals(without).due)}</strong>.</p><div class="dialog-actions">
    <button class="btn btn-secondary" data-action="invoice" data-id="${esc(invoice.id)}" data-history="true">Cancelar</button>
    <button class="btn btn-danger" data-action="payment-delete-confirm" ${paymentAttrs(invoice.id,item.id,payment.id)}>Eliminar abono</button></div></div>`);
}
async function savePaymentChange(workspace,invoice,item,payments,message) {
  const updated={...invoice,items:invoice.items.map(line=>line===item?{...line,payments}:line)};
  if (await save({...workspace,invoices:workspace.invoices.map(i=>i===invoice?updated:i)},message)) {
    invoiceDetail(data.invoices.find(i=>i.id===updated.id),true);
  }
}
function closedSummary(){
  const published=data.tasks.filter(t=>t.status==='Publicada');
  const invoices=visibleInvoices();
  const sum=(rows,key)=>rows.reduce((n,i)=>n+invoiceTotals(i)[key],0);
  const finance=['Servicio','Publicidad'].map(type=>{
    const rows=invoices.filter(i=>i.type===type);
    return '<article class="card close-finance"><header>'+icon(type==='Servicio'?'file':'layers')+'<h2>'+(type==='Servicio'?'Facturas de proyectos':'Publicidad')+'</h2></header><dl>'+
      (type==='Publicidad'?[['total','Gasto pagado por el cliente']]:[['total','Facturado'],['received','Abonado'],['due','Por pagar'],...(sum(rows,'credit')?[['credit','Saldo a favor']]:[])]).map(([key,label])=>'<div><dt>'+label+'</dt><dd>'+money(sum(rows,key))+'</dd></div>').join('')+'</dl></article>';
  }).join('');
  const groups=data.projects.map(p=>{
    const rows=published.filter(t=>t.project===p.id).sort((a,b)=>b.date.localeCompare(a.date));
    if(!rows.length) return '';
    return '<section class="close-project"><h3>'+icon('layers')+esc(p.name)+'</h3><ul>'+rows.map(t=>'<li><span>'+esc(t.name)+'</span><time datetime="'+esc(t.date)+'">'+esc(displayDate(t.date))+'</time></li>').join('')+'</ul></section>';
  }).join('');
  return '<div class="close-report"><header class="close-cover"><div><p class="eyebrow">Resumen de cierre</p><h1>'+esc(data.company)+'</h1><small>Saldo de proyectos pendiente</small><strong>'+money(sum(invoices.filter(i=>i.type==='Servicio'),'due'))+'</strong></div><button class="btn btn-secondary" data-action="logout">Cerrar sesión</button></header><div class="close-finances">'+finance+'</div><section class="card close-published"><header><h2>Contenido publicado</h2><span>'+published.length+' '+(published.length===1?'publicación':'publicaciones')+'</span></header>'+ (groups||empty('Sin publicaciones.'))+'</section></div>';
}
function settings() {
  const access='<button type="button" class="btn btn-secondary" data-action="toggle-closed">'+(data.closed?'Reabrir acceso completo':'Finalizar trabajos y mostrar solo el resumen')+'</button>';
  if(onlinePortal) {
    modal('Ajustes del portal',form('cloud-settings','',access+field('Cambiar clave del cliente',input('newCode','','type="password" minlength="6" maxlength="80" autocomplete="new-password" placeholder="Nueva clave (opcional)"'))+field('Nombre de la empresa',input('company',data.company,'required maxlength="80"'))+
      field('RIF y datos fiscales',privateArea('privateRif',data.privateInfo?.rif||''))+
      field('Cuentas y datos de pago',privateArea('privateAccounts',data.privateInfo?.accounts||''))+
      field('Claves y notas privadas',privateArea('privateSecrets',data.privateInfo?.secrets||''))+
      field('Clave de ImgBB para todos los clientes',input('imageKey','','type="password" autocomplete="off" placeholder="Configurar o cambiar la clave"'))+
      '<button type="button" class="btn btn-secondary" data-action="media">Gestionar fotos en ImgBB</button>'));
    return;
  }
  modal('Ajustes del portal',form('settings','',access+field('Nombre de la empresa',input('company',data.company,'required maxlength="80"'))+
    field('Clave del cliente',input('clientCode',data.clientCode,'required minlength="6" maxlength="80" autocomplete="off"'))+
    field('Clave del administrador',input('adminCode',adminCode,'required minlength="6" maxlength="80" autocomplete="off"'))));
}
function clientListHideCodes() {
  dialog.querySelectorAll('[data-action="reveal-code"][aria-expanded="true"]').forEach(button=>{
    button.nextElementSibling.textContent='';
    button.textContent='Ver clave';
    button.setAttribute('aria-expanded','false');
  });
}
function clientList() {
  modal('Clientes',`<div class="client-list">${Object.entries(clients).map(([id,client])=>`<button type="button" class="client-option" data-action="client-open" data-id="${esc(id)}">
    <span class="detail-glyph">${icon('user')}</span><span><strong>${esc(client.company)}</strong><small>${client.projects.length} proyectos · ${client.tasks.length} fichas</small></span>
    ${id===activeClient?'<span class="badge info">Panel activo</span>':''}</button><div><button class="btn btn-secondary btn-sm" type="button" data-action="reveal-code" data-id="${esc(id)}" aria-expanded="false">Ver clave</button> <output></output> <button type="button" class="btn btn-danger btn-sm" data-action="remove-client" data-id="${esc(id)}">Eliminar cliente</button></div>`).join('')}</div>
    <div class="dialog-actions"><button class="btn btn-primary" data-action="client-new">${icon('plus')} Nuevo cliente</button></div>`);
}
function clientForm() {
  modal('Nuevo cliente',form('client','',
    field('Nombre de la empresa',input('company','','required maxlength="80"'))+
    field('Clave personal',input('clientCode','','required minlength="6" maxlength="80" autocomplete="off"')+'<small>El cliente usará esta clave para entrar a su propio panel.</small>')+
    field('Primer proyecto (opcional)',input('projectName','','maxlength="80"'))+
    (onlinePortal?'<label><input type="checkbox" name="sample"> Incluir el contenido de prueba de Estudio Áurea</label>':'')));
}
const collections = {task:'tasks', project:'projects', invoice:'invoices'};
async function moveTask(id,to) {
  const visible = data.tasks.filter(matchesSchedule);
  const from = visible.findIndex(t=>t.id===id);
  if (from<0 || to<0 || to>=visible.length || from===to) return;
  visible.splice(to,0,visible.splice(from,1)[0]);
  let index = 0;
  const tasks = data.tasks.map(task=>matchesSchedule(task)?visible[index++]:task);
  if (await save({...data,tasks},'Orden de la agenda actualizado.')) {
    app.querySelector('.task-main[data-id="'+CSS.escape(id)+'"]')?.focus();
  }
}
document.addEventListener('click',async event=>{
  document.querySelectorAll('.floating-control[open]').forEach(control=>{
    if (!control.contains(event.target)) control.open=false;
  });
  const account = app.querySelector('.account[open]');
  if (account && (!account.contains(event.target) || event.target.matches('[data-account-backdrop]'))) account.open=false;
  const notifications=app.querySelector('.notifications[open]');
  if(notifications&&!notifications.contains(event.target)) notifications.open=false;
  const trigger = event.target.closest('button[data-action]');
  if (!trigger) return;
  const {action,id} = trigger.dataset;
  if (action==='theme') {
    dark=!dark;
    const theme=dark?'dark':'light';
    document.documentElement.dataset.theme=theme;
    try {localStorage.setItem(key+'-theme',theme);} catch {}
    trigger.outerHTML=themeButton();
    app.querySelector('[data-action="theme"]')?.focus();
    return;
  }
  if(action==='google' && onlinePortal && !role){await network(()=>connectPortal('google'));return;}
  if(action==='media' && role==='admin' && onlinePortal){
    await network(async()=>{
      const photos=await cloud.media(activeClient);
      modal('Fotos en ImgBB',photos.length?'<p>Abre la foto en ImgBB y confirma allí el borrado. Después, retírala de las fichas y comentarios.</p>'+photos.map(p=>'<div class="project-option"><strong>'+esc(p.name)+'</strong> · <a target="_blank" rel="noopener noreferrer" href="'+esc(p.deleteUrl)+'">Borrar en ImgBB ↗</a> <button class="btn btn-secondary btn-sm" data-action="forget-photo" data-id="'+esc(p.id)+'">Retirar del portal</button></div>').join(''):empty('Todavía no hay fotos.'));
    });return;
  }
  if(action==='forget-photo' && role==='admin' && onlinePortal){
    if(await confirmAction('¿Retirar esta foto de las fichas, los comentarios y la lista de gestión? Confirma primero el borrado en ImgBB si también quieres eliminar el archivo.','Retirar foto')){
      if(await network(async()=>{clients[activeClient]=data=await cloud.forgetPhoto(activeClient,id,data);})){
        dialog.close();render();tell('Foto retirada del portal.');
      }
    }return;
  }
  if (!role) return;
  const task = data.tasks.find(t=>t.id===id);
  const invoice = data.invoices.find(i=>i.id===id);
  const project = data.projects.find(p=>p.id===id);
  switch (action) {
    case 'select-option': {
      const control=trigger.closest('.styled-select');
      const select=control.querySelector('select');
      const summary=control.querySelector('summary');
      const changed=select.value!==trigger.dataset.value;
      select.value=trigger.dataset.value;
      summary.querySelector('span').textContent=trigger.textContent;
      summary.setAttribute('aria-label',control.dataset.label+': '+trigger.textContent);
      control.querySelectorAll('[data-value]').forEach(option=>option.setAttribute('aria-pressed',String(option===trigger)));
      control.open=false;
      summary.focus();
      if (changed) select.dispatchEvent(new Event('change',{bubbles:true}));
      return;
    }
    case 'invoice-alert':
      if (role==='admin') {
        view='profile'; invoiceType=data.invoices.some(i=>!i.draft&&i.type==='Servicio'&&missingPrices(i))?'Servicio':'Borradores';
        filters={month:'',project:'',search:''}; render(true);
        app.querySelector('[data-action="invoice-edit"]')?.focus();
      }
      return;
    case 'board': case 'profile': {
      const changed=view!==action;
      view=action; render(changed); app.querySelector('.account summary')?.focus(); return;
    }
    case 'invoice-category':
      if (id==='Borradores'&&role!=='admin') return;
      if (invoiceType!==id) {
        invoiceType=id; filters={month:'',project:'',search:''}; render();
        app.querySelector('.invoice-segments [aria-pressed="true"]')?.focus();
      }
      return;
    case 'invoice-clear':
      filters={month:'',project:'',search:''}; render(); app.querySelector('#invoice-search')?.focus(); return;
    case 'notifications-clear':
      notificationClearedAt=new Date().toISOString();
      try {localStorage.setItem(notificationKey(),notificationClearedAt);} catch {}
      refreshNotifications();
      app.querySelectorAll('.unread-comment').forEach(dot=>dot.remove());
      return;
    case 'notification-open': {
      const clientId=trigger.dataset.client;
      const source=role==='admin'?notificationPanels.get(clientId)||clients[clientId]:data;
      const item=source?.tasks?.find(t=>t.id===id);
      if(!item)return;
      if(role==='admin'&&clientId!==activeClient){clients[clientId]=source;openClient(clientId);}
      view='board';
      const current=item;
      readComments(current);
      if(role==='admin')taskForm(current);else taskDetail(current);
      const target=dialog.querySelector('[data-comment-id="'+CSS.escape(trigger.dataset.comment)+'"]');
      target?.scrollIntoView({behavior:'smooth',block:'center'});
      target?.classList.add('notification-highlight');
      return;
    }
    case 'logout': if(onlinePortal) {
      if(!await network(()=>cloud.logout())) return;
      stopWatch?.();stopNotificationWatches(); clients={};activeClient=''; data=blankPanel();
    } role=null; view='board'; month=thisMonth; activeTag=''; scheduleMode='pending'; scheduleExpanded=false; scheduleProject=''; scheduleVisible=false; invoiceType='Servicio'; filters={month:'',project:'',search:''}; dialog.close(); render(); return;
    case 'close': dialog.close(); return;
    case 'print': if(prepareInvoicePrint()) window.print(); return;
    case 'editor-open': openRichEditor(trigger.dataset.scope); return;
    case 'editor-done': closeRichEditor(trigger.dataset.scope); return;
    case 'editor-cancel': {
      const scope=trigger.dataset.scope;
      if(scope==='comment'){cancelCommentEdit();return;}
      closeRichEditor(scope,true);return;
    }
    case 'editor-format': formatEditor(trigger.dataset.scope,trigger.dataset.format); return;
    case 'editor-image': richEditorElement(trigger.dataset.scope)?.querySelector('[data-photo-scope]')?.click(); return;
    case 'comment-add': postComment(); return;
    case 'comment-edit': startCommentEdit(id); return;
    case 'comment-delete': deleteComment(id); return;
    case 'task-attach': richEditorElement('task')?.querySelector('[data-photo-scope="task"]')?.click(); return;
    case 'photo-prev': case 'photo-next': {
      const carousel=trigger.closest('[data-carousel]');
      const cards=[...carousel.querySelectorAll('[data-attachment-photo]')];
      showCarouselPhoto(carousel,cards.findIndex(card=>!card.hidden)+(action==='photo-next'?1:-1));
      return;
    }
    case 'attachment-focus': {
      const editor=dialog.querySelector('.task-editor');
      const target=editor?.querySelector('[data-attachment-photo="'+CSS.escape(id)+'"]');
      if(!target) return;
      const carousel=target.closest('[data-carousel]');
      if(carousel)showCarouselPhoto(carousel,[...carousel.querySelectorAll('[data-attachment-photo]')].indexOf(target));
      editor.classList.remove('details-hidden');
      const toggle=editor.querySelector('[data-action="toggle-details"]');
      if(toggle){toggle.textContent='Ocultar imágenes';toggle.setAttribute('aria-pressed','false');}
      target.scrollIntoView({behavior:'smooth',block:'nearest'});
      const activity=target.closest('.task-photo-feed');
      activity?.classList.add('attachment-highlight');
      setTimeout(()=>activity?.classList.remove('attachment-highlight'),1800);
      return;
    }
    case 'photo-lightbox': openPhotoLightbox(id);return;
    case 'toggle-details': {
      const hidden=trigger.closest('.task-editor')?.classList.toggle('details-hidden');
      trigger.setAttribute('aria-pressed',String(Boolean(hidden)));
      trigger.textContent=hidden?'Mostrar imágenes':'Ocultar imágenes';
      return;
    }
    case 'photo-remove':
      if (trigger.dataset.scope==='task'&&role==='admin') taskPhotos=taskPhotos.filter(p=>p.id!==id);
      if (trigger.dataset.scope==='comment') commentPhotos=commentPhotos.filter(p=>p.id!==id);
      updatePhotoEditor(trigger.dataset.scope);
      return;
    case 'prev': case 'next':
      month=new Date(month.getFullYear(),month.getMonth()+(action==='next'?1:-1),1);
      render(); app.querySelector('[data-action="'+action+'"]')?.focus(); return;
    case 'today': month=thisMonth; render(); app.querySelector('[data-action="today"]')?.focus(); return;
    case 'task':
      if (task) {
        const current=latestClients()[activeClient]?.tasks.find(t=>t.id===task.id)??task;
        readComments(current);
        if (role==='admin') taskForm(current); else taskDetail(current);
      }
      return;
    case 'invoice': {
      const visible=visibleInvoices().find(i=>i.id===id&&!i.draft);
      if (visible) invoiceDetail(visible,trigger.dataset.history==='true');
      return;
    }
    case 'project-open': if (project) projectDetail(project); return;
    case 'schedule-toggle': scheduleVisible=!scheduleVisible;render();app.querySelector('[data-action="schedule-toggle"]')?.focus();return;
    case 'schedule-mode':
      if(id==='pending'||id==='published'){scheduleMode=id;scheduleExpanded=false;render();}
      return;
    case 'schedule-more': scheduleExpanded=!scheduleExpanded;render();return;
  }
  if (role!=='admin') return;
  switch (action) {
    case 'clients': if (account) account.open=false; clientList(); return;
    case 'reveal-code': {
      const output=trigger.nextElementSibling;
      const reveal=trigger.getAttribute('aria-expanded')!=='true';
      clientListHideCodes();
      if(!reveal) return;
      let code;
      if(onlinePortal){
        if(!await network(async()=>{code=await cloud.readClientCode(id);})) return;
      } else code=latestClients()[id]?.clientCode;
      if(!trigger.isConnected||!dialog.open||role!=='admin') return;
      output.textContent=code||'Clave anterior sin copia guardada. Puedes asignar una desde Ajustes.';
      trigger.textContent='Ocultar';trigger.setAttribute('aria-expanded','true');
      return;
    }
    case 'remove-client': {
      const client=latestClients()[id];
      if(!client || !await confirmAction('¿Eliminar definitivamente «'+client.company+'» con todos sus proyectos, fichas, facturas y abonos? Esta acción es irreversible.'+(onlinePortal?' Las imágenes alojadas en ImgBB se conservan.':''),'Eliminar cliente')) return;
      if(onlinePortal && !await network(()=>cloud.removeClient(id))) return;
      const next={...latestClients()};delete next[id];
      const selected=Object.hasOwn(next,activeClient)?activeClient:Object.keys(next)[0]||'';
      if(!onlinePortal && !storeClients(next,adminCode,selected)) return;
      clients=next;stopWatch?.();
      if(selected) openClient(selected);
      else {activeClient='';data=blankPanel();view='board';dialog.close();render();}
      if(!onlinePortal) try{await photoStore.removeClient(id);}catch{tell('Panel eliminado. No se pudieron limpiar las fotos locales.');return;}
      tell('Cliente eliminado.');return;
    }
    case 'client-new': clientForm(); return;
    case 'client-open': openClient(id); return;
    case 'project-draft': {
      if (!project) return;
      const updated={...project,autoInvoice:true};
      if (await save({...data,projects:data.projects.map(p=>p.id===id?updated:p)},'Borrador automático activado.')) projectDetail(updated);
      return;
    }
    case 'tariff-connect': if(project&&onlinePortal) await loadTariffClients(project.id); return;
    case 'tariff-apply': if(onlinePortal) await applyTariffPlan(trigger); return;
    case 'toggle-closed':
      if(await confirmAction(data.closed?'¿Restablecer el panel completo de este cliente?':'¿Cerrar todos los trabajos de este cliente y dejar visible solo el resumen?',data.closed?'Reabrir acceso':'Finalizar trabajos',false)) await save({...data,closed:!data.closed},data.closed?'Acceso restablecido.':'Panel finalizado.');
      return;
    case 'settings':
      if (account) { account.open=false; account.querySelector('summary').focus(); }
      settings(); return;
    case 'add-tag': addTag(dialog.querySelector('#tag-input').value); return;
    case 'close-tags': {
      const control=trigger.closest('.tag-manager');
      control.open=false;
      control.querySelector('summary').focus();
      return;
    }
    case 'remove-tag':
      draftTags.splice(Number(id),1);
      renderTagEditor();
      dialog.querySelector('.tag-feedback').textContent='Etiqueta quitada.';
      dialog.querySelector('.tag-manager summary').focus();
      return;
    case 'choose': {
      const choice=trigger.closest('.choice');
      choice.querySelector('input').value=trigger.dataset.value;
      const label=choice.querySelector('summary span');
      if (choice.querySelector('input').name==='status') label.innerHTML=statusMark(trigger.dataset.value);
      else label.textContent=trigger.textContent;
      choice.querySelectorAll('[data-value]').forEach(option=>option.setAttribute('aria-pressed',String(option===trigger)));
      choice.open=false;
      choice.querySelector('summary').focus();
      return;
    }
    case 'line-add': {
      const lines=dialog.querySelector('[data-lines]');
      lines.querySelector('.empty')?.remove();
      lines.insertAdjacentHTML('beforeend',invoiceRow());
      dialog.querySelector('.invoice-row:last-child input').focus();
      return;
    }
    case 'line-remove': {
      const row=trigger.closest('[data-line]');
      const lines=row.parentElement;
      row.remove();
      if (!lines.children.length) lines.innerHTML=invoiceRows([]);
      dialog.querySelector('[data-action="line-add"]').focus();
      return;
    }
    case 'payment-new': case 'payment-edit': {
      const item=invoice?.items.find(line=>line.id===trigger.dataset.item);
      if (item&&!invoice.draft&&invoice.type!=='Publicidad') paymentForm(invoice,item,action==='payment-edit'?trigger.dataset.payment:null);
      return;
    }
    case 'payment-general': if(invoice&&!invoice.draft&&invoice.type!=='Publicidad')generalPaymentForm(invoice);return;
    case 'payment-delete': case 'payment-delete-confirm': {
      const workspace=latestClients()[activeClient]??data;
      const current=workspace.invoices.find(record=>record.id===id&&!record.draft);
      if(current?.type==='Publicidad')return;
      const item=current?.items.find(line=>line.id===trigger.dataset.item);
      const payment=item?.payments.find(entry=>entry.id===trigger.dataset.payment);
      if (!payment) {
        if (current) invoiceDetail(current,true);
        return;
      }
      if (action==='payment-delete') confirmPaymentDelete(current,item,payment);
      else savePaymentChange(workspace,current,item,item.payments.filter(entry=>entry.id!==payment.id),'Abono eliminado.');
      return;
    }
    case 'project-new': projectForm(); return;
    case 'project-edit': if (project) projectForm(project); return;
    case 'task-new': case 'invoice-new':
      if (!data.projects.length) {
        pendingTaskDate=trigger.dataset.date??'';
        tell('Crea un proyecto para continuar.'); projectForm();
      }
      else if (action==='task-new') taskForm(undefined,trigger.dataset.date); else invoiceForm();
      return;
    case 'invoice-edit': if (invoice) invoiceForm(invoice); return;
    case 'up': case 'down':
      if (task) moveTask(id,data.tasks.filter(matchesSchedule).indexOf(task)+(action==='up'?-1:1));
      return;
    case 'delete-task': case 'delete-project': case 'delete-invoice': {
      const type=action.slice(7);
      const collection=collections[type];
      if (type==='project' && (data.tasks.some(t=>t.project===id)||data.invoices.some(i=>i.project===id&&!i.draft))) {
        reportError('Reasigna las fichas y facturas de este proyecto antes de eliminarlo.');
        return;
      }
      if (!data[collection].some(item=>item.id===id)||!await confirmAction('¿Eliminar este registro de forma permanente?','Eliminar registro')) return;
      const update={...data,[collection]:data[collection].filter(item=>item.id!==id)};
      if (type==='task') update.tagLibrary=tagCatalog().map(tag=>tag.label);
      if (await save(update,'Registro eliminado.')) {
        if (filters.project && !data.projects.some(p=>p.id===filters.project)) filters.project='';
        if (type==='invoice') {
          const category=data.invoices.filter(invoiceInCategory);
          if (filters.month && !category.some(i=>i.date.startsWith(filters.month))) filters.month='';
          if (filters.project && !category.some(i=>i.project===filters.project)) filters.project='';
          render();
        }
      }
    }
  }
});
document.addEventListener('toggle',event=>{
  const control=event.target;
  if (control.matches('.floating-control,.account,.notifications')) syncBackNavigation();
  if (!control.matches('.floating-control[open]')) return;
  document.querySelectorAll('.floating-control[open]').forEach(other=>{ if (other!==control) other.open=false; });
  const bounds=control.closest('.task-fields,.dialog-inner')?.getBoundingClientRect()??{top:0,bottom:document.documentElement.clientHeight};
  const anchor=control.querySelector('summary').getBoundingClientRect();
  const below=bounds.bottom-anchor.bottom-12;
  const above=anchor.top-bounds.top-12;
  control.classList.toggle('opens-up',below<220&&above>below);
  control.style.setProperty('--menu-height',Math.max(64,Math.min(310,Math.max(below,below<220?above:0)))+'px');
  if (control.matches('.tag-manager')) control.querySelector('.tag-options input,.tag-create summary')?.focus({preventScroll:true});
},true);
document.addEventListener('keydown',event=>{
  if(decision?.open) return;
  if (event.key==='Escape') {
    const control=document.querySelector('.floating-control[open]');
    if (control) {
      event.preventDefault();
      control.open=false;
      control.querySelector('summary').focus();
      return;
    }
  }
  const menu=event.target.closest('.styled-select');
  if (menu&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
    event.preventDefault();
    menu.open=true;
    const choices=[...menu.querySelectorAll('[data-action="select-option"]')];
    const index=choices.indexOf(event.target);
    const next=event.key==='Home'?0:event.key==='End'?choices.length-1:
      index<0?(event.key==='ArrowDown'?0:choices.length-1):(index+(event.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
    choices[next]?.focus();
  }
  if (event.key==='Escape' && !dialog.open) {
    const account=app.querySelector('.account[open]');
    if (account) {
      account.open=false;
      account.querySelector('summary').focus();
    }
  }
  if (event.key==='Enter' && !event.isComposing && event.target.id==='tag-input' && role==='admin') {
    event.preventDefault();
    addTag(event.target.value);
  }
});
function refreshInvoiceResults() {
  app.querySelector('#invoice-results').innerHTML=invoiceResults();
  app.querySelector('[data-action="invoice-clear"]').hidden=!(filters.month||filters.project||filters.search);
}
document.addEventListener('input',event=>{
  if (event.target.id==='invoice-search') {
    filters.search=event.target.value;
    refreshInvoiceResults();
  }
  if (event.target.id==='comment-input') updateCommentButton();
});
document.addEventListener('change',event=>{
  if(event.target.matches('form[data-form="invoice"] select[name="type"]')){
    const form=event.target.form;
    form.dataset.advertising=String(event.target.value==='Publicidad');
    if(form.dataset.advertising==='true')form.querySelectorAll('[data-include]').forEach(box=>box.checked=false);
    return;
  }
  if(event.target.id==='tariff-client' && role==='admin'){void loadTariffPlans(event.target);return;}
  if(event.target.id==='tariff-plan' && role==='admin'){
    event.target.closest('[data-tariff-project]').querySelector('[data-action="tariff-apply"]').disabled=!event.target.value;
    return;
  }
  if (event.target.dataset?.photoScope) {
    void attachPhotos(event.target);
    return;
  }
  if (event.target.id==='tag-filter') {
    activeTag=event.target.value;
    render();
    app.querySelector('.tag-filter summary')?.focus();
    return;
  }
  if (event.target.id==='schedule-project') {
    scheduleProject=event.target.value;
    scheduleExpanded=false;
    render();
    app.querySelector('.schedule-project summary')?.focus();
    return;
  }
  if (event.target.dataset.planProject) {
    void importTariffPlan(event.target);
    return;
  }
  if (role==='admin' && event.target.matches('form[data-form="invoice"] select[name="project"]')) {
    const form=event.target.form;
    const container=form.querySelector('[data-lines]');
    invoiceDrafts.set(container.dataset.project,readInvoiceLines(form));
    const project=event.target.value;
    const original=data.invoices.find(invoice=>invoice.id===form.dataset.id);
    const paidItems=(original?.items??[]).filter(item=>paid(item)>0).map(item=>({...item,taskId:undefined}));
    container.innerHTML=invoiceRows(invoiceDrafts.get(project)??invoiceItemsFor(project,paidItems),project);
    if(form.dataset.advertising==='true')container.querySelectorAll('[data-include]').forEach(box=>box.checked=false);
    container.dataset.project=project;
    return;
  }
  const tag=event.target.dataset.tagToggle;
  if (tag && role==='admin') {
    if (event.target.checked) draftTags.push(tag);
    else draftTags=draftTags.filter(label=>tagKey(label)!==tagKey(tag));
    renderTagEditor(false);
  }
  if (event.target.matches('.date-choice input') && event.target.value) {
    const chosen=date(event.target.value);
    if (!Number.isNaN(+chosen)) event.target.previousElementSibling.textContent=displayDate(event.target.value);
  }
  const name=event.target.dataset.filter;
  if (role && name) {
    filters[name]=event.target.value;
    refreshInvoiceResults();
  }
});
document.addEventListener('invalid',event=>{
  event.preventDefault();
  if(event.target.form?.querySelector(':invalid')!==event.target) return;
  event.target.focus();reportError(event.target.validationMessage);
},true);
document.addEventListener('submit',async event=>{
  event.preventDefault();
  const target=event.target;
  const values=Object.fromEntries([...new FormData(target)].map(([name,value])=>[name,value.trim()]));
  if (target.id==='login') {
    if(onlinePortal){await network(()=>connectPortal('client',values.code));return;}
    clients=latestClients();
    const matches=Object.entries(clients).filter(([,workspace])=>values.code===workspace.clientCode);
    if(matches.length+Number(values.code===adminCode)>1){
      reportError('Esta clave coincide con más de una cuenta. Pide al administrador que asigne una clave distinta a cada cuenta.');
      target.elements.code.focus();
      return;
    }
    const client=matches[0];
    role=values.code===adminCode?'admin':client?'client':null;
    if(role==='admin'&&!Object.keys(clients).length){activeClient='';data=blankPanel();render();}
    else if (role) openClient(role==='admin'?adminClient:client[0]);
    else { app.querySelector('#login-error').hidden=false; target.elements.code.focus(); }
    return;
  }
  const type=target.dataset.form;
  if (role!=='admin'||!type) return;
  if(type==='cloud-settings' && onlinePortal) {
    if(await network(async()=>{
      if(values.imageKey) await cloud.setImageKey(values.imageKey);
      const updated={...data,company:values.company,privateInfo:{rif:values.privateRif||'',accounts:values.privateAccounts||'',secrets:values.privateSecrets||''}};
      if(values.newCode) await cloud.create(values.newCode,updated,activeClient); else await cloud.write(activeClient,updated);clients[activeClient]=data=updated;
    })){dialog.close();render();tell('Ajustes guardados.');}return;
  }
  if(type==='client' && onlinePortal){
    await network(async()=>{
      const workspace=values.sample?seed():blankPanel();
      delete workspace.clientCode;delete workspace.adminCode;
      workspace.company=values.company;
      if(values.projectName) workspace.projects.push({id:uid(),name:values.projectName});
      const initial=syncDraftInvoices(workspace);
      const id=await cloud.create(values.clientCode,initial);
      clients[id]=initial;openClient(id);tell('Cliente creado. Ya puede entrar con su clave.');
    });return;
  }
  if (type==='client') {
    clients=latestClients();
    if(values.clientCode===adminCode || Object.values(clients).some(c=>c.clientCode===values.clientCode)){
      reportError('Esta clave ya está asignada. Elige otra para crear el cliente.');
      return;
    }
    if (!values.company || values.clientCode.length<6) {
      reportError('Introduce el nombre y una clave única de al menos seis caracteres.');
      return;
    }
    const id=uid();
    const workspace={company:values.company,clientCode:values.clientCode,projects:values.projectName?[{id:uid(),name:values.projectName}]:[],tasks:[],invoices:[]};
    if (storeClients({...clients,[id]:workspace},adminCode,id)) { openClient(id); tell('Panel del cliente creado.'); }
    return;
  }
  if (type==='settings') {
    clients=latestClients();
    if (!values.company || values.clientCode.length<6 || values.adminCode.length<6 || values.clientCode===values.adminCode ||
      Object.entries(clients).some(([id,c])=>id!==activeClient&&(c.clientCode===values.clientCode||c.clientCode===values.adminCode))) {
      reportError('Comprueba el nombre y ambas claves. Cada clave debe tener al menos seis caracteres y ser exclusiva de una cuenta.');
      return;
    }
    if (persistClient({...data,company:values.company,clientCode:values.clientCode},values.adminCode)) {
      dialog.close(); render(); tell('Ajustes guardados.');
    }
    return;
  }
  if (type!=='payment' && type!=='payment-general' && !values.name) {
    reportError('Completa el nombre y los campos obligatorios.');
    return;
  }
  if ('date' in values && !/^\d{4}-\d{2}-\d{2}$/.test(values.date)) {
    reportError('Usa una fecha con un año de cuatro dígitos.');
    return;
  }
  if (type==='payment') {
    const workspace=latestClients()[activeClient]??data;
    const invoice=workspace.invoices.find(i=>i.id===target.dataset.id);
    const item=invoice?.items.find(i=>i.id===target.dataset.item);
    const editing=target.dataset.payment!==undefined;
    const previous=editing?item?.payments.find(entry=>entry.id===target.dataset.payment):null;
    const amount=Math.round(Number(values.amount)*100);
    if (!item || invoice.draft || invoice.type==='Publicidad' || item.price==null || (editing&&!previous) ||
      !Number.isSafeInteger(amount) || amount<=0 || amount>Math.max(0,item.price-paid(item))+(previous?.amount??0) || values.date>iso(new Date())) {
      reportError('Indica un monto válido dentro del saldo del ítem y una fecha válida.');
      return;
    }
    const payment={id:previous?.id??uid(),amount,date:values.date};
    if(editing&&values.moveTo&&values.moveTo!==item.id){
      const destination=invoice.items.find(line=>line.id===values.moveTo);
      if(!destination||destination.price-paid(destination)<amount){reportError('El ítem elegido no tiene saldo suficiente.');return;}
      const updated={...invoice,items:invoice.items.map(line=>line.id===item.id?{...line,payments:line.payments.filter(entry=>entry.id!==previous.id)}:line.id===destination.id?{...line,payments:[...line.payments,payment]}:line)};
      void save({...workspace,invoices:workspace.invoices.map(record=>record.id===invoice.id?updated:record)},'Abono movido de ítem.');return;
    }
    const payments=editing?item.payments.map(entry=>entry.id===previous.id?payment:entry):[...item.payments,payment];
    savePaymentChange(workspace,invoice,item,payments,editing?'Abono actualizado.':'Abono registrado.');
    return;
  }
  if(type==='payment-general'){
    const workspace=latestClients()[activeClient]??data;
    const invoice=workspace.invoices.find(i=>i.id===target.dataset.id&&!i.draft);
    let remaining=Math.round(Number(values.amount)*100);
    if(!invoice||invoice.type==='Publicidad'||!Number.isSafeInteger(remaining)||remaining<=0||remaining>invoiceTotals(invoice).due||values.date>iso(new Date())){reportError('Indica un monto y una fecha válidos.');return;}
    const items=invoice.items.map(item=>{const portion=Math.min(remaining,Math.max(0,(item.price??0)-paid(item)));remaining-=portion;return portion?{...item,payments:[...item.payments,{id:uid(),amount:portion,date:values.date}]}:item;});
    const updated={...invoice,items};
    void save({...workspace,invoices:workspace.invoices.map(record=>record.id===invoice.id?updated:record)},'Abono general registrado.');return;
  }
  if (type==='task') {
    const pending = target.querySelector('#tag-input').value.trim();
    values.tags = [...draftTags];
    if (pending && !values.tags.some(tag=>tagKey(tag)===tagKey(pending))) {
      const known = tagCatalog().find(tag=>tag.key===tagKey(pending));
      values.tags.push(known?.label ?? pending);
    }
    const comment=target.querySelector('#comment-input').value.trim();
    const latest=latestClients()[activeClient]?.tasks.find(t=>t.id===target.dataset.id);
    values.comments=[...(latest?.comments??draftComments)];
    if (comment||commentPhotos.length) values.comments.push(newComment(comment));
    values.photos=[...taskPhotos];
  }
  if (type==='invoice') {
    const lines=readInvoiceLines(target);
    const original=data.invoices.find(i=>i.id===target.dataset.id);
    if(!data.projects.some(project=>project.id===values.project)||!['Servicio','Publicidad'].includes(values.type)){
      reportError('Selecciona un proyecto y un tipo de factura válidos.');
      return;
    }
    if(values.type==='Publicidad'&&original?.type==='Servicio'&&original.items.some(item=>paid(item)>0)){
      reportError('Esta factura ya tiene abonos. Corrige o elimina sus abonos antes de registrarla como gasto de publicidad.');
      return;
    }
    const wasDraft=Boolean(original?.draft);
    const keepDraft=wasDraft&&event.submitter?.value!=='issue';
    const pending=new Set((wasDraft?[]:original?.items??[]).filter(item=>item.price===null).map(item=>item.id));
    const invalidIndex=lines.findIndex(item=>!item.name || (item.price===null?((!keepDraft&&!pending.has(item.id))||paid(item)>0):(!Number.isSafeInteger(item.price)||item.price<0)));
    if (!lines.length || invalidIndex>=0) {
      const row=invalidIndex>=0?target.querySelector('[data-line="'+CSS.escape(lines[invalidIndex].id)+'"]'):null;
      row?.querySelector(lines[invalidIndex]?.name?'[name="linePrice"]':'[name="lineName"]')?.focus();
      reportError('Revisa el nombre y el precio del ítem. Usa un importe válido, por ejemplo 145,00.');
      return;
    }
    delete values.lineName;
    delete values.linePrice;
    values.items=lines;
    if (keepDraft) { values.draft=true; values.reviewed=true; }
  }
  const collection=collections[type];
  const id=target.dataset.id;
  const previous=type==='project'?data.projects.find(p=>p.id===id):null;
  const record={...previous,...values,id:id||uid()};
  const items=id?data[collection].map(item=>item.id===id?record:item):[...data[collection],record];
  const update={...data,[collection]:items};
  if (type==='task') update.tagLibrary=[...new Set([...tagCatalog().map(tag=>tag.label),...values.tags])];
  if (await save(update,record.draft?'Borrador guardado.':'Cambios guardados.')) {
    if (type==='project'&&!id&&pendingTaskDate) {
      const selectedDate=pendingTaskDate;
      pendingTaskDate='';
      taskForm(undefined,selectedDate);
    }
    if (type==='task' && !id) {
      const chosen=date(record.date);
      if (record.date.slice(0,7)!==iso(month).slice(0,7)) month=new Date(chosen.getFullYear(),chosen.getMonth(),1);
      render();
    }
    if (type==='invoice') {
      invoiceType=record.draft?'Borradores':record.type;
      filters={month:'',project:'',search:''};
      render();
    }
  }
});
function clearDrop() {
  app.querySelectorAll('.drop-before,.drop-after,.drop-target').forEach(el=>el.classList.remove('drop-before','drop-after','drop-target'));
}
app.addEventListener('dragstart',event=>{
  const el=event.target.closest('[data-task][draggable=true]');
  if (!el||role!=='admin') { event.preventDefault(); return; }
  dragId=el.dataset.task;
  event.dataTransfer.setData('text/plain',dragId);
  event.dataTransfer.effectAllowed='move';
});
function dropZone(event) {
  return event.target.closest('[data-day]')??event.target.closest('.task');
}
function afterMiddle(event,zone) {
  const rect=zone.getBoundingClientRect();
  return event.clientY>rect.top+rect.height/2;
}
app.addEventListener('dragover',event=>{
  if (!dragId||role!=='admin') return;
  const zone=dropZone(event);
  clearDrop();
  if (!zone || zone.dataset.task===dragId) return;
  event.preventDefault();
  event.dataTransfer.dropEffect='move';
  zone.classList.add(zone.dataset.day?'drop-target':afterMiddle(event,zone)?'drop-after':'drop-before');
});
app.addEventListener('dragleave',event=>{
  const zone=dropZone(event);
  if (zone && !zone.contains(event.relatedTarget)) zone.classList.remove('drop-before','drop-after','drop-target');
});
app.addEventListener('dragend',()=>{dragId=null; clearDrop();});
app.addEventListener('drop',event=>{
  const zone=dropZone(event);
  if (!zone||!dragId||role!=='admin') return;
  event.preventDefault();
  const id=dragId;
  dragId=null;
  clearDrop();
  const task=data.tasks.find(t=>t.id===id);
  if (!task||zone.dataset.task===id) return;
  if (zone.dataset.day) {
    if (task.date===zone.dataset.day) return;
    const tasks=data.tasks.map(t=>t.id===id?{...t,date:zone.dataset.day}:t);
    save({...data,tasks},'Ficha reprogramada para el '+dayName.format(date(zone.dataset.day))+'.');
  } else {
    const visible=data.tasks.filter(matchesSchedule);
    const target=visible.findIndex(t=>t.id===zone.dataset.task);
    const insertion=target+Number(afterMiddle(event,zone));
    moveTask(id,insertion-Number(visible.indexOf(task)<insertion));
  }
});
clients=Object.fromEntries(Object.entries(clients).map(([id,client])=>[id,syncDraftInvoices(client)]));
data=clients[activeClient]??blankPanel();
if (storageReady && !onlinePortal) {
  try {
    const snapshot=JSON.stringify({clients,adminCode,adminClient});
    if (localStorage.getItem(key)!==snapshot) localStorage.setItem(key,snapshot);
  } catch { storageReady=false; }
}
render();


if(onlinePortal) network(()=>connectPortal());


