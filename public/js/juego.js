"use strict";
/* =====================================================================
   juego.js — motor: progreso (local + nube), dificultad y temario,
   selección de preguntas con repaso espaciado, Proceso de Atención
   Nutricia, PES, recordatorio cuantificado, plan SMAE, tablet con modo
   examen, libreta de errores, estadísticas y ranking.
   Requiere: datos/oms.js, core.js, salas/*.js, mapa.js · después: partida.js
   ===================================================================== */

/* ---------- 1. UCI ---------- */
registrar('uci',{nombre:'UCI',temas:[{id:'uci',n:'Casos críticos (HD, cirrosis grave, realimentación)',min:'avanzado'}],
  build(g,o){const r=g.int(0,2);
    const c=r===0?SALAS.nefro.build(g,{tema:'hd',dif:o.dif}):r===1?window.__buildCirrosis(g,{severe:true}):SALAS.onco.build(g,{tema:'realim',dif:o.dif});
    c.severe=true;return c}});

/* ---------- 2. Estado y persistencia ---------- */
const SAVE_KEY='guardia-nutricia-v2';
const CFG0={dif:'basico',temas:{},visto:false,tabletExamen:true,ranking:false};
const state={xp:0,casos:0,aciertos:0,respondidas:0,planes:0,demo:{},vistos:[],temasSt:{},qs:{},errores:[],cfg:{...CFG0},ts:0};
function aplicar(s){if(!s||typeof s!=='object')return;Object.assign(state,s);state.cfg=Object.assign({},CFG0,s.cfg||{});['temasSt','qs'].forEach(k=>state[k]=state[k]||{});state.errores=state.errores||[];state.vistos=state.vistos||[]}
function load(){try{const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(s)aplicar(s);
  else{const v1=JSON.parse(localStorage.getItem('guardia-nutricia-v1')||'null');if(v1){state.xp=v1.xp||0;state.casos=v1.casos||0}}}catch(e){}}
function save(){state.ts=Date.now();try{localStorage.setItem(SAVE_KEY,JSON.stringify(state))}catch(e){}programarNube()}

/* Nube: progreso privado por usuario y ranking opcional (capabilities db + user) */
let DB=null,USER=null,UID=null,nubeT=null;
async function iniciarNube(){
  try{if(!window.claude||!window.claude.use)return;
    [DB,USER]=await Promise.all([window.claude.use('db'),window.claude.use('user')]);
    if(!DB||!USER)return;UID=await USER.id();if(!UID)return;
    const snap=await DB.doc(`data/users/${UID}/progreso`).get();
    if(snap.exists){const r=snap.data();if(r&&r.s&&(r.s.ts||0)>(state.ts||0)){aplicar(r.s);try{localStorage.setItem(SAVE_KEY,JSON.stringify(state))}catch(e){}hud();toast('Progreso sincronizado desde tu cuenta')}}
    else programarNube();
    $('#nubeTxt').textContent=DB.modo==='web'?'Progreso guardado en este navegador · partidas y ranking en línea':'Progreso guardado en tu cuenta';
    if(typeof Partida!=='undefined')Partida.init();
  }catch(e){DB=null}
}
function programarNube(){if(!DB||!UID)return;clearTimeout(nubeT);nubeT=setTimeout(async()=>{
  try{await DB.doc(`data/users/${UID}/progreso`).set({s:state});
    const r=DB.doc(`ranking/${UID}`);
    if(state.cfg.ranking)await r.set({xp:state.xp,casos:state.casos,prec:state.respondidas?Math.round(state.aciertos/state.respondidas*100):0,nivel:levelOf(state.xp),ts:Date.now()});
  }catch(e){}},1500)}
const xpFor=L=>75*(L-1)*L;
const levelOf=xp=>{let L=1;while(xp>=xpFor(L+1))L++;return L};
const temaOn=(sala,t)=>state.cfg.temas[sala+'/'+t]!==false;
const temasActivos=sala=>(SALAS[sala]?SALAS[sala].temas:[]).filter(t=>temaOn(sala,t.id)&&rank(t.min)<=rank(state.cfg.dif));
const roomOpen=z=>!!(z&&z.area&&(z.area==='uci'?state.cfg.dif==='avanzado':temasActivos(z.area).length>0));
function lockReason(z){if(!z||!z.area)return'';if(z.area==='uci')return'UCI · sólo en dificultad Avanzado';return`${z.name} · activa temas en Ajustes`}
/* Precisión suavizada (Laplace) para el repaso espaciado */
const precision=st=>st?(st.ok+1)/(st.n+2):0.5;

/* ---------- 3. Preguntas del recordatorio (etapa D) ---------- */
const ADEC=['Ingesta deficiente (<90 %)','Ingesta adecuada (90–110 %)','Ingesta excesiva (>110 %)'];
function preguntasRecordatorio(g,c){
  const r=c.recordatorio,req=c.planObj.kcal,kcal=r.tot.kcal,pct=pctAdec(kcal,req);
  const porG={};r.items.forEach(i=>porG[i.grupo]=(porG[i.grupo]||0)+i.eq);
  const det=Object.entries(porG).map(([k,e])=>`${r1(e,1)} ${SMAE_K[k].n.toLowerCase()} × ${SMAE_K[k].kcal}`).join(' + ');
  const sinGrasa=kcal-Math.round((porG.gra||0)*45);
  const cat=pct<90?ADEC[0]:pct<=110?ADEC[1]:ADEC[2];
  return[
    NUM({id:'recKcal',grupo:'recConv',etapa:'D',nivel:'basico',orden:3,etiqueta:'Evaluación dietética',
      enunciado:'Convierte el recordatorio cuantificado a equivalentes SMAE y calcula su aporte energético total.',unidad:'kcal',valor:kcal,tol:Math.max(40,kcal*0.04),
      pasos:`${det} = ${fmt(kcal)} kcal.`,
      errores:porG.gra?[{valor:sinGrasa,tol:20,por:'Olvidaste las grasas (aceite, crema, aguacate). Aunque sean porciones pequeñas, cada equivalente aporta 45 kcal: la grasa da 9 kcal/g frente a 4 kcal/g de hidratos y proteínas, por eso es la fuente que más se subestima en los recordatorios.'}]:[],
      porGenerico:'Identifica el grupo de cada alimento y cuántos equivalentes representa la cantidad registrada (tablet → SMAE).',pista:'Tablet → SMAE: busca cada alimento, multiplica equivalentes por las kcal del grupo.'}),
    MC(g,{id:'recAdec',etapa:'D',nivel:'basico',orden:3,etiqueta:'Adecuación de la ingesta',
      enunciado:`Requerimiento estimado: ${fmt(req)} kcal/d. Calcula el aporte del recordatorio y su porcentaje de adecuación. ¿Cómo lo clasificas?`,correcta:cat,
      ideal:`Aporte ≈ ${fmt(kcal)} kcal ÷ ${fmt(req)} × 100 = ${pct} % → ${cat.split(' (')[0].toLowerCase()}. Rango de adecuación: 90–110 %.`,
      pista:'% adecuación = ingesta ÷ requerimiento × 100.',
      distractores:ADEC.filter(x=>x!==cat).map(x=>({t:x,por:`La ingesta del recordatorio es ≈ ${fmt(kcal)} kcal, el ${pct} % de ${fmt(req)}: ${cat.split(' (')[0].toLowerCase()}. ${pct<90?'Un aporte bajo sostenido obliga a usar reservas: primero glucógeno, luego grasa y proteína muscular.':pct>110?'El excedente se almacena como triglicéridos en tejido adiposo e hígado.':'Está dentro del rango de 90–110 %.'}`}))})
  ];
}

/* Metas del plan de alimentación: kcal, proteína, lípidos e HC en gramos */
function planDe(c){
  const p=c.paciente;if(typeof p.edad!=='number'||p.edad<18)return null;
  let pl=c.plan;
  if(!pl){const f=c.prefill,imc=Clin.imc(f.peso,f.talla/100);
    const req=Clin.mifflin(f.sexo,f.peso,f.talla,f.edad)*1.4;pl={kcal:r50(imc>=30?req-500:req)}}
  const kcal=pl.kcal,P=pl.p||Math.round(kcal*0.2/4);
  let L,HC;
  if(pl.hc){HC=pl.hc;L=Math.round((kcal-4*P-4*HC)/9);if(L<kcal*0.2/9){L=Math.round(kcal*0.2/9);HC=Math.round((kcal-4*P-9*L)/4)}}
  else{L=Math.round(kcal*0.3/9);HC=Math.round((kcal-4*P-9*L)/4)}
  return{kcal,p:P,l:L,hc:HC};
}

/* ---------- 4. Selección de preguntas ----------
   3 en Básico, 4 en Intermedio/Avanzado; sólo niveles ≤ dificultad; máx. 1 por grupo,
   1 genérica y 1 "fija"; al menos 1 de cálculo; PES con prioridad; peso extra a las
   preguntas que más has fallado (repaso espaciado; se desactiva en partidas para que
   todos reciban las mismas preguntas). Orden: etapas del PAN. */
function armarPreguntas(pool,dif,g,neutral=false,area='',tema=''){
  const n=dif==='basico'?3:4;
  // ABCD (inicio) y Monitoreo (fin) van siempre; el resto se elige
  const fijas=pool.filter(q=>q.siempre&&rank(q.nivel)<=rank(dif));
  const ok=pool.filter(q=>!q.siempre&&rank(q.nivel)<=rank(dif));
  // Peso: nivel de la pregunta × repaso Leitner (cajas bajas y vencidas salen más)
  const peso=q=>(q.nivel===dif?3:rank(dif)-rank(q.nivel)===1?1.4:0.6)*(q.generico?0.5:1)*(q.fija?0.6:1)*(neutral?1:1+0.4*ltPesoQ(area,tema,q.id));
  const elegidas=[],grupos=new Set();let gen=0,fij=0;
  const puede=q=>!elegidas.includes(q)&&!(q.grupo&&grupos.has(q.grupo))&&!(q.generico&&gen>=1)&&!(q.fija&&fij>=1);
  const tomar=q=>{elegidas.push(q);if(q.grupo)grupos.add(q.grupo);if(q.generico)gen++;if(q.fija)fij++};
  const pes=ok.find(q=>q.tipo==='pes');if(pes&&g.chance(.7))tomar(pes);
  const nums=ok.filter(q=>q.tipo==='num'&&!q.generico&&puede(q));if(nums.length)tomar(g.pick(nums));
  while(elegidas.length<n){
    const cand=ok.filter(puede);if(!cand.length)break;
    const tot=cand.reduce((s,q)=>s+peso(q),0);let r=g.rnd(0,tot),pick=cand[cand.length-1];
    for(const q of cand){r-=peso(q);if(r<=0){pick=q;break}}
    tomar(pick);
  }
  const ord=q=>ETAPAS.findIndex(e=>e[0]===etapaDe(q));
  elegidas.sort((a,b)=>ord(a)-ord(b)||(a.orden||9)-(b.orden||9));
  return[...fijas.filter(q=>q.siempre==='inicio'),...elegidas,...fijas.filter(q=>q.siempre==='fin')];
}

function newCase(area){
  const dif=state.cfg.dif, S=SALAS[area];
  const temas=area==='uci'?S.temas:temasActivos(area);
  if(!temas.length)return null;
  for(let i=0;i<8;i++){
    const g=makeRng((Date.now()^Math.floor(Math.random()*1e9))+i*7919);
    const demo=S.demo&&!state.demo[area]&&temas.some(t=>t.id===S.demo.tema);
    // Repaso Leitner: los temas con preguntas en cajas bajas y vencidas salen más
    const pesos=temas.map(t=>ltPesoTema(area,t.id));
    let r=g.rnd(0,pesos.reduce((a,b)=>a+b,0)),tema=temas[temas.length-1].id;
    for(let k=0;k<temas.length;k++){r-=pesos[k];if(r<=0){tema=temas[k].id;break}}
    if(demo)tema=S.demo.tema;
    let c;try{c=S.build(g,{tema,dif,fix:demo?S.demo.fix:null})}catch(e){console.error(e);continue}
    const fp=[area,c.sub,c.paciente.sexo,c.paciente.edad,c.paciente.nombre].join('|');
    if(state.vistos.includes(fp)&&i<7)continue;
    state.vistos.push(fp);if(state.vistos.length>500)state.vistos.shift();
    Object.assign(c,{area,tema,areaName:S.nombre,isDemo:!!demo,uci:area==='uci'});
    c.planObj=planDe(c);
    if(c.recordatorio&&c.planObj)c.pool.push(...preguntasRecordatorio(g,c));
    completarCaso(c,g);
    c.preguntas=armarPreguntas(c.pool,dif,g,false,area,tema);
    c.ui={step:0,results:[],scores:[],sel:{},t0:{},answered:false,xp:0,pista:{},plan:null};
    return c;
  }
  return null;
}

/* ---------- 5. HUD y navegación ---------- */
function toast(msg,cls=''){const el=document.createElement('div');el.className='toast '+cls;el.textContent=msg;$('#toasts').appendChild(el);setTimeout(()=>el.remove(),2600)}
function hud(){
  const L=levelOf(state.xp),a=xpFor(L),b=xpFor(L+1);
  $('#lvl').textContent='NV '+L;$('#xpfill').style.width=Math.min(100,(state.xp-a)/(b-a)*100)+'%';$('#xptxt').textContent=`${fmt(state.xp)} / ${fmt(b)} XP`;
  $('#btnDif').textContent=NIVEL_N[state.cfg.dif];
  const pct=state.respondidas?Math.round(state.aciertos/state.respondidas*100)+' %':'—';
  $('#stats').innerHTML=[['Casos resueltos',state.casos],['Precisión',pct],['Planes calculados',state.planes||0],['Errores en libreta',state.errores.length]].map(([k,v])=>`<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('');
  $('#chips').innerHTML=ZONES.filter(z=>z.area).map(z=>`<button class="chip ${roomOpen(z)?'':'locked'}" data-go="${z.id}"><span class="dot" style="background:${z.col}"></span>${z.name}</button>`).join('');
  $('#btnExp').hidden=!current;
  if(typeof Partida!=='undefined')Partida.barra();
}
function onZone(z){
  $('#zonetag').textContent=z?z.name:'Exterior';
  const act=$('#act');
  if(z&&z.area){act.hidden=false;
    if(roomOpen(z)){act.disabled=false;act.textContent=current&&!current.done&&current.area===z.area?'Continuar con el paciente':`Atender paciente · ${z.name}`}
    else{act.disabled=true;act.textContent=lockReason(z)}}
  else act.hidden=true;
}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const z=ZONES.find(q=>q.id===b.dataset.go);player.path=findPath(Math.floor(player.x/TS),Math.floor(player.y/TS),z.door[0],z.door[1]);$('#stage').scrollIntoView({block:'nearest',behavior:'smooth'})});
cv.addEventListener('pointerdown',e=>{if(paused)return;const r=cv.getBoundingClientRect(),wx=(e.clientX-r.left)/r.width*VW+camX,wy=(e.clientY-r.top)/r.height*VH+camY;player.path=findPath(Math.floor(player.x/TS),Math.floor(player.y/TS),Math.floor(wx/TS),Math.floor(wy/TS))});
const KEYMAP={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'up',w:'up',ArrowDown:'down',s:'down'};
addEventListener('keydown',e=>{
  if(e.target.matches&&e.target.matches('input,select,textarea')){if(e.key==='Enter'&&e.target.id==='numIn')$('#numOk').click();return}
  const k=KEYMAP[e.key]||KEYMAP[e.key.toLowerCase()];if(k&&!paused){keys.add(k);e.preventDefault()}
  if(e.key.toLowerCase()==='e'&&!paused&&!$('#act').hidden&&!$('#act').disabled)$('#act').click();
  if(e.key.toLowerCase()==='t'&&!paused)openTablet();
  if(e.key==='Escape')closeTop();
});
addEventListener('keyup',e=>{const k=KEYMAP[e.key]||KEYMAP[(e.key||'').toLowerCase()];if(k)keys.delete(k)});
addEventListener('blur',()=>keys.clear());

/* ---------- 6. Expediente ---------- */
let current=null,cTab='exp';
const sheets=['#caseSheet','#tablet','#fb','#cfg','#prog','#party'];
function syncPause(){paused=sheets.some(s=>!$(s).hidden);if(paused)keys.clear()}
$('#act').addEventListener('click',()=>{const z=lastZone;if(!z||!roomOpen(z))return;
  if(current&&current.partida&&!current.done){toast('Termina primero el caso de la partida');openCase();return}if(!(current&&!current.done&&current.area===z.area)){current=newCase(z.area);cTab='exp'}if(!current){toast('No se pudo generar un caso; revisa el temario.');return}openCase();hud()});
$('#btnExp').addEventListener('click',()=>{if(current)openCase()});
function openCase(){$('#caseSheet').hidden=false;renderCase();syncPause()}
function closeCase(){$('#caseSheet').hidden=true;syncPause();onZone(lastZone)}
$('#cClose').addEventListener('click',closeCase);
$('#cTabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;cTab=b.dataset.t;renderCase()});
$('#cTablet').addEventListener('click',openTablet);
const kv=rows=>`<dl class="kv">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const edadTxt=e=>typeof e==='number'?`${e} años`:e;
function tablaRecordatorio(r){
  let prev='';
  return`<div class="tblwrap"><table class="labs rec"><thead><tr><th>Tiempo</th><th>Alimento</th><th>Cantidad</th></tr></thead><tbody>${r.items.map(i=>{const t=i.tiempo!==prev?i.tiempo:'';prev=i.tiempo;return`<tr><td class="tm">${t}</td><td>${i.alimento}</td><td class="v">${i.cantidad}</td></tr>`}).join('')}</tbody></table></div>`;
}
function renderCase(){
  const c=current,p=c.paciente;
  $('#cPills').innerHTML=`<span class="pill area">${c.areaName}</span><span class="pill">${c.sub}</span>${c.severe?'<span class="pill sev">Severo</span>':''}${c.isDemo?'<span class="pill">Caso demostrativo</span>':''}${c.partida?`<span class="pill area">Partida · caso ${c.partida.i+1}/${c.partida.n}</span>`:''}`;
  $('#cTitle').textContent=p.nombre;
  $('#cSub').textContent=`${p.sexo==='M'?'Masculino':'Femenino'} · ${edadTxt(p.edad)} · ${p.ocup} · ${p.exp}`;
  document.querySelectorAll('#cTabs .tab').forEach(t=>t.setAttribute('aria-selected',String(t.dataset.t===cTab)));
  const body=$('#cBody');
  if(cTab==='exp'){
    body.innerHTML=`<section><h3 class="sec">Motivo de consulta</h3><p class="note" style="margin:0">${c.motivo}</p></section>
      <div class="grid2"><section><h3 class="sec">C · Antecedentes</h3>${kv(c.antecedentes)}</section><section><h3 class="sec">C · Signos y exploración</h3>${kv(c.signos)}</section></div>
      <section><h3 class="sec">A · Antropometría</h3>${kv(c.antropo)}</section>
      <section><h3 class="sec">D · Recordatorio de 24 horas</h3><p style="margin:0 0 6px;max-width:70ch">${c.dieta.texto}</p>${c.recordatorio?tablaRecordatorio(c.recordatorio):''}${c.dieta.est?`<p class="ref">${c.dieta.est}</p>`:''}</section>
      <div><button class="btn primary" data-t="lab">B · Ver laboratorio →</button></div>`;
  }else if(cTab==='lab'){
    body.innerHTML=c.labs.map(gp=>`<section><h3 class="sec">${gp.grupo}</h3><div class="tblwrap"><table class="labs"><thead><tr><th>Analito</th><th>Resultado</th><th>Referencia</th><th></th></tr></thead><tbody>${gp.items.map(it=>{const f=flagOf(it);
      return`<tr class="${f==='L'?'lo':f?'ab':''}"><td>${it.n}</td><td class="v">${it.txt!==undefined?it.txt:it.v.toFixed(it.dec)+(it.u?' <span class="u">'+it.u+'</span>':'')}</td><td class="r">${refOf(it)}</td><td>${f?`<span class="flag ${f}">${f==='H'?'↑ ALTO':f==='L'?'↓ BAJO':'ANORMAL'}</span>`:''}</td></tr>`}).join('')}</tbody></table></div></section>`).join('')+`<div><button class="btn primary" data-t="eval">Ir a evaluación →</button></div>`;
  }else renderEval(body);
  body.querySelectorAll('[data-t]').forEach(b=>b.addEventListener('click',()=>{cTab=b.dataset.t;renderCase();body.scrollTop=0}));
}

/* ---------- 7. Evaluación ----------
   Cada respuesta produce un PUNTAJE de 0 a 1 (u.scores) y un booleano de
   acierto completo (u.results = puntaje 1). El XP es proporcional al puntaje;
   si la respuesta es perfecta y sin pista, hay bono por rapidez:
   bono = base × 0.5 × (1 − tiempo/tiempo par). */
const corrTxt=q=>q.tipo==='num'?`${fmt(q.valor)}${q.unidad?' '+q.unidad:''}`
  :q.tipo==='pes'?`${q.ok.p} relacionado con ${q.ok.e}, evidenciado por ${q.ok.s}`
  :q.tipo==='abcd'?q.items.map(x=>`${x.text} → ${x.category}`).join(' · ')
  :q.tipo==='multi'?q.opciones.filter(o=>o.ok).map(o=>o.t).join(' · ')
  :q.tipo==='r24'?Object.entries(q.porG).map(([k,v])=>`${SMAE_K[k].n} ${v}`).join(' · ')
  :q.correcta;
function parseNum(s){s=String(s).trim().replace(/\s/g,'');if(!s)return NaN;if(s.includes('.')&&s.includes(','))s=s.replace(/,/g,'');else if(/^\d{1,3}(,\d{3})+$/.test(s))s=s.replace(/,/g,'');else s=s.replace(',','.');return parseFloat(s)}
const escA=t=>String(t).replace(/"/g,'&quot;');
const TPAR={abcd:90,r24:300,pes:120,multi:60};
const tPar=q=>TPAR[q.tipo]||90;
const scoreCls=s=>s==null?'':s>=1?'ok':s>0?'mid':'bad';
function tiraPAN(c){
  const presentes=new Set(c.preguntas.map(etapaDe)),actual=c.done?null:etapaDe(c.preguntas[c.ui.step]);
  return`<div class="pan" aria-label="Proceso de Atención Nutricia">${ETAPAS.map(([k,n])=>`<span class="${presentes.has(k)?'on':''} ${k===actual?'cur':''}" title="${n}">${k}</span>`).join('')}</div>`;
}
function renderEval(body){
  const c=current,u=c.ui,n=c.preguntas.length;
  u.scores=u.scores||[];u.sel=u.sel||{};u.t0=u.t0||{};
  const dots=`<div class="dots">${c.preguntas.map((_,i)=>`<i class="${u.scores[i]!=null?scoreCls(u.scores[i]):i===u.step&&!c.done?'cur':''}"></i>`).join('')}</div>`;
  if(c.done){renderResumen(body,dots);return}
  const q=c.preguntas[u.step],et=ETAPAS.find(e=>e[0]===etapaDe(q));
  if(!u.answered&&u.t0[u.step]==null)u.t0[u.step]=Date.now();
  const xpq=XP_NIVEL[q.nivel]*(u.pista[u.step]?0.5:1),dis=u.answered?'disabled':'',sel=u.sel[u.step];
  let resp='';
  if(q.tipo==='mc')resp=`<div class="opts">${q.opciones.map((o,i)=>`<button class="opt" data-i="${i}" ${dis}><span class="k">${'ABCD'[i]}</span><span>${o.t}</span></button>`).join('')}</div>`;
  else if(q.tipo==='num')resp=`<div class="numrow"><input id="numIn" type="text" inputmode="decimal" autocomplete="off" placeholder="Tu resultado" ${dis} value="${u.answered&&u.numVal!=null?u.numVal:''}"><span class="unit">${q.unidad||''}</span><button class="btn primary" id="numOk" ${dis}>Comprobar</button></div>`;
  else if(q.tipo==='pes')resp=`<div class="pesf">${[['p','Problema (P)'],['e','Relacionado con… (E)'],['s','Evidenciado por… (S)']].map(([k,l])=>`<label class="field"><span>${l}</span><select id="pes-${k}" ${dis}><option value="">Elige…</option>${q.partes[k].map(o=>`<option value="${escA(o)}" ${u.pesSel&&u.pesSel[k]===o?'selected':''}>${o}</option>`).join('')}</select></label>`).join('')}<button class="btn primary" id="pesOk" ${dis}>Comprobar diagnóstico</button></div>`;
  else if(q.tipo==='abcd'){const s=sel||{};
    resp=`<div class="abcd">${q.items.map(it=>`<div class="abrow"><span class="abtxt">${it.text}</span><span class="abbtns" role="group" aria-label="Categoría">${['A','B','C','D'].map(k=>`<button class="abb ${s[it.id]===k?'on':''}" data-ab="${it.id}" data-k="${k}" title="${ABCD_N[k]}" aria-pressed="${s[it.id]===k}" ${dis}>${k}</button>`).join('')}</span></div>`).join('')}</div>
      <p class="ref">A antropométrico · B bioquímico · C clínico · D dietético</p><button class="btn primary" id="abOk" ${dis}>Comprobar clasificación</button>`}
  else if(q.tipo==='multi'){const s=sel||[];
    resp=`<div class="opts multi">${q.opciones.map((o,i)=>`<button class="opt ${s[i]?'on':''}" data-m="${i}" aria-pressed="${!!s[i]}" ${dis}><span class="k">${s[i]?'✓':''}</span><span>${o.t}</span></button>`).join('')}</div><button class="btn primary" id="mOk" ${dis}>Comprobar selección</button>`}
  else if(q.tipo==='r24'){const s=sel||{};
    resp=`<div class="tblwrap"><table class="labs plan r24"><thead><tr><th>Grupo SMAE</th><th>Tus equiv.</th>${u.answered?'<th>Correcto</th>':''}</tr></thead><tbody>${SMAE.map(g=>`<tr data-r="${g.k}"><td>${g.n}</td><td><input class="eqin" data-g="${g.k}" type="number" inputmode="decimal" min="0" step="0.5" value="${s[g.k]||''}" ${dis} aria-label="Equivalentes de ${g.n}"></td>${u.answered?`<td class="v">${q.porG[g.k]||'—'}</td>`:''}</tr>`).join('')}</tbody></table></div>
      <button class="btn primary" id="rOk" ${dis}>Comprobar conversión</button>`}
  body.innerHTML=`${tiraPAN(c)}${dots}
    <div><div class="qhead"><span class="qstep">Pregunta ${u.step+1} de ${n} · ${et[0]} · ${et[1]}</span><span class="pill">${NIVEL_N[q.nivel]} · ${xpq} XP${u.pista[u.step]?'':` · +bono ⏱ ${tPar(q)} s`}</span></div>
    <h3 class="qtitle">${q.etiqueta}</h3><p class="qtxt">${q.enunciado}</p></div>${resp}
    <div class="rowbtn">${!u.answered?`<button class="btn ghost" id="qPista">${u.pista[u.step]?'Pista':'Ver pista (−50 % XP)'}</button>`:''}<button class="btn ghost" id="qTab">Tablet</button></div>
    <div>${u.pista[u.step]&&!u.answered?`<p class="hint">${q.pista}</p>`:''}</div><div id="qAfter"></div>`;
  $('#qTab').onclick=openTablet;
  const pb=$('#qPista');if(pb)pb.onclick=()=>{u.pista[u.step]=true;renderCase()};
  if(q.tipo==='mc')body.querySelectorAll('.opt').forEach(b=>b.addEventListener('click',()=>answerMC(+b.dataset.i)));
  else if(q.tipo==='num'){$('#numOk').onclick=answerNum;if(!u.answered)setTimeout(()=>{const i=$('#numIn');if(i&&matchMedia('(pointer:fine)').matches)i.focus()},50)}
  else if(q.tipo==='pes')$('#pesOk').onclick=answerPES;
  else if(q.tipo==='abcd'){
    body.querySelectorAll('.abb').forEach(b=>b.addEventListener('click',()=>{if(u.answered)return;const s=u.sel[u.step]=u.sel[u.step]||{};s[b.dataset.ab]=b.dataset.k;
      b.parentNode.querySelectorAll('.abb').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',String(on))})}));
    $('#abOk').onclick=answerABCD}
  else if(q.tipo==='multi'){
    body.querySelectorAll('[data-m]').forEach(b=>b.addEventListener('click',()=>{if(u.answered)return;const s=u.sel[u.step]=u.sel[u.step]||[];const i=+b.dataset.m;s[i]=!s[i];
      b.classList.toggle('on',s[i]);b.setAttribute('aria-pressed',String(s[i]));b.querySelector('.k').textContent=s[i]?'✓':''}));
    $('#mOk').onclick=answerMulti}
  else if(q.tipo==='r24'){
    body.querySelectorAll('.eqin').forEach(i=>i.addEventListener('input',()=>{const s=u.sel[u.step]=u.sel[u.step]||{};s[i.dataset.g]=Math.max(0,parseNum(i.value)||0)}));
    $('#rOk').onclick=answerR24}
  if(u.answered)showAfter();
}

/* Libreta de repaso tipo Leitner: 5 cajas; error → caja 1, acierto → sube una.
   Repaso a 0, 1, 3, 7 y 21 días. */
const LT_DIAS=[0,1,3,7,21];
function leitner(key,ok){
  const L=state.lt=state.lt||{};const e=L[key]||{caja:1,t:0};
  e.caja=ok?Math.min(5,e.caja+1):1;e.t=Date.now();L[key]=e;
}
const ltVence=e=>Date.now()-e.t>=LT_DIAS[e.caja-1]*864e5;
const ltPesoQ=(area,tema,id)=>{const e=(state.lt||{})[`${area}/${tema}/${id}`];return e&&ltVence(e)?6-e.caja:0};
const ltPesoTema=(area,tema)=>{const pre=`${area}/${tema}/`;let s=0;for(const[k,e]of Object.entries(state.lt||{}))if(k.startsWith(pre)&&ltVence(e))s+=6-e.caja;return 1+s};

function registrar_(score,q,tuya,por){
  const c=current,kT=c.area+'/'+c.tema,ok=score>=1;
  const t=state.temasSt[kT]=state.temasSt[kT]||{n:0,ok:0};t.n++;t.ok+=score;
  const s=state.qs[q.id]=state.qs[q.id]||{n:0,ok:0};s.n++;s.ok+=score;
  if(!c.partida)leitner(`${kT}/${q.id}`,ok);
  if(!ok){state.errores.unshift({t:Date.now(),sala:c.areaName,tema:(SALAS[c.area].temas.find(x=>x.id===c.tema)||{}).n||c.sub,etapa:etapaDe(q),etiqueta:q.etiqueta,enunciado:q.enunciado,tuya,correcta:corrTxt(q),por,score,ideal:q.tipo==='num'?q.pasos:q.ideal||'',lt:`${kT}/${q.id}`});state.errores=state.errores.slice(0,60)}
}
function award(score,q,tuya,por){
  const c=current,u=c.ui;u.answered=true;u.scores=u.scores||[];
  u.scores[u.step]=score;u.results[u.step]=score>=1;state.respondidas++;
  registrar_(score,q,tuya,por);
  const base=XP_NIVEL[q.nivel]*(u.pista[u.step]?0.5:1);
  const seg=Math.max(0,(Date.now()-(u.t0&&u.t0[u.step]||Date.now()))/1000);
  const bono=score>=1&&!u.pista[u.step]?Math.round(XP_NIVEL[q.nivel]*0.5*Math.max(0,1-seg/tPar(q))):0;
  const x=Math.round(base*score)+bono;
  state.aciertos+=score;
  if(x>0){gainXp(x);toast(`+${x} XP${score<1?` · ${Math.round(score*100)} %`:' · correcto'}${bono?` · ⏱ +${bono} (${Math.round(seg)} s)`:''}`,'xp')}
  save();if(c.partida)Partida.sync();
}
function answerMC(i){
  const q=current.preguntas[current.ui.step];if(current.ui.answered)return;
  const o=q.opciones[i];current.ui.picked=i;award(o.ok?1:0,q,o.t,o.por);renderCase();
  if(!o.ok)openFeedback({titulo:'Esa intervención no es la indicada',tuya:o.t,por:o.por,correcta:q.correcta,ideal:q.ideal});
}
function answerNum(){
  const u=current.ui,q=current.preguntas[u.step];if(u.answered)return;
  const x=parseNum($('#numIn').value);if(isNaN(x)){toast('Escribe un número');return}
  u.numVal=x;const ok=Math.abs(x-q.valor)<=q.tol+1e-9;
  const e=ok?null:(q.errores||[]).find(e=>Math.abs(x-e.valor)<=Math.max(e.tol||0,q.tol)+1e-9);
  const por=ok?'':e?e.por:(q.porGenerico||'Revisa el procedimiento.');
  award(ok?1:0,q,`${fmt(x)}${q.unidad?' '+q.unidad:''}`,por);renderCase();
  if(!ok)openFeedback({titulo:'El cálculo no coincide',tuya:`${fmt(x)}${q.unidad?' '+q.unidad:''}`,por,detectado:!!e,correcta:corrTxt(q),ideal:q.pasos});
}
function answerPES(){
  const u=current.ui,q=current.preguntas[u.step];if(u.answered)return;
  const sel={p:$('#pes-p').value,e:$('#pes-e').value,s:$('#pes-s').value};
  if(!sel.p||!sel.e||!sel.s){toast('Elige las tres partes del diagnóstico');return}
  u.pesSel=sel;const r=evalPES(q,sel);u.pesEval=r;
  const NOMB={p:'Problema',e:'Etiología',s:'Signos y síntomas'};
  const malas=['p','e','s'].filter(k=>r.msg[k]).map(k=>`<b>${NOMB[k]}:</b> ${r.msg[k]}`);
  const tuya=`${sel.p} relacionado con ${sel.e}, evidenciado por ${sel.s}`;
  award(r.score,q,tuya,malas.join(' '));renderCase();
  if(!r.ok)openFeedback({titulo:r.score>=0.8?`PES secundario bien armado · ${Math.round(r.score*100)} %`:r.score>0?`PES incompleto · ${Math.round(r.score*100)} %`:'El diagnóstico PES no se sostiene',
    tuya,porHtml:`<p class="ref">Problema ${r.rankP==='best'?'prioritario (0.4)':r.rankP==='valid'?'válido pero secundario (0.2)':'que no corresponde (0)'} · etiología ${r.cohE?'coherente (0.3)':'no coherente (0)'} · signos ${r.cohS?'coherentes (0.3)':'no coherentes (0)'}</p>`+malas.map(m=>`<p>${m}</p>`).join(''),correcta:corrTxt(q),ideal:q.ideal});
}
function answerABCD(){
  const u=current.ui,q=current.preguntas[u.step];if(u.answered)return;
  const s=u.sel[u.step]||{};const falta=q.items.filter(x=>!s[x.id]).length;
  if(falta){toast(`Te faltan ${falta} dato${falta>1?'s':''} por clasificar`);return}
  const r=evalABCD(q,s);
  const por=r.malos.map(x=>`<p><b>${x.text}</b>: lo marcaste ${s[x.id]} (${ABCD_N[s[x.id]].toLowerCase()}), es <b>${x.category}</b>. ${x.why}</p>`).join('');
  award(r.score,q,`${q.items.length-r.malos.length}/${q.items.length} bien clasificados`,por.replace(/<[^>]+>/g,''));renderCase();
  if(!r.ok)openFeedback({titulo:`Clasificación ABCD · ${Math.round(r.score*100)} %`,tuya:`${q.items.length-r.malos.length} de ${q.items.length} datos en la categoría correcta`,porHtml:por,correcta:'Cada dato se clasifica por su ORIGEN (cómo se obtuvo), no por el órgano o problema del que habla.',ideal:''});
}
function answerMulti(){
  const u=current.ui,q=current.preguntas[u.step];if(u.answered)return;
  const s=u.sel[u.step]||[];if(!s.some(Boolean)){toast('Marca al menos un indicador');return}
  const r=evalMulti(q,s);
  const por=[...r.malos.map(o=>`<p><b>✗ ${o.t}:</b> ${o.por}</p>`),r.faltan.length?`<p><b>Te faltó:</b> ${r.faltan.map(o=>o.t).join('; ')}.</p>`:''].join('');
  award(r.score,q,q.opciones.filter((o,i)=>s[i]).map(o=>o.t).join('; '),por.replace(/<[^>]+>/g,''));renderCase();
  if(!r.ok)openFeedback({titulo:`Monitoreo · ${Math.round(r.score*100)} %`,tuya:`${r.aci} indicadores útiles y ${r.inut} inútiles de ${q.nOk} posibles. Puntaje = (útiles − inútiles) ÷ ${q.nOk}.`,porHtml:por,correcta:corrTxt(q),ideal:'Un buen indicador cambia con tu intervención, se mide en el plazo correcto y es de tu competencia.'});
}
function answerR24(){
  const u=current.ui,q=current.preguntas[u.step];if(u.answered)return;
  const s=u.sel[u.step]||{};if(!Object.values(s).some(v=>v>0)){toast('Anota los equivalentes de al menos un grupo');return}
  const r=evalR24(q,s);u.r24=r;
  const por=r.det.filter(d=>!d.ok).map(d=>`<p><b>${SMAE_K[d.k].n}:</b> anotaste ${d.v||0}, la conversión correcta es ${d.real}.</p>`).join('');
  award(r.score,q,r.det.map(d=>`${SMAE_K[d.k].n} ${d.v||0}`).join('; '),por.replace(/<[^>]+>/g,''));renderCase();
  if(!r.ok)openFeedback({titulo:`Conversión del recordatorio · ${Math.round(r.score*100)} %`,tuya:`${r.det.filter(d=>d.ok).length} de ${r.det.length} grupos dentro de ±0.5`,porHtml:por+'<p class="ref">Errores frecuentes: olvidar el aceite de cocción, contar el pan dulce como cereal sin grasa, o no sumar el mismo grupo en distintos tiempos de comida.</p>',correcta:corrTxt(q),ideal:''});
}
/* Adecuación del recordatorio contra el requerimiento (después de la conversión por grupo) */
function tablaAdecuacion(c){
  const t=c.recordatorio.tot,pl=c.planObj;if(!pl)return'';
  const fila=(n,a,b,u)=>{const p=pctAdec(a,b),k=p<90?'bad':p<=110?'ok':'bad';return`<tr><td>${n}</td><td class="v">${fmt(a)} ${u}</td><td class="v">${fmt(b)} ${u}</td><td class="v ${k}">${p} %</td></tr>`};
  return`<div class="tblwrap"><table class="labs plan"><thead><tr><th></th><th>Ingesta</th><th>Requerimiento</th><th>Adecuación</th></tr></thead><tbody>${fila('Energía',t.kcal,pl.kcal,'kcal')}${fila('Proteína',t.p,pl.p,'g')}${fila('Lípidos',t.l,pl.l,'g')}${fila('Hidratos',t.hc,pl.hc,'g')}</tbody></table></div><p class="ref">Adecuación 90–110 %: adecuada; &lt;90 %: deficiente; &gt;110 %: excesiva.</p>`;
}
function showAfter(){
  const c=current,u=c.ui,q=c.preguntas[u.step],sc=u.scores[u.step];
  if(q.tipo==='mc')document.querySelectorAll('.opt').forEach((b,i)=>{const o=q.opciones[i];if(o.ok)b.classList.add('right');else if(i===u.picked)b.classList.add('wrong')});
  else if(q.tipo==='num'){const i=$('#numIn');if(i)i.classList.add(u.results[u.step]?'right':'wrong')}
  else if(q.tipo==='pes')['p','e','s'].forEach(k=>{const s=$('#pes-'+k);if(!s)return;const r=u.pesEval||{};const bien=k==='p'?r.rankP==='best':k==='e'?r.cohE:r.cohS;s.classList.add(bien?'right':k==='p'&&r.rankP==='valid'?'mid':'wrong')});
  else if(q.tipo==='abcd'){const s=u.sel[u.step]||{};document.querySelectorAll('.abb').forEach(b=>{const it=q.items.find(x=>x.id===b.dataset.ab);if(b.dataset.k===it.category)b.classList.add('right');else if(s[it.id]===b.dataset.k)b.classList.add('wrong')})}
  else if(q.tipo==='multi'){const s=u.sel[u.step]||[];document.querySelectorAll('[data-m]').forEach(b=>{const i=+b.dataset.m,o=q.opciones[i];if(o.ok)b.classList.add(s[i]?'right':'miss');else if(s[i])b.classList.add('wrong')})}
  else if(q.tipo==='r24'){const r=u.r24||evalR24(q,u.sel[u.step]||{});r.det.forEach(d=>{const tr=document.querySelector(`tr[data-r="${d.k}"] input`);if(tr)tr.classList.add(d.ok?'right':'wrong')})}
  const lastQ=u.step===c.preguntas.length-1;
  const expl=q.tipo==='num'?q.pasos:q.tipo==='abcd'?'Recuerda: se clasifica por el origen del dato. '+q.items.filter(x=>x.trampa).map(x=>`<br><b>${x.text}</b> → ${x.category}: ${x.why}`).join(''):q.tipo==='multi'?q.opciones.filter(o=>!o.ok).map(o=>`<br><b>✗ ${o.t}:</b> ${o.por}`).join(''):q.tipo==='r24'?tablaAdecuacion(c):q.ideal;
  $('#qAfter').innerHTML=`<div class="okbox"><b>${sc>=1?'Correcto.':sc>0?`Puntaje ${Math.round(sc*100)} %.`:`Respuesta: ${q.tipo==='abcd'||q.tipo==='r24'?'revisa los datos marcados':corrTxt(q)}.`}</b> ${expl}</div>
    <div style="margin-top:10px"><button class="btn primary" id="qNext">${lastQ?'Cerrar evaluación':'Siguiente pregunta →'}</button></div>`;
  $('#qNext').onclick=()=>{if(lastQ)finishCase();else{u.step++;u.answered=false;u.picked=null;u.numVal=null;u.pesSel=null;u.pesEval=null;u.r24=null}renderCase();$('#cBody').scrollTop=0;if(c.partida)Partida.sync()};
}
function finishCase(){
  const c=current,u=c.ui;c.done=true;
  const tot=(u.scores||[]).reduce((a,b)=>a+(b||0),0),perf=u.results.filter(Boolean).length===c.preguntas.length;
  const bonus=20+(perf?20:0);
  gainXp(bonus);toast(`Evaluación cerrada · +${bonus} XP`,'xp');state.casos++;if(c.isDemo)state.demo[c.area]=true;save();hud();
  if(c.partida)Partida.finCaso();
}
function gainXp(n){const b=levelOf(state.xp);state.xp+=n;if(current)current.ui.xp+=n;const a=levelOf(state.xp);if(a>b)setTimeout(()=>toast(`¡Nivel ${a}!`,'xp'),400);hud();save();if(current&&current.partida&&current.done)Partida.sync()}
function openFeedback(o){
  if(current&&current.partida)Partida.leyendo(true);
  $('#fbTitle').textContent=o.titulo;
  $('#fbBody').innerHTML=`<div class="fbsec"><h3 class="sec">Tu respuesta</h3><div class="chosen">${o.tuya}</div></div>
    <div class="fbsec"><h3 class="sec">${o.detectado===false?'Qué revisar':'Por qué no funciona en este paciente'}</h3>${o.porHtml||`<p>${o.por}</p>`}</div>
    <div class="fbsec"><h3 class="sec">Respuesta correcta</h3><div class="ideal">${o.correcta}</div>${o.ideal?`<p>${o.ideal}</p>`:''}</div>`;
  $('#fb').hidden=false;syncPause();$('#fbOk').focus();
}
$('#fbOk').addEventListener('click',()=>{$('#fb').hidden=true;syncPause();if(current&&current.partida)Partida.leyendo(false)});

/* ---------- 8. Resumen del caso (el plan SMAE vive en plan.js) ---------- */
function renderResumen(body,dots){
  const c=current,u=c.ui,n=c.preguntas.length,pl=c.planObj,sc=u.scores||[];
  const tot=sc.reduce((a,b)=>a+(b||0),0);
  body.innerHTML=`<div class="summary">${tiraPAN(c)}${dots}<div><div class="big">${r1(tot,1)}/${n}</div><div class="psub">puntaje del caso · ${u.results.filter(Boolean).length} perfectas · +${u.xp} XP</div></div>
    <section><h3 class="sec">Diagnóstico de trabajo</h3><p class="note" style="margin:0">${c.dxFinal}</p></section>
    <section><h3 class="sec">Respuestas del caso</h3><ol class="resp">${c.preguntas.map((q,i)=>`<li><b>${etapaDe(q)} · ${q.etiqueta}:</b> ${q.tipo==='abcd'?'clasificación de '+q.items.length+' datos':corrTxt(q)} <span class="mark ${scoreCls(sc[i])}">${sc[i]>=1?'✓':sc[i]>0?Math.round(sc[i]*100)+' %':'✗'}</span></li>`).join('')}</ol></section>
    ${pl?`<section id="planSec"><h3 class="sec">I · Plan de alimentación</h3>${u.plan?'':`<p style="margin:0 0 8px">Calcula el requerimiento, distribúyelo en macronutrientes y tradúcelo a equivalentes SMAE por tiempo de comida. Puntaje: 70 % precisión del plan + 30 % pertinencia del requerimiento.</p><button class="btn primary" id="planGo">Calcular plan con SMAE (hasta 60 XP + bono)</button>`}</section>`:''}
    <div class="rowbtn"><button class="btn primary" id="nextCase">${c.partida?Partida.textoSiguiente():'Siguiente paciente en esta sala'}</button><button class="btn" id="toMap">Volver al mapa</button></div></div>`;
  $('#nextCase').onclick=()=>{if(c.partida){Partida.siguiente();return}current=newCase(c.area);if(!current){toast('Activa al menos un tema de esta sala.');closeCase();return}cTab='exp';renderCase();hud()};$('#toMap').onclick=closeCase;
  if(pl){const go=$('#planGo');if(go)go.onclick=()=>{Plan.iniciar(c);Plan.render(c)};if(u.plan)Plan.render(c)}
}

/* ---------- 9. Ajustes ---------- */
const DIF_DESC={basico:'Clasificación ABCD, antropometría, gasto energético, interpretación de laboratorios, evaluación dietética, PES y monitoreo. ABCD + 3 preguntas + monitoreo por caso.',
  intermedio:'Agrega prescripción (proteína, líquidos, texturas), conversión del recordatorio por grupo SMAE, interpretación de FIB-4 y Child-Pugh, diabetes gestacional, sarcopenia, disfagia y enfermedad de Crohn. ABCD + 4 preguntas + monitoreo.',
  avanzado:'Casos severos y UCI: hemodiálisis, cirrosis descompensada, realimentación, REDs, hipertrigliceridemia grave. ABCD + 4 preguntas + monitoreo.'};
function renderCfg(){
  const d=state.cfg.dif;
  $('#cfgBody').innerHTML=`${!state.cfg.visto?'<p class="note" style="margin:0">Elige tu nivel y marca sólo los temas que ya viste en la carrera. Puedes cambiarlos cuando quieras.</p>':''}
    <section><h3 class="sec">Dificultad</h3><div class="difs">${NIVELES.map(n=>`<label class="dif ${n===d?'on':''}"><input type="radio" name="dif" value="${n}" ${n===d?'checked':''}><b>${NIVEL_N[n]}</b><span>${DIF_DESC[n]}</span></label>`).join('')}</div></section>
    <section><h3 class="sec">Tablet</h3><label class="tema"><input type="checkbox" id="cfgExam" ${state.cfg.tabletExamen?'checked':''}><span>Modo examen: durante la evaluación la tablet sólo muestra fórmulas y tablas, sin calcular ni cargar datos</span></label></section>
    <section><h3 class="sec">Temario por sala</h3><div class="temario">${Object.keys(SALAS).filter(s=>s!=='uci').map(s=>`<fieldset><legend>${SALAS[s].nombre}</legend>${SALAS[s].temas.map(t=>{const bloq=rank(t.min)>rank(d);
      return`<label class="tema ${bloq?'bloq':''}"><input type="checkbox" data-tema="${s}/${t.id}" ${temaOn(s,t.id)?'checked':''} ${bloq?'disabled':''}><span>${t.n}</span>${bloq?`<em>desde ${NIVEL_N[t.min]}</em>`:''}</label>`}).join('')}</fieldset>`).join('')}</div></section>
    <section><h3 class="sec">Progreso</h3><p class="ref" id="nubeTxt2">${UID?'Tu progreso se guarda en tu cuenta y se sincroniza entre dispositivos.':'Tu progreso se guarda en este navegador.'}</p><div id="resetBox"><button class="btn ghost" id="resetBtn">Reiniciar XP, estadísticas y libreta</button></div></section>`;
  $('#cfgBody').querySelectorAll('input[name=dif]').forEach(r=>r.onchange=()=>{state.cfg.dif=r.value;save();renderCfg();hud();onZone(lastZone)});
  $('#cfgBody').querySelectorAll('[data-tema]').forEach(c=>c.onchange=()=>{state.cfg.temas[c.dataset.tema]=c.checked;save();hud();onZone(lastZone)});
  $('#cfgExam').onchange=e=>{state.cfg.tabletExamen=e.target.checked;save()};
  $('#resetBtn').onclick=()=>{$('#resetBox').innerHTML='<span class="psub">¿Seguro? Se borran XP, casos, estadísticas y libreta.</span> <button class="btn danger" id="resetYes">Sí, reiniciar</button> <button class="btn ghost" id="resetNo">Cancelar</button>';
    $('#resetYes').onclick=()=>{Object.assign(state,{xp:0,casos:0,aciertos:0,respondidas:0,planes:0,demo:{},vistos:[],temasSt:{},qs:{},errores:[]});save();hud();renderCfg();toast('Progreso reiniciado')};$('#resetNo').onclick=renderCfg};
}
function openCfg(){$('#cfg').hidden=false;renderCfg();syncPause()}
function closeCfg(){state.cfg.visto=true;save();$('#cfg').hidden=true;syncPause();hud();onZone(lastZone)}
$('#btnDif').addEventListener('click',openCfg);$('#cfgClose').addEventListener('click',closeCfg);$('#cfgOk').addEventListener('click',closeCfg);

/* ---------- 10. Progreso: estadísticas, libreta y ranking ---------- */
let pTab='est';
const fecha=t=>new Date(t).toLocaleDateString('es-MX',{day:'numeric',month:'short'});
async function renderProg(){
  document.querySelectorAll('#pTabs .tab').forEach(t=>t.setAttribute('aria-selected',String(t.dataset.p===pTab)));
  const b=$('#pBody');
  if(pTab==='est'){
    const filas=Object.keys(SALAS).map(s=>({s,temas:SALAS[s].temas.map(t=>({t,st:state.temasSt[s+'/'+t.id]})).filter(x=>x.st)})).filter(x=>x.temas.length);
    const debiles=Object.entries(state.temasSt).filter(([,v])=>v.n>=3).sort((a,b)=>a[1].ok/a[1].n-b[1].ok/b[1].n).slice(0,3);
    b.innerHTML=filas.length?`${debiles.length?`<p class="note" style="margin:0">Temas a reforzar: ${debiles.map(([k,v])=>{const[s,t]=k.split('/');return`<b>${(SALAS[s].temas.find(x=>x.id===t)||{}).n||t}</b> (${Math.round(v.ok/v.n*100)} %)`}).join(', ')}. El juego te los presenta con más frecuencia.</p>`:''}
      ${filas.map(f=>`<section><h3 class="sec">${SALAS[f.s].nombre}</h3>${f.temas.map(({t,st})=>{const p=Math.round(st.ok/st.n*100);return`<div class="barra"><span>${t.n}</span><div class="bar"><i class="${p>=80?'ok':p>=60?'mid':'bad'}" style="width:${p}%"></i></div><b>${p} %</b><em>${st.ok}/${st.n}</em></div>`}).join('')}</section>`).join('')}
      <section><h3 class="sec">Por etapa del Proceso de Atención Nutricia</h3>${porEtapa()}</section>`
      :'<p class="note" style="margin:0">Aún no hay respuestas registradas. Atiende pacientes y aquí verás tu precisión por sala, tema y etapa.</p>';
  }else if(pTab==='lib'){
    const cajaTxt=e=>{const L=e.lt&&(state.lt||{})[e.lt];if(!L)return'';const dias=Math.max(0,Math.ceil((L.t+LT_DIAS[L.caja-1]*864e5-Date.now())/864e5));return` · <span class="pill">Caja ${L.caja}/5 · ${dias?`repaso en ${dias} d`:'repaso hoy'}</span>`};
    b.innerHTML=(state.errores.length?`<p class="ref" style="margin-top:0">Repaso tipo Leitner: cada error manda la pregunta a la caja 1; cada acierto la sube una caja. Se repasan a los 0, 1, 3, 7 y 21 días, y los temas con cajas bajas aparecen con más frecuencia.</p>`:'')+(state.errores.length?state.errores.map(e=>`<details class="err"><summary><span class="pill">${e.etapa}</span> <b>${e.etiqueta}</b> <span class="psub">· ${e.sala} · ${e.tema} · ${fecha(e.t)}${e.score>0?` · ${Math.round(e.score*100)} %`:''}</span>${cajaTxt(e)}</summary>
      <p class="qtxt">${e.enunciado}</p><div class="chosen">${e.tuya}</div><p>${e.por}</p><div class="ideal">${e.correcta}</div><p class="ref">${e.ideal}</p></details>`).join('')
      :'<p class="note" style="margin:0">Tu libreta está vacía. Cada error se guarda aquí con su explicación para que lo repases.</p>');
  }else{
    if(!DB||!UID){b.innerHTML='<p class="note" style="margin:0">El ranking funciona cuando abres el juego desde claude.ai con tu sesión iniciada. Comparte la página con tus compañeros como <b>Colaborador</b> para que también puedan aparecer.</p>';return}
    b.innerHTML=`<label class="tema"><input type="checkbox" id="rkOn" ${state.cfg.ranking?'checked':''}><span>Aparecer en el ranking del grupo (se comparten tu XP, casos y precisión)</span></label><div id="rkList"><p class="ref">Cargando…</p></div>`;
    $('#rkOn').onchange=async e=>{
      if(e.target.checked&&USER.pideNombre&&!USER.nombre()){const n=prompt('Tu nombre o apodo para el ranking');if(!n||!n.trim()){e.target.checked=false;return}try{await USER.setNombre(n)}catch(x){toast('No se pudo guardar tu nombre');e.target.checked=false;return}}
      state.cfg.ranking=e.target.checked;save();if(!e.target.checked){try{await DB.doc(`ranking/${UID}`).delete()}catch(x){}}setTimeout(renderProg,1800)};
    try{const q=await DB.collection('ranking').orderBy('xp','desc').limit(30).get();
      const ids=q.docs.map(d=>d.id);let ps={};try{ps=await USER.profiles(ids)}catch(x){}
      $('#rkList').innerHTML=q.empty?'<p class="ref">Nadie se ha unido todavía.</p>':`<ol class="rank">${q.docs.map((d,i)=>{const r=d.data(),nm=(ps[d.id]&&ps[d.id].name)||'Compañero';return`<li class="${d.id===UID?'yo':''}"><span class="pos">${i+1}</span><span class="nm"></span><b>${fmt(r.xp||0)} XP</b><em>NV ${r.nivel||1} · ${r.casos||0} casos · ${r.prec||0} %</em></li>`}).join('')}</ol>`;
      $('#rkList').querySelectorAll('.nm').forEach((el,i)=>{const id=q.docs[i].id;el.textContent=((ps[id]&&ps[id].name)||'Compañero')+(id===UID?' (tú)':'')});
    }catch(e){$('#rkList').innerHTML='<p class="ref">No se pudo cargar el ranking. '+(DB.modo==='web'?'Revisa tu conexión a internet.':'Para escribir en él necesitas acceso de Colaborador a la página.')+'</p>'}
  }
}
function porEtapa(){
  const tot={};Object.entries(state.qs).forEach(([id,v])=>{const e=etapaDe({id});tot[e]=tot[e]||{n:0,ok:0};tot[e].n+=v.n;tot[e].ok+=v.ok});
  if(state.qs.pes){tot.Dx={...state.qs.pes}}
  return ETAPAS.filter(([k])=>tot[k]).map(([k,n])=>{const p=Math.round(tot[k].ok/tot[k].n*100);return`<div class="barra"><span>${k} · ${n}</span><div class="bar"><i class="${p>=80?'ok':p>=60?'mid':'bad'}" style="width:${p}%"></i></div><b>${p} %</b><em>${tot[k].ok}/${tot[k].n}</em></div>`}).join('')||'<p class="ref">Sin datos aún.</p>';
}
function openProg(){$('#prog').hidden=false;renderProg();syncPause()}
$('#btnProg').addEventListener('click',openProg);$('#pClose').addEventListener('click',()=>{$('#prog').hidden=true;syncPause()});
$('#pTabs').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(b){pTab=b.dataset.p;renderProg()}});

/* ---------- 11. Tablet (con modo examen) ---------- */
const TT=[['ene','Energía'],['pes','Pesos'],['mac','Macros'],['smae','SMAE'],['ren','Renal'],['hep','Hepático'],['ges','Gestación'],['ped','Pediatría'],['zped','Puntaje Z'],['ger','Geriatría'],['onc','Oncología'],['dep','Deporte']];
let tTab='ene';
const tv={sexo:'M',edad:40,peso:70,talla:170,pal:1.55,estres:1,cr:1.0,uacr:20,asc:'ausente',edema:'ausente',kcal:2000,ref:70,prot:1.6,cho:5,ing:2500,eee:600,mlg:55,pre:70,post:68.8,liq:0.6,orina:0,horas:1.5,ast:40,alt:40,plt:220,bili:1,alb:4,inr:1,enc:'ausente',glu:95,ins:10,pesoPre:60,sdg:20,ar:50,hab:70,act:65,meses:24,pz:12,tz:86};
const SEXO=[['M','Hombre'],['F','Mujer']];
function fld(id,label,opts){const v=tv[id];
  if(opts)return`<label class="field">${label}<select id="t-${id}">${opts.map(([val,txt])=>`<option value="${val}" ${String(v)===String(val)?'selected':''}>${txt}</option>`).join('')}</select></label>`;
  return`<label class="field">${label}<input id="t-${id}" type="number" inputmode="decimal" step="any" value="${v}"></label>`}
const outs=a=>`<div class="out">${a.map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
const tbl=(h,rows)=>`<div class="tblwrap"><table class="labs"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const formula=t=>`<div class="formula">${t}</div>`;
const T_GES=tbl(['IMC pregestacional','Ganancia total (IOM 2009)'],[['<18.5','12.5–18 kg'],['18.5–24.9','11.5–16 kg'],['25–29.9','7–11.5 kg'],['≥30','5–9 kg']])+'<p class="ref">Energía adicional (IOM): 1.er trimestre +0 · 2.º +340 · 3.er +452 kcal/d. Lactancia: 0–6 m +330 · 7–12 m +400 kcal/d.</p>';
const T_PED=tbl(['Indicador OMS','Corte'],[['IMC/edad 5–19 años','>+1 sobrepeso · >+2 obesidad · <−2 delgadez'],['Peso/talla 0–5 años','<−2 aguda moderada · <−3 aguda grave'],['Talla/edad','<−2 talla baja · <−3 severa'],['Perímetro braquial 6–59 m','11.5–12.4 moderada · <11.5 grave'],['Hb 6–59 meses','<11.0 anemia; 10.0–10.9 leve; 7.0–9.9 moderada; <7 grave']]);
const T_MNA=tbl(['MNA-SF','Puntos'],[['A. Ingesta en 3 meses','0 grave · 1 moderada · 2 sin cambio'],['B. Pérdida de peso en 3 meses','0 >3 kg · 1 no sabe · 2 1–3 kg · 3 sin pérdida'],['C. Movilidad','0 cama/sillón · 1 sin salir de casa · 2 sale'],['D. Enfermedad aguda o estrés','0 sí · 2 no'],['E. Neuropsicológico','0 demencia/depresión grave · 1 leve · 2 sin problema'],['F. IMC','0 <19 · 1 19–<21 · 2 21–<23 · 3 ≥23']])+'<p class="ref">Total: 12–14 normal · 8–11 riesgo · 0–7 malnutrición. EWGSOP2: prensión &lt;27 kg H / &lt;16 kg M; IMMA &lt;7.0 H / &lt;5.5 M kg/m²; marcha ≤0.8 m/s.</p>';
const T_ONC=tbl(['Tiempo','Significativa','Grave'],[['1 semana','1–2 %','>2 %'],['1 mes','5 %','>5 %'],['3 meses','7.5 %','>7.5 %'],['6 meses','10 %','>10 %']])+'<p class="ref">Blackburn. Caquexia (Fearon 2011): &gt;5 % en 6 m; o IMC &lt;20 y &gt;2 %; o sarcopenia y &gt;2 %.</p>';
const T_SMAE=()=>tbl(['Grupo (1 equivalente)','HC g','Prot g','Líp g','kcal'],SMAE.map(s=>[s.n,s.hc,s.p,s.l,s.kcal]))+`<h3 class="sec" style="margin-top:12px">Alimentos frecuentes</h3>`+tbl(['Alimento','Cantidad','Grupo','Equiv.'],ALIM_ESTRUCT.map(a=>[a.n,fmtCant(a.c,a.u),SMAE_K[a.g].n,a.e]))+'<p class="ref">Sistema Mexicano de Alimentos Equivalentes, 4.ª ed. (valores redondeados).</p>';
/* Tablas de interpretación (valores que reporta laboratorio o el médico tratante) */
const T_REN=tbl(['TFG (mL/min/1.73 m²)','Categoría KDIGO'],[['≥90','G1'],['60–89','G2'],['45–59','G3a'],['30–44','G3b'],['15–29','G4'],['<15','G5']])
  +tbl(['Albúmina/creatinina urinaria','Categoría'],[['<30 mg/g','A1'],['30–300 mg/g','A2'],['>300 mg/g','A3']])
  +'<p class="ref">La TFG estimada (CKD-EPI 2021) la reporta el laboratorio; tu tarea es interpretarla. Proteína KDOQI 2020: ERC 3–5 sin diálisis y sin diabetes 0.55–0.6 g/kg (o 0.28–0.43 + cetoanálogos); con diabetes 0.6–0.8 g/kg; hemodiálisis/diálisis peritoneal 1.0–1.2 g/kg. Energía 25–35 kcal/kg.</p>';
const T_HEP=tbl(['FIB-4 (reportado)','Interpretación'],[['<1.3','Riesgo bajo de fibrosis avanzada'],['1.3–2.67','Indeterminado · requiere elastografía'],['>2.67','Riesgo alto de fibrosis avanzada']])
  +tbl(['Child-Pugh (reportado)','Puntos','Implicación nutricia'],[['A','5–6','Compensada · tamizaje y dieta habitual saludable'],['B','7–9','Descompensación significativa · alto riesgo de desnutrición'],['C','10–15','Descompensada · desnutrición casi universal; colación nocturna']])
  +'<p class="ref">ESPEN/EASL 2019: energía 35 kcal/kg, proteína 1.2–1.5 g/kg, colación nocturna con hidratos complejos; no restringir proteína en encefalopatía. HOMA-IR &gt;2.5 sugiere resistencia a la insulina (corte variable por población).</p>';
const TABS={
  ene:{f:()=>[fld('sexo','Sexo',SEXO),fld('edad','Edad (años)'),fld('peso','Peso (kg)'),fld('talla','Talla (cm)'),fld('pal','Factor de actividad'),fld('estres','Factor de estrés')],
    o:()=>{const m=Clin.mifflin(tv.sexo,tv.peso,tv.talla,tv.edad),h=Clin.hb(tv.sexo,tv.peso,tv.talla,tv.edad);
      return outs([['GEB Mifflin-St Jeor',fmt(Math.round(m))+' kcal'],['GEB Harris-Benedict',fmt(Math.round(h))+' kcal'],['GET (Mifflin)',fmt(Math.round(m*tv.pal*tv.estres))+' kcal'],['GET (Harris-B.)',fmt(Math.round(h*tv.pal*tv.estres))+' kcal']])},
    ref:()=>formula('Mifflin-St Jeor: 10·peso(kg) + 6.25·talla(cm) − 5·edad + 5 (H) / − 161 (M)')+formula('Harris-Benedict: H 66.5 + 13.75·P + 5.003·T − 6.755·E · M 655.1 + 9.563·P + 1.850·T − 4.676·E')+formula('GET = GEB × factor de actividad × factor de estrés')+'<p class="ref">Factor orientativo: sedentario 1.2 · ligero 1.375 · moderado 1.55 · alto 1.725 · atleta 1.9–2.2.</p>'},
  pes:{f:()=>[fld('sexo','Sexo',SEXO),fld('peso','Peso actual (kg)'),fld('talla','Talla (cm)'),fld('asc','Ascitis',[['ausente','Ausente'],['leve','Leve (−5 %)'],['moderada','Moderada (−10 %)'],['severa','A tensión (−15 %)']]),fld('edema','Edema bilateral',[['ausente','Ausente'],['leve','Presente (−5 %)']])],
    o:()=>{const hm=tv.talla/100,ibw=Clin.hamwi(tv.sexo,tv.talla),ps=Clin.pesoSeco(tv.peso,tv.asc,tv.edema);
      return outs([['IMC',r1(Clin.imc(tv.peso,hm),1)],['Peso ideal Hamwi',r1(ibw,1)+' kg'],['Peso ajustado (0.25)',r1(Clin.adjusted(ibw,tv.peso),1)+' kg'],['Peso seco (EASL)',r1(ps,1)+' kg']])},
    ref:()=>formula('IMC = peso(kg) ÷ talla(m)²')+formula('Hamwi: H 48 kg + 2.7 kg por pulgada sobre 60 · M 45.5 kg + 2.27 kg por pulgada (1 pulgada = 2.54 cm)')+formula('Peso ajustado = PI + 0.25 × (peso actual − PI)')+formula('Peso seco (EASL 2019): ascitis leve −5 %, moderada −10 %, a tensión −15 %; edema bilateral −5 % adicional')},
  mac:{f:()=>[fld('kcal','Energía (kcal)'),fld('ref','Peso de referencia (kg)'),fld('prot','Proteína (g/kg)'),fld('cho','Hidratos (g/kg)')],
    o:()=>{const p=tv.prot*tv.ref,c=tv.cho*tv.ref,gr=Math.max(0,(tv.kcal-4*p-4*c)/9),pc=x=>tv.kcal?Math.round(x/tv.kcal*100):0;
      return outs([['Proteína',`${Math.round(p)} g · ${pc(4*p)} %`],['Hidratos',`${Math.round(c)} g · ${pc(4*c)} %`],['Lípidos (resto)',`${Math.round(gr)} g · ${pc(9*gr)} %`]])},
    ref:()=>formula('Hidratos 4 kcal/g · Proteína 4 kcal/g · Lípidos 9 kcal/g')+formula('g = kcal × % ÷ kcal por gramo')},
  smae:{f:()=>[],o:T_SMAE,ref:T_SMAE},
  /* Renal: la TFG la reporta el laboratorio; el nutriólogo la interpreta (estadio KDIGO) y ajusta la prescripción. */
  ren:{f:()=>[],o:()=>T_REN,ref:()=>T_REN},
  /* Hepático: FIB-4 y Child-Pugh los reporta hepatología; sólo se calcula HOMA-IR (cribado metabólico del nutriólogo). */
  hep:{f:()=>[fld('glu','Glucosa (mg/dL)'),fld('ins','Insulina (µU/mL)')],
    o:()=>outs([['HOMA-IR',r1(Clin.homa(tv.glu,tv.ins),1)]])+T_HEP,
    ref:()=>formula('HOMA-IR = glucosa (mg/dL) × insulina (µU/mL) ÷ 405')+T_HEP},
  ges:{f:()=>[fld('pesoPre','Peso pregestacional (kg)'),fld('talla','Talla (cm)'),fld('sdg','Semanas de gestación')],
    o:()=>outs([['IMC pregestacional',r1(Clin.imc(tv.pesoPre,tv.talla/100),1)],['Trimestre',ORD[Clin.trimestre(tv.sdg)]]])+T_GES,ref:()=>T_GES+'<p class="ref">Trimestres: &lt;14 SDG, 14–27, ≥28.</p>'},
  ped:{f:()=>[fld('peso','Peso (kg)')],o:()=>outs([['Holliday-Segar',fmt(Math.round(Clin.holliday(tv.peso)))+' mL/d']])+T_PED,
    ref:()=>formula('Holliday-Segar: 100 mL/kg (primeros 10 kg) + 50 mL/kg (siguientes 10) + 20 mL/kg (resto)')+T_PED},
  zped:{f:()=>[fld('sexo','Sexo',SEXO),fld('meses','Edad (meses)'),fld('pz','Peso (kg)'),fld('tz','Talla/longitud (cm)')],
    o:()=>{const m=Math.round(tv.meses),r=[];
      if(m>=0&&m<=228)r.push(['Talla/edad',`Z ${r1(Zoms.tallaEdad(tv.sexo,m,tv.tz),2)}`]);
      if(m<=60)r.push(['Peso/edad',`Z ${r1(Zoms.pesoEdad(tv.sexo,m,tv.pz),2)}`]);
      if(m<=60&&tv.tz>=45&&tv.tz<=120)r.push([m<24?'Peso/longitud':'Peso/talla',`Z ${r1(Zoms.pesoTalla(tv.sexo,m,tv.tz,tv.pz),2)}`]);
      if(m>60)r.push(['IMC/edad',`Z ${r1(Zoms.imcEdad(tv.sexo,m,tv.pz/Math.pow(tv.tz/100,2)),2)}`]);
      return outs(r)+'<p class="ref">Tablas LMS oficiales OMS: estándares 0–5 años y referencia 2007 (5–19 años).</p>'},
    ref:()=>formula('Z = [(X ÷ M)<sup>L</sup> − 1] ÷ (L × S), con L, M y S de la tabla OMS para la edad (o talla) y el sexo')+'<p class="ref">En modo examen usa la gráfica o el software de crecimiento; aquí sólo se muestra la fórmula.</p>'},
  ger:{f:()=>[fld('sexo','Sexo',SEXO),fld('edad','Edad (años)'),fld('ar','Altura de rodilla (cm)')],
    o:()=>outs([['Talla Mendoza-Núñez (mexicanos)',r1(Clin.mendoza(tv.sexo,tv.ar,tv.edad),1)+' cm'],['Talla Chumlea',r1(Clin.chumlea(tv.sexo,tv.ar,tv.edad),1)+' cm']])+T_MNA,
    ref:()=>formula('Mendoza-Núñez (2002): H 52.6 + 2.17·AR · M 73.7 + 1.99·AR − 0.23·edad')+formula('Chumlea (1985): H 64.19 − 0.04·edad + 2.02·AR · M 84.88 − 0.24·edad + 1.83·AR')+T_MNA},
  onc:{f:()=>[fld('hab','Peso habitual (kg)'),fld('act','Peso actual (kg)')],o:()=>outs([['% pérdida de peso',r1(Clin.pctPerdida(tv.hab,tv.act),1)+' %']])+T_ONC,
    ref:()=>formula('% pérdida = (peso habitual − peso actual) ÷ peso habitual × 100')+T_ONC},
  dep:{f:()=>[fld('ing','Ingesta (kcal/d)'),fld('eee','Gasto del ejercicio (kcal/d)'),fld('mlg','Masa libre de grasa (kg)'),fld('pre','Peso pre (kg)'),fld('post','Peso post (kg)'),fld('liq','Líquido ingerido (L)'),fld('orina','Orina (L)'),fld('horas','Duración (h)')],
    o:()=>{const ea=(tv.ing-tv.eee)/(tv.mlg||1),loss=tv.pre-tv.post,rate=(loss+tv.liq-tv.orina)/(tv.horas||1);
      return outs([['Disponibilidad energética',r1(ea,1)+' kcal/kg MLG'],['Pérdida de peso',r1(loss,2)+' kg · '+r1(loss/(tv.pre||1)*100,1)+' %'],['Tasa de sudoración',r1(rate,2)+' L/h'],['Reposición 125–150 %',`${r1(loss*1.25,2)}–${r1(loss*1.5,2)} L`]])},
    ref:()=>formula('Disponibilidad energética = (ingesta − gasto del ejercicio) ÷ MLG · &lt;30 baja · ≥45 óptima')+formula('Tasa de sudoración = (peso pre − post + líquido − orina) ÷ horas · reponer 125–150 % de lo perdido')}
};
const enExamen=()=>state.cfg.tabletExamen&&current&&!current.done&&!$('#caseSheet').hidden;
function renderTablet(){
  const ex=enExamen();
  $('#tTabs').innerHTML=TT.map(([id,n])=>`<button class="tab" role="tab" data-tt="${id}" aria-selected="${id===tTab}">${n}</button>`).join('');
  if(ex){$('#tBody').innerHTML=`<p class="exam">Modo examen · la tablet muestra fórmulas y tablas, pero no calcula. Puedes desactivarlo en Ajustes.</p><div class="calc">${TABS[tTab].ref()}</div>`}
  else{const fs=TABS[tTab].f();$('#tBody').innerHTML=`<div class="calc">${fs.length?`<div class="fields">${fs.join('')}</div>`:''}<div id="tOut"></div></div>`;$('#tOut').innerHTML=TABS[tTab].o()}
  $('#tFill').disabled=!current||ex;$('#tFill').hidden=ex;
  $('#tSub').textContent=ex?'Modo examen':current?`Paciente activo: ${current.paciente.nombre}`:'Calculadoras y tablas de referencia';
}
$('#tBody').addEventListener('input',e=>{if(enExamen())return;const id=(e.target.id||'').replace('t-','');if(!(id in tv))return;tv[id]=e.target.tagName==='SELECT'?e.target.value:(parseFloat(e.target.value)||0);const o=$('#tOut');if(o)o.innerHTML=TABS[tTab].o()});
$('#tTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tt]');if(b){tTab=b.dataset.tt;renderTablet()}});
$('#tFill').addEventListener('click',()=>{if(!current||enExamen())return;const p=current.prefill;
  Object.assign(tv,{sexo:p.sexo,peso:p.peso,talla:p.talla,pre:p.peso,ref:p.ref||p.peso,pesoPre:p.peso,pz:p.peso,tz:p.talla});if(p.edad)tv.edad=p.edad;
  ['cr','asc','edema','ast','alt','plt','bili','alb','inr','mlg','ing','eee','ar'].forEach(k=>{if(p[k]!==undefined)tv[k]=p[k]});
  renderTablet();toast('Datos básicos del paciente cargados')});
function openTablet(){$('#tablet').hidden=false;renderTablet();syncPause()}
$('#btnTab').addEventListener('click',openTablet);$('#tClose').addEventListener('click',()=>{$('#tablet').hidden=true;syncPause()});
function closeTop(){if(!$('#fb').hidden){$('#fb').hidden=true;if(current&&current.partida)Partida.leyendo(false)}else if(!$('#tablet').hidden)$('#tablet').hidden=true;else if(!$('#prog').hidden)$('#prog').hidden=true;else if(!$('#party').hidden){Partida.cerrar();return}else if(!$('#cfg').hidden){closeCfg();return}else if(!$('#caseSheet').hidden){closeCase();return}syncPause()}

/* ---------- 12. Arranque ---------- */
load();addEventListener('resize',resize);resize();hud();onZone(zoneAt(14,7));
if(!state.cfg.visto)openCfg();
requestAnimationFrame(loop);
iniciarNube();
