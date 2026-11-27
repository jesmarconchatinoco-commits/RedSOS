const form = document.getElementById('form');
const resultado = document.getElementById('resultado');
const error = document.getElementById('error');
const campo = document.getElementById('codigo');
const botonBaliza = document.getElementById('btn-baliza');
const baliza = crearBaliza();
let codigoActual = '';
let dejarDeSeguir = null;
let sonidoPedido = false;
let estadoAnterior = '';

function pintar(s) {
  llenarCaso(resultado, s);
  const ref = resultado.querySelector('[data-referencia]');
  if (ref) {
    ref.textContent = s.referencia || '';
    ref.parentElement.classList.toggle('d-none', !s.referencia);
  }
  const cuad = resultado.querySelector('[data-cuadrante]');
  if (cuad) {
    const precision = s.precision_metros != null ? ' · ±' + Math.round(s.precision_metros) + ' m' : '';
    cuad.textContent = (s.cuadrante || 'Sin cuadrante') + precision;
  }
  if (s.estado === 'en_atencion' && estadoAnterior !== 'en_atencion') {
    baliza.iniciar();
    sonidoPedido = true;
    botonBaliza.textContent = 'Detener señal';
  }
  estadoAnterior = s.estado;
}

async function leer(codigo) {
  const r = await fetch('/api/sos/' + encodeURIComponent(codigo));
  const s = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(s.error || 'No encontramos ese código.');
  return s;
}

function mostrar(codigo) {
  error.classList.add('d-none');
  codigoActual = codigo.toUpperCase();
  estadoAnterior = '';
  if (dejarDeSeguir) dejarDeSeguir();
  let activo = true;
  async function tick() {
    if (!activo || document.visibilityState === 'hidden') return;
    try {
      const s = await leer(codigoActual);
      error.classList.add('d-none');
      pintar(s);
      guardarCodigo(s.codigo);
    } catch (err) {
      resultado.classList.add('d-none');
      error.textContent = err.message;
      error.classList.remove('d-none');
    }
  }
  tick();
  const timer = setInterval(tick, 4000);
  dejarDeSeguir = () => { activo = false; clearInterval(timer); };
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  baliza.preparar();
  const codigo = campo.value.trim();
  if (!codigo) return;
  mostrar(codigo);
});

botonBaliza.addEventListener('click', async () => {
  baliza.preparar();
  if (baliza.activa()) {
    await baliza.detener();
    sonidoPedido = false;
    botonBaliza.textContent = 'Activar señal de auxilio';
  } else {
    await baliza.iniciar();
    sonidoPedido = true;
    botonBaliza.textContent = 'Detener señal';
  }
  if (!codigoActual) return;
  try {
    await fetch('/api/sos/' + encodeURIComponent(codigoActual) + '/senial', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activa: sonidoPedido }),
    });
  } catch (err) {
    error.textContent = 'La señal suena en este celular. El nodo no recibió el aviso.';
    error.classList.remove('d-none');
  }
});

const guardado = leerCodigo();
if (guardado) {
  campo.value = guardado;
  mostrar(guardado);
}
