"use strict";
/* =====================================================================
   Sala: GERIATRÍA — tamizaje MNA-SF, talla por altura de rodilla,
   disfagia (IDDSI) y sarcopenia (EWGSOP2).
   ===================================================================== */
(function(){
const MNA_CLS=['Estado nutricio normal','Riesgo de malnutrición','Malnutrición'];
const LIQ=['Nivel 0 – Fino','Nivel 1 – Ligeramente espeso','Nivel 2 – Levemente espeso','Nivel 3 – Moderadamente espeso','Nivel 4 – Extremadamente espeso'];
const SOL=['Nivel 4 – Puré','Nivel 5 – Picado y húmedo','Nivel 6 – Suave y en trozos pequeños','Nivel 7 – Normal'];
const SARC=['Sin sarcopenia','Sarcopenia probable','Sarcopenia confirmada','Sarcopenia grave'];

function buildGeri(g,{tema,dif}){
  const sexo=g.pick(['M','F']), edad=g.int(70,92);
  const ar=r1(sexo==='M'?g.rnd(49,56):g.rnd(45,52),1);
  const eq=g.pick(['mendoza','mendoza','chumlea']); // la ecuación mexicana es la de uso preferente
  const tallaCm=r1(Clin[eq](sexo,ar,edad),1), talla=r1(tallaCm/100,2);
  const imcT=g.pick([g.rnd(17.5,18.9),g.rnd(19.2,20.8),g.rnd(21.2,22.8),g.rnd(23.4,28)]);
  const peso=r1(imcT*talla*talla,1), imc=r1(Clin.imc(peso,talla),1);

  /* MNA-SF: el expediente describe; el jugador puntúa */
  const A=g.int(0,2), C=g.int(0,2), D=g.pick([0,2]), E=g.int(0,2);
  const Bk=g.pick(['>3','1-3','no','nosabe']); const B={'>3':0,'nosabe':1,'1-3':2,'no':3}[Bk];
  const perdKg=Bk==='>3'?r1(g.rnd(3.4,6),1):Bk==='1-3'?r1(g.rnd(1.1,2.9),1):0;
  const pesoPrev=r1(peso+perdKg,1);
  const F=imc<19?0:imc<21?1:imc<23?2:3;
  const mna=A+B+C+D+E+F, mnaCls=mna>=12?MNA_CLS[0]:mna>=8?MNA_CLS[1]:MNA_CLS[2];
  const txtA=['Disminución grave de la ingesta en 3 meses por falta de apetito','Disminución moderada de la ingesta en 3 meses','Sin cambios en la ingesta'][A];
  const txtB={'>3':`Pérdida de peso en 3 meses: ${perdKg} kg (de ${pesoPrev} a ${peso})`,'1-3':`Pérdida de peso en 3 meses: ${perdKg} kg (de ${pesoPrev} a ${peso})`,'no':'Peso estable en 3 meses','nosabe':'La familia no sabe si ha perdido peso'}[Bk];
  const txtC=['Encamado o en sillón todo el día','Se levanta de la cama/sillón pero no sale de casa','Sale de casa solo'][C];
  const txtD=D===0?'Neumonía hace 6 semanas (enfermedad aguda en los últimos 3 meses)':'Sin enfermedad aguda ni estrés psicológico en 3 meses';
  const txtE=['Demencia moderada (MMSE 14)','Deterioro cognitivo leve','Sin problemas neuropsicológicos'][E];

  const sarc=g.pick(SARC), hgCut=sexo==='M'?27:16, asmiCut=sexo==='M'?7.0:5.5;
  const hg=sarc===SARC[0]?g.int(hgCut+2,hgCut+10):g.int(hgCut-8,hgCut-2);
  const asmi=r1(sarc===SARC[0]||sarc===SARC[1]?g.rnd(asmiCut+0.2,asmiCut+1.2):g.rnd(asmiCut-1.2,asmiCut-0.2),2);
  const marcha=r1(sarc===SARC[3]?g.rnd(0.45,0.78):g.rnd(0.86,1.15),2);

  const disf=tema==='disfagia';
  const liqIdx=g.int(1,4), solIdx=g.int(0,2);
  const pool=[];

  /* Talla por altura de rodilla (no puede ponerse de pie) */
  const otraF=r1(Clin[eq](sexo==='M'?'F':'M',ar,edad),1), otraEq=r1(Clin[eq==='mendoza'?'chumlea':'mendoza'](sexo,ar,edad),1);
  const EQTXT={mendoza:sexo==='M'?`52.6 + 2.17 × ${ar}`:`73.7 + 1.99 × ${ar} − 0.23 × ${edad}`,chumlea:sexo==='M'?`64.19 − 0.04 × ${edad} + 2.02 × ${ar}`:`84.88 − 0.24 × ${edad} + 1.83 × ${ar}`};
  const EQN={mendoza:'Mendoza-Núñez (2002), validada en adultos mayores mexicanos',chumlea:'Chumlea (1985)'};
  pool.push(NUM({id:'talla_ar',nivel:'basico',orden:1,etiqueta:'Antropometría',
    enunciado:`No logra ponerse de pie. Estima la talla por altura de rodilla con la ecuación de ${EQN[eq]} (${sexo==='M'?'hombre':'mujer'}, ${edad} años, altura de rodilla ${ar} cm).`,unidad:'cm',valor:tallaCm,tol:0.8,dec:1,
    pasos:`${EQTXT[eq]} = ${tallaCm} cm.`,
    errores:[{valor:otraF,tol:0.8,por:'Usaste la ecuación del otro sexo. Las proporciones entre segmentos corporales difieren por sexo, y en mujeres se resta más por edad por la pérdida de estatura de la columna asociada a osteoporosis posmenopáusica.'},
      {valor:otraEq,tol:0.8,por:eq==='mendoza'?'Usaste Chumlea. Esa ecuación se derivó en población blanca de EUA; Mendoza-Núñez et al. (2002) mostraron que las ecuaciones de méxico-americanos no son aplicables a adultos mayores mexicanos, cuyas proporciones de segmentos difieren, y propusieron su propia ecuación.':'Usaste Mendoza-Núñez; el enunciado pide Chumlea. Las ecuaciones no son intercambiables porque cada una refleja las proporciones de la población donde se derivó.'}],
    porGenerico:'Usa la ecuación indicada y la del sexo correcto.',pista:'Mendoza-Núñez: H 52.6 + 2.17·AR; M 73.7 + 1.99·AR − 0.23·edad. Chumlea en la tablet.'}));

  /* MNA-SF */
  pool.push(NUM({id:'mna',grupo:'mna',nivel:'basico',orden:2,etiqueta:'Tamizaje MNA-SF',
    enunciado:`Puntúa el MNA-SF con los datos del expediente (sección "Tamizaje"). El IMC es ${imc} kg/m² (talla estimada ${talla} m). ¿Puntaje total?`,unidad:'puntos',valor:mna,tol:0,
    pasos:`A ingesta ${A} + B pérdida de peso ${B} + C movilidad ${C} + D enfermedad aguda ${D} + E neuropsicológico ${E} + F IMC ${F} = ${mna} → ${mnaCls}.`,
    errores:[{valor:mna-D+(D===0?2:0),tol:0,por:'Revisa el ítem D: haber tenido una enfermedad aguda o estrés en los últimos 3 meses puntúa 0, y no tenerla puntúa 2. El estrés agudo eleva citocinas (IL-6, TNF-α) que causan anorexia y catabolismo muscular, por eso resta.'},
      {valor:mna-B+(3-B),tol:0,por:'Invertiste el ítem B: la pérdida >3 kg puntúa 0 y "sin pérdida" puntúa 3. La pérdida de peso no intencional es el indicador más fuerte de riesgo nutricio en el adulto mayor.'}],
    porGenerico:'Revisa la escala de cada ítem en la tablet (pestaña Geriatría).',pista:'A 0–2, B 0–3, C 0–2, D 0 o 2, E 0–2, F 0–3. Total 14.'}));
  pool.push(MC(g,{id:'mnaCls',grupo:'mna',nivel:'basico',orden:2,etiqueta:'Tamizaje MNA-SF',
    enunciado:`Con el MNA-SF de este paciente (puntúalo con el expediente), ¿cuál es la clasificación?`,correcta:mnaCls,
    ideal:`Puntaje ${mna}: 12–14 normal, 8–11 riesgo, 0–7 malnutrición → ${mnaCls}.`,pista:'Suma los 6 ítems: 12–14 normal, 8–11 riesgo, 0–7 malnutrición.',
    distractores:[...MNA_CLS.filter(x=>x!==mnaCls).map(x=>({t:x,por:`El puntaje es ${mna} (A ${A} + B ${B} + C ${C} + D ${D} + E ${E} + F ${F}), que corresponde a ${mnaCls}. Un tamizaje mal clasificado deja sin evaluación completa a quien la necesita o la indica sin necesidad.`})),
      {t:'No aplicable en mayores de 80 años',por:'El MNA-SF está validado para mayores de 65 años sin límite superior; de hecho es más útil en los muy ancianos, en quienes la desnutrición es más frecuente.'}]}));

  /* Hidratación (ESPEN 2022 geriatría) */
  const OH=['Al menos 1.6 L/d','Al menos 2.0 L/d','Máximo 1 L/d para evitar incontinencia','Sólo cuando tenga sed'];
  const corrH=sexo==='F'?OH[0]:OH[1];
  pool.push(MC(g,{id:'hidraGer',nivel:'basico',orden:3,etiqueta:'Hidratación',
    enunciado:`${sexo==='M'?'Hombre':'Mujer'} de ${edad} años sin insuficiencia cardiaca ni renal. ¿Qué meta de líquidos totales indicas?`,correcta:corrH,
    ideal:'ESPEN geriatría: ≥1.6 L/d en mujeres y ≥2.0 L/d en hombres, salvo contraindicación. Con la edad disminuyen la sensación de sed (osmorreceptores menos sensibles), la capacidad renal de concentrar orina y el agua corporal total; la deshidratación causa delirium, estreñimiento, infecciones urinarias y caídas.',
    pista:'La meta de ESPEN cambia según el sexo.',
    distractores:OH.filter(x=>x!==corrH).map(x=>({t:x,por:{
      [OH[0]]:'1.6 L/d es la meta para mujeres; en hombres ESPEN recomienda al menos 2.0 L/d por mayor masa corporal y agua total.',
      [OH[1]]:'2.0 L/d es la meta para hombres; en mujeres la recomendación es al menos 1.6 L/d.',
      [OH[2]]:'Restringir líquidos por miedo a la incontinencia es una causa frecuente de deshidratación en adultos mayores; la orina concentrada además irrita la vejiga y empeora la urgencia.',
      [OH[3]]:'En el adulto mayor la sed aparece tarde: los osmorreceptores responden menos y el umbral de sed sube, así que esperar a tener sed lleva a deshidratación.'
    }[x]}))}));

  /* Proteína */
  const riesgo=mnaCls!==MNA_CLS[0]||sarc!==SARC[0]||D===0;
  const OPP=['0.8 g/kg/d','1.0–1.2 g/kg/d','1.2–1.5 g/kg/d','2.0 g/kg/d'];
  const corrP=riesgo?OPP[2]:OPP[1];
  pool.push(MC(g,{id:'protGer',nivel:'intermedio',orden:4,etiqueta:'Proteína',
    enunciado:'Considerando tamizaje, función muscular y antecedentes recientes, ¿cuánta proteína prescribes?',correcta:corrP,
    ideal:riesgo?'ESPEN y PROT-AGE: 1.2–1.5 g/kg/d en adultos mayores con enfermedad aguda, desnutrición o sarcopenia. La "resistencia anabólica" del envejecimiento hace que el músculo necesite más leucina por comida (≈25–30 g de proteína) para activar mTORC1.':'Adulto mayor sano: 1.0–1.2 g/kg/d (PROT-AGE, ESPEN). La resistencia anabólica eleva el requerimiento por encima del adulto joven aun sin enfermedad.',
    pista:'¿Tiene riesgo nutricio, sarcopenia o enfermedad aguda reciente?',
    distractores:OPP.filter(x=>x!==corrP).map(x=>({t:x,por:{
      [OPP[0]]:'0.8 g/kg es la IDR de adultos jóvenes. En el adulto mayor la síntesis proteica responde menos al estímulo de aminoácidos e insulina (resistencia anabólica), así que con 0.8 g/kg se pierde masa muscular.',
      [OPP[1]]:'1.0–1.2 g/kg/d es para el adulto mayor sano. Este paciente tiene '+[mnaCls!==MNA_CLS[0]?'tamizaje alterado':null,sarc!==SARC[0]?'pérdida de fuerza':null,D===0?'enfermedad aguda reciente':null].filter(Boolean).join(', ')+'; el catabolismo aumentado eleva el requerimiento a 1.2–1.5.',
      [OPP[2]]:'1.2–1.5 g/kg/d se reserva para enfermedad aguda, desnutrición o sarcopenia; este paciente no presenta esas condiciones.',
      [OPP[3]]:'2.0 g/kg/d no da beneficio adicional y en el adulto mayor, con TFG que disminuye con la edad, aumenta la carga de urea y ácido.'
    }[x]}))}));

  /* Sarcopenia EWGSOP2 */
  if(tema==='sarcop'||g.chance(.4)){
    pool.push(MC(g,{id:'sarc',nivel:'intermedio',orden:5,etiqueta:'Sarcopenia (EWGSOP2)',
      enunciado:`Fuerza de prensión ${hg} kg, índice de masa muscular apendicular (DXA) ${asmi} kg/m², velocidad de marcha ${marcha} m/s. ¿Clasificación?`,correcta:sarc,
      ideal:`EWGSOP2 sigue un orden: 1) fuerza baja (<${hgCut} kg) → probable; 2) + masa baja (<${asmiCut} kg/m²) → confirmada; 3) + desempeño bajo (marcha ≤0.8 m/s) → grave. Aquí: fuerza ${hg<hgCut?'baja':'normal'}, masa ${asmi<asmiCut?'baja':'normal'}, marcha ${marcha<=0.8?'baja':'normal'} → ${sarc}.`,
      pista:`Cortes ${sexo==='M'?'hombres':'mujeres'}: prensión <${hgCut} kg; IMMA <${asmiCut} kg/m²; marcha ≤0.8 m/s.`,
      distractores:SARC.filter(x=>x!==sarc).map(x=>({t:x,por:`No corresponde. ${hg>=hgCut?`La fuerza (${hg} kg) es normal: EWGSOP2 parte de la fuerza, porque predice mejor los desenlaces que la masa muscular.`:asmi>=asmiCut?`La masa (${asmi} kg/m²) es normal, así que no se confirma.`:marcha>0.8?`La marcha (${marcha} m/s) es normal, así que no es grave.`:'Cumple fuerza baja, masa baja y marcha lenta: es grave.'} En la sarcopenia se pierden sobre todo fibras tipo II (rápidas), por denervación y menor respuesta anabólica.`}))}));
  }

  /* Disfagia IDDSI */
  const vf=[`Aspiración con ${LIQ[liqIdx-1].split(' – ')[1].toLowerCase()}`,liqIdx>=2?`penetración sin aspiración con ${LIQ[liqIdx-1].split(' – ')[1].toLowerCase()}`:null,`deglución segura desde ${LIQ[liqIdx].split(' – ')[1].toLowerCase()}`].filter(Boolean);
  if(disf){
    pool.push(MC(g,{id:'iddsiL',nivel:'intermedio',orden:6,etiqueta:'Disfagia: líquidos',
      enunciado:`Videofluoroscopia: aspiración con líquidos de nivel ${liqIdx-1}; deglución segura a partir de nivel ${liqIdx}. ¿Qué nivel IDDSI de líquidos indicas?`,correcta:LIQ[liqIdx],
      ideal:`Se indica el nivel MENOS espeso que resultó seguro (${LIQ[liqIdx]}). El espesante hace que el bolo avance más despacio y dé tiempo a que se cierre la vía aérea cuando el reflejo deglutorio está retrasado; pero espesar de más aumenta los residuos en valléculas y senos piriformes y reduce cuánto bebe el paciente.`,
      pista:'Busca el nivel seguro menos restrictivo.',
      distractores:LIQ.filter((x,i)=>i!==liqIdx).slice(0,3).map(x=>{const i=LIQ.indexOf(x);return{t:x,por:i<liqIdx?`Con el nivel ${i} el estudio mostró ${i===liqIdx-1?'aspiración':'riesgo'}: el líquido llega a la faringe antes de que la epiglotis y el cierre laríngeo protejan la vía aérea, con riesgo de neumonía por aspiración.`:`Es más espeso de lo necesario. Los líquidos muy espesos dejan residuo faríngeo (que puede aspirarse después) y se toleran mal: el paciente bebe menos y se deshidrata, con riesgo de delirium, estreñimiento e infección urinaria.`}})}));
    const SOLD=['Requiere supervisión total; fatiga al masticar incluso alimentos blandos y pierde control del bolo en boca','Edéntulo sin prótesis, mastica con encías y tolera trozos pequeños muy húmedos','Dentadura completa pero fatiga al masticar carnes; tolera trozos suaves de 1.5 cm'][solIdx];
    pool.push(MC(g,{id:'iddsiS',nivel:'intermedio',orden:7,etiqueta:'Disfagia: sólidos',
      enunciado:`Evaluación de fase oral: ${SOLD}. ¿Qué nivel IDDSI de alimentos indicas?`,correcta:SOL[solIdx],
      ideal:`${SOL[solIdx]}: corresponde a su capacidad de masticar y formar el bolo. Se elige el nivel más alto que el paciente maneja con seguridad, para conservar la variedad, el placer de comer y la ingesta.`,
      pista:'Masticación y control del bolo en la fase oral.',
      distractores:SOL.filter((x,i)=>i!==solIdx).map(x=>{const i=SOL.indexOf(x);return{t:x,por:i>solIdx?'Es una textura que requiere más masticación de la que puede hacer. Las partículas mal masticadas forman un bolo poco cohesivo que se fragmenta en la faringe y puede obstruir o aspirarse.':'Es más restrictivo de lo necesario. Las dietas en puré suelen tener menor densidad energética (se diluyen para lograr la textura) y menor aceptación, lo que favorece la desnutrición.'}})}));
  }

  /* PES y recordatorio cuantificado */
  const reqG=r50(30*peso);let rec=null;
  if(disf)pool.push(PES(g,{ok:{p:'Dificultad para deglutir',e:'disfagia orofaríngea con retraso del reflejo deglutorio',s:`aspiración con líquidos de nivel ${liqIdx-1} en videofluoroscopia y neumonía por aspiración reciente`},
    alt:pesAlt(g,['excesoE','alcohol','fibra']),ideal:'El problema central es mecánico: el bolo líquido llega a la faringe antes de que se cierre la vía aérea. Se sostiene con el estudio de deglución, y la intervención (texturas IDDSI) actúa directamente sobre él.'}));
  else{rec=genRecordatorio(g,reqG*g.rnd(0.5,0.75));
    if(A<2)pool.push(PES(g,{ok:{p:'Ingesta oral inadecuada',e:'hiporexia y dificultad para masticar alimentos firmes',s:`aporte de ${fmt(rec.tot.kcal)} kcal (${pctAdec(rec.tot.kcal,reqG)} % de su requerimiento)${perdKg?` y pérdida de ${perdKg} kg en 3 meses`:''}`},
      alt:pesAlt(g,['excesoE','alcohol','deglucion']),ideal:'La ingesta no cubre el requerimiento: el recordatorio lo cuantifica y el tamizaje lo confirma. En el adulto mayor la anorexia del envejecimiento (más colecistocinina, menos grelina y vaciamiento gástrico lento) y los problemas dentales son las causas más frecuentes.'}));}

  const dx=[mnaCls,`IMC ${imc}`,tema==='sarcop'||pool.some(q=>q.id==='sarc')?sarc:null,disf?`Disfagia orofaríngea (líquidos ${LIQ[liqIdx].split(' – ')[0].toLowerCase()})`:null].filter(Boolean).join(' · ');
  return{sub:disf?'Disfagia':tema==='sarcop'?'Sarcopenia':'Tamizaje nutricio',
    paciente:{nombre:nombre(g,sexo),sexo,edad,ocup:g.pick(['Jubilado','Pensionada','Residente de casa de asistencia','Vive con su hija']),exp:expNum(g)},
    motivo:disf?`Referido por tos al beber y neumonía por aspiración reciente${g.chance(.5)?' tras un evento vascular cerebral':''}.`:'Valoración geriátrica integral; la familia nota que "come menos y está más débil".',
    antecedentes:[['Patológicos',g.pick(['HTA, osteoartrosis de rodilla','DM2, cardiopatía isquémica','EVC hace 4 meses con hemiparesia derecha','Enfermedad de Parkinson'])],['Medicamentos',g.pick(['Losartán, paracetamol','Metformina, ácido acetilsalicílico, atorvastatina','Levodopa/carbidopa, omeprazol'])],
      ['Tamizaje (MNA-SF)',`A: ${txtA}. B: ${txtB}. C: ${txtC}. D: ${txtD}. E: ${txtE}.`]],
    signos:[['Presión arterial',`${g.int(112,148)}/${g.int(64,86)} mmHg`],['Hidratación',g.pick(['Mucosas secas','Adecuada'])],['Dentición',disf?['Prótesis mal ajustada','Edéntulo','Completa'][solIdx]:g.pick(['Prótesis completa','Edéntulo parcial'])]],
    antropo:[['Peso',`${peso} kg`],['Altura de rodilla',`${ar} cm`],['Talla estimada',`— (calcúlala)`],['Pantorrilla',`${r1(g.rnd(imc<21?27:30,imc<21?30.5:35),1)} cm`],['Fuerza de prensión',`${hg} kg`]],
    recordatorio:rec, plan:{kcal:reqG,p:Math.round((riesgo?1.2:1.0)*peso)},
    dieta:rec?{texto:'Registro de 24 horas con medidas caseras (tabla de abajo).',est:''}:{texto:g.pick(['Desayuno: café con leche y pan remojado. Comida: caldo de pollo (sólo el líquido), arroz. Cena: atole. Deja la mitad de los platos.','Desayuno: avena con leche. Comida: sopa y frijoles molidos. Cena: pan dulce y café. Rechaza la carne porque "no la puede masticar".','Desayuno: fruta y galletas. Comida: guisado de res con tortilla. Cena: leche con pan. Bebe poca agua.']),est:`Ingesta estimada ≈ ${fmt(r50(peso*g.rnd(18,26)))} kcal/d; proteína ≈ ${r1(g.rnd(0.6,0.9),1)} g/kg.`},
    labs:[{grupo:'Química sanguínea',items:[lab('Glucosa',g.int(76,118),'mg/dL',70,99,0),lab('Albúmina',r1(g.rnd(mnaCls===MNA_CLS[2]?2.8:3.3,mnaCls===MNA_CLS[2]?3.4:4.2),1),'g/dL',3.5,5),lab('Creatinina',r1(g.rnd(0.6,1.2),2),'mg/dL',0.6,1.3,2),lab('BUN',g.int(14,30),'mg/dL',7,20,0),lab('Sodio',g.int(134,146),'mmol/L',135,145,0),lab('Vitamina D 25-OH',g.int(12,32),'ng/mL',30,100,0),lab('Vitamina B12',g.int(160,420),'pg/mL',200,900,0)]},
      {grupo:'Biometría',items:[lab('Hemoglobina',r1(g.rnd(10.6,14.2),1),'g/dL',...hbRef(sexo)),lab('Linfocitos totales',g.int(900,2200),'/µL',1500,null,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(130,210),'mg/dL',null,200,0),lab('Triglicéridos',g.int(80,170),'mg/dL',null,150,0),lab('HDL',g.int(38,62),'mg/dL',sexo==='M'?40:50,null,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.018,1.030),3),'',1.005,1.030,3),qual('Proteínas','Negativo','Negativo'),qual('Leucocitos',g.pick(['Negativo','10–15/campo']),'<5/campo')]}],
    prefill:{sexo,edad,peso,talla:Math.round(tallaCm),ar},
    pool,dxFinal:dx};
}

registrar('geri',{nombre:'Geriatría',
  temas:[{id:'mna',n:'Tamizaje y riesgo de desnutrición',min:'basico'},{id:'sarcop',n:'Sarcopenia',min:'intermedio'},{id:'disfagia',n:'Disfagia (IDDSI)',min:'intermedio'}],
  build:buildGeri});
})();
