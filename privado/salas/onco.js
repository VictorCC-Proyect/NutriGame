"use strict";
/* =====================================================================
   Sala: ONCOLOGÍA — pérdida de peso y caquexia, mucositis, realimentación
   ===================================================================== */
(function(){
const BLACK={1:[5,'1 mes'],3:[7.5,'3 meses'],6:[10,'6 meses']}; // Blackburn: pérdida grave si > umbral
const BCLS=['Pérdida no significativa','Pérdida significativa','Pérdida grave'];
const CAQ=['Sin caquexia','Precaquexia','Caquexia','Caquexia refractaria'];
const MUC={1:'Normal en consistencia, evitando irritantes (ácidos, picante, muy caliente)',2:'Blanda / picada fina, templada o fría',3:'Líquida completa hipercalórica (licuados, papillas, suplemento oral)',4:'Nutrición enteral por sonda'};
const TUMOR=['adenocarcinoma gástrico','cáncer de páncreas','cáncer colorrectal','carcinoma de cabeza y cuello','cáncer de pulmón de células no pequeñas','linfoma no Hodgkin','cáncer de mama'];

function buildOnco(g,{tema,dif}){
  const sexo=g.pick(['M','F']), edad=g.int(38,74), talla=r1(sexo==='M'?g.rnd(1.60,1.80):g.rnd(1.50,1.68),2);
  const tumor=tema==='mucositis'?g.pick(['carcinoma de cabeza y cuello','linfoma no Hodgkin','cáncer de mama']):g.pick(TUMOR.filter(t=>t!=='cáncer de mama'));
  const ventana=g.pick([1,3,6]); const [umb,vtxt]=BLACK[ventana];
  const bcat=g.pick(BCLS);
  const pct=r1(bcat===BCLS[2]?g.rnd(umb+0.8,umb+7):bcat===BCLS[1]?g.rnd(umb-0.6,umb):g.rnd(Math.max(0.8,umb-4.5),umb-2),1);
  const pesoHab=r1(g.rnd(sexo==='M'?66:55,sexo==='M'?88:76),1);
  const peso=r1(pesoHab*(1-pct/100),1), pctReal=r1(Clin.pctPerdida(pesoHab,peso),1);
  const imc=r1(Clin.imc(peso,talla),1);
  const fosf=r1(tema==='realim'?g.rnd(2.1,2.6):g.rnd(2.8,4.2),1);
  const SINT={nausea:['Náusea posquimioterapia','Comidas pequeñas, frías o a temperatura ambiente, lejos de olores de cocina','Los alimentos fríos liberan menos compuestos volátiles; el olor estimula la zona gatillo quimiorreceptora y el centro del vómito.'],
    disgeusia:['Sabor metálico (disgeusia)','Cubiertos de plástico, marinar carnes con cítricos o hierbas y preferir pollo, huevo o lácteos','La quimioterapia daña las células receptoras del gusto (recambio rápido) y deja un sabor metálico que los cubiertos de metal y las carnes rojas acentúan.'],
    xerostomia:['Boca seca (xerostomía) por radioterapia','Alimentos húmedos con salsas o caldos y sorbos de agua en cada bocado','La radiación daña las glándulas salivales; sin saliva el bolo no se forma ni se lubrica, y la masticación y la deglución se dificultan.'],
    saciedad:['Saciedad temprana','Fraccionar en 6 tiempos de alta densidad energética y beber líquidos entre comidas, no con ellas','El tumor o la ascitis reducen la capacidad gástrica y las citocinas alteran el vaciamiento; los líquidos con la comida ocupan volumen que debería ser energía.']};
  const sk=g.pick(Object.keys(SINT));
  const pool=[Gen.imcCls(g,{sexo,edad,talla,peso},3)];
  pool.push(MC(g,{id:'sintoma',nivel:'basico',orden:6,etiqueta:'Manejo de síntomas',
    enunciado:`Síntoma principal: ${SINT[sk][0].toLowerCase()}. ¿Qué recomendación das?`,correcta:SINT[sk][1],ideal:SINT[sk][2],
    pista:'Relaciona la recomendación con el mecanismo del síntoma.',
    distractores:Object.keys(SINT).filter(k=>k!==sk).map(k=>({t:SINT[k][1],por:`Es la estrategia para ${SINT[k][0].toLowerCase()}, no para ${SINT[sk][0].toLowerCase()}. ${SINT[sk][2]}`}))}));

  /* 1. % de pérdida de peso */
  pool.push(NUM({id:'pctPerd',nivel:'basico',orden:1,etiqueta:'Pérdida de peso',
    enunciado:`Peso habitual ${pesoHab} kg; peso actual ${peso} kg (${vtxt}). Calcula el porcentaje de pérdida de peso.`,unidad:'%',valor:pctReal,tol:0.2,dec:1,
    pasos:`(${pesoHab} − ${peso}) / ${pesoHab} × 100 = ${pctReal} %.`,
    errores:[{valor:r1((pesoHab-peso)/peso*100,1),tol:0.15,por:'Dividiste entre el peso actual. El porcentaje de pérdida se refiere al peso habitual (el punto de partida); dividir entre el actual infla el porcentaje y sobreestima la gravedad.'},
      {valor:r1(pesoHab-peso,1),tol:0.1,por:'Te quedaste en los kilogramos perdidos. El porcentaje permite comparar entre personas de distinto tamaño: 5 kg no significan lo mismo en alguien de 50 kg que en alguien de 100 kg.'}],
    porGenerico:'(peso habitual − actual) ÷ peso habitual × 100.',pista:'El denominador es el peso habitual.'}));

  /* 2. Gravedad (Blackburn) — depende del tiempo */
  pool.push(MC(g,{id:'blackburn',nivel:'basico',orden:2,etiqueta:'Gravedad de la pérdida',
    enunciado:`Perdió ${pctReal} % de su peso en ${vtxt}. ¿Cómo clasificas la pérdida (Blackburn)?`,correcta:bcat,
    ideal:`Para ${vtxt} el umbral es ${umb} %: alrededor de ese valor es significativa y por encima es grave. ${pctReal} % → ${bcat}. La velocidad importa: perder lo mismo en menos tiempo refleja un catabolismo más intenso (citocinas, factor inductor de proteólisis tumoral) y mayor pérdida de masa magra.`,
    pista:'Blackburn: 1 mes 5 %, 3 meses 7.5 %, 6 meses 10 %.',
    distractores:BCLS.filter(x=>x!==bcat).map(x=>({t:x,por:`Para ${vtxt} el umbral de pérdida grave es >${umb} %; ${pctReal} % corresponde a ${bcat.toLowerCase()}. Si usaste el umbral de otra ventana de tiempo, recuerda que la misma pérdida es más grave cuanto más rápida.`})).concat([{t:'Sin datos suficientes para clasificar',por:'Con peso habitual, peso actual y tiempo transcurrido hay datos suficientes para aplicar la clasificación de Blackburn.'}]).slice(0,3)}));

  /* 3. Caquexia (Fearon 2011) — usa pérdida en 6 meses, IMC y sarcopenia */
  if(tema==='perdida'||tema==='realim'){
    const p6=r1(ventana===6?pctReal:pctReal+g.rnd(0,1.5),1);
    const sarcop=g.chance(.4), refract=g.chance(.2)&&rank(dif)>=1;
    const anorexia=g.chance(.7);
    let caq;
    if(refract)caq=CAQ[3];
    else if(p6>5||(imc<20&&p6>2)||(sarcop&&p6>2))caq=CAQ[2];
    else if(p6>0&&anorexia)caq=CAQ[1];
    else caq=CAQ[0];
    pool.push(MC(g,{id:'caquexia',nivel:'intermedio',orden:3,etiqueta:'Caquexia (Fearon 2011)',
      enunciado:`Pérdida en 6 meses ${p6} %, IMC ${imc}, ${sarcop?'masa muscular baja en tomografía (L3)':'masa muscular normal en tomografía (L3)'}, anorexia: ${anorexia?'sí':'no'}${refract?', enfermedad progresiva sin respuesta al tratamiento, ECOG 3, pronóstico <3 meses':''}. ¿Clasificación?`,correcta:caq,
      ideal:`Fearon 2011: caquexia = pérdida >5 % en 6 meses, o IMC <20 con pérdida >2 %, o sarcopenia con pérdida >2 %. Precaquexia: pérdida ≤5 % con anorexia y cambios metabólicos. Refractaria: cáncer progresivo sin respuesta, desempeño bajo y supervivencia <3 meses. Aquí → ${caq}.`,
      pista:'Tres vías para caquexia: >5 %; IMC <20 + >2 %; sarcopenia + >2 %.',
      distractores:CAQ.filter(x=>x!==caq).map(x=>({t:x,por:`No corresponde. ${caq===CAQ[2]&&p6<=5?`Aunque la pérdida es ${p6} % (≤5), ${imc<20?`el IMC <20`:'la sarcopenia'} con pérdida >2 % ya cumple criterio de caquexia.`:caq===CAQ[3]?'La progresión sin respuesta, el ECOG 3 y el pronóstico <3 meses definen la fase refractaria: el objetivo cambia a confort.':`Con los datos (${p6} %, IMC ${imc}${sarcop?', sarcopenia':''}) la clasificación es ${caq}.`} La caquexia no se revierte sólo con más comida: la inflamación sistémica (IL-6, TNF-α) activa la proteólisis por ubiquitina-proteasoma y la lipólisis aunque la ingesta aumente.`}))}));
  }

  /* 4. Energía y proteína (ESPEN 2021) */
  const OPE=['25–30 kcal/kg y 1.0–1.5 g/kg de proteína','15–20 kcal/kg y 0.8 g/kg de proteína','40–45 kcal/kg y 2.5 g/kg de proteína','25–30 kcal/kg y 0.6 g/kg de proteína'];
  pool.push(MC(g,{id:'eneOnc',fija:true,nivel:'intermedio',orden:4,etiqueta:'Energía y proteína',
    enunciado:'Paciente en tratamiento oncológico activo, sin otra comorbilidad que limite proteína. ¿Requerimientos?',correcta:OPE[0],
    ideal:'ESPEN 2021: 25–30 kcal/kg/d y >1.0 g/kg/d de proteína (hasta 1.5). El tumor y la inflamación aumentan el recambio proteico; dar más proteína busca compensar la proteólisis muscular, aunque la respuesta anabólica está reducida.',
    pista:'ESPEN 2021 para cáncer.',
    distractores:[{t:OPE[1],por:'Insuficiente: con inflamación sistémica el gasto puede estar normal o elevado y el balance nitrogenado es negativo con 0.8 g/kg. Se acelera la sarcopenia, que aumenta la toxicidad de la quimioterapia (los fármacos se dosifican por superficie corporal, pero se distribuyen en la masa magra).'},
      {t:OPE[2],por:'Un aporte tan alto puede causar hiperglucemia, esteatosis y, si hubo ayuno previo, síndrome de realimentación. No hay evidencia de beneficio por encima de 1.5 g/kg.'},
      {t:OPE[3],por:'0.6 g/kg es una dieta hipoproteica de ERC; en cáncer favorece la pérdida de masa magra.'}]}));

  /* 5. Mucositis → consistencia */
  if(tema==='mucositis'){
    const gr=g.int(1,4);
    const DESC={1:'eritema y ardor leve; come sólidos',2:'úlceras dolorosas; puede comer sólidos blandos',3:'úlceras confluentes; sólo tolera líquidos',4:'no tolera la vía oral; riesgo vital'};
    pool.push(MC(g,{id:'mucositis',nivel:'intermedio',orden:5,etiqueta:'Mucositis',
      enunciado:`Mucositis oral grado ${gr} (OMS): ${DESC[gr]}. ¿Qué consistencia o vía indicas?`,correcta:MUC[gr],
      ideal:`Grado ${gr} → ${MUC[gr].toLowerCase()}. La quimio y la radioterapia dañan las células basales del epitelio, que se renuevan rápido; la textura se adapta para no rozar la mucosa ulcerada y mantener la ingesta. Alimentos fríos o templados reducen el dolor; los ácidos y picantes lo aumentan.`,
      pista:'La escala OMS describe qué puede comer el paciente en cada grado.',
      distractores:Object.keys(MUC).filter(k=>+k!==gr).map(k=>({t:MUC[k],por:+k<gr?`Es una textura para grado ${k}. Con grado ${gr} el contacto con alimentos más sólidos lesiona la mucosa ulcerada, provoca dolor y lleva a que el paciente deje de comer.`:`Es más restrictivo de lo necesario (corresponde a grado ${k}). ${+k===4?'Colocar una sonda sin necesidad añade riesgos y quita el placer de comer.':'Las dietas líquidas tienen menor densidad nutrimental y saciedad, y se abandonan pronto.'}`}))}));
    const OPN=['Prácticas de inocuidad: lavado, cocción completa, lácteos pasteurizados','Dieta estricta para neutropénico: sin frutas ni verduras crudas','Sólo alimentos enlatados y ultraprocesados','No se requiere ninguna precaución'];
    pool.push(MC(g,{id:'neutro',fija:true,nivel:'intermedio',orden:6,etiqueta:'Neutropenia',
      enunciado:`Neutrófilos ${g.int(600,950)}/µL tras la quimioterapia. ¿Qué recomendación alimentaria das?`,correcta:OPN[0],
      ideal:'ESPEN y estudios aleatorizados no muestran que la "dieta para neutropénico" reduzca infecciones frente a las prácticas de inocuidad alimentaria. Lo que protege es evitar patógenos (Listeria, Salmonella): lavado, cocción completa, cadena de frío y evitar lácteos sin pasteurizar.',
      pista:'¿Qué ha mostrado la evidencia sobre la dieta para neutropénico?',
      distractores:[{t:OPN[1],por:'Restringe frutas y verduras sin reducir infecciones, baja la ingesta de vitaminas, fibra y antioxidantes y empeora la calidad de vida.'},
        {t:OPN[2],por:'Los ultraprocesados no son más seguros y tienen baja densidad de nutrimentos; desplazan alimentos que el paciente necesita.'},
        {t:OPN[3],por:`Con neutrófilos <1,000/µL la defensa contra bacterias es débil; una salmonelosis o listeriosis puede ser grave. Las medidas de inocuidad sí son necesarias.`}]}));
  }

  /* 6. Realimentación (NICE 2006) */
  if(tema==='realim'){
    const dias=g.int(8,18), muyAlto=imc<14||dias>15;
    const v=Math.round((muyAlto?5:10)*peso);
    pool.push(NUM({id:'realimKcal',nivel:'avanzado',orden:7,etiqueta:'Síndrome de realimentación',
      enunciado:`Ingesta casi nula durante ${dias} días, IMC ${imc}, fósforo ${fosf} mg/dL. Según NICE, ¿con cuántas kcal/d inicias? (peso ${peso} kg)`,unidad:'kcal/d',valor:v,tol:Math.max(10,v*0.03),
      pasos:`Criterios NICE de alto riesgo (ingesta mínima >${muyAlto?'15':'10'} días${imc<16?', IMC <16':''}, fósforo bajo). ${muyAlto?'Riesgo extremo (IMC <14 o ingesta mínima >15 días): 5 kcal/kg':'Alto riesgo: máximo 10 kcal/kg'} × ${peso} kg = ${fmt(v)} kcal/d, con tiamina antes de iniciar y reposición de P, K y Mg; aumentar en 4–7 días.`,
      errores:[{valor:Math.round(25*peso),tol:20,por:'Iniciaste con el requerimiento completo. Tras días de ayuno, la llegada de glucosa dispara insulina, que mete fósforo, potasio y magnesio a la célula y consume fósforo para formar ATP y 2,3-DPG. La hipofosfatemia resultante causa insuficiencia respiratoria, arritmias y falla cardiaca: el síndrome de realimentación.'},
        {valor:Math.round((muyAlto?10:5)*peso),tol:10,por:muyAlto?'Usaste 10 kcal/kg, pero con IMC <14 o más de 15 días sin comer el riesgo es extremo: NICE indica iniciar con 5 kcal/kg.':'Usaste 5 kcal/kg, que es para riesgo extremo (IMC <14 o >15 días sin comer). Aquí corresponde 10 kcal/kg.'}],
      porGenerico:'Identifica el nivel de riesgo NICE y multiplica por el peso actual.',pista:'NICE: alto riesgo ≤10 kcal/kg; riesgo extremo 5 kcal/kg.'}));
    const OPR=['Fósforo','Sodio','Calcio','Cloro'];
    pool.push(MC(g,{id:'realimP',fija:true,nivel:'avanzado',orden:8,etiqueta:'Síndrome de realimentación',
      enunciado:'Al iniciar la alimentación, ¿qué electrolito cae de forma más característica y peligrosa?',correcta:OPR[0],
      ideal:'La insulina activa la captación celular de glucosa y la síntesis de glucógeno y proteínas, que consumen fosfato (ATP, glucosa-6-fosfato, 2,3-DPG). El fósforo sérico cae en horas; también bajan potasio y magnesio. La tiamina, cofactor de la piruvato deshidrogenasa, se agota y puede causar encefalopatía de Wernicke.',
      pista:'¿Qué se necesita para fosforilar la glucosa y sintetizar ATP?',
      distractores:[{t:OPR[1],por:'El sodio no cae: la insulina tiene efecto antinatriurético y favorece retención de sodio y agua, que causa edema y sobrecarga de volumen en la realimentación.'},
        {t:OPR[2],por:'El calcio no es el electrolito característico; la caída típica es de fósforo, potasio y magnesio por desplazamiento intracelular.'},
        {t:OPR[3],por:'El cloro no tiene un papel característico en este síndrome.'}]}));
  }

  /* PES y recordatorio cuantificado */
  const reqO=r50(30*peso), rec=genRecordatorio(g,reqO*g.rnd(0.4,0.62));
  pool.push(PES(g,{ok:bcat===BCLS[0]?{p:'Ingesta oral inadecuada',e:`${SINT[sk][0].toLowerCase()} y efectos del tratamiento oncológico`,s:`ingesta de ${pctAdec(rec.tot.kcal,reqO)} % del requerimiento en el recordatorio`}:{p:'Pérdida de peso no intencionada',e:`${SINT[sk][0].toLowerCase()} y efectos del tratamiento oncológico`,s:`pérdida de ${pctReal} % del peso en ${vtxt} e ingesta de ${pctAdec(rec.tot.kcal,reqO)} % del requerimiento`},
    valida:bcat===BCLS[0]?null:{p:'Ingesta oral inadecuada',e:`${SINT[sk][0].toLowerCase()} que limita el tamaño de las porciones`,s:`recordatorio con ${fmt(rec.tot.kcal)} kcal/d`,porque:`La ingesta baja es real, pero ya produjo una pérdida de ${pctReal} % en ${vtxt}: el problema medible y prioritario es la pérdida de peso, que define el riesgo de caquexia y la respuesta al tratamiento.`},
    alt:pesAlt(g,['excesoE','alcohol','fibra']),ideal:`${bcat===BCLS[0]?'La pérdida de peso todavía no es significativa, pero la ingesta ya es baja: el problema actual es la ingesta.':'El problema medible es la pérdida de peso.'} La etiología es el síntoma que limita la ingesta (${SINT[sk][0].toLowerCase()}), sobre el fondo inflamatorio del tumor. El recordatorio cuantifica el déficit y el peso es el indicador de monitoreo.`}));
  const ecog=g.int(1,2);
  const dx=`${cap(tumor)} · pérdida ${pctReal} % en ${vtxt} (${bcat.toLowerCase()})${tema==='mucositis'?' · mucositis oral':''}`;
  return{sub:tema==='mucositis'?'Mucositis':tema==='realim'?'Realimentación':'Pérdida de peso',severe:tema==='realim',
    paciente:{nombre:nombre(g,sexo),sexo,edad,ocup:g.pick(['Comerciante','Maestra jubilada','Taxista','Contador','Ama de casa','Agricultor']),exp:expNum(g)},
    motivo:`${cap(tumor)} en ${g.pick(['quimioterapia','quimiorradioterapia','tratamiento neoadyuvante'])}. ${tema==='realim'?'Ingresa por intolerancia a la vía oral.':tema==='mucositis'?'Dolor bucal intenso desde el ciclo anterior.':'Hiporexia, saciedad temprana y pérdida de peso.'}`,
    antecedentes:[['Oncológicos',`Diagnóstico hace ${g.int(2,10)} meses; ECOG ${ecog}`],['Síntoma principal',SINT[sk][0]],['Medicamentos','Ondansetrón, omeprazol'+(tema==='mucositis'?', lidocaína viscosa':'')]],
    signos:[['Presión arterial',`${g.int(96,128)}/${g.int(58,80)} mmHg`],['Temperatura',`${r1(g.rnd(36.2,37.4),1)} °C`],['Cavidad oral',tema==='mucositis'?'Úlceras en mucosa yugal y lengua':'Sin lesiones']],
    antropo:[['Peso habitual',`${pesoHab} kg`],['Peso actual',`${peso} kg`],['Tiempo',vtxt],['Talla',`${talla} m`],['Fuerza de prensión',`${g.int(sexo==='M'?18:10,sexo==='M'?32:22)} kg`]],
    recordatorio:rec, plan:{kcal:reqO,p:Math.round(1.2*peso)},
    dieta:{texto:'Registro de 24 horas con medidas caseras (tabla de abajo). '+g.pick(['Refiere que todo le sabe metálico.','Prefiere líquidos fríos.','Deja más de la mitad de cada plato.']),est:''},
    labs:[{grupo:'Química sanguínea',items:[lab('Glucosa',g.int(78,128),'mg/dL',70,99,0),lab('Albúmina',r1(g.rnd(2.6,3.6),1),'g/dL',3.5,5),lab('Prealbúmina',g.int(9,19),'mg/dL',20,40,0),lab('PCR',r1(g.rnd(6,48),1),'mg/L',null,5),lab('Fósforo',fosf,'mg/dL',2.5,4.5),lab('Potasio',r1(g.rnd(3.1,4.4),1),'mmol/L',3.5,5),lab('Magnesio',r1(g.rnd(1.4,2.0),1),'mg/dL',1.7,2.4)]},
      {grupo:'Biometría',items:[lab('Hemoglobina',r1(g.rnd(8.8,12.4),1),'g/dL',...hbRef(sexo)),lab('Leucocitos',r1(g.rnd(2.1,7.5),1),'×10³/µL',4.5,11),lab('Linfocitos totales',g.int(600,1500),'/µL',1500,null,0)]},
      {grupo:'Perfil lipídico',items:[lab('Colesterol total',g.int(110,180),'mg/dL',null,200,0),lab('Triglicéridos',g.int(70,160),'mg/dL',null,150,0)]},
      {grupo:'Examen general de orina',items:[lab('Densidad',r1(g.rnd(1.020,1.032),3),'',1.005,1.030,3),qual('Cetonas',g.pick(['+','Negativo']),'Negativo',true),qual('Proteínas','Negativo','Negativo')]}],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100)},
    pool,dxFinal:dx};
}

registrar('onco',{nombre:'Oncología',
  temas:[{id:'perdida',n:'Pérdida de peso y caquexia',min:'basico'},{id:'mucositis',n:'Mucositis y neutropenia',min:'intermedio'},{id:'realim',n:'Síndrome de realimentación',min:'avanzado'}],
  build:buildOnco});
})();
