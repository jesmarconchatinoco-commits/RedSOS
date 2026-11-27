// Utilidades compartidas
const ETIQUETA_TIPO = {
  atencion_medica: 'Atención médica', rescate: 'Rescate',
  agua: 'Agua', alimentos: 'Alimentos', medicamentos: 'Medicamentos',
  persona_herida: 'Atención médica', otro: 'Otro',
};
const ICONO_TIPO = {
  atencion_medica: '🩺', rescate: '🆘', agua: '💧', alimentos: '🍞',
  medicamentos: '💊', persona_herida: '🩺', otro: '📦',
};
const ICONO_URGENCIA = { alta: '🚨', media: '⚠️', baja: '✅' };
const ETIQUETA_ESTADO = {
  pendiente: 'Pendiente', en_atencion: 'En atención', resuelta: 'Resuelta',
};
const MENSAJE_ESTADO = {
  pendiente: 'Recibimos tu pedido. Un brigadista lo verá pronto.',
  en_atencion: 'Un brigadista ya está atendiendo tu pedido.',
  resuelta: 'Tu pedido fue marcado como resuelto. Si aún necesitas algo, puedes pedir de nuevo.',
};
const COLOR_ESTADO_CIUDADANO = {
  pendiente: 'text-bg-secondary',
  en_atencion: 'text-bg-primary',
  resuelta: 'text-bg-success',
};

const CLAVE_CODIGO = 'redsos_codigo_ciudadano';
const CLAVE_SECTOR = 'redsos_sector';

function guardarCodigo(codigo) {
  localStorage.setItem(CLAVE_CODIGO, codigo);
}
function leerCodigo() {
  return localStorage.getItem(CLAVE_CODIGO) || '';
}
function guardarSector(sector) {
  localStorage.setItem(CLAVE_SECTOR, sector);
}
function leerSector() {
  return localStorage.getItem(CLAVE_SECTOR) || '';
}

async function consultarSolicitud(codigo) {
  const r = await fetch('/api/solicitudes/' + encodeURIComponent(codigo));
  const s = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(s.error || 'No encontramos ese código.');
  return s;
}

function llenarCaso(raiz, s) {
  raiz.classList.remove('d-none');
  raiz.querySelector('[data-codigo]').textContent = s.codigo;
  const nombre = raiz.querySelector('[data-nombre]');
  if (nombre) nombre.textContent = s.nombre || '';
  raiz.querySelector('[data-tipo]').textContent =
    (ICONO_TIPO[s.tipo] ? ICONO_TIPO[s.tipo] + ' ' : '') + (ETIQUETA_TIPO[s.tipo] || s.tipo);
  raiz.querySelector('[data-sector]').textContent = s.sector;
  const urgencia = raiz.querySelector('[data-urgencia]');
  const nombreUrgencia = s.urgencia.charAt(0).toUpperCase() + s.urgencia.slice(1);
  urgencia.textContent = (ICONO_URGENCIA[s.urgencia] ? ICONO_URGENCIA[s.urgencia] + ' ' : '') + nombreUrgencia;
  urgencia.className = 'badge badge-' + s.urgencia;
  const estado = raiz.querySelector('[data-estado]');
  estado.textContent = ETIQUETA_ESTADO[s.estado] || s.estado;
  estado.className = 'badge estado-vivo ' + (COLOR_ESTADO_CIUDADANO[s.estado] || 'text-bg-secondary');
  raiz.querySelector('[data-mensaje]').textContent = MENSAJE_ESTADO[s.estado] || '';
}

function seguirSolicitud(codigo, alRecibir, cadaMs = 4000) {
  let activo = true;
  async function tick() {
    if (!activo || document.visibilityState === 'hidden') return;
    try {
      alRecibir(await consultarSolicitud(codigo), null);
    } catch (err) {
      alRecibir(null, err);
    }
  }
  tick();
  const timer = setInterval(tick, cadaMs);
  return () => { activo = false; clearInterval(timer); };
}

// Muestra "Modo sin Internet" o "Con Internet" en la insignia de la barra
async function actualizarInsignia() {
  const el = document.getElementById('insignia-red');
  if (!el) return;
  try {
    const r = await fetch('/api/estado');
    const { internet } = await r.json();
    el.textContent = internet ? 'Con Internet' : 'Modo sin Internet';
    el.className = 'badge ' + (internet ? 'text-bg-success' : 'text-bg-warning');
  } catch {
    el.textContent = 'Sin conexión al servidor';
    el.className = 'badge text-bg-danger';
  }
}
actualizarInsignia();
setInterval(actualizarInsignia, 15000);
