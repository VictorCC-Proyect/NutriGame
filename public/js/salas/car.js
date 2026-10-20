"use strict";
/* =====================================================================
   Sala: CENTRO DE ALTO RENDIMIENTO — fuerza, resistencia, equipo,
   estética (corte) y REDs. Las metas cambian con la disciplina, el
   volumen diario y la duración de la sesión.
   ===================================================================== */
(function(){
const DEP={
  fuerza:{dep:{M:['Powerlifting','Halterofilia olímpica','Strongman'],F:['Powerlifting','Halterofilia olímpica']},pal:[1.7,1.85],gr:{M:[12,18],F:[20,27]},imc:[24,29],obj:'Hipertrofia y ganancia de masa magra'},
  resistencia:{dep:{M:['Maratón','Ciclismo de ruta','Triatlón','Trail running'],F:['Maratón','Ciclismo de ruta','Triatlón','Trail running']},pal:[1.9,2.2],gr:{M:[8,13],F:[15,21]},imc:[19.5,22.5],obj:'Rendimiento en bloque de carga'},
  estetica:{dep:{M:["Men's Physique","Classic Physique"],F:['Bikini fitness','Wellness']},pal:[1.65,1.8],gr:{M:[11,15],F:[19,24]},imc:[22,27],obj:'Corte pre-competencia'},
  equipo:{dep:{M:['Fútbol (mediocampista)','Básquetbol (base)','Rugby 7s'],F:['Fútbol (lateral)','Voleibol','Básquetbol (alera)']},pal:[1.8,2.0],gr:{M:[9,14],F:[17,23]},imc:[21,25],obj:'Rendimiento en temporada competitiva'}
};
const HC=['3–5 g/kg/d','5–7 g/kg/d','6–10 g/kg/d','8–12 g/kg/d'];
const HC_TXT={[HC[0]]:'actividad ligera o de baja intensidad',[HC[1]]:'ejercicio moderado ~1 h/d',[HC[2]]:'1–3 h/d de intensidad moderada-alta',[HC[3]]:'>4–5 h/d de esfuerzo moderado-alto'};
const PROT=['0.8–1.0 g/kg de peso','1.2–1.4 g/kg de peso','1.6–2.2 g/kg de peso','2.3–3.1 g/kg de masa libre de grasa'];
const INTRA=['No se requieren HC durante la sesión','30–60 g/h de HC','Hasta 90 g/h de glucosa + fructosa','120 g/h sólo de glucosa'];

function buildSport(g,{tema,dif}){
  if(tema==='reds')return buildReds(g);
  const disc=tema, D=DEP[disc];
  const sexo=g.pick(['M','F']), edad=g.int(19,33), deporte=g.pick(D.dep[sexo]);
  const talla=r1(sexo==='M'?g.rnd(1.66,1.88):g.rnd(1.55,1.75),2), peso=r1(g.rnd(D.imc[0],D.imc[1])*talla*talla,1);
  const grasa=r1(g.rnd(D.gr[sexo][0],D.gr[sexo][1]),1), mlg=r1(peso*(1-grasa/100),1);
  const pal=r1(g.rnd(D.pal[0],D.pal[1]),2), hcm=Math.round(talla*100);
  const mif=Clin.mifflin(sexo,peso,hcm,edad);
  const hDia=disc==='resistencia'?g.pick([1.5,2,2.5,4.5,5]):disc==='equipo'?g.pick([1,1.25,2]):disc==='fuerza'?g.pick([1,1.5]):1.25;
  const sesion=disc==='resistencia'?g.pick([45,90,150,240]):disc==='equipo'?g.pick([60,90]):g.pick([60,75]);
  const f={sexo,edad,talla,peso};
  const pool=[Gen.mifflin(f,1)];

  /* Estado de hidratación por densidad urinaria (primera orina de la mañana) */
  const hipo=g.chance(.5), dens=hipo?r1(g.rnd(1.024,1.032),3):r1(g.rnd(1.006,1.017),3);
  const OD=['Euhidratado','Hipohidratado','Sobrehidratado','No se puede interpretar sin osmolalidad'];
  const corrD=hipo?OD[1]:OD[0];
  pool.push(MC(g,{id:'densU',nivel:'basico',orden:2,etiqueta:'Hidratación',
    enunciado:`Densidad urinaria en la primera orina de la mañana: ${dens.toFixed(3)}. ¿Estado de hidratación?`,correcta:corrD,
    ideal:`Densidad ${dens.toFixed(3)}: ${hipo?'>1.020 indica hipohidratación (ACSM). La ADH aumenta la reabsorción de agua en el túbulo colector (acuaporina-2) y concentra la orina; entrenar así reduce el volumen plasmático, eleva la frecuencia cardiaca y la temperatura central':'≤1.020 es compatible con euhidratación (ACSM). La primera orina de la mañana es la más útil porque no la diluye lo que se bebió durante el día'}.`,
    pista:'Corte ACSM: 1.020.',
    distractores:OD.filter(x=>x!==corrD).map(x=>({t:x,por:{
      [OD[0]]:`Con densidad ${dens.toFixed(3)} (>1.020) la orina está concentrada: el riñón está reteniendo agua por acción de la ADH.`,
      [OD[1]]:`Con densidad ${dens.toFixed(3)} (≤1.020) no hay datos de hipohidratación.`,
      [OD[2]]:'La sobrehidratación produce orina muy diluida (≈1.001–1.005) por supresión de ADH; no es el caso.',
      [OD[3]]:'La densidad urinaria es un indicador práctico y validado en campo; la osmolalidad es más precisa pero no indispensable.'
    }[x]}))}));

  /* GET con PAL dado */
  const get=Math.round(mif*pal);
  pool.push(NUM({id:'get',grupo:'energia',nivel:'basico',orden:1,etiqueta:'Gasto energético',
    enunciado:`Calcula el gasto energético total: Mifflin-St Jeor × factor de actividad ${pal} (${sexo==='M'?'hombre':'mujer'}, ${edad} años, ${peso} kg, ${hcm} cm).`,unidad:'kcal/d',valor:get,tol:Math.max(20,get*0.015),
    pasos:`GEB = 10 × ${peso} + 6.25 × ${hcm} − 5 × ${edad} ${sexo==='M'?'+ 5':'− 161'} = ${fmt(Math.round(mif))}. × ${pal} = ${fmt(get)} kcal/d.`,
    errores:[{valor:Math.round(mif),tol:15,por:'Te quedaste en el gasto basal. El deportista gasta además en el entrenamiento y la actividad diaria; sin el factor, la disponibilidad energética cae y aparece REDs.'},
      {valor:Math.round(mif*1.2),tol:15,por:'Usaste el factor sedentario 1.2. Con este volumen de entrenamiento, subestimar el gasto deja al atleta en baja disponibilidad energética: bajan la pulsatilidad de LH, la T3 y la síntesis de proteína y hueso.'},
      {valor:Math.round(Clin.hb(sexo,peso,hcm,edad)*pal),tol:20,por:'Usaste Harris-Benedict; sobreestima el gasto basal 5–15 % en adultos actuales.'}],
    porGenerico:'GEB Mifflin × factor de actividad indicado.',pista:'Primero el GEB, después el factor.'}));

  /* HC diarios según volumen (resistencia y equipo) */
  if(disc==='resistencia'||disc==='equipo'){
    const corr=hDia<1.2?HC[1]:hDia<=3?HC[2]:HC[3];
    pool.push(MC(g,{id:'hcDia',nivel:'basico',orden:2,etiqueta:'Hidratos de carbono',
      enunciado:`${deporte}: entrena en promedio ${hDia} h al día a intensidad moderada-alta. ¿Hidratos de carbono diarios?`,correcta:corr,
      ideal:`ACSM/IOC escalan los HC con el volumen: ${HC_TXT[corr]} → ${corr} (≈ ${Math.round(+corr.split('–')[0]*peso)}–${Math.round(+corr.split('–')[1].split(' ')[0]*peso)} g). El glucógeno muscular determina el tiempo hasta la fatiga y la capacidad de esfuerzos intensos repetidos.`,
      pista:'Busca las horas de entrenamiento por día.',
      distractores:HC.filter(x=>x!==corr).map(x=>({t:x,por:`${x} corresponde a ${HC_TXT[x]}. Con ${hDia} h/d ${HC.indexOf(x)<HC.indexOf(corr)?'el glucógeno no se repone entre sesiones: baja la potencia, sube el cortisol y se deprime la inmunidad.':'se desplaza proteína y grasa, aumenta el malestar gastrointestinal y el peso corporal sin mejorar el rendimiento.'}`}))}));
  }

  /* Proteína (fuerza vs corte) */
  if(disc==='fuerza'||disc==='estetica'){
    const corr=disc==='fuerza'?PROT[2]:PROT[3];
    pool.push(MC(g,{id:'protDep',nivel:'basico',orden:3,etiqueta:'Proteína',
      enunciado:`Objetivo: ${D.obj.toLowerCase()}${disc==='estetica'?` con déficit energético (grasa ${grasa} %)`:' con superávit energético'}. ¿Proteína diaria?`,correcta:corr,
      ideal:disc==='fuerza'?`Morton (2018): la ganancia de masa magra se estabiliza ~1.6 g/kg/d (IC hasta 2.2). ≈ ${Math.round(1.6*peso)}–${Math.round(2.2*peso)} g en 4–5 tomas de 0.3–0.4 g/kg.`:`En déficit y con poca grasa corporal, 2.3–3.1 g/kg de masa libre de grasa (Helms 2014) protege el músculo: ≈ ${Math.round(2.3*mlg)}–${Math.round(3.1*mlg)} g/d (MLG ${mlg} kg).`,
      pista:'¿Superávit o déficit? ¿Cuánta grasa corporal tiene?',
      distractores:PROT.filter(x=>x!==corr).map(x=>({t:x,por:{
        [PROT[0]]:'Es la IDR de sedentarios. El entrenamiento de fuerza eleva la síntesis y la degradación de proteína muscular por 24–48 h; con 0.8–1.0 el balance neto no alcanza.',
        [PROT[1]]:'Es suficiente en mantenimiento para resistencia, no para hipertrofia ni para proteger masa magra en déficit.',
        [PROT[2]]:'1.6–2.2 g/kg de peso es para ganar masa en superávit. En un corte con poca grasa, la proporción de peso perdido que es músculo aumenta: se requiere más (2.3–3.1 g/kg de MLG).',
        [PROT[3]]:'2.3–3.1 g/kg de MLG se usa en déficit para proteger la masa magra. En superávit no hay beneficio por encima de ~2.2 g/kg; el exceso se oxida y desplaza hidratos.'
      }[x]}))}));
  }

  /* Intraesfuerzo según duración */
  if(disc==='resistencia'||disc==='equipo'){
    const corr=sesion<60?INTRA[0]:sesion<=150?INTRA[1]:INTRA[2];
    pool.push(MC(g,{id:'intra',nivel:'intermedio',orden:4,etiqueta:'Nutrición durante el esfuerzo',
      enunciado:`Sesión clave de ${sesion} minutos. ¿Qué indicas de HC durante el esfuerzo?`,correcta:corr,
      ideal:sesion<60?'En esfuerzos <1 h el glucógeno muscular alcanza; a lo sumo un enjuague bucal con HC estimula receptores orales que mejoran el rendimiento sin necesidad de absorber.':sesion<=150?'De 1 a 2.5 h se recomiendan 30–60 g/h: mantienen la glucemia y ahorran glucógeno hepático.':'Por encima de 2.5 h, hasta 90 g/h con glucosa + fructosa: SGLT1 se satura en ~60 g/h y la fructosa entra por GLUT5, sumando capacidad de absorción y oxidación.',
      pista:'La recomendación cambia con la duración de la sesión.',
      distractores:INTRA.filter(x=>x!==corr).map(x=>({t:x,por:{
        [INTRA[0]]:`Con ${sesion} min el glucógeno se agota (≈90–120 min a intensidad moderada) y cae la potencia de forma abrupta.`,
        [INTRA[1]]:sesion<60?'En <1 h no es necesario: el glucógeno muscular alcanza.':'En sesiones >2.5 h, 30–60 g/h se queda corto; con mezcla de transportadores se puede oxidar hasta 90 g/h.',
        [INTRA[2]]:'90 g/h sólo se justifica en sesiones >2.5 h y con intestino entrenado; en sesiones más cortas aumenta el malestar gastrointestinal sin beneficio.',
        [INTRA[3]]:'SGLT1 se satura en ~60 g/h de glucosa; el resto queda en la luz intestinal, atrae agua por ósmosis y causa diarrea y náusea.'
      }[x]}))}));
  }

  /* Tasa de sudoración (equipo, resistencia) */
  if(disc==='equipo'||(disc==='resistencia'&&g.chance(.5))){
    const loss=r1(g.rnd(1.4,2.8),1), post=r1(peso*(1-loss/100),1), kg=r1(peso-post,1), liq=r1(g.rnd(0.4,1.0),1), ori=g.pick([0,0,0.2]), dur=1.5;
    const rate=r1((kg+liq-ori)/dur,2);
    pool.push(NUM({id:'sudor',nivel:'intermedio',orden:5,etiqueta:'Hidratación',
      enunciado:`Sesión de 90 min a 31 °C: peso pre ${peso} kg, post ${post} kg, bebió ${liq} L, orinó ${ori} L. Calcula la tasa de sudoración.`,unidad:'L/h',valor:rate,tol:0.05,dec:2,
      pasos:`(${peso} − ${post} + ${liq} − ${ori}) / ${dur} h = ${rate} L/h. Reposición posterior: 125–150 % de los ${kg} kg perdidos = ${r1(kg*1.25,1)}–${r1(kg*1.5,1)} L con sodio.`,
      errores:[{valor:r1((kg-ori)/dur,2),tol:0.04,por:'Olvidaste sumar el líquido que bebió. Lo que tomó durante la sesión también se perdió por sudor; si no se suma, se subestima la tasa.'},
        {valor:r1(kg+liq-ori,2),tol:0.04,por:'No dividiste entre la duración. La tasa es por hora para poder planear cuánto beber en sesiones de distinta duración.'}],
      porGenerico:'(peso pre − peso post + líquido ingerido − orina) ÷ horas.',pista:'Tablet → Deporte.'}));
  }

  /* Creatinina elevada en atleta de fuerza */
  let crS=null;
  if(disc==='fuerza'){
    crS=r1(sexo==='M'?g.rnd(1.32,1.48):g.rnd(1.12,1.24),2);
    const OC=['Creatina monohidrato 3–5 g/d con alimento','Reducir proteína a 0.8 g/kg por la creatinina','BCAA 20 g/d como suplemento principal','Proteína del día en una sola toma posentreno'];
    pool.push(MC(g,{id:'creat',fija:true,nivel:'intermedio',orden:6,etiqueta:'Suplementación',
      enunciado:`Creatinina sérica ${crS} mg/dL; EGO sin proteinuria; no usa suplementos. ¿Qué indicas?`,correcta:OC[0],
      ideal:`La creatina aumenta la fosfocreatina muscular y la resíntesis de ATP en esfuerzos de 0–10 s (evidencia A, ISSN). La creatinina de ${crS} refleja masa muscular (≈1.7 %/d de la creatina muscular se convierte de forma no enzimática); si hubiera duda, se mide cistatina C.`,
      pista:'¿De dónde viene la creatinina sérica?',
      distractores:[{t:OC[1],por:'La creatinina es proporcional a la masa muscular; en atletas de fuerza las ecuaciones subestiman la TFG. Sin proteinuria ni otro dato de daño renal, restringir proteína sólo frena la hipertrofia.'},
        {t:OC[2],por:'Los BCAA aislados aportan leucina pero no los demás aminoácidos indispensables, que limitan la síntesis proteica; con proteína total suficiente no añaden beneficio.'},
        {t:OC[3],por:'La síntesis proteica muscular responde a ~0.3–0.4 g/kg por toma; el exceso de una sola toma se oxida. Repartir en 4–5 tomas logra más picos de síntesis.'}]}));
  }

  /* Ritmo de corte (estética): tendencia del peso */
  if(disc==='estetica'){
    const ritmo=r1(g.pick([g.rnd(0.4,0.9),g.rnd(1.5,2.2),g.rnd(0.05,0.25)]),2);
    const kgSem=r1(peso*ritmo/100,1);
    const OR=['Mantener el plan: ritmo adecuado','Aumentar la energía: pierde demasiado rápido','Reducir la energía: casi no hay pérdida','Diuréticos la última semana'];
    const corr=ritmo>1.0?OR[1]:ritmo<0.3?OR[2]:OR[0];
    pool.push(MC(g,{id:'ritmo',nivel:'intermedio',orden:5,etiqueta:'Ajuste del corte',
      enunciado:`Promedio de las últimas 2 semanas: pierde ${kgSem} kg/semana (peso ${peso} kg). ¿Qué ajuste haces?`,correcta:corr,
      ideal:`${kgSem} kg/sem son ${ritmo} % del peso por semana. La meta es 0.5–1 %/sem: ritmos más rápidos aumentan la proporción de masa magra perdida y bajan leptina, T3 y testosterona; ritmos <0.3 % no llegan a tiempo a la competencia.`,
      pista:'Convierte la pérdida semanal a % del peso.',
      distractores:OR.filter(x=>x!==corr).map(x=>({t:x,por:x===OR[3]?'Los diuréticos causan hipovolemia e hipopotasemia, con riesgo de arritmias y rabdomiólisis; además "aplanan" el músculo porque el glucógeno se almacena con agua.':`Con ${ritmo} %/sem ${ritmo>1?'la pérdida es demasiado rápida':ritmo<0.3?'casi no hay progreso':'el ritmo está en rango'}, así que la indicación es: ${corr.toLowerCase()}.`}))}));
  }

  /* Recordatorio cuantificado y PES */
  let rec=null,pesOk;
  if(disc==='estetica'){for(let k=0;k<15;k++){rec=genRecordatorio(g,get*g.rnd(0.75,0.85));if(rec.tot.p<2.0*mlg)break}
    pesOk={p:'Ingesta inadecuada de proteína',e:'distribución de la dieta sin ajustar al déficit del corte',s:`aporte de ${rec.tot.p} g/d (${r1(rec.tot.p/mlg,1)} g/kg de MLG) durante el déficit`};}
  else{rec=genRecordatorio(g,get*g.rnd(0.7,0.84));
    pesOk={p:'Ingesta energética inadecuada',e:'no ajusta la alimentación al volumen de entrenamiento',s:`ingesta de ${fmt(rec.tot.kcal)} kcal frente a un gasto de ${fmt(get)} kcal`};}
  pool.push(PES(g,{ok:pesOk,alt:pesAlt(g,['perdida','deglucion','alcohol','fibra']),ideal:`El recordatorio cuantificado contra el requerimiento muestra el problema (${pesOk.s}). En el deportista, un déficit no planeado reduce la disponibilidad energética y la síntesis de proteína y glucógeno.`}));
  const planC={fuerza:{kcal:r50(get*1.1),p:Math.round(1.8*peso)},resistencia:{kcal:r50(get),p:Math.round(1.4*peso),hc:Math.round(7*peso)},equipo:{kcal:r50(get),p:Math.round(1.6*peso),hc:Math.round(6*peso)},estetica:{kcal:r50(get*0.8),p:Math.round(2.6*mlg)}}[disc];

  const dx=`${deporte} · ${D.obj}`;
  return{sub:deporte,recordatorio:rec,plan:planC,
    paciente:{nombre:nombre(g,sexo),sexo,edad,ocup:`Atleta de ${deporte.toLowerCase()}`,exp:expNum(g)},
    motivo:`Solicita plan para: ${D.obj.toLowerCase()}. Entrena ${hDia} h/día, ${g.int(5,6)} días por semana.`,
    antecedentes:[['Lesiones',g.pick(['Ninguna en 12 meses','Esguince de tobillo hace 6 meses','Tendinopatía rotuliana en tratamiento'])],['Suplementos',g.pick(['Ninguno','Proteína de suero ocasional','Cafeína pre-entreno 200 mg'])],['Sueño',`${g.int(6,8)} h/noche`],['Sesión clave',`${sesion} minutos`]],
    signos:[['FC reposo',`${g.int(46,62)} lpm`],['Presión arterial',`${g.int(106,124)}/${g.int(64,78)} mmHg`]],
    antropo:[['Peso',`${peso} kg`],['Talla',`${talla} m`],['Grasa corporal (DXA)',`${grasa} %`],['Masa libre de grasa',`${mlg} kg`],['Σ 6 pliegues (ISAK)',`${Math.round(grasa*3.2)} mm`]],
    dieta:{texto:'Registro de 24 horas con medidas caseras (tabla de abajo).',est:''},
    labs:[{grupo:'Biometría y hierro',items:[lab('Hemoglobina',r1(sexo==='M'?g.rnd(14,16.4):g.rnd(12.4,14),1),'g/dL',...hbRef(sexo)),lab('Ferritina',g.int(sexo==='F'?22:45,140),'ng/mL',35,300,0)]},
      {grupo:'Química sanguínea',items:[lab('Glucosa',g.int(78,94),'mg/dL',70,99,0),lab('Creatinina',crS||r1(sexo==='M'?g.rnd(0.9,1.15):g.rnd(0.7,0.95),2),'mg/dL',sexo==='M'?0.7:0.6,sexo==='M'?1.3:1.1,2),lab('CK',g.int(disc==='fuerza'?380:140,disc==='fuerza'?920:290),'U/L',sexo==='M'?39:26,sexo==='M'?308:192,0),lab('Vitamina D 25-OH',g.int(19,46),'ng/mL',30,100,0)]},
      {grupo:'Endocrino',items:[lab('TSH',r1(g.rnd(1.1,2.8),1),'µUI/mL',0.4,4),sexo==='M'?lab('Testosterona total',g.int(disc==='estetica'?320:420,760),'ng/dL',300,1000,0):lab('Estradiol (fase folicular)',g.int(42,98),'pg/mL',30,120,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(150,195),'mg/dL',null,200,0),lab('HDL',g.int(52,72),'mg/dL',sexo==='M'?40:50,null,0),lab('Triglicéridos',g.int(55,110),'mg/dL',null,150,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',dens,'',1.005,1.025,3),qual('Proteínas','Negativo','Negativo'),qual('Cetonas',disc==='estetica'?'Trazas':'Negativo','Negativo',disc==='estetica')]}],
    prefill:{sexo,edad,peso,talla:hcm,mlg},pool,dxFinal:dx};
}

/* ---------- REDs (avanzado) ---------- */
function buildReds(g){
  const sexo='F', edad=g.int(19,30), talla=r1(g.rnd(1.58,1.72),2), grasa=r1(g.rnd(12,17),1);
  const peso=r1(g.rnd(19,21.5)*talla*talla,1), mlg=r1(peso*(1-grasa/100),1);
  const eee=g.int(7,11)*100, deCat=g.pick(['baja','reducida','optima']);
  const de=deCat==='baja'?g.rnd(18,28):deCat==='reducida'?g.rnd(32,42):g.rnd(46,52);
  const ing=Math.round((de*mlg+eee)/10)*10, deR=r1((ing-eee)/mlg,1);
  const pool=[];
  pool.push(NUM({id:'de',grupo:'de',nivel:'intermedio',orden:1,etiqueta:'Disponibilidad energética',
    enunciado:`Ingesta ${fmt(ing)} kcal/d, gasto del ejercicio ${eee} kcal/d, masa libre de grasa ${mlg} kg. Calcula la disponibilidad energética.`,unidad:'kcal/kg MLG/d',valor:deR,tol:0.4,dec:1,
    pasos:`(${fmt(ing)} − ${eee}) / ${mlg} = ${deR} kcal/kg MLG/d.`,
    errores:[{valor:r1((ing-eee)/peso,1),tol:0.4,por:'Dividiste entre el peso total. La disponibilidad energética se expresa por kg de masa libre de grasa porque es el tejido metabólicamente activo; con el peso total se subestima.'},
      {valor:r1(ing/mlg,1),tol:0.4,por:'No restaste el gasto del ejercicio. La disponibilidad es la energía que queda para las funciones del cuerpo después de pagar el ejercicio.'}],
    porGenerico:'(ingesta − gasto del ejercicio) ÷ MLG.',pista:'Tablet → Deporte.'}));
  const DE=['Baja (<30): riesgo de REDs','Reducida (30–45)','Óptima (≥45)'];
  const corrD=deCat==='baja'?DE[0]:deCat==='reducida'?DE[1]:DE[2];
  pool.push(clasif(g,{id:'deCls',grupo:'de',nivel:'intermedio',orden:1,etiqueta:'Disponibilidad energética',
    enunciado:`Ingesta ${fmt(ing)} kcal/d, gasto del ejercicio ${eee} kcal/d, MLG ${mlg} kg. ¿Cómo clasificas la disponibilidad energética?`,lista:DE,correcta:corrD,
    ideal:`DE = ${deR} kcal/kg MLG. Por debajo de 30 el hipotálamo reduce la pulsatilidad de GnRH → LH y estradiol bajos → amenorrea y pérdida ósea; también baja la T3.`,
    porCat:o=>`DE = (${fmt(ing)} − ${eee}) / ${mlg} = ${deR} → ${corrD}.`,pista:'(ingesta − ejercicio) ÷ MLG.'}));
  const OT=['Adaptación al déficit energético: T3 baja con TSH normal','Hipotiroidismo primario: iniciar levotiroxina','Hipertiroidismo subclínico','Resultado normal'];
  pool.push(MC(g,{id:'t3',fija:true,nivel:'avanzado',orden:2,etiqueta:'Eje tiroideo',
    enunciado:'TSH 1.9 µUI/mL (normal) y T3 libre 2.0 pg/mL (baja). ¿Interpretación?',correcta:OT[0],
    ideal:'Con baja disponibilidad energética la deiodinasa tipo 1 reduce la conversión de T4 a T3 para bajar el gasto (síndrome de T3 baja). La TSH normal descarta enfermedad tiroidea primaria.',
    pista:'En el hipotiroidismo primario, ¿qué hace la TSH?',
    distractores:[{t:OT[1],por:'En el hipotiroidismo primario la TSH sube. Dar levotiroxina aumentaría el gasto y profundizaría el déficit.'},{t:OT[2],por:'En el hipertiroidismo la TSH estaría suprimida y las hormonas tiroideas elevadas.'},{t:OT[3],por:'La T3 libre está baja; es una adaptación al déficit, no un resultado normal.'}]}));
  const OH=['Hierro 60–120 mg en días alternos, por la mañana, lejos de café, té y calcio','Hierro por la noche tras entrenar, con un vaso de leche','200 mg de hierro al día en tres tomas','No suplementar: es pseudoanemia del deportista'];
  pool.push(MC(g,{id:'hierro',nivel:'avanzado',orden:3,etiqueta:'Orientación sobre el suplemento de hierro',
    enunciado:'Ferritina 14 ng/mL, Hb 11.6 g/dL. El médico indicó hierro oral; entrena mañana y tarde. ¿Qué orientación nutricia das sobre cómo tomarlo?',correcta:OH[0],
    ideal:'Cada dosis de hierro y cada sesión intensa elevan la hepcidina ~24 h (pico 3–6 h después del ejercicio); la hepcidina degrada la ferroportina del enterocito. Días alternos y por la mañana aprovechan la ventana de hepcidina baja.',
    pista:'Hepcidina: ¿cuándo sube?',
    distractores:[{t:OH[1],por:'Por la tarde-noche la hepcidina está en su pico tras el ejercicio y por ritmo circadiano; el calcio de la leche compite por el transportador DMT1.'},{t:OH[2],por:'Dosis diarias divididas mantienen la hepcidina alta todo el tiempo: baja la absorción fraccional y aumentan los efectos gastrointestinales.'},{t:OH[3],por:'La pseudoanemia dilucional tiene ferritina normal; 14 ng/mL indica reservas agotadas.'}]}));
  if(deCat!=='optima')pool.push(PES(g,{ok:{p:'Ingesta energética inadecuada',e:'restricción voluntaria de hidratos y grasas para bajar de peso',s:`disponibilidad energética de ${deR} kcal/kg MLG${deCat==='baja'?' y amenorrea de 5 meses':' y ciclos irregulares'}`},
    valida:{p:'Creencias y actitudes perjudiciales sobre alimentos',e:'idea de que el pan, la tortilla y los aceites impiden bajar de peso',s:'evita cereales y grasas "para no subir"',porque:'La creencia es real y hay que trabajarla, pero es la CAUSA de la baja disponibilidad energética. El problema que pone en riesgo el hueso, el ciclo menstrual y el rendimiento es la ingesta energética inadecuada.'},
    alt:pesAlt(g,['excesoE','alcohol','deglucion']),ideal:'La baja disponibilidad energética es el problema raíz de REDs; la amenorrea y la T3 baja son sus consecuencias medibles, y la restricción de hidratos y grasas es la causa modificable.'}));
  return{sub:'REDs',plan:{kcal:r50(45*mlg+eee),p:Math.round(1.6*peso),hc:Math.round(6*peso)},severe:deCat==='baja',
    paciente:{nombre:nombre(g,'F'),sexo,edad,ocup:`Atleta de ${g.pick(['triatlón','fondo','ciclismo','gimnasia'])}`,exp:expNum(g)},
    motivo:'Bajo rendimiento en las últimas semanas, fatiga persistente y frío constante. Ciclos irregulares; quiere "bajar 2 kg más".',
    antecedentes:[['Ginecológicos',deCat==='baja'?'Amenorrea secundaria de 5 meses; prueba de embarazo negativa':'Ciclos de 35–45 días'],['Lesiones',deCat==='baja'?'Fractura por estrés de metatarsiano hace 7 meses':'Sin fracturas'],['Gasto del ejercicio',`≈${eee} kcal/d (potenciómetro y GPS)`],['Conducta alimentaria','Evita pan, tortilla y aceites "para no subir"']],
    signos:[['FC reposo',`${g.int(40,50)} lpm`],['Presión arterial',`${g.int(90,104)}/${g.int(56,66)} mmHg`]],
    antropo:[['Peso',`${peso} kg`],['Talla',`${talla} m`],['Grasa corporal (DXA)',`${grasa} %`],['Masa libre de grasa',`${mlg} kg`]],
    dieta:{texto:'Desayuno: café negro + claras con espinaca. Comida: ensalada con pechuga, sin tortilla. Colación: manzana. Cena: yogur griego. Durante entrenamientos largos: sólo agua.',est:`Ingesta reportada ≈ ${fmt(ing)} kcal/d.`},
    labs:[{grupo:'Biometría y hierro',items:[lab('Hemoglobina',11.6,'g/dL',12,15.5),lab('Ferritina',14,'ng/mL',35,300,0),lab('Saturación de transferrina',15,'%',20,50,0)]},
      {grupo:'Endocrino',items:[lab('TSH',1.9,'µUI/mL',0.4,4),lab('T3 libre',2.0,'pg/mL',2.3,4.2),lab('Estradiol',deCat==='baja'?18:46,'pg/mL',30,120,0)]},
      {grupo:'Química sanguínea',items:[lab('Glucosa',g.int(70,82),'mg/dL',70,99,0),lab('Vitamina D 25-OH',g.int(18,26),'ng/mL',30,100,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(205,230),'mg/dL',null,200,0),lab('LDL',g.int(130,150),'mg/dL',null,130,0),lab('HDL',g.int(58,70),'mg/dL',50,null,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.022,1.028),3),'',1.005,1.025,3),qual('Cetonas','+','Negativo',true)]}],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100),mlg,ing,eee},pool,dxFinal:`Disponibilidad energética ${deR} kcal/kg MLG (${corrD.split(':')[0].toLowerCase()}) con deficiencia de hierro`};
}

registrar('car',{nombre:'Alto Rendimiento',
  temas:[{id:'fuerza',n:'Fuerza e hipertrofia',min:'basico'},{id:'resistencia',n:'Resistencia',min:'basico'},{id:'equipo',n:'Deportes de equipo',min:'basico'},{id:'estetica',n:'Corte / deportes estéticos',min:'intermedio'},{id:'reds',n:'REDs (baja disponibilidad energética)',min:'avanzado'}],
  build:buildSport});
})();
