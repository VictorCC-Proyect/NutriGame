"use strict";
/* =====================================================================
   Sala: GINECOLOGÍA Y OBSTETRICIA — embarazo, diabetes gestacional, lactancia
   ===================================================================== */
(function(){
const GAN=[['Bajo peso','12.5–18 kg',0,18.5],['Peso normal','11.5–16 kg',18.5,25],['Sobrepeso','7–11.5 kg',25,30],['Obesidad','5–9 kg',30,99]];
const ADD={1:0,2:340,3:452};
const ANEM=['Sin anemia','Anemia leve','Anemia moderada','Anemia grave'];

/** Clasificación de anemia en el embarazo (OMS 2024): corte 11.0 g/dL en 1.er y 3.er trimestre, 10.5 en el 2.º */
function anemiaEmb(hb,tri){const c=tri===2?10.5:11.0;if(hb>=c)return ANEM[0];if(hb>=c-1)return ANEM[1];if(hb>=7)return ANEM[2];return ANEM[3]}

function buildGine(g,{tema,dif}){
  if(tema==='lact')return buildLact(g);
  const edad=g.int(19,39), talla=r1(g.rnd(1.48,1.70),2);
  const catPre=g.pick(GAN); const imcPre=r1(g.rnd(Math.max(catPre[2],16.8)+0.2,Math.min(catPre[3],36)-0.2),1);
  const pesoPre=r1(imcPre*talla*talla,1);
  const sdg=tema==='dmg'?g.int(25,30):g.int(9,36), tri=Clin.trimestre(sdg);
  const ganObs=r1(tri===1?g.rnd(0.3,1.6):tri===2?g.rnd(2.5,7):g.rnd(6,12),1);
  const pesoAct=r1(pesoPre+ganObs,1);
  const imcAct=r1(Clin.imc(pesoAct,talla),1);
  const f={sexo:'F',edad,talla,peso:pesoPre,pesoLbl:'peso pregestacional'};
  const dtn=g.chance(.25)&&imcPre<30; // antecedente de hijo con defecto del tubo neural
  const anCat=g.pick([ANEM[0],ANEM[0],ANEM[1],ANEM[2]]);
  const corte=tri===2?10.5:11.0;
  const hb=r1(anCat===ANEM[0]?g.rnd(corte+0.2,13.2):anCat===ANEM[1]?g.rnd(corte-0.9,corte-0.1):g.rnd(8.2,corte-1.2),1);
  const ferr=anCat===ANEM[0]?g.int(28,80):g.int(6,14);
  const tg=tri===3?g.int(215,320):tri===2?g.int(140,210):g.int(90,150);

  /* Curva de tolerancia 75 g (IADPSG/ADA, un paso, 24–28 SDG) */
  let curva=null,curvaCat=null;
  if(tema==='dmg'){
    curvaCat=g.pick(['dmg','dmg','normal','manifiesta']);
    if(curvaCat==='normal')curva=[g.int(78,90),g.int(140,176),g.int(115,150)];
    else if(curvaCat==='manifiesta')curva=[g.int(128,146),g.int(230,270),g.int(205,240)];
    else{const which=g.int(0,2);curva=[g.int(80,90),g.int(145,175),g.int(118,150)];
      if(which===0)curva[0]=g.int(92,104);if(which===1)curva[1]=g.int(180,198);if(which===2)curva[2]=g.int(153,172);}
  }

  const pool=[];
  /* 1. IMC pregestacional (no con peso actual) */
  const imcErr=r1(Clin.imc(pesoAct,talla),1);
  pool.push(NUM({id:'imcPre',grupo:'antropo',nivel:'basico',orden:1,etiqueta:'Antropometría',
    enunciado:`Calcula el IMC que se usa para planear la ganancia de peso del embarazo. Peso pregestacional ${pesoPre} kg, peso actual ${pesoAct} kg, talla ${talla} m.`,unidad:'kg/m²',valor:imcPre,tol:0.3,dec:1,
    pasos:`Se usa el peso pregestacional: ${pesoPre} / ${talla}² = ${imcPre} kg/m².`,
    errores:[{valor:imcErr,tol:0.3,por:`Usaste el peso actual (${pesoAct} kg). Durante el embarazo el peso incluye feto, placenta, líquido amniótico, aumento del volumen plasmático (~40–50 %), útero y mamas; no refleja la adiposidad materna. Las metas de ganancia del IOM se basan en el IMC pregestacional.`},
      {valor:r1(pesoPre/talla,1),tol:0.6,por:'No elevaste la talla al cuadrado. El IMC es peso / talla².'}],
    porGenerico:'Peso pregestacional ÷ talla².',pista:'¿Qué peso refleja el estado nutricio de la madre antes del embarazo?'}));

  /* 2. Ganancia total recomendada (IOM 2009) */
  const corrG=catPre[1];
  pool.push(MC(g,{id:'ganancia',nivel:'basico',orden:2,etiqueta:'Ganancia de peso',
    enunciado:`Peso pregestacional ${pesoPre} kg, talla ${talla} m, embarazo único. ¿Qué ganancia total recomiendas?`,correcta:corrG,
    ideal:`IMC pregestacional ${imcPre} → ${catPre[0]} → ${catPre[1]} (IOM 2009). Las mujeres con más reservas maternas necesitan ganar menos; ganar por encima se asocia a macrosomía, diabetes gestacional y retención de peso posparto, y por debajo a restricción del crecimiento fetal.`,
    pista:'Clasifica el IMC pregestacional, no el actual.',
    distractores:GAN.filter(x=>x[1]!==corrG).map(x=>({t:x[1],por:`${x[1]} es la meta para ${x[0].toLowerCase()} pregestacional (IMC ${x[2]}–${x[3]===99?'más':x[3]}). Esta paciente tenía IMC ${imcPre} antes del embarazo${imcAct!==imcPre?`; si usaste el IMC actual (${imcAct}) caíste en el error de incluir el peso del producto y los líquidos`:''}. ${x[2]<catPre[2]?'Una meta mayor favorece exceso de tejido adiposo materno y macrosomía fetal por hiperglucemia materna que estimula la insulina fetal.':'Una meta menor puede no cubrir el depósito de tejidos maternos y fetales y se asocia a bajo peso al nacer.'}`}))}));

  /* 3. Energía adicional por trimestre (IOM) */
  const ops=['+0 kcal/d','+340 kcal/d','+452 kcal/d','+500 kcal/d'], corrK=`+${ADD[tri]} kcal/d`;
  pool.push(MC(g,{id:'kcalTri',nivel:'basico',orden:3,etiqueta:'Energía en el embarazo',
    enunciado:`Cursa ${sdg} semanas de gestación. ¿Cuánta energía añades a su requerimiento pregestacional?`,correcta:corrK,
    ideal:`A las ${sdg} SDG está en el ${ORD[tri]} trimestre → ${corrK} (IOM). En el primer trimestre el feto y la placenta son pequeños y el gasto casi no cambia; en el segundo y tercero aumenta por el crecimiento fetal, el trabajo cardiaco materno y el depósito de tejidos.`,
    pista:'Trimestres: <14 SDG, 14–27, ≥28.',
    distractores:ops.filter(x=>x!==corrK).map(x=>({t:x,por:x==='+500 kcal/d'?'+500 kcal es la cifra clásica para lactancia, no para el embarazo. En lactancia se suma porque la producción de ~780 mL/d de leche cuesta ≈ 500 kcal, parcialmente cubiertas por la movilización de grasa.':`${x} corresponde al ${x==='+0 kcal/d'?'1.er':x==='+340 kcal/d'?'2.º':'3.er'} trimestre. A las ${sdg} SDG está en el ${ORD[tri]} trimestre. ${tri===1?'En el primer trimestre añadir energía sólo favorece ganancia de grasa materna.':'Un aporte insuficiente obliga a usar proteína como combustible y limita el crecimiento fetal; uno excesivo aumenta la adiposidad materna.'}`}))}));

  /* 4. Anemia (OMS 2024) */
  pool.push(clasif(g,{id:'anemia',nivel:'basico',orden:4,etiqueta:'Anemia',
    enunciado:`Hb ${hb} g/dL a las ${sdg} SDG. ¿Cómo la clasificas?`,lista:ANEM,correcta:anCat,
    ideal:`Corte OMS en ${ORD[tri]} trimestre: ${corte} g/dL. Hb ${hb} → ${anCat}${anCat!==ANEM[0]?` (leve: hasta 1 g/dL por debajo del corte; moderada 7.0 hasta ese punto; grave <7). La ferritina de ${ferr} ng/mL indica reservas de hierro agotadas`:''}. En el segundo trimestre el corte es menor porque el volumen plasmático crece más rápido que la masa eritrocitaria (hemodilución fisiológica).`,
    porCat:o=>`${o} no corresponde. En el ${ORD[tri]} trimestre el corte de anemia es ${corte} g/dL; con Hb ${hb} la clasificación es ${anCat}. ${tri===2?'Si usaste 11.0 g/dL, olvidaste que en el segundo trimestre la hemodilución baja el corte a 10.5.':'El corte 10.5 sólo aplica en el segundo trimestre.'}`,
    pista:'OMS 2024: corte 11.0 g/dL (1.º y 3.er trimestre) o 10.5 (2.º).'}));

  /* 5. Ácido fólico */
  if(imcPre<30){
    const OP=['0.4 mg/d','4–5 mg/d','10 mg/d','Suspenderlo después de la semana 12'];
    const corr=dtn?OP[1]:OP[0];
    pool.push(MC(g,{id:'folico',nivel:'basico',orden:5,etiqueta:'Ácido fólico',
      enunciado:`Revisa los antecedentes obstétricos. Para verificar la indicación médica y orientar a la paciente, ¿qué dosis de ácido fólico corresponde a su riesgo?`,correcta:corr,
      ideal:dtn?'Con antecedente de hijo con defecto del tubo neural, la dosis es 4–5 mg/d (alto riesgo). El folato aporta grupos metilo (vía 5-metil-THF) para la síntesis de nucleótidos y la metilación del ADN durante el cierre del tubo neural (días 21–28 de gestación).':'Sin factores de alto riesgo, 0.4 mg/d durante todo el embarazo (OMS). El folato es cofactor en la síntesis de timidilato y purinas; el aumento de la masa eritrocitaria y la proliferación fetal elevan su demanda hasta el final.',
      pista:'Busca antecedentes de defectos del tubo neural o anticonvulsivos.',
      distractores:OP.filter(x=>x!==corr).map(x=>({t:x,por:{
        [OP[0]]:'0.4 mg es la dosis de riesgo habitual. Esta paciente tuvo un hijo con defecto del tubo neural: la recurrencia es 2–5 % y la dosis de 4–5 mg reduce ese riesgo ~70 %.',
        [OP[1]]:'4–5 mg/d se reserva para alto riesgo (hijo previo con DTN, uso de anticonvulsivos, DM pregestacional en algunas guías). Esta paciente no los tiene; la dosis indicada es 0.4 mg/d.',
        [OP[2]]:'No hay indicación de 10 mg. Dosis altas de ácido fólico sintético pueden enmascarar una deficiencia de B12: corrigen la anemia megaloblástica mientras progresa el daño neurológico.',
        [OP[3]]:'Aunque el tubo neural cierra temprano, el folato sigue siendo necesario para la eritropoyesis materna y el crecimiento fetal; la OMS lo indica durante todo el embarazo.'
      }[x]}))}));
  }

  /* 6. Curva de tolerancia (DMG) */
  if(curva){
    const C=['Diabetes gestacional','Curva normal','Diabetes manifiesta (pregestacional)','Requiere una segunda curva'];
    const corr=curvaCat==='dmg'?C[0]:curvaCat==='normal'?C[1]:C[2];
    pool.push(MC(g,{id:'ctgo',nivel:'intermedio',orden:6,etiqueta:'Curva de tolerancia',
      enunciado:`CTGO 75 g a las ${Math.min(sdg,28)} SDG: ayuno ${curva[0]}, 1 h ${curva[1]}, 2 h ${curva[2]} mg/dL. ¿Interpretación?`,correcta:corr,
      ideal:corr===C[0]?'Criterios IADPSG/ADA (un paso): ayuno ≥92, 1 h ≥180 o 2 h ≥153 mg/dL. Basta UN valor alterado. La resistencia a la insulina del embarazo (lactógeno placentario, progesterona, cortisol) supera la capacidad de compensación de la célula β.':corr===C[1]?'Ningún valor alcanza los cortes (ayuno ≥92, 1 h ≥180, 2 h ≥153 mg/dL).':'Una glucosa en ayuno ≥126 mg/dL en el embarazo indica diabetes manifiesta (probablemente previa al embarazo), no gestacional. Cambia el manejo: mayor riesgo de malformaciones por hiperglucemia en la organogénesis.',
      pista:'IADPSG: ayuno ≥92, 1 h ≥180, 2 h ≥153. ¿Cuántos valores se necesitan?',
      distractores:C.filter(x=>x!==corr).map(x=>({t:x,por:{
        [C[0]]:curvaCat==='normal'?'Ningún valor alcanza los cortes IADPSG.':`El ayuno de ${curva[0]} mg/dL es ≥126: eso ya es diabetes manifiesta, no gestacional.`,
        [C[1]]:`Al menos un valor supera el corte (${curva[0]>=92?'ayuno ≥92':curva[1]>=180?'1 h ≥180':'2 h ≥153'}). En el esquema de un paso basta un valor alterado.`,
        [C[2]]:`Diabetes manifiesta exige ayuno ≥126 o HbA1c ≥6.5 %. El ayuno es ${curva[0]} mg/dL.`,
        [C[3]]:'La segunda curva pertenece al esquema de dos pasos (Carpenter-Coustan con carga de 100 g). Con la carga de 75 g en un paso, la interpretación es inmediata.'
      }[x]}))}));
  }

  /* 7. Hidratos en DMG */
  if(curvaCat==='dmg'){
    const OP=['≥175 g de HC/d en 3 comidas y 2–3 colaciones','<100 g de HC/d para normalizar la glucosa','HC libres; el control depende sólo de la insulina','Sólo en desayuno y comida; cena sin HC'];
    pool.push(MC(g,{id:'hcDmg',fija:true,nivel:'intermedio',orden:7,etiqueta:'Distribución de HC',
      enunciado:'Diagnóstico de diabetes gestacional. ¿Cómo indicas los hidratos de carbono?',correcta:OP[0],
      ideal:'El mínimo de 175 g/d (IOM/ADA) cubre la glucosa que usan el cerebro materno (~100 g) y el feto (~35 g). Fraccionar en comidas y colaciones reduce los picos posprandiales sin someter a la madre a ayunos prolongados.',
      pista:'Piensa en la glucosa que necesitan el cerebro materno y el feto.',
      distractores:[
        {t:OP[1],por:'Con menos de 175 g/d la madre oxida grasa y produce cuerpos cetónicos que cruzan la placenta; la cetonemia materna se ha asociado a peor neurodesarrollo. Además el feto depende de la glucosa materna como sustrato principal.'},
        {t:OP[2],por:'La terapia médica nutricional es el primer tratamiento de la DMG; 70–85 % se controla sólo con ella. Dejar los HC libres provoca picos posprandiales que pasan al feto y estimulan su insulina (hipótesis de Pedersen) → macrosomía.'},
        {t:OP[3],por:'Una cena sin HC prolonga el ayuno nocturno; en el embarazo el "ayuno acelerado" produce cetosis en pocas horas. Se recomienda colación nocturna.'}]}));
  }

  /* 8. Triglicéridos del 3.er trimestre */
  if(tri===3){
    const OP=['Hipertrigliceridemia fisiológica del embarazo: vigilar','Hipertrigliceridemia que requiere dieta <10 % de grasa','Hipertrigliceridemia que requiere fibrato','Indica diabetes gestacional'];
    pool.push(MC(g,{id:'tgEmb',fija:true,nivel:'avanzado',orden:8,etiqueta:'Lípidos en el embarazo',
      enunciado:`Triglicéridos ${tg} mg/dL a las ${sdg} SDG, sin síntomas. ¿Interpretación?`,correcta:OP[0],
      ideal:'En el tercer trimestre los TG suben 2–3 veces: los estrógenos aumentan la síntesis hepática de VLDL y baja la actividad de la lipoproteína lipasa en tejido adiposo, para dirigir ácidos grasos a la placenta y a la madre mientras la glucosa se reserva para el feto. Sólo preocupan cifras >1,000 mg/dL por riesgo de pancreatitis.',
      pista:'¿Qué hacen los estrógenos con la VLDL?',
      distractores:[
        {t:OP[1],por:`Con ${tg} mg/dL no hay riesgo de pancreatitis. Restringir la grasa a <10 % compromete el aporte de ácidos grasos esenciales y DHA, necesarios para el desarrollo cerebral y retiniano fetal en el tercer trimestre.`},
        {t:OP[2],por:'Los fibratos no están indicados en el embarazo para cifras fisiológicas; el aumento es una adaptación metabólica normal.'},
        {t:OP[3],por:'Los triglicéridos no diagnostican diabetes gestacional; para eso se usa la curva de tolerancia a la glucosa.'}]}));
  }

  /* 9. Energía total (cálculo) */
  const pal=g.pick([1.4,1.5]), hcm=Math.round(talla*100);
  const getPre=Clin.mifflin('F',pesoPre,hcm,edad)*pal, vT=Math.round(getPre+ADD[tri]);
  pool.push(NUM({id:'kcalEmb',nivel:'intermedio',orden:9,etiqueta:'Energía total',
    enunciado:`Calcula la energía total: Mifflin-St Jeor con peso pregestacional × factor de actividad ${pal} + energía del trimestre (${sdg} SDG).`,unidad:'kcal/d',valor:vT,tol:Math.max(20,vT*0.02),
    pasos:`GEB = 10 × ${pesoPre} + 6.25 × ${hcm} − 5 × ${edad} − 161 = ${fmt(Math.round(getPre/pal))}. × ${pal} = ${fmt(Math.round(getPre))}. + ${ADD[tri]} (trimestre ${tri}) = ${fmt(vT)} kcal/d.`,
    errores:[{valor:Math.round(Clin.mifflin('F',pesoAct,hcm,edad)*pal+ADD[tri]),tol:20,por:'Usaste el peso actual. Ese peso ya incluye el producto y los líquidos del embarazo; el costo energético del embarazo se suma aparte con el ajuste por trimestre. Usar ambos cuenta dos veces el embarazo.'},
      ...(tri>1?[{valor:Math.round(getPre+300),tol:20,por:'Sumaste 300 kcal, la cifra antigua. El IOM (2009) usa +340 kcal en el segundo y +452 en el tercer trimestre, derivadas del costo de síntesis de tejidos y del mayor gasto basal.'}]:[]),
      {valor:Math.round(getPre),tol:20,por:'No añadiste la energía del trimestre.'}],
    porGenerico:'GEB pregestacional × actividad + 0, 340 o 452 kcal según trimestre.',pista:'Peso pregestacional en Mifflin; el ajuste del trimestre va aparte.'}));

  /* PES y recordatorio cuantificado */
  let rec=null;
  if(anCat!==ANEM[0])pool.push(PES(g,{ok:{p:'Ingesta inadecuada de hierro',e:'bajo consumo de alimentos con hierro hemo y aumento del requerimiento en el embarazo',s:`Hb de ${hb} g/dL y ferritina de ${ferr} ng/mL a las ${sdg} SDG`},
    alt:pesAlt(g,['perdida','deglucion','alcohol','liquidos']),
    ideal:`La masa eritrocitaria materna crece ~450 mL y el feto y la placenta suman otros ~300 mg de hierro: el requerimiento sube a 27 mg/d. La ferritina baja (${ferr} ng/mL) confirma que la anemia es por deficiencia de hierro, no sólo hemodilución.`}));
  else if(curvaCat==='dmg')pool.push(PES(g,{ok:{p:'Valores de laboratorio relacionados con la nutrición alterados (glucosa)',e:'resistencia a la insulina propia del embarazo y consumo frecuente de hidratos simples',s:`curva de tolerancia: ayuno ${curva[0]}, 1 h ${curva[1]} y 2 h ${curva[2]} mg/dL`},
    alt:pesAlt(g,['perdida','deglucion','alcohol','liquidos']),
    ideal:'La resistencia a la insulina del segundo trimestre (lactógeno placentario, progesterona, cortisol) eleva la glucosa cuando la célula β no compensa; el dato que lo sustenta es la curva alterada.'}));
  else if(tema==='emb')rec=genRecordatorio(g,vT*g.rnd(0.82,1.25));

  const dx=[`Embarazo de ${sdg} SDG`,`IMC pregestacional ${imcPre} (${catPre[0].toLowerCase()})`,anCat,curvaCat==='dmg'?'diabetes gestacional':curvaCat==='manifiesta'?'diabetes manifiesta':null].filter(Boolean).join(' · ');
  return{
    sub:tema==='dmg'?'Diabetes gestacional':'Embarazo',
    paciente:{nombre:nombre(g,'F'),sexo:'F',edad,ocup:g.pick(['Maestra','Estudiante','Comerciante','Empleada de mostrador','Ingeniera','Ama de casa']),exp:expNum(g)},
    motivo:`Control prenatal; ${sdg} semanas de gestación por FUM. ${g.pick(['Náusea matutina ocasional.','Acidez después de cenar.','Refiere mucho antojo de dulces.','Sin molestias.'])}`,
    antecedentes:[['Gineco-obstétricos',`G${dtn?2:g.int(1,3)} P${dtn?1:g.int(0,1)}${dtn?' — primer hijo con mielomeningocele':''}. FUM confiable.`],
      ['Patológicos',g.pick(['Sin enfermedades crónicas','Hipotiroidismo en tratamiento con levotiroxina','Sin enfermedades crónicas; madre con DM2'])],
      ['Suplementos',g.pick(['Ácido fólico y hierro desde la semana 8','Multivitamínico prenatal irregular','Ninguno hasta ahora'])]],
    signos:[['Presión arterial',`${g.int(100,118)}/${g.int(62,76)} mmHg`],['Altura de fondo uterino',tri===1?'No palpable':`${sdg-g.int(0,2)} cm`],['FCF',tri===1?'—':`${g.int(135,150)} lpm`]],
    antropo:[['Peso pregestacional',`${pesoPre} kg (referido)`],['Peso actual',`${pesoAct} kg`],['Talla',`${talla} m`],['Ganancia hasta hoy',`${ganObs} kg`]],
    recordatorio:rec, plan:{kcal:r50(vT),p:Math.round(tri===1?0.8*pesoPre:1.1*pesoPre)},
    dieta:rec?{texto:'Registro de 24 horas con medidas caseras (tabla de abajo).',est:''}:{texto:g.pick(['Desayuno: pan dulce y licuado de plátano. Comida: sopa, guisado de pollo, arroz, 4 tortillas, agua de jamaica. Cena: cereal con leche. Colación: galletas.','Desayuno: huevo con frijoles y 2 tortillas. Comida: pescado empanizado, ensalada, refresco. Cena: quesadillas y atole.','Desayuno: fruta picada con yogur. Comida: tacos de bistec. Cena: pan con café con leche. Poca agua natural.']),est:`Ingesta estimada ≈ ${fmt(r50(pesoPre*g.rnd(28,34)))} kcal/d.`},
    labs:[
      {grupo:'Biometría y hierro',items:[lab('Hemoglobina',hb,'g/dL',corte,15),lab('Hematocrito',r1(hb*3,1),'%',33,45),lab('Ferritina',ferr,'ng/mL',15,150,0),lab('VCM',anCat===ANEM[0]?g.int(84,94):g.int(72,79),'fL',80,100,0)]},
      {grupo:'Química sanguínea',items:[lab('Glucosa en ayuno',curva?curva[0]:g.int(72,88),'mg/dL',60,91,0),lab('Creatinina',r1(g.rnd(0.45,0.7),2),'mg/dL',0.4,0.8,2),lab('Ácido úrico',r1(g.rnd(2.6,4.4),1),'mg/dL',2.4,5.5),lab('TSH',r1(g.rnd(0.8,2.4),1),'µUI/mL',0.1,3.0)]},
      ...(curva?[{grupo:'Curva de tolerancia 75 g',items:[lab('Ayuno',curva[0],'mg/dL',null,92,0),lab('1 hora',curva[1],'mg/dL',null,180,0),lab('2 horas',curva[2],'mg/dL',null,153,0)]}]:[]),
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(tri===3?240:180,tri===3?300:230),'mg/dL',null,200,0),lab('Triglicéridos',tg,'mg/dL',null,150,0),lab('HDL',g.int(52,72),'mg/dL',50,null,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.010,1.022),3),'',1.005,1.030,3),qual('Proteínas','Negativo','Negativo'),qual('Glucosa','Negativo','Negativo'),qual('Nitritos','Negativo','Negativo'),qual('Leucocitos','0–2/campo','<5/campo')]}
    ],
    prefill:{sexo:'F',edad,peso:pesoPre,talla:hcm},
    pool,dxFinal:dx
  };
}

/* ---------- Lactancia ---------- */
function buildLact(g){
  const edad=g.int(20,38), talla=r1(g.rnd(1.50,1.70),2), meses=g.int(1,11), imc=r1(g.rnd(21,31),1), peso=r1(imc*talla*talla,1);
  const excl=meses<=6&&g.chance(.7);
  const f={sexo:'F',edad,talla,peso};
  const pool=[Gen.imc(f,1),Gen.mifflin(f,2)];
  const OP=['+330 kcal/d','+400 kcal/d','+500 kcal/d','+0 kcal/d'];
  const corr=meses<=6?OP[0]:OP[1];
  pool.push(MC(g,{id:'kcalLact',nivel:'basico',orden:3,etiqueta:'Energía en lactancia',
    enunciado:`Lactancia ${excl?'exclusiva':'con alimentación complementaria del bebé'}, ${meses} ${meses===1?'mes':'meses'} posparto. ¿Cuánta energía añades?`,correcta:corr,
    ideal:meses<=6?'IOM 2005: producir ~780 mL/d de leche cuesta ≈500 kcal; ~170 kcal se cubren movilizando la grasa depositada en el embarazo, por eso se añaden +330 kcal en los primeros 6 meses.':'IOM 2005: de 7 a 12 meses se añaden +400 kcal; el volumen de leche baja un poco, pero ya no se cuenta con la movilización de reservas del embarazo.',
    pista:'Primeros 6 meses vs. 7–12 meses (IOM 2005).',
    distractores:OP.filter(x=>x!==corr).map(x=>({t:x,por:{
      [OP[0]]:'+330 kcal aplica de 0 a 6 meses, cuando parte del costo se cubre con la grasa del embarazo. A los '+meses+' meses ya no hay esa reserva disponible.',
      [OP[1]]:'+400 kcal aplica de 7 a 12 meses. En los primeros 6 meses la movilización de ~170 kcal/d de grasa materna reduce el aporte necesario a +330.',
      [OP[2]]:'+500 kcal es el costo bruto de producir la leche, pero no descuenta la energía que aporta la movilización de reservas maternas; sumar 500 favorece retener el peso del embarazo.',
      [OP[3]]:'La síntesis de lactosa, grasa y proteína de la leche es un proceso con alto costo energético. Sin aporte extra, la madre pierde peso muy rápido y puede bajar la producción.'
    }[x]}))}));
  const OP2=['Déficit moderado con pérdida de hasta 0.5 kg por semana','Dieta de 1,000 kcal para recuperar el peso rápido','No reducir nada hasta destetar','Ayuno intermitente 20:4'];
  pool.push(MC(g,{id:'perdidaPost',nivel:'basico',orden:4,etiqueta:'Peso posparto',
    enunciado:`Quiere recuperar su peso previo (IMC actual ${imc}). ¿Qué indicas mientras amamanta?`,correcta:imc>=25?OP2[0]:OP2[2],
    ideal:imc>=25?'Un déficit moderado (~500 kcal) con pérdida ≤0.5 kg/semana no afecta el volumen ni la composición de la leche. Las restricciones severas sí reducen la producción y movilizan grasa con contaminantes liposolubles almacenados.':`Con IMC ${imc} no hay indicación de déficit; la pérdida gradual ocurre de forma natural durante la lactancia por el costo energético de producir leche.`,
    pista:'Considera su IMC actual y la producción de leche.',
    distractores:OP2.filter(x=>x!==(imc>=25?OP2[0]:OP2[2])).map(x=>({t:x,por:{
      [OP2[0]]:`Con IMC ${imc} no necesita déficit; añadirlo arriesga la producción.`,
      [OP2[1]]:'Por debajo de ~1,500–1,800 kcal la producción de leche puede disminuir, y la lipólisis rápida libera contaminantes liposolubles almacenados en tejido adiposo que pasan a la leche.',
      [OP2[2]]:`Con IMC ${imc} un déficit moderado es seguro y conviene empezar: la retención de peso a los 6 meses posparto predice obesidad a largo plazo.`,
      [OP2[3]]:'Ventanas de 20 h sin comer dificultan cubrir el requerimiento de lactancia; la madre llega a hipoglucemia relativa y la producción puede disminuir.'
    }[x]}))}));
  const reqL=Math.round(Clin.mifflin('F',peso,Math.round(talla*100),edad)*1.4+(meses<=6?330:400));
  const rec=genRecordatorio(g,reqL*g.rnd(0.75,1.2));
  return{sub:'Lactancia',recordatorio:rec,plan:{kcal:r50(reqL)},
    paciente:{nombre:nombre(g,'F'),sexo:'F',edad,ocup:g.pick(['Contadora','Ama de casa','Enfermera','Estudiante']),exp:expNum(g)},
    motivo:`Puerperio tardío, ${meses} ${meses===1?'mes':'meses'} posparto. Pregunta qué comer para "tener buena leche" y bajar de peso.`,
    antecedentes:[['Obstétricos','Parto vaginal a término; recién nacido de 3.2 kg'],['Lactancia',excl?'Exclusiva a libre demanda':'Leche materna + alimentación complementaria'],['Suplementos','Multivitamínico prenatal']],
    signos:[['Presión arterial',`${g.int(104,120)}/${g.int(64,78)} mmHg`]],
    antropo:[['Peso',`${peso} kg`],['Talla',`${talla} m`],['Peso pregestacional',`${r1(peso-g.rnd(1,6),1)} kg`]],
    dieta:{texto:'Registro de 24 horas con medidas caseras (tabla de abajo). Bebe ~1 L de agua al día.',est:''},
    labs:[{grupo:'Biometría',items:[lab('Hemoglobina',r1(g.rnd(11.6,13.8),1),'g/dL',12,15.5),lab('Ferritina',g.int(18,60),'ng/mL',15,150,0)]},
      {grupo:'Química',items:[lab('Glucosa',g.int(76,94),'mg/dL',70,99,0),lab('TSH',r1(g.rnd(0.9,2.8),1),'µUI/mL',0.4,4)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(160,210),'mg/dL',null,200,0),lab('Triglicéridos',g.int(80,150),'mg/dL',null,150,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.018,1.028),3),'',1.005,1.030,3),qual('Proteínas','Negativo','Negativo')]}],
    prefill:{sexo:'F',edad,peso,talla:Math.round(talla*100)},
    pool,dxFinal:`Lactancia ${excl?'exclusiva':'parcial'}, ${meses} meses posparto · IMC ${imc}`};
}

registrar('gine',{nombre:'Ginecología y Obstetricia',
  temas:[{id:'emb',n:'Embarazo normoevolutivo',min:'basico'},{id:'lact',n:'Lactancia',min:'basico'},{id:'dmg',n:'Diabetes gestacional',min:'intermedio'}],
  build:buildGine});
})();
