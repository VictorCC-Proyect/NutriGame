"use strict";
/* =====================================================================
   Sala: NEFROLOGÍA — ERC prediálisis y hemodiálisis
   La TFG ya NO aparece en el laboratorio: el jugador la estima.
   ===================================================================== */
(function(){
const GS=['G2','G3a','G3b','G4','G5'];
const GRANGO={G1:'≥90',G2:'60–89',G3a:'45–59',G3b:'30–44',G4:'15–29',G5:'<15'};

function buildRenal(g,{tema,dif,fix}){
  const fx=fix||{}; const V=(k,f)=>fx[k]!==undefined?fx[k]:f();
  const hd=tema==='hd';
  const sexo=V('sexo',()=>g.pick(['M','F'])), edad=V('edad',()=>g.int(40,76));
  const modo=hd?'HD':V('modo',()=>g.pick(['G3','G3','G4','G4','G5']));
  const talla=V('talla',()=>r1(sexo==='M'?g.rnd(1.58,1.80):g.rnd(1.48,1.67),2));
  const peso=V('peso',()=>r1(g.rnd(21.5,34)*talla*talla,1));
  const imc=r1(Clin.imc(peso,talla),1);
  const dm=V('dm',()=>g.chance(0.55));
  const crR={G3:sexo==='M'?[1.6,2.3]:[1.25,1.8],G4:sexo==='M'?[2.7,4.0]:[2.1,3.1],G5:sexo==='M'?[4.8,6.6]:[3.9,5.4],HD:[6.5,10.5]}[modo];
  const cr=V('cr',()=>r1(g.rnd(crR[0],crR[1]),1));
  const egfr=Math.round(Clin.egfr(cr,edad,sexo));
  const G=hd?'G5D':Clin.gStage(egfr);
  const sev=hd||G==='G5'?3:G==='G4'?2:1;
  const uacr=hd?null:V('uacr',()=>g.int(sev===1?60:350,sev===1?1100:2200));
  const A=hd?'':Clin.aStage(uacr);
  const diuresis=hd?g.int(2,7)*100:null;
  const K=V('K',()=>r1(g.chance(sev===1?0.3:0.6)?g.rnd(5.3,6.0):g.rnd(4.1,4.9),1));
  const P=V('P',()=>r1(sev===1?g.rnd(3.3,4.6):sev===2?g.rnd(4.4,5.6):g.rnd(5.5,7.1),1));
  const HCO3=V('HCO3',()=>Math.round(sev===1?g.rnd(20,26):sev===2?g.rnd(16,23):g.rnd(15,21)));
  const Hb=V('Hb',()=>r1(sev===1?g.rnd(11.4,13.4):sev===2?g.rnd(9.8,11.6):g.rnd(8.9,10.8),1));
  const alb=V('alb',()=>r1(hd?g.rnd(3.1,3.7):g.rnd(3.4,4.1),1));
  const glu=V('glu',()=>Math.round(dm?g.rnd(132,214):g.rnd(82,98)));
  const a1c=V('a1c',()=>r1(dm?g.rnd(6.9,8.9):g.rnd(5.1,5.6),1));
  const bun=V('bun',()=>Math.round(hd?g.rnd(58,92):sev===1?g.rnd(24,42):sev===2?g.rnd(40,76):g.rnd(70,105)));
  const pth=V('pth',()=>Math.round(sev===1?g.rnd(70,140):sev===2?g.rnd(140,330):g.rnd(310,680)));
  const ldl=V('ldl',()=>Math.round(g.rnd(88,165))), hdl=V('hdl',()=>Math.round(sexo==='M'?g.rnd(31,44):g.rnd(36,52))), tg=V('tg',()=>Math.round(g.rnd(150,330)));
  const ct=Math.round(ldl+hdl+tg/5);
  const ta=V('ta',()=>`${g.int(138,162)}/${g.int(84,98)} mmHg`);
  const ibw=Clin.hamwi(sexo,talla*100), useAdj=imc>=30;
  const ref=r1(useAdj?Clin.adjusted(ibw,peso):peso,1);
  const f={sexo,edad,talla,peso,pesoLbl:hd?'peso seco':'peso actual'};
  const pool=[Gen.imcCls(g,f,1)];
  if(useAdj)pool.push(Gen.pesoAj(f,4));

  /* 1. Estadio de ERC: el laboratorio reporta la TFG (CKD-EPI 2021); el nutriólogo la interpreta */
  if(!hd){
    pool.push(clasif(g,{id:'gStage',nivel:'basico',orden:2,etiqueta:'Estadio de ERC',
      enunciado:`El laboratorio reporta TFG de ${egfr} mL/min/1.73 m² y albúmina/creatinina urinaria de ${uacr} mg/g. ¿En qué estadio KDIGO de TFG está?`,lista:GS,correcta:G,
      ideal:`TFG ${egfr} → ${G} (${GRANGO[G]}). El estadio define la carga proteica: con menos nefronas funcionales, cada una hiperfiltra, y la proteína de la dieta aumenta esa hiperfiltración.`,
      porCat:o=>`${o} corresponde a TFG ${GRANGO[o]}; con ${egfr} mL/min/1.73 m² el estadio es ${G}. Ubicar mal el estadio cambia la meta de proteína: la restricción se indica desde G3 en adelante.`,
      pista:'G2 60–89 · G3a 45–59 · G3b 30–44 · G4 15–29 · G5 <15.'}));
  }

  /* 2. Proteína: MC con rangos homogéneos — correcta depende de DM y diálisis */
  const PR=['0.55–0.6 g/kg/d','0.6–0.8 g/kg/d','1.0–1.2 g/kg/d','1.3–1.5 g/kg/d'];
  const corrP=hd?PR[2]:dm?PR[1]:PR[0];
  const porP={
    [PR[0]]:hd?'En hemodiálisis se pierden 6–12 g de aminoácidos por sesión y la inflamación aumenta el catabolismo; con una dieta hipoproteica aparece desgaste proteico-energético.':'Es la meta de KDOQI 2020 en ERC G3–G5 sin diabetes. Este paciente tiene diabetes: en él KDOQI sugiere 0.6–0.8 g/kg, porque restricciones más estrictas aumentan el riesgo de hipoglucemia y desgaste (la proteína contribuye a la saciedad y amortigua la glucemia posprandial).',
    [PR[1]]:hd?'0.6–0.8 g/kg es una meta prediálisis en diabetes. En HD no basta para compensar las pérdidas al dializado.':'0.6–0.8 g/kg es la meta en personas con diabetes. Sin diabetes, KDOQI 2020 sugiere 0.55–0.6 g/kg para reducir más la carga nitrogenada y la hiperfiltración.',
    [PR[2]]:'1.0–1.2 g/kg es la meta en diálisis. Sin terapia sustitutiva, el exceso de nitrógeno se convierte en urea y en toxinas urémicas de origen proteico (indoxil sulfato, p-cresil sulfato) y aumenta la hiperfiltración.',
    [PR[3]]:'Una carga proteica alta aumenta la reabsorción proximal de sodio acoplada a aminoácidos; llega menos NaCl a la mácula densa y la retroalimentación túbulo-glomerular dilata la arteriola aferente: sube la presión intraglomerular y se acelera la pérdida de nefronas. Además genera más ácido y fósforo.'
  };
  pool.push(MC(g,{id:'prot',grupo:'prot',nivel:'intermedio',orden:3,etiqueta:'Proteína',
    enunciado:`${hd?'Hemodiálisis 3 veces por semana.':'Sin diálisis.'} Revisa antecedentes y laboratorio. ¿Qué meta de proteína corresponde?`,correcta:corrP,ideal:`KDOQI 2020: ${hd?'en hemodiálisis 1.0–1.2 g/kg/d':dm?'ERC G3–G5 con diabetes 0.6–0.8 g/kg/d':'ERC G3–G5 sin diabetes 0.55–0.6 g/kg/d (o 0.28–0.43 con cetoanálogos)'}, con 25–35 kcal/kg para que la proteína no se oxide como energía.`,
    pista:'Dos datos deciden: ¿se dializa? ¿tiene diabetes?',
    distractores:PR.filter(x=>x!==corrP).map(x=>({t:x,por:porP[x]}))}));

  /* 3. Proteína en gramos (cálculo) */
  const pHi=hd?1.2:dm?0.8:0.6, vP=Math.round(pHi*ref);
  pool.push(NUM({id:'protG',grupo:'prot',nivel:'intermedio',orden:3,etiqueta:'Proteína',
    enunciado:`Calcula el límite superior de proteína en g/d según su condición (${hd?'hemodiálisis':dm?'ERC con diabetes':'ERC sin diabetes'}). Peso ${peso} kg${useAdj?' (IMC ≥30: usa peso ajustado)':''}.`,unidad:'g/d',valor:vP,tol:2,
    pasos:`Límite superior ${pHi} g/kg × ${ref} kg (${useAdj?'peso ajustado':hd?'peso seco':'peso actual'}) = ${vP} g/d.`,
    errores:[...(useAdj?[{valor:Math.round(pHi*peso),tol:2,por:'Usaste el peso actual con IMC ≥30. El exceso de peso es sobre todo tejido adiposo, con poco recambio proteico; calcular sobre el peso total eleva la carga nitrogenada en un riñón que no la puede manejar.'}]:[]),
      ...(!hd?[{valor:Math.round(1.2*ref),tol:2,por:'Usaste 1.2 g/kg, la meta de hemodiálisis. Sin diálisis no hay pérdidas al dializado y el exceso de nitrógeno se acumula como urea y toxinas urémicas.'}]:[{valor:Math.round(0.8*ref),tol:2,por:'Usaste 0.8 g/kg (prediálisis). En HD se pierden aminoácidos en cada sesión y hay catabolismo inflamatorio; se requieren 1.0–1.2 g/kg.'}])],
    porGenerico:'Elige la meta de g/kg correcta y multiplícala por el peso de referencia.',pista:'¿Diálisis? ¿Diabetes? ¿IMC ≥30?'}));

  /* 4. Potasio: frutas y verduras (la correcta depende del K) */
  const OK=['Restringir las altas en potasio y usar remojo y doble cocción','Mantenerlas sin restricción de potasio','Aumentarlas hasta 4.7 g/d de potasio (DASH)','Eliminar todas las frutas y verduras'];
  const altoK=K>5.0, corrK=altoK?OK[0]:OK[1];
  pool.push(MC(g,{id:'potasio',nivel:'basico',orden:4,etiqueta:'Potasio',
    enunciado:`Potasio sérico ${K} mmol/L. ¿Qué indicas sobre frutas y verduras?`,correcta:corrK,
    ideal:altoK?`Con K ${K} (>5.0) se limitan las fuentes concentradas y se usan técnicas de lixiviación (picar, remojar y cocer en dos aguas reduce 30–50 % del K). La ERC reduce la secreción distal de potasio y los IECA/ARA-II bloquean la aldosterona que la estimula.`:`Con K ${K} no hay motivo para restringir. Frutas y verduras aportan carga alcalina que corrige la acidosis y fibra que favorece bacterias sacarolíticas en lugar de proteolíticas (menos toxinas urémicas).`,
    pista:'Normal: 3.5–5.0 mmol/L.',
    distractores:OK.filter(x=>x!==corrK).map(x=>({t:x,por:{
      [OK[0]]:`El K es ${K}, normal. Restringir sin necesidad quita fibra y álcali: empeora la acidosis y el estreñimiento, y este último reduce la excreción colónica de potasio, que en ERC compensa parte de la renal.`,
      [OK[1]]:`El K es ${K} (>5.0). Con hiperpotasemia el potencial de reposo de la membrana se acerca al umbral, se inactivan canales de sodio y hay riesgo de bradiarritmias y paro; se deben limitar las fuentes altas.`,
      [OK[2]]:`DASH (4.7 g de K) no está validado en ERC avanzada. ${altoK?`Con K ${K} puede llevarlo a >6 mmol/L.`:'Aun con K normal, triplicar el aporte en un riñón con TFG baja puede causar hiperpotasemia, sobre todo con IECA/ARA-II.'}`,
      [OK[3]]:'Eliminar todas pierde fibra, vitaminas y carga alcalina; aun con hiperpotasemia se eligen las de menor contenido y se aplican técnicas de cocción.'
    }[x]}))}));

  /* 5. Líquidos (prediálisis vs HD) */
  const OL=['Sin restricción: guiados por la sed','Diuresis residual + 500–750 mL/d','500 mL/d fijos','3 L/d forzados'];
  const corrL=hd?OL[1]:OL[0];
  pool.push(MC(g,{id:'liquidos',nivel:'intermedio',orden:5,etiqueta:'Líquidos',
    enunciado:`${hd?`Hemodiálisis; diuresis residual ${diuresis} mL/d.`:`Sin diálisis; diuresis conservada.`} ¿Qué indicación de líquidos das?`,correcta:corrL,
    ideal:hd?`En HD el líquido que no se orina se acumula hasta la siguiente sesión. Diuresis + 500–750 mL mantiene la ganancia interdialítica <4–4.5 % del peso seco, lo que evita hipertensión, edema pulmonar y ultrafiltraciones agresivas que provocan hipotensión.`:'Con diuresis conservada no hay indicación de restringir; la sed regula el balance. Restringir arriesga depleción de volumen y lesión renal aguda sobre la crónica.',
    pista:'¿Orina lo suficiente? ¿Se dializa?',
    distractores:OL.filter(x=>x!==corrL).map(x=>({t:x,por:{
      [OL[0]]:`En hemodiálisis con diuresis de ${diuresis} mL, beber "a sed" acumula volumen entre sesiones: ganancias >4.5 % se asocian a hipertrofia ventricular y mayor mortalidad.`,
      [OL[1]]:'Esta fórmula es para pacientes en hemodiálisis. Con diuresis conservada y sin diálisis no se restringe.',
      [OL[2]]:hd?`Fijar 500 mL ignora la diuresis residual (${diuresis} mL); es innecesariamente restrictivo y afecta la calidad de vida y la ingesta.`:'Restringir a 500 mL con diuresis conservada causa depleción de volumen: baja la perfusión renal y puede sumarse una lesión renal aguda.',
      [OL[3]]:'Forzar líquidos no "lava" el riñón. Con TFG baja disminuye la capacidad de excretar agua libre: hay riesgo de hiponatremia dilucional y sobrecarga en un paciente hipertenso.'
    }[x]}))}));

  /* 6. Acidosis (sólo si HCO3 bajo) */
  if(HCO3<22){
    const OA=['Aumentar frutas y verduras o dar bicarbonato por indicación médica','Aumentar proteína animal para compensar','Restringir frutas y verduras','No requiere intervención'];
    pool.push(MC(g,{id:'acidosis',fija:true,nivel:'avanzado',orden:6,etiqueta:'Equilibrio ácido-base',
      enunciado:`Bicarbonato sérico ${HCO3} mmol/L. ¿Qué indicas?`,correcta:OA[0],
      ideal:'La acidosis metabólica activa la vía ubiquitina-proteasoma y la oxidación de aminoácidos de cadena ramificada (pérdida muscular), libera calcio del hueso y acelera la progresión renal. Frutas y verduras aportan aniones orgánicos (citrato, malato) que se metabolizan a bicarbonato.',
      pista:'¿Qué alimentos generan álcali y cuáles generan ácido?',
      distractores:[{t:OA[1],por:'La proteína animal aporta aminoácidos azufrados (metionina, cisteína) cuyo metabolismo produce ácido sulfúrico: empeora la acidosis.'},
        {t:OA[2],por:`Quitar frutas y verduras quita la principal fuente de carga alcalina. Sólo se limitan las altas en potasio si el K está alto (aquí ${K}).`},
        {t:OA[3],por:`Con HCO₃⁻ ${HCO3} (<22) KDIGO recomienda corregir: la acidez sostenida degrada músculo y hueso.`}]}));
  }

  /* 7. Ganancia interdialítica (HD) */
  if(hd){
    const gan=r1(g.rnd(1.6,4.4),1), pre=r1(peso+gan,1), pct=r1(gan/peso*100,1);
    pool.push(NUM({id:'gid',nivel:'avanzado',orden:7,etiqueta:'Ganancia interdialítica',
      enunciado:`Peso seco ${peso} kg; llega a la sesión con ${pre} kg. Calcula la ganancia interdialítica en % del peso seco.`,unidad:'%',valor:pct,tol:0.15,dec:1,
      pasos:`(${pre} − ${peso}) / ${peso} × 100 = ${pct} % (meta <4–4.5 %).`,
      errores:[{valor:r1(gan/pre*100,1),tol:0.1,por:'Dividiste entre el peso prediálisis. La ganancia se expresa sobre el peso seco, que es el peso sin exceso de líquido; dividir entre el peso con líquido subestima la sobrecarga.'}],
      porGenerico:'(peso prediálisis − peso seco) ÷ peso seco × 100.',pista:'Denominador: peso seco.'}));
  }

  /* Recordatorio cuantificado coherente con el problema dietético del caso */
  const pHiP=hd?1.2:dm?0.8:0.6, kcalReq=r50(30*ref);
  let rec=null;
  if(!fx.dieta)for(let k=0;k<15;k++){rec=genRecordatorio(g,hd?kcalReq*g.rnd(0.6,0.8):kcalReq*g.rnd(1.0,1.3));const pk=rec.tot.p/ref;if(hd?pk<0.95:pk>pHiP+0.25)break}
  const protHab=rec?r1(rec.tot.p/ref,1):(hd?0.8:1.3);
  pool.push(PES(g,{ok:hd?{p:'Ingesta inadecuada de proteína',e:'hiporexia y pérdida de aminoácidos en cada sesión de hemodiálisis',s:`ingesta ≈ ${protHab} g/kg/d y albúmina de ${alb} g/dL`}
      :{p:'Ingesta excesiva de proteína',e:'consumo habitual de carnes, embutidos y lácteos sin ajuste a la función renal',s:`ingesta ≈ ${protHab} g/kg/d con TFG de ${egfr} mL/min/1.73 m²`},
    alt:pesAlt(g,hd?['deglucion','excesoE','alcohol','fibra']:['perdida','liquidos','deglucion','alcohol']),
    ideal:hd?`En hemodiálisis el problema es el déficit: ${protHab} g/kg/d está por debajo de 1.0–1.2, y la albúmina baja lo confirma. La etiología combina hiporexia urémica y pérdidas dialíticas.`:`El recordatorio da ≈ ${protHab} g/kg/d, por arriba de la meta (${pHiP} g/kg/d) para TFG ${egfr}. Ese exceso aumenta la hiperfiltración y la generación de urea; es el problema dietético que la intervención corrige.`}));

  const alt=[];
  if(K>5.0)alt.push(`hiperpotasemia`);if(P>4.5)alt.push(`hiperfosfatemia`);if(HCO3<22)alt.push(`acidosis metabólica`);if(Hb<hbRef(sexo)[0])alt.push(`anemia`);
  const dx=`ERC ${G}${A?' '+A:''}${dm?' (enfermedad renal diabética)':''}${alt.length?' con '+joinEs(alt):''}`;
  return{
    sub:hd?'Hemodiálisis':'ERC prediálisis',severe:sev===3,
    paciente:{nombre:fx.nombre||nombre(g,sexo),sexo,edad,ocup:fx.ocup||g.pick(['Comerciante','Chofer de transporte público','Ama de casa','Profesor jubilado','Contador','Obrero','Costurera']),exp:expNum(g)},
    motivo:fx.motivo||(hd?'Interconsulta de la unidad de hemodiálisis (3 sesiones/semana por fístula). Hiporexia, prurito, calambres al final de la sesión.':`Referido por nefrología para manejo nutricio prediálisis. Edema maleolar vespertino, astenia, nicturia${sev>=2?' y náusea matutina':''}.`),
    antecedentes:fx.antecedentes||[
      ['Patológicos',`${dm?`DM2 de ${g.int(8,22)} años. `:'Sin diabetes. '}HTA de ${g.int(5,18)} años.${hd?' Hemodiálisis desde hace '+g.int(4,30)+' meses.':''}`],
      ['Medicamentos',hd?'Eritropoyetina, sevelámero con alimentos, calcitriol':`Losartán 50 mg c/12 h${dm?', dapagliflozina 10 mg/d, insulina glargina':''}`],
      ['Heredofamiliares',g.pick(['Madre con DM2 y ERC en diálisis','Padre finado por IAM','Ambos padres con HTA'])]],
    signos:[['Presión arterial',ta],['Edema',hd?'Ganancias interdialíticas frecuentes de 3–4 kg':g.pick(['+ maleolar bilateral','++ pretibial'])]],
    antropo:[['Peso',`${peso} kg${hd?' (peso seco)':''}`],['Talla',`${talla} m`],['Circunferencia de cintura',`${Math.round(g.rnd(sexo==='M'?96:88,sexo==='M'?114:106))} cm`],['Fuerza de prensión',`${Math.round(sexo==='M'?g.rnd(24,34):g.rnd(14,21))} kg`]],
    recordatorio:rec, plan:{kcal:kcalReq,p:Math.round(pHiP*ref)},
    dieta:rec?{texto:'Registro de 24 horas con medidas caseras (tabla de abajo).',est:''}:{texto:fx.dieta||g.pick(['Desayuno: 2 tamales + atole con leche. Comida: caldo de res con verduras, arroz, 5 tortillas, refresco 600 mL. Cena: pan dulce y café con leche. Embutidos 4 veces/semana.','Desayuno: huevos con jamón, frijoles, jugo de naranja 350 mL. Comida: milanesa, sopa instantánea, agua de jamaica. Cena: quesadillas y leche.','Desayuno: chilaquiles con pollo y crema. Comida: pollo rostizado, papas, 6 tortillas, plátano. Cena: cereal con leche y queso panela.']),
      est:`Ingesta estimada ≈ ${fmt(r50(peso*g.rnd(27,33)))} kcal; proteína ≈ ${protHab} g/kg/d.`},
    labs:[
      {grupo:'Química sanguínea',items:[lab('Glucosa',glu,'mg/dL',70,99,0),lab('HbA1c',a1c,'%',4,5.6),lab('BUN',bun,'mg/dL',7,20,0),lab('Creatinina',cr,'mg/dL',sexo==='M'?0.7:0.6,sexo==='M'?1.3:1.1),lab('Albúmina',alb,'g/dL',3.5,5)]},
      {grupo:'Electrolitos y mineral óseo',items:[lab('Sodio',g.int(134,142),'mmol/L',135,145,0),lab('Potasio',K,'mmol/L',3.5,5.0),lab('Bicarbonato',HCO3,'mmol/L',22,29,0),lab('Calcio',r1(g.rnd(8.3,9.3),1),'mg/dL',8.6,10.2),lab('Fósforo',P,'mg/dL',2.5,4.5),lab('PTH intacta',pth,'pg/mL',15,65,0)]},
      {grupo:'Función renal',items:hd?[lab('Diuresis residual',diuresis,'mL/24 h',800,null,0)]:[lab('TFG estimada (CKD-EPI 2021, reportada por laboratorio)',egfr,'mL/min/1.73 m²',90,null,0),lab('Albúmina/creatinina urinaria',uacr,'mg/g',null,30,0)]},
      {grupo:'Biometría y perfil lipídico',items:[lab('Hemoglobina',Hb,'g/dL',...hbRef(sexo)),lab('Colesterol total',ct,'mg/dL',null,200,0),lab('LDL',ldl,'mg/dL',null,100,0),lab('HDL',hdl,'mg/dL',sexo==='M'?40:50,null,0),lab('Triglicéridos',tg,'mg/dL',null,150,0)]},
      {grupo:'Examen general de orina',items:hd?[qual('Volumen','Oliguria','—',true),qual('Proteínas','++','Negativo',true)]:[qual('Densidad','1.010 (isostenuria)','1.005–1.030',true),qual('Proteínas',sev>=2?'+++':'++','Negativo',true),qual('Glucosa',dm&&glu>180?'+':'Negativo','Negativo',dm&&glu>180),qual('Sedimento','Cilindros granulosos escasos','Sin cilindros',true)]}
    ],
    prefill:{sexo,edad,peso,talla:Math.round(talla*100),cr,ref},
    pool,dxFinal:dx};
}

registrar('nefro',{nombre:'Nefrología',
  temas:[{id:'erc',n:'ERC prediálisis',min:'basico'},{id:'hd',n:'Hemodiálisis',min:'avanzado'}],
  build:buildRenal,
  demo:{tema:'erc',fix:{nombre:'José Luis Ramírez Ortega',ocup:'Chofer de transporte público',sexo:'M',edad:58,talla:1.70,peso:84,dm:true,modo:'G4',
    cr:3.1,uacr:980,K:5.6,P:5.1,HCO3:18,Hb:10.2,alb:3.6,glu:168,a1c:7.9,bun:62,pth:214,ldl:128,hdl:36,tg:246,ta:'152/94 mmHg',
    motivo:'Referido por nefrología para manejo nutricio prediálisis. Edema maleolar vespertino, astenia, náusea matutina y nicturia. Jornadas de 12 h al volante.',
    dieta:'Desayuno: 2 tamales verdes + atole de arroz con leche. Comida (en ruta): 4 tacos de suadero con consomé, refresco de cola 600 mL. Cena: 2 conchas + café con leche entera; jugo de naranja diario. Sopa instantánea 3 veces/semana.'}}});
})();
