"use strict";
/* =====================================================================
   nube-web.js — modo "página pública" (Netlify).
   Fuera de claude.ai no existe window.claude, así que aquí se crea uno
   con la misma forma que usan juego.js y partida.js:
     claude.use('db')   → documentos y consultas contra /api (Netlify Functions)
     claude.use('user') → identidad local (id + token aleatorios) y apodo
   onSnapshot se implementa con sondeo (cada 2.5 s visible, 10 s oculto).
   El progreso personal (data/users/...) se queda en este navegador.
   ===================================================================== */
(function(){
  if(window.claude&&window.claude.use)return;          // dentro de claude.ai no hace nada
  const LS='guardia-nutricia-id';
  const rnd=n=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return Array.from(a,b=>'abcdefghijklmnopqrstuvwxyz0123456789'[b%36]).join('')};
  let yo=null;
  try{yo=JSON.parse(localStorage.getItem(LS)||'null')}catch(e){}
  if(!yo||!yo.pid||!yo.token){yo={pid:'w'+rnd(15),token:rnd(32),nombre:'',registrado:false};guardar()}
  function guardar(){try{localStorage.setItem(LS,JSON.stringify(yo))}catch(e){}}

  async function api(path,body){
    const r=await fetch('/api/'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw Object.assign(new Error(j.error||('HTTP '+r.status)),{code:r.status===403?'permission_denied':'unavailable'});
    return j;
  }
  let registro=null;
  function registrar(){
    if(yo.registrado&&!registro)return Promise.resolve();
    if(!registro)registro=api('registro',{pid:yo.pid,token:yo.token,nombre:yo.nombre||'Jugador'}).then(()=>{yo.registrado=true;guardar();registro=null});
    return registro;
  }

  /* ---------- sondeo compartido ---------- */
  const polls=new Set();
  function sondear(p){
    let ultimo=null,vivo=true,t=null;
    const tick=async()=>{if(!vivo)return;
      try{const s=await p.leer(),k=JSON.stringify(s.raw);if(k!==ultimo){ultimo=k;p.next(s.snap)}}catch(e){}
      if(vivo)t=setTimeout(tick,document.hidden?10000:2500)};
    const o={ya:()=>{clearTimeout(t);tick()}};polls.add(o);tick();
    return()=>{vivo=false;clearTimeout(t);polls.delete(o)};
  }
  const refrescar=()=>setTimeout(()=>polls.forEach(p=>p.ya()),50);

  const snapDoc=(id,d)=>({id,exists:!!d,data:()=>d?JSON.parse(JSON.stringify(d)):undefined});
  const local={};                                     // data/users/... queda en memoria/localStorage
  function doc(path){
    const s=path.split('/');
    if(s[0]==='data')return{id:s[s.length-1],path,get:async()=>snapDoc(s[s.length-1],local[path]),set:async d=>{local[path]=d},update:async d=>{local[path]={...local[path],...d}},delete:async()=>{delete local[path]},onSnapshot:n=>{n(snapDoc(s[s.length-1],local[path]));return()=>{}}};
    const [col,id]=s;
    const leer=async()=>{const r=await api(`doc/${col}/${id}`);return{raw:r,snap:snapDoc(id,r.exists?r.data:null)}};
    const escribir=async(op,data)=>{await registrar();await api(`doc/${col}/${id}`,{pid:yo.pid,token:yo.token,op,data});refrescar()};
    return{id,path,
      get:async()=>(await leer()).snap,
      set:d=>escribir('set',d),update:d=>escribir('update',d),delete:()=>escribir('delete'),
      onSnapshot:(next,error)=>sondear({leer,next,error})};
  }
  function query(col,q={}){
    const qs=()=>{const p=new URLSearchParams();if(q.f){p.set('f',q.f);p.set('v',q.v)}if(q.orden){p.set('orden',q.orden);p.set('dir',q.dir||'asc')}if(q.limite)p.set('limite',q.limite);return p.toString()};
    const leer=async()=>{const r=await api(`col/${col}?${qs()}`);const docs=r.docs.map(d=>snapDoc(d.id,d.data));return{raw:r,snap:{docs,empty:!docs.length,size:docs.length}}};
    return{path:col,
      where:(f,op,v)=>query(col,{...q,f,v:String(v)}),
      orderBy:(f,dir)=>query(col,{...q,orden:f,dir:dir||'asc'}),
      limit:n=>query(col,{...q,limite:n}),
      doc:id=>doc(`${col}/${id}`),
      get:async()=>(await leer()).snap,
      onSnapshot:(next,error)=>sondear({leer,next,error})};
  }
  const DB={modo:'web',doc,collection:c=>query(c)};

  const USER={modo:'web',pideNombre:true,
    id:async()=>yo.pid,
    me:async()=>({id:yo.pid,name:yo.nombre}),
    nombre:()=>yo.nombre,
    async setNombre(n){n=String(n||'').replace(/[<>]/g,'').trim().slice(0,30);if(!n)throw new Error('Escribe tu nombre');
      if(n===yo.nombre&&yo.registrado)return n;
      yo.nombre=n;guardar();
      const r=await api('registro',{pid:yo.pid,token:yo.token,nombre:n});yo.registrado=true;guardar();return r.nombre},
    async profiles(ids){if(!ids.length)return{};return api('nombres?ids='+encodeURIComponent(ids.join(',')))},
    isOwner:()=>false,canEdit:()=>false};

  window.claude={use:async n=>n==='db'?DB:n==='user'?USER:null};
})();
