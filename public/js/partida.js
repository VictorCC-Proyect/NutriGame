"use strict";
/* =====================================================================
   partida.js — Clase: partidas en vivo y tareas con fecha límite.
   · El profesor crea una partida (todos a la vez) o una tarea (cada quien
     a su hora). Sus alumnos la ven solos en “Clase”, sin otro código.
   · Todos reciben EXACTAMENTE los mismos casos y preguntas (semilla +
     índice del caso).
   · Panel en vivo, historial, calificaciones 0–10 y descarga para Excel.
   Calificación = promedio de los casos; lo que no se contesta vale 0.
   Requiere: core.js, salas, mapa.js (ZONES), juego.js y cuenta.js
   ===================================================================== */
const Partida=(()=>{
  const NCASOS=[1,2,3,5,8,10,12,15,20];
  let P=null,yo=null,res=[],faltan=[],host=false,acts=null,vista='inicio',tipoN='partida',reloj=null,desfase=0,abierto=null;
  const esc=t=>Cuenta.esc(t),api=(r,b)=>Cuenta.api(r,b);
  const ahora=()=>Date.now()+desfase;
  const juego=()=>!!(yo&&P);
  const tarea=()=>P&&P.tipo==='tarea';
  const nombreSala=a=>(ZONES.find(z=>z.area===a)||{}).name||a;
  const salasDisp=dif=>ZONES.filter(z=>z.area&&SALAS[z.area]&&(z.area==='uci'?dif==='avanzado':SALAS[z.area].temas.some(t=>rank(t.min)<=rank(dif))));
  const cuando=t=>new Date(t).toLocaleString('es-MX',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
  const cal=x=>(Math.round((x||0)*10)/10).toFixed(1);
  const calC=x=>x>=8?'ok':x>=6?'mid':'bad';

  /* Orden de las salas: cada “vuelta” recorre todas las áreas elegidas */
  function secuencia(p){const g=makeRng((p.seed^0x5bd1e995)>>>0),seq=[];while(seq.length<p.n)seq.push(...g.shuffle(p.salas));return seq.slice(0,p.n)}
  /* Caso i: idéntico para todos */
  function casoPartida(p,i){
    const area=secuencia(p)[i],S=SALAS[area],dif=p.dif;if(!S)return null;
    const temas=area==='uci'?S.temas:S.temas.filter(t=>rank(t.min)<=rank(dif));
    for(let k=0;k<6;k++){
      const g=makeRng(((p.seed*1000+i)*31+k*7919)>>>0),tema=g.pick(temas).id;
      let c;try{c=S.build(g,{tema,dif,fix:null})}catch(e){console.error(e);continue}
      Object.assign(c,{area,tema,areaName:S.nombre,isDemo:false,uci:area==='uci'});
      c.planObj=planDe(c);
      if(c.recordatorio&&c.planObj)c.pool.push(...preguntasRecordatorio(g,c));
      completarCaso(c,g);
      c.preguntas=armarPreguntas(c.pool,dif,g,true);
      c.ui={step:0,results:[],scores:[],sel:{},t0:{},answered:false,xp:0,pista:{},plan:null};
      c.partida={code:p.id,i,n:p.n,t:p.tipo==='tarea'?'Tarea':'Partida'};
      return c;
    }
    return null;
  }

  /* ---------- guardar mi avance: agrupa envíos y reintenta sin señal ---------- */
  const LSK=()=>`gn-av:${Cuenta.yo().uid}:${P.id}`;
  let tE=null,enviando=false,otra=false;
  function escribir(ms=1200){if(!juego())return;try{localStorage.setItem(LSK(),JSON.stringify(yo))}catch(e){}clearTimeout(tE);tE=setTimeout(enviar,ms)}
  async function enviar(){
    if(!juego())return;if(enviando){otra=true;return}enviando=true;const id=P.id,mio=yo;
    try{const r=await api(`actividad/${id}/avance`,mio);mio.cal=r.cal;if(mio.fin&&P&&P.id===id){const k=LSK();try{localStorage.removeItem(k)}catch(e){}render()}}
    catch(e){if(e.red){tE=setTimeout(enviar,8000)}else toast(e.message)}
    enviando=false;if(otra){otra=false;enviar()}
  }
  addEventListener('online',()=>enviar());
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(tE&&juego()&&!yo.fin){clearTimeout(tE);enviar()}}else latir(0)});

  const totalXp=()=>(yo.xpCasos||[]).reduce((a,b)=>a+(b||0),0);
  const detalle=(c,sc)=>sc.map((x,k)=>[etapaDe(c.preguntas[k]),r1(x,2),c.preguntas[k].etiqueta]);
  /* Llamado por juego.js tras cada respuesta y cada ganancia de XP del caso */
  function sync(){
    if(!juego()||!current||!current.partida||current.partida.code!==P.id)return;
    const c=current,i=c.partida.i,u=c.ui,sc=(u.scores||[]).filter(x=>x!=null);
    yo.xpCasos=Array.from({length:Math.max(i+1,(yo.xpCasos||[]).length)},(_,k)=>(yo.xpCasos||[])[k]||0);yo.xpCasos[i]=u.xp;yo.xp=totalXp();
    if(!c.done){yo.caso=i;yo.paso=sc.length;yo.sc=sc.map(x=>r1(x,2));yo.fase=sc.length<c.preguntas.length?etapaDe(c.preguntas[sc.length]):'';
      yo.aciertos=r1((yo.aciertosBase||0)+sc.reduce((a,b)=>a+b,0),2);yo.resp=(yo.respBase||0)+sc.length}
    yo.hist={...yo.hist,[i]:detalle(c,sc)};yo.np={...yo.np,[i]:c.preguntas.length};
    escribir();barra();
  }
  function finCaso(){
    if(!juego()||!current||!current.partida||current.partida.code!==P.id)return;
    const c=current,i=c.partida.i,u=c.ui,sc=(u.scores||[]).filter(x=>x!=null);
    yo.aciertosBase=r1((yo.aciertosBase||0)+sc.reduce((a,b)=>a+b,0),2);yo.respBase=(yo.respBase||0)+sc.length;yo.aciertos=yo.aciertosBase;yo.resp=yo.respBase;
    yo.hist={...yo.hist,[i]:detalle(c,sc)};yo.np={...yo.np,[i]:c.preguntas.length};
    yo.hechos=i+1;yo.caso=yo.hechos;yo.paso=0;yo.sc=[];yo.fase='';yo.leyendo=false;
    yo.xpCasos=(yo.xpCasos||[]).slice();yo.xpCasos[i]=u.xp;yo.xp=totalXp();
    if(yo.hechos>=P.n){yo.fin=true;toast(tarea()?'¡Terminaste la tarea!':'¡Terminaste los casos de la partida!','xp')}
    escribir(300);barra();
  }

  /* ---------- jugar ---------- */
  const puedeJugar=()=>juego()&&yo.hechos<P.n&&P.estado==='jugando'&&(!tarea()||P.limite>ahora());
  function abrirCaso(){
    if(!juego())return;
    if(!puedeJugar()){if(yo.hechos<P.n)toast(P.estado==='lobby'?'Tu profesor aún no inicia la partida':P.estado==='pausada'?'La partida está en pausa':tarea()?'La tarea ya cerró':'La partida ya terminó');abrir();return}
    const i=yo.hechos;
    if(current&&current.partida&&current.partida.code===P.id&&current.partida.i===i&&!current.done){cerrar(true);openCase();return}
    const c=casoPartida(P,i);if(!c){toast('No se pudo abrir el caso. Recarga la página.');return}
    if(yo.caso===i&&yo.paso>0){                          // reanudar tras recargar
      c.ui.scores=(yo.sc||[]).slice(0,c.preguntas.length);c.ui.results=c.ui.scores.map(x=>x>=1);c.ui.xp=(yo.xpCasos||[])[i]||0;
      if(c.ui.scores.length>=c.preguntas.length){current=c;c.ui.step=c.preguntas.length-1;cTab='eval';cerrar(true);finishCase();openCase();return}
      c.ui.step=c.ui.scores.length;
    }
    current=c;cTab='exp';cerrar(true);openCase();hud();
  }
  function textoSiguiente(){if(!juego())return'Ver clase';return yo.hechos>=P.n?(tarea()?'Ver mi calificación':'Ver ranking'):`Siguiente caso (${yo.hechos+1}/${P.n})`}
  function siguiente(){if(!puedeJugar()){closeCase();abrir();return}abrirCaso()}

  /* ---------- traer datos; el ritmo depende de quién mira y qué pasa ---------- */
  let leyendoRed=false;
  async function traer(){
    if(!P||leyendoRed)return;leyendoRed=true;const id=P.id;
    try{const d=await api(`actividad/${id}`);if(!P||P.id!==id)return;
      desfase=d.ahora-Date.now();const antes=P.estado;P=d.a;host=d.host;res=d.res;faltan=d.faltan||[];
      if(antes!==P.estado&&!tarea()){
        if(P.estado==='jugando')toast(antes==='pausada'?'La partida continúa':`¡Inició «${P.nombre}»!`,'xp');
        if(P.estado==='jugando'&&antes==='pausada'&&current&&current.partida&&!current.done)current.ui.t0[current.ui.step]=Date.now();
        if(P.estado==='terminada'){if(juego())await enviar();toast('La partida terminó','xp');abrir()}
      }
      if(host&&!tarea()&&P.estado==='jugando'&&res.length&&!faltan.length&&res.every(r=>r.fin))await cambiar('terminada',true);
      pausaOverlay();render();barra();
    }catch(e){if(!e.red){toast(e.message);salir()}}finally{leyendoRed=false}
  }
  function ritmo(){
    if(document.hidden)return 0;
    if(P&&!tarea()&&P.estado!=='terminada')return host?5000:P.estado==='jugando'?15000:4000;
    if(!P&&vista==='inicio'&&!$('#party').hidden&&Cuenta.grupos().length)return 10000;
    return 0;
  }
  function latir(ms){clearTimeout(reloj);const r=ms===0?1:ritmo();if(!r)return;reloj=setTimeout(async()=>{if(P){if(ritmo()||ms===0)await traer()}else if(ritmo())await listar(true);latir()},r)}
  async function listar(){if(!Cuenta.yo())return;try{acts=(await api('actividades')).lista}catch(e){acts=acts||[];if(!e.red)toast(e.message)}if(!P)render();barra()}

  async function ver(id){
    const x=(acts||[]).find(a=>a.id===id);
    if(x&&!x.mia){
      let r=null;const fuera=x.estado==='terminada';
      if(!fuera||x.yo)r=(await api(`actividad/${id}/entrar`,{})).r;
      P=x;host=false;yo=r;
      if(r){if(current&&current.partida&&current.partida.code!==id)current=null;
        try{const l=JSON.parse(localStorage.getItem(LSK())||'null');if(l&&((l.hechos||0)>(r.hechos||0)||(l.resp||0)>(r.resp||0))){yo={...r,...l};if(!fuera)escribir(50)}}catch(e){}
        if(!fuera)try{localStorage.setItem('gn-act',id)}catch(e){}}
    }else{P=x||{id};host=true;yo=null}
    res=[];vista='act';abierto=null;await traer();latir();
  }
  async function cambiar(estado,auto){
    if(estado==='terminada'&&!auto&&!confirm(tarea()?'¿Cerrar la tarea ahora? Ya nadie podrá contestar.':'¿Terminar la partida para todos?'))return;
    await api(`actividad/${P.id}/estado`,{estado});P.estado=estado;if(!auto)await traer();latir();
  }
  function salir(){if(juego()&&tE){clearTimeout(tE);enviar()}if(current&&current.partida&&!current.done)current=null;P=null;yo=null;res=[];host=false;vista='inicio';try{localStorage.removeItem('gn-act')}catch(e){}pausaOverlay();render();hud();listar();latir()}
  function pausaOverlay(){const o=$('#pausaOv'),v=!!(P&&!tarea()&&P.estado==='pausada'&&juego());o.hidden=!v;if(v)keys.clear()}
  let ult=0;
  function latido(){if(!juego()||tarea()||P.estado!=='jugando'||yo.fin)return;const t=Date.now();if(t-ult<60000)return;ult=t;escribir()}
  function leyendo(v){if(!juego())return;yo.leyendo=!!v;if(!tarea())escribir()}

  /* ---------- barra superior ---------- */
  function barra(){
    const b=$('#partyBar');if(!b)return;
    const n=(acts||[]).filter(a=>!a.mia&&a.estado!=='terminada'&&!(a.yo&&a.yo.fin)).length;
    $('#btnParty').innerHTML=`Clase${n&&!P?` <i class="globo">${n}</i>`:''}`;
    if(!P||!P.nombre||(P.estado==='terminada'&&!juego())){b.hidden=true;return}
    b.hidden=false;const est={lobby:'Sala de espera',jugando:tarea()?`Cierra ${cuando(P.limite)}`:'En juego',pausada:'En pausa',terminada:'Terminada'}[P.estado];
    b.innerHTML=`<span class="pill area">${tarea()?'Tarea':'En vivo'}</span><b>${esc(P.nombre)}</b><span class="psub">${est} · ${juego()?`Caso ${Math.min(yo.hechos+1,P.n)}/${P.n}`:`${res.length} alumno${res.length===1?'':'s'}`}</span><span class="sp"></span>${puedeJugar()?`<button class="btn primary" data-pa="jugar">${current&&current.partida&&!current.done?'Continuar caso':'Jugar caso '+(yo.hechos+1)}</button>`:''}<button class="btn" data-pa="ver">Ver</button>`;
  }

  /* ---------- pantallas ---------- */
  const on=(id,f)=>{const el=$('#'+id);if(el)el.onclick=async()=>{if(el.disabled)return;el.disabled=true;try{await f()}catch(e){toast(e.message)}finally{el.disabled=false}}};
  function render(){
    const b=$('#partyBody');if(!b||$('#party').hidden)return;
    if(!Cuenta.yo()){b.innerHTML='<p class="note" style="margin:0">Aquí están las partidas en vivo y las tareas de tu clase. Entra con Google y activa el código que te dio tu profesor.</p><div><button class="btn primary" id="pIr">Entrar a mi cuenta</button></div>';on('pIr',()=>{cerrar(true);Cuenta.abrir()});return}
    if(!Cuenta.esProfe()&&!Cuenta.grupos().length){b.innerHTML='<p class="note" style="margin:0">Todavía no estás en ningún grupo. Pide a tu profesor su código y actívalo en “Mi cuenta”. ¿Eres profesor? Con tu plan puedes invitar a 25 alumnos.</p><div><button class="btn primary" id="pIr">Ir a mi cuenta</button></div>';on('pIr',()=>{cerrar(true);Cuenta.abrir()});return}
    if(vista==='nueva'){if(!$('#nNom'))renderNueva(b);return}
    if(vista==='act'&&P){renderAct(b);return}
    renderInicio(b);
  }
  function tarjeta(a){
    const t=a.tipo==='tarea',fin=a.estado==='terminada';
    const sub=`${a.n} caso${a.n===1?'':'s'} · ${NIVEL_N[a.dif]}${t?` · ${fin?'cerró':'cierra'} ${cuando(fin&&a.fin&&a.fin<a.limite?a.fin:a.limite)}`:fin?` · ${cuando(a.fin||a.creada)}`:''}`;
    const der=a.mia?`${a.hechos} alumno${a.hechos===1?'':'s'}`:a.yo?(a.yo.fin||fin?`<b class="cal ${calC(a.yo.cal)}">${cal(a.yo.cal)}</b>`:`${a.yo.hechos}/${a.n}`):fin?'Sin entregar':'Nueva';
    return`<button class="acto" data-v="${a.id}"><span class="pill ${fin?'':'area'}">${t?'Tarea':fin?'Partida':'En vivo'}</span><span class="an"><b>${esc(a.nombre)}</b><em>${sub}</em></span><span class="ad">${der}</span></button>`}
  function renderInicio(b){
    const prof=Cuenta.esProfe();
    if(!acts){b.innerHTML='<p class="note" style="margin:0">Cargando tu clase…</p>';return}
    const ab=acts.filter(a=>a.estado!=='terminada'&&!(a.yo&&a.yo.fin)),hi=acts.filter(a=>!ab.includes(a));
    b.innerHTML=`${prof?`<div class="rowbtn"><button class="btn primary" id="nP">Partida en vivo</button><button class="btn primary" id="nT">Dejar tarea</button></div>`:''}
      <section><h3 class="sec">${prof?'Abiertas':'Por hacer'}</h3>${ab.length?ab.map(tarjeta).join(''):`<p class="ref">${prof?'Nada abierto. Crea una partida para jugar en clase o deja una tarea para la casa.':'No tienes pendientes. Cuando tu profesor abra algo, aparecerá aquí.'}</p>`}</section>
      <section><h3 class="sec">${prof?'Historial':'Terminadas'}</h3>${hi.length?hi.map(tarjeta).join(''):'<p class="ref">Aquí quedará guardado cada resultado.</p>'}
      ${prof&&acts.some(a=>a.mia)?'<button class="btn" id="nCsv" style="margin-top:10px">Descargar calificaciones del grupo (Excel)</button>':''}</section>`;
    on('nP',()=>{vista='nueva';tipoN='partida';render()});on('nT',()=>{vista='nueva';tipoN='tarea';render()});on('nCsv',csvGrupo);
    b.querySelectorAll('[data-v]').forEach(x=>x.onclick=async()=>{x.disabled=true;try{await ver(x.dataset.v)}catch(e){toast(e.message);listar()}x.disabled=false});
  }
  const local=t=>{const d=new Date(t);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
  function renderNueva(b,dif='basico',v={}){
    const t=tipoN==='tarea',lim=new Date(Date.now()+7*864e5);lim.setHours(23,59,0,0);
    b.innerHTML=`<section class="card"><h3 class="sec">${t?'Nueva tarea':'Nueva partida en vivo'}</h3><p class="ref" style="margin:0 0 10px">${t?'Cada alumno la resuelve a su hora, antes de la fecha límite. Un solo intento; si se salen, continúan donde iban.':'Todos juegan al mismo tiempo y tú ves el avance en vivo.'}</p>
      <label class="field"><span>Nombre</span><input id="nNom" maxlength="50" placeholder="${t?'Ej. Tarea 3 · Nefrología':'Ej. Repaso parcial 2'}" value="${esc(v.nom||'')}"></label>
      <div class="fields" style="margin-top:10px"><label class="field"><span>Casos clínicos</span><select id="nN">${NCASOS.map(x=>`<option ${x===+(v.n||3)?'selected':''}>${x}</option>`).join('')}</select></label>
      <label class="field"><span>Dificultad</span><select id="nDif">${NIVELES.map(x=>`<option value="${x}" ${x===dif?'selected':''}>${NIVEL_N[x]}</option>`).join('')}</select></label></div>
      ${t?`<label class="field" style="margin-top:10px"><span>Fecha límite</span><input id="nLim" type="datetime-local" min="${local(Date.now()+6e5)}" value="${v.lim||local(lim)}"></label>`:''}
      <h3 class="sec" style="margin-top:14px">Áreas</h3><div class="rowbtn" style="margin-bottom:6px"><button class="btn ghost" id="nTod">Todas</button><button class="btn ghost" id="nNin">Ninguna</button></div>
      <div class="salasSel">${salasDisp(dif).map(z=>`<label class="tema"><input type="checkbox" value="${z.area}" ${!v.salas||v.salas.includes(z.area)?'checked':''}><span><i class="dot" style="background:${z.col}"></i> ${esc(z.name)}</span></label>`).join('')}</div>
      <p class="ref">Calcula unos 5 a 8 minutos por caso.</p>
      <div class="rowbtn" style="margin-top:12px"><button class="btn primary" id="nOk">${t?'Dejar tarea':'Abrir sala'}</button><button class="btn ghost" id="nNo">Cancelar</button></div></section>`;
    const sel=()=>[...b.querySelectorAll('.salasSel input:checked')].map(x=>x.value),pon=x=>b.querySelectorAll('.salasSel input').forEach(i=>i.checked=x);
    $('#nDif').onchange=e=>renderNueva(b,e.target.value,{nom:$('#nNom').value,n:$('#nN').value,lim:t&&$('#nLim').value});
    on('nTod',()=>pon(true));on('nNin',()=>pon(false));on('nNo',()=>{vista='inicio';render()});
    on('nOk',async()=>{const d={tipo:tipoN,nombre:$('#nNom').value,n:+$('#nN').value,dif:$('#nDif').value,salas:sel()};if(t)d.limite=new Date($('#nLim').value).getTime();
      const r=await api('actividades',d);b.innerHTML='';await listar();await ver(r.id);if(t)toast('Tarea lista. Tus alumnos ya la ven en “Clase”.','xp')});
  }

  const prec=j=>j.resp?Math.round((j.aciertos||0)/j.resp*100):0;
  const ordenar=l=>l.slice().sort((a,b)=>(b.xp||0)-(a.xp||0)||(b.aciertos||0)-(a.aciertos||0)||(a.finTs||9e15)-(b.finTs||9e15));
  const INACT=120000,activo=j=>j.fin||ahora()-(j.lastActiveAt||0)<INACT;
  function critico(){
    const porE={};res.forEach(j=>Object.values(j.hist||{}).forEach(a=>a.forEach(([e,sc])=>{const t=porE[e]=porE[e]||{n:0,err:0};t.n++;t.err+=1-sc})));
    const h=ETAPAS.filter(([k])=>porE[k]).map(([k,nm])=>{const p=Math.round(porE[k].err/porE[k].n*100);return`<div class="barra"><span>${k} · ${nm}</span><div class="bar"><i class="${p>=40?'bad':p>=20?'mid':'ok'}" style="width:${Math.max(3,p)}%"></i></div><b>${p} %</b><em>${porE[k].n} respuesta${porE[k].n===1?'':'s'}</em></div>`}).join('');
    return h?`<section><h3 class="sec">Dónde falla el grupo</h3>${h}<p class="ref">% de error promedio por etapa · ámbar ≥20 %, rojo ≥40 %: buen momento para detenerte y explicar.</p></section>`:'';
  }
  function panelVivo(){
    if(!res.length)return'';const n=res.length,ac=res.reduce((s,j)=>s+(j.aciertos||0),0),rs=res.reduce((s,j)=>s+(j.resp||0),0),ina=res.filter(j=>!activo(j)).length;
    return`<section class="profe"><h3 class="sec">Panel del profesor · en vivo</h3><div class="kpis"><div><span>Jugando</span><b>${res.filter(j=>!j.fin&&activo(j)).length}/${n}</b></div><div><span>Terminaron</span><b>${res.filter(j=>j.fin).length}</b></div><div><span>Precisión</span><b>${rs?Math.round(ac/rs*100):0} %</b></div><div><span>Inactivos &gt;2 min</span><b class="${ina?'warn':''}">${ina}</b></div></div>
      <div class="tblwrap"><table class="labs profeT"><thead><tr><th>#</th><th>Alumno</th><th>Caso</th><th>Fase</th><th>XP</th><th>Precisión</th></tr></thead><tbody>${ordenar(res).map((j,i)=>{const h=(j.hist||{})[j.fin?P.n-1:j.caso]||[];
        return`<tr><td class="v">${i+1}</td><td>${esc(j.nombre)} ${j.fin?'<span class="pill">Terminó</span>':!activo(j)?'<span class="pill sev">Inactivo</span>':j.leyendo?'<span class="pill area">Leyendo retro</span>':''}</td><td class="v">${Math.min((j.hechos||0)+(j.fin?0:1),P.n)}/${P.n}</td><td><div class="chips-e">${h.map(x=>chip(x)).join('')}${!j.fin&&j.fase?`<span class="chip-e cur" title="En curso">${esc(j.fase)}</span>`:''}</div></td><td class="v">${fmt(j.xp||0)}</td><td class="v">${prec(j)} %</td></tr>`}).join('')}</tbody></table></div>
      <p class="ref">Verde = acertó · ámbar = parcial · rojo = falló · contorno = fase en curso.</p></section>${critico()}`;
  }
  const chip=([e,sc,et])=>`<span class="chip-e ${sc>=1?'ok':sc>0?'mid':'bad'}" title="${esc(et||e)}: ${Math.round(sc*100)} %">${esc(e)}</span>`;
  function casosDe(j){const seq=secuencia(P);return seq.map((a,i)=>{const h=(j.hist||{})[i];return`<div class="caso"><b>Caso ${i+1} · ${esc(nombreSala(a))}</b>${h&&h.length?h.map(([e,sc,et])=>`<div class="cq"><span>${esc(e)} · ${esc(et||'')}</span><b class="${sc>=1?'ok':sc>0?'mid':'bad'}">${Math.round(sc*100)} %</b></div>`).join('')+(h.length<(j.np||{})[i]?`<p class="ref">Faltaron ${(j.np||{})[i]-h.length} preguntas (valen 0).</p>`:''):'<p class="ref">Sin contestar (vale 0).</p>'}</div>`}).join('')}
  function tablaCal(){
    const l=res.slice().sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')),pr=l.length?l.reduce((s,j)=>s+(j.cal||0),0)/l.length:0;
    return`<section><h3 class="sec">Calificaciones</h3><div class="kpis"><div><span>Entraron</span><b>${l.length}/${l.length+faltan.length}</b></div><div><span>Terminaron</span><b>${l.filter(j=>j.fin).length}</b></div><div><span>Promedio</span><b>${cal(pr)}</b></div></div>
      ${l.map(j=>`<details class="err" data-u="${esc(j.uid)}" ${abierto===j.uid?'open':''}><summary><b class="cal ${calC(j.cal)}">${cal(j.cal)}</b> <b>${esc(j.nombre)}</b> <span class="psub">${j.fin?'Terminó':`${j.hechos}/${P.n} casos`} · ${esc(j.email||'')}</span></summary>${casosDe(j)}</details>`).join('')||'<p class="ref">Nadie ha entrado todavía.</p>'}
      ${faltan.length?`<p class="ref" style="margin-top:8px"><b>No han entrado:</b> ${faltan.map(f=>esc(f.nombre)).join(', ')}.</p>`:''}
      <button class="btn primary" id="pCsv" style="margin-top:10px">Descargar calificaciones (Excel)</button><p class="ref">Calificación de 0 a 10: promedio de los casos. Lo que no se contesta vale 0.</p></section>`;
  }
  function renderAct(b){
    if(!P.nombre){b.innerHTML='<p class="note" style="margin:0">Cargando…</p>';return}
    const t=tarea(),fin=P.estado==='terminada',arriba=b.scrollTop;
    const cab=`<section><button class="btn ghost" id="pVolver">← Clase</button><h3 class="ptitle" style="margin:8px 0 2px">${esc(P.nombre)}</h3><p class="psub" style="margin:0">${t?'Tarea':'Partida en vivo'} · ${P.n} caso${P.n===1?'':'s'} · ${NIVEL_N[P.dif]} · ${P.salas.length>=8?'Todas las áreas':P.salas.map(a=>esc(nombreSala(a))).join(', ')}${t?`<br>${fin?'Cerrada':'Cierra'} · ${cuando(P.limite)}`:''}</p></section>`;
    let c='';
    if(host){
      const acc=[];
      if(!t&&P.estado==='lobby')acc.push(`<button class="btn primary" id="pIni" ${res.length?'':'disabled'}>Iniciar (${res.length} alumno${res.length===1?'':'s'})</button>`,'<button class="btn ghost" id="pFin">Cancelar partida</button>');
      if(!t&&(P.estado==='jugando'||P.estado==='pausada'))acc.push(`<button class="btn" id="pPausa">${P.estado==='pausada'?'▶ Reanudar':'⏸ Pausar'}</button>`,'<button class="btn danger" id="pFin">Terminar partida</button>');
      if(t)acc.push('<button class="btn" id="pAct">Actualizar</button>',`<button class="btn" id="pLim">${fin?'Reabrir con nueva fecha':'Cambiar fecha'}</button>`,fin?'':'<button class="btn ghost" id="pFin">Cerrar ahora</button>');
      if(fin)acc.push('<button class="btn ghost" id="pDel">Borrar</button>');
      c=`<div class="rowbtn">${acc.join('')}</div><div id="pBox"></div>`;
      if(!t&&P.estado==='lobby')c+=`<section><h3 class="sec">En la sala · ${res.length}</h3>${res.length?`<p style="margin:0">${res.map(r=>esc(r.nombre)).join(' · ')}</p>`:'<p class="ref">Pide a tus alumnos que abran “Clase” y toquen esta partida.</p>'}${faltan.length?`<p class="ref">Faltan: ${faltan.map(f=>esc(f.nombre)).join(', ')}</p>`:''}</section>`;
      else c+=t||fin?tablaCal()+critico():panelVivo()||'<p class="ref">Sin alumnos.</p>';
    }else{
      if(!yo)c='<p class="note" style="margin:0">No entregaste esta actividad.</p>';
      else if(yo.hechos>=P.n||fin)c=`<section class="calG"><span>Tu calificación</span><b class="${calC(yo.cal)}">${cal(yo.cal)}</b><em>${Math.min(yo.hechos,P.n)}/${P.n} casos · ${prec(yo)} % de precisión · ${fmt(yo.xp||0)} XP</em></section><section><h3 class="sec">Detalle</h3>${casosDe(yo)}</section>`;
      else if(puedeJugar())c=`<div><button class="btn primary" id="pJugar">${yo.resp||yo.hechos?`Continuar · caso ${yo.hechos+1} de ${P.n}`:`Empezar · ${P.n} caso${P.n===1?'':'s'}`}</button>${t?'<p class="ref" style="margin-top:8px">Un solo intento. Si te sales, sigues donde ibas.</p>':''}</div>`;
      else c=`<p class="note" style="margin:0">${P.estado==='pausada'?'⏸ Tu profesor pausó la partida.':'Ya estás dentro. Espera a que tu profesor inicie.'}</p>`;
      if(!t&&P.estado!=='lobby'&&res.length)c+=`<section><h3 class="sec">${fin?'Ranking final':'Ranking en vivo'}</h3><ol class="rank">${ordenar(res).map((j,i)=>`<li class="${j.uid===Cuenta.yo().uid?'yo':''} ${i<3?'top'+(i+1):''}"><span class="pos">${i+1}</span><span class="nm">${esc(j.nombre)}${j.uid===Cuenta.yo().uid?' (tú)':''}</span><b>${fmt(j.xp||0)} XP</b><em>${j.hechos||0}/${P.n} casos${j.fin?' · terminó':''}</em></li>`).join('')}</ol></section>`;
    }
    if($('#pBox')&&$('#pBox').dataset.uso==='1')return;       // no interrumpir un formulario abierto
    b.innerHTML=cab+c;b.scrollTop=arriba;
    b.querySelectorAll('details[data-u]').forEach(d=>d.ontoggle=()=>{if(d.open)abierto=d.dataset.u;else if(abierto===d.dataset.u)abierto=null});
    on('pVolver',salir);on('pJugar',abrirCaso);on('pIni',()=>cambiar('jugando'));on('pPausa',()=>cambiar(P.estado==='pausada'?'jugando':'pausada'));on('pFin',()=>cambiar('terminada'));on('pAct',traer);on('pCsv',csvUna);
    on('pDel',async()=>{if(!confirm('¿Borrar esta actividad y sus calificaciones? No se puede deshacer.'))return;await api(`actividad/${P.id}/borrar`,{});salir()});
    on('pLim',()=>{const x=$('#pBox');x.dataset.uso='1';const d=new Date(Math.max(P.limite,Date.now()+864e5));x.innerHTML=`<label class="field"><span>Nueva fecha límite</span><input id="pNl" type="datetime-local" min="${local(Date.now()+6e5)}" value="${local(d)}"></label><div class="rowbtn" style="margin-top:8px"><button class="btn primary" id="pNlOk">Guardar</button><button class="btn ghost" id="pNlNo">Cancelar</button></div>`;
      on('pNlOk',async()=>{await api(`actividad/${P.id}/limite`,{limite:new Date($('#pNl').value).getTime()});x.dataset.uso='';await traer();toast('Fecha guardada')});on('pNlNo',()=>{x.dataset.uso='';render()})});
  }

  /* ---------- descarga para Excel (CSV con acentos correctos) ---------- */
  const celda=v=>{let t=String(v??'');if(/^[=+\-@\t]/.test(t)&&!/^-?\d+(\.\d+)?$/.test(t))t="'"+t;return/[",\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t};
  async function bajar(nombre,filas){
    const txt='﻿'+filas.map(f=>f.map(celda).join(',')).join('\r\n'),arch=nombre.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9 _-]/g,'').trim().replace(/\s+/g,'_').slice(0,60)+'.csv';
    const f=new File([txt],arch,{type:'text/csv'});
    if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
    const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=arch;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  const fdia=t=>t?new Date(t).toLocaleString('sv-SE').slice(0,16):'';
  async function csvUna(){
    const l=res.slice().sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')),seq=secuencia(P);
    const porC=(j,i)=>{const h=(j.hist||{})[i];return h?cal(h.reduce((s,x)=>s+x[1],0)/j.np[i]*10):'0.0'};
    await bajar('Calificaciones '+P.nombre,[['Alumno','Correo','Calificación','Casos terminados','Precisión %','Estado','Terminó',...seq.map((a,i)=>`Caso ${i+1} ${nombreSala(a)}`)],
      ...l.map(j=>[j.nombre,j.email,cal(j.cal),`${j.hechos} de ${P.n}`,prec(j),j.fin?'Terminó':'Incompleto',fdia(j.finTs),...seq.map((_,i)=>porC(j,i))]),
      ...faltan.map(f=>[f.nombre,f.email,'0.0',`0 de ${P.n}`,0,'No entró','',...seq.map(()=>'0.0')])]);
  }
  async function csvGrupo(){
    const mias=acts.filter(a=>a.mia&&a.estado!=='lobby').reverse();if(!mias.length){toast('Aún no hay actividades con resultados');return}
    const ds=await Promise.all(mias.map(a=>api(`actividad/${a.id}`))),al={};
    ds.forEach((d,i)=>{d.res.forEach(r=>{(al[r.uid]=al[r.uid]||{n:r.nombre,e:r.email,c:{}}).c[i]=r.cal});(d.faltan||[]).forEach(f=>al[f.uid]=al[f.uid]||{n:f.nombre,e:f.email,c:{}})});
    await bajar('Calificaciones del grupo',[['Alumno','Correo',...mias.map(a=>a.nombre),'Promedio'],...Object.values(al).sort((a,b)=>a.n.localeCompare(b.n,'es')).map(x=>[x.n,x.e,...mias.map((_,i)=>cal(x.c[i])),cal(mias.reduce((s,_,i)=>s+(x.c[i]||0),0)/mias.length)])]);
  }

  function abrir(){$('#party').hidden=false;if(P)vista='act';else if(vista==='act')vista='inicio';render();syncPause();if(!P)listar();else if(P.tipo)traer();latir()}
  function cerrar(silencio){$('#party').hidden=true;syncPause();if(!silencio)onZone(lastZone)}
  /* Al entrar: carga mis pendientes y retoma la partida en vivo si la había */
  async function init(){
    if(!Cuenta.esProfe()&&!Cuenta.grupos().length)return;await listar();
    let id=null;try{id=localStorage.getItem('gn-act')}catch(e){}
    const v=(acts||[]).find(a=>a.id===id&&a.estado!=='terminada'&&!(a.yo&&a.yo.fin))||(acts||[]).find(a=>a.mia&&a.tipo==='partida'&&a.estado!=='terminada');
    if(v){try{await ver(v.id)}catch(e){}}
  }
  ['pointerdown','keydown','input'].forEach(ev=>addEventListener(ev,latido,{passive:true,capture:true}));
  $('#btnParty').addEventListener('click',abrir);$('#partyClose').addEventListener('click',()=>cerrar());
  $('#partyBar').addEventListener('click',e=>{const b=e.target.closest('[data-pa]');if(!b)return;if(b.dataset.pa==='jugar')abrirCaso();else abrir()});
  return{init,sync,finCaso,leyendo,siguiente,textoSiguiente,barra,abrir,cerrar,salir,_caso:casoPartida,_seq:secuencia,_estado:()=>({P,yo,res,acts})};
})();
