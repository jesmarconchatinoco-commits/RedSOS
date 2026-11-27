// Convierte un punto del mapa en una calle y una ciudad.
// Usa el geocodificador gratuito de OpenStreetMap. La laptop necesita Internet.
const cache = new Map();

function recortar(texto) {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  if (limpio.length <= 120) return limpio;
  return limpio.slice(0, 117).trim() + '…';
}

function armar(datos) {
  const a = datos.address || {};
  const via = a.road || a.pedestrian || a.footway || a.residential || a.path || '';
  const numero = a.house_number || '';
  const calle = [via, numero].filter(Boolean).join(' ').trim();
  const zona = a.neighbourhood || a.suburb || a.quarter || a.hamlet || a.village || '';
  const ciudad = a.city || a.town || a.city_district || a.municipality || a.county || a.state || '';
  const partes = [];
  if (calle) partes.push(calle);
  else if (datos.name) partes.push(datos.name);
  if (zona && zona !== calle) partes.push(zona);
  if (ciudad && ciudad !== zona && ciudad !== calle) partes.push(ciudad);
  if (partes.length) return recortar(partes.join(', '));
  return recortar(String(datos.display_name || '').split(',').slice(0, 3).join(','));
}

async function buscar(lat, lng) {
  const clave = Number(lat).toFixed(5) + ',' + Number(lng).toFixed(5);
  if (cache.has(clave)) return cache.get(clave);
  const url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=es&zoom=18'
    + '&lat=' + encodeURIComponent(lat) + '&lon=' + encodeURIComponent(lng);
  const r = await fetch(url, {
    headers: {
      'User-Agent': 'RedSOS/1.0 (emergencia local academica)',
      'Accept-Language': 'es',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('No se pudo leer la dirección.');
  const direccion = armar(await r.json());
  if (direccion) cache.set(clave, direccion);
  return direccion;
}

async function consultar(req, res) {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ error: 'El punto del mapa no es válido.' });
  }
  try {
    const direccion = await buscar(lat, lng);
    if (!direccion) return res.status(404).json({ error: 'No se encontró una calle para ese punto.' });
    res.json({ direccion });
  } catch (err) {
    res.status(503).json({ error: 'No se pudo leer la calle. Revisa si la laptop tiene Internet.' });
  }
}

async function buscarTexto(texto) {
  const q = String(texto || '').trim().slice(0, 120);
  if (q.length < 3) return [];
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5'
    + '&countrycodes=pe&accept-language=es&q=' + encodeURIComponent(q);
  const r = await fetch(url, {
    headers: {
      'User-Agent': 'RedSOS/1.0 (emergencia local academica)',
      'Accept-Language': 'es',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('No se pudo buscar la calle.');
  const lista = await r.json();
  return (Array.isArray(lista) ? lista : []).map((item) => ({
    direccion: armar(item),
    lat: Number(item.lat),
    lng: Number(item.lon),
  })).filter((item) => item.direccion && Number.isFinite(item.lat) && Number.isFinite(item.lng));
}

async function sugerencias(req, res) {
  try {
    res.json(await buscarTexto(req.query.q));
  } catch (err) {
    res.status(503).json({ error: 'No se pudo buscar la calle. Revisa si la laptop tiene Internet.' });
  }
}

module.exports = { buscar, consultar, sugerencias };
