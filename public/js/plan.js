"use strict";
/* =====================================================================
   plan.js — Plan de alimentación con SMAE (etapa I, al cerrar el caso)
   1. Requerimiento: el alumno propone energía y % de proteína, lípidos e
      hidratos (suman 100). Se valida aparte que caiga en el rango clínico
      del caso (rangosDe en fases.js). Un plan que cuadra al 100 % sobre un
      requerimiento clínicamente erróneo NO se aprueba.
   2. Equivalentes por tiempo de comida: matriz grupo × (Desayuno, Col. AM,
      Comida, Col. PM, Cena) con kcal y % por tiempo al pie.
   3. Adecuación en vivo con barras (banda 95–105 % sombreada) y "grupo
      culpable" resaltado cuando un macro se sale.
   Puntaje: 70 % precisión del plan + 30 % pertinencia del requerimiento.
   Requiere: core.js (SMAE), fases.js (rangosDe), juego.js (current, gainXp…)
   ===================================================================== */
const Plan=(()=>{
  const TIEMPOS=[['d','Desayuno'],['am','Col. AM'],['c','Comida'],['pm','Col. PM'],['n','Cena']];
  const MAC=[['kcal','Energía','kcal'],['p','Proteína','g'],['l','Lípidos','g'],['hc','Hidratos','g']];
  const KC={p:4,l:9,hc:4};
  const XP_PLAN=60,PAR=480;

  /* ---------- cálculos ---------- */
  const eqGrupo=(eq,k)=>TIEMPOS.reduce((s,[t])=>s+(+((eq[t]||{})[k])||0),0);
  function totales(eq){const t={kcal:0,hc:0,p:0,l:0};SMAE.forEach(s=>{const n=eqGrupo(eq,s.k);t.kcal+=n*s.kcal;t.hc+=n*s.hc;t.p+=n*s.p;t.l+=n*s.l});return t}
  const kcalTiempo=(eq,t)=>SMAE.reduce((s,g)=>s+(+((eq[t]||{})[g.k])||0)*g.kcal,0);
  const metas=r=>({kcal:r.kcal,p:Math.round(r.kcal*r.pp/100/4),l:Math.round(r.kcal*r.pl/100/9),hc:Math.round(r.kcal*r.phc/100/4)});
  const pct=(a,b)=>b?Math.round(a/b*100):0;
  const dentro=v=>v>=95&&v<=105;
  const precMacro=v=>dentro(v)?1:Math.max(0,1-(Math.abs(v-100)-5)/20);

  /* Pertinencia clínica del requerimiento */
  function evalReq(c,r){
    const rg=rangosDe(c),ref=rg.ref,pG=Math.round(r.kcal*r.pp/100/4);
    const kOk=r.kcal>=rg.kcal[0]&&r.kcal<=rg.kcal[1],pOk=pG>=rg.prot[0]&&pG<=rg.prot[1];
    const lOk=r.pl>=20&&r.pl<=40,hOk=r.phc>=35&&r.phc<=65;
    const score=r1(0.4*kOk+0.4*pOk+0.1*lOk+0.1*hOk,2);
    const msg=[];
    const kk=x=>r1(x/ref,1);
    if(!kOk)msg.push(`<b>Energía ${fmt(r.kcal)} kcal (${kk(r.kcal)} kcal/kg):</b> el rango clínico de este caso es ${fmt(rg.kcal[0])}–${fmt(rg.kcal[1])} kcal (${kk(rg.kcal[0])}–${kk(rg.kcal[1])} kcal/kg de ${ref} kg). ${r.kcal<rg.kcal[0]?'Un aporte menor al requerimiento obliga a usar reservas: primero glucógeno, luego grasa y proteína muscular (gluconeogénesis a partir de aminoácidos).':'El excedente de energía se almacena como triglicéridos en tejido adiposo e hígado; en pacientes críticos o desnutridos, además, la sobrealimentación aumenta la producción de CO₂ y la hiperglucemia.'}`);
    if(!pOk)msg.push(`<b>Proteína ${pG} g (${kk(pG)} g/kg):</b> el rango del caso es ${rg.prot[0]}–${rg.prot[1]} g (${kk(rg.prot[0])}–${kk(rg.prot[1])} g/kg). ${pG<rg.prot[0]?'Sin proteína suficiente el balance nitrogenado es negativo: el músculo cede aminoácidos para síntesis de proteínas de fase aguda y gluconeogénesis.':'El exceso se desamina: el nitrógeno sale como urea (más carga renal) y el esqueleto de carbono se oxida o se convierte en glucosa o grasa; no aumenta la síntesis muscular por arriba de cierto umbral.'}`);
    if(!lOk)msg.push(`<b>Lípidos ${r.pl} %:</b> fuera de 20–40 %. ${r.pl<20?'Con menos de 20 % se compromete el aporte de ácidos grasos esenciales y la absorción de vitaminas liposolubles, y baja mucho la densidad energética.':'Por arriba de 40 % suele aumentar la grasa saturada y desplazar hidratos que el músculo necesita.'}`);
    if(!hOk)msg.push(`<b>Hidratos ${r.phc} %:</b> fuera de 35–65 %. ${r.phc<35?'Con muy pocos hidratos el cerebro y el eritrocito dependen de gluconeogénesis a partir de proteína.':'Un exceso de hidratos eleva la glucemia posprandial y la lipogénesis hepática.'}`);
    if(rg.nota)msg.push(`<span class="ref">${rg.nota}</span>`);
    return{score,ok:kOk&&pOk,kOk,pOk,lOk,hOk,pG,rg,msg};
  }

  /* Grupo culpable del desbalance de un macro */
  function culpable(eq,k,dir){
    if(k==='kcal')return null;
    if(dir==='alto'){let best=null,v=0;SMAE.forEach(s=>{const x=eqGrupo(eq,s.k)*s[k];if(x>v){v=x;best=s}});return best}
    // déficit: grupo con mayor densidad de ese macro por kcal
    let best=null,d=0;SMAE.forEach(s=>{const x=s[k]*KC[k]/s.kcal;if(x>d){d=x;best=s}});return best;
  }
  function diagnostico(eq,mt){
    const t=totales(eq),out=[];
    const pc={};MAC.forEach(([k])=>pc[k]=pct(t[k],mt[k]));
    MAC.forEach(([k,n])=>{if(dentro(pc[k]))return;const dir=pc[k]<95?'bajo':'alto';
      let kk=k;if(k==='kcal'){kk=['p','l','hc'].reduce((a,b)=>Math.abs(pc[b]-100)>Math.abs(pc[a]-100)?b:a)}
      const dd=k==='kcal'?(pc[kk]<100?'bajo':'alto'):dir;
      const g=culpable(eq,kk,dd);
      out.push({k,n,v:pc[k],dir,g,via:k==='kcal'?kk:null})});
    return out;
  }
  const NM={p:'proteína',l:'lípidos',hc:'hidratos'};
  const textoDiag=d=>{const gN=d.g?`<b>${d.g.n}</b>`:'';
    if(d.k==='kcal')return`<b>Energía ${d.v} %:</b> la desviación viene sobre todo de ${NM[d.via]}. ${d.g?`Revisa ${gN}.`:''}`;
    return d.dir==='alto'?`<b>${d.n} ${d.v} %:</b> el grupo que más ${NM[d.k]} aporta es ${gN}; redúcelo primero.`:`<b>${d.n} ${d.v} %:</b> el grupo con más ${NM[d.k]} por kilocaloría es ${gN}; agrégalo para subir ${NM[d.k]} sin disparar la energía.`};

  /* ---------- UI ---------- */
  function iniciar(c){
    const eq={};TIEMPOS.forEach(([t])=>eq[t]={});
    c.ui.plan={fase:'req',req:{kcal:'',pp:'',pl:'',phc:''},eq,intentos:0,t0:Date.now(),msg:''};
  }
  function render(c){
    const u=c.ui,sec=$('#planSec');if(!sec||!u.plan)return;
    const P=u.plan;
    if(P.fase==='req'){renderReq(c,sec);return}
    renderEq(c,sec);
  }
  function renderReq(c,sec){
    const P=c.ui.plan,r=P.req,rg=rangosDe(c);
    const suma=(+r.pp||0)+(+r.pl||0)+(+r.phc||0);
    sec.innerHTML=`<h3 class="sec">I · Plan de alimentación · 1. Requerimiento</h3>
      <p style="margin:0 0 8px">Calcula el requerimiento de este paciente y distribúyelo en macronutrientes. Peso de referencia sugerido: <b>${rg.ref} kg</b>. El plan sólo se aprueba si tu requerimiento es clínicamente pertinente para el caso.</p>
      <div class="fields">
        <label class="field"><span>Energía (kcal/d)</span><input id="rqK" inputmode="numeric" value="${r.kcal}"></label>
        <label class="field"><span>Proteína (%)</span><input id="rqP" inputmode="decimal" value="${r.pp}"></label>
        <label class="field"><span>Lípidos (%)</span><input id="rqL" inputmode="decimal" value="${r.pl}"></label>
        <label class="field"><span>Hidratos (%)</span><input id="rqH" inputmode="decimal" value="${r.phc}"></label>
      </div>
      <p class="ref" id="rqSum">Suma: ${suma||0} %${r.kcal&&r.pp?` · proteína = ${Math.round(r.kcal*r.pp/100/4)} g (${r1(r.kcal*r.pp/100/4/rg.ref,1)} g/kg)`:''}</p>
      <div id="rqMsg">${P.reqMsg||''}</div>
      <div class="rowbtn"><button class="btn primary" id="rqOk">Confirmar requerimiento</button></div>`;
    const leer=()=>{r.kcal=parseNum($('#rqK').value)||'';r.pp=parseNum($('#rqP').value)||'';r.pl=parseNum($('#rqL').value)||'';r.phc=parseNum($('#rqH').value)||'';
      const s=(+r.pp||0)+(+r.pl||0)+(+r.phc||0);$('#rqSum').textContent=`Suma: ${r1(s,1)} %${r.kcal&&r.pp?` · proteína = ${Math.round(r.kcal*r.pp/100/4)} g (${r1(r.kcal*r.pp/100/4/rg.ref,1)} g/kg)`:''}`};
    ['#rqK','#rqP','#rqL','#rqH'].forEach(id=>$(id).addEventListener('input',leer));
    $('#rqOk').onclick=()=>{leer();
      if(!(r.kcal>0&&r.pp>0&&r.pl>0&&r.phc>0)){toast('Completa energía y los tres porcentajes');return}
      if(Math.abs(r.pp+r.pl+r.phc-100)>0.5){toast('Los porcentajes deben sumar 100');return}
      const ev=evalReq(c,r);P.reqEval=ev;P.reqIntentos=(P.reqIntentos||0)+1;
      P.reqMsg=ev.msg.length?`<div class="hint">${ev.msg.map(m=>`<p style="margin:0 0 6px">${m}</p>`).join('')}</div>`:'';
      if(!ev.ok){P.reqMsg+=`<p class="ref">Corrige el requerimiento: con este valor un plan "perfecto" seguiría siendo clínicamente incorrecto.</p>`;renderReq(c,sec);return}
      P.fase='eq';P.metas=metas(r);P.msg=ev.msg.length?`<div class="hint">${ev.msg.map(m=>`<p style="margin:0 0 6px">${m}</p>`).join('')}</div>`:'';save();renderEq(c,sec)};
  }
  function filaBarras(t,mt){
    return MAC.map(([k,n,un])=>{const v=pct(t[k],mt[k]),w=Math.min(130,v);
      return`<div class="pbar" data-mac="${k}"><span>${n}</span><div class="pb"><i class="band"></i><b class="${dentro(v)?'ok':'bad'}" style="width:${w/1.3}%"></b></div><em>${v} %</em><small>${Math.round(t[k])}/${mt[k]} ${un}</small></div>`}).join('');
  }
  function renderEq(c,sec){
    const P=c.ui.plan,mt=P.metas,ro=P.ok||P.cerrado;
    sec.innerHTML=`<h3 class="sec">I · Plan de alimentación · 2. Equivalentes por tiempo</h3>
      <div class="out"><div><span>Energía</span><b>${fmt(mt.kcal)} kcal</b></div><div><span>Proteína</span><b>${mt.p} g · ${P.req.pp} %</b></div><div><span>Lípidos</span><b>${mt.l} g · ${P.req.pl} %</b></div><div><span>Hidratos</span><b>${mt.hc} g · ${P.req.phc} %</b></div></div>
      ${ro?'':'<p class="ref" style="margin:6px 0">Tu requerimiento quedó dentro del rango clínico. <button class="btn ghost" id="rqEdit">Cambiar requerimiento</button></p>'}
      <div class="pbars" id="pBars"></div>
      <div class="tblwrap"><table class="labs plan matriz"><thead><tr><th>Grupo</th>${TIEMPOS.map(([,n])=>`<th>${n}</th>`).join('')}<th>Total</th></tr></thead><tbody>
      ${SMAE.map(s=>`<tr data-g="${s.k}"><td>${s.n}</td>${TIEMPOS.map(([t])=>{const v=(P.eq[t]||{})[s.k];return`<td><input class="eqin" data-t="${t}" data-k="${s.k}" type="number" inputmode="decimal" min="0" step="0.5" value="${v||''}" ${ro?'disabled':''} aria-label="${s.n}, ${t}"></td>`}).join('')}<td class="v tot"></td></tr>`).join('')}
      </tbody><tfoot><tr><th>kcal</th>${TIEMPOS.map(([t])=>`<th class="v" data-kt="${t}"></th>`).join('')}<th class="v" id="kTot"></th></tr><tr><th>% del día</th>${TIEMPOS.map(([t])=>`<th class="v" data-pt="${t}"></th>`).join('')}<th></th></tr></tfoot></table></div>
      <div id="pDiag"></div><div id="planMsg">${P.msg||''}</div>
      ${ro?'':`<div class="rowbtn"><button class="btn primary" id="planVal">Validar plan</button>${P.intentos>=3?'<button class="btn" id="planEnt">Entregar con puntaje parcial</button>':''}</div>`}`;
    const actualizar=()=>{
      const t=totales(P.eq);$('#pBars').innerHTML=filaBarras(t,mt);
      sec.querySelectorAll('tr[data-g]').forEach(tr=>{tr.querySelector('.tot').textContent=r1(eqGrupo(P.eq,tr.dataset.g),1)||'';tr.classList.remove('culp')});
      TIEMPOS.forEach(([tt])=>{const k=kcalTiempo(P.eq,tt);sec.querySelector(`[data-kt="${tt}"]`).textContent=Math.round(k);sec.querySelector(`[data-pt="${tt}"]`).textContent=t.kcal?Math.round(k/t.kcal*100)+' %':''});
      $('#kTot').textContent=Math.round(t.kcal);
      const dg=diagnostico(P.eq,mt);
      if(t.kcal>0){dg.forEach(d=>{if(d.g){const tr=sec.querySelector(`tr[data-g="${d.g.k}"]`);if(tr)tr.classList.add('culp')}});
        $('#pDiag').innerHTML=dg.length?`<div class="note">${dg.map(d=>`<p style="margin:0 0 4px">${textoDiag(d)}</p>`).join('')}</div>`:'<p class="ref" style="color:var(--ok)">Todos los macronutrientes están entre 95 y 105 %.</p>'}
      else $('#pDiag').innerHTML='';
    };
    actualizar();
    sec.querySelectorAll('.eqin').forEach(i=>i.addEventListener('input',()=>{(P.eq[i.dataset.t]=P.eq[i.dataset.t]||{})[i.dataset.k]=Math.max(0,parseNum(i.value)||0);actualizar()}));
    const ed=$('#rqEdit');if(ed)ed.onclick=()=>{P.fase='req';renderReq(c,sec)};
    const v=$('#planVal');if(v)v.onclick=()=>validar(c,false);
    const en=$('#planEnt');if(en)en.onclick=()=>validar(c,true);
  }
  function validar(c,entregar){
    const P=c.ui.plan,mt=P.metas,t=totales(P.eq);P.intentos++;
    const prec=r1(MAC.reduce((s,[k])=>s+precMacro(pct(t[k],mt[k])),0)/4,2);
    const pert=P.reqEval?P.reqEval.score:0;
    const todos=MAC.every(([k])=>dentro(pct(t[k],mt[k])));
    const score=r1(0.7*prec+0.3*pert,2);
    if(todos||entregar){
      P.ok=todos&&P.reqEval.ok;P.cerrado=true;P.score=score;
      const seg=(Date.now()-P.t0)/1000,perf=todos&&pert>=1;
      const bono=perf?Math.round(XP_PLAN*0.5*Math.max(0,1-seg/PAR)):0;
      const xp=Math.round(XP_PLAN*score)+bono;
      if(P.ok)state.planes=(state.planes||0)+1;
      gainXp(xp);toast(`+${xp} XP · plan ${Math.round(score*100)} %${bono?` · ⏱ +${bono}`:''}`,'xp');
      const tiempos=TIEMPOS.map(([tt,n])=>[n,t.kcal?Math.round(kcalTiempo(P.eq,tt)/t.kcal*100):0]);
      const desbal=tiempos.filter(([n,p])=>(/Col/.test(n)&&p>20)||(!/Col/.test(n)&&p>40));
      P.msg=`<div class="okbox"><b>${P.ok?'Plan aprobado':'Plan entregado'} · ${Math.round(score*100)} %</b> = 70 % precisión (${Math.round(prec*100)} %) + 30 % pertinencia del requerimiento (${Math.round(pert*100)} %)${P.intentos>1?` · ${P.intentos} intentos`:''}.
        ${desbal.length?`<br>Revisa el reparto: ${desbal.map(([n,p])=>`${n} concentra ${p} %`).join(', ')} de la energía; repartir en 3 comidas (25–35 %) y colaciones (10–15 %) mejora la saciedad y la respuesta glucémica.`:''}</div>`;
      save();render(c);return}
    const dg=diagnostico(P.eq,mt);
    P.msg=`<div class="hint">${dg.map(d=>`<p style="margin:0 0 4px">${textoDiag(d)}</p>`).join('')}</div>`;
    save();render(c);
  }
  return{iniciar,render,_evalReq:evalReq,_totales:totales,_diag:diagnostico};
})();
