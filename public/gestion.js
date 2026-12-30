const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const D = n => {const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE')};
const fd = i => new Date(i + 'T12:00').toLocaleDateString('es-AR', {weekday: 'short', day: 'numeric', month: 'short'});
const hm = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), tm = t => +t.slice(0, 2) * 60 + +t.slice(3);
const $$ = n => '$' + n.toLocaleString('es-AR');
let S = {sv: [], ap: [], bl: [], fi: {}};
const sv = i => S.sv.find(s => s.id == i);
const free = (date, t, len) => !S.ap.some(x => x.fecha == date && x.estado != 'Cancelado' && t < x.inicio + x.largo && x.inicio < t + len) && !S.bl.some(b => b.fecha == date && t < b.hasta && b.desde < t + len);
let ROL, V = 'm', M = {r: 'h'}, R = 7, msg = '';
const setV = v => {V = v; msg = ''; render()};
const fail = m => $('#error').textContent = m;

async function load() {
  const res = await Promise.all([
    db.from('servicios').select('*').order('id'),
    db.from('turnos').select('*').gte('fecha', D(-30)).order('fecha').order('inicio'),
    db.from('bloqueos').select('*').gte('fecha', D(0)),
    db.from('fichas').select('*')]);
  if (res.some(r => r.error)) return fail('No se pudieron cargar los datos. Recargá la página.');
  const [s, a, b, f] = res.map(r => r.data);
  S = {sv: s, ap: a, bl: b, fi: Object.fromEntries(f.map(x => [x.telefono, x.notas]))};
  render();
}
/* Toda escritura pasa por acá: muestra el error y vuelve a leer la base */
async function save(query) {
  const {error} = await query;
  await load();
  fail(!error ? '' : error.code === '23P01' ? 'Ese horario ya está ocupado.' : 'No se guardó el cambio. Revisá los datos.');
  return !error;
}
/* MASAJISTA */
function vM() {
  const ds = Array.from({length: M.r == 'h' ? 1 : 7}, (_, i) => D(i));
  return `<div class="fila sp"><h2>Hola, Estela</h2><div class="fila"><button class="chip" aria-pressed="${M.r == 'h'}" onclick="M.r='h';render()">Hoy</button><button class="chip" aria-pressed="${M.r == 's'}" onclick="M.r='s';render()">Semana</button></div></div>
 ${ds.map(d => {
    const it = [...S.ap.filter(x => x.fecha == d && x.estado != 'Cancelado').map(x => ({t: x.inicio, a: x})), ...S.bl.filter(b => b.fecha == d).map(b => ({t: b.desde, b}))].sort((x, y) => x.t - y.t);
    return `<h3 style="margin:1rem 0 .5rem">${fd(d)}</h3>${it.length ? it.map(x => x.b ? `<div class="card blk mu">${hm(x.b.desde)}–${hm(x.b.hasta)} · ${esc(x.b.motivo)} (bloqueado) <button class="b g" onclick="save(db.from('bloqueos').delete().eq('id',${x.b.id}))">Quitar</button></div>` : apt(x.a)).join('') : '<p class="mu">Sin turnos.</p>'}`
  }).join('')}
 <h2 style="margin-top:1.5rem">Bloquear horario</h2>
 <form class="card" onsubmit="addBl(event)"><label for="bd">Día</label><select id="bd">${Array.from({length: 30}, (_, i) => D(i)).map(d => `<option value="${d}">${fd(d)}</option>`).join('')}</select>
 <div class="fila"><div style="flex:1"><label for="ba">Desde</label><input id="ba" type="time" value="13:00" required></div><div style="flex:1"><label for="bb">Hasta</label><input id="bb" type="time" value="14:00" required></div></div>
 <label for="bl">Motivo</label><input id="bl" value="Pausa" required><p class="err" role="alert">${esc(msg)}</p><button class="b" type="submit">Bloquear</button></form>`
}
function apt(a) {
  const s = sv(a.servicio_id), st = a.estado, c = st == 'Completado' ? 'ok' : st == 'Ausente' ? 'no' : '';
  return `<div class="card"><div class="fila sp"><b>${hm(a.inicio)} · ${esc(s.nombre)}</b><span class="tag ${c}">${st}</span></div><div>${esc(a.cliente)} <span class="mu">· ${esc(a.telefono)}</span></div>
 <details><summary>Ficha del cliente</summary><textarea id="f${a.id}" aria-label="Notas de ${esc(a.cliente)}" placeholder="Alergias, lesiones, zonas de dolor, presión preferida">${esc(S.fi[a.telefono] || '')}</textarea><button class="b g" onclick="saveFi(${a.id},this)">Guardar notas</button></details>
 ${st == 'Confirmado' ? `<div class="fila" style="margin-top:.6rem"><button class="b ok" onclick="done(${a.id},'Completado')">Completado</button><button class="b no" onclick="done(${a.id},'Ausente')">Ausente</button></div>` : ''}</div>`
}
const done = (i, estado) => save(db.from('turnos').update({estado}).eq('id', i));
async function saveFi(i, b) {
  const telefono = S.ap.find(a => a.id == i).telefono, notas = $('#f' + i).value;
  const {error} = await db.from('fichas').upsert({telefono, notas});
  if (error) return fail('No se guardaron las notas.');
  S.fi[telefono] = notas; b.textContent = 'Guardado ✓';
}
function addBl(e) {
  e.preventDefault(); const desde = tm($('#ba').value), hasta = tm($('#bb').value);
  if (hasta <= desde) {msg = 'La hora final debe ser posterior a la inicial.'; return render()}
  msg = ''; save(db.from('bloqueos').insert({fecha: $('#bd').value, desde, hasta, motivo: $('#bl').value.trim()}));
}

/* ADMINISTRACIÓN */
function vA() {
  const from = D(-R), inR = S.ap.filter(a => a.fecha >= from && a.fecha <= D(0)), cob = inR.filter(a => a.estado == 'Completado'), top = {};
  inR.filter(a => a.estado != 'Cancelado').forEach(a => top[a.servicio_id] = (top[a.servicio_id] || 0) + 1); const mx = Math.max(1, ...Object.values(top));
  const up = S.ap.filter(a => a.fecha >= D(0) && a.estado != 'Cancelado');
  return `<div class="fila sp"><h2>Resumen</h2><select aria-label="Período" style="width:auto" onchange="R=+this.value;render()"><option value="7" ${R == 7 ? 'selected' : ''}>Últimos 7 días</option><option value="30" ${R == 30 ? 'selected' : ''}>Últimos 30 días</option></select></div>
 <div class="cols"><div class="card"><span class="mu">Ingresos cobrados</span><div class="stat">${$$(cob.reduce((t, a) => t + a.precio, 0))}</div></div>
 <div class="card"><span class="mu">Turnos atendidos</span><div class="stat">${cob.length}</div></div>
 <div class="card"><span class="mu">Ausencias</span><div class="stat">${inR.filter(a => a.estado == 'Ausente').length}</div></div></div>
 <div class="card"><h3>Servicios más solicitados</h3>${Object.keys(top).length ? S.sv.filter(s => top[s.id]).sort((a, b) => top[b.id] - top[a.id]).map(s => `<div class="fila sp"><span>${esc(s.nombre)}</span><span class="mu">${top[s.id]}</span></div><div class="bar" style="width:${top[s.id] / mx * 100}%"></div>`).join('') : '<p class="mu">Sin turnos en este período.</p>'}</div>
 <h2 style="margin-top:1.5rem">Próximos turnos y señas</h2>
 <div class="card"><table><tr><th>Día</th><th>Hora</th><th>Cliente</th><th>Servicio</th><th>Seña</th><th></th></tr>${up.map(a => `<tr><td>${fd(a.fecha)}</td><td>${hm(a.inicio)}</td><td>${esc(a.cliente)}<br>${esc(a.telefono)}</td><td>${esc(sv(a.servicio_id).nombre)}</td><td><button class="tag ${a.sena ? 'ok' : 'no'}" onclick="save(db.from('turnos').update({sena:${!a.sena}}).eq('id',${a.id}))">${a.sena ? 'Pagada' : 'Pendiente'}</button></td><td><button class="b g" style="min-height:38px" onclick="done(${a.id},'Cancelado')">Cancelar</button></td></tr>`).join('') || '<tr><td colspan="6" class="mu">No hay turnos próximos.</td></tr>'}</table></div>
 <h3>Cargar turno manual</h3><form class="card" onsubmit="addM(event)"><div class="cols"><div><label for="ms">Servicio</label><select id="ms">${S.sv.filter(s => s.activo).map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join('')}</select></div>
 <div><label for="md">Día</label><select id="md">${Array.from({length: 14}, (_, i) => D(i)).map(d => `<option value="${d}">${fd(d)}</option>`).join('')}</select></div>
 <div><label for="mh">Hora</label><input id="mh" type="time" step="1800" min="09:00" max="19:00" required></div>
 <div><label for="mn">Nombre</label><input id="mn" required></div><div><label for="mt">Teléfono</label><input id="mt" type="tel" required minlength="8"></div></div>
 <p class="err" role="alert">${esc(msg)}</p><button class="b" type="submit">Agregar turno</button></form>
 <h2 style="margin-top:1.5rem">Catálogo de servicios</h2>
 <div class="card"><table><tr><th>Servicio</th><th>Min</th><th>Limpieza</th><th>Precio</th><th>Activo</th></tr>${S.sv.map(s => `<tr><td><input aria-label="Nombre" value="${esc(s.nombre)}" onchange="upS(${s.id},'nombre',this.value)"></td><td><input aria-label="Duración" type="number" min="15" step="5" value="${s.duracion}" style="width:80px" onchange="upS(${s.id},'duracion',+this.value)"></td><td><input aria-label="Limpieza" type="number" min="0" step="5" value="${s.limpieza}" style="width:80px" onchange="upS(${s.id},'limpieza',+this.value)"></td><td><input aria-label="Precio" type="number" min="0" step="500" value="${s.precio}" style="width:110px" onchange="upS(${s.id},'precio',+this.value)"></td><td><input aria-label="Activo" type="checkbox" ${s.activo ? 'checked' : ''} style="width:24px;min-height:24px" onchange="upS(${s.id},'activo',this.checked)"></td></tr>`).join('')}</table></div>
 <form class="card" onsubmit="addS(event)"><h3>Nuevo servicio</h3><div class="cols"><div><label for="sn">Nombre</label><input id="sn" required></div><div><label for="sd">Minutos</label><input id="sd" type="number" min="15" step="5" value="60" required></div><div><label for="sc">Limpieza (min)</label><input id="sc" type="number" min="0" step="5" value="15" required></div><div><label for="sp">Precio</label><input id="sp" type="number" min="0" step="500" required></div></div><p><button class="b" type="submit">Crear servicio</button></p></form>`}
const upS = (i, k, v) => save(db.from('servicios').update({[k]: v}).eq('id', i));
function addS(e) {e.preventDefault(); save(db.from('servicios').insert({nombre: $('#sn').value.trim(), duracion: +$('#sd').value, limpieza: +$('#sc').value, precio: +$('#sp').value}))}
function addM(e) {
  e.preventDefault(); const s = sv($('#ms').value), fecha = $('#md').value, t = tm($('#mh').value), largo = s.duracion + s.limpieza;
  if (t < 540 || t + s.duracion > 1140 || !free(fecha, t, largo)) {msg = 'Ese horario está ocupado o fuera de 09:00–19:00.'; return render()}
  msg = ''; save(db.from('turnos').insert({fecha, inicio: t, largo, servicio_id: s.id, precio: s.precio, cliente: $('#mn').value.trim(), telefono: $('#mt').value.replace(/\D/g, '')}));
}

function render() {
  $('nav').innerHTML = [['m', 'Masajista'], ['a', 'Administración']].filter(([k]) => k == 'm' || ROL == 'admin').map(([k, n]) => `<button aria-pressed="${V == k}" onclick="setV('${k}')">${n}</button>`).join('') + '<button onclick="salir()">Salir</button>';
  $('#app').innerHTML = {m: vM, a: vA}[V]();
}
async function salir() {await db.auth.signOut(); location.reload()}
async function start() {
  const {data: {session}} = await db.auth.getSession();
  $('#login').hidden = !!session;
  if (!session) return;
  const {data, error} = await db.rpc('mi_rol');
  if (data) {ROL = data; return load();}
  if (!error) await db.auth.signOut();
  $('#login').hidden = false;
  fail(error ? 'No se pudo verificar el acceso.' : 'Ese correo no está autorizado.');
}
$('#login').onsubmit = async e => {
  e.preventDefault(); fail('');
  const {error} = await db.auth.signInWithPassword(Object.fromEntries(new FormData(e.target)));
  if (error) return fail('Correo o contraseña incorrectos.');
  e.target.reset(); start();
};
start();
