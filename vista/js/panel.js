const COLOR_ESTADO = { pendiente: 'text-bg-secondary', en_atencion: 'text-bg-primary', resuelta: 'text-bg-success' };
const ICONO_ESTADO = { pendiente: '🆘', en_atencion: '🏃', resuelta: '✅' };

const vistaLogin = document.getElementById('vista-login');
const vistaPanel = document.getElementById('vista-panel');
const lista = document.getElementById('lista');
const vacio = document.getElementById('vacio');
const aviso = document.getElementById('aviso');
let temporizador = null;
let ultimas = [];                  // últimas solicitudes recibidas (para filtrar sin pedirlas otra vez)
const abiertas = new Set();        // tarjetas con el detalle desplegado
let vistos = null;                 // códigos ya conocidos (null = primera carga, no suena alerta)
let audio = null;                  // se crea al tocar "Activar alertas" (el navegador lo exige)
const INTERVALO = 3000;

// ---------- sesión ----------
const guardarSesion = (token, nombre) => {
  localStorage.setItem('redsos_token', token);
  localStorage.setItem('redsos_nombre', nombre);
};
const token = () => localStorage.getItem('redsos_token');

function mostrarLogin() {
  clearInterval(temporizador);
  vistos = null;
  localStorage.removeItem('redsos_token');
  localStorage.removeItem('redsos_nombre');
  vistaPanel.classList.add('d-none');
  vistaLogin.classList.remove('d-none');
  if (typeof mostrarCuenta === 'function') mostrarCuenta('login');
}

function mostrarPanel() {
  document.getElementById('nombre-brigadista').textContent = localStorage.getItem('redsos_nombre') || '';
  vistaLogin.classList.add('d-none');
  vistaPanel.classList.remove('d-none');
  refrescar();
  clearInterval(temporizador);
  temporizador = setInterval(refrescar, INTERVALO);
}

// fetch con el token; si la sesión venció, vuelve al login
async function api(url, opciones = {}) {
  const r = await fetch(url, {
    ...opciones,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
  });
  if (r.status === 401) { mostrarLogin(); throw new Error('Sesión vencida'); }
  const datos = await r.json();
  if (!r.ok) throw new Error(datos.error || 'Error');
  return datos;
}

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('error-login');
  err.classList.add('d-none');
  try {
    const r = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usuario: document.getElementById('usuario').value,
        clave: document.getElementById('clave').value,
      }),
    });
    const datos = await r.json();
    if (!r.ok) throw new Error(datos.error);
    guardarSesion(datos.token, datos.nombre);
    document.getElementById('clave').value = '';
    mostrarPanel();
  } catch (ex) {
    err.textContent = ex.message;
    err.classList.remove('d-none');
  }
});

const textosCuenta = {
  login: ['Panel de brigadistas', 'Desde esta laptop se ven los casos, se toman y se actualiza el estado. No hace falta Internet.'],
  crear: ['Nuevo brigadista', 'Crea tu usuario para ver los casos, tomarlos y marcarlos cuando ya están resueltos.'],
  clave: ['Nueva contraseña', 'Si olvidaste la clave, escribe tu usuario y elige otra. La anterior deja de servir.'],
};

function mostrarCuenta(cual) {
  document.getElementById('form-login').classList.toggle('d-none', cual !== 'login');
  document.getElementById('form-crear').classList.toggle('d-none', cual !== 'crear');
  document.getElementById('form-clave').classList.toggle('d-none', cual !== 'clave');
  const [titulo, texto] = textosCuenta[cual];
  document.querySelector('.login-marca h1').textContent = titulo;
  document.querySelector('.login-marca p').textContent = texto;
  document.querySelectorAll('#vista-login .alert').forEach((caja) => caja.classList.add('d-none'));
}

document.getElementById('ir-crear').addEventListener('click', () => mostrarCuenta('crear'));
document.getElementById('ir-clave').addEventListener('click', () => mostrarCuenta('clave'));
document.querySelectorAll('[data-volver]').forEach((b) => b.addEventListener('click', () => mostrarCuenta('login')));

function avisoForm(id, mensaje) {
  const caja = document.getElementById(id);
  caja.textContent = mensaje;
  caja.classList.remove('d-none');
}

document.getElementById('form-crear').addEventListener('submit', async (e) => {
  e.preventDefault();
  document.getElementById('error-crear').classList.add('d-none');
  const nombre = document.getElementById('nuevo-nombre').value.trim();
  const usuario = document.getElementById('nuevo-usuario').value.trim();
  const clave = document.getElementById('nuevo-clave').value;
  const clave2 = document.getElementById('nuevo-clave2').value;
  if (nombre.length < 2) return avisoForm('error-crear', 'Escribe tu nombre para que el equipo sepa quién atiende.');
  if (clave !== clave2) return avisoForm('error-crear', 'Las dos contraseñas no coinciden.');
  const boton = e.target.querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    const r = await fetch('/api/brigadistas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre, usuario, clave }),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(datos.error || 'No se pudo crear el usuario.');
    guardarSesion(datos.token, datos.nombre);
    e.target.reset();
    mostrarPanel();
  } catch (ex) {
    avisoForm('error-crear', ex.message);
  } finally {
    boton.disabled = false;
  }
});

document.getElementById('form-clave').addEventListener('submit', async (e) => {
  e.preventDefault();
  document.getElementById('error-clave').classList.add('d-none');
  const usuario = document.getElementById('clave-usuario').value.trim();
  const clave = document.getElementById('clave-nueva').value;
  const clave2 = document.getElementById('clave-nueva2').value;
  if (clave !== clave2) return avisoForm('error-clave', 'Las dos contraseñas no coinciden.');
  const boton = e.target.querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    const r = await fetch('/api/clave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario, clave }),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(datos.error || 'No se pudo cambiar la contraseña.');
    e.target.reset();
    document.getElementById('usuario').value = datos.usuario || usuario;
    document.getElementById('clave').value = '';
    mostrarCuenta('login');
    avisoForm('ok-login', 'Contraseña actualizada. Entra con la nueva.');
  } catch (ex) {
    avisoForm('error-clave', ex.message);
  } finally {
    boton.disabled = false;
  }
});

document.getElementById('salir').addEventListener('click', async () => {
  try { await api('/api/logout', { method: 'POST' }); } catch {}
  mostrarLogin();
});

// ---------- acciones sobre una solicitud ----------
const ALERTAS = {
  resolver: {
    icono: '✅',
    titulo: 'Marcar como resuelta',
    texto: () => '¿Este caso ya fue atendido? Elige una de las dos opciones.',
    si: 'Sí, está resuelto',
    hecho: (codigo) => codigo + ' quedó resuelto.',
  },
  devolver: {
    icono: '↩️',
    titulo: 'Devolver el caso',
    texto: () => '¿Vuelve a la lista de pendientes? Elige una de las dos opciones.',
    si: 'Sí, devolver',
    hecho: (codigo) => codigo + ' volvió a pendiente.',
  },
  reabrir: {
    icono: '🔄',
    titulo: 'Reabrir el caso',
    texto: () => '¿Lo abres otra vez? Elige una de las dos opciones.',
    si: 'Sí, reabrir',
    hecho: (codigo) => codigo + ' quedó pendiente de nuevo.',
  },
};

let cerrarEleccion = null;
function pedirEleccion(tipo, codigo) {
  const datos = ALERTAS[tipo];
  document.getElementById('elige-icono').textContent = datos.icono;
  document.getElementById('elige-codigo').textContent = codigo;
  document.getElementById('elige-titulo').textContent = datos.titulo;
  document.getElementById('elige-texto').textContent = datos.texto();
  document.getElementById('elige-si-texto').textContent = datos.si;
  document.querySelectorAll('.elige-opcion').forEach((b) => b.classList.remove('elegida'));
  document.getElementById('elige-accion').classList.remove('d-none');
  return new Promise((resolve) => { cerrarEleccion = resolve; });
}
function responderEleccion(acepta, boton) {
  if (boton) boton.classList.add('elegida');
  setTimeout(() => {
    document.getElementById('elige-accion').classList.add('d-none');
    if (cerrarEleccion) cerrarEleccion(acepta);
    cerrarEleccion = null;
  }, 160);
}
document.getElementById('elige-si').addEventListener('click', (e) => responderEleccion(true, e.currentTarget));
document.getElementById('elige-no').addEventListener('click', (e) => responderEleccion(false, e.currentTarget));

async function accion(codigo, nombreAccion, tipoAviso) {
  const acepta = await pedirEleccion(tipoAviso, codigo);
  if (!acepta) {
    aviso.className = 'alert alert-secondary';
    aviso.textContent = 'Cancelado. ' + codigo + ' sigue igual.';
    aviso.classList.remove('d-none');
    return;
  }
  aviso.classList.add('d-none');
  try {
    await api('/api/solicitudes/' + encodeURIComponent(codigo), {
      method: 'PATCH',
      body: JSON.stringify({ accion: nombreAccion }),
    });
    aviso.className = 'alert alert-success';
    aviso.textContent = ALERTAS[tipoAviso].hecho(codigo);
    aviso.classList.remove('d-none');
  } catch (err) {
    if (err.message !== 'Sesión vencida') {
      aviso.className = 'alert alert-warning';
      aviso.textContent = err.message;
      aviso.classList.remove('d-none');
    }
  }
  refrescar();
}

const cacheMedios = new Map();

function medio(codigo, cual, nombre) {
  const clave = codigo + '|' + cual + '|' + nombre;
  if (!cacheMedios.has(clave)) {
    cacheMedios.set(clave, fetch('/api/adjuntos/' + encodeURIComponent(codigo) + '/' + cual, {
      headers: { Authorization: 'Bearer ' + token() },
    }).then(async (r) => {
      if (r.status === 401) { mostrarLogin(); return ''; }
      if (!r.ok) return '';
      return URL.createObjectURL(await r.blob());
    }));
  }
  return cacheMedios.get(clave);
}

function crearFoto(s) {
  const panel = document.createElement('div');
  panel.className = 'panel-foto';
  panel.addEventListener('click', (e) => e.stopPropagation());
  if (!s.foto) {
    const vacio = document.createElement('div');
    vacio.className = 'panel-vacio';
    vacio.textContent = '📷 Sin foto';
    panel.append(vacio);
    return panel;
  }
  const img = document.createElement('img');
  img.className = 'foto-caso';
  img.alt = 'Foto de la persona. Toca para verla completa.';
  img.addEventListener('click', (e) => {
    e.stopPropagation();
    if (img.src) abrirFoto(img.src);
  });
  medio(s.codigo, 'foto', s.foto).then((url) => { if (url) img.src = url; });
  panel.append(img);
  return panel;
}

function abrirFoto(url) {
  const visor = document.getElementById('visor-foto');
  const img = document.getElementById('visor-img');
  img.src = url;
  visor.classList.remove('d-none');
}

function cerrarFoto() {
  const visor = document.getElementById('visor-foto');
  visor.classList.add('d-none');
  document.getElementById('visor-img').removeAttribute('src');
}

document.getElementById('visor-cerrar').addEventListener('click', cerrarFoto);
document.getElementById('visor-foto').addEventListener('click', (e) => {
  if (e.target.id === 'visor-foto') cerrarFoto();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.getElementById('visor-foto').classList.contains('d-none')) cerrarFoto();
});

function crearMapa(s) {
  const panel = document.createElement('div');
  panel.className = 'panel-mapa';
  panel.addEventListener('click', (e) => e.stopPropagation());
  const lat = Number(s.latitud);
  const lng = Number(s.longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const vacio = document.createElement('div');
    vacio.className = 'panel-vacio';
    vacio.textContent = '📍 Sin ubicación';
    panel.append(vacio);
    return panel;
  }
  const mapa = document.createElement('div');
  mapa.className = 'mapa-caso';
  const marco = document.createElement('iframe');
  const margen = 0.008;
  marco.title = 'Mapa de la persona';
  marco.loading = 'lazy';
  marco.src = 'https://www.openstreetmap.org/export/embed.html?bbox='
    + (lng - margen) + ',' + (lat - margen) + ',' + (lng + margen) + ',' + (lat + margen)
    + '&layer=mapnik&marker=' + lat + ',' + lng;
  const enlace = document.createElement('a');
  enlace.href = 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lng + '#map=17/' + lat + '/' + lng;
  enlace.target = '_blank';
  enlace.rel = 'noopener';
  enlace.textContent = '🗺️ Abrir el mapa';
  mapa.append(marco, enlace);
  panel.append(mapa);
  return panel;
}

function crearAudio(s) {
  const fila = document.createElement('div');
  fila.className = 'fila-audio';
  fila.addEventListener('click', (e) => e.stopPropagation());
  fila.addEventListener('pointerdown', (e) => e.stopPropagation());
  const etiqueta = document.createElement('span');
  etiqueta.className = 'etiqueta';
  etiqueta.textContent = '🎤 Audio';
  fila.append(etiqueta);
  if (!s.audio) {
    const vacio = document.createElement('span');
    vacio.className = 'sin-audio';
    vacio.textContent = 'Sin audio';
    fila.append(vacio);
    return fila;
  }
  const reproductor = document.createElement('audio');
  reproductor.className = 'audio-caso audio-bajo';
  reproductor.controls = true;
  reproductor.preload = 'none';
  medio(s.codigo, 'audio', s.audio).then((url) => { if (url) reproductor.src = url; });
  fila.append(reproductor);
  return fila;
}

function boton(texto, clase, codigo, nombreAccion, tipoAviso) {
  const b = document.createElement('button');
  b.className = `btn btn-sm ${clase}`;
  b.textContent = texto;
  b.addEventListener('click', (e) => { e.stopPropagation(); accion(codigo, nombreAccion, tipoAviso); });
  return b;
}

// ---------- dibujo del panel ----------
function crearTarjeta(s) {
  const card = document.createElement('div');
  card.className = `card fila-${s.urgencia}` + (s.estado === 'resuelta' ? ' opacity-50' : '') + (s.urgencia === 'alta' && s.estado === 'pendiente' ? ' caso-urgente' : '');

  const body = document.createElement('div');
  body.className = 'card-body py-2';

  const cabecera = document.createElement('div');
  cabecera.className = 'd-flex justify-content-between align-items-start gap-2';
  const titulo = document.createElement('strong');
  const iconoTipo = document.createElement('span');
  iconoTipo.className = 'icono-caso';
  iconoTipo.setAttribute('aria-hidden', 'true');
  iconoTipo.textContent = ICONO_TIPO[s.tipo] || '📋';
  titulo.append(iconoTipo, document.createTextNode(`${s.codigo} · ${s.nombre ? s.nombre + ' · ' : ''}${ETIQUETA_TIPO[s.tipo] || s.tipo}`));
  const badges = document.createElement('div');
  badges.className = 'text-end';
  const bu = document.createElement('span');
  bu.className = `badge badge-${s.urgencia} me-1`;
  bu.textContent = (ICONO_URGENCIA[s.urgencia] ? ICONO_URGENCIA[s.urgencia] + ' ' : '') + s.urgencia.toUpperCase();
  const be = document.createElement('span');
  be.className = `badge ${COLOR_ESTADO[s.estado]}`;
  be.textContent = (ICONO_ESTADO[s.estado] ? ICONO_ESTADO[s.estado] + ' ' : '') + ETIQUETA_ESTADO[s.estado];
  badges.append(bu, be);
  cabecera.append(titulo, badges);

  const sector = document.createElement('div');
  sector.className = 'small';
  const cuad = s.cuadrante ? ' · Cuadrante ' + s.cuadrante : '';
  sector.textContent = '📍 ' + (s.referencia || s.sector || 'Sin calle') + cuad;
  body.append(cabecera, sector);

  if (s.detalle) {
    const d = document.createElement('div');
    d.className = 'small text-muted';
    d.textContent = s.detalle;
    body.append(d);
  }
  if (s.asignado_a) {
    const a = document.createElement('div');
    a.className = 'small fw-semibold';
    a.textContent = '🦺 Atiende: ' + s.asignado_a;
    body.append(a);
  }

  const hora = document.createElement('div');
  hora.className = 'small text-muted mb-2';
  hora.textContent = s.creada_en;
  body.append(hora);

  const bloque = document.createElement('div');
  bloque.className = 'bloque-medios';
  const paneles = document.createElement('div');
  paneles.className = 'paneles-caso';
  paneles.append(crearFoto(s), crearMapa(s));
  bloque.append(paneles, crearAudio(s));
  body.append(bloque);

  // Detalle completo (se despliega al tocar la tarjeta)
  const detalle = document.createElement('div');
  detalle.className = 'small border-top pt-2 mb-2' + (abiertas.has(s.codigo) ? '' : ' d-none');
  const filas = [
    [ICONO_TIPO[s.tipo] || '📋', 'Necesidad', ETIQUETA_TIPO[s.tipo] || s.tipo],
    ['👤', 'Nombre', s.nombre || 'Sin nombre'],
    ['📍', 'Calle', s.sector || ''],
    ...(s.referencia ? [['🏠', 'Referencia', s.referencia]] : []),
    ['🧭', 'Cuadrante', s.cuadrante || 'Sin cuadrante'],
    ['📝', 'Descripción', s.detalle || 'Sin descripción'],
    [ICONO_URGENCIA[s.urgencia] || '⚠️', 'Urgencia', s.urgencia.toUpperCase()],
    [ICONO_ESTADO[s.estado] || '📌', 'Estado', ETIQUETA_ESTADO[s.estado]],
    ['🦺', 'Responsable', s.asignado_a || 'Sin asignar'],
    ['🕒', 'Registrada', s.creada_en],
  ];
  filas.forEach(([icono, k, v]) => {
    const p = document.createElement('div');
    const b = document.createElement('strong');
    b.textContent = icono + ' ' + k + ': ';
    p.append(b, document.createTextNode(v));
    detalle.append(p);
  });
  body.append(detalle);
  card.style.cursor = 'pointer';
  card.addEventListener('click', () => {
    detalle.classList.toggle('d-none');
    if (detalle.classList.contains('d-none')) abiertas.delete(s.codigo); else abiertas.add(s.codigo);
  });

  const acciones = document.createElement('div');
  acciones.className = 'd-flex gap-2 acciones-caso';
  if (s.estado === 'pendiente') {
    const tomarBtn = document.createElement('button');
    tomarBtn.className = 'btn btn-sm btn-brigadista';
    tomarBtn.textContent = '🦺 Tomar caso';
    tomarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tomarCaso(s);
    });
    acciones.append(tomarBtn);
  } else if (s.estado === 'en_atencion') {
    acciones.append(boton('✅ Marcar resuelta', 'btn-success', s.codigo, 'resolver', 'resolver'));
    acciones.append(boton('↩️ Devolver', 'btn-outline-secondary', s.codigo, 'reabrir', 'devolver'));
  } else {
    acciones.append(boton('🔄 Reabrir', 'btn-outline-secondary', s.codigo, 'reabrir', 'reabrir'));
  }
  body.append(acciones);

  card.append(body);
  return card;
}

// ---------- filtros ----------
const fUrgencia = document.getElementById('f-urgencia');
const fEstado = document.getElementById('f-estado');

let firmaLista = '';
function dibujarLista() {
  const filtradas = ultimas.filter((s) =>
    (!fUrgencia.value || s.urgencia === fUrgencia.value) &&
    (!fEstado.value || s.estado === fEstado.value));
  const firma = filtradas.map((s) =>
    [s.codigo, s.nombre, s.estado, s.urgencia, s.asignado_a, s.detalle, s.foto, s.audio, s.sector, s.cuadrante, s.referencia].join('|')).join('\n');
  vacio.classList.toggle('d-none', filtradas.length > 0);
  if (firma === firmaLista) return;
  firmaLista = firma;
  lista.replaceChildren(...filtradas.map(crearTarjeta));
}
function marcarContadores() {
  document.querySelectorAll('.contador').forEach((c) => {
    const activo = c.dataset.estado === fEstado.value;
    c.classList.toggle('activo', activo);
    c.setAttribute('aria-pressed', activo ? 'true' : 'false');
  });
}
document.querySelectorAll('.contador').forEach((b) => {
  b.addEventListener('click', () => {
    fEstado.value = fEstado.value === b.dataset.estado ? '' : b.dataset.estado;
    marcarContadores();
    dibujarLista();
  });
});
fUrgencia.addEventListener('change', dibujarLista);
fEstado.addEventListener('change', () => { marcarContadores(); dibujarLista(); });

// ---------- alerta de casos nuevos ----------
const btnAlerta = document.getElementById('btn-alerta');
btnAlerta.addEventListener('click', () => {
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  btnAlerta.textContent = '🔔 Alertas activas';
  btnAlerta.classList.replace('btn-outline-dark', 'btn-dark');
  pitar();
});

function pitar() {
  if (!audio) return;
  [0, 0.35, 0.7].forEach((t) => {
    const osc = audio.createOscillator();
    const vol = audio.createGain();
    osc.frequency.value = 880;
    vol.gain.value = 0.25;
    osc.connect(vol).connect(audio.destination);
    osc.start(audio.currentTime + t);
    osc.stop(audio.currentTime + t + 0.2);
  });
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

function revisarNuevas(solicitudes) {
  const codigos = new Set(solicitudes.map((s) => s.codigo));
  if (vistos) {
    const nuevas = solicitudes.filter((s) => !vistos.has(s.codigo));
    const altas = nuevas.filter((s) => s.urgencia === 'alta');
    const caja = document.getElementById('alerta-nueva');
    if (altas.length) {
      caja.textContent = 'URGENTE: ' + altas.map((s) =>
        `${s.codigo} (${ETIQUETA_TIPO[s.tipo] || s.tipo}, ${s.sector})`).join(' · ');
      caja.classList.remove('d-none');
      pitar();
    } else if (!solicitudes.some((s) => s.urgencia === 'alta' && s.estado === 'pendiente')) {
      caja.classList.add('d-none');
    }
  }
  vistos = codigos;
}

async function refrescar() {
  try {
    const [solicitudes, resumen] = await Promise.all([api('/api/solicitudes'), api('/api/resumen')]);
    document.getElementById('c-pendientes').textContent = resumen.pendientes;
    document.getElementById('c-atencion').textContent = resumen.en_atencion;
    document.getElementById('c-resueltas').textContent = resumen.resueltas;
    revisarNuevas(solicitudes);
    ultimas = solicitudes;
    dibujarLista();
  } catch (err) {
    if (err.message !== 'Sesión vencida') console.error('No se pudo actualizar el panel', err);
  }
}

const CLAVE_CAJA = 'redsos_caja_';
let mapaRescate = null;
let lineaRescate = null;
let pinCiudadano = null;
let pinBrigada = null;
let vigiaRescate = null;
let casoActivo = null;

function guardarCaja(s) {
  const ficha = {
    codigo: s.codigo,
    nombre: s.nombre || '',
    lat: s.latitud ?? s.lat,
    lng: s.longitud ?? s.lng,
    precision_metros: s.precision_metros,
    cuadrante: s.cuadrante,
    referencia: s.referencia || s.sector || '',
    sector: s.sector || '',
    detalle: s.detalle || '',
    tipo: s.tipo,
    urgencia: s.urgencia,
    timestamp: Date.now(),
  };
  localStorage.setItem(CLAVE_CAJA + ficha.codigo, JSON.stringify(ficha));
  localStorage.setItem('redsos_caja_activa', ficha.codigo);
  return ficha;
}

function leerCaja(codigo) {
  try { return JSON.parse(localStorage.getItem(CLAVE_CAJA + codigo) || 'null'); }
  catch (err) { return null; }
}

function textoMeta(ficha) {
  const partes = [ficha.codigo];
  if (ficha.nombre) partes.push(ficha.nombre);
  if (ficha.cuadrante) partes.push('Cuadrante ' + ficha.cuadrante);
  if (ficha.referencia) partes.push(ficha.referencia);
  if (ficha.precision_metros != null) partes.push('±' + Math.round(ficha.precision_metros) + ' m');
  return partes.join(' · ');
}

function asegurarMapaRescate(ficha) {
  const lat = Number(ficha.lat);
  const lng = Number(ficha.lng);
  const centro = Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : [-6.77, -79.84];
  if (!mapaRescate) {
    mapaRescate = L.map('mapa-rescate').setView(centro, 17);
    capaOffline().addTo(mapaRescate);
    RedSOSGeo.dibujarCuadricula(mapaRescate);
  }
  if (pinCiudadano) mapaRescate.removeLayer(pinCiudadano);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    pinCiudadano = L.marker(centro).addTo(mapaRescate);
    mapaRescate.setView(centro, 17);
  }
  setTimeout(() => mapaRescate.invalidateSize(), 80);
}

function moverBrigada(lat, lng) {
  if (!mapaRescate || !casoActivo) return;
  if (!pinBrigada) pinBrigada = L.circleMarker([lat, lng], { radius: 8, color: '#111', fillColor: '#facc15', fillOpacity: 1 }).addTo(mapaRescate);
  else pinBrigada.setLatLng([lat, lng]);
  const metaLat = Number(casoActivo.lat);
  const metaLng = Number(casoActivo.lng);
  const rumbo = document.getElementById('caja-rumbo');
  if (!Number.isFinite(metaLat) || !Number.isFinite(metaLng)) {
    rumbo.textContent = 'Sin punto en el mapa. Usa la referencia escrita.';
    return;
  }
  const metros = RedSOSGeo.haversine(lat, lng, metaLat, metaLng);
  const hacia = RedSOSGeo.rumbo(lat, lng, metaLat, metaLng);
  rumbo.textContent = 'A ' + RedSOSGeo.textoDistancia(metros) + ' — Dirección ' + hacia;
  const trazo = [[lat, lng], [metaLat, metaLng]];
  if (!lineaRescate) lineaRescate = L.polyline(trazo, { color: '#facc15', weight: 5 }).addTo(mapaRescate);
  else lineaRescate.setLatLngs(trazo);
}

function abrirCaja(ficha) {
  casoActivo = ficha;
  document.getElementById('caja-meta').textContent = textoMeta(ficha);
  document.getElementById('caja-rumbo').textContent = 'Calculando distancia…';
  document.getElementById('caja-negra').classList.remove('d-none');
  asegurarMapaRescate(ficha);
  if (Number.isFinite(Number(ficha.lat))) precargarTeselas(Number(ficha.lat), Number(ficha.lng)).catch(() => {});
  if (vigiaRescate != null) navigator.geolocation.clearWatch(vigiaRescate);
  if (!navigator.geolocation) {
    document.getElementById('caja-rumbo').textContent = 'Este celular no comparte el GPS.';
    return;
  }
  vigiaRescate = navigator.geolocation.watchPosition((pos) => {
    moverBrigada(pos.coords.latitude, pos.coords.longitude);
  }, () => {
    document.getElementById('caja-rumbo').textContent = 'Sin GPS del brigadista. El punto del ciudadano sigue en el mapa.';
  }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 });
}

function cerrarCaja() {
  if (vigiaRescate != null && navigator.geolocation) navigator.geolocation.clearWatch(vigiaRescate);
  vigiaRescate = null;
  document.getElementById('caja-negra').classList.add('d-none');
}

async function tomarCaso(s) {
  const ficha = guardarCaja(s);
  abrirCaja(ficha);
  document.getElementById('caja-modo').textContent = 'Guardado en el celular';
  try {
    const datos = await api('/api/sos/' + encodeURIComponent(s.codigo) + '/tomar', { method: 'POST', body: '{}' });
    const completa = guardarCaja(datos);
    casoActivo = completa;
    document.getElementById('caja-meta').textContent = textoMeta(completa);
    document.getElementById('caja-modo').textContent = 'Conectado al nodo';
    asegurarMapaRescate(completa);
  } catch (err) {
    document.getElementById('caja-modo').textContent = 'Modo Caja Negra (Sin conexión al nodo)';
    if (err.message && err.message !== 'Sesión vencida') {
      document.getElementById('caja-meta').textContent = textoMeta(ficha) + ' · ' + err.message;
    }
  }
}

document.getElementById('caja-volver').addEventListener('click', cerrarCaja);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// Al abrir la página: si ya hay sesión guardada, entrar directo
if (token()) mostrarPanel(); else mostrarLogin();
