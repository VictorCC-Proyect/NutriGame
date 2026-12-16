"use strict";
/* =====================================================================
   partida.js — Partida privada (modo grupal en línea)
   · El anfitrión elige nombre, número de casos, áreas y dificultad, y
     comparte un código de 6 caracteres.
   · Todos reciben EXACTAMENTE los mismos casos y preguntas: semilla de
     la partida + índice del caso; sin repaso espaciado personal, sin
     casos demostrativos y con la dificultad de la partida.
   · El XP ganado en cada caso (preguntas, bonus de cierre y plan SMAE)
     cuenta para la partida y también para el progreso personal.
   · Ranking en vivo y podio final ordenados por XP.
   · Panel en vivo del profesor (anfitrión): KPIs, fase del PAN de cada
     alumno, inactividad (>60 s sin interacción) y puntos críticos del grupo
     por etapa; puede pausar y reanudar.
   Datos (capability db):
     partidas/<código>  {host,nombre,n,salas,dif,seed,estado(lobby|jugando|pausada|terminada),creada,inicio,fin,final}
     jugadores/<uid>    {partida,xp,xpCasos,hechos,caso,paso,sc,aciertos,resp,fase,hist,leyendo,lastActiveAt,fin,unido,ts}
       sc   = puntajes (0–1) de las preguntas respondidas del caso en curso
       hist = {caso: [[etapa, puntaje], …]} para el panel del profesor
   Requiere: core.js, salas/*.js, mapa.js (ZONES), juego.js
   ===================================================================== */
const Partida=(()=>{
  const LS='guardia-nutricia-partida';
  const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';           // sin 0/O ni 1/I
  const NCASOS=[3,5,8,10,12,15,20];
  let P=null,             // documento de la partida activa
      yo=null,            // mi documento de jugador
      jug=[],             // lista viva de jugadores [{id,...}]
      nombres={},
      unsubP=null,unsubJ=null,
      vista='inicio';     // inicio | sala
  const esHost=()=>!!(P&&UID&&P.host===UID);
  /* Modo página pública (nube-web.js): identidad por apodo, sin cuentas */
  const WEB=()=>!!(USER&&USER.modo==='web');
  const sinPermiso=()=>WEB()?'revisa tu conexión a internet':'necesitas acceso de Colaborador a la página';
  async function asegurarNombre(){
    if(!WEB())return true;
    const el=$('#pYo'),v=(el?el.value:USER.nombre()||'').trim();
    if(!v){toast('Escribe tu nombre o apodo');if(el)el.focus();return false}
    try{await USER.setNombre(v);return true}catch(e){toast('No se pudo guardar tu nombre: '+sinPermiso());return false}
  }
  const juego=()=>!!(yo&&P&&yo.partida===P.code);

  /* ---------- utilidades ---------- */
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const codigo=()=>Array.from({length:6},()=>ABC[Math.floor(Math.random()*ABC.length)]).join('');
  const salasDisp=dif=>ZONES.filter(z=>z.area&&SALAS[z.area]&&(z.area==='uci'?dif==='avanzado':SALAS[z.area].temas.some(t=>rank(t.min)<=rank(dif))));
  const nombreSala=a=>(SALAS[a]&&SALAS[a].nombre)||a;
  const lsGet=()=>{try{return localStorage.getItem(LS)}catch(e){return null}};
  const lsSet=v=>{try{v?localStorage.setItem(LS,v):localStorage.removeItem(LS)}catch(e){}};

  /* Orden de las salas: cada "vuelta" recorre todas las áreas elegidas en
     orden aleatorio (sembrado), para que queden balanceadas. */
  function secuencia(p){
    const g=makeRng((p.seed^0x5bd1e995)>>>0),seq=[];
    while(seq.length<p.n)seq.push(...g.shuffle(p.salas));
    return seq.slice(0,p.n);
  }
  /* Caso i de la partida: idéntico para todos los jugadores */
  function casoPartida(p,i){
    const area=secuencia(p)[i],S=SALAS[area],dif=p.dif;
    const temas=area==='uci'?S.temas:S.temas.filter(t=>rank(t.min)<=rank(dif));
    for(let k=0;k<6;k++){                                 // reintentos deterministas
      const g=makeRng(((p.seed*1000+i)*31+k*7919)>>>0);
      const tema=g.pick(temas).id;
      let c;try{c=S.build(g,{tema,dif,fix:null})}catch(e){console.error(e);continue}
      Object.assign(c,{area,tema,areaName:S.nombre,isDemo:false,uci:area==='uci'});
      c.planObj=planDe(c);
      if(c.recordatorio&&c.planObj)c.pool.push(...preguntasRecordatorio(g,c));
      completarCaso(c,g);
      c.preguntas=armarPreguntas(c.pool,dif,g,true);
      c.ui={step:0,results:[],scores:[],sel:{},t0:{},answered:false,xp:0,pista:{},plan:null};
      c.partida={code:p.code,i,n:p.n};
      return c;
    }
    return null;
  }

  /* ---------- escritura serializada de mi documento ---------- */
  let escribiendo=false,pendiente=false;
  async function escribir(){
    if(!DB||!UID||!yo)return;
    if(escribiendo){pendiente=true;return}
    escribiendo=true;
    try{do{pendiente=false;await DB.doc(`jugadores/${UID}`).set({...yo,ts:Date.now()})}while(pendiente)}
    catch(e){toast('No se pudo guardar tu avance en la partida','');console.error(e)}
    escribiendo=false;
  }
  const totalXp=()=>(yo.xpCasos||[]).reduce((a,b)=>a+(b||0),0);

  /* Llamado por juego.js tras cada respuesta y cada ganancia de XP del caso */
  function sync(){
    if(!juego()||!current||!current.partida||current.partida.code!==P.code)return;
    const c=current,i=c.partida.i,u=c.ui;
    yo.xpCasos=(yo.xpCasos||[]).slice();yo.xpCasos[i]=u.xp;
    yo.xp=totalXp();
    const sc=(u.scores||[]).filter(x=>x!=null);
    if(!c.done){yo.caso=i;yo.paso=sc.length;yo.sc=sc.map(x=>r1(x,2));yo.fase=sc.length<c.preguntas.length?etapaDe(c.preguntas[sc.length]):''}
    yo.hist=Object.assign({},yo.hist||{},{[i]:sc.map((x,k)=>[etapaDe(c.preguntas[k]),r1(x,2)])});
    yo.aciertos=r1((yo.aciertosBase||0)+sc.reduce((a,b)=>a+b,0),2);
    yo.resp=(yo.respBase||0)+sc.length;
    yo.lastActiveAt=Date.now();
    escribir();barra();
  }
  function finCaso(){
    if(!juego()||!current||!current.partida)return;
    const u=current.ui,sc=(u.scores||[]).filter(x=>x!=null);
    yo.aciertosBase=r1((yo.aciertosBase||0)+sc.reduce((a,b)=>a+b,0),2);
    yo.respBase=(yo.respBase||0)+sc.length;
    yo.aciertos=yo.aciertosBase;yo.resp=yo.respBase;
    yo.hist=Object.assign({},yo.hist||{},{[current.partida.i]:sc.map((x,k)=>[etapaDe(current.preguntas[k]),r1(x,2)])});
    yo.hechos=current.partida.i+1;yo.caso=yo.hechos;yo.paso=0;yo.sc=[];yo.fase=yo.hechos>=P.n?'fin':'';yo.leyendo=false;yo.lastActiveAt=Date.now();
    yo.xpCasos=(yo.xpCasos||[]).slice();yo.xpCasos[current.partida.i]=u.xp;yo.xp=totalXp();
    if(yo.hechos>=P.n){yo.fin=true;yo.finTs=Date.now();toast('¡Terminaste los casos de la partida!','xp')}
    escribir();barra();
  }

  /* ---------- jugar ---------- */
  function abrirCaso(){
    if(!juego())return;
    if(P.estado!=='jugando'){toast(P.estado==='lobby'?'El anfitrión aún no inicia la partida':P.estado==='pausada'?'La partida está en pausa':'La partida ya terminó');return}
    if(yo.hechos>=P.n){abrir();return}
    const i=yo.hechos;
    if(current&&current.partida&&current.partida.code===P.code&&current.partida.i===i&&!current.done){cerrar(true);openCase();return}
    const c=casoPartida(P,i);if(!c){toast('No se pudo generar el caso');return}
    // Reanudar si ya habías respondido parte de este caso (recarga de página)
    if(yo.caso===i&&yo.paso>0){
      c.ui.scores=(yo.sc||[]).slice(0,c.preguntas.length);
      c.ui.results=c.ui.scores.map(x=>x>=1);
      c.ui.xp=(yo.xpCasos||[])[i]||0;
      c.ui.step=Math.min(c.ui.scores.length,c.preguntas.length-1);
      if(c.ui.scores.length>=c.preguntas.length)c.ui.answered=true;
    }
    current=c;cTab='exp';cerrar(true);openCase();hud();
  }
  function textoSiguiente(){
    if(!juego())return'Ver partida';
    return yo.hechos>=P.n?'Ver ranking final':`Siguiente caso de la partida (${yo.hechos+1}/${P.n})`;
  }
  function siguiente(){
    if(!juego()||yo.hechos>=P.n||P.estado!=='jugando'){closeCase();abrir();return}
    abrirCaso();
  }

  /* ---------- suscripciones ---------- */
  function suscribir(code){
    if(unsubP)unsubP();if(unsubJ)unsubJ();
    unsubP=DB.doc(`partidas/${code}`).onSnapshot(s=>{
      if(!s.exists){P=null;render();barra();return}
      const antes=P&&P.estado;P={...s.data(),code};
      if(antes&&antes!==P.estado){
        if(P.estado==='jugando')toast(antes==='pausada'?'La partida continúa':`¡Inició la partida «${P.nombre}»!`,'xp');
        if(P.estado==='jugando'&&antes==='pausada'&&current&&current.partida&&!current.done&&current.ui.t0)current.ui.t0[current.ui.step]=Date.now();
        if(P.estado==='terminada'){toast('La partida terminó · mira el ranking final','xp');abrir()}
      }
      pausaOverlay();render();barra();
    },e=>console.error(e));
    unsubJ=DB.collection('jugadores').where('partida','==',code).onSnapshot(async q=>{
      jug=q.docs.map(d=>({id:d.id,...d.data()}));
      const mio=jug.find(j=>j.id===UID);
      if(mio&&yo&&yo.partida===code){yo.xp=Math.max(yo.xp||0,mio.xp||0)}
      try{nombres=await USER.profiles(jug.map(j=>j.id))}catch(e){}
      autoCerrar();render();barra();
    },e=>console.error(e));
  }
  /* El anfitrión cierra la partida cuando todos terminaron */
  function autoCerrar(){
    if(!esHost()||!P||P.estado==='lobby'||P.estado==='terminada'||!jug.length)return;
    if(jug.every(j=>j.fin))terminar(true);
  }
  const ordenar=l=>l.slice().sort((a,b)=>(b.xp||0)-(a.xp||0)||(b.aciertos||0)-(a.aciertos||0)||(b.hechos||0)-(a.hechos||0)||(a.finTs||9e15)-(b.finTs||9e15));

  /* ---------- acciones ---------- */
  async function crear(form){
    const n=+form.n,dif=form.dif,salas=form.salas;
    if(!salas.length){toast('Elige al menos un área');return}
    let code=codigo();
    for(let k=0;k<4;k++){const s=await DB.doc(`partidas/${code}`).get();if(!s.exists)break;code=codigo()}
    const p={host:UID,nombre:(form.nombre||'Partida').slice(0,40),n,salas,dif,seed:(Math.random()*2**31)>>>0,estado:'lobby',creada:Date.now(),inicio:0,fin:0,final:null};
    try{await DB.doc(`partidas/${code}`).set(p)}catch(e){toast('No se pudo crear: '+sinPermiso());return}
    lsSet(code);
    if(form.juega)await unirse(code,true);else{yo=null;suscribir(code)}
    vista='sala';render();
  }
  async function unirse(code,silencio){
    code=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(code.length!==6){toast('El código tiene 6 caracteres');return}
    const s=await DB.doc(`partidas/${code}`).get();
    if(!s.exists){toast('No existe una partida con ese código');return}
    const p=s.data();
    const prev=await DB.doc(`jugadores/${UID}`).get();
    if(prev.exists&&prev.data().partida===code)yo=prev.data();
    else if(p.estado==='terminada'){yo=null}
    else yo={partida:code,xp:0,xpCasos:[],hechos:0,caso:0,paso:0,sc:[],aciertos:0,resp:0,aciertosBase:0,respBase:0,fase:'',hist:{},leyendo:false,lastActiveAt:Date.now(),fin:false,finTs:0,unido:Date.now()};
    lsSet(code);P={...p,code};
    if(yo&&!(prev.exists&&prev.data().partida===code)){
      // Si tenías un caso de otra partida abierto, se descarta
      if(current&&current.partida&&current.partida.code!==code)current=null;
      try{await DB.doc(`jugadores/${UID}`).set({...yo,ts:Date.now()})}catch(e){toast('No se pudo unir: '+sinPermiso());yo=null;return}
    }
    suscribir(code);vista='sala';
    if(!silencio)toast(p.estado==='terminada'?'Esa partida ya terminó · ves su ranking':`Te uniste a «${p.nombre}»`,'xp');
    render();hud();
  }
  async function iniciar(){if(!esHost())return;try{await DB.doc(`partidas/${P.code}`).update({estado:'jugando',inicio:P.inicio||Date.now()})}catch(e){toast('No se pudo iniciar')}}
  async function pausar(){if(!esHost())return;try{await DB.doc(`partidas/${P.code}`).update({estado:P.estado==='pausada'?'jugando':'pausada'})}catch(e){toast('No se pudo cambiar la pausa')}}
  /* Pantalla de pausa para los alumnos (el anfitrión sigue viendo su panel) */
  function pausaOverlay(){const o=$('#pausaOv');if(!o)return;const on=!!(P&&P.estado==='pausada'&&juego()&&!esHost());o.hidden=!on;if(on)keys.clear()}
  /* Actividad: se registra con la interacción real del alumno (no con un reloj);
     a lo más una escritura cada 25 s. Inactivo = más de 60 s sin interacción. */
  let ultimoLatido=0;
  function latido(){if(!juego()||!P||P.estado==='terminada'||yo.fin)return;const t=Date.now();if(t-ultimoLatido<25000)return;ultimoLatido=t;yo.lastActiveAt=t;escribir()}
  function leyendo(on){if(!juego())return;yo.leyendo=!!on;yo.lastActiveAt=Date.now();escribir()}
  async function terminar(auto){
    if(!esHost())return;
    if(!auto&&typeof confirm==='function'&&!confirm('¿Terminar la partida para todos? Se mostrará el ranking final.'))return;
    const final=ordenar(jug).map(j=>({id:j.id,xp:j.xp||0,hechos:j.hechos||0,aciertos:j.aciertos||0,resp:j.resp||0}));
    try{await DB.doc(`partidas/${P.code}`).update({estado:'terminada',fin:Date.now(),final})}catch(e){toast('No se pudo terminar')}
  }
  function salir(){
    if(unsubP)unsubP();if(unsubJ)unsubJ();unsubP=unsubJ=null;
    if(current&&current.partida&&!current.done)current=null;
    P=null;yo=null;jug=[];lsSet(null);vista='inicio';render();hud();
  }

  /* ---------- UI ---------- */
  function barra(){
    const b=$('#partyBar');if(!b)return;
    if(!P){b.hidden=true;return}
    b.hidden=false;
    const est=P.estado==='lobby'?'Sala de espera':P.estado==='jugando'?'En juego':P.estado==='pausada'?'En pausa':'Terminada';
    const pos=ordenar(jug).findIndex(j=>j.id===UID);
    const mio=juego()?`Caso ${Math.min(yo.hechos+1,P.n)}/${P.n} · ${fmt(yo.xp||0)} XP${pos>=0?` · ${pos+1}.º de ${jug.length}`:''}`:`${jug.length} jugador${jug.length===1?'':'es'}`;
    const puede=juego()&&P.estado==='jugando'&&yo.hechos<P.n;
    b.innerHTML=`<span class="pill area">${esc(P.code)}</span><b>${esc(P.nombre)}</b><span class="psub">${est} · ${mio}</span>
      <span class="sp"></span>${puede?`<button class="btn primary" data-pa="jugar">${current&&current.partida&&!current.done?'Continuar caso':'Jugar caso '+(yo.hechos+1)}</button>`:''}<button class="btn" data-pa="ver">Ranking</button>`;
  }
  const filaRank=(j,i,n)=>{
    const nm=(nombres[j.id]&&nombres[j.id].name)||'Compañero';
    const prec=j.resp?Math.round((j.aciertos||0)/j.resp*100):0;/* aciertos = suma de puntajes parciales */
    return`<li class="${j.id===UID?'yo':''} ${i<3?'top'+(i+1):''}"><span class="pos">${i+1}</span><span class="nm" data-id="${esc(j.id)}">${esc(nm)}${j.id===UID?' (tú)':''}</span><b>${fmt(j.xp||0)} XP</b><em>${j.hechos||0}/${n} casos · ${prec} % de aciertos${j.fin?' · terminó':''}</em></li>`;
  };
  function podio(lista,n){
    const t=lista.slice(0,3);if(!t.length)return'';
    const orden=[1,0,2].filter(i=>t[i]);
    return`<div class="podio">${orden.map(i=>{const j=t[i],nm=(nombres[j.id]&&nombres[j.id].name)||'Compañero';
      return`<div class="pd p${i+1}"><span class="med">${i+1}</span><b>${esc(nm)}${j.id===UID?' (tú)':''}</b><em>${fmt(j.xp||0)} XP</em><i></i></div>`}).join('')}</div>`;
  }
  function render(){
    const b=$('#partyBody');if(!b||$('#party').hidden)return;
    if(!DB||!UID){
      b.innerHTML=WEB()?`<p class="note" style="margin:0">Conectando con el servidor de partidas… si no carga, revisa tu conexión a internet.</p>`:`<p class="note" style="margin:0">La partida privada funciona cuando abres el juego desde claude.ai con tu sesión iniciada. Cada alumno necesita cuenta de claude.ai y acceso de <b>Colaborador</b> a la página (Compartir → invitar).</p>`;return}
    if(vista==='sala'&&P){renderSala(b);return}
    renderInicio(b);
  }
  function renderInicio(b){
    const dif=b.dataset.dif||'basico';
    const salas=salasDisp(dif);
    b.innerHTML=`${WEB()?`<section class="card" style="margin-bottom:12px"><label class="field"><span>Tu nombre o apodo · así te verán en el ranking</span><input id="pYo" maxlength="30" autocomplete="nickname" placeholder="Ej. Vic C." value="${esc(b.dataset.yo||USER.nombre()||'')}"></label></section>`:''}<div class="grid2">
      <section class="card"><h3 class="sec">Crear partida</h3>
        <label class="field"><span>Nombre de la partida</span><input id="pNom" maxlength="40" placeholder="Ej. Clínica II · grupo B" value="${esc(b.dataset.nom||'')}"></label>
        <div class="fields" style="margin-top:10px">
          <label class="field"><span>Casos clínicos</span><select id="pN">${NCASOS.map(x=>`<option ${x===+(b.dataset.n||5)?'selected':''}>${x}</option>`).join('')}</select></label>
          <label class="field"><span>Dificultad</span><select id="pDif">${NIVELES.map(x=>`<option value="${x}" ${x===dif?'selected':''}>${NIVEL_N[x]}</option>`).join('')}</select></label>
        </div>
        <h3 class="sec" style="margin-top:12px">Áreas</h3>
        <div class="salasSel">${salas.map(z=>`<label class="tema"><input type="checkbox" value="${z.area}" checked><span><i class="dot" style="background:${z.col}"></i> ${esc(z.name)}</span></label>`).join('')}</div>
        <label class="tema" style="margin-top:8px"><input type="checkbox" id="pJuega" checked><span>Yo también juego (desmárcalo si sólo moderas)</span></label>
        <button class="btn primary" id="pCrear" style="margin-top:12px">Crear y obtener código</button>
      </section>
      <section class="card"><h3 class="sec">Unirme con código</h3>
        <label class="field"><span>Código de 6 caracteres</span><input id="pCod" maxlength="6" autocomplete="off" placeholder="K7Q2MX" style="text-transform:uppercase;letter-spacing:.2em"></label>
        <button class="btn primary" id="pUnir" style="margin-top:12px">Unirme</button>
        ${lsGet()?`<p class="ref">Última partida: <b>${esc(lsGet())}</b> · <button class="btn ghost" id="pVolver">Volver a ella</button></p>`:''}
        <p class="ref">Todos reciben los mismos pacientes y preguntas en el mismo orden. Gana quien acumule más XP: las pistas restan 50 % y el plan SMAE suma 60 XP extra. El XP también cuenta para tu nivel personal.</p>
      </section></div>`;
    $('#pDif').onchange=e=>{b.dataset.dif=e.target.value;b.dataset.nom=$('#pNom').value;b.dataset.n=$('#pN').value;if($('#pYo'))b.dataset.yo=$('#pYo').value;renderInicio(b)};
    $('#pCrear').onclick=async e=>{e.target.disabled=true;
      if(!(await asegurarNombre())){e.target.disabled=false;return}
      await crear({nombre:$('#pNom').value.trim(),n:$('#pN').value,dif:$('#pDif').value,juega:$('#pJuega').checked,salas:[...b.querySelectorAll('.salasSel input:checked')].map(x=>x.value)});
      e.target.disabled=false};
    const unir=async c=>{if(await asegurarNombre())unirse(c)};
    $('#pUnir').onclick=()=>unir($('#pCod').value);
    $('#pCod').onkeydown=e=>{if(e.key==='Enter')unir(e.target.value)};
    const v=$('#pVolver');if(v)v.onclick=()=>unir(lsGet());
  }
  /* ---------- Panel en vivo del profesor ---------- */
  const INACT=60000;
  const activo=j=>j.fin||Date.now()-(j.lastActiveAt||j.ts||0)<INACT;
  function panelProfe(){
    const n=jug.length;if(!n)return'';
    const conect=jug.filter(j=>!j.fin&&activo(j)).length,inact=jug.filter(j=>!activo(j)).length;
    const xpProm=Math.round(jug.reduce((s,j)=>s+(j.xp||0),0)/n);
    const ac=jug.reduce((s,j)=>s+(j.aciertos||0),0),rs=jug.reduce((s,j)=>s+(j.resp||0),0);
    const prec=rs?Math.round(ac/rs*100):0;
    // Puntos críticos: % de error promedio por etapa del PAN (un 89 % de puntaje cuenta como 11 % de error)
    const porE={};jug.forEach(j=>Object.values(j.hist||{}).forEach(arr=>arr.forEach(([e,sc])=>{const t=porE[e]=porE[e]||{n:0,err:0};t.n++;t.err+=1-sc})));
    const crit=ETAPAS.filter(([k])=>porE[k]).map(([k,nm])=>{const p=Math.round(porE[k].err/porE[k].n*100);return`<div class="barra"><span>${k} · ${nm}</span><div class="bar"><i class="${p>=40?'bad':p>=20?'mid':'ok'}" style="width:${Math.max(3,p)}%"></i></div><b>${p} %</b><em>${porE[k].n} respuesta${porE[k].n===1?'':'s'}</em></div>`}).join('');
    const filas=ordenar(jug).map((j,i)=>{
      const nm=esc((nombres[j.id]&&nombres[j.id].name)||'Alumno');
      const h=(j.hist||{})[j.fin?j.hechos-1:j.caso]||[];
      const chips=h.map(([e,sc])=>`<span class="chip-e ${sc>=1?'ok':sc>0?'mid':'bad'}" title="${e}: ${Math.round(sc*100)} %">${e}</span>`).join('')+(!j.fin&&j.fase&&j.fase!=='fin'?`<span class="chip-e cur" title="En curso">${j.fase}</span>`:'');
      const pr=j.resp?Math.round((j.aciertos||0)/j.resp*100):0;
      const est=j.fin?'<span class="pill">Terminó</span>':!activo(j)?'<span class="pill sev">Inactivo</span>':j.leyendo?'<span class="pill area">Leyendo retro</span>':'';
      return`<tr><td class="v">${i+1}</td><td>${nm}${j.id===UID?' (tú)':''} ${est}</td><td class="v">${Math.min((j.hechos||0)+(j.fin?0:1),P.n)}/${P.n}</td><td><div class="chips-e">${chips||'<span class="ref">—</span>'}</div></td><td class="v">${fmt(j.xp||0)}</td><td class="v">${pr} %</td></tr>`}).join('');
    return`<section class="profe"><h3 class="sec">Panel del profesor · en vivo</h3>
      <div class="kpis"><div><span>Conectados</span><b>${conect}/${n}</b></div><div><span>XP promedio</span><b>${fmt(xpProm)}</b></div><div><span>Precisión del grupo</span><b>${prec} %</b></div><div><span>Inactivos &gt;1 min</span><b class="${inact?'warn':''}">${inact}</b></div></div>
      <div class="tblwrap"><table class="labs profeT"><thead><tr><th>#</th><th>Alumno</th><th>Caso</th><th>Fase del PAN (caso actual)</th><th>XP</th><th>Precisión</th></tr></thead><tbody>${filas}</tbody></table></div>
      <p class="ref">Chips: verde = acertó · ámbar = parcial · rojo = falló · contorno = fase en curso.</p>
      ${crit?`<h3 class="sec" style="margin-top:12px">Puntos críticos del grupo</h3>${crit}<p class="ref">% de error promedio por etapa · ámbar ≥20 %, rojo ≥40 %: buen momento para detener la clase y explicar.</p>`:''}</section>`;
  }
  function renderSala(b){
    const lista=ordenar(P.estado==='terminada'&&P.final?P.final:jug);
    const conf=`${P.n} casos · ${NIVEL_N[P.dif]} · ${P.salas.map(nombreSala).join(', ')}`;
    let acc='';
    if(P.estado==='lobby')acc=esHost()?`<button class="btn primary" id="pIni" ${jug.length?'':'disabled'}>Iniciar partida (${jug.length} jugador${jug.length===1?'':'es'})</button>`:`<p class="note" style="margin:0">Esperando a que el anfitrión inicie la partida…</p>`;
    else if(P.estado==='jugando'||P.estado==='pausada'){
      if(P.estado==='pausada'&&!esHost())acc='<p class="note" style="margin:0">⏸ El profesor pausó la partida.</p>';
      else if(juego())acc=yo.hechos<P.n?`<button class="btn primary" id="pJugar">${current&&current.partida&&!current.done?'Continuar caso':`Jugar caso ${yo.hechos+1} de ${P.n}`}</button>`:`<p class="note" style="margin:0">Terminaste tus ${P.n} casos. Espera a que terminen los demás o a que el anfitrión cierre la partida.</p>`;
      if(esHost())acc+=` <button class="btn" id="pPausa">${P.estado==='pausada'?'▶ Reanudar':'⏸ Pausar'}</button> <button class="btn danger" id="pFin">Terminar partida</button>`;
    }
    b.innerHTML=`<section><div class="codigo"><span>Código</span><b>${esc(P.code)}</b><button class="btn ghost" id="pCopiar">Copiar</button></div>
        <p class="psub" style="margin:6px 0 0">${esc(P.nombre)} · ${esc(conf)}${esHost()?' · eres el anfitrión':''}</p></section>
      ${P.estado==='terminada'?`<section><h3 class="sec">Ranking final</h3>${podio(lista,P.n)}</section>`:''}
      <div class="rowbtn">${acc}</div>
      ${esHost()&&P.estado!=='lobby'?panelProfe():''}
      <section><h3 class="sec">${P.estado==='terminada'?'Posiciones':P.estado==='lobby'?'Jugadores en la sala':'Ranking en vivo'}</h3>
        ${lista.length?`<ol class="rank">${lista.map((j,i)=>filaRank(j,i,P.n)).join('')}</ol>`:'<p class="ref">Aún no hay jugadores. Comparte el código.</p>'}</section>
      <div class="rowbtn"><button class="btn ghost" id="pSalir">${P.estado==='terminada'?'Cerrar partida':'Salir de la partida'}</button></div>`;
    const on=(id,f)=>{const el=$('#'+id);if(el)el.onclick=f};
    on('pIni',iniciar);on('pFin',()=>terminar(false));on('pJugar',abrirCaso);on('pPausa',pausar);
    on('pCopiar',()=>{try{navigator.clipboard.writeText(P.code);toast('Código copiado')}catch(e){}});
    on('pSalir',()=>{if(P.estado!=='terminada'&&juego()&&!confirm('Si sales, tu avance queda guardado y puedes volver con el mismo código. ¿Salir?'))return;salir()});
  }
  function abrir(){$('#party').hidden=false;if(P)vista='sala';render();syncPause()}
  function cerrar(silencio){$('#party').hidden=true;syncPause();if(!silencio)onZone(lastZone)}

  /* ---------- arranque (cuando la nube está lista) ---------- */
  let iniciado=false;
  async function init(){
    const code=lsGet();if(iniciado||!code||!DB||!UID)return;iniciado=true;
    try{const s=await DB.doc(`partidas/${code}`).get();if(!s.exists){lsSet(null);return}
      const prev=await DB.doc(`jugadores/${UID}`).get();
      P={...s.data(),code};yo=prev.exists&&prev.data().partida===code?prev.data():null;
      if(!yo&&P.host!==UID&&P.estado!=='terminada'){P=null;return}
      suscribir(code);vista='sala';barra();
    }catch(e){console.error(e)}
  }

  setInterval(()=>{if(esHost()&&P&&P.estado!=='lobby'&&!$('#party').hidden)render()},15000);
  ['pointerdown','keydown','input'].forEach(ev=>addEventListener(ev,latido,{passive:true,capture:true}));
  // Si la nube ya estaba lista antes de cargar este archivo (modo página pública), arrancar ya
  setTimeout(()=>{if(DB&&UID)init()},0);
  $('#btnParty').addEventListener('click',abrir);
  $('#partyClose').addEventListener('click',()=>cerrar());
  $('#partyBar').addEventListener('click',e=>{const b=e.target.closest('[data-pa]');if(!b)return;if(b.dataset.pa==='jugar')abrirCaso();else abrir()});
  return{init,sync,finCaso,leyendo,siguiente,textoSiguiente,barra,abrir,cerrar,_caso:casoPartida,_seq:secuencia,
    /* sólo para pruebas */ _crear:crear,_unirse:unirse,_iniciar:iniciar,_estado:()=>({P,yo,jug})};
})();
