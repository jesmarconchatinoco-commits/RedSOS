const form = document.getElementById('form');
const errorBox = document.getElementById('error');
const boton = document.getElementById('enviar');
const detalle = document.getElementById('detalle');
const resultadosCalle = document.getElementById('resultados-calle');
const btnAudio = document.getElementById('btn-audio');
const btnAudioArchivo = document.getElementById('btn-audio-archivo');
const estadoFoto = document.getElementById('estado-foto');
const estadoAudio = document.getElementById('estado-audio');
let dejarDeSeguir = null;
let coords = null;
let marcador = null;
let direccion = '';
let consultaDireccion = 0;
let direccionPendiente = Promise.resolve();
let origenPunto = '';
let precisionMetros = null;
let circulo = null;
let vigiaGps = null;
let ultimoGeo = null;
const iconoPin = L.divIcon({
  className: 'pin-real',
  html: '<span></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 26],
});
let fotoData = null;
let audioData = null;
let grabando = null;
let relojAudio = null;
let alTerminarAudio = null;
let descartarAudio = false;
const MAX_AUDIO = 45;

L.Icon.Default.mergeOptions({
  iconUrl: '/vendor/leaflet/images/marker-icon.png',
  iconRetinaUrl: '/vendor/leaflet/images/marker-icon-2x.png',
  shadowUrl: '/vendor/leaflet/images/marker-shadow.png',
});

const mapa = L.map('mapa-ciudadano').setView([-9.19, -75.02], 5);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap',
}).addTo(mapa);
RedSOSGeo.dibujarCuadricula(mapa);

function textoPunto() {
  const escrita = document.getElementById('buscar-calle').value.trim();
  return escrita || direccion;
}

function mostrarEstado() {
  const campo = document.getElementById('buscar-calle');
  if (direccion && document.activeElement !== campo) campo.value = direccion;
}

function aviso(texto) {
  resultadosCalle.replaceChildren();
  if (!texto) return;
  const p = document.createElement('p');
  p.className = 'pista mb-2';
  p.textContent = texto;
  resultadosCalle.append(p);
}

function pintarCirculo(lat, lng, metros) {
  if (circulo) mapa.removeLayer(circulo);
  circulo = L.circle([lat, lng], {
    radius: Math.max(Number(metros) || 0, 8),
    color: '#2563eb',
    weight: 1,
    fillColor: '#60a5fa',
    fillOpacity: 0.28,
  }).addTo(mapa);
}

function ocultarCirculo() {
  if (circulo) mapa.removeLayer(circulo);
  circulo = null;
}

function pedirDireccion(lat, lng) {
  const marca = ++consultaDireccion;
  direccionPendiente = (async () => {
    try {
      const r = await fetch('/api/direccion?lat=' + encodeURIComponent(lat) + '&lng=' + encodeURIComponent(lng));
      const datos = await r.json().catch(() => ({}));
      if (marca !== consultaDireccion) return;
      direccion = datos.direccion || '';
      ultimoGeo = { lat, lng };
    } catch (err) {
      if (marca !== consultaDireccion) return;
      direccion = '';
    }
    mostrarEstado();
    refrescar();
  })();
}

function asegurarMarcador(lat, lng) {
  if (!marcador) {
    marcador = L.marker([lat, lng], { draggable: true, autoPan: true, icon: iconoPin }).addTo(mapa);
    marcador.on('dragend', () => {
      if (vigiaGps != null) navigator.geolocation.clearWatch(vigiaGps);
      vigiaGps = null;
      origenPunto = 'manual';
      precisionMetros = null;
      ocultarCirculo();
      const p = marcador.getLatLng();
      coords = { latitud: p.lat, longitud: p.lng };
      mostrarEstado();
      pedirDireccion(p.lat, p.lng);
    });
  } else marcador.setLatLng([lat, lng]);
}

function ponerPunto(lat, lng, zoom, opciones) {
  const opts = opciones || {};
  coords = { latitud: lat, longitud: lng };
  if (opts.gps) {
    origenPunto = 'gps';
    precisionMetros = opts.precision;
    pintarCirculo(lat, lng, opts.precision);
  } else {
    origenPunto = 'manual';
    precisionMetros = null;
    ocultarCirculo();
  }
  asegurarMarcador(lat, lng);
  const zoomBajo = mapa.getZoom() < 16;
  const fuera = zoomBajo || !mapa.getBounds().pad(-0.2).contains([lat, lng]);
  if (opts.gps && fuera) {
    mapa.invalidateSize();
    mapa.setView([lat, lng], zoomBajo ? 17 : mapa.getZoom());
  } else if (!opts.gps && zoom) {
    mapa.setView([lat, lng], Math.max(zoom, mapa.getZoom() > 5 ? mapa.getZoom() : zoom));
  }
  mostrarEstado();
  const lejos = !ultimoGeo || RedSOSGeo.haversine(ultimoGeo.lat, ultimoGeo.lng, lat, lng) > 25;
  if (!opts.gps || lejos) {
    clearTimeout(ponerPunto.espera);
    ponerPunto.espera = setTimeout(() => pedirDireccion(lat, lng), opts.gps ? 700 : 250);
  }
  refrescar();
}

function limpiarPunto() {
  consultaDireccion += 1;
  clearTimeout(ponerPunto.espera);
  direccion = '';
  resultadosCalle.replaceChildren();
  const campo = document.getElementById('buscar-calle');
  if (campo) campo.value = '';
  coords = null;
  origenPunto = '';
  precisionMetros = null;
  ultimoGeo = null;
  ocultarCirculo();
  if (vigiaGps != null && navigator.geolocation) navigator.geolocation.clearWatch(vigiaGps);
  vigiaGps = null;
  if (marcador) {
    mapa.removeLayer(marcador);
    marcador = null;
  }
  mapa.setView([-9.19, -75.02], 5);
  mostrarEstado();
}

mapa.on('click', (e) => {
  if (vigiaGps != null) navigator.geolocation.clearWatch(vigiaGps);
  vigiaGps = null;
  ponerPunto(e.latlng.lat, e.latlng.lng, 17);
});

async function buscarCalle() {
  const campo = document.getElementById('buscar-calle');
  const q = campo.value.trim();
  resultadosCalle.replaceChildren();
  if (q.length < 3) {
    aviso('Escribe al menos 3 letras de tu calle.');
    return;
  }
  aviso('Buscando la calle…');
  try {
    const r = await fetch('/api/buscar?q=' + encodeURIComponent(q));
    const lista = await r.json();
    if (!r.ok) throw new Error(lista.error || 'No se pudo buscar.');
    if (!lista.length) {
      aviso('No encontré esa calle. Prueba con el distrito, por ejemplo Balta, Chiclayo.');
      return;
    }
    resultadosCalle.replaceChildren();
    lista.forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = item.direccion;
      b.addEventListener('click', () => {
        campo.value = item.direccion;
        resultadosCalle.replaceChildren();
        if (vigiaGps != null) navigator.geolocation.clearWatch(vigiaGps);
        vigiaGps = null;
        ponerPunto(item.lat, item.lng, 18);
      });
      resultadosCalle.append(b);
    });
  } catch (err) {
    aviso(err.message);
  }
}

document.getElementById('btn-buscar').addEventListener('click', buscarCalle);
document.getElementById('buscar-calle').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    buscarCalle();
  }
});

const PISTAS = {
  atencion_medica: 'Si hay riesgo de vida, marca prioridad alta.',
  rescate: 'Di cuántas personas y si están atrapadas o a la intemperie.',
  agua: '¿Cuántas personas y desde cuándo no hay agua?',
  alimentos: '¿Para cuántos y por cuántos días?',
  medicamentos: 'Si sabes el nombre del medicamento, agrégalo en el detalle.',
  otro: 'Cuéntanos con pocas palabras qué suministro hace falta.',
};
const EJEMPLOS = {
  atencion_medica: 'Ej: adulto mayor, golpe en la pierna, está consciente',
  rescate: 'Ej: dos personas en el segundo piso, no pueden bajar',
  agua: 'Ej: 4 personas, sin agua desde anoche',
  alimentos: 'Ej: familia de 3, comida para hoy',
  medicamentos: 'Ej: insulina, para un adulto',
  otro: 'Ej: frazadas para 2 niños',
};

function mostrarError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove('d-none');
}

function tipoElegido() {
  return form.querySelector('input[name="tipo"]:checked');
}
function urgenciaElegida() {
  return form.querySelector('input[name="urgencia"]:checked');
}

function marcarPaso(id, listo, activo) {
  const paso = document.getElementById(id);
  paso.classList.toggle('listo', listo);
  paso.classList.toggle('activo', activo);
}

function refrescar() {
  const tipo = tipoElegido();
  const punto = textoPunto();
  const nombre = document.getElementById('nombre').value.trim();
  const urgencia = urgenciaElegida();
  const pista = document.getElementById('pista-tipo');
  pista.textContent = tipo ? PISTAS[tipo.value] : '';
  if (tipo) detalle.placeholder = EJEMPLOS[tipo.value];
  const critica = tipo && (tipo.value === 'atencion_medica' || tipo.value === 'rescate');
  document.getElementById('pista-urgencia').textContent = critica && !urgencia
    ? 'Si hay riesgo de vida, marca prioridad alta.'
    : 'Alta: vida en riesgo. Media: hace falta pronto. Baja: puede esperar.';

  marcarPaso('paso-nombre', nombre.length >= 2, nombre.length < 2);
  marcarPaso('paso-tipo', !!tipo, nombre.length >= 2 && !tipo);
  marcarPaso('paso-sector', !!coords, !!tipo && !coords);
  marcarPaso('paso-urgencia', !!urgencia, !!coords && !urgencia);

  const resumen = document.getElementById('resumen-vivo');
  const partes = [];
  if (nombre) partes.push('👤 ' + nombre);
  if (tipo) partes.push((ICONO_TIPO[tipo.value] || '') + ' ' + (ETIQUETA_TIPO[tipo.value] || tipo.value));
  if (punto) partes.push('📍 ' + punto);
  if (coords) partes.push('Cuadrante ' + RedSOSGeo.coordsToQuadrant(coords.latitud, coords.longitud));
  if (urgencia) partes.push((ICONO_URGENCIA[urgencia.value] || '') + ' ' + urgencia.value.charAt(0).toUpperCase() + urgencia.value.slice(1));
  if (fotoData) partes.push('📷 Foto');
  if (audioData) partes.push('🎤 Audio');
  const completo = nombre.length >= 2 && tipo && coords && urgencia;
  resumen.classList.toggle('listo', !!completo);
  resumen.textContent = completo
    ? 'Listo para enviar: ' + partes.join(' · ')
    : (partes.join(' · ') || 'Escribe tu nombre para empezar.');
}

form.addEventListener('change', refrescar);
detalle.addEventListener('input', () => {
  document.getElementById('cuenta').textContent = String(detalle.value.length);
});
document.getElementById('nombre').addEventListener('input', refrescar);

document.getElementById('btn-ubicacion').addEventListener('click', () => {
  if (!navigator.geolocation) {
    aviso('Este celular no puede compartir el GPS. Toca el mapa o escribe la calle.');
    return;
  }
  if (vigiaGps != null) navigator.geolocation.clearWatch(vigiaGps);
  origenPunto = 'gps';
  aviso('Buscando el GPS…');
  vigiaGps = navigator.geolocation.watchPosition((pos) => {
    if (origenPunto !== 'gps') return;
    aviso('');
    ponerPunto(pos.coords.latitude, pos.coords.longitude, 17, { gps: true, precision: pos.coords.accuracy });
  }, () => {
    if (vigiaGps != null) navigator.geolocation.clearWatch(vigiaGps);
    vigiaGps = null;
    aviso('No se pudo usar el GPS. Toca el mapa o escribe la calle.');
  }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 });
});

function blobADataUrl(blob) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(lector.result);
    lector.onerror = () => reject(new Error('No se pudo leer el audio.'));
    lector.readAsDataURL(blob);
  });
}

function comprimirImagen(archivo) {
  return new Promise((resolve, reject) => {
    if (!archivo.type.startsWith('image/')) {
      reject(new Error('Elige una foto.'));
      return;
    }
    if (archivo.size > 12 * 1024 * 1024) {
      reject(new Error('Esa foto es demasiado pesada.'));
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(archivo);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const max = 1280;
      const escala = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * escala));
      const h = Math.max(1, Math.round(img.height * escala));
      const lienzo = document.createElement('canvas');
      lienzo.width = w;
      lienzo.height = h;
      lienzo.getContext('2d').drawImage(img, 0, 0, w, h);
      resolve(lienzo.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo leer esa foto. Prueba con otra.'));
    };
    img.src = url;
  });
}

function mostrarAudio(dataUrl) {
  audioData = dataUrl;
  const previo = document.getElementById('audio-previo');
  previo.src = dataUrl;
  previo.classList.remove('d-none');
  document.getElementById('btn-eliminar-audio').classList.remove('d-none');
  estadoAudio.textContent = '';
  refrescar();
}

function pararReloj() {
  clearInterval(relojAudio);
  relojAudio = null;
  btnAudio.querySelector('.etiqueta').textContent = 'Audio';
  btnAudio.classList.remove('btn-grabando');
}

document.getElementById('btn-foto').addEventListener('click', () => {
  document.getElementById('foto').click();
});

document.getElementById('foto').addEventListener('change', async () => {
  const archivo = document.getElementById('foto').files[0];
  if (!archivo) return;
  try {
    fotoData = await comprimirImagen(archivo);
    const previa = document.getElementById('foto-previa');
    previa.src = fotoData;
    previa.classList.remove('d-none');
    document.getElementById('btn-eliminar-foto').classList.remove('d-none');
    estadoFoto.textContent = '';
    refrescar();
  } catch (err) {
    fotoData = null;
    estadoFoto.textContent = err.message;
    refrescar();
  }
});

btnAudio.addEventListener('click', async () => {
  if (grabando && grabando.state === 'recording') {
    grabando.stop();
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
    btnAudioArchivo.classList.remove('d-none');
    estadoAudio.textContent = 'Este celular no deja grabar en esta página. Puedes elegir un audio ya grabado.';
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const opciones = {};
    if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) opciones.mimeType = 'audio/webm;codecs=opus';
    else if (MediaRecorder.isTypeSupported('audio/mp4')) opciones.mimeType = 'audio/mp4';
    grabando = new MediaRecorder(stream, opciones);
    const trozos = [];
    grabando.ondataavailable = (ev) => { if (ev.data.size) trozos.push(ev.data); };
    grabando.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      pararReloj();
      const tipoGrabacion = (grabando && grabando.mimeType) || 'audio/webm';
      grabando = null;
      if (descartarAudio) {
        descartarAudio = false;
      } else if (new Blob(trozos).size < 800) {
        estadoAudio.textContent = 'El audio quedó vacío. Intenta grabar de nuevo.';
      } else {
        mostrarAudio(await blobADataUrl(new Blob(trozos, { type: tipoGrabacion })));
      }
      if (alTerminarAudio) {
        const listo = alTerminarAudio;
        alTerminarAudio = null;
        listo();
      }
    };
    grabando.start();
    let segundos = 0;
    btnAudio.querySelector('.etiqueta').textContent = 'Parar';
    btnAudio.classList.add('btn-grabando');
    estadoAudio.textContent = 'Grabando… explica lo que está pasando.';
    relojAudio = setInterval(() => {
      segundos += 1;
      btnAudio.querySelector('.etiqueta').textContent = segundos + ' s';
      if (segundos >= MAX_AUDIO && grabando && grabando.state === 'recording') grabando.stop();
    }, 1000);
  } catch (err) {
    btnAudioArchivo.classList.remove('d-none');
    estadoAudio.textContent = 'No se pudo usar el micrófono. Puedes elegir un audio ya grabado.';
  }
});

btnAudioArchivo.addEventListener('click', () => {
  document.getElementById('audio-archivo').click();
});

document.getElementById('audio-archivo').addEventListener('change', async () => {
  const archivo = document.getElementById('audio-archivo').files[0];
  if (!archivo) return;
  if (archivo.size > 2500 * 1024) {
    estadoAudio.textContent = 'Ese audio pesa demasiado. Graba uno más corto.';
    return;
  }
  try {
    mostrarAudio(await blobADataUrl(archivo));
  } catch (err) {
    estadoAudio.textContent = err.message;
  }
});

function cerrarAudio() {
  if (!grabando || grabando.state !== 'recording') return Promise.resolve();
  return new Promise((resolve) => {
    alTerminarAudio = resolve;
    grabando.stop();
  });
}

function quitarFoto() {
  fotoData = null;
  document.getElementById('foto').value = '';
  const previa = document.getElementById('foto-previa');
  previa.classList.add('d-none');
  previa.removeAttribute('src');
  document.getElementById('btn-eliminar-foto').classList.add('d-none');
  estadoFoto.textContent = '';
  refrescar();
}

function quitarAudio() {
  if (grabando && grabando.state === 'recording') {
    descartarAudio = true;
    alTerminarAudio = null;
    grabando.stop();
  }
  pararReloj();
  grabando = null;
  audioData = null;
  document.getElementById('audio-archivo').value = '';
  const previo = document.getElementById('audio-previo');
  previo.pause();
  previo.classList.add('d-none');
  previo.removeAttribute('src');
  document.getElementById('btn-eliminar-audio').classList.add('d-none');
  estadoAudio.textContent = '';
  refrescar();
}

function limpiarMedios() {
  quitarFoto();
  quitarAudio();
  btnAudioArchivo.classList.add('d-none');
}

document.getElementById('btn-eliminar-foto').addEventListener('click', quitarFoto);
document.getElementById('btn-eliminar-audio').addEventListener('click', quitarAudio);

document.getElementById('otra').addEventListener('click', () => {
  if (dejarDeSeguir) dejarDeSeguir();
  form.reset();
  limpiarPunto();
  limpiarMedios();
  document.getElementById('cuenta').textContent = '0';
  refrescar();
  boton.disabled = false;
  document.getElementById('confirmacion').classList.add('d-none');
  form.classList.remove('d-none');
  mapa.invalidateSize();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.classList.add('d-none');

  const tipo = tipoElegido();
  const urgencia = urgenciaElegida();

  const nombre = document.getElementById('nombre').value.trim();
  if (nombre.length < 2) return mostrarError('Escribe tu nombre.');
  if (!tipo) return mostrarError('Elige el tipo de ayuda.');
  if (!coords) return mostrarError('Marca el punto en el mapa. Si el GPS falla, toca el mapa.');
  if (!urgencia) return mostrarError('Indica la prioridad.');

  boton.disabled = true;
  try {
    await direccionPendiente;
    const sector = textoPunto();
    await cerrarAudio();
    const texto = detalle.value.trim();
    const r = await fetch('/api/solicitudes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo: tipo.value, nombre, sector, urgencia: urgencia.value, detalle: texto,
        latitud: coords.latitud,
        longitud: coords.longitud,
        precision_metros: origenPunto === 'gps' ? precisionMetros : null,
        foto: fotoData,
        audio: audioData,
      }),
    });
    const datos = await r.json().catch(() => ({}));
    if (r.status === 413) throw new Error('La foto o el audio pesan demasiado.');
    if (!r.ok) throw new Error(datos.error || 'No se pudo enviar.');

    guardarCodigo(datos.codigo);
    guardarSector(datos.sector || sector);
    document.getElementById('codigo').textContent = datos.codigo;
    form.classList.add('d-none');
    document.getElementById('confirmacion').classList.remove('d-none');
    if (dejarDeSeguir) dejarDeSeguir();
    dejarDeSeguir = seguirSolicitud(datos.codigo, (s, err) => {
      if (!err) llenarCaso(document.getElementById('caso'), s);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    mostrarError(err.message);
    boton.disabled = false;
  }
});

refrescar();
setTimeout(() => mapa.invalidateSize(), 0);
