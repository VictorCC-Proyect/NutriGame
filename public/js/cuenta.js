"use strict";
/* =====================================================================
   cuenta.js — sesión con Google, códigos de acceso, progreso en la nube,
   grupo del profesor y panel de administración.
   El acceso lo decide SIEMPRE el servidor (/api); aquí sólo se muestra.
   Requiere: auth.js (window.Auth), juego.js, partida.js
   ===================================================================== */
const Cuenta=(()=>{
  const COMPRAR='https://www.instagram.com/nutrifit.conciencia/';
  const CODK='gn-codigo';
  /* Precios en pesos. El de lanzamiento termina solo: 31 de enero de 2027, 23:59 (hora del centro de México) */
  const FIN_LANZ=Date.parse('2027-02-01T00:00:00-06:00'),PRECIOS={estudiante:{4:[99,149],12:[199,299]},profesor:{4:[699,999],12:[1799,2499]}};
  const lanz=()=>Date.now()<FIN_LANZ,precio=(t,m)=>PRECIOS[t][m][lanz()?0:1],pesos=n=>'$'+n.toLocaleString('es-MX');
  const tarifa=t=>`<div class="tarifa">${[4,12].map(m=>`<div><b>${pesos(precio(t,m))}</b><span>${m} meses</span>${lanz()?`<em>Desde el 1 de febrero: ${pesos(PRECIOS[t][m][1])}</em>`:''}</div>`).join('')}</div>`;
  let yo=null,lista=false,google=true,cargando=true,grupo=null,codigos=null,salasV=null,ultimo=null;
  const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fechaL=t=>new Date(t).toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'});
  const acc=()=>yo&&yo.acceso;
  const todo=()=>!!(acc()&&acc().todo&&lista);
  const esProfe=()=>!!(acc()&&acc().profesor&&acc().profesor.activo);
  const grupos=()=>(acc()?acc().grupos:[]).filter(g=>g.activo);

  async function api(ruta,body,otra){
    let r;
    try{r=await fetch('/api/'+ruta,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})}
    catch(e){throw Object.assign(new Error('Sin conexión a internet'),{red:true})}
    if(r.status===401&&!otra&&yo&&window.Auth){await Auth.refrescar();return api(ruta,body,true)}
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw Object.assign(new Error(j.error||'No se pudo conectar. Intenta de nuevo.'),{status:r.status,red:r.status>=500});
    return j;
  }
  /* Las salas de paga se descargan del servidor sólo con acceso vigente */
  async function cargarSalas(){
    if(lista||!acc()||!acc().salas)return;
    const r=await fetch('/api/salas',{cache:'no-store'});if(!r.ok)return;
    const s=document.createElement('script');s.textContent=await r.text();document.head.appendChild(s);lista=!!SALAS.car;
  }

  /* ---------- progreso en la nube: a lo más un envío cada 20 s ---------- */
  let sucio=false,tP=null;
  async function subir(){clearTimeout(tP);tP=null;if(!yo||!sucio)return;sucio=false;
    try{await api('progreso',{s:state});if(state.cfg.ranking)await api('ranking',{on:true,xp:state.xp,casos:state.casos,prec:state.respondidas?Math.round(state.aciertos/state.respondidas*100):0,nivel:levelOf(state.xp)})}catch(e){sucio=true}}
  function progreso(){if(!yo)return;sucio=true;if(!tP)tP=setTimeout(subir,20000)}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)subir()});

  async function iniciar(){
    const q=new URLSearchParams(location.search).get('codigo');
    if(q){try{localStorage.setItem(CODK,q.slice(0,16))}catch(e){}history.replaceState(null,'',location.pathname+location.hash)}
    let err=null;
    if(window.Auth){const r=await Auth.iniciar();err=r.error;if(r.usuario)await entrarSesion();else Auth.disponible().then(v=>{google=v;render()})}
    cargando=false;pintar();
    if(err){toast('No se pudo entrar con Google. Intenta otra vez.');abrir()}
    else if(pend()&&!(yo&&acc().todo))abrir();
    return yo;
  }
  const pend=()=>{try{return localStorage.getItem(CODK)||''}catch(e){return''}};
  async function entrarSesion(){
    try{const j=await api('yo');if(!j.sesion){yo=null;return}yo=j;await cargarSalas();
      usarProgresoDe(yo.uid);
      const r=await api('progreso');
      if(r.s&&(r.s.ts||0)>(state.ts||0)){aplicar(r.s);guardarLocal()}else if((state.ts||0)>((r.s&&r.s.ts)||0))progreso();
    }catch(e){toast(e.message)}
  }
  async function refrescar(){const j=await api('yo');yo=j.sesion?j:null;await cargarSalas();pintar()}
  function pintar(){hud();onZone(lastZone);render();
    const b=$('#btnCta');b.textContent=yo?'Mi cuenta':'Entrar';b.classList.toggle('primary',!yo);
    $('#nubeTxt').textContent=yo?'Progreso guardado en tu cuenta':'Progreso guardado sólo en este navegador · entra con Google para no perderlo';
    Partida.barra()}

  /* ---------- pantalla ---------- */
  const navInterno=()=>/Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Line\//i.test(navigator.userAgent);
  function abrir(){$('#cta').hidden=false;render();syncPause();if(esProfe())verGrupo();if(acc()&&acc().admin)verCodigos()}
  function cerrar(){$('#cta').hidden=true;syncPause();onZone(lastZone)}
  async function verGrupo(){try{grupo=await api('grupo');render()}catch(e){}}
  async function verCodigos(){try{const r=await api('admin');codigos=r.codigos;salasV=r.salas;render()}catch(e){}}
  const formCodigo=t=>`<section class="card"><h3 class="sec">${t}</h3><label class="field"><span>Código de estudiante o el que te dio tu profesor</span><input id="cCod" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="EST-XXXXXX o PRO-XXXXXX" value="${esc(pend())}" style="text-transform:uppercase;letter-spacing:.1em"></label><button class="btn primary" id="cAct" style="margin-top:10px">Activar código</button></section>`;
  const planes=()=>`<section><h3 class="sec">Planes</h3>${lanz()?'<p class="okbox" style="margin:0 0 8px"><b>Precio de lanzamiento</b> hasta el 31 de enero de 2027.</p>':''}<div class="planes">
      <div class="plan1"><b>Gratis</b><span>Nutrición Clínica General: diabetes, hipertensión, dislipidemias y obesidad. Sin cuenta.</span></div>
      <div class="plan1"><b>Estudiante</b><span>Las 9 salas con UCI, los 3 niveles y tu progreso en todos tus dispositivos.</span>${tarifa('estudiante')}</div>
      <div class="plan1"><b>Profesor</b><span>Todo lo anterior, más tu grupo de 25 alumnos, partidas en vivo, tareas con fecha límite y calificaciones para descargar.</span>${tarifa('profesor')}</div></div>
      <p class="ref" style="margin:8px 0 0">Precios en pesos mexicanos. Un solo pago, sin cobros automáticos.</p>
      <a class="btn" href="${COMPRAR}" target="_blank" rel="noopener" style="margin-top:10px;display:inline-block;text-decoration:none">Pedir mi código por Instagram</a></section>`;
  function render(){
    const b=$('#ctaBody');if(!b||$('#cta').hidden)return;
    const foco=document.activeElement&&b.contains(document.activeElement)&&/INPUT|SELECT/.test(document.activeElement.tagName);if(foco&&yo&&ultimo===yo.uid)return;   // no borrar lo que se está escribiendo
    ultimo=yo&&yo.uid;
    if(cargando){b.innerHTML='<p class="note" style="margin:0">Conectando…</p>';return}
    if(!yo){
      b.innerHTML=`${pend()?`<p class="note" style="margin:0">Tu código <b>${esc(pend().toUpperCase())}</b> está listo. Entra con Google para activarlo.</p>`:''}
        <section class="card"><h3 class="sec">Entra con tu cuenta</h3><p style="margin:0 0 10px">Tu progreso se guarda y lo abres desde cualquier celular o computadora.</p>
        ${navInterno()?`<p class="note" style="margin:0 0 10px"><b>Estás dentro de otra app y ahí Google no deja entrar.</b> Toca los tres puntos (⋯) y elige “Abrir en Safari” o “Abrir en Chrome”.</p><button class="btn" id="cLink">Copiar enlace</button>`
        :google?`<button class="btn google" id="cGoogle"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 2.9-2.2 5.4-4.7 7.1l7.6 5.9c4.5-4.1 6.9-10.200 6.900-17.500z"/><path fill="#FBBC05" d="M10.500 28.600c-.5-1.500-.8-3-.8-4.600s.3-3.100.8-4.600l-7.900-6.200C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.900-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.800-5.800l-7.600-5.900c-2.100 1.400-4.800 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.100C6.500 42.600 14.600 48 24 48z"/></svg> Entrar con Google</button>`
        :'<p class="note" style="margin:0">La entrada con Google todavía no está disponible. Puedes jugar la sala gratis mientras tanto.</p>'}
        <p class="ref" style="margin-top:10px">Al entrar aceptas los <a href="avisos.html#terminos" target="_blank">términos de uso</a> y el <a href="avisos.html#privacidad" target="_blank">aviso de privacidad</a>.</p></section>${planes()}`;
      on('cGoogle',()=>Auth.entrar());on('cLink',()=>copiar(location.origin+(pend()?'/?codigo='+encodeURIComponent(pend()):''),'Enlace copiado'));return}
    const a=acc(),p=[];
    if(a.admin)p.push('<span class="pill area">Administrador</span>');
    if(a.profesor)p.push(`<span class="pill ${a.profesor.activo?'area':'sev'}">Profesor · ${a.profesor.activo?'hasta el '+fechaL(a.profesor.hasta):'venció el '+fechaL(a.profesor.hasta)}</span>`);
    if(a.estudiante)p.push(`<span class="pill ${a.estudiante.activo?'area':'sev'}">Estudiante · ${a.estudiante.activo?'hasta el '+fechaL(a.estudiante.hasta):'venció el '+fechaL(a.estudiante.hasta)}</span>`);
    a.grupos.forEach(g=>p.push(`<span class="pill ${g.activo?'':'sev'}">Grupo de ${esc(g.profesor)}${g.activo?'':' · vencido'}</span>`));
    b.innerHTML=`<section><label class="field"><span>Tu nombre · así lo ve tu profesor y tu grupo</span><div class="fila"><input id="cNom" maxlength="40" value="${esc(yo.nombre)}"><button class="btn" id="cNomOk">Guardar</button></div></label>
        <p class="ref" style="margin:6px 0 0">${esc(yo.email)}</p><div class="rowbtn" style="margin-top:8px">${p.join('')||'<span class="pill">Plan gratis</span>'}</div>
        ${a.grupos.some(g=>g.activo)&&!a.todo?'<p class="ref" style="margin-top:8px">En “Clase” están las partidas y tareas de tu profesor. Para practicar por tu cuenta en todas las salas necesitas el plan de estudiante.</p>':''}</section>
      ${esProfe()?verGrupoHtml():''}${a.admin?adminHtml():''}${formCodigo(p.length?'Activar otro código o renovar':'Activa tu código')}${a.todo?'':planes()}
      <section><div class="rowbtn"><button class="btn ghost" id="cSalir">Cerrar sesión</button>${a.admin?'':'<button class="btn ghost" id="cBorrar">Borrar mi cuenta</button>'}</div><div id="cBox"></div></section>`;
    on('cNomOk',async()=>{const r=await api('nombre',{nombre:$('#cNom').value});yo.nombre=r.nombre;toast('Nombre guardado');document.activeElement.blur();render()});
    on('cAct',canjear);$('#cCod').onkeydown=e=>{if(e.key==='Enter')$('#cAct').click()};
    on('cSalir',async()=>{await subir();try{await Auth.salir()}catch(e){}location.reload()});
    on('cBorrar',()=>{$('#cBox').innerHTML='<p class="note" style="margin:10px 0">Se borran tu cuenta, tu progreso, tu lugar en el grupo y tus resultados. Tu código no se puede volver a usar. <b>No se puede deshacer.</b></p><button class="btn danger" id="cBorrarSi">Sí, borrar todo</button> <button class="btn ghost" id="cBorrarNo">Cancelar</button>';
      on('cBorrarSi',async()=>{await api('borrarme',{});olvidarProgresoDe(yo.uid);yo=null;try{await Auth.salir()}catch(e){}location.reload()});on('cBorrarNo',()=>$('#cBox').innerHTML='')});
    if(esProfe())eventosGrupo(b);if(a.admin)eventosAdmin(b);
  }
  const on=(id,f)=>{const el=$('#'+id);if(el)el.onclick=async()=>{if(el.disabled)return;el.disabled=true;try{await f()}catch(e){toast(e.message)}finally{el.disabled=false}}};
  async function copiar(t,m){try{await navigator.clipboard.writeText(t);toast(m)}catch(e){prompt('Copia este texto:',t)}}
  async function canjear(){
    const c=$('#cCod').value.trim();if(!c){toast('Escribe tu código');return}
    const antes=acc().todo;const r=await api('canjear',{codigo:c});try{localStorage.removeItem(CODK)}catch(e){}
    $('#cCod').value='';document.activeElement.blur();yo.acceso=r.acceso;await cargarSalas();ultimo=null;pintar();
    toast(esProfe()&&!antes?'¡Listo, profe! Tu grupo ya está activo':r.acceso.todo?'¡Listo! Ya tienes todas las salas':'¡Listo! Ya estás en el grupo','xp');
    if(esProfe())verGrupo();
  }
  /* ---------- profesor ---------- */
  const enlace=c=>`${location.origin}/?codigo=${c}`;
  function verGrupoHtml(){const c=acc().profesor.bonito,g=grupo;
    return`<section class="card"><h3 class="sec">Mi grupo${g?` · ${g.alumnos.length} de ${g.cupo} lugares`:''}</h3>
      <div class="codigo"><span>Código</span><b style="font-size:24px">${esc(c)}</b></div>
      <p class="ref" style="margin:6px 0">Cada alumno entra con su propio Google y activa este mismo código una sola vez.</p>
      <div class="rowbtn"><button class="btn primary" id="gInv">Invitar alumnos</button><button class="btn ghost" id="gCop">Copiar código</button></div>
      ${!g?'<p class="ref">Cargando alumnos…</p>':g.alumnos.length?`<ul class="alumnos">${g.alumnos.map(x=>`<li><div><b>${esc(x.nombre)}</b><span>${esc(x.email)}</span></div><button class="btn ghost" data-q="${esc(x.uid)}">Quitar</button></li>`).join('')}</ul>`:'<p class="ref" style="margin-top:8px">Aún no entra nadie. Mándales la invitación.</p>'}</section>`}
  function eventosGrupo(b){const c=acc().profesor.bonito;
    on('gCop',()=>copiar(c,'Código copiado'));
    on('gInv',async()=>{const t=`Únete a mi grupo en Guardia Nutricia. Abre el enlace en Safari o Chrome, entra con tu Google y toca “Activar código” (${c}): ${enlace(c)}`;
      if(navigator.share){try{await navigator.share({text:t})}catch(e){}}else await copiar(t,'Invitación copiada')});
    b.querySelectorAll('[data-q]').forEach(x=>x.onclick=async()=>{if(x.dataset.si!=='1'){x.dataset.si='1';x.textContent='¿Seguro?';x.classList.add('danger');return}
      x.disabled=true;try{await api('grupo/quitar',{uid:x.dataset.q});await verGrupo()}catch(e){toast(e.message)}})}
  /* ---------- administrador ---------- */
  const estadoK=k=>k.revocado?['Bloqueado','sev']:!k.hasta?['Sin usar','']:k.hasta<Date.now()?['Vencido','sev']:['Activo','area'];
  function adminHtml(){
    return`<section class="card"><h3 class="sec">Crear código de venta</h3><div class="fields">
        <label class="field"><span>Plan</span><select id="aTipo"><option value="estudiante">Estudiante</option><option value="profesor">Profesor (25 alumnos)</option></select></label>
        <label class="field"><span>Duración</span><select id="aMes"><option value="4">4 meses</option><option value="12">12 meses</option></select></label></div><p class="okbox" id="aPrecio" style="margin:10px 0 0"></p>
        <label class="field" id="aCorreoL" style="margin-top:10px" hidden><span>Correo de Google del profesor (sólo esa cuenta será el profesor)</span><input id="aCorreo" type="email" autocomplete="off" autocapitalize="none" placeholder="profesor@gmail.com"></label>
        <label class="field" style="margin-top:10px"><span>Nota para ti (a quién se lo vendiste)</span><input id="aNota" maxlength="80" placeholder="Ej. Ana, pagó el 20 de enero"></label>
        <button class="btn primary" id="aCrear" style="margin-top:10px">Crear código</button><div id="aNuevo"></div></section>
      <section><h3 class="sec">Códigos vendidos${codigos?` · ${codigos.length}`:''}</h3>${!codigos?'<p class="ref">Cargando…</p>':codigos.length?codigos.map(k=>{const[e,cl]=estadoK(k);
        return`<details class="err"><summary><b style="font-family:var(--f-mono)">${esc(k.bonito)}</b> <span class="pill ${cl}">${e}</span> <span class="psub">${k.tipo==='profesor'?`Profesor · ${k.lugares}/25`:'Estudiante'}${k.nota?' · '+esc(k.nota):''}</span></summary>
          <p class="ref">${k.meses} meses · ${k.hasta?`vence el ${fechaL(k.hasta)} · ${esc(k.correo||k.correoUso||'')}`:k.correo?`para ${esc(k.correo)} · empieza a contar cuando entre`:'empieza a contar cuando lo activen'}</p>
          <div class="rowbtn"><button class="btn ghost" data-ac="copiar" data-k="${k.codigo}">Copiar mensaje</button><button class="btn ghost" data-ac="extender" data-k="${k.codigo}">Dar más meses</button><button class="btn ghost" data-ac="${k.revocado?'reactivar':'revocar'}" data-k="${k.codigo}">${k.revocado?'Desbloquear':'Bloquear'}</button></div></details>`}).join(''):'<p class="ref">Todavía no creas ninguno.</p>'}</section>
      <section><h3 class="sec">Casos de paga</h3><p class="ref" style="margin:0 0 8px">${salasV?`Última actualización: ${fechaL(salasV.ts)}.`:'Sin cargar.'} Están guardados sólo en el servidor.</p><label class="btn" style="display:inline-block;cursor:pointer">Subir casos nuevos<input id="aSalas" type="file" accept=".js,.txt,text/javascript,text/plain" style="position:absolute;opacity:0;width:1px;height:1px"></label></section>`}
  const mensaje=k=>`¡Gracias por tu compra! Tu acceso a Guardia Nutricia${k.tipo==='profesor'?' (plan profesor, 25 alumnos)':''} es de ${k.meses} meses.\n\n1. Abre este enlace en Safari o Chrome: ${enlace(k.bonito)}\n2. Entra con tu cuenta de Google${k.tipo==='profesor'?` (${k.correo})`:''}.\n3. Toca “Activar código”.\n\nTu código: ${k.bonito}`;
  function eventosAdmin(b){
    const pr=()=>{const t=$('#aTipo').value;$('#aCorreoL').hidden=t!=='profesor';$('#aPrecio').innerHTML=`Cobra <b>${pesos(precio(t,$('#aMes').value))}</b>${lanz()?' · precio de lanzamiento':''}`};
    $('#aTipo').onchange=$('#aMes').onchange=pr;pr();
    $('#aSalas').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{await api('admin/salas',{js:await f.text()});toast('Casos actualizados');await verCodigos()}catch(x){toast(x.message)}e.target.value=''};
    on('aCrear',async()=>{const d={tipo:$('#aTipo').value,meses:+$('#aMes').value,correo:$('#aCorreo').value,nota:$('#aNota').value};
      const r=await api('admin/crear',d);const k={...d,...r,correo:d.correo.trim().toLowerCase()};document.activeElement.blur();await verCodigos();
      $('#aNuevo').innerHTML=`<div class="okbox" style="margin-top:10px"><b>${esc(r.bonito)}</b> listo. Cópialo y mándaselo a tu cliente.</div><button class="btn primary" id="aCop" style="margin-top:8px">Copiar mensaje para el cliente</button>`;on('aCop',()=>copiar(mensaje(k),'Mensaje copiado'))});
    b.querySelectorAll('[data-ac]').forEach(x=>x.onclick=async()=>{const k=codigos.find(q=>q.codigo===x.dataset.k),ac=x.dataset.ac;
      if(ac==='copiar'){copiar(mensaje(k),'Mensaje copiado');return}
      if(ac==='extender'){x.parentNode.innerHTML=`<span class="psub">¿Cuántos?</span>${[4,12].map(m=>`<button class="btn" data-m="${m}">${m} meses</button>`).join('')}`;b.querySelectorAll('[data-m]').forEach(y=>y.onclick=async()=>{y.disabled=true;try{await api(`admin/${k.codigo}/extender`,{meses:+y.dataset.m});toast('Meses agregados');await verCodigos()}catch(e){toast(e.message)}});return}
      if(ac==='revocar'&&x.dataset.si!=='1'){x.dataset.si='1';x.textContent='¿Bloquear?';x.classList.add('danger');return}
      x.disabled=true;try{await api(`admin/${k.codigo}/${ac}`,{});await verCodigos()}catch(e){toast(e.message)}})}

  $('#btnCta').addEventListener('click',abrir);$('#ctaClose').addEventListener('click',cerrar);
  return{iniciar,api,abrir,cerrar,refrescar,progreso,subir,todo,esProfe,grupos,esc,yo:()=>yo};
})();
