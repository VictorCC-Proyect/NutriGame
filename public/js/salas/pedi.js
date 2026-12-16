"use strict";
/* =====================================================================
   Sala: PEDIATRÍA — escolar con exceso de peso, lactante (alimentación
   complementaria) y desnutrición aguda en preescolares.
   Puntajes Z con tablas OMS aproximadas (interpolación lineal).
   ===================================================================== */
(function(){
/* Enunciados PES que no cuadran, propios de pediatría */
const ALT_PED={
  protExc:{p:'Ingesta excesiva de proteína',e:'fórmula o leche concentrada por mala dilución',s:'densidad urinaria >1.025 y peso/talla Z >+2',por:'La densidad urinaria y el peso para la talla no muestran ese patrón; no hay datos de exceso proteico.'},
  gastro:{p:'Pérdida de peso no intencionada',e:'gastroenteritis aguda',s:'pérdida >5 % del peso en una semana',por:'No hay diarrea aguda ni pérdida de peso reciente registradas en este niño.'},
  pantallas:{p:'Inactividad física',e:'más de 4 horas diarias frente a pantallas',s:'sin actividad física fuera de la escuela',por:'El expediente no documenta ese tiempo de pantallas ni falta total de actividad.'}
};
const CAT_E=['Delgadez','Peso normal','Sobrepeso','Obesidad'];
/* Cintura/talla plausible por diagnóstico (≥0.50 = riesgo): la cintura se deriva de la talla para que sea coherente con el IMC */
const ICT={'Delgadez':[0.38,0.41],'Peso normal':[0.41,0.46],'Sobrepeso':[0.48,0.53],'Obesidad':[0.54,0.61]};
const ANEM_I=['Sin anemia','Anemia leve','Anemia moderada','Anemia grave'];

function aguaPregunta(peso,orden,nivel){
  const v=Math.round(Clin.holliday(peso));
  return NUM({id:'agua',nivel,orden,etiqueta:'Requerimiento hídrico',
    enunciado:`Calcula el requerimiento de líquidos con Holliday-Segar. Peso ${peso} kg.`,unidad:'mL/d',valor:v,tol:Math.max(15,v*0.02),
    pasos:peso<=10?`${peso} kg × 100 mL = ${fmt(v)} mL/d.`:peso<=20?`1,000 mL (primeros 10 kg) + 50 × ${r1(peso-10,1)} kg = ${fmt(v)} mL/d.`:`1,000 + 500 (segundos 10 kg) + 20 × ${r1(peso-20,1)} kg = ${fmt(v)} mL/d.`,
    errores:[...(peso>10?[{valor:Math.round(100*peso),tol:20,por:'Multiplicaste todo el peso por 100 mL/kg. Holliday-Segar es escalonado porque el gasto metabólico (y con él las pérdidas insensibles y el agua de oxidación) no crece en proporción lineal al peso: por cada kg adicional el niño gasta menos energía relativa, y se calcula ~1 mL de agua por kcal gastada.'}]:[]),
      {valor:Math.round(30*peso),tol:15,por:'Usaste 30 mL/kg, una regla de adultos. Los niños tienen mayor superficie corporal relativa, mayor tasa metabólica por kg y riñones con menor capacidad de concentración, así que necesitan más agua por kilogramo.'}],
    porGenerico:'Escalones: 100 mL/kg (primeros 10 kg), 50 mL/kg (siguientes 10), 20 mL/kg (resto).',pista:'100 / 50 / 20 mL por kg en escalones de 10 kg.'});
}

/* ---------- Escolar 8–13 años ---------- */
function buildEscolar(g){
  const sexo=g.pick(['M','F']), edad=g.int(8,13);
  let cat=g.pick([CAT_E[1],CAT_E[2],CAT_E[2],CAT_E[3],CAT_E[3],CAT_E[0]]);
  const meses=edad*12+g.int(0,11);
  const zObj=cat===CAT_E[0]?g.rnd(-2.8,-2.2):cat===CAT_E[1]?g.rnd(-0.6,0.8):cat===CAT_E[2]?g.rnd(1.2,1.85):g.rnd(2.2,3.1);
  // Talla y peso generados con las tablas LMS oficiales OMS 2007; el Z se recalcula de los valores redondeados
  const tallaCm=r1(Zoms.x(g.rnd(-0.8,0.9),Zoms.lmsTE(sexo,meses),false),1), talla=r1(tallaCm/100,3);
  const peso=r1(Zoms.x(zObj,Zoms.lmsIMC(sexo,meses),true)*talla*talla,1);
  const imc=r1(Clin.imc(peso,talla),1);
  const z=r1(Zoms.imcEdad(sexo,meses,peso/(talla*talla)),2), tallaZ=r1(Zoms.tallaEdad(sexo,meses,tallaCm),2);
  const zc=z<-2?CAT_E[0]:z>2?CAT_E[3]:z>1?CAT_E[2]:CAT_E[1]; if(zc!==cat)cat=zc; // garantiza coherencia tras redondear
  const tallaM=r1(talla,2);
  const pool=[];
  pool.push(Gen.imc({peso,talla:tallaM},1));
  pool.push(MC(g,{id:'clsZ',nivel:'basico',orden:2,etiqueta:'Diagnóstico antropométrico',
    enunciado:`El software de crecimiento OMS reporta IMC/edad Z = ${z>0?'+':''}${z}. ¿Diagnóstico?`,correcta:cat,
    ideal:`OMS 5–19 años: Z >+1 sobrepeso, >+2 obesidad, <−2 delgadez. Con Z ${z} → ${cat}. En niños el IMC cambia con la edad (el rebote adiposo ocurre hacia los 5–7 años), por eso se interpreta contra la referencia por edad y sexo, no con los cortes de adulto.`,
    pista:'Cortes OMS de 5 a 19 años en puntaje Z.',
    distractores:CAT_E.filter(x=>x!==cat).map(x=>({t:x,por:`${x} no corresponde a Z ${z}. ${imc<25&&cat===CAT_E[3]?`Si pensaste en los cortes de adulto, un IMC de ${imc} parecería "normal", pero a los ${edad} años es más de 2 desviaciones estándar sobre la mediana.`:'Los cortes de OMS en escolares son Z +1 (sobrepeso), +2 (obesidad) y −2 (delgadez).'} Un diagnóstico erróneo cambia el objetivo: en exceso de peso se busca frenar la ganancia mientras el niño crece; en delgadez, asegurar energía y proteína para el crecimiento lineal.`}))}));
  pool.push(aguaPregunta(peso,5,'basico'));
  if(cat===CAT_E[2]||cat===CAT_E[3]){
    const OP=['Mantener el peso mientras crece en estatura','Pérdida gradual de hasta 0.5 kg por mes','Pérdida de 1 kg por semana con 1,000 kcal','Sin intervención: "ya va a estirar"'];
    const corr=cat===CAT_E[2]?OP[0]:edad<=11?OP[1]:OP[1];
    pool.push(MC(g,{id:'metaPed',nivel:'intermedio',orden:3,etiqueta:'Objetivo de peso',
      enunciado:`${cat}, ${edad} años, IMC/edad Z ${z}. ¿Cuál es el objetivo de peso?`,correcta:corr,
      ideal:cat===CAT_E[2]?'En sobrepeso, mantener el peso permite que el crecimiento en talla baje el IMC de forma gradual sin restringir nutrimentos para el crecimiento (comité de expertos AAP).':'En obesidad escolar se acepta una pérdida gradual de hasta ~0.5 kg/mes; el crecimiento lineal hace el resto. Restricciones mayores comprometen la velocidad de crecimiento y la mineralización ósea, que dependen de energía, proteína, calcio y zinc suficientes.',
      pista:'El niño sigue creciendo en talla.',
      distractores:OP.filter(x=>x!==corr).map(x=>({t:x,por:{
        [OP[0]]:`Con Z ${z} (obesidad), sólo mantener el peso tarda demasiado en normalizar el IMC; se acepta una pérdida gradual.`,
        [OP[1]]:'En sobrepeso no hace falta perder peso: mantenerlo mientras aumenta la talla reduce el IMC sin riesgo para el crecimiento.',
        [OP[2]]:'Una dieta de 1,000 kcal en un escolar no cubre lo necesario para crecer: se pierde masa magra, baja la velocidad de crecimiento y aumenta el riesgo de conductas alimentarias de riesgo.',
        [OP[3]]:'El exceso de peso infantil tiende a persistir: ~80 % de los adolescentes con obesidad la mantienen en la adultez, y la resistencia a la insulina ya puede estar presente.'
      }[x]}))}));
  }
  /* Azúcar añadido del recordatorio */
  const ITEMS=[['Refresco de cola 600 mL',63],['Jugo de caja 250 mL',24],['Yogur bebible 250 mL',26],['Pan dulce (1 concha)',18],['Cereal azucarado 30 g',11],['Pastelito empaquetado',21],['Agua de sabor 500 mL (2 cdas de azúcar)',20],['Galletas rellenas (4)',14]];
  const it=g.sample(ITEMS,4), tot=it.reduce((s,i)=>s+i[1],0);
  pool.push(NUM({id:'azucar',nivel:'intermedio',orden:4,etiqueta:'Azúcares añadidos',
    enunciado:'Suma los gramos de azúcar añadido de las etiquetas del recordatorio. ¿Cuántos gramos consumió?',unidad:'g',valor:tot,tol:1,
    pasos:`${it.map(i=>i[1]).join(' + ')} = ${tot} g. Recomendación para niños (AHA): <25 g/d (≈6 cucharaditas); OMS: <10 % de la energía, idealmente <5 %.`,
    errores:[{valor:Math.round(tot/4),tol:1,por:'Convertiste a cucharaditas (1 cdita ≈ 4 g), pero se pedían gramos.'}],
    porGenerico:'Suma los valores de cada etiqueta.',pista:'Revisa el recordatorio: cada producto trae sus gramos.'}));
  if(cat===CAT_E[2]||cat===CAT_E[3])pool.push(PES(g,{ok:{p:'Ingesta excesiva de azúcares añadidos',e:'bebidas y productos azucarados en la escuela y en casa',s:`${tot} g de azúcar añadido al día e IMC/edad Z ${z>0?'+':''}${z}`},
    alt:[ALT_PED.protExc,ALT_PED.gastro,ALT_PES.deglucion],ideal:`La recomendación para niños es <25 g/d de azúcar añadido; consume ${tot} g. Las bebidas azucaradas aportan energía sin saciedad (el líquido no activa la misma respuesta de saciedad que el sólido) y se asocian directamente al exceso de peso infantil.`}));
  const dx=`Escolar de ${edad} años · ${cat} (IMC/E Z ${z})`;
  return{sub:'Escolar',
    paciente:{nombre:nombreNino(g,sexo),sexo,edad,ocup:edad<=11?`${edad-5}.º de primaria`:`${edad-11}.º de secundaria`,exp:expNum(g)},
    motivo:`La madre consulta porque ${cat===CAT_E[0]?'"come muy poco y está muy delgado"':cat===CAT_E[1]?'quiere saber si su peso es adecuado':'"ha subido mucho de peso en el último año"'}.`,
    antecedentes:[['Perinatales',`Peso al nacer ${r1(g.rnd(2.8,3.9),1)} kg; lactancia materna ${g.int(1,12)} meses`],['Familiares',g.pick(['Madre con obesidad; padre con DM2','Padres con sobrepeso','Sin antecedentes relevantes'])],['Actividad',`${g.int(1,5)} h/d frente a pantallas; educación física 2 veces/semana`]],
    signos:[['Presión arterial',`${g.int(96,116)}/${g.int(58,74)} mmHg`],['Acantosis nigricans',cat===CAT_E[3]?'Cuello':'Ausente'],['Tanner',edad>=11?g.pick(['II','III']):'I']],
    antropo:[['Peso',`${peso} kg`],['Talla',`${r1(talla*100,1)} cm`],['IMC/edad (OMS)',`Z ${z>0?'+':''}${z}`],['Talla/edad (OMS)',`Z ${tallaZ>0?'+':''}${tallaZ}`],['Cintura',`${Math.round(tallaCm*g.rnd(...ICT[cat]))} cm`]],
    dieta:{texto:`Desayuno: ${g.pick(['cereal con leche','pan dulce y leche con chocolate','nada antes de la escuela'])}. Recreo: torta y producto de la tiendita. Comida: sopa, guisado, tortillas. Cena: quesadillas o pan. Etiquetas de lo que consumió ayer: ${it.map(i=>`${i[0]} — ${i[1]} g de azúcar`).join('; ')}.`,est:'Consumo de verdura bajo; agua natural <2 vasos/d.'},
    labs:[{grupo:'Química sanguínea',items:[lab('Glucosa en ayuno',g.int(78,cat===CAT_E[3]?104:94),'mg/dL',70,99,0),lab('Insulina',r1(g.rnd(cat===CAT_E[3]?14:4,cat===CAT_E[3]?28:12),1),'µU/mL',2.6,24.9),lab('ALT',g.int(14,cat===CAT_E[3]?48:28),'U/L',7,30,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(140,cat===CAT_E[3]?205:175),'mg/dL',null,170,0),lab('Triglicéridos',g.int(60,cat===CAT_E[3]?170:95),'mg/dL',null,100,0),lab('HDL',g.int(cat===CAT_E[3]?36:46,cat===CAT_E[3]?46:62),'mg/dL',45,null,0)]},
      {grupo:'Biometría',items:[lab('Hemoglobina',r1(g.rnd(11.8,14),1),'g/dL',11.5,15.5)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.012,1.026),3),'',1.005,1.030,3),qual('Glucosa','Negativo','Negativo')]}],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100)},
    pool,dxFinal:dx};
}

/* ---------- Lactante 6–11 meses ---------- */
const PROB={
  vaca:{t:'Leche entera de vaca como bebida principal antes del año',rec:'Desayuno: biberón de 240 mL de leche entera de vaca. Durante el día: 3 biberones más (≈ 900 mL/d). Probaditas de caldo y galleta. Rechaza la carne.',
    por:'La leche de vaca antes de los 12 meses aporta poco hierro de baja biodisponibilidad, su calcio y caseína inhiben la absorción del hierro de otros alimentos, desplaza alimentos ricos en hierro y puede causar microsangrado intestinal. Además, su carga renal de solutos (proteína y sodio) es alta para el riñón inmaduro.'},
  miel:{t:'Miel añadida a los alimentos antes del año',rec:'Desayuno: papilla de avena endulzada con miel de abeja "para que suba de peso". Comida: puré de verduras con pollo. Pecho a libre demanda.',
    por:'La miel puede contener esporas de Clostridium botulinum. El intestino del lactante aún no tiene una microbiota que impida su germinación; la toxina bloquea la liberación de acetilcolina y causa botulismo infantil (hipotonía, estreñimiento, dificultad para succionar).'},
  jugo:{t:'Jugos y bebidas azucaradas en biberón',rec:'Pecho a libre demanda. Entre comidas: jugo de manzana en biberón (≈ 350 mL/d) y agua de sabor. Comidas: papillas de fruta y verdura.',
    por:'Los jugos no aportan ventaja nutricional sobre la fruta entera, desplazan alimentos densos en energía y hierro, la fructosa y el sorbitol del jugo de manzana causan diarrea osmótica, y el contacto prolongado con el biberón favorece caries de la primera infancia.'},
  tardio:{t:'Inicio tardío de la alimentación complementaria',rec:'Sólo pecho a libre demanda; no ha probado otros alimentos "porque todavía no tiene dientes".',
    por:'A partir de los 6 meses la leche materna ya no cubre el hierro ni el zinc: las reservas de hierro fetal se agotan hacia los 4–6 meses. Retrasar los alimentos complementarios aumenta el riesgo de anemia ferropénica y de rechazo a texturas.'}
};
function buildLactante(g){
  const sexo=g.pick(['M','F']), meses=g.int(6,11);
  const probK=meses<8?g.pick(['vaca','miel','jugo','tardio']):g.pick(['vaca','miel','jugo','tardio']);
  const anem=(probK==='vaca'||probK==='tardio')?g.pick([ANEM_I[1],ANEM_I[2]]):g.pick([ANEM_I[0],ANEM_I[1]]);
  const hb=r1(anem===ANEM_I[0]?g.rnd(11.2,12.6):anem===ANEM_I[1]?g.rnd(10.0,10.9):g.rnd(8.1,9.8),1);
  const longitud=r1(Zoms.x(g.rnd(-1,1),Zoms.lmsTE(sexo,meses),false),1), peso=r1(Zoms.x(g.rnd(-0.8,0.6),Zoms.lmsPT(sexo,longitud,meses),true),1), plZ=r1(Zoms.pesoTalla(sexo,meses,longitud,peso),1), teLZ=r1(Zoms.tallaEdad(sexo,meses,longitud),1);
  const pool=[];
  const probs=Object.keys(PROB);
  pool.push(MC(g,{id:'acProb',nivel:'basico',orden:1,etiqueta:'Alimentación complementaria',
    enunciado:'Revisa el recordatorio que cuenta la madre. ¿Cuál es el principal problema de la alimentación?',correcta:PROB[probK].t,ideal:PROB[probK].por,
    pista:'Busca en el recordatorio la práctica que no corresponde a esta edad.',
    distractores:probs.filter(k=>k!==probK).map(k=>({t:PROB[k].t,por:`Esa práctica no aparece en el recordatorio de este lactante. Lo que sí aparece es: ${PROB[probK].t.toLowerCase()}. ${PROB[probK].por}`}))}));
  pool.push(clasif(g,{id:'anemInf',nivel:'basico',orden:2,etiqueta:'Anemia',
    enunciado:`Hb ${hb} g/dL a los ${meses} meses. ¿Cómo se clasifica (OMS, 6–59 meses)?`,lista:ANEM_I,correcta:anem,
    ideal:`OMS 6–59 meses: anemia <11.0 g/dL; leve 10.0–10.9, moderada 7.0–9.9, grave <7.0. Hb ${hb} → ${anem}. En esta edad el hierro es crítico para la mielinización y el desarrollo de neurotransmisores (dopamina); la deficiencia puede dejar secuelas cognitivas aun después de corregirla.`,
    porCat:o=>`${o} no corresponde a Hb ${hb}. Cortes OMS 6–59 meses: <11.0 anemia; leve 10.0–10.9; moderada 7.0–9.9; grave <7.0.`,pista:'OMS: corte 11.0 g/dL de 6 a 59 meses.'}));
  pool.push(aguaPregunta(peso,4,'basico'));
  const OP=['Carne de res, pollo o hígado molidos','Jugo de naranja natural','Cereal de arroz sin fortificar','Gelatina de agua'];
  pool.push(MC(g,{id:'hierroAc',fija:true,nivel:'intermedio',orden:3,etiqueta:'Fuente de hierro',
    enunciado:'¿Qué alimento priorizas para cubrir el hierro en esta etapa?',correcta:OP[0],
    ideal:'El hierro hemo de las carnes se absorbe 15–35 % por una vía propia (no depende del pH ni lo inhiben fitatos), frente a 2–10 % del hierro no hemo vegetal. Por eso la OMS recomienda carnes desde el inicio de la alimentación complementaria.',
    pista:'Hierro hemo vs. no hemo.',
    distractores:[{t:OP[1],por:'La vitamina C mejora la absorción del hierro no hemo al reducir Fe³⁺ a Fe²⁺, pero el jugo no contiene hierro y antes del año desplaza alimentos más densos.'},
      {t:OP[2],por:'Sin fortificar aporta muy poco hierro, y el arroz contiene fitatos que lo quelan.'},
      {t:OP[3],por:'La gelatina aporta casi sólo agua y azúcar; su colágeno es una proteína incompleta (sin triptófano) y no tiene hierro.'}]}));
  const PESL={vaca:{p:'Ingesta inadecuada de hierro',e:'leche entera de vaca como bebida principal antes del año',s:`Hb de ${hb} g/dL y ${PROB.vaca.rec.match(/≈ \d+ mL\/d/)[0]} de leche de vaca`},
    tardio:{p:'Ingesta inadecuada de hierro',e:'inicio tardío de la alimentación complementaria',s:`Hb de ${hb} g/dL y sólo leche materna a los ${meses} meses`},
    jugo:{p:'Patrón de alimentación no deseable',e:'jugos en biberón que desplazan alimentos sólidos',s:'≈350 mL/d de jugo de manzana en biberón'},
    miel:{p:'Conocimiento deficiente relacionado con alimentación y nutrición',e:'creencia de que la miel ayuda a subir de peso',s:`ofrece miel de abeja a un lactante de ${meses} meses`}}[probK];
  if(!((probK==='vaca'||probK==='tardio')&&anem===ANEM_I[0]))pool.push(PES(g,{ok:PESL,alt:[ALT_PED.protExc,ALT_PED.gastro,ALT_PES.deglucion],ideal:`El problema se sustenta con lo que la madre relata y con los datos medidos. ${PROB[probK].por}`}));
  const dx=`Lactante de ${meses} meses · ${PROB[probK].t.toLowerCase()} · ${anem}`;
  return{sub:'Lactante',
    paciente:{nombre:nombreNino(g,sexo),sexo,edad:`${meses} meses`,ocup:'Lactante',exp:expNum(g)},
    motivo:`Consulta de niño sano a los ${meses} meses. La madre refiere ${g.pick(['que "come poquito"','palidez','que duerme mucho','que no sabe qué darle de comer'])}.`,
    antecedentes:[['Perinatales',`Término, ${r1(g.rnd(2.9,3.6),1)} kg al nacer`],['Lactancia',probK==='vaca'?'Pecho hasta los 4 meses; después leche entera de vaca':'Materna a libre demanda'],['Vacunación','Completa para la edad']],
    signos:[['FC',`${g.int(110,138)} lpm`],['Palidez de tegumentos',anem!==ANEM_I[0]?'Presente':'Ausente']],
    antropo:[['Peso',`${peso} kg`],['Longitud',`${longitud} cm`],['Peso/longitud (OMS)',`Z ${plZ}`],['Longitud/edad (OMS)',`Z ${teLZ}`],['Perímetro cefálico',`${r1(g.rnd(42,45.5),1)} cm`]],
    dieta:{texto:PROB[probK].rec,est:'Recordatorio referido por la madre.'},
    labs:[{grupo:'Biometría hemática',items:[lab('Hemoglobina',hb,'g/dL',11,14),lab('VCM',anem===ANEM_I[0]?g.int(74,82):g.int(62,71),'fL',70,86,0),lab('Ferritina',anem===ANEM_I[0]?g.int(20,60):g.int(4,11),'ng/mL',12,200,0)]},
      {grupo:'Química',items:[lab('Glucosa',g.int(72,92),'mg/dL',60,100,0),lab('Albúmina',r1(g.rnd(3.6,4.4),1),'g/dL',3.4,4.8)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.005,1.015),3),'',1.002,1.030,3),qual('Proteínas','Negativo','Negativo')]},
      {grupo:'Perfil lipídico',items:[qual('No indicado a esta edad','—','—')]}],
    prefill:{sexo,edad:0,peso,talla:Math.round(longitud)},
    pool,dxFinal:dx};
}

/* ---------- Desnutrición aguda 1–4 años ---------- */
function buildDesn(g,dif){
  const sexo=g.pick(['M','F']), meses=g.int(12,59);
  const esc=g.pick(['moderada','grave_z','grave_pb','grave_edema','cronica']);
  const teZ=r1(esc==='cronica'?g.rnd(-2.9,-2.2):g.rnd(-1.6,0.2),1);
  const talla=r1(Zoms.x(teZ,Zoms.lmsTE(sexo,meses),false),1);
  const ptObj=esc==='moderada'?g.rnd(-2.85,-2.15):esc==='grave_z'?g.rnd(-3.6,-3.15):esc==='grave_pb'?g.rnd(-2.8,-2.15):esc==='grave_edema'?g.rnd(-1.8,-0.8):g.rnd(-0.6,0.5);
  const peso=r1(Zoms.x(ptObj,Zoms.lmsPT(sexo,talla,meses),true),1);
  const ptZ=r1(Zoms.pesoTalla(sexo,meses,talla,peso),1);
  const pb=r1(esc==='grave_pb'?g.rnd(10.6,11.4):esc==='moderada'?g.rnd(11.6,12.4):esc==='grave_z'?g.rnd(11.6,12.3):g.rnd(12.6,14.2),1);
  const edema=esc==='grave_edema';
  const C=['Desnutrición aguda moderada','Desnutrición aguda grave','Talla baja (desnutrición crónica) sin emaciación','Estado nutricio normal'];
  const corr=esc==='moderada'?C[0]:esc==='cronica'?C[2]:C[1];
  const pool=[];
  pool.push(MC(g,{id:'desnCls',nivel:'intermedio',orden:1,etiqueta:'Diagnóstico nutricio',
    enunciado:`P/T Z ${ptZ}, T/E Z ${teZ}, perímetro braquial ${pb} cm, edema bilateral: ${edema?'sí (godete +)':'no'}. ¿Diagnóstico?`,correcta:corr,
    ideal:corr===C[1]?`Es grave porque cumple al menos uno de los criterios OMS: P/T <−3 Z, perímetro braquial <11.5 cm o edema bilateral${esc==='grave_pb'?`. Aquí el P/T (${ptZ}) parece moderado, pero el perímetro braquial (${pb} cm) lo clasifica como grave: basta un criterio`:esc==='grave_edema'?'. El edema (kwashiorkor) indica grave aunque el peso no se vea tan bajo: el líquido retenido enmascara la pérdida de tejido; se debe a hipoalbuminemia, estrés oxidativo y fuga capilar':''}.`:corr===C[0]?`P/T entre −2 y −3 Z y perímetro braquial 11.5–12.4 cm, sin edema → aguda moderada.`:`P/T normal (Z ${ptZ}) con T/E <−2 (Z ${teZ}): retraso del crecimiento lineal por déficit prolongado, sin emaciación actual.`,
    pista:'Grave: P/T <−3, PB <11.5 cm o edema. Basta uno. La talla/edad mide cronicidad.',
    distractores:C.filter(x=>x!==corr).map(x=>({t:x,por:{
      [C[0]]:corr===C[1]?`${esc==='grave_pb'?`Te guiaste por el P/T (${ptZ}), pero el perímetro braquial de ${pb} cm (<11.5) ya clasifica como grave.`:esc==='grave_edema'?'El edema bilateral clasifica como grave por sí solo, sin importar el P/T.':`El P/T de ${ptZ} es menor de −3 Z: grave.`} Subclasificar retrasa el manejo hospitalario y el protocolo de estabilización.`:`El P/T (${ptZ}) es normal; el problema está en la talla.`,
      [C[1]]:corr===C[0]?`No cumple criterios de grave: P/T ${ptZ} (≥−3), PB ${pb} cm (≥11.5) y sin edema.`:`No hay emaciación: P/T ${ptZ} y PB ${pb} cm normales.`,
      [C[2]]:`La talla/edad es ${teZ} (≥−2); no hay retraso de talla significativo. El problema es agudo (pérdida reciente de tejido).`,
      [C[3]]:`No es normal: ${corr===C[2]?`la talla/edad es ${teZ} Z`:`el P/T es ${ptZ} Z${edema?' y hay edema':''}`}.`
    }[x]}))}));
  pool.push(aguaPregunta(peso,3,'basico'));
  const TE=['Talla adecuada para la edad','Talla baja','Talla baja severa','Talla alta'];
  const corrTE=teZ<-3?TE[2]:teZ<-2?TE[1]:teZ>2?TE[3]:TE[0];
  pool.push(MC(g,{id:'tallaE',nivel:'basico',orden:2,etiqueta:'Crecimiento lineal',
    enunciado:`Talla/edad Z ${teZ}. ¿Cómo la interpretas?`,correcta:corrTE,
    ideal:`OMS: talla/edad <−2 Z talla baja, <−3 Z talla baja severa. Con Z ${teZ} → ${corrTE}. La talla refleja el estado nutricio de meses o años (cronicidad): el crecimiento lineal se frena cuando el déficit de energía, proteína, zinc o las infecciones repetidas se prolongan, por bajo IGF-1.`,
    pista:'Cortes OMS: −2 y −3 Z.',
    distractores:TE.filter(x=>x!==corrTE).map(x=>({t:x,por:`Con Z ${teZ} la interpretación es ${corrTE.toLowerCase()} (cortes OMS: <−2 talla baja, <−3 severa). La talla/edad distingue un problema crónico de uno agudo: el peso se pierde en semanas, la talla se retrasa en meses.`}))}));
  if(corr===C[1]&&rank(dif)>=2){
    const OP=['80–100 kcal/kg/d con fórmula F-75 en la fase de estabilización','150–220 kcal/kg/d desde el primer día','Dieta normal para la edad a libre demanda','Sólo líquidos intravenosos los primeros 5 días'];
    pool.push(MC(g,{id:'f75',fija:true,nivel:'avanzado',orden:2,etiqueta:'Realimentación',
      enunciado:'¿Cómo inicias la alimentación en la fase de estabilización?',correcta:OP[0],
      ideal:'La OMS inicia con F-75 (75 kcal y 0.9 g de proteína por 100 mL) a 80–100 kcal/kg/d, en tomas pequeñas y frecuentes. El niño gravemente desnutrido tiene atrofia intestinal, bomba Na⁺/K⁺ lenta y función hepática y cardiaca reducidas; un aporte bajo y progresivo evita el síndrome de realimentación.',
      pista:'Riesgo de síndrome de realimentación.',
      distractores:[{t:OP[1],por:'150–220 kcal/kg/d corresponde a la fase de rehabilitación (F-100), cuando el niño ya está estable. Desde el día 1, la secreción de insulina mete fósforo, potasio y magnesio a la célula y puede provocar hipofosfatemia grave, arritmias e insuficiencia cardiaca.'},
        {t:OP[2],por:'La dieta habitual tiene carga osmótica, de proteína y de sodio que el intestino atrófico y el riñón no toleran; además no garantiza un aporte controlado.'},
        {t:OP[3],por:'Mantener sin vía oral agrava la atrofia intestinal y la translocación bacteriana; los líquidos IV además arriesgan sobrecarga en un corazón atrófico. La vía oral o enteral con F-75 es la de elección.'}]}));
  }
  pool.push(PES(g,{ok:{p:'Desnutrición',e:'ingesta insuficiente de energía y proteína e infecciones repetidas',s:corr===C[2]?`talla/edad Z ${teZ}`:`peso/talla Z ${ptZ}${pb<12.5?`, perímetro braquial ${pb} cm`:''}${edema?' y edema bilateral':''}`},
    valida:{p:'Ingesta inadecuada de proteína',e:'dieta basada en café, pan, caldo de frijol y atole por inseguridad alimentaria',s:'consumo ocasional de carne, huevo o fruta',porque:'La baja ingesta de proteína de alto valor biológico es real, pero ya hay desnutrición medida con los indicadores OMS: diagnosticar sólo la ingesta subestima la severidad y retrasa el tratamiento por fases (estabilización y rehabilitación).'},
    alt:[ALT_PED.protExc,ALT_PED.pantallas,ALT_PES.deglucion],ideal:'Los indicadores antropométricos sustentan el diagnóstico; la etiología combina déficit de ingesta y el círculo infección-desnutrición: cada infección aumenta el gasto y reduce el apetito y la absorción.'}));
  const dx=`Preescolar de ${meses} meses · ${corr}`;
  return{sub:'Desnutrición',severe:corr===C[1],
    paciente:{nombre:nombreNino(g,sexo),sexo,edad:`${Math.floor(meses/12)} a ${meses%12} m`,ocup:'Preescolar',exp:expNum(g)},
    motivo:`Referido del centro de salud por ${g.pick(['pérdida de peso tras diarrea de 3 semanas','falta de apetito y bajo peso','infecciones respiratorias repetidas y bajo peso'])}.`,
    antecedentes:[['Socioeconómicos',g.pick(['Comunidad rural; inseguridad alimentaria moderada','Madre adolescente; ingreso familiar irregular','Familia de 7 integrantes, un solo ingreso'])],['Patológicos',g.pick(['3 episodios de diarrea aguda en 4 meses','Parasitosis tratada hace 2 meses','Neumonía hace 1 mes'])],['Lactancia','Destete a los '+g.int(3,12)+' meses']],
    signos:[['FC',`${g.int(96,128)} lpm`],['Edema',edema?'Bilateral en pies, godete +':'Ausente'],['Cabello',edema?'Delgado, decolorado (signo de bandera)':'Sin alteraciones']],
    antropo:[['Peso',`${peso} kg`],['Talla',`${talla} cm`],['Peso/talla (OMS)',`Z ${ptZ}`],['Talla/edad (OMS)',`Z ${teZ}`],['Perímetro braquial',`${pb} cm`]],
    dieta:{texto:'Desayuno: café con leche y pan. Comida: caldo de frijol con tortilla. Cena: atole. Rara vez consume carne, huevo o fruta.',est:'Ingesta referida baja en energía y proteína de alto valor biológico.'},
    labs:[{grupo:'Química sanguínea',items:[lab('Glucosa',g.int(edema?52:62,86),'mg/dL',60,100,0),lab('Albúmina',r1(edema?g.rnd(1.8,2.6):g.rnd(3.0,3.8),1),'g/dL',3.4,4.8),lab('Potasio',r1(g.rnd(3.0,4.0),1),'mmol/L',3.5,5),lab('Fósforo',r1(g.rnd(3.0,4.4),1),'mg/dL',4.0,6.5),lab('Sodio',g.int(130,138),'mmol/L',135,145,0)]},
      {grupo:'Biometría',items:[lab('Hemoglobina',r1(g.rnd(8.6,10.8),1),'g/dL',11,14),lab('Linfocitos totales',g.int(900,1800),'/µL',2000,null,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.010,1.025),3),'',1.002,1.030,3),qual('Cetonas',edema?'Negativo':'+','Negativo',!edema)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(90,130),'mg/dL',null,170,0),lab('Triglicéridos',g.int(edema?110:50,edema?160:90),'mg/dL',null,100,0)]}],
    prefill:{sexo,edad:0,peso,talla:Math.round(talla)},
    pool,dxFinal:dx};
}

registrar('pedi',{nombre:'Pediatría',
  temas:[{id:'escolar',n:'Escolar con exceso o déficit de peso',min:'basico'},{id:'lactante',n:'Lactante: alimentación complementaria',min:'basico'},{id:'desn',n:'Desnutrición aguda en preescolar',min:'intermedio'}],
  build:(g,{tema,dif})=>tema==='lactante'?buildLactante(g):tema==='desn'?buildDesn(g,dif):buildEscolar(g)});
})();
