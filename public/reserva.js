let S = [], busy = null;
const H = [10, 11, 12, 15, 16, 17, 18];
const $ = s => document.querySelector(s);
const money = n => '$' + n.toLocaleString('es-AR');
const st = {svc: null, date: null, time: null, view: new Date()};
st.view.setDate(1);
const today = new Date(); today.setHours(0, 0, 0, 0);
const iso = d => d.toLocaleDateString('sv-SE');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const taken = h => !busy || busy.some(o => h * 60 < o.hasta && o.desde < h * 60 + st.svc.duracion + st.svc.limpieza);
const fail = m => $('#error').textContent = m;
const fdate = d => d.toLocaleDateString('es-AR', {weekday: 'long', day: 'numeric', month: 'long'});

db.from('servicios').select('*').eq('activo', true).order('id').then(({data, error}) => {
  if (error) return fail('No pudimos cargar los masajes. Recargá la página.');
  S = data;
  $('#svcs').innerHTML = S.map((s, i) => `<button class="svc" data-i="${i}" aria-pressed="false"><strong>${esc(s.nombre)}</strong><small>${esc(s.descripcion)}</small><span>${s.duracion} min · ${money(s.precio)}</span></button>`).join('');
});
$('#svcs').onclick = e => {
  const b = e.target.closest('.svc'); if (!b) return;
  st.svc = S[b.dataset.i];
  document.querySelectorAll('.svc').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('#cal').hidden = false; st.time = null; $('#datos').hidden = true; calendar(); slots();
  $('#cal').scrollIntoView({behavior: 'smooth'});
};

function calendar() {
  const v = st.view, y = v.getFullYear(), m = v.getMonth();
  $('#mes').textContent = v.toLocaleDateString('es-AR', {month: 'long', year: 'numeric'});
  $('#prev').disabled = y === today.getFullYear() && m === today.getMonth();
  const off = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  let h = 'LMMJVSD'.split('').map(d => `<span class="w">${d}</span>`).join('') + '<span></span>'.repeat(off);
  for (let d = 1; d <= n; d++) {
    const x = new Date(y, m, d), off = x < today || x.getDay() === 0;
    h += `<button class="day" data-d="${d}" ${off ? 'disabled' : ''} aria-pressed="${st.date && +st.date === +x}">${d}</button>`;
  }
  $('#dias').innerHTML = h;
}
$('#prev').onclick = () => {st.view.setMonth(st.view.getMonth() - 1); calendar()};
$('#next').onclick = () => {st.view.setMonth(st.view.getMonth() + 1); calendar()};
$('#dias').onclick = e => {
  const b = e.target.closest('.day'); if (!b || b.disabled) return;
  st.date = new Date(st.view.getFullYear(), st.view.getMonth(), +b.dataset.d); st.time = null;
  $('#datos').hidden = true; calendar(); load();
};

async function load() {
  const date = st.date; busy = null; slots();
  const {data, error} = await db.rpc('ocupados', {p_fecha: iso(date)});
  if (date !== st.date) return;
  if (error) return fail('No pudimos consultar los horarios. Probá de nuevo.');
  fail(''); busy = data; slots();
}

function slots() {
  if (!st.date) return;
  const now = new Date();
  $('#slots').innerHTML = H.map(h => {
    const past = +st.date === +today && h <= now.getHours();
    return `<button class="slot" data-h="${h}" ${taken(h) || past ? 'disabled' : ''} aria-pressed="${st.time === h}">${h}:00</button>`
  }).join('');
}
$('#slots').onclick = e => {
  const b = e.target.closest('.slot'); if (!b || b.disabled) return;
  st.time = +b.dataset.h; slots(); summary(); $('#datos').hidden = false;
  $('#datos').scrollIntoView({behavior: 'smooth'});
};

function summary() {
  if (!st.svc || !st.date || !st.time) return;
  $('#resumen').textContent = `${st.svc.nombre} · ${fdate(st.date)}, ${st.time}:00 h · ${money(st.svc.precio)}`;
}
$('#f').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target), btn = e.target.querySelector('button');
  btn.disabled = true;
  const d = {servicio: st.svc.id, fecha: iso(st.date), inicio: st.time * 60, nombre: f.get('n'), telefono: f.get('t'), correo: f.get('e')};
  let data, error;
  if (CAPTCHA) {
    const r = await db.functions.invoke('reservar', {body: {...d, captcha: f.get('cf-turnstile-response')}});
    ({data, error} = r.error ? r : r.data);
    turnstile.reset();
  } else {
    const r = await db.rpc('reservar', Object.fromEntries(Object.entries(d).map(([k, v]) => ['p_' + k, v])));
    data = {token: r.data}; error = r.error;
  }
  btn.disabled = false;
  if (error) {
    fail(error.code === '23P01' ? 'Ese horario se acaba de ocupar. Elegí otro.' : error.code === 'P0001' ? error.message : 'No se pudo reservar. Revisá los datos.');
    $('#datos').hidden = true; st.time = null; load();
    return $('#error').scrollIntoView();
  }
  fail(''); e.target.hidden = true;
  const ok = $('#ok'); ok.hidden = false;
  ok.innerHTML = `<h2>Turno reservado, ${esc(f.get('n').split(' ')[0])}</h2><p>${esc($('#resumen').textContent)}</p>${data.pago ? `<p><a class="cta" href="${esc(data.pago)}">Pagar seña (30 %)</a></p>` : ''}<p class="sub">Guardá este enlace para cancelar o cambiar tu turno hasta 12 h antes: <a href="?t=${data.token}">mi turno</a>.</p>`;
};

if (CAPTCHA) turnstile.render('#captcha', {sitekey: CAPTCHA});

// Enlace del correo (?t=...): cancelar pide un clic, así los antivirus que abren enlaces no cancelan nada
const token = new URLSearchParams(location.search).get('t');
async function miTurno(confirmar) {
  const {data, error} = await db.rpc('cancelar', {p_token: token, p_confirmar: confirmar});
  const box = $('#turno'); box.hidden = false;
  box.innerHTML = error ? `<h2>Tu turno</h2><p>${esc(error.code === 'P0001' ? error.message : 'No pudimos consultar el turno. Probá de nuevo.')}</p>`
    : confirmar ? `<h2>Turno cancelado</h2><p>${esc(data)}</p><p class="sub">Si querés otro día u horario, reservalo abajo.</p>`
    : `<h2>Tu turno</h2><p>${esc(data)}</p><p class="sub">Para cambiarlo, cancelalo y reservá otro.</p><button class="cta" id="anular">Cancelar mi turno</button>`;
  const b = $('#anular'); if (b) b.onclick = () => {b.disabled = true; miTurno(true)};
}
if (token) miTurno(false);
