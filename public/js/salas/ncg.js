"use strict";
/* =====================================================================
   Sala: NUTRICIÓN CLÍNICA GENERAL — DM2, HTA, dislipidemias, obesidad
   Cada paciente combina un tema principal con comorbilidades aleatorias,
   así la respuesta correcta cambia de un caso a otro.
   ===================================================================== */
(function(){
const GLUC=['Normoglucemia','Prediabetes','Diabetes tipo 2','Diabetes no confirmada: repetir la prueba'];
const TA_CATS=['Óptima','Normal','Fronteriza (normal alta)','Hipertensión grado 1','Hipertensión grado 2','Hipertensión grado 3'];
const TA_RANGOS={'Óptima':[[104,118],[66,78]],'Normal':[[121,128],[80,84]],'Fronteriza (normal alta)':[[131,138],[85,89]],'Hipertensión grado 1':[[142,158],[91,98]],'Hipertensión grado 2':[[161,178],[101,108]],'Hipertensión grado 3':[[182,196],[111,118]]};
const TA_TXT={'Óptima':'<120 y <80','Normal':'120–129 y/o 80–84','Fronteriza (normal alta)':'130–139 y/o 85–89','Hipertensión grado 1':'140–159 y/o 90–99','Hipertensión grado 2':'160–179 y/o 100–109','Hipertensión grado 3':'≥180 y/o ≥110'};
const LIP=['Hipercolesterolemia (LDL elevado)','Hipertrigliceridemia','Dislipidemia mixta','HDL bajo aislado','Perfil lipídico normal'];

/** Etiquetas de sodio de productos que trae el paciente (mg por porción consumida) */
const NA_ITEMS=[['Sopa instantánea (1 vaso)',1150],['Jamón de pavo (3 rebanadas)',690],['Bolillo (1 pieza)',380],['Queso panela (60 g)',240],['Salsa embotellada (2 cdas)',320],['Frijoles refritos de lata (1 taza)',860],['Chiles en vinagre (30 g)',450],['Papas fritas de bolsa (45 g)',260],['Cereal de caja (40 g)',190],['Salchicha de pavo (2 piezas)',740],['Consomé en polvo (1 cdita en el caldo)',920]];

function buildNcg(g,{tema,dif}){
  const sexo=g.pick(['M','F']), edad=g.int(32,68);
  const talla=r1(sexo==='M'?g.rnd(1.58,1.82):g.rnd(1.48,1.68),2);
  const imcT=tema==='obes'?g.rnd(30.5,42):g.rnd(22,33);
  const peso=r1(imcT*talla*talla,1), imc=r1(Clin.imc(peso,talla),1);
  const f={sexo,edad,talla,peso};

  /* --- Glucosa: el tema dm2 genera diabéticos (diagnóstico nuevo o conocido) --- */
  const glyc=tema==='dm2'?g.pick(['nueva','conocida','conocida']):g.pick(['normal','pre','pre','nueva','repetir']);
  let glu,a1c;
  if(glyc==='normal'){glu=g.int(78,98);a1c=r1(g.rnd(4.9,5.6),1)}
  else if(glyc==='pre'){glu=g.int(101,124);a1c=r1(g.rnd(5.3,6.3),1)}
  else if(glyc==='nueva'){glu=g.int(128,190);a1c=r1(g.rnd(6.6,8.4),1)}
  else if(glyc==='repetir'){glu=g.int(127,138);a1c=r1(g.rnd(5.8,6.3),1)} // sólo glucosa diagnóstica → pre según A1c → no confirmada
  else{const enMeta=g.chance(.4);glu=enMeta?g.int(108,128):g.int(150,230);a1c=enMeta?r1(g.rnd(6.2,6.9),1):r1(g.rnd(7.3,10.2),1)}
  const glucCat=glyc==='normal'?GLUC[0]:glyc==='pre'?GLUC[1]:glyc==='nueva'?GLUC[2]:glyc==='repetir'?GLUC[3]:null;

  /* --- Presión arterial (NOM-030-SSA2-2017) --- */
  const taCat=tema==='hta'?g.pick(TA_CATS.slice(3,6)):g.pick(TA_CATS.slice(0,4));
  const [sR,dR]=TA_RANGOS[taCat]; const pas=g.int(sR[0],sR[1]), pad=g.int(dR[0],dR[1]);

  /* --- Lípidos: CT calculado por Friedewald para que el perfil sea coherente --- */
  const lipCat=tema==='dlp'?g.pick(LIP.slice(0,4)):g.pick(LIP);
  const hdlN=sexo==='M'?[42,56]:[52,66], hdlB=sexo==='M'?[30,38]:[36,47];
  let ldl,tg,hdl;
  if(lipCat===LIP[0]){ldl=g.int(142,196);tg=g.int(85,140);hdl=g.int(...hdlN)}
  else if(lipCat===LIP[1]){ldl=g.int(82,124);tg=g.int(185,420);hdl=g.int(...hdlN)}
  else if(lipCat===LIP[2]){ldl=g.int(136,180);tg=g.int(180,360);hdl=g.int(...hdlN)}
  else if(lipCat===LIP[3]){ldl=g.int(84,122);tg=g.int(80,140);hdl=g.int(...hdlB)}
  else{ldl=g.int(72,118);tg=g.int(70,138);hdl=g.int(...hdlN)}
  const tgGrave=tema==='dlp'&&rank(dif)>=2&&lipCat===LIP[1]&&g.chance(.5);
  if(tgGrave)tg=g.int(620,1150);
  const ct=Math.round(ldl+hdl+(tg<400?tg/5:tg/5)); // Friedewald (orientativo si TG ≥400)

  const hipo=(glyc==='conocida')&&g.chance(.5);
  const insulina=hipo||glyc==='conocida'&&g.chance(.4);
  const cint=Math.round(sexo==='M'?g.rnd(imc>30?104:90,imc>30?126:104):g.rnd(imc>30?96:82,imc>30?118:96));

  const pool=[];
  pool.push(Gen.imc(f,1), Gen.imcCls(g,f,1), Gen.mifflin(f,5));
  if(imc>=30)pool.push(Gen.pesoAj(f,5));

  /* 1. Diagnóstico glucémico (ADA 2025) */
  if(glucCat){
    const ideal={
      [GLUC[0]]:`Glucosa en ayuno ${glu} mg/dL (<100) y HbA1c ${a1c} % (<5.7): ambos normales.`,
      [GLUC[1]]:`Glucosa en ayuno ${glu} mg/dL está en 100–125 → prediabetes${a1c>=5.7?`, y la HbA1c ${a1c} % (5.7–6.4) lo confirma`:`; basta un criterio alterado aunque la HbA1c (${a1c} %) sea normal`}.`,
      [GLUC[2]]:`Glucosa ${glu} mg/dL (≥126) y HbA1c ${a1c} % (≥6.5) en la misma muestra: dos criterios diagnósticos concordantes confirman la diabetes sin repetir (ADA).`,
      [GLUC[3]]:`La glucosa (${glu} mg/dL) está en rango diabético, pero la HbA1c (${a1c} %) no. Con un solo resultado diagnóstico discordante, la ADA pide repetir la prueba alterada en otra muestra antes de etiquetar diabetes.`
    }[glucCat];
    pool.push(MC(g,{id:'gluc',nivel:'basico',orden:2,etiqueta:'Diagnóstico',
      enunciado:'Con la glucosa en ayuno y la HbA1c de laboratorio, ¿cuál es el diagnóstico glucémico?',correcta:glucCat,ideal,
      pista:'Cortes ADA: ayuno 100–125 prediabetes, ≥126 diabetes; HbA1c 5.7–6.4 prediabetes, ≥6.5 diabetes.',
      distractores:GLUC.filter(x=>x!==glucCat).map(x=>({t:x,por:{
        [GLUC[0]]:`Normoglucemia exige glucosa <100 mg/dL y HbA1c <5.7 %. Aquí la glucosa es ${glu} mg/dL. Pasar por alto una alteración retrasa la intervención en la etapa en que la resistencia a la insulina todavía es reversible: la célula β aún compensa con hipersecreción.`,
        [GLUC[1]]:`Prediabetes es glucosa 100–125 o HbA1c 5.7–6.4. ${glu>=126?`Aquí la glucosa es ${glu} mg/dL, ya en rango diabético`:`Aquí la glucosa es ${glu} mg/dL`}${a1c>=6.5?` y la HbA1c ${a1c} % también`:''}.`,
        [GLUC[2]]:`Para confirmar diabetes se necesitan dos resultados alterados (dos pruebas en la misma muestra, o la misma prueba repetida). ${glu<126?`La glucosa (${glu}) no llega a 126 mg/dL.`:`Sólo la glucosa (${glu}) está en rango; la HbA1c (${a1c} %) no.`} Etiquetar diabetes sin confirmar tiene consecuencias clínicas y de seguro médico.`,
        [GLUC[3]]:`Repetir sólo aplica cuando hay un único resultado diagnóstico sin confirmar. ${glucCat===GLUC[2]?'Aquí glucosa y HbA1c están ambas en rango diabético en la misma muestra: ya está confirmado.':`Aquí ningún valor está en rango diabético.`}`
      }[x]}))}));
  }else{
    const enMeta=a1c<7;
    const C=['En meta de control (HbA1c <7 %)','Fuera de meta de control (HbA1c ≥7 %)','En remisión (HbA1c <6.5 % sin fármacos)','No evaluable sin curva de tolerancia'];
    const corr=enMeta?C[0]:C[1];
    pool.push(MC(g,{id:'a1cMeta',nivel:'basico',orden:2,etiqueta:'Control glucémico',
      enunciado:`Vive con DM2 desde hace años y toma metformina${insulina?' e insulina basal':''}. HbA1c ${a1c} %. ¿Cómo está su control?`,correcta:corr,
      ideal:`La meta general ADA es HbA1c <7 %, que refleja la glucemia promedio de ~3 meses (vida del eritrocito). Con ${a1c} % está ${enMeta?'en meta':'fuera de meta'}; cada punto de HbA1c por encima de 7 se asocia a más complicaciones microvasculares por glucosilación de proteínas y acumulación de productos de glicación avanzada (AGE).`,
      pista:'Meta habitual de HbA1c en adultos con DM2 según ADA.',
      distractores:C.filter(x=>x!==corr).map(x=>({t:x,por:{
        [C[0]]:`HbA1c ${a1c} % no es <7 %. La hemoglobina se glucosila de forma no enzimática en proporción a la glucosa promedio; ese valor refleja hiperglucemia sostenida.`,
        [C[1]]:`HbA1c ${a1c} % es <7 %: está en meta.`,
        [C[2]]:'La remisión exige HbA1c <6.5 % al menos 3 meses después de suspender los fármacos. Toma metformina, así que el valor refleja el efecto del tratamiento.',
        [C[3]]:'La curva de tolerancia sirve para diagnosticar, no para vigilar el control. En una persona con diabetes conocida, la HbA1c es el indicador de control.'
      }[x]}))}));
  }

  /* 2. Clasificación de presión arterial (NOM-030-SSA2-2017) */
  pool.push(clasif(g,{id:'ta',nivel:'basico',orden:3,etiqueta:'Presión arterial',
    enunciado:`Promedio de dos tomas en consulta: ${pas}/${pad} mmHg. ¿Cómo se clasifica según la NOM-030-SSA2-2017?`,lista:TA_CATS,correcta:taCat,
    ideal:`${pas}/${pad} mmHg cae en ${taCat} (${TA_TXT[taCat]}). Si sistólica y diastólica caen en categorías distintas, se clasifica por la más alta.`,
    porCat:o=>`${o} corresponde a ${TA_TXT[o]} mmHg. Con ${pas}/${pad}, la categoría es ${taCat}. La clasificación define la intensidad del manejo: en hipertensión, la reducción de sodio baja la presión porque disminuye el volumen extracelular y la rigidez vascular mediada por sodio.`,
    pista:'Óptima <120/80 · normal 120–129/80–84 · fronteriza 130–139/85–89 · grado 1 140–159/90–99 · grado 2 160–179/100–109 · grado 3 ≥180/≥110.'}));

  /* 3. Clasificación del perfil lipídico */
  const lipIdeal=`LDL ${ldl} (alto si ≥130), TG ${tg} (alto si ≥150), HDL ${hdl} (bajo si <${sexo==='M'?40:50}). Resultado: ${lipCat}.`;
  pool.push(MC(g,{id:'lip',nivel:'basico',orden:4,etiqueta:'Perfil lipídico',
    enunciado:`LDL ${ldl}, triglicéridos ${tg}, HDL ${hdl} mg/dL. ¿Cómo clasificas el perfil?`,correcta:lipCat,ideal:lipIdeal,
    pista:'Cortes: LDL ≥130, TG ≥150, HDL <40 (H) / <50 (M).',
    distractores:g.sample(LIP.filter(x=>x!==lipCat),3).map(x=>({t:x,por:`${x} no corresponde: ${lipIdeal} Identificar la fracción alterada importa porque cada una responde a nutrientes distintos: el LDL a la grasa saturada (que reduce la expresión hepática del receptor de LDL), los triglicéridos a los azúcares y el alcohol (que estimulan la lipogénesis y la secreción de VLDL).`}))}));

  /* 4. Intervención según la fracción alterada (cambia con el caso) */
  if([LIP[0],LIP[1],LIP[3]].includes(lipCat)&&!tgGrave){
    const OP=['Reducir grasa saturada a <7 % y añadir fibra soluble y fitoesteroles','Reducir azúcares añadidos, bebidas azucaradas y alcohol','Aumentar actividad física aeróbica y dejar de fumar','Eliminar el huevo y todo el colesterol dietético'];
    const corr={[LIP[0]]:OP[0],[LIP[1]]:OP[1],[LIP[3]]:OP[2]}[lipCat];
    const por={
      [OP[0]]:'La grasa saturada eleva el LDL al reducir la actividad del receptor hepático de LDL (vía SREBP-2); la fibra soluble atrapa ácidos biliares y obliga al hígado a usar colesterol para sintetizarlos. Es la medida para LDL alto, no para la fracción alterada en este paciente.',
      [OP[1]]:'Los azúcares (sobre todo la fructosa) y el alcohol estimulan la lipogénesis hepática y la secreción de VLDL, por eso son la medida principal en hipertrigliceridemia. En este paciente los triglicéridos no son el problema principal.',
      [OP[2]]:'El ejercicio aeróbico aumenta la lipoproteína lipasa y la síntesis de HDL; el tabaco la reduce al oxidar la apo A-I. Es la medida para HDL bajo, que no es la alteración principal aquí.',
      [OP[3]]:'El colesterol dietético tiene efecto pequeño y variable sobre el LDL sérico: la absorción intestinal se regula (NPC1L1) y la síntesis hepática compensa. Eliminar el huevo quita una proteína de buena calidad sin beneficio claro.'
    };
    pool.push(MC(g,{id:'lipInt',nivel:'intermedio',orden:7,etiqueta:'Intervención en lípidos',
      enunciado:`Perfil: LDL ${ldl}, TG ${tg}, HDL ${hdl} mg/dL. ¿Qué medida dietética atiende la alteración principal?`,correcta:corr,ideal:por[corr],
      pista:'Primero identifica cuál fracción está alterada.',
      distractores:OP.filter(x=>x!==corr).map(x=>({t:x,por:por[x]}))}));
  }

  /* 5. Hipertrigliceridemia grave (avanzado) */
  if(tgGrave){
    const OP=['Grasa total ≤15–20 % de las kcal, sin alcohol ni azúcares añadidos','Grasa 30–35 % de kcal con predominio de aceite de oliva','Restringir sólo el colesterol dietético a <200 mg/d','Dieta cetogénica para reducir triglicéridos'];
    pool.push(MC(g,{id:'tgGrave',fija:true,nivel:'avanzado',orden:8,etiqueta:'Riesgo de pancreatitis',
      enunciado:`Triglicéridos ${tg} mg/dL. ¿Cuál es la indicación dietética prioritaria?`,correcta:OP[0],
      ideal:'Con TG >500–1,000 mg/dL predominan los quilomicrones, que se forman con la grasa de la dieta. Pueden obstruir capilares pancreáticos y liberar ácidos grasos libres tóxicos por acción de la lipasa pancreática, desencadenando pancreatitis. Por eso se restringe la grasa total, no sólo la saturada, y se elimina alcohol.',
      pista:'Con TG muy altos, ¿qué lipoproteína predomina y de dónde viene?',
      distractores:[
        {t:OP[1],por:'Todo tipo de grasa dietética, incluida la monoinsaturada, se empaca en quilomicrones en el enterocito. Con TG >500 la lipoproteína lipasa ya está saturada, así que más grasa eleva todavía más los quilomicrones y el riesgo de pancreatitis.'},
        {t:OP[2],por:'El colesterol dietético apenas influye en los triglicéridos. El problema son los quilomicrones y VLDL cargados de triglicéridos.'},
        {t:OP[3],por:'Una dieta cetogénica aporta 70–80 % de la energía como grasa, que se transporta en quilomicrones: con TG de este nivel aumenta el riesgo de pancreatitis aguda.'}]}));
  }

  /* 6. Suma de sodio con conversión sal → sodio (HTA) */
  let naItems=null,salG=0,naTotal=0;
  if(tema==='hta'||(tema!=='obes'&&g.chance(.3))){
    naItems=g.sample(NA_ITEMS,4); salG=g.pick([2,3,4]);
    const naSal=Math.round(salG*1000*0.393);
    naTotal=naItems.reduce((s,i)=>s+i[1],0)+naSal;
    const sinConv=naItems.reduce((s,i)=>s+i[1],0)+salG*1000;
    pool.push(NUM({id:'sodio',nivel:'intermedio',orden:6,etiqueta:'Consumo de sodio',
      enunciado:`El paciente trajo las etiquetas de lo que consumió ayer (ver recordatorio) y además añadió ${salG} g de sal de mesa. ¿Cuántos mg de sodio consumió en total?`,unidad:'mg',valor:naTotal,tol:60,
      pasos:`Etiquetas: ${naItems.map(i=>i[1]).join(' + ')} = ${fmt(naTotal-naSal)} mg. Sal de mesa: ${salG} g × 393 mg de Na/g = ${fmt(naSal)} mg. Total = ${fmt(naTotal)} mg (meta <2,000 mg).`,
      errores:[{valor:sinConv,tol:60,por:`Sumaste la sal como si fuera sodio. El cloruro de sodio es 39.3 % sodio en peso (Na 23 g/mol ÷ NaCl 58.5 g/mol): ${salG} g de sal aportan ${fmt(naSal)} mg de sodio, no ${fmt(salG*1000)}. Confundir sal con sodio es el error más común al interpretar etiquetas y metas (5 g de sal ≈ 2 g de sodio).`},
        {valor:naTotal-naSal,tol:60,por:'Olvidaste la sal añadida en la mesa. En población mexicana la sal discrecional (mesa y cocina) aporta una fracción importante del sodio total; ignorarla subestima la exposición que eleva la presión por expansión de volumen.'}],
      porGenerico:'Suma las etiquetas y convierte la sal a sodio (multiplica por 0.393).',
      pista:'1 g de sal (NaCl) = 393 mg de sodio.'}));
  }

  /* 7. Equivalentes SMAE (DM2) */
  if(glyc==='nueva'||glyc==='conocida'||tema==='obes'){
    const nCer=g.int(2,4), nFru=g.int(0,1), nLec=g.int(0,1), nLeg=g.chance(.5)?1:0;
    const meta=15*nCer+15*nFru+12*nLec+20*nLeg;
    const ya=[nFru?'1 fruta':null,nLec?'1 leche descremada':null,nLeg?'1 leguminosa':null].filter(Boolean);
    const ocupado=15*nFru+12*nLec+20*nLeg;
    pool.push(NUM({id:'smae',nivel:'intermedio',orden:8,etiqueta:'Equivalentes (SMAE)',
      enunciado:`El desayuno debe aportar ${meta} g de hidratos de carbono. ${ya.length?`Ya incluye ${joinEs(ya)}.`:'Aún no tiene otros grupos con HC.'} ¿Cuántos equivalentes de cereal sin grasa completan la meta?`,unidad:'equivalentes',valor:nCer,tol:0,
      pasos:`HC ya cubiertos: ${ocupado} g${ya.length?` (${[nFru?'fruta 15':null,nLec?'leche descremada 12':null,nLeg?'leguminosa 20':null].filter(Boolean).join(' + ')})`:''}. Faltan ${meta-ocupado} g ÷ 15 g por equivalente de cereal = ${nCer}.`,
      errores:[{valor:Math.round(meta/15),tol:0,por:'No descontaste los hidratos que ya aportan los otros grupos del desayuno. En el conteo de HC todos los grupos con carbohidratos (fruta, leche, leguminosas, cereales) elevan la glucosa posprandial; si no se restan, la comida queda con más HC de lo planeado.'},
        ...(nLec?[{valor:Math.round((meta-15*nFru-15-20*nLeg)/15),tol:0,por:'Tomaste la leche descremada como 15 g de HC; en el SMAE aporta 12 g (lactosa). La diferencia parece pequeña, pero acumulada en el día cambia la carga glucémica.'}]:[])],
      porGenerico:'Cereal sin grasa 15 g HC · fruta 15 g · leche descremada 12 g · leguminosa 20 g.',
      pista:'Resta los HC de los otros grupos y divide el resto entre 15.'}));
  }

  /* 8. Hipoglucemia: regla 15-15 */
  if(hipo){
    const gl=g.int(52,66);
    const OP=['15 g de HC simples y revalorar glucosa a los 15 minutos','Una barra de chocolate y revalorar en una hora','Un sándwich de pan integral con queso','Esperar a la siguiente comida si está consciente'];
    pool.push(MC(g,{id:'hipo',fija:true,nivel:'intermedio',orden:9,etiqueta:'Hipoglucemia',
      enunciado:`Durante la consulta presenta sudoración y temblor; glucometría capilar ${gl} mg/dL. Está consciente. ¿Qué indicas?`,correcta:OP[0],
      ideal:'Regla 15-15 (ADA): 15 g de glucosa o azúcar (½ vaso de jugo o refresco regular, 3 cdtas de azúcar) y revalorar a los 15 min; repetir si sigue <70 mg/dL. La glucosa simple se absorbe en minutos y corrige el déficit de combustible cerebral, que depende casi por completo de glucosa.',
      pista:'Rapidez de absorción y revaloración.',
      distractores:[
        {t:OP[1],por:'La grasa del chocolate retrasa el vaciamiento gástrico (colecistocinina), así que la glucosa llega lenta mientras el cerebro sigue sin sustrato. Esperar una hora es demasiado: la neuroglucopenia progresa a confusión y convulsiones.'},
        {t:OP[2],por:'Los HC complejos con proteína y grasa se digieren y absorben más lentamente. Sirven después de corregir, para evitar recaída, pero no como tratamiento inicial.'},
        {t:OP[3],por:`Con ${gl} mg/dL ya hay síntomas adrenérgicos; si se espera, la glucosa sigue cayendo por la insulina o sulfonilurea activa y aparecen síntomas neuroglucopénicos.`}]}));
  }

  /* 9. Meta inicial de peso (obesidad) */
  if(imc>=30){
    const OP=['Perder 5–10 % del peso en 6 meses','Llegar a IMC <25 en 3 meses','Perder 1 % del peso en 6 meses','Perder 20 % en 2 meses con dieta de 800 kcal'];
    pool.push(MC(g,{id:'metaPeso',fija:true,nivel:'basico',orden:6,etiqueta:'Meta de peso',
      enunciado:`IMC ${imc} kg/m²${glyc==='conocida'||glyc==='nueva'?' con DM2':''}${tema==='hta'?' e hipertensión':''}. ¿Cuál es una meta inicial de pérdida de peso adecuada?`,correcta:OP[0],
      ideal:`Perder 5–10 % (≈ ${r1(peso*0.05,1)}–${r1(peso*0.10,1)} kg) mejora la sensibilidad a la insulina, la presión arterial y los triglicéridos. La mayor parte del beneficio metabólico ocurre con esta magnitud porque se reduce primero la grasa visceral y ectópica (hígado, páncreas).`,
      pista:'Piensa en una meta alcanzable y con beneficio metabólico demostrado.',
      distractores:[
        {t:OP[1],por:`Pasar de IMC ${imc} a <25 en 3 meses exigiría perder ${r1(peso-25*talla*talla,1)} kg: un déficit insostenible que provoca pérdida de masa magra, baja del gasto energético en reposo (termogénesis adaptativa) y rebote.`},
        {t:OP[2],por:'1 % no tiene efecto metabólico medible. Los beneficios aparecen a partir de 3–5 % y son claros con 5–10 %.'},
        {t:OP[3],por:'Las dietas de muy bajo valor calórico sin supervisión médica aumentan el riesgo de litiasis biliar (vesícula hipocinética con bilis sobresaturada de colesterol), pérdida de masa magra y desequilibrio electrolítico.'}]}));
  }

  /* 10. Energía para pérdida de peso (obesidad) */
  if(imc>=30){
    const pal=g.pick([1.3,1.4,1.5]), hcm=Math.round(talla*100);
    const mif=Clin.mifflin(sexo,peso,hcm,edad), v=Math.round(mif*pal-500);
    const ibw=Clin.hamwi(sexo,hcm), aj=Clin.adjusted(ibw,peso), conAj=Math.round(Clin.mifflin(sexo,aj,hcm,edad)*pal-500);
    pool.push(NUM({id:'kcalOb',nivel:'intermedio',orden:7,etiqueta:'Energía',
      enunciado:`Calcula la energía para pérdida de peso: Mifflin-St Jeor × factor de actividad ${pal} − 500 kcal.`,unidad:'kcal/d',valor:v,tol:Math.max(20,v*0.02),
      pasos:`GEB = 10 × ${peso} + 6.25 × ${hcm} − 5 × ${edad} ${sexo==='M'?'+ 5':'− 161'} = ${fmt(Math.round(mif))}. × ${pal} = ${fmt(Math.round(mif*pal))}. − 500 = ${fmt(v)} kcal/d.`,
      errores:[{valor:conAj,tol:25,por:'Usaste el peso ajustado dentro de Mifflin. Esa ecuación se validó con peso actual, incluso en personas con obesidad; meterle peso ajustado subestima el gasto. El peso ajustado se usa con fórmulas por kilogramo (kcal/kg o g/kg), no con Mifflin.'},
        {valor:Math.round(mif*pal),tol:25,por:'No restaste las 500 kcal. Un déficit de ~500 kcal/d produce una pérdida aproximada de 0.5 kg por semana, ritmo que preserva mejor la masa magra.'},
        {valor:Math.round(mif-500),tol:25,por:'Olvidaste el factor de actividad. El GEB sólo es el gasto en reposo; el gasto total incluye actividad y efecto térmico de los alimentos.'}],
      porGenerico:'GEB (Mifflin con peso actual) × factor de actividad − 500.',
      pista:'Mifflin usa el peso actual aunque haya obesidad.'}));
  }

  /* PES y recordatorio cuantificado según el tema principal */
  const req=Math.round(Clin.mifflin(sexo,peso,Math.round(talla*100),edad)*1.4);
  let rec=null,pesOk=null;
  if(tema==='obes'){
    rec=genRecordatorio(g,req*g.rnd(1.18,1.4));
    pesOk={p:'Ingesta excesiva de energía',e:'porciones mayores a su requerimiento energético',s:`ingesta de ${fmt(rec.tot.kcal)} kcal frente a un gasto estimado de ${fmt(req)} kcal e IMC de ${imc} kg/m²`};
  }else if(tema==='dm2'&&(glyc==='nueva'||a1c>=7)){
    pesOk={p:'Ingesta excesiva de hidratos de carbono',e:'consumo diario de bebidas azucaradas, pan dulce o harinas refinadas',s:`glucosa en ayuno de ${glu} mg/dL y HbA1c de ${a1c} %`};
  }else if(tema==='hta'){
    pesOk={p:'Ingesta excesiva de sodio',e:'consumo frecuente de productos procesados y sal añadida en la mesa',s:`≈ ${fmt(naTotal)} mg de sodio al día y presión arterial de ${pas}/${pad} mmHg`};
  }else if(tema==='dlp'&&lipCat===LIP[0]){
    pesOk={p:'Ingesta excesiva de grasa saturada',e:'consumo frecuente de frituras, embutidos y lácteos enteros',s:`LDL de ${ldl} mg/dL`};
  }else if(tema==='dlp'&&lipCat===LIP[1]){
    pesOk={p:'Ingesta excesiva de azúcares añadidos',e:'bebidas azucaradas y pan dulce a diario',s:`triglicéridos de ${tg} mg/dL`};
  }
  if(pesOk)pool.push(PES(g,{ok:pesOk,alt:pesAlt(g,['protBaja','perdida','liquidos','deglucion']),
    ideal:`El problema con más evidencia en este paciente es "${pesOk.p.toLowerCase()}": su causa (${pesOk.e}) aparece en el recordatorio y hábitos, y se sostiene con datos medidos (${pesOk.s}). Un PES bien formado es el que la intervención puede resolver y el monitoreo puede medir.`}));

  /* --- Expediente --- */
  const recNa=naItems?` Etiquetas que trajo: ${naItems.map(i=>`${i[0]} — ${fmt(i[1])} mg de sodio`).join('; ')}. Añadió ${salG} g de sal de mesa.`:'';
  const dmTxt=glyc==='conocida'?`DM2 de ${g.int(4,16)} años; metformina 850 mg c/12 h${insulina?', insulina glargina 18 UI/noche':', glibenclamida 5 mg/d'}.`:glyc==='nueva'?'Sin diagnóstico previo de diabetes; poliuria y polidipsia en el último mes.':'Sin diagnóstico de diabetes.';
  const dx=[glucCat||(a1c<7?'DM2 en control':'DM2 fuera de control'),taCat,lipCat,imcCat(imc)].join(' · ');
  return{
    sub:{dm2:'Diabetes tipo 2',hta:'Hipertensión',dlp:'Dislipidemia',obes:'Obesidad'}[tema],
    paciente:{nombre:nombre(g,sexo),sexo,edad,ocup:g.pick(['Comerciante','Docente','Contadora','Chofer','Oficinista','Ama de casa','Guardia de seguridad','Enfermera']),exp:expNum(g)},
    motivo:g.pick(['Acude por indicación de su médico familiar para control de peso y laboratorios alterados.','Quiere "bajar de peso y mejorar sus análisis" antes de una cirugía programada.','Referido de medicina interna por factores de riesgo cardiometabólico.']),
    antecedentes:[['Patológicos',`${dmTxt} ${tema==='hta'||taCat.startsWith('Hiper')?'HTA en tratamiento con losartán 50 mg/d.':'Sin HTA diagnosticada.'}`],
      ['Heredofamiliares',g.pick(['Madre con DM2; padre con IAM a los 58 años','Ambos padres con DM2','Padre con HTA y dislipidemia'])],
      ['Hábitos',`${g.pick(['Sedentario','Camina 20 min 2 veces/semana','Sin ejercicio por horario laboral'])}; ${g.pick(['niega tabaquismo','fuma 8 cigarrillos/d','exfumador'])}; alcohol ${g.pick(['ocasional','fines de semana (4–6 cervezas)','niega'])}`]],
    signos:[['Presión arterial',`${pas}/${pad} mmHg (promedio de 2 tomas)`],['FC',`${g.int(68,90)} lpm`],['Acantosis nigricans',glyc==='normal'?'Ausente':'Cuello y axilas']],
    antropo:[['Peso',`${peso} kg`],['Talla',`${talla} m`],['Circunferencia de cintura',`${cint} cm`],['Grasa corporal (BIA)',`${Math.round(sexo==='M'?g.rnd(24,36):g.rnd(33,46))} %`]],
    recordatorio:rec, plan:{kcal:r50(imc>=30?req-500:req)},
    dieta:rec?{texto:'Registro de 24 horas con medidas caseras (tabla de abajo).',est:''}:{texto:g.pick(['Desayuno: 2 piezas de pan dulce y café con azúcar. Comida: arroz, guisado de res, 5 tortillas, refresco 600 mL. Cena: 3 tacos de guisado y agua de horchata.','Desayuno: licuado de plátano con leche entera y 2 cdas de azúcar. Comida: sopa de pasta, pollo frito, 4 tortillas, agua de sabor. Cena: cereal azucarado con leche.','Omite desayuno. Comida: torta de milanesa y refresco. Cena: quesadillas de harina con jamón, pan dulce y café con leche.'])+recNa,
      est:`Ingesta estimada ≈ ${fmt(r50(peso*g.rnd(28,34)))} kcal/d.`},
    labs:[
      {grupo:'Química sanguínea',items:[lab('Glucosa en ayuno',glu,'mg/dL',70,99,0),lab('HbA1c',a1c,'%',4,5.6),lab('Creatinina',r1(sexo==='M'?g.rnd(0.8,1.1):g.rnd(0.6,0.9),2),'mg/dL',sexo==='M'?0.7:0.6,sexo==='M'?1.3:1.1,2),lab('Ácido úrico',r1(g.rnd(4.8,8.2),1),'mg/dL',sexo==='M'?3.4:2.4,sexo==='M'?7:6),lab('ALT',Math.round(g.rnd(18,56)),'U/L',7,40,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',ct,'mg/dL',null,200,0),lab('LDL',ldl,'mg/dL',null,130,0),lab('HDL',hdl,'mg/dL',sexo==='M'?40:50,null,0),lab('Triglicéridos',tg,'mg/dL',null,150,0)]},
      {grupo:'Electrolitos y biometría',items:[lab('Sodio',g.int(136,143),'mmol/L',135,145,0),lab('Potasio',r1(g.rnd(3.8,4.8),1),'mmol/L',3.5,5),lab('Hemoglobina',r1(sexo==='M'?g.rnd(13.8,16.2):g.rnd(12.3,14.6),1),'g/dL',...hbRef(sexo))]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.012,1.024),3),'',1.005,1.030,3),qual('Glucosa',glu>180?'++':'Negativo','Negativo',glu>180),qual('Proteínas','Negativo','Negativo'),qual('Cetonas','Negativo','Negativo')]}
    ],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100)},
    pool,dxFinal:dx
  };
}

registrar('ncg',{nombre:'Nutrición Clínica General',
  temas:[{id:'dm2',n:'Diabetes tipo 2',min:'basico'},{id:'hta',n:'Hipertensión arterial',min:'basico'},{id:'dlp',n:'Dislipidemias',min:'basico'},{id:'obes',n:'Obesidad',min:'basico'}],
  build:buildNcg});
})();
