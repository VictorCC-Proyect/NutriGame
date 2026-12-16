"use strict";
/* =====================================================================
   fases.js — fases del Proceso de Atención Nutricia que se agregan a
   TODOS los casos después de construirlos:
     · ABCD   (etapa Ev): clasificar datos del expediente en A, B, C o D.
     · Monitoreo (etapa M): elegir qué indicadores revisar en la
       siguiente consulta (selección múltiple con penalización).
     · R24H por grupo (etapa D): convertir el recordatorio a equivalentes
       SMAE grupo por grupo (tolerancia ±0.5).
     · Rangos clínicos del requerimiento para el plan SMAE.
   Requiere: core.js y salas/*.js. Lo usa juego.js (completarCaso).
   ===================================================================== */

/* ---------- 1. Clasificación ABCD ---------- */
const ABCD_N={A:'Antropométrico',B:'Bioquímico',C:'Clínico',D:'Dietético'};
const ABCD_WHY={
  A:'Es una medición del cuerpo (peso, talla, circunferencias, pliegues, composición corporal) o un índice calculado con ellas: es antropométrico.',
  B:'Es un resultado de laboratorio (sangre, orina o heces) o un índice calculado a partir de él: es bioquímico.',
  C:'Proviene de la historia clínica y la exploración física: diagnósticos, fármacos, antecedentes, signos vitales, síntomas o signos físicos.',
  D:'Describe qué, cuánto, cómo o cuándo come y bebe, incluidos suplementos y conductas alimentarias: es dietético.'
};
/* Datos que confunden: explicación específica según el texto */
const ABCD_TRAMPAS=[
  {re:/medicamento|metformina|losart|insulina|omeprazol|telmisart|levotirox|eritropoyetina|sevel|espironol|ondansetr|adalimumab/i,cat:'C',why:'Los fármacos son parte de la historia clínica (C). Aunque algunos interactúan con nutrimentos (metformina con B12, IBP con magnesio), esa interacción se analiza después, en el diagnóstico.'},
  {re:/TFG/,cat:'B',why:'Aunque describe la función del riñón, la TFG es un cálculo que el laboratorio hace a partir de la creatinina sérica: es un dato bioquímico.'},
  {re:/sedimento|orina|EGO|urinari/i,cat:'B',why:'El examen de orina es laboratorio aunque no sea sangre: es bioquímico.'},
  {re:/calprotectina|heces|fecal/i,cat:'B',why:'La calprotectina fecal es un análisis de laboratorio (marcador de inflamación intestinal): es bioquímico aunque la muestra sea de heces.'},
  {re:/diuresis|volumen urinario/i,cat:'C',why:'La diuresis es un volumen medido o referido en la historia clínica, no un análisis químico: es un dato clínico.'},
  {re:/edema/i,cat:'C',why:'El edema altera el peso, pero se detecta en la exploración física (signo de fóvea): es clínico.'},
  {re:/p[ée]rdida de peso|ganancia|cambio de peso|peso habitual/i,cat:'A',why:'El cambio de peso es antropométrico aunque lo refiera el paciente: se expresa como % del peso habitual en un periodo.'},
  {re:/\bsal\b|salero/i,cat:'D',why:'Agregar sal en la mesa es una conducta alimentaria: es dietético, aunque se relacione con la presión arterial.'},
  {re:/suplement|multivitam/i,cat:'D',why:'Los suplementos que consume forman parte de su ingesta: es un dato dietético.'},
  {re:/Bristol|evacuaci/i,cat:'C',why:'La forma y frecuencia de las evacuaciones es un síntoma que se interroga en la historia clínica: es clínico.'},
  {re:/alcohol/i,cat:'D',why:'Los gramos de alcohol al día son ingesta: es un dato dietético (el alcohol aporta 7 kcal/g).'},
  {re:/acantosis/i,cat:'C',why:'La acantosis nigricans es un signo físico de resistencia a la insulina que se ve en la exploración: es clínico.'}
];
const ABCD_EXCLUIR=/fuerza de prensi|tiempo$|talla estimada|socioecon|tamizaje|endoscop|hábitos|sueño|sesión|actividad|lactancia|gasto del ejercicio|conducta|vacunaci|perímetro cefálico|no indicado/i;

function itemABCD(text,cat){
  const t=ABCD_TRAMPAS.find(x=>x.cat===cat&&x.re.test(text));
  return{text,category:cat,why:t?t.why:ABCD_WHY[cat],trampa:!!t};
}
const valLab=it=>it.txt!==undefined?it.txt:`${it.v.toFixed(it.dec)}${it.u?' '+it.u:''}`;
const corta=(t,n=110)=>t.length>n?t.slice(0,n-1).replace(/\s+\S*$/,'')+'…':t;

/** Arma 8–10 datos del expediente para clasificar (≥2 por categoría cuando existen). */
function preguntaABCD(g,c){
  const A=[],B=[],C=[],D=[];
  (c.antropo||[]).forEach(([k,v])=>{if(ABCD_EXCLUIR.test(k)||/calcúlala/.test(v))return;A.push(itemABCD(`${k}: ${v}`,'A'))});
  (c.labs||[]).forEach(gp=>gp.items.forEach(it=>{if(ABCD_EXCLUIR.test(it.n)||ABCD_EXCLUIR.test(String(it.txt||'')))return;
    if(/diuresis|^volumen/i.test(it.n)){C.push(itemABCD(`${/^volumen/i.test(it.n)?'Volumen urinario':it.n}: ${valLab(it)}`,'C'));return}
    const egoG=/EGO|orina/i.test(gp.grupo),nom=egoG&&!/orina|urinari/i.test(it.n)?(it.n==='Densidad'?'Densidad urinaria':/^(Color|Aspecto|Sedimento)$/.test(it.n)?`${it.n} de la orina`:`${it.n} en orina`):it.n;
    const x=itemABCD(`${nom}: ${valLab(it)}`,'B');x.trampa=itemABCD(`${it.n}: ${valLab(it)}`,'B').trampa;x.anormal=!!flagOf(it)||egoG;B.push(x)}));
  (c.antecedentes||[]).forEach(([k,v])=>{
    if(ABCD_EXCLUIR.test(k))return;
    if(/suplement|alcohol/i.test(k)){D.push(itemABCD(`${k}: ${v}`,'D'));return}
    C.push(itemABCD(`${k}: ${corta(v)}`,'C'))});
  (c.signos||[]).forEach(([k,v])=>{if(/kg/.test(v)||/^—/.test(v))return;C.push(itemABCD(`${k}: ${v}`,'C'))});
  if(c.recordatorio)g.sample(c.recordatorio.items,3).forEach(i=>D.push(itemABCD(`${i.tiempo}: ${i.alimento} (${i.cantidad})`,'D')));
  String((c.dieta&&c.dieta.texto)||'').split(/(?<=\.)\s+/).map(x=>x.trim()).filter(x=>x&&!/Registro de 24|tabla de abajo|Etiquetas/.test(x)).forEach(x=>D.push(itemABCD(corta(x),'D')));
  (c.abcdExtra||[]).forEach(x=>({A,B,C,D})[x.category].push(Object.assign({trampa:true},x)));
  const elegir=(arr,n)=>{const tr=arr.filter(x=>x.trampa),an=arr.filter(x=>!x.trampa&&x.anormal),re=arr.filter(x=>!x.trampa&&!x.anormal);
    return[...g.sample(tr,Math.min(1,tr.length)),...g.sample(an,2),...g.sample(re,3)].slice(0,n)};
  let items=[...elegir(A,2),...elegir(B,3),...elegir(C,2),...elegir(D,2)];
  if(c.abcdFijo)items=c.abcdFijo.map(x=>Object.assign({},x));
  items=g.shuffle(items).slice(0,10).map((x,i)=>({...x,id:'d'+i}));
  if(items.length<6)return null;
  return{id:'abcd',tipo:'abcd',etapa:'Ev',nivel:'basico',orden:0,siempre:'inicio',etiqueta:'Evaluación: clasifica el expediente',
    enunciado:'Antes de interpretar, ordena la información. Asigna cada dato a su categoría de la evaluación nutricia: A antropométrico, B bioquímico, C clínico o D dietético.',
    items,pista:'Pregúntate de dónde salió el dato: ¿una medición del cuerpo, un análisis de laboratorio, la historia clínica y la exploración, o lo que come?'};
}
function evalABCD(q,sel){
  const malos=q.items.filter(x=>sel[x.id]!==x.category);
  const score=r1((q.items.length-malos.length)/q.items.length,2);
  return{score,ok:!malos.length,malos};
}

/* ---------- 2. Monitoreo (etapa M) ----------
   Por tema: 5 indicadores correctos + distractores con su explicación. */
const DM={
  tfg:['Recalcular la TFG con Cockcroft-Gault en cada consulta','No es competencia del nutriólogo: la TFG la estima y reporta el laboratorio (CKD-EPI 2021) y la interpreta el médico. Cockcroft-Gault, además, sobreestima la función en obesidad porque usa el peso total. Tu tarea es interpretar el valor reportado y ajustar la dieta.'],
  prealb:['Prealbúmina como indicador principal del estado nutricio','La prealbúmina es un reactante de fase aguda negativo: la IL-6 reduce su síntesis hepática cuando hay inflamación, sin importar la ingesta. En ERC se eleva falsamente porque se elimina por el riñón. Sirve como dato de apoyo, no como indicador principal.'],
  alb2:['Albúmina a las 2 semanas como indicador principal de respuesta','La albúmina tiene vida media de ≈20 días y depende de la inflamación (PCR alta baja su síntesis y aumenta su escape capilar) y del estado de hidratación. A las 2 semanas no refleja la intervención nutricia.'],
  imc:['IMC como único indicador del cambio corporal','El IMC no distingue masa grasa de masa magra: una persona puede perder músculo y mantener el IMC (obesidad sarcopénica). Se complementa con circunferencias, pliegues o BIA y con fuerza.'],
  pesoDia:['Peso diario como indicador de éxito','El peso fluctúa 1–2 kg de un día a otro por agua y glucógeno (cada gramo de glucógeno se almacena con ≈3 g de agua). Se interpreta la tendencia semanal o mensual, no el dato diario.']
};
const MONIT={
  'ncg/dm2':{ok:['HbA1c a los 3 meses','Glucosa capilar en ayuno y 2 h posprandial (registro del paciente)','Peso y circunferencia de cintura','Distribución de hidratos por tiempo de comida en el recordatorio','Albúmina/creatinina urinaria y perfil lipídico cada 6–12 meses'],
    mal:[['Fructosamina semanal en lugar de HbA1c','La fructosamina refleja 2–3 semanas y sólo se prefiere cuando la HbA1c no es confiable (anemia, hemoglobinopatías, embarazo). En DM2 estable la meta se monitorea con HbA1c cada 3 meses.'],['Cetonas en orina todos los días','En DM2 estable sin insulinopenia grave no hay cetosis; medirla a diario no cambia la conducta nutricia.'],DM.alb2]},
  'ncg/hta':{ok:['Presión arterial domiciliaria con técnica estandarizada','Ingesta de sodio (etiquetas, recordatorio o sodio urinario de 24 h)','Peso y circunferencia de cintura','Raciones diarias de frutas, verduras y lácteos descremados (patrón DASH)','Potasio sérico y creatinina si recibe IECA o ARA-II'],
    mal:[['Sodio sérico como indicador de la ingesta de sal','La natremia se regula por la sed y la ADH y se mantiene normal aunque la persona coma mucha sal; la ingesta se estima con sodio urinario de 24 h o con el registro de etiquetas.'],['Medir la presión sólo una vez al año en consulta','Una sola toma en consultorio no permite ver el efecto de la dieta (efecto de bata blanca y variabilidad); se usan tomas domiciliarias repetidas.'],DM.prealb]},
  'ncg/dlp':{ok:['Perfil lipídico en ayuno a las 6–12 semanas del cambio','Peso y circunferencia de cintura','Consumo de grasa saturada, trans y fibra soluble en el recordatorio','Glucosa en ayuno y HbA1c','Actividad física semanal'],
    mal:[['Perfil lipídico cada semana','Las LDL tardan 4–6 semanas en estabilizarse tras un cambio de dieta (recambio de receptores hepáticos de LDL); medir antes no refleja el efecto real.'],['Colesterol total como único indicador','El colesterol total mezcla LDL y HDL: puede bajar a costa del HDL. Las metas se fijan con LDL o colesterol no-HDL.'],DM.prealb]},
  'ncg/obes':{ok:['Peso y % de pérdida (meta 5–10 % en 6 meses)','Circunferencia de cintura','Composición corporal (BIA o pliegues) para vigilar la masa magra','Adherencia e ingesta con recordatorio','Presión arterial, glucosa y lípidos'],
    mal:[DM.pesoDia,['Cetonas urinarias para confirmar adherencia','Una dieta con déficit moderado no produce cetosis; buscar cetonuria empuja a restricciones extremas de hidratos que no son la meta.'],DM.imc]},
  'gine/emb':{ok:['Ganancia de peso por trimestre contra el rango IOM para su IMC pregestacional','Hemoglobina y ferritina en el tercer trimestre','Presión arterial y proteinuria','Adherencia al ácido fólico y hierro indicados por el médico','Calidad de la ingesta: proteína, calcio y hierro en el recordatorio'],
    mal:[['Que ninguna paciente gane más de 5 kg en todo el embarazo','La ganancia recomendada depende del IMC pregestacional (IOM 2009); limitarla en todas causa restricción del crecimiento fetal y cetosis materna.'],['Colesterol y triglicéridos como meta de tratamiento','Los lípidos suben de forma fisiológica en el embarazo (estrógenos y lactógeno placentario) para nutrir al feto; no son meta de intervención salvo hipertrigliceridemia grave.'],['Albúmina como indicador de estado proteico','La albúmina baja de forma normal en el embarazo por hemodilución (el plasma crece ≈45 %); no refleja reservas.']]},
  'gine/lact':{ok:['Peso materno (pérdida gradual de 0.5–1 kg/mes)','Crecimiento del bebé con curvas OMS como indicador de producción','Ingesta de líquidos y sensación de sed','Calcio, yodo y DHA en la dieta','Frecuencia de tomas y pañales mojados del bebé'],
    mal:[['Meta de pérdida mayor a 1 kg por semana','Un déficit energético grande reduce la producción de leche y moviliza contaminantes liposolubles del tejido adiposo; la pérdida debe ser gradual.'],['Volumen extraído con bomba como medida de la producción','La bomba extrae menos que un bebé que succiona bien; el indicador válido es el crecimiento del bebé y sus pañales.'],DM.alb2]},
  'gine/dmg':{ok:['Glucosa capilar en ayuno y 1 h posprandial (metas <95 y <140 mg/dL)','Cetonas en orina en ayuno','Ganancia de peso semanal','Distribución de hidratos en los tiempos de comida','Crecimiento fetal por ultrasonido (macrosomía), junto con el médico'],
    mal:[['HbA1c mensual como guía principal','En el embarazo la hemodilución y el recambio eritrocitario acelerado la hacen poco sensible; el ajuste se hace con glucosa capilar.'],['Repetir la curva de tolerancia cada mes','La curva es una prueba diagnóstica, no de seguimiento; una vez hecho el diagnóstico se monitorea con glucosa capilar.'],DM.prealb]},
  'pedi/escolar':{ok:['IMC para la edad (puntaje Z) cada 3 meses','Talla para la edad, para confirmar que el crecimiento lineal se conserva','Circunferencia de cintura','Consumo de bebidas y productos con azúcar añadido','Tiempo de pantallas y actividad física'],
    mal:[['Meta de pérdida de 1 kg por semana','En el niño que crece se busca mantener o frenar la ganancia de peso mientras aumenta la talla; un déficit agresivo compromete el crecimiento.'],['Clasificar con los cortes de IMC del adulto','En niños el IMC cambia con la edad y el sexo; se interpreta con puntaje Z de la OMS.'],['Perfil lipídico cada mes','Los lípidos no cambian tan rápido; en escolares con factores de riesgo se repiten a los 6–12 meses.']]},
  'pedi/lactante':{ok:['Peso para la longitud y longitud para la edad (OMS) cada mes','Hemoglobina entre los 6 y 12 meses','Introducción de alimentos ricos en hierro y zinc','Alimentación perceptiva: señales de hambre y saciedad','Tolerancia y reacciones a alimentos nuevos'],
    mal:[['Pesarlo todos los días en casa','A esta edad el aumento diario es de pocos gramos y la variación por pañal o toma lo enmascara; se interpreta mes a mes con curvas OMS.'],['Que siempre termine su porción','Obligar a terminar el plato anula la autorregulación del apetito y se asocia a mayor riesgo de exceso de peso.'],DM.alb2]},
  'pedi/desn':{ok:['Peso diario y ganancia en g/kg/d en la fase de rehabilitación','Evolución del edema','Potasio, fósforo y magnesio en los primeros días (riesgo de realimentación)','Peso para la talla (Z) y perímetro braquial','Tolerancia (vómito, diarrea) y prueba del apetito'],
    mal:[['Esperar ganancia de peso desde el primer día en el niño con edema','Al movilizarse el edema el peso baja primero; una caída inicial puede ser buena señal.'],['Talla para la edad cada semana','El crecimiento lineal se recupera en meses; semanalmente no da información útil.'],DM.alb2]},
  'geri/mna':{ok:['Peso mensual y % de pérdida','MNA-SF cada 3 meses','Circunferencia de pantorrilla','Porcentaje del plato que consume','Fuerza de prensión y funcionalidad'],
    mal:[DM.alb2,['IMC con los cortes del adulto joven','En el adulto mayor el riesgo aumenta con IMC <23 (MNA); los cortes de la OMS para adultos lo subestiman.'],['Colesterol bajo como meta','En el adulto mayor el colesterol muy bajo se asocia a desnutrición y mayor mortalidad; no es meta de la intervención.']]},
  'geri/sarcop':{ok:['Fuerza de prensión con dinamómetro','Velocidad de marcha o SPPB','Masa muscular (pantorrilla, BIA o DXA)','Proteína por tiempo de comida (25–30 g) con leucina','Vitamina D 25-OH'],
    mal:[DM.imc,['Creatinina sérica como medida de masa muscular','La creatinina depende también de la función renal, la ingesta de carne y la hidratación; no es una medida válida de músculo en el adulto mayor.'],DM.prealb]},
  'geri/disfagia':{ok:['Signos de aspiración: tos al deglutir, voz húmeda, fiebre o neumonía','Peso y % de pérdida','Hidratación: ingesta de líquidos espesados, mucosas, sodio y BUN','Tolerancia y aceptación de las texturas IDDSI indicadas','Porcentaje consumido de energía y proteína'],
    mal:[['Volumen de líquidos sin espesar que tolera','Si la videofluoroscopia mostró aspiración con líquidos claros, probarlos sin supervisión expone a neumonía; el seguimiento es de las texturas seguras.'],['Saturación de oxígeno como único indicador','La aspiración puede ser silenciosa y no bajar la saturación; se vigilan síntomas, fiebre y estudios.'],DM.alb2]},
  'onco/perdida':{ok:['Peso semanal y % de pérdida','Ingesta como % del requerimiento','Fuerza de prensión y estado funcional (ECOG)','Síntomas de impacto nutricio (saciedad, náusea, disgeusia)','PCR para estimar el componente inflamatorio de la caquexia'],
    mal:[DM.prealb,['IMC como único indicador de riesgo','En cáncer es frecuente la sarcopenia oculta en personas con sobrepeso; el IMC normal no descarta desnutrición.'],DM.pesoDia]},
  'onco/mucositis':{ok:['Grado de mucositis (OMS) y dolor al deglutir','Ingesta y tolerancia de las texturas indicadas','Peso semanal','Neutrófilos absolutos para las medidas de inocuidad alimentaria','Hidratación'],
    mal:[DM.prealb,['Mantener dieta neutropénica estricta indefinidamente','Las guías actuales no muestran beneficio de la dieta neutropénica estricta; lo que protege es la inocuidad alimentaria. Restringir de más reduce la ingesta.'],['Temperatura como indicador de tolerancia a la dieta','La fiebre en neutropenia es una urgencia infecciosa, no un indicador de tolerancia dietética.']]},
  'onco/realim':{ok:['Fósforo, potasio y magnesio diarios las primeras 72 h','Glucosa capilar','Balance hídrico y edema','Frecuencia cardiaca, ritmo y datos de insuficiencia respiratoria','Progresión del aporte en kcal/kg contra la tolerancia'],
    mal:[['Aumento de peso los primeros 3 días como señal de éxito','Una ganancia rápida en los primeros días es retención de sodio y agua por la insulina, un dato de alarma de realimentación, no de recuperación.'],['Electrolitos una vez por semana','La hipofosfatemia de realimentación aparece en las primeras 72 h; medir semanalmente no permite detectarla a tiempo.'],DM.alb2]},
  'nefro/erc':{ok:['TFG reportada y albúmina/creatinina urinaria cada 3–6 meses','Potasio, fósforo y bicarbonato séricos','Peso, edema y fuerza de prensión','Ingesta de proteína (recordatorio o urea urinaria de 24 h)','HbA1c y presión arterial'],
    mal:[DM.tfg,DM.prealb,['Restricción de líquidos con diuresis estricta en G3 sin edema','Sin edema ni hiponatremia la diuresis es conservada; restringir líquidos causa hipovolemia y deterioro de la función renal.']]},
  'nefro/hd':{ok:['Ganancia interdialítica (<4 % del peso seco)','Potasio y fósforo prediálisis','Albúmina y nPCR mensuales','Peso seco y masa muscular (fuerza de prensión)','Calcio y PTH junto con el médico'],
    mal:[DM.tfg,DM.prealb,['Peso posdiálisis aislado sin considerar la ganancia','El peso posdiálisis depende de la ultrafiltración; sin la ganancia interdialítica y el peso seco no informa sobre líquidos ni sobre masa corporal.']]},
  'digest/erge':{ok:['Frecuencia de pirosis y regurgitación','Peso y cintura si hay sobrepeso','Horario de la última comida (≥3 h antes de acostarse)','Desencadenantes individuales en un diario de síntomas','Uso de IBP y su efecto sobre B12 y magnesio a largo plazo'],
    mal:[['pH-metría esofágica cada mes','Es un estudio médico diagnóstico, no de seguimiento nutricio.'],['Eliminar para siempre todos los alimentos "irritantes"','La evidencia sólo respalda retirar los desencadenantes que la persona identifica; las listas generales restringen sin beneficio.'],DM.alb2]},
  'digest/sii':{ok:['Diario de síntomas: dolor, distensión y escala de Bristol','Duración de la fase de eliminación de FODMAP (2–6 semanas)','Reintroducción por grupo y tolerancia a cada uno','Calidad de la dieta, fibra y variedad','Peso'],
    mal:[['Mantener la eliminación de FODMAP indefinidamente','La eliminación prolongada reduce bifidobacterias y la diversidad de la microbiota; la dieta baja en FODMAP es temporal y termina en reintroducción.'],['Pruebas de IgG a alimentos','No tienen validez diagnóstica: la IgG indica exposición, no intolerancia, y llevan a restricciones innecesarias.'],['Calprotectina fecal cada mes','En SII sin datos de alarma la calprotectina se usa una vez para descartar inflamación; repetirla no cambia el manejo.']]},
  'digest/masld':{ok:['Peso (meta de 7–10 % de pérdida)','ALT y AST','Circunferencia de cintura','Glucosa, insulina y HOMA-IR','Consumo de bebidas azucaradas y fructosa'],
    mal:[['FIB-4 cada semana','La fibrosis cambia en meses o años; además el FIB-4 lo reporta hepatología a partir de laboratorios y no se recalcula semanalmente.'],['Ultrasonido hepático cada mes','La esteatosis no cambia de forma visible en un mes y el ultrasonido no la cuantifica bien; se repite según el médico.'],DM.alb2]},
  'digest/cirrosis':{ok:['Peso seco (ajustado por ascitis) y circunferencia de brazo','Fuerza de prensión','Ingesta y cumplimiento de la colación nocturna','Estado mental y evacuaciones (encefalopatía)','Sodio sérico, edema y ascitis'],
    mal:[['Restringir proteína si sube el amonio','El amonio alto se debe a menor depuración hepática y a cortocircuitos; restringir proteína acelera la sarcopenia, que empeora la encefalopatía (el músculo también depura amonio).'],['IMC con el peso actual','La ascitis y el edema elevan el peso: el IMC con peso actual sobrestima el estado nutricio.'],DM.alb2]},
  'car/fuerza':{ok:['Composición corporal (pliegues ISAK o DXA)','Rendimiento: cargas, volumen o 1RM','Proteína por toma (≈0.3 g/kg cada 3–4 h)','Hidratación (densidad urinaria)','Recuperación: sueño y dolor muscular tardío'],
    mal:[DM.imc,['Creatinina alta como signo de daño renal por proteína','En atletas la creatinina sube por mayor masa muscular y por el uso de creatina; no indica daño renal por sí sola.'],DM.pesoDia]},
  'car/resistencia':{ok:['Peso antes y después del entrenamiento (tasa de sudoración)','Hidratos g/kg/d y durante las sesiones largas','Ferritina','Rendimiento y esfuerzo percibido','Disponibilidad energética y síntomas de REDs'],
    mal:[['Beber hasta ganar peso durante la competencia','Ganar peso durante el ejercicio indica sobrehidratación y riesgo de hiponatremia asociada al ejercicio.'],['Cetonas en orina para medir la adaptación','No es un indicador de rendimiento; la cetosis indica disponibilidad baja de hidratos, contraproducente en sesiones intensas.'],DM.imc]},
  'car/equipo':{ok:['Composición corporal por etapa de la temporada','Hidratación: peso pre/post y densidad urinaria','Hidratos alrededor de partidos y entrenamientos','Ferritina y vitamina D','Rendimiento (sprints repetidos) y recuperación'],
    mal:[DM.imc,DM.pesoDia,['Lactato en reposo','El lactato en reposo no refleja el estado nutricio ni la adaptación; se usa en pruebas de esfuerzo específicas.']]},
  'car/estetica':{ok:['Peso promedio semanal y ritmo de pérdida (0.5–1 %/semana)','Pliegues o composición corporal para preservar masa magra','Fuerza en el entrenamiento','Señales de baja disponibilidad: sueño, ánimo, libido','Hidratación'],
    mal:[['Deshidratación y restricción de sodio la semana previa','Provocan hipovolemia, calambres y arritmias, y aplanan el aspecto muscular; no hay beneficio estético demostrado.'],['Pérdida mayor a 1.5 % por semana','Un ritmo tan rápido aumenta la pérdida de masa magra y la caída hormonal.'],DM.imc]},
  'car/reds':{ok:['Disponibilidad energética (kcal/kg MLG)','Regreso del ciclo menstrual','Peso y composición corporal','T3 libre, estradiol y densidad ósea junto con el médico','Conductas restrictivas y relación con la comida'],
    mal:[['Peso como único indicador de recuperación','La recuperación hormonal y ósea depende de la disponibilidad energética, no sólo del peso; puede haber REDs con peso estable.'],['Suplementar calcio sin aumentar la energía','Sin energía suficiente persiste el hipoestrogenismo y la resorción ósea; el calcio solo no corrige la causa.'],['Aumentar el volumen de entrenamiento','Más gasto empeora la disponibilidad energética.']]},
  'digest/crohn':{ok:['Fósforo, potasio y magnesio diarios las primeras 72 h de la progresión','Peso, % de pérdida y circunferencia de pantorrilla','Tolerancia: dolor posprandial, distensión y escala de Bristol','Ferritina y saturación de transferrina interpretadas junto con PCR','Vitamina B12, 25-OH vitamina D y zinc'],
    mal:[DM.alb2,['Prueba de aliento para SIBO antes de iniciar el plan','No es una indicación nutricia ni cambia el abordaje inicial; retrasar la alimentación en una paciente desnutrida es el error mayor.'],DM.prealb]}
};
const MONIT_UCI={'Hemodiálisis':'nefro/hd','Cirrosis':'digest/cirrosis','Realimentación':'onco/realim'};
function preguntaMonitoreo(g,c){
  const k=c.area==='uci'?MONIT_UCI[c.sub]:`${c.area}/${c.tema}`;
  const m=MONIT[k];if(!m)return null;
  const mal=g.sample(m.mal,Math.min(m.mal.length,g.int(2,3)));
  const opciones=g.shuffle([...m.ok.map(t=>({t,ok:true})),...mal.map(([t,por])=>({t,ok:false,por}))]);
  return{id:'monit',tipo:'multi',etapa:'M',nivel:'basico',orden:99,siempre:'fin',etiqueta:'Monitoreo',
    enunciado:'Cierra el proceso: ¿qué indicadores revisarás en la siguiente consulta? Marca todos los que correspondan; los indicadores inútiles restan.',
    opciones,nOk:m.ok.length,pista:'Elige indicadores que cambien con tu intervención, en el plazo correcto y que sean de tu competencia.'};
}
function evalMulti(q,sel){
  const marc=q.opciones.filter((o,i)=>sel[i]);
  const aci=marc.filter(o=>o.ok).length,inut=marc.filter(o=>!o.ok).length;
  const score=r1(Math.max(0,(aci-inut)/q.nOk),2);
  return{score,ok:score>=1,aci,inut,faltan:q.opciones.filter((o,i)=>o.ok&&!sel[i]),malos:marc.filter(o=>!o.ok)};
}

/* ---------- 3. R24H por grupo SMAE ---------- */
function preguntaR24(c){
  const r=c.recordatorio;if(!r)return null;
  const porG={};r.items.forEach(i=>porG[i.grupo]=r1((porG[i.grupo]||0)+i.eq,1));
  return{id:'r24',tipo:'r24',etapa:'D',nivel:'intermedio',orden:3,grupo:'recConv',etiqueta:'Evaluación dietética por grupo',
    enunciado:'Convierte el recordatorio de 24 horas a equivalentes SMAE: anota cuántos equivalentes de cada grupo consumió (deja en blanco los grupos que no aparecen). Tolerancia ±0.5 por grupo.',
    porG,pista:'Revisa cada alimento en la tablet → SMAE; suma los equivalentes del mismo grupo aunque estén en distintos tiempos de comida.'};
}
function evalR24(q,val){
  const grupos=SMAE.map(s=>s.k).filter(k=>(q.porG[k]||0)>0||(+val[k]||0)>0);
  const det=grupos.map(k=>{const v=+val[k]||0,ok=Math.abs(v-(q.porG[k]||0))<=0.5+1e-9;return{k,v,real:q.porG[k]||0,ok}});
  const buenos=det.filter(d=>d.ok).length;
  const score=r1(grupos.length?buenos/grupos.length:0,2);
  return{score,ok:buenos===grupos.length,det};
}

/* ---------- 4. Rangos clínicos del requerimiento (plan SMAE) ----------
   El alumno propone energía y % de macros; el plan sólo se aprueba si el
   requerimiento cae en el rango clínico del caso. Por defecto: ±10 % de la
   energía meta y ±15 % de la proteína meta, expresados por kg de referencia. */
function rangosDe(c){
  const pl=c.planObj;if(!pl)return null;
  const ref=c.rangos&&c.rangos.ref||c.prefill&&(c.prefill.ref||c.prefill.peso)||70;
  if(c.rangos&&c.rangos.kcalKg)return{ref,kcal:c.rangos.kcalKg.map(x=>Math.round(x*ref)),prot:c.rangos.protKg.map(x=>Math.round(x*ref)),nota:c.rangos.nota||''};
  return{ref,kcal:[Math.round(pl.kcal*0.9),Math.round(pl.kcal*1.1)],prot:[Math.round(pl.p*0.85),Math.round(pl.p*1.15)],nota:''};
}

/* ---------- 5. Integración con el caso ---------- */
function completarCaso(c,g){
  const ab=preguntaABCD(g,c);if(ab)c.pool.push(ab);
  const mo=preguntaMonitoreo(g,c);if(mo)c.pool.push(mo);
  if(c.recordatorio&&c.planObj){const r=preguntaR24(c);if(r)c.pool.push(r)}
  return c;
}
