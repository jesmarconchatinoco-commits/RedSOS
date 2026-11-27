// Controlador: recibe la petición HTTP y pide los datos al modelo.
const solicitud = require('../modelo/solicitud');
const adjunto = require('./adjunto');
const direccion = require('./direccion');
const geo = require('../vista/js/geo');

const TIPOS = ['atencion_medica', 'rescate', 'agua', 'alimentos', 'medicamentos', 'persona_herida', 'otro'];
const URGENCIAS = ['alta', 'media', 'baja'];

function pareceCoordenada(texto) {
  return /^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(texto);
}

async function crear(req, res) {
  const tipo = String(req.body.tipo || '').trim();
  let sector = String(req.body.sector || '').trim();
  const urgencia = String(req.body.urgencia || '').trim();
  const detalle = String(req.body.detalle || '').trim().slice(0, 300);

  const nombre = String(req.body.nombre || '').trim().slice(0, 80);
  if (nombre.length < 2) return res.status(400).json({ error: 'Escribe tu nombre.' });
  if (!TIPOS.includes(tipo)) return res.status(400).json({ error: 'Elige el tipo de ayuda.' });
  if (!URGENCIAS.includes(urgencia)) return res.status(400).json({ error: 'Indica la prioridad.' });

  const referencia = String(req.body.referencia || '').trim().slice(0, 160);

  const lat = req.body.latitud ?? req.body.lat;
  const lng = req.body.longitud ?? req.body.lng;
  const latitud = lat == null || lat === '' || !Number.isFinite(Number(lat)) || Number(lat) < -90 || Number(lat) > 90 ? null : Number(lat);
  const longitud = lng == null || lng === '' || !Number.isFinite(Number(lng)) || Number(lng) < -180 || Number(lng) > 180 ? null : Number(lng);
  const precisionCruda = req.body.precision_metros;
  const precision = precisionCruda == null || precisionCruda === '' ? null : Number(precisionCruda);
  const precision_metros = Number.isFinite(precision) && precision >= 0 && precision < 100000 ? precision : null;
  const cuadrante = latitud != null && longitud != null ? geo.coordsToQuadrant(latitud, longitud) : null;

  if (latitud != null && longitud != null && (!sector || pareceCoordenada(sector))) {
    try {
      sector = await direccion.buscar(latitud, longitud) || sector;
    } catch (err) {
      sector = sector;
    }
  }
  if (!sector) sector = referencia;
  if (!sector && latitud == null) {
    return res.status(400).json({ error: 'Indica tu ubicación en el mapa.' });
  }
  if (!sector) sector = cuadrante || 'Ubicación en el mapa';
  if (sector.length > 120) sector = sector.slice(0, 117).trim() + '…';

  const medios = adjunto.preparar(req.body);
  if (medios.error) return res.status(400).json({ error: medios.error });

  const creada = await solicitud.crear({
    tipo, sector, urgencia, detalle, latitud, longitud,
    precision_metros, cuadrante, referencia, senial_auxilio_activa: 0, nombre,
  });
  const conMedios = await adjunto.guardar(creada.codigo, medios);
  res.status(201).json(conMedios || creada);
}

async function listar(req, res) {
  res.json(await solicitud.listar());
}

async function consultar(req, res) {
  const s = await solicitud.buscarPorCodigo(String(req.params.codigo).toUpperCase());
  if (!s) return res.status(404).json({ error: 'No encontramos ese código.' });
  res.json({
    codigo: s.codigo,
    nombre: s.nombre || '',
    tipo: s.tipo,
    sector: s.sector,
    urgencia: s.urgencia,
    estado: s.estado,
    creada_en: s.creada_en,
  });
}

async function actualizar(req, res) {
  const codigo = String(req.params.codigo).toUpperCase();
  const accion = String(req.body.accion || '');
  const s = await solicitud.buscarPorCodigo(codigo);
  if (!s) return res.status(404).json({ error: 'No existe esa solicitud.' });

  if (accion === 'tomar') {
    if (s.estado !== 'pendiente') {
      return res.status(409).json({
        error: `Esta solicitud ya la tomó ${s.asignado_a || 'otro brigadista'}.`,
      });
    }
    return res.json(await solicitud.actualizar(codigo, 'en_atencion', req.brigadista.nombre));
  }
  if (accion === 'resolver') {
    if (s.estado !== 'en_atencion') {
      return res.status(409).json({ error: 'Solo se puede resolver una solicitud en atención.' });
    }
    return res.json(await solicitud.actualizar(codigo, 'resuelta', s.asignado_a));
  }
  if (accion === 'reabrir') {
    if (s.estado === 'pendiente') {
      return res.status(409).json({ error: 'La solicitud ya está pendiente.' });
    }
    return res.json(await solicitud.actualizar(codigo, 'pendiente', null));
  }
  res.status(400).json({ error: 'Acción no válida.' });
}

async function resumen(req, res) {
  res.json(await solicitud.resumen());
}

function codigoDe(req) {
  return String(req.params.codigo || '').toUpperCase();
}

function ficha(s) {
  return {
    codigo: s.codigo,
    nombre: s.nombre || '',
    tipo: s.tipo,
    sector: s.sector,
    urgencia: s.urgencia,
    estado: s.estado,
    detalle: s.detalle || '',
    creada_en: s.creada_en,
    asignado_a: s.asignado_a || null,
    lat: s.latitud,
    lng: s.longitud,
    latitud: s.latitud,
    longitud: s.longitud,
    precision_metros: s.precision_metros,
    cuadrante: s.cuadrante,
    referencia: s.referencia,
    senial_auxilio_activa: s.senial_auxilio_activa ? 1 : 0,
  };
}

async function consultarSos(req, res) {
  const s = await solicitud.buscarPorCodigo(codigoDe(req));
  if (!s) return res.status(404).json({ error: 'No encontramos ese código.' });
  res.json(ficha(s));
}

async function senial(req, res) {
  const s = await solicitud.buscarPorCodigo(codigoDe(req));
  if (!s) return res.status(404).json({ error: 'No encontramos ese código.' });
  const activa = !(req.body.activa === false || req.body.activa === 0 || req.body.activa === '0');
  res.json(ficha(await solicitud.ponerSenial(s.codigo, activa)));
}

async function tomar(req, res) {
  const s = await solicitud.buscarPorCodigo(codigoDe(req));
  if (!s) return res.status(404).json({ error: 'No existe esa solicitud.' });
  if (s.estado !== 'pendiente') {
    return res.status(409).json({
      error: `Esta solicitud ya la tomó ${s.asignado_a || 'otro brigadista'}.`,
    });
  }
  const tomada = await solicitud.actualizar(s.codigo, 'en_atencion', req.brigadista.nombre);
  res.json(ficha(tomada));
}

module.exports = { crear, listar, consultar, actualizar, resumen, consultarSos, senial, tomar };
