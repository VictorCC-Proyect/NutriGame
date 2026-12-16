"use strict";
/* =====================================================================
   guia.js — bienvenida y primer caso guiado (≈1 minuto).
   Es un caso fijo de la sala gratis con 2 preguntas; no cuenta para
   estadísticas ni libreta. Después lleva a elegir nivel y temario.
   ===================================================================== */
const Guia=(()=>{
  const visto=()=>{state.cfg.guia=true;save()};
  function bienvenida(){$('#hola').hidden=false;syncPause();setTimeout(()=>$('#hSi').focus(),50)}
  function quitar(){$('#hola').hidden=true;syncPause()}
  function empezar(){
    quitar();if(current&&current.partida&&!current.done){toast('Termina primero el caso de tu clase');return}
    const S=SALAS.ncg;let c=null;
    for(let i=1;i<400&&!c;i++){
      const g=makeRng(i*7919),x=S.build(g,{tema:'dm2',dif:'basico',fix:null});
      Object.assign(x,{area:'ncg',tema:'dm2',areaName:S.nombre,guia:true});x.planObj=null;completarCaso(x,g);
      const ab=x.pool.find(q=>q.tipo==='abcd'),mc=x.pool.find(q=>q.id==='gluc');if(!ab||!mc)continue;
      const una=['A','B','C','D'].map(k=>ab.items.find(t=>t.category===k&&t.text.length<60));if(una.some(t=>!t))continue;
      ab.items=una;ab.enunciado='Cada dato del expediente tiene su lugar: A antropométrico, B bioquímico, C clínico o D dietético.';
      x.preguntas=[ab,mc];x.ui={step:0,results:[],scores:[],sel:{},t0:{},answered:false,xp:0,pista:{},plan:null};c=x;
    }
    if(!c){openCfg();return}
    current=c;cTab='exp';openCase();hud();
  }
  const T={exp:['1 de 4','Este es tu paciente. Lee el motivo, sus antecedentes y lo que come. Luego toca <b>Ver laboratorio</b>, abajo.'],
    lab:['2 de 4','Lo que sale marcado está fuera de rango. Cuando lo revises, toca <b>Ir a evaluación</b>.'],
    q0:['3 de 4','Toca la letra de cada dato y luego <b>Comprobar</b>. Puedes regresar al expediente cuando quieras, arriba.'],
    r0:['3 de 4','Siempre verás por qué. Toca <b>Siguiente pregunta</b>.'],
    q1:['4 de 4','Ahora diagnostica con el laboratorio. Si te atoras, usa la <b>pista</b> o la <b>tablet</b> con fórmulas.'],
    r1:['4 de 4','Así se aprende: responder y ver la razón. Toca <b>Cerrar evaluación</b>.']};
  function paso(){
    const k=$('#coach');if(!current||!current.guia||current.done){k.hidden=true;return}
    const u=current.ui,t=T[cTab==='eval'?(u.answered?'r':'q')+u.step:cTab];k.hidden=!t;
    if(t)k.innerHTML=`<b>${t[0]}</b><span>${t[1]}</span><button class="btn ghost" id="coachX">Saltar</button>`;
    const x=$('#coachX');if(x)x.onclick=()=>{current=null;visto();$('#caseSheet').hidden=true;k.hidden=true;syncPause();hud();openCfg()};
  }
  function fin(){visto();setTimeout(()=>{
    $('#cBody').innerHTML=`<div class="summary"><div><div class="big">¡Listo!</div><div class="psub">Ya sabes atender un paciente.</div></div>
      <section><h3 class="sec">Así sigue</h3><ul class="lista"><li>Camina por el hospital y entra a una sala para atender a otro paciente. Los pacientes cambian cada vez.</li><li>Tus errores se guardan en <b>Progreso → Libreta</b> para repasarlos.</li><li>En <b>Clase</b> aparecen las partidas y tareas de tu profesor.</li></ul></section>
      <div class="rowbtn"><button class="btn primary" id="gNivel">Elegir mi nivel</button><button class="btn" id="gMapa">Ir al hospital</button></div></div>`;
    const salir=()=>{current=null;state.cfg.visto=true;save();$('#caseSheet').hidden=true;syncPause();hud();onZone(lastZone)};
    $('#gNivel').onclick=()=>{salir();openCfg()};$('#gMapa').onclick=salir},0)}
  $('#hSi').addEventListener('click',empezar);
  $('#hNo').addEventListener('click',()=>{visto();quitar();if(!state.cfg.visto)openCfg()});
  $('#hEntrar').addEventListener('click',()=>{quitar();Cuenta.abrir()});
  return{bienvenida,empezar,paso,fin};
})();

/* ---------- Arranque de la página ---------- */
(async()=>{
  Partida.barra();$('#btnCta').textContent='Entrar';
  await Cuenta.iniciar();
  await Partida.init();
  const libre=sheets.every(s=>$(s).hidden);
  if(libre&&!state.cfg.guia&&!state.cfg.visto&&!state.casos)Guia.bienvenida();
})();
