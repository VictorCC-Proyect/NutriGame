"use strict";
/* =====================================================================
   core.js — utilidades, fórmulas clínicas, laboratorio, DSL de preguntas
   y registro de salas. Lo comparten todos los generadores y el motor.
   ===================================================================== */

/* ---------- 1. Niveles de dificultad ---------- */
const NIVELES=['basico','intermedio','avanzado'];
const NIVEL_N={basico:'Básico',intermedio:'Intermedio',avanzado:'Avanzado'};
const rank=n=>NIVELES.indexOf(n);
const XP_NIVEL={basico:30,intermedio:50,avanzado:70};

/* ---------- 2. Utilidades ---------- */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function makeRng(seed){
  const r=mulberry32(seed);
  return{
    rnd:(a,b)=>a+r()*(b-a),
    int:(a,b)=>Math.floor(a+r()*(b-a+1)),
    pick:arr=>arr[Math.floor(r()*arr.length)],
    chance:p=>r()<p,
    shuffle:arr=>{const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a},
    sample:(arr,n)=>{const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a.slice(0,n)}
  };
}
const r1=(x,d=1)=>Math.round(x*10**d)/10**d;
/* Cintura de adulto coherente con su IMC (relación lineal aproximada, ±4 cm) */
const cinturaAd=(g,sexo,imc)=>Math.round((sexo==='M'?2.5*imc+29.5:2.3*imc+28.5)+g.rnd(-4,4));
const r50=x=>Math.round(x/50)*50;
const fmt=n=>Number(n).toLocaleString('es-MX');
const joinEs=a=>a.length<2?(a[0]||''):a.slice(0,-1).join(', ')+' y '+a[a.length-1];
const ORD={1:'1.er',2:'2.º',3:'3.er'};
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

/* ---------- 3. Fórmulas clínicas ---------- */
const Clin={
  /** CKD-EPI 2021 sin coeficiente racial (mL/min/1.73 m²) */
  egfr(cr,age,sex){const k=sex==='F'?0.7:0.9,a=sex==='F'?-0.241:-0.302;
    const v=142*Math.pow(Math.min(cr/k,1),a)*Math.pow(Math.max(cr/k,1),-1.2)*Math.pow(0.9938,age);
    return sex==='F'?v*1.012:v;},
  /** Cockcroft-Gault (mL/min, no normalizado) — sólo para detectar el error típico */
  cockcroft:(cr,age,w,sex)=>((140-age)*w)/(72*cr)*(sex==='F'?0.85:1),
  gStage:g=>g>=90?'G1':g>=60?'G2':g>=45?'G3a':g>=30?'G3b':g>=15?'G4':'G5',
  aStage:u=>u<30?'A1':u<=300?'A2':'A3',
  mifflin:(sex,w,hcm,age)=>10*w+6.25*hcm-5*age+(sex==='M'?5:-161),
  hb:(sex,w,hcm,age)=>sex==='M'?66.5+13.75*w+5.003*hcm-6.755*age:655.1+9.563*w+1.850*hcm-4.676*age,
  imc:(w,hm)=>w/(hm*hm),
  hamwi(sex,hcm){const over=hcm/2.54-60;return sex==='M'?48+2.7*over:45.5+2.27*over},
  adjusted:(ibw,w)=>ibw+0.25*(w-ibw),
  /** Peso seco en cirrosis (EASL 2019) */
  pesoSeco(w,asc,edema){const p={ausente:0,leve:5,moderada:10,severa:15}[asc]||0;return w*(1-(p+(edema&&edema!=='ausente'?5:0))/100)},
  fib4:(age,ast,alt,plt)=>age*ast/(plt*Math.sqrt(alt)),
  childPugh(bili,alb,inr,asc,enc){
    const s=(bili<2?1:bili<=3?2:3)+(alb>3.5?1:alb>=2.8?2:3)+(inr<1.7?1:inr<=2.3?2:3)+({ausente:1,leve:2,moderada:3,severa:3}[asc]||1)+({ausente:1,'I-II':2,'III-IV':3}[enc]||1);
    return{pts:s,cls:s<=6?'A':s<=9?'B':'C'};
  },
  homa:(glu,ins)=>glu*ins/405,
  /** Talla por altura de rodilla (Chumlea 1985, población blanca de EUA), cm */
  chumlea:(sex,ar,age)=>sex==='M'?64.19-0.04*age+2.02*ar:84.88-0.24*age+1.83*ar,
  /** Talla por altura de rodilla en adultos mayores mexicanos (Mendoza-Núñez 2002), cm */
  mendoza:(sex,ar,age)=>sex==='M'?52.6+2.17*ar:73.7+1.99*ar-0.23*age,
  /** Holliday-Segar, mL/d */
  holliday:w=>w<=10?100*w:w<=20?1000+50*(w-10):1500+20*(w-20),
  pctPerdida:(hab,act)=>(hab-act)/hab*100,
  trimestre:sdg=>sdg<14?1:sdg<28?2:3
};

/* ---------- Puntajes Z con las tablas LMS oficiales de la OMS (datos/oms.js) ----------
   z = ((X/M)^L − 1) / (L·S). Para indicadores de peso (peso/edad, peso/talla, IMC) la OMS
   ajusta los valores fuera de ±3 DE con la distancia entre 2 y 3 DE (método "restringido"). */
const Zoms={
  fila(key,sex,pos){const t=OMS[key][sex],i=Math.max(0,Math.min(t.length-1,pos)),i0=Math.floor(i),i1=Math.min(t.length-1,i0+1),f=i-i0;return t[i0].map((v,k)=>v+(t[i1][k]-v)*f)},
  xDe(z,[L,M,S]){return M*Math.pow(1+L*S*z,1/L)},
  z(X,lms,peso){const[L,M,S]=lms;let z=(Math.pow(X/M,L)-1)/(L*S);
    if(peso&&z>3){const s3=Zoms.xDe(3,lms),d=s3-Zoms.xDe(2,lms);z=3+(X-s3)/d}
    if(peso&&z<-3){const s3=Zoms.xDe(-3,lms),d=Zoms.xDe(-2,lms)-s3;z=-3+(X-s3)/d}
    return z},
  x(z,lms,peso){if(peso&&z>3){const s3=Zoms.xDe(3,lms);return s3+(z-3)*(s3-Zoms.xDe(2,lms))}
    if(peso&&z<-3){const s3=Zoms.xDe(-3,lms);return s3+(z+3)*(Zoms.xDe(-2,lms)-s3)}return Zoms.xDe(z,lms)},
  /* Selección de tabla según indicador y edad (meses) */
  lmsTE:(sex,m)=>m<=60?Zoms.fila('te',sex,m):Zoms.fila('te5',sex,m-61),
  lmsIMC:(sex,m)=>Zoms.fila('imc5',sex,m-61),
  lmsPT:(sex,cm,m)=>m<24?Zoms.fila('pl',sex,(cm-45)*2):Zoms.fila('pt',sex,(cm-65)*2),
  lmsPE:(sex,m)=>Zoms.fila('pe',sex,m),
  tallaEdad:(sex,m,cm)=>Zoms.z(cm,Zoms.lmsTE(sex,m),false),
  imcEdad:(sex,m,imc)=>Zoms.z(imc,Zoms.lmsIMC(sex,m),true),
  pesoTalla:(sex,m,cm,kg)=>Zoms.z(kg,Zoms.lmsPT(sex,cm,m),true),
  pesoEdad:(sex,m,kg)=>Zoms.z(kg,Zoms.lmsPE(sex,m),true)
};

/* ---------- 4. Laboratorio ---------- */
const lab=(n,v,u,lo,hi,dec=1)=>({n,v:r1(v,dec),u,lo,hi,dec});
const qual=(n,txt,ref,bad=false)=>({n,txt,ref,bad});
function flagOf(it){
  if(it.txt!==undefined)return it.bad?'A':'';
  if(it.lo!=null&&it.v<it.lo)return'L';
  if(it.hi!=null&&it.v>it.hi)return'H';
  return'';
}
function refOf(it){
  if(it.txt!==undefined)return it.ref||'';
  if(it.lo!=null&&it.hi!=null)return`${it.lo}–${it.hi}`;
  if(it.hi!=null)return`<${it.hi}`;
  if(it.lo!=null)return`>${it.lo}`;return'';
}
const hbRef=s=>[s==='M'?13.5:12,s==='M'?17.5:15.5];

/* ---------- 5. Población ---------- */
const NOMBRES={
  M:['José Luis','Juan Carlos','Miguel Ángel','Fernando','Ricardo','Alejandro','Jorge','Emiliano','Raúl','Héctor','Sergio','Diego','Arturo','Rodrigo','Saúl','Joaquín','Óscar','Marco Antonio','Iván','Gerardo','Ulises','Ramón','Tomás','Benjamín'],
  F:['María Fernanda','Guadalupe','Ana Sofía','Leticia','Rosa Elena','Daniela','Mariana','Patricia','Ximena','Claudia','Verónica','Alejandra','Itzel','Regina','Karla','Lorena','Mónica','Paola','Sandra','Brenda','Yolanda','Esperanza','Fátima','Renata']
};
const NOMBRES_NINO={M:['Santiago','Mateo','Leonardo','Emiliano','Sebastián','Diego','Iker','Gael','Thiago','Ángel'],F:['Valentina','Camila','Regina','Sofía','Ximena','Renata','Natalia','Victoria','Romina','Aitana']};
const APE=['Hernández','García','Martínez','López','González','Pérez','Rodríguez','Sánchez','Ramírez','Cruz','Flores','Gómez','Morales','Vázquez','Jiménez','Reyes','Torres','Mendoza','Ortiz','Castillo','Aguilar','Navarro','Salazar','Ibarra','Cervantes','Domínguez','Rosales','Valdez','Trejo','Zamora','Bautista','Escobar'];
const nombre=(g,s)=>`${g.pick(NOMBRES[s])} ${g.pick(APE)} ${g.pick(APE)}`;
const nombreNino=(g,s)=>`${g.pick(NOMBRES_NINO[s])} ${g.pick(APE)} ${g.pick(APE)}`;
const expNum=g=>'EXP-'+g.int(10,99)+'-'+String(g.int(1000,9999));

/* ---------- 6. DSL de preguntas ----------
   Cada caso trae un BANCO ("pool") de preguntas. El motor elige 3–4 según la
   dificultad. Reglas de redacción para que no haya respuestas obvias:
   · Todas las opciones de una pregunta tienen el MISMO formato y longitud parecida.
   · Ninguna opción trae su justificación entre paréntesis.
   · La respuesta correcta depende de los datos del caso (cambia entre pacientes).
   Tipos:
   MC  → opción múltiple. distractores: [{t, por}]  ("por" = explicación fisiológica)
   NUM → el jugador calcula y escribe un número. errores: [{valor, tol, por}]
         detecta equivocaciones típicas y explica la específica.
*/
function MC(g,o){
  const opciones=g.shuffle([{t:o.correcta,ok:true},...o.distractores.map(d=>({t:d.t,ok:false,por:d.por}))]);
  return Object.assign({},o,{tipo:'mc',opciones});
}
function NUM(o){
  const q=Object.assign({tol:0,dec:0,errores:[]},o,{tipo:'num'});
  // Descarta errores típicos que, en este paciente, caen demasiado cerca del valor correcto
  q.errores=q.errores.filter(e=>Math.abs(e.valor-q.valor)>q.tol+(e.tol||0));
  return q;
}

/** Opciones de una lista ordenada alrededor de la correcta (para clasificaciones) */
function vecinos(lista,idx,n=4){const s=Math.max(0,Math.min(idx-1,lista.length-n));return lista.slice(s,s+n)}

/** Construye una MC de clasificación a partir de una lista ordenada de categorías */
function clasif(g,{id,nivel,orden,grupo,etiqueta,enunciado,lista,correcta,porCat,ideal,pista,n=4}){
  const idx=lista.indexOf(correcta);
  const ops=vecinos(lista,idx,Math.min(n,lista.length));
  return MC(g,{id,nivel,orden,grupo,etiqueta,enunciado,correcta,ideal,pista,
    distractores:ops.filter(o=>o!==correcta).map(o=>({t:o,por:porCat(o)}))});
}

/* ---------- 7. Preguntas genéricas de adulto (máx. 1 por caso) ---------- */
const IMC_CATS=[['Bajo peso',0,18.5],['Peso normal',18.5,25],['Sobrepeso',25,30],['Obesidad grado I',30,35],['Obesidad grado II',35,40],['Obesidad grado III',40,99]];
const imcCat=v=>IMC_CATS.find(c=>v>=c[1]&&v<c[2])[0];
const Gen={
  imc(f,orden=1){
    const v=r1(Clin.imc(f.peso,f.talla),1);
    return NUM({id:'imc',grupo:'antropo',generico:true,nivel:'basico',orden,etiqueta:'Antropometría',
      enunciado:`Calcula el IMC con el ${f.pesoLbl||'peso actual'} (${f.peso} kg) y la talla (${f.talla} m).`,unidad:'kg/m²',valor:v,tol:0.3,dec:1,
      pasos:`IMC = peso / talla² = ${f.peso} / ${f.talla}² = ${f.peso} / ${r1(f.talla*f.talla,4)} = ${v} kg/m².`,
      errores:[{valor:r1(f.peso/f.talla,1),tol:0.6,por:'Dividiste el peso entre la talla sin elevarla al cuadrado. El índice de Quetelet usa talla² porque, en adultos, el peso corporal crece aproximadamente con el cuadrado de la estatura; sin el cuadrado, el índice queda sesgado por la estatura y deja de ser comparable entre personas.'}],
      porGenerico:'Revisa las unidades: la talla va en metros y se eleva al cuadrado antes de dividir.',
      pista:'Peso (kg) ÷ talla (m)².'});
  },
  imcCls(g,f,orden=1){
    const v=r1(Clin.imc(f.peso,f.talla),1), cat=imcCat(v), lista=IMC_CATS.map(c=>c[0]);
    return clasif(g,{id:'imcCls',grupo:'antropo',nivel:'basico',orden,etiqueta:'Antropometría',
      enunciado:`Peso ${f.peso} kg, talla ${f.talla} m. ¿Cómo se clasifica su IMC según la OMS?`,lista,correcta:cat,
      ideal:`IMC = ${f.peso} / ${f.talla}² = ${v} kg/m² → ${cat}. La categoría define el riesgo cardiometabólico y qué peso de referencia usar en los cálculos.`,
      porCat:o=>{const c=IMC_CATS.find(x=>x[0]===o);return`${o} corresponde a un IMC de ${c[1]} a ${c[2]===99?'más':(c[2]-0.1).toFixed(1)}. El IMC de este paciente es ${v} kg/m² (${f.peso} / ${f.talla}²), así que la categoría es ${cat}. Clasificar mal cambia el peso de referencia: en obesidad, calcular con peso actual sobreestima el requerimiento porque el exceso es sobre todo tejido adiposo, con menor gasto metabólico por kilogramo que la masa magra.`},
      pista:'Calcula el IMC y ubícalo en los cortes de la OMS (18.5, 25, 30, 35, 40).'});
  },
  mifflin(f,orden=2){
    const hcm=Math.round(f.talla*100), v=Math.round(Clin.mifflin(f.sexo,f.peso,hcm,f.edad));
    const hb=Math.round(Clin.hb(f.sexo,f.peso,hcm,f.edad)), otro=Math.round(Clin.mifflin(f.sexo==='M'?'F':'M',f.peso,hcm,f.edad)), enM=Math.round(10*f.peso+6.25*f.talla-5*f.edad+(f.sexo==='M'?5:-161));
    return NUM({id:'mifflin',grupo:'energia',generico:true,nivel:'basico',orden,etiqueta:'Gasto energético',
      enunciado:`Calcula el gasto energético basal con Mifflin-St Jeor (${f.sexo==='M'?'hombre':'mujer'}, ${f.edad} años, ${f.peso} kg, ${hcm} cm).`,unidad:'kcal/d',valor:v,tol:Math.max(12,v*0.015),
      pasos:`GEB = 10 × ${f.peso} + 6.25 × ${hcm} − 5 × ${f.edad} ${f.sexo==='M'?'+ 5':'− 161'} = ${fmt(v)} kcal/d.`,
      errores:[
        {valor:hb,tol:12,por:`Usaste Harris-Benedict (${fmt(hb)} kcal). Esa ecuación se derivó en 1919 con población joven y delgada; en adultos actuales sobreestima el gasto basal 5–15 %. Mifflin-St Jeor (1990) es la que mejor predice el gasto medido por calorimetría en adultos sanos y con obesidad.`},
        {valor:otro,tol:12,por:`Usaste la constante del otro sexo. La constante (+5 hombres, −161 mujeres) refleja la diferencia de masa libre de grasa: a igual peso, la mujer tiene más tejido adiposo, que gasta menos energía por kilogramo que el músculo.`},
        {valor:enM,tol:15,por:'Pusiste la talla en metros. Mifflin usa centímetros: 6.25 × cm. Con metros, el término de la talla casi desaparece y el resultado queda cientos de kilocalorías por debajo.'}],
      porGenerico:'Revisa el orden: 10 × peso (kg) + 6.25 × talla (cm) − 5 × edad + constante por sexo.',
      pista:'10·kg + 6.25·cm − 5·años; +5 en hombres, −161 en mujeres.'});
  },
  pesoAj(f,orden=2,nivel='intermedio'){
    const hcm=f.talla*100, ibw=r1(Clin.hamwi(f.sexo,hcm),1), v=r1(Clin.adjusted(ibw,f.peso),1);
    return NUM({id:'pesoAj',grupo:'peso',generico:true,nivel,orden,etiqueta:'Peso de referencia',
      enunciado:`IMC ≥30. Calcula el peso ajustado (factor 0.25) usando el peso ideal de Hamwi. Talla ${f.talla} m, peso actual ${f.peso} kg.`,unidad:'kg',valor:v,tol:1,dec:1,
      pasos:`Peso ideal Hamwi = ${f.sexo==='M'?'48 + 2.7':'45.5 + 2.27'} × (pulgadas − 60) = ${ibw} kg. Peso ajustado = ${ibw} + 0.25 × (${f.peso} − ${ibw}) = ${v} kg.`,
      errores:[
        {valor:ibw,tol:1,por:`Te quedaste en el peso ideal (${ibw} kg). Usarlo solo subestima el requerimiento: una parte del exceso de peso en la obesidad es masa magra y tejido de soporte metabólicamente activo, que también consume energía y proteína.`},
        {valor:f.peso,tol:1,por:'Usaste el peso actual. En obesidad, el exceso es sobre todo tejido adiposo, con un gasto por kilogramo mucho menor que el músculo; calcular sobre el peso total sobreestima energía y proteína.'},
        {valor:r1(ibw+0.4*(f.peso-ibw),1),tol:1,por:'Usaste el factor 0.4. El factor estándar es 0.25: se estima que ~25 % del exceso de peso en la obesidad corresponde a tejido metabólicamente activo; con 0.4 se sobrestima ese componente.'}],
      porGenerico:'Primero obtén el peso ideal con Hamwi (talla en pulgadas), luego suma el 25 % del exceso.',
      pista:'1 pulgada = 2.54 cm. PA = PI + 0.25 × (peso actual − PI).'});
  }
};

/* ---------- 8. Registro de salas ----------
   SALAS[id] = { nombre, temas:[{id, n, min}], build(g, {tema, dif}) → caso }
   El caso devuelve: paciente, motivo, antecedentes, signos, antropo, dieta, labs,
   prefill (para la tablet), pool (banco de preguntas) y dxFinal. */
const SALAS={};
const registrar=(id,def)=>{SALAS[id]=def};

const CONSIST={
  clara:'Líquida clara',
  completa:'Líquida completa',
  blanda:'Blanda / suave (picado fino, cocciones húmedas)',
  normal:'Normal, fraccionada en 5 tiempos de menor volumen'
};

/* ---------- 9. Proceso de Atención Nutricia ----------
   Cada pregunta pertenece a una etapa. Las que no declaran etapa toman la del mapa. */
const ETAPAS=[['Ev','Evaluación (ABCD)'],['A','Antropométrica'],['B','Bioquímica'],['C','Clínica'],['D','Dietética'],['Dx','Diagnóstico (PES)'],['I','Intervención'],['M','Monitoreo']];
const ETAPA_DE={
  Ev:'abcd',
  A:'crPerd crGlim imc imcCls imcPre talla_ar pctPerd blackburn pesoAj pesoSeco clsZ tallaE desnCls mna mnaCls sarc',
  B:'crAnemia crRealim gluc a1cMeta lip tfg gStage anemia anemInf ctgo fib4 fib4cls homa child densU t3 tgEmb',
  C:'ta siiSub siiAlarma ergeCls caquexia',
  D:'r24 sodio azucar acProb fodmap de deCls recKcal recAdec recAdecN',
  Dx:'pes',
  M:'monit ritmo gid'
};
const etapaDe=q=>q.etapa||Object.keys(ETAPA_DE).find(k=>ETAPA_DE[k].split(' ').includes(q.id))||'I';

/** Pregunta PES con coherencia y puntaje parcial.
 *  ok     = {p,e,s}  PES prioritario (P "best").
 *  valida = {p,e,s,porque}  opcional: PES real pero secundario (P "valid"); porque = por qué no es el prioritario.
 *  alt    = [{p,e,s,por}]  enunciados que NO cuadran con los datos (P inválida; E y S no sustentan nada).
 *  Puntaje (evalPES): P prioritaria 0.4 · válida 0.2 · inválida 0; E coherente con la P ELEGIDA 0.3; S coherente 0.3.
 *  Un PES secundario bien armado (0.8) vale más que la P correcta mal sustentada (0.4). */
function PES(g,{nivel='basico',ok,valida=null,alt,ideal}){
  const todos=[ok,...(valida?[valida]:[]),...alt];
  return{id:'pes',tipo:'pes',etapa:'Dx',nivel,orden:5,etiqueta:'Diagnóstico nutricio (PES)',
    enunciado:'Arma el diagnóstico nutricio: elige el problema, su etiología ("relacionado con") y los signos o síntomas ("evidenciado por") que lo sustentan con los datos del caso. Puntúa el problema prioritario y que P, E y S describan la misma cadena causal.',
    partes:{p:g.shuffle(todos.map(a=>a.p)),e:g.shuffle(todos.map(a=>a.e)),s:g.shuffle(todos.map(a=>a.s))},
    ok,valida,alt,ideal,pista:'Primero identifica el problema que más datos objetivos tiene en el expediente; la etiología es su causa y los signos son los datos medidos.'};
}
const MSG_CADENA='es real en este paciente, pero sustenta otro problema; P, E y S deben describir la misma cadena causal.';
function evalPES(q,sel){
  const rankP=sel.p===q.ok.p?'best':q.valida&&sel.p===q.valida.p?'valid':false;
  const pDe=(k,v)=>v===q.ok[k]?q.ok.p:q.valida&&v===q.valida[k]?q.valida.p:null;   // ¿a qué P sustenta?
  const cohE=!!rankP&&pDe('e',sel.e)===sel.p, cohS=!!rankP&&pDe('s',sel.s)===sel.p;
  const score=r1((rankP==='best'?0.4:rankP==='valid'?0.2:0)+(cohE?0.3:0)+(cohS?0.3:0),2);
  const altDe=(k,v)=>q.alt.find(a=>a[k]===v);
  const msg={};
  if(rankP==='valid')msg.p=`Es un problema real, pero secundario. ${q.valida.porque}`;
  else if(!rankP){const a=altDe('p',sel.p);msg.p=a?a.por:'No corresponde a este caso.'}
  ['e','s'].forEach(k=>{const v=sel[k],coh=k==='e'?cohE:cohS;if(coh)return;
    if(pDe(k,v))msg[k]=`“${v}” ${MSG_CADENA}`;
    else{const a=altDe(k,v);msg[k]=a?a.por:'No se sustenta con los datos de este paciente.'}});
  return{score,ok:score>=1,rankP,cohE,cohS,msg};
}

/* ---------- 10. SMAE: grupos y alimentos (valores redondeados, 4.ª ed.) ---------- */
const SMAE=[
  {k:'cer',n:'Cereales sin grasa',hc:15,p:2,l:0,kcal:70},
  {k:'cerg',n:'Cereales con grasa',hc:15,p:2,l:5,kcal:115},
  {k:'leg',n:'Leguminosas',hc:20,p:8,l:1,kcal:120},
  {k:'ver',n:'Verduras',hc:4,p:2,l:0,kcal:25},
  {k:'fru',n:'Frutas',hc:15,p:0,l:0,kcal:60},
  {k:'lecd',n:'Leche descremada',hc:12,p:9,l:2,kcal:95},
  {k:'lece',n:'Leche entera',hc:12,p:9,l:8,kcal:150},
  {k:'lecaz',n:'Leche con azúcar',hc:30,p:8,l:5,kcal:200},
  {k:'aoamb',n:'AOA muy bajo en grasa',hc:0,p:7,l:1,kcal:40},
  {k:'aoab',n:'AOA bajo en grasa',hc:0,p:7,l:3,kcal:55},
  {k:'aoam',n:'AOA moderado en grasa',hc:0,p:7,l:5,kcal:75},
  {k:'gra',n:'Aceites y grasas sin proteína',hc:0,p:0,l:5,kcal:45},
  {k:'grap',n:'Aceites y grasas con proteína',hc:3,p:3,l:5,kcal:70},
  {k:'azu',n:'Azúcares sin grasa',hc:10,p:0,l:0,kcal:40}
];
const SMAE_K=Object.fromEntries(SMAE.map(x=>[x.k,x]));
/* Alimento: nombre, cantidad de referencia, unidad, grupo, equivalentes que aporta esa cantidad, tiempos */
const ALIM=[
  ['Tortilla de maíz',1,'pza','cer',1,'dcn'],['Bolillo',1,'pza','cer',2,'dc'],['Arroz cocido',0.5,'taza','cer',1,'c'],['Pan de caja',1,'rebanada','cer',1,'dn'],
  ['Avena en hojuelas',0.33,'taza','cer',1,'d'],['Pasta cocida',0.5,'taza','cer',1,'c'],['Galletas María',5,'pzas','cer',1,'s'],['Pan dulce (concha)',1,'pza','cerg',2,'dn'],
  ['Frijoles cocidos',0.5,'taza','leg',1,'dcn'],['Lentejas cocidas',0.5,'taza','leg',1,'c'],
  ['Verdura cocida (calabacita, chayote)',0.5,'taza','ver',1,'c'],['Jitomate',1,'pza','ver',1,'dc'],['Nopales cocidos',1,'taza','ver',1,'dc'],['Ensalada de lechuga',3,'tazas','ver',1,'c'],
  ['Manzana',1,'pza','fru',1,'ds'],['Plátano',0.5,'pza','fru',1,'ds'],['Papaya picada',1,'taza','fru',1,'ds'],['Jugo de naranja',0.5,'taza','fru',1,'d'],
  ['Leche descremada',1,'taza','lecd',1,'dn'],['Yogur natural descremado',0.75,'taza','lecd',1,'ds'],['Leche entera',1,'taza','lece',1,'dn'],
  ['Pechuga de pollo asada',30,'g','aoamb',1,'c'],['Atún en agua',30,'g','aoamb',1,'cn'],['Bistec de res magro',30,'g','aoab',1,'c'],['Jamón de pavo',2,'rebanadas','aoab',1,'dn'],
  ['Huevo',1,'pza','aoam',1,'dn'],['Queso panela',40,'g','aoab',1,'dn'],
  ['Aceite vegetal',1,'cdita','gra',1,'dcn'],['Aguacate',0.33,'pza','gra',1,'c'],['Crema',1,'cda','gra',1,'c'],['Cacahuates',14,'pzas','grap',1,'s'],
  ['Azúcar',2,'cditas','azu',1,'dn'],['Refresco de cola',600,'mL','azu',6,'c']
];
const ALIM_ESTRUCT=ALIM.map(([n,c,u,gk,e,t])=>({n,c,u,g:gk,e,t}));
function fmtCant(x,u){
  const F={0.25:'¼',0.33:'⅓',0.5:'½',0.66:'⅔',0.67:'⅔',0.75:'¾'};
  const ent=Math.floor(x+1e-9),fr=r1(x-ent,2);
  if(fr===0)return`${ent} ${u}`;
  if(F[fr])return`${ent?ent+' ':''}${F[fr]} ${u}`;
  return`${r1(x,1)} ${u}`;
}

/** Genera un recordatorio de 24 h cuantificado cuyo aporte ronda ingestaObj kcal */
function genRecordatorio(g,ingestaObj){
  const tiempos=[['d','Desayuno'],['c','Comida'],['n','Cena'],['s','Colación']];
  const items=[];
  for(const[t,nom]of tiempos){
    if(t==='s'&&g.chance(.4))continue;
    const pool=ALIM_ESTRUCT.filter(a=>a.t.includes(t));
    const n=t==='s'?g.int(1,2):g.int(3,5);
    for(const a of g.sample(pool,n))items.push({tiempo:nom,a,m:g.pick([1,1,1,2,2,3])});
  }
  const kcalDe=it=>it.a.e*it.m*SMAE_K[it.a.g].kcal;
  let tot=items.reduce((s,i)=>s+kcalDe(i),0);
  const f=ingestaObj/tot;
  const tope=i=>i.a.g==='cer'?6:i.a.g==='azu'&&i.a.e>1?1:3;
  items.forEach(i=>{i.m=Math.min(tope(i),Math.max(1,Math.round(i.m*f*2)/2))});
  // ajuste fino: añade o quita unidades de cereal/tortilla hasta acercarse
  for(let k=0;k<20;k++){tot=items.reduce((s,i)=>s+kcalDe(i),0);const d=ingestaObj-tot;if(Math.abs(d)<60)break;
    const cand=items.filter(i=>i.a.g!=='azu'&&(d<0?i.m>1:i.m<tope(i)));if(!cand.length)break;const it=g.pick(cand);it.m+=d>0?0.5:-0.5}
  const tot2={kcal:0,hc:0,p:0,l:0};
  items.forEach(i=>{const eq=i.a.e*i.m,s=SMAE_K[i.a.g];i.eq=eq;tot2.kcal+=eq*s.kcal;tot2.hc+=eq*s.hc;tot2.p+=eq*s.p;tot2.l+=eq*s.l});
  return{items:items.map(i=>({tiempo:i.tiempo,alimento:i.a.n,cantidad:fmtCant(i.a.c*i.m,i.a.u),grupo:i.a.g,eq:i.eq})),tot:{kcal:Math.round(tot2.kcal),hc:Math.round(tot2.hc),p:Math.round(tot2.p),l:Math.round(tot2.l)}};
}

/* ---------- 11. Enunciados PES que NO cuadran (distractores) ----------
   Sólo se usan en casos donde el dato que exigirían está ausente o es normal. */
const ALT_PES={
  protBaja:{p:'Ingesta inadecuada de proteína',e:'restricción voluntaria de alimentos de origen animal',s:'albúmina <3.0 g/dL y edema',por:'No hay datos que lo sustenten: el recordatorio incluye fuentes de proteína y no hay hipoalbuminemia con edema. Un PES debe apoyarse en signos medidos en este paciente, no en un riesgo teórico.'},
  perdida:{p:'Pérdida de peso no intencionada',e:'enfermedad catabólica aguda',s:'pérdida >5 % del peso en el último mes',por:'El expediente no registra pérdida de peso reciente ni enfermedad aguda; sin ese dato el problema no se puede afirmar.'},
  liquidos:{p:'Ingesta inadecuada de líquidos',e:'acceso limitado a agua potable',s:'densidad urinaria >1.030 y mucosas secas',por:'La densidad urinaria y la exploración no muestran deshidratación, y no hay datos de acceso limitado al agua.'},
  deglucion:{p:'Dificultad para deglutir',e:'alteración neuromuscular de la fase faríngea',s:'tos al beber y aspiración en videofluoroscopia',por:'No hay síntomas ni estudios de disfagia en el expediente.'},
  excesoE:{p:'Ingesta excesiva de energía',e:'consumo frecuente de comida rápida',s:'ganancia de 10 kg en el último año',por:'El expediente no documenta ganancia de peso ni un aporte energético por encima del requerimiento.'},
  alcohol:{p:'Ingesta excesiva de alcohol',e:'consumo diario de bebidas alcohólicas',s:'GGT elevada y VCM >100 fL',por:'El consumo de alcohol registrado es bajo y no hay macrocitosis ni GGT elevada que lo respalden.'},
  fibra:{p:'Ingesta inadecuada de fibra',e:'bajo consumo de frutas, verduras y leguminosas',s:'estreñimiento con heces Bristol 1–2',por:'No hay estreñimiento registrado; sin el signo, el problema no se sostiene.'},
  hierro:{p:'Ingesta inadecuada de hierro',e:'bajo consumo de carnes y leguminosas',s:'hemoglobina y ferritina bajas',por:'La hemoglobina y la ferritina de este paciente no indican deficiencia de hierro.'}
};
const pesAlt=(g,keys)=>g.sample(keys,3).map(k=>ALT_PES[k]);
const pctAdec=(ing,req)=>Math.round(ing/req*100);
