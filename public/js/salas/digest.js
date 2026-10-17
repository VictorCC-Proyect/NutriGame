"use strict";
/* =====================================================================
   Sala: PABELLÓN DE DIETOTERAPIA DIGESTIVA — ERGE, SII, EHMet, cirrosis
   Las preguntas de textura y consistencia dependen de los hallazgos
   (odinofagia, várices, subtipo), así que la respuesta cambia por caso.
   ===================================================================== */
(function(){

/* ---------------- ERGE ---------------- */
function buildErge(g){
  const sexo=g.pick(['M','F']), edad=g.int(28,62), talla=r1(sexo==='M'?g.rnd(1.62,1.82):g.rnd(1.50,1.68),2);
  const peso=r1(g.rnd(24,35)*talla*talla,1), imc=r1(Clin.imc(peso,talla),1), cint=Math.round(sexo==='M'?g.rnd(94,118):g.rnd(84,108));
  const grade=g.pick(['NE','A','B','C','D']); const odin=grade==='C'||grade==='D';
  const f={sexo,edad,talla,peso};
  const pool=[Gen.imc(f,1),Gen.mifflin(f,6)];

  const CL=['ERGE no erosiva','ERGE erosiva leve (Los Ángeles A–B)','ERGE erosiva grave (Los Ángeles C–D)','Esófago de Barrett'];
  const corrC=grade==='NE'?CL[0]:grade==='A'||grade==='B'?CL[1]:CL[2];
  const endo=grade==='NE'?'Mucosa esofágica sin erosiones; pH-metría con exposición ácida 7.8 % del tiempo':grade==='A'?'Erosiones <5 mm que no se extienden entre pliegues':grade==='B'?'Erosiones >5 mm que no se extienden entre pliegues':grade==='C'?'Erosiones que se extienden entre pliegues, <75 % de la circunferencia':'Erosiones que abarcan ≥75 % de la circunferencia';
  pool.push(MC(g,{id:'ergeCls',nivel:'basico',orden:2,etiqueta:'Diagnóstico',
    enunciado:`Endoscopia: ${endo.toLowerCase()}. Biopsia sin metaplasia intestinal. ¿Cómo clasificas?`,correcta:corrC,
    ideal:`Los Ángeles: A erosiones <5 mm; B >5 mm sin unir pliegues; C unen pliegues <75 %; D ≥75 % de la circunferencia. Sin erosiones pero con exposición ácida anormal en pH-metría es ERGE no erosiva. Aquí → ${corrC}.`,
    pista:'Clasificación de Los Ángeles; Barrett requiere metaplasia intestinal en biopsia.',
    distractores:CL.filter(x=>x!==corrC).map(x=>({t:x,por:x===CL[3]?'Barrett exige metaplasia intestinal (epitelio columnar con células caliciformes) en la biopsia; aquí la biopsia la descarta.':`No corresponde a lo descrito: ${endo.toLowerCase()}. La gravedad endoscópica guía cuánto tiempo de IBP se necesita y si conviene modificar la textura por dolor al deglutir.`}))}));

  const expl={
    clara:'Una dieta líquida clara no cubre energía ni proteína y no tiene indicación en ERGE; se usa en preparación intestinal o posoperatorio inmediato.',
    completa:'Grandes volúmenes de líquido distienden el fondo gástrico; los mecanorreceptores vagales disparan relajaciones transitorias del esfínter esofágico inferior (EEI), el principal mecanismo del reflujo. Atoles y licuados con leche entera aportan grasa, que libera colecistocinina y baja la presión del EEI.',
    blanda:odin?'':`Sin dolor al deglutir no hace falta modificar la textura: la erosión cicatriza con IBP y con control de volumen y horarios. Una dieta blanda prolongada quita fibra y variedad sin mejorar el reflujo.`,
    normal:odin?`Con esofagitis ${grade} hay erosiones extensas y odinofagia; alimentos duros, secos o ásperos (tostadas, totopos, carne seca) rozan la mucosa lesionada. Se usa consistencia blanda transitoria mientras cicatriza (~8 semanas de IBP).`:''
  };
  const cKey=odin?'blanda':'normal';
  pool.push(MC(g,{id:'ergeTex',nivel:'basico',orden:3,etiqueta:'Consistencia y textura',
    enunciado:`Tolerancia actual: ${odin?'dolor al deglutir sólidos secos':'tolera sólidos sin dolor; síntomas posprandiales y nocturnos'}. ¿Qué consistencia indicas?`,correcta:CONSIST[cKey],
    ideal:odin?'Blanda transitoria mientras cicatrizan las erosiones; fraccionada y en volúmenes pequeños, progresando a normal al ceder la odinofagia.':'La textura no necesita modificarse. Lo que reduce el reflujo es el volumen pequeño por comida (menos distensión gástrica y menos relajaciones transitorias del EEI) y no acostarse tras comer.',
    pista:'¿Hay dolor al deglutir?',
    distractores:Object.keys(CONSIST).filter(k=>k!==cKey).map(k=>({t:CONSIST[k],por:expl[k]}))}));

  /* Hábito a modificar: depende del caso */
  const HAB={cena:['Cenar 2–3 h antes de acostarse','Cena abundante a las 23:00 y se acuesta 30 minutos después','En decúbito se pierde la ayuda de la gravedad y el estómago lleno aumenta las relajaciones transitorias del EEI; el reflujo nocturno es el que más daña porque baja la salivación y el aclaramiento esofágico.'],
    peso:['Reducir 5–10 % del peso corporal',`Aumento de 8 kg en el último año; cintura ${cint} cm`,'La grasa visceral eleva la presión intraabdominal y el gradiente gastroesofágico y favorece la hernia hiatal. La pérdida de peso es la medida con más evidencia.'],
    tabaco:['Suspender el tabaco','Fuma 10 cigarrillos al día','La nicotina reduce la presión del EEI y la producción de saliva (con bicarbonato) que neutraliza el ácido.'],
    volumen:['Fraccionar en 5 tiempos de menor volumen','Hace 2 comidas muy abundantes al día','El volumen gástrico grande distiende el fondo y dispara relajaciones transitorias del EEI mediadas por reflejo vagovagal.']};
  const clave=imc>=27?g.pick(['cena','peso','tabaco','volumen']):g.pick(['cena','tabaco','volumen']);
  pool.push(MC(g,{id:'ergeHab',nivel:'intermedio',orden:4,etiqueta:'Estilo de vida',
    enunciado:'Según el expediente, ¿cuál es la medida prioritaria para ESTE paciente?',correcta:HAB[clave][0],
    ideal:`${HAB[clave][1]}. ${HAB[clave][2]}`,pista:'Busca en hábitos y antropometría el factor más relacionado con sus síntomas.',
    distractores:Object.keys(HAB).filter(k=>k!==clave).map(k=>({t:HAB[k][0],por:`Es una medida útil en ERGE, pero no es lo que el expediente de este paciente muestra como problema. Lo que sí aparece: ${HAB[clave][1].toLowerCase()}. ${HAB[clave][2]}`}))}));

  const OP=['Identificar desencadenantes individuales con registro de síntomas','Eliminar de por vida café, chocolate, cítricos, picante y menta','Un vaso de leche entera antes de dormir','Dieta alta en grasa y baja en hidratos'];
  pool.push(MC(g,{id:'ergeDes',fija:true,nivel:'intermedio',orden:5,etiqueta:'Desencadenantes',
    enunciado:'Pregunta qué alimentos debe evitar. ¿Qué le indicas?',correcta:OP[0],
    ideal:'ACG 2022 recomienda eliminar sólo los alimentos que provocan síntomas en esa persona. El café, el chocolate y la menta pueden bajar la presión del EEI, pero la respuesta es individual.',
    pista:'Evidencia sobre eliminaciones universales.',
    distractores:[{t:OP[1],por:'Las eliminaciones universales no mejoran la esofagitis y empeoran la calidad de la dieta y la adherencia.'},
      {t:OP[2],por:'El alivio dura minutos: el calcio y los péptidos de la leche estimulan la gastrina y la secreción ácida (rebote), y la grasa baja la presión del EEI. Acostarse después maximiza el reflujo nocturno.'},
      {t:OP[3],por:'La grasa en el duodeno libera colecistocinina, que relaja el EEI y retrasa el vaciamiento gástrico: el estómago permanece lleno más tiempo.'}]}));

  const ergePes={cena:{p:'Patrón de alimentación no deseable',e:'cena abundante y acostarse 30 minutos después',s:'pirosis y regurgitación nocturnas 4–5 veces por semana'},
    volumen:{p:'Patrón de alimentación no deseable',e:'dos comidas muy abundantes al día',s:'pirosis posprandial 4–5 veces por semana'},
    peso:{p:'Obesidad',e:'ingesta energética mayor a su gasto',s:`IMC de ${imc} kg/m², cintura de ${cint} cm y aumento de 8 kg en un año`}}[clave];
  if(ergePes)pool.push(PES(g,{ok:ergePes,alt:pesAlt(g,['protBaja','perdida','liquidos','deglucion']),ideal:`El hábito documentado (${ergePes.e}) explica los síntomas por un mecanismo conocido: ${HAB[clave][2]}`}));
  const dx=`${corrC}${odin?' con odinofagia':''} · IMC ${imc}`;
  return{sub:'ERGE',
    paciente:{nombre:nombre(g,sexo),sexo,edad,ocup:g.pick(['Oficinista','Ingeniero de sistemas','Docente','Gerente de ventas','Recepcionista']),exp:expNum(g)},
    motivo:`Pirosis 4–5 veces por semana, regurgitación nocturna y tos seca. Omeprazol a demanda desde hace 2 años.${odin?' Desde hace 3 semanas dolor al deglutir.':''}`,
    antecedentes:[['Endoscopia',endo],['Medicamentos','Omeprazol 20 mg a demanda'],
      ['Hábitos',`${HAB[clave][1]}. ${clave!=='tabaco'?'No fuma. ':''}Café ${g.int(1,3)} tazas/d.`]],
    signos:[['Presión arterial',`${g.int(116,136)}/${g.int(74,88)} mmHg`]],
    antropo:[['Peso',`${peso} kg`],['Talla',`${talla} m`],['Cintura',`${cint} cm`]],
    dieta:{texto:clave==='volumen'||clave==='cena'?'Desayuno: café negro. Comida (16:00): 5 tacos al pastor con refresco. Cena (23:00): torta de milanesa o pizza. Botanas picantes por la tarde.':'Desayuno: huevo con frijoles y café. Comida: sopa, guisado, 3 tortillas. Colación: fruta. Cena (20:00): quesadillas.',est:`Ingesta estimada ≈ ${fmt(r50(peso*g.rnd(28,35)))} kcal/d.`},
    labs:[{grupo:'Química sanguínea',items:[lab('Glucosa',g.int(84,110),'mg/dL',70,99,0),lab('ALT',g.int(20,50),'U/L',7,40,0),lab('Magnesio',r1(g.rnd(1.6,2.1),1),'mg/dL',1.7,2.4),lab('Vitamina B12',g.int(170,320),'pg/mL',200,900,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(170,230),'mg/dL',null,200,0),lab('LDL',g.int(96,150),'mg/dL',null,130,0),lab('HDL',g.int(34,56),'mg/dL',sexo==='M'?40:50,null,0),lab('Triglicéridos',g.int(110,230),'mg/dL',null,150,0)]},
      {grupo:'Biometría y otros',items:[lab('Hemoglobina',r1(g.rnd(13,15.4),1),'g/dL',...hbRef(sexo)),qual('H. pylori (aliento)','Negativa','Negativa')]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.012,1.022),3),'',1.005,1.030,3),qual('Proteínas','Negativo','Negativo')]}],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100)},pool,dxFinal:dx};
}

/* ---------------- SII ---------------- */
const FOD=[['cebolla y ajo','Fructanos (oligosacáridos)'],['pan de trigo','Fructanos (oligosacáridos)'],['frijoles y lentejas','Galactooligosacáridos (GOS)'],['leche entera','Lactosa (disacárido)'],['chicles sin azúcar','Polioles (sorbitol, xilitol)'],['champiñones y coliflor','Polioles (manitol)'],['mango y miel','Fructosa en exceso de glucosa (monosacárido)']];
const FODG=['Fructanos (oligosacáridos)','Galactooligosacáridos (GOS)','Lactosa (disacárido)','Polioles (sorbitol, xilitol)','Polioles (manitol)','Fructosa en exceso de glucosa (monosacárido)'];
const FODX={'Fructanos (oligosacáridos)':'Los humanos no tenemos enzimas para romper los enlaces β(2-1) de la fructosa en cadena: los fructanos llegan intactos al colon y se fermentan con producción de gas.',
  'Galactooligosacáridos (GOS)':'Rafinosa y estaquiosa requieren α-galactosidasa, que no tenemos; llegan al colon y fermentan.',
  'Lactosa (disacárido)':'Requiere lactasa del borde en cepillo, que disminuye con la edad en la mayoría de los mexicanos; la no digerida atrae agua y fermenta.',
  'Polioles (sorbitol, xilitol)':'Se absorben por difusión pasiva lenta e incompleta; el resto ejerce efecto osmótico y fermenta.',
  'Polioles (manitol)':'El manitol se absorbe de forma incompleta por difusión pasiva; ejerce efecto osmótico en el intestino delgado.',
  'Fructosa en exceso de glucosa (monosacárido)':'La fructosa libre se absorbe por GLUT5, de baja capacidad; cuando excede a la glucosa (que facilita su absorción vía GLUT2) queda en la luz intestinal.'};
function buildSii(g){
  const sexo=g.pick(['F','F','M']), edad=g.int(19,52), talla=r1(sexo==='M'?g.rnd(1.62,1.82):g.rnd(1.50,1.68),2), peso=r1(g.rnd(19.5,27)*talla*talla,1);
  const sub=g.pick(['D','E','M','U']);
  const b12={D:[g.int(2,12),g.int(32,60)],E:[g.int(30,60),g.int(2,12)],M:[g.int(28,45),g.int(28,45)],U:[g.int(5,18),g.int(5,18)]}[sub];
  const alarma=g.pick([null,null,'calprotectina','anemia','sangrado']);
  const calp=alarma==='calprotectina'?g.int(190,420):g.int(14,42), hb=alarma==='anemia'?r1(g.rnd(9.4,10.8),1):r1(g.rnd(12.6,14.6),1);
  const pool=[Gen.imcCls(g,{sexo,edad,talla,peso},6)];
  const ST=['SII con predominio de diarrea (SII-D)','SII con predominio de estreñimiento (SII-E)','SII con hábito mixto (SII-M)','SII no clasificado (SII-U)'];
  const corrS=ST[['D','E','M','U'].indexOf(sub)];
  pool.push(MC(g,{id:'siiSub',nivel:'basico',orden:1,etiqueta:'Subtipo (Roma IV)',
    enunciado:`Diario de evacuaciones en días con síntomas: Bristol 1–2 en ${b12[0]} %, Bristol 6–7 en ${b12[1]} %. ¿Subtipo?`,correcta:corrS,
    ideal:'Roma IV: SII-D si >25 % Bristol 6–7 y <25 % Bristol 1–2; SII-E al revés; SII-M si ambos >25 %; SII-U si ninguno pasa de 25 %. El subtipo orienta la fibra y los fármacos.',
    pista:'Corte: 25 % de las evacuaciones con síntomas.',
    distractores:ST.filter(x=>x!==corrS).map(x=>({t:x,por:`Con ${b12[0]} % de heces duras y ${b12[1]} % de heces líquidas el subtipo es ${corrS}. El corte de Roma IV es 25 %.`}))}));

  const OA=['Iniciar manejo de SII: sin datos de alarma','Referir: calprotectina fecal elevada','Referir: anemia','Referir: sangrado rectal'];
  const corrA=alarma===null?OA[0]:alarma==='calprotectina'?OA[1]:alarma==='anemia'?OA[2]:OA[3];
  pool.push(MC(g,{id:'siiAlarma',nivel:'basico',orden:2,etiqueta:'Datos de alarma',
    enunciado:'Antes de iniciar dieta, revisa expediente y laboratorio. ¿Qué decides?',correcta:corrA,
    ideal:alarma===null?'Sin sangrado, anemia, pérdida de peso, inicio >50 años ni marcadores inflamatorios: se puede manejar como SII.':`Hay un dato de alarma (${corrA.split(': ')[1]}): primero se descarta enfermedad orgánica (EII, cáncer colorrectal, celiaquía). Una dieta baja en FODMAP mejora los síntomas de casi cualquier enfermedad intestinal y puede retrasar el diagnóstico.`,
    pista:'Revisa calprotectina, hemoglobina y antecedentes de sangrado.',
    distractores:OA.filter(x=>x!==corrA).map(x=>({t:x,por:x===OA[0]?`Hay un dato de alarma: ${corrA.split(': ')[1]}. La calprotectina refleja neutrófilos en la mucosa; la anemia y el sangrado sugieren pérdida de sangre por lesión orgánica.`:`Ese dato no está presente en este paciente (${x.split(': ')[1]} normal o ausente). ${alarma===null?'No hay datos de alarma.':`El dato real es: ${corrA.split(': ')[1]}.`}`}))}));

  const fd=g.pick(FOD);
  pool.push(MC(g,{id:'fodmap',nivel:'intermedio',orden:3,etiqueta:'FODMAP',
    enunciado:`En su recordatorio aparecen ${fd[0]}. ¿Qué tipo de FODMAP aportan principalmente?`,correcta:fd[1],ideal:FODX[fd[1]],
    pista:'F-O-D-M-A-P: oligosacáridos (fructanos, GOS), disacáridos (lactosa), monosacáridos (fructosa), polioles.',
    distractores:g.sample(FODG.filter(x=>x!==fd[1]&&!(x.startsWith('Polioles')&&fd[1].startsWith('Polioles'))),3).map(x=>({t:x,por:`${cap(fd[0])} aportan sobre todo ${fd[1].toLowerCase()}. ${FODX[fd[1]]}`}))}));

  const OFi=['Psyllium (fibra soluble poco fermentable)','Salvado de trigo','Inulina / FOS','Sin fibra adicional'];
  const corrF=sub==='E'||sub==='M'?OFi[0]:OFi[3];
  pool.push(MC(g,{id:'siiFibra',nivel:'intermedio',orden:4,etiqueta:'Fibra',
    enunciado:`Subtipo según el diario de evacuaciones. ¿Qué indicas sobre fibra suplementaria?`,correcta:corrF,
    ideal:corrF===OFi[0]?'El psyllium forma un gel que retiene agua, ablanda las heces y se fermenta poco (menos gas). ACG 2021 lo recomienda para síntomas globales y estreñimiento en SII.':'En SII con diarrea predominante la prioridad es la fermentación (FODMAP); añadir fibra no es necesario y puede aumentar la distensión. Si se usa, sería soluble y en dosis bajas.',
    pista:'Considera el subtipo.',
    distractores:OFi.filter(x=>x!==corrF).map(x=>({t:x,por:{
      [OFi[0]]:'En SII-D o no clasificado sin estreñimiento no hay indicación clara de suplementar fibra; la prioridad es reducir FODMAP.',
      [OFi[1]]:'El salvado es fibra insoluble con fructanos: aumenta gas, distensión y dolor en SII (ACG 2021 lo desaconseja).',
      [OFi[2]]:'La inulina y los FOS son fructanos, es decir, FODMAP: fermentan rápido y empeoran la distensión.',
      [OFi[3]]:'Con estreñimiento o hábito mixto, la fibra soluble poco fermentable mejora la consistencia de las heces y los síntomas globales.'
    }[x]}))}));

  const OF=['Restricción 2–6 semanas, reintroducción por grupos y personalización','Restricción baja en FODMAP de por vida','Dieta sin gluten aunque la serología sea negativa','Probióticos en dosis altas como único tratamiento'];
  pool.push(MC(g,{id:'siiFases',fija:true,nivel:'avanzado',orden:5,etiqueta:'Plan FODMAP',
    enunciado:'¿Cómo planteas la dieta baja en FODMAP?',correcta:OF[0],
    ideal:'La fase de reintroducción identifica qué grupo tolera el paciente, para no dejar una restricción permanente: los FODMAP son prebióticos y su exclusión prolongada reduce bifidobacterias y producción de butirato.',
    pista:'¿Por qué no se deja la restricción indefinida?',
    distractores:[{t:OF[1],por:'La restricción prolongada reduce bifidobacterias y diversidad microbiana, baja el butirato que nutre al colonocito y aumenta el riesgo de deficiencias y de alimentación restrictiva.'},
      {t:OF[2],por:'La mejoría al quitar el trigo se explica por los fructanos, no por el gluten. Una dieta sin gluten estricta es más cara y difícil sin beneficio adicional.'},
      {t:OF[3],por:'La evidencia de probióticos en SII es de baja calidad y específica por cepa; ACG 2021 no los recomienda de forma general.'}]}));

  if(!alarma)pool.push(PES(g,{ok:{p:'Función gastrointestinal alterada',e:'consumo elevado de FODMAP (fructanos, polioles, lactosa)',s:'dolor abdominal 2–3 días por semana que mejora al evacuar y distensión vespertina'},
    alt:pesAlt(g,['protBaja','perdida','deglucion','alcohol']),ideal:'Los FODMAP del recordatorio se fermentan en el colon y la distensión resultante se percibe como dolor por hipersensibilidad visceral. El problema es funcional y responde a la modificación dietética.'}));
  const dx=alarma?`Síntomas compatibles con SII, pero con dato de alarma (${corrA.split(': ')[1]}): requiere estudio`:`${corrS}, sin datos de alarma`;
  return{sub:'Intestino irritable',
    paciente:{nombre:nombre(g,sexo),sexo,edad,ocup:g.pick(['Estudiante universitaria','Diseñadora gráfica','Analista financiero','Enfermera de turno nocturno','Abogado']),exp:expNum(g)},
    motivo:'Dolor abdominal tipo cólico 2–3 días por semana desde hace 8 meses, que mejora al evacuar; distensión vespertina.',
    antecedentes:[['Patológicos','Ansiedad generalizada en seguimiento'],['Síntomas asociados',alarma==='sangrado'?'Sangre roja mezclada con las heces en 2 ocasiones el último mes':'Sin sangrado, fiebre ni pérdida de peso'],['Familiares','Sin cáncer colorrectal ni enfermedad celíaca']],
    signos:[['Presión arterial',`${g.int(104,122)}/${g.int(64,80)} mmHg`],['Exploración','Abdomen blando, dolor difuso leve, sin masas']],
    antropo:[['Peso',`${peso} kg (estable)`],['Talla',`${talla} m`],['IMC',`${r1(Clin.imc(peso,talla),1)} kg/m²`]],
    dieta:{texto:`Desayuno: pan de trigo con frijoles, leche con café, manzana. Comida: sopa con cebolla y ajo, pollo con champiñones, agua de mango. Cena: quesadillas. Chicles sin azúcar en la tarde.`,est:'Contiene fructanos, GOS, lactosa, polioles y fructosa libre.'},
    labs:[{grupo:'Marcadores',items:[lab('Calprotectina fecal',calp,'µg/g',null,50,0),lab('Anti-tTG IgA',r1(g.rnd(0.8,3.5),1),'U/mL',null,10),lab('IgA total',g.int(110,260),'mg/dL',70,400,0),lab('PCR',r1(alarma==='calprotectina'?g.rnd(6,18):g.rnd(0.4,2.2),1),'mg/L',null,3),lab('TSH',r1(g.rnd(1.1,2.9),1),'µUI/mL',0.4,4)]},
      {grupo:'Biometría y química',items:[lab('Hemoglobina',hb,'g/dL',...hbRef(sexo)),lab('Ferritina',alarma==='anemia'?g.int(5,12):g.int(42,120),'ng/mL',30,300,0),lab('Glucosa',g.int(78,92),'mg/dL',70,99,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(150,190),'mg/dL',null,200,0),lab('Triglicéridos',g.int(70,130),'mg/dL',null,150,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.012,1.022),3),'',1.005,1.030,3),qual('Proteínas','Negativo','Negativo')]}],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100)},pool,dxFinal:dx};
}

/* ---------------- EHMet / hígado graso ---------------- */
function buildMasld(g){
  const sexo=g.pick(['M','F']), edad=g.int(36,64), talla=r1(sexo==='M'?g.rnd(1.62,1.82):g.rnd(1.50,1.68),2), peso=r1(g.rnd(28,38)*talla*talla,1);
  const fibCat=g.pick(['bajo','indet','alto']);
  const alt=g.int(45,105);
  let ast,plt;
  if(fibCat==='bajo'){ast=g.int(26,40);plt=g.int(240,310)}else if(fibCat==='indet'){ast=g.int(42,62);plt=g.int(170,220)}else{ast=g.int(70,95);plt=g.int(105,140)}
  const fib4=r1(Clin.fib4(edad,ast,alt,plt),2);
  const fCat=fib4<1.3?'Bajo riesgo de fibrosis avanzada':fib4<=2.67?'Riesgo indeterminado: requiere elastografía':'Alto riesgo de fibrosis avanzada';
  const glu=g.int(98,124), ins=r1(g.rnd(14,28),1), homa=r1(Clin.homa(glu,ins),1);
  const f={sexo,edad,talla,peso};
  const pool=[Gen.imcCls(g,f,1),Gen.pesoAj(f,6,'intermedio')];
  const LF=['Bajo riesgo de fibrosis avanzada','Riesgo indeterminado: requiere elastografía','Alto riesgo de fibrosis avanzada'];
  pool.push(clasif(g,{id:'fib4cls',grupo:'fib',nivel:'basico',orden:2,etiqueta:'Riesgo de fibrosis',
    enunciado:`Hepatología reporta FIB-4 de ${fib4}. ¿Cómo interpretas el riesgo de fibrosis?`,lista:LF,correcta:fCat,
    ideal:`FIB-4 ${fib4}: <1.3 bajo riesgo, 1.3–2.67 indeterminado, >2.67 alto riesgo. La fibrosis, no la esteatosis, es lo que predice mortalidad hepática.`,
    porCat:o=>`FIB-4 = ${fib4} → ${fCat}. Cortes: <1.3, 1.3–2.67, >2.67. Al avanzar la fibrosis bajan las plaquetas (hiperesplenismo por hipertensión portal y menor trombopoyetina) y sube la AST (menor depuración hepática), por eso el índice las combina.`,
    pista:'Cortes: <1.3 · 1.3–2.67 · >2.67. Importa porque cambia la meta de pérdida de peso y el seguimiento.'}));
  pool.push(NUM({id:'homa',nivel:'intermedio',orden:3,etiqueta:'Resistencia a la insulina',
    enunciado:`Calcula HOMA-IR: glucosa ${glu} mg/dL, insulina ${ins} µU/mL.`,unidad:'',valor:homa,tol:0.15,dec:1,
    pasos:`${glu} × ${ins} / 405 = ${homa}.`,errores:[{valor:r1(glu*ins/22.5,1),tol:0.3,por:'Usaste el divisor 22.5, que corresponde a glucosa en mmol/L. Con glucosa en mg/dL se divide entre 405.'}],
    porGenerico:'Glucosa (mg/dL) × insulina ÷ 405.',pista:'Divisor 405 con glucosa en mg/dL.'}));
  const MET=[['Reducir la grasa hepática','≥5 %'],['Resolver la esteatohepatitis','≥7 %'],['Lograr regresión de la fibrosis','≥10 %']];
  const m=g.pick(MET); const OPM=['≥3 %','≥5 %','≥7 %','≥10 %'];
  pool.push(MC(g,{id:'metaHg',nivel:'intermedio',orden:4,etiqueta:'Meta de pérdida de peso',
    enunciado:`Objetivo hepático: ${m[0].toLowerCase()}. ¿Cuánto peso debe perder?`,correcta:m[1],
    ideal:'EASL-EASD-EASO 2024: ≥5 % reduce la grasa hepática; ≥7 % se asocia a resolución de esteatohepatitis; ≥10 % a regresión de fibrosis.',
    pista:'Los beneficios histológicos escalan con el porcentaje perdido.',
    distractores:OPM.filter(x=>x!==m[1]).map(x=>({t:x,por:`Para ${m[0].toLowerCase()} se requiere ${m[1]}. ${x==='≥3 %'?'Pérdidas <5 % tienen efecto mínimo en la histología.':'Cada nivel de beneficio (grasa, inflamación, fibrosis) exige una pérdida mayor porque depende de cuánto baja la lipotoxicidad.'}`}))}));
  const OPa=['Patrón mediterráneo sin bebidas azucaradas ni fructosa añadida','Jugos naturales en ayunas','Dieta hiperproteica alta en carnes rojas','Vitamina E 800 UI/d como tratamiento principal'];
  pool.push(MC(g,{id:'patron',fija:true,nivel:'basico',orden:5,etiqueta:'Patrón alimentario',
    enunciado:'¿Qué patrón alimentario recomiendas?',correcta:OPa[0],
    ideal:'El patrón mediterráneo reduce grasa hepática aun sin gran pérdida de peso. La fructosa es fosforilada por la fructocinasa sin el control de la fosfofructocinasa y alimenta la lipogénesis de novo.',
    pista:'¿Qué azúcar alimenta directamente la lipogénesis hepática?',
    distractores:[{t:OPa[1],por:'El jugo concentra la fructosa sin la fibra; la fructosa evita el punto de control de la glucólisis y se convierte en triglicéridos hepáticos.'},
      {t:OPa[2],por:'La grasa saturada y la carne procesada aumentan ceramidas y diacilgliceroles hepáticos, que bloquean la señal de insulina.'},
      {t:OPa[3],por:'La vitamina E sólo se considera en esteatohepatitis demostrada por biopsia en personas sin diabetes y no sustituye la dieta.'}]}));
  pool.push(PES(g,{ok:{p:'Ingesta excesiva de azúcares añadidos',e:'≈1.5 L/d de bebidas azucaradas y jugo',s:`ALT de ${alt} U/L, triglicéridos elevados y esteatosis grado II`},
    alt:pesAlt(g,['protBaja','perdida','deglucion','alcohol']),ideal:'La fructosa de las bebidas entra a la lipogénesis hepática sin el control de la fosfofructocinasa; la esteatosis, la ALT y los triglicéridos son los signos medibles de ese exceso.'}));
  const dx=`EHMet · FIB-4 ${fib4} (${fCat.toLowerCase()}) · HOMA-IR ${homa}`;
  return{sub:'Hígado graso',plan:{kcal:r50(Clin.mifflin(sexo,peso,Math.round(talla*100),edad)*1.4-500)},
    paciente:{nombre:nombre(g,sexo),sexo,edad,ocup:g.pick(['Supervisor de planta','Administradora','Chef','Vendedor','Agente de seguros']),exp:expNum(g)},
    motivo:'Esteatosis hepática grado II en ultrasonido de rutina y transaminasas elevadas. Asintomático.',
    antecedentes:[['Patológicos','Prediabetes, HTA en tratamiento'],['Alcohol',`${g.int(5,15)} g/d promedio`],['Medicamentos','Telmisartán 40 mg/d']],
    signos:[['Presión arterial',`${g.int(130,146)}/${g.int(82,92)} mmHg`],['Acantosis nigricans','Cuello y axilas']],
    antropo:[['Peso',`${peso} kg`],['Talla',`${talla} m`],['Cintura',`${Math.round(sexo==='M'?g.rnd(104,124):g.rnd(94,114))} cm`]],
    dieta:{texto:'Desayuno: jugo de naranja 500 mL y pan dulce. Comida: arroz, cerdo en salsa, 6 tortillas, refresco 600 mL. Cena: tacos o hamburguesa.',est:`Bebidas azucaradas ≈1.5 L/d.`},
    labs:[{grupo:'Perfil hepático',items:[lab('AST',ast,'U/L',10,40,0),lab('ALT',alt,'U/L',7,40,0),lab('GGT',g.int(55,120),'U/L',8,61,0),lab('Albúmina',r1(g.rnd(3.9,4.6),1),'g/dL',3.5,5),lab('Plaquetas',plt,'×10³/µL',150,450,0),lab('FIB-4 (reportado por hepatología)',fib4,'',null,1.3,2)]},
      {grupo:'Metabolismo de glucosa',items:[lab('Glucosa',glu,'mg/dL',70,99,0),lab('Insulina',ins,'µU/mL',2.6,24.9),lab('HbA1c',r1(g.rnd(5.7,6.3),1),'%',4,5.6)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(205,250),'mg/dL',null,200,0),lab('LDL',g.int(125,165),'mg/dL',null,130,0),lab('HDL',g.int(30,40),'mg/dL',sexo==='M'?40:50,null,0),lab('Triglicéridos',g.int(190,340),'mg/dL',null,150,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.016,1.024),3),'',1.005,1.030,3),qual('Glucosa','Negativo','Negativo')]}],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100),ast,alt,plt},pool,dxFinal:dx};
}

/* ---------------- Cirrosis ---------------- */
function buildCirrosis(g,{severe,fix}){
  const fx=fix||{}; const V=(k,f)=>fx[k]!==undefined?fx[k]:f(); const sev=!!severe;
  const sexo=V('sexo',()=>g.pick(['M','M','F'])), edad=V('edad',()=>g.int(42,70));
  const talla=V('talla',()=>r1(sexo==='M'?g.rnd(1.60,1.80):g.rnd(1.50,1.66),2));
  const peso=V('peso',()=>r1(g.rnd(23,29)*talla*talla,1));
  const asc=V('asc',()=>sev?'severa':g.pick(['ausente','leve','moderada']));
  const edema=V('edema',()=>sev?'presente':g.pick(['ausente','leve']));
  const enc=sev?'I-II':'ausente';
  const etiol=V('etiol',()=>g.pick(['por EHMet + alcohol','alcohólica','por VHC tratada']));
  const bili=V('bili',()=>r1(sev?g.rnd(3.2,5.5):g.rnd(1.2,2.9),1)), alb=V('alb',()=>r1(sev?g.rnd(2.2,2.7):g.rnd(2.8,3.6),1)), inr=V('inr',()=>r1(sev?g.rnd(1.8,2.4):g.rnd(1.2,1.65),2));
  const Na=V('Na',()=>Math.round(sev?g.rnd(119,124):g.rnd(130,137))), plt=V('plt',()=>Math.round(sev?g.rnd(45,80):g.rnd(70,130)));
  const ast=V('ast',()=>Math.round(g.rnd(52,112))), alt=V('alt',()=>Math.round(g.rnd(26,64))), amon=V('amon',()=>Math.round(sev?g.rnd(88,140):g.rnd(45,75))), hg=V('hg',()=>Math.round(sexo==='M'?g.rnd(17,25):g.rnd(10,15)));
  const varices=V('varices',()=>g.pick(['sin várices','várices pequeñas sin estigmas','várices grandes (grado III)']));
  const grandes=varices.includes('grandes');
  const cp=Clin.childPugh(bili,alb,inr,asc,enc);
  const ps=r1(Clin.pesoSeco(peso,asc,edema),1), imc=r1(Clin.imc(peso,talla),1);
  const pool=[];

  pool.push(NUM({id:'pesoSeco',nivel:'intermedio',orden:1,etiqueta:'Peso seco',
    enunciado:`Peso actual ${peso} kg, ascitis ${asc}, edema bilateral ${edema==='ausente'?'ausente':'presente'}. Calcula el peso seco (EASL 2019).`,unidad:'kg',valor:ps,tol:0.4,dec:1,
    pasos:`Descuento: ascitis ${asc} ${{ausente:0,leve:5,moderada:10,severa:15}[asc]} %${edema!=='ausente'?' + edema 5 %':''} → ${peso} × ${r1(ps/peso,2)} = ${ps} kg.`,
    errores:[...(edema!=='ausente'?[{valor:r1(Clin.pesoSeco(peso,asc,'ausente'),1),tol:0.3,por:'Olvidaste descontar el edema bilateral (−5 %). El líquido intersticial de las piernas también es peso sin tejido metabólicamente activo.'}]:[]),
      {valor:peso,tol:0.3,por:'Usaste el peso actual. La ascitis y el edema son líquido extracelular retenido por hipoalbuminemia e hiperaldosteronismo secundario; no tienen gasto energético. Calcular con ellos sobrealimenta.'}],
    porGenerico:'EASL: −5 % ascitis leve, −10 % moderada, −15 % a tensión; −5 % si hay edema bilateral.',pista:'Tablet → Pesos.'}));


  const OPp=['0.6–0.8 g/kg de peso seco','1.0 g/kg de peso actual','1.2–1.5 g/kg de peso seco','2.0–2.5 g/kg de peso actual'];
  pool.push(MC(g,{id:'protCir',fija:true,grupo:'protC',nivel:'intermedio',orden:3,etiqueta:'Proteína',
    enunciado:`${sev?`Encefalopatía grado II, amonio ${amon} µmol/L. `:''}¿Qué aporte de proteína prescribes?`,correcta:OPp[2],
    ideal:'ESPEN/EASL 2019: 1.2–1.5 g/kg/d sobre peso seco, incluso con encefalopatía. El músculo depura amonio con la glutamina sintetasa; restringir proteína pierde músculo y empeora la hiperamonemia.',
    pista:'¿Qué órgano ayuda a eliminar amonio cuando el hígado falla?',
    distractores:[{t:OPp[0],por:'La restricción proteica en cirrosis es obsoleta: el músculo esquelético convierte amonio en glutamina; perder músculo reduce esa vía y empeora la encefalopatía.'},
      {t:OPp[1],por:`Insuficiente y sobre el peso equivocado: el líquido (${r1(peso-ps,1)} kg) no tiene recambio proteico, y la hiperamonemia eleva la miostatina, que bloquea la síntesis muscular.`},
      {t:OPp[3],por:'No hay beneficio por encima de 1.5 g/kg y el peso actual incluye líquido. El exceso aumenta la carga de nitrógeno intestinal que llega al cerebro por cortocircuitos portosistémicos.'}]}));
  const vP=Math.round(1.2*ps);
  pool.push(NUM({id:'protCirG',grupo:'protC',nivel:'intermedio',orden:3,etiqueta:'Proteína',
    enunciado:`Calcula la proteína MÍNIMA recomendada (g/d) para este paciente. Peso actual ${peso} kg, ascitis ${asc}${edema!=='ausente'?', edema bilateral':''}.`,unidad:'g/d',valor:vP,tol:2,
    pasos:`Peso seco ${ps} kg × 1.2 g/kg = ${vP} g/d.`,
    errores:[{valor:Math.round(1.2*peso),tol:2,por:'Calculaste sobre el peso actual. Hay que descontar ascitis y edema, que son agua sin recambio proteico.'},{valor:Math.round(0.8*ps),tol:2,por:'0.8 g/kg es la recomendación de un adulto sano. En cirrosis hay mayor oxidación de aminoácidos y "ayuno acelerado"; se requieren al menos 1.2 g/kg.'}],
    porGenerico:'Peso seco × 1.2 g/kg.',pista:'Primero el peso seco.'}));

  const corrT=grandes?CONSIST.blanda:CONSIST.normal;
  pool.push(MC(g,{id:'texCir',nivel:'intermedio',orden:4,etiqueta:'Consistencia',
    enunciado:`Endoscopia: ${varices}. ¿Qué consistencia indicas?`,correcta:corrT,
    ideal:grandes?'Con várices grandes se evitan alimentos duros, secos o punzantes (tostadas, nueces enteras, huesos de pescado) que podrían lesionar la pared venosa; se fracciona en 4–6 tiempos con colación nocturna.':'Sin várices grandes no hay razón mecánica para cambiar la textura; lo importante es fraccionar en 4–6 tiempos con colación nocturna para acortar el ayuno.',
    pista:'¿Hay várices grandes?',
    distractores:Object.values(CONSIST).filter(x=>x!==corrT).map(x=>({t:x,por:x===CONSIST.clara||x===CONSIST.completa?'Una dieta líquida tiene baja densidad energética y proteica; con la saciedad temprana por ascitis no se alcanzan las metas, y el agua libre favorece hiponatremia.':grandes?'Con várices grandes, la consistencia normal incluye alimentos duros o con aristas que representan riesgo mecánico de sangrado.':'Sin várices grandes, la consistencia blanda no aporta protección y reduce variedad y aceptación.'}))}));

  const OPc=['Colación nocturna con ≥50 g de HC complejos','Ayuno nocturno de 12 h para "descansar el hígado"','Colación nocturna sólo de proteína','Cenar abundante y omitir el desayuno'];
  pool.push(MC(g,{id:'les',fija:true,nivel:'basico',orden:5,etiqueta:'Fraccionamiento',
    enunciado:'Su último alimento es a las 16:00 h. ¿Qué indicas sobre el horario?',correcta:OPc[0],
    ideal:'En cirrosis el glucógeno hepático se agota en ~10 h (48–72 h en sano). Una colación nocturna con hidratos complejos acorta el ayuno y evita que cada noche se use músculo para gluconeogénesis.',
    pista:'¿Cuánto dura la reserva de glucógeno del hígado cirrótico?',
    distractores:[{t:OPc[1],por:'El hígado cirrótico no "descansa" en ayuno: al agotarse su poco glucógeno, la glucosa sale de aminoácidos musculares. El ayuno nocturno prolongado es una causa directa de sarcopenia.'},
      {t:OPc[2],por:'Sin hidratos, esa proteína se usa para gluconeogénesis en lugar de para síntesis muscular. La colación debe aportar hidratos complejos.'},
      {t:OPc[3],por:'Omitir el desayuno sólo cambia de lugar el ayuno prolongado; además una cena abundante con ascitis causa saciedad temprana y distensión.'}]}));

  const OPl=['Restricción de líquidos a 1–1.5 L/d','Sin restricción de líquidos','Restricción a 500 mL/d','Forzar 3 L/d para mejorar la función renal'];
  const corrL=Na<125?OPl[0]:OPl[1];
  pool.push(MC(g,{id:'liqCir',nivel:'avanzado',orden:6,etiqueta:'Líquidos y sodio',
    enunciado:`Sodio sérico ${Na} mmol/L, con dieta de 2 g de sodio. ¿Qué indicas sobre líquidos?`,correcta:corrL,
    ideal:corrL===OPl[0]?`Con Na ${Na} (<125) hay hiponatremia dilucional: la vasodilatación esplácnica activa la ADH de forma no osmótica y se retiene agua libre. Se restringe a 1–1.5 L/d; la hiponatremia empeora el edema astrocitario de la encefalopatía.`:`Con Na ${Na} mmol/L (≥125) no se restringe el agua; restringir sin indicación reduce la ingesta y puede deshidratar.`,
    pista:'Corte de sodio sérico para restringir líquidos en cirrosis (EASL).',
    distractores:OPl.filter(x=>x!==corrL).map(x=>({t:x,por:{
      [OPl[0]]:`Con Na ${Na} mmol/L no está indicada; EASL la reserva para Na <125 mmol/L.`,
      [OPl[1]]:`Con Na ${Na} mmol/L la ADH no osmótica retiene agua libre; sin restricción el sodio sigue bajando y empeora la encefalopatía.`,
      [OPl[2]]:'500 mL/d es excesivo: arriesga lesión renal y síndrome hepatorrenal por hipovolemia efectiva.',
      [OPl[3]]:'Forzar líquidos empeora la ascitis y diluye el sodio; la retención de agua es parte de la fisiopatología.'
    }[x]}))}));

  pool.push(PES(g,{ok:{p:'Desnutrición',e:'saciedad temprana y ayuno nocturno prolongado',s:`fuerza de prensión de ${hg} kg y último alimento a las 16:00 h`},
    alt:[{p:'Ingesta excesiva de proteína',e:'consumo frecuente de carnes rojas',s:`amonio sérico de ${amon} µmol/L`,por:'El amonio alto en cirrosis se debe a la menor depuración hepática y a los cortocircuitos portosistémicos, no a exceso de proteína: el recordatorio muestra una ingesta baja. Diagnosticar "exceso" llevaría a restringir proteína y empeoraría la sarcopenia.'},ALT_PES.liquidos,ALT_PES.deglucion],
    ideal:'La desnutrición se sustenta con la fuerza de prensión baja y la ingesta reducida; la saciedad por ascitis y el ayuno largo la explican, y ambas son modificables con fraccionamiento y colación nocturna.'}));
  const dx=`Cirrosis ${etiol} Child-Pugh ${cp.cls} (${cp.pts}) · peso seco ${ps} kg · prensión ${hg} kg`;
  return{sub:'Cirrosis',severe:sev,plan:{kcal:r50(35*ps),p:Math.round(1.2*ps)},
    paciente:{nombre:fx.nombre||nombre(g,sexo),sexo,edad,ocup:fx.ocup||g.pick(['Mecánico','Comerciante','Vendedora de alimentos','Taxista','Albañil']),exp:expNum(g)},
    motivo:fx.motivo||(sev?'Ingresa a UCI por encefalopatía hepática grado II (desorientación, asterixis) precipitada por estreñimiento. Tolera vía oral supervisada.':'Hospitalizado por descompensación. Saciedad temprana, calambres nocturnos y pérdida de masa en brazos y piernas.'),
    antecedentes:[['Patológicos',`Cirrosis ${etiol}, diagnóstico hace ${g.int(2,7)} años; hepatología la clasifica Child-Pugh ${cp.cls} (${cp.pts} puntos)`],['Medicamentos','Espironolactona, furosemida, propranolol, lactulosa'],['Endoscopia',cap(varices)]],
    signos:[['Presión arterial',`${g.int(96,112)}/${g.int(58,70)} mmHg`],['Ascitis',asc],['Edema bilateral',edema==='ausente'?'Ausente':'Presente'],['Encefalopatía',sev?'Grado II (West Haven)':'Ausente']],
    antropo:[['Peso actual',`${peso} kg`],['Talla',`${talla} m`],['IMC actual',`${imc} kg/m²`],['Fuerza de prensión',`${hg} kg`],['Circunferencia de brazo',`${r1(g.rnd(sexo==='M'?23:21,sexo==='M'?27:25),1)} cm`]],
    dieta:{texto:fx.dieta||'Desayuno: café con 1 pieza de pan. Comida: caldo de pollo con arroz, 2 tortillas. Cena: omite por saciedad. Último alimento a las 16:00 h.',est:`Ingesta estimada ≈ ${fmt(r50(ps*g.rnd(18,23)))} kcal/d.`},
    labs:[{grupo:'Función hepática',items:[lab('Bilirrubina total',bili,'mg/dL',0.2,1.2),lab('Albúmina',alb,'g/dL',3.5,5),lab('INR',inr,'',0.8,1.2,2),lab('AST',ast,'U/L',10,40,0),lab('ALT',alt,'U/L',7,40,0),lab('Amonio',amon,'µmol/L',15,45,0)]},
      {grupo:'Química y electrolitos',items:[lab('Glucosa',g.int(92,148),'mg/dL',70,99,0),lab('Creatinina',r1(g.rnd(0.7,sev?1.6:1.2),1),'mg/dL',0.6,1.3),lab('Sodio',Na,'mmol/L',135,145,0),lab('Potasio',r1(g.rnd(3.4,4.6),1),'mmol/L',3.5,5),lab('Zinc',g.int(46,66),'µg/dL',70,120,0)]},
      {grupo:'Biometría y lípidos',items:[lab('Hemoglobina',r1(g.rnd(9.6,12.2),1),'g/dL',...hbRef(sexo)),lab('Plaquetas',plt,'×10³/µL',150,450,0),lab('Colesterol total',g.int(102,140),'mg/dL',null,200,0),lab('Triglicéridos',g.int(70,120),'mg/dL',null,150,0)]},
      {grupo:'Examen general de orina',items:[qual('Color','Ámbar oscuro','Amarillo claro',true),qual('Bilirrubina','+','Negativo',true),qual('Sodio urinario','<20 mmol/L','—',true)]}],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100),asc,edema:edema==='ausente'?'ausente':'leve',ast,alt,plt,bili,alb,inr},pool,dxFinal:dx};
}

registrar('digest',{nombre:'Dietoterapia Digestiva',
  temas:[{id:'erge',n:'ERGE',min:'basico'},{id:'sii',n:'Intestino irritable',min:'basico'},{id:'masld',n:'Hígado graso (EHMet)',min:'basico'},{id:'cirrosis',n:'Cirrosis hepática',min:'intermedio'}],
  build:(g,o)=>o.tema==='erge'?buildErge(g):o.tema==='sii'?buildSii(g):o.tema==='masld'?buildMasld(g):buildCirrosis(g,o),
  demo:{tema:'cirrosis',fix:{nombre:'Miguel Ángel Salazar Ibarra',ocup:'Mecánico automotriz',sexo:'M',edad:52,talla:1.72,peso:78.5,asc:'moderada',edema:'leve',etiol:'por EHMet + alcohol',
    bili:2.4,alb:2.9,inr:1.6,Na:132,plt:82,ast:86,alt:41,amon:58,hg:22,varices:'várices grandes (grado III)',
    motivo:'Hospitalizado por descompensación ascítica (paracentesis de 4 L hace 3 semanas). Saciedad temprana, calambres nocturnos y pérdida visible de masa en brazos y muslos.'}}});
window.__buildCirrosis=buildCirrosis;
})();
