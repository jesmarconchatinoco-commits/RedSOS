// Guarda y entrega la foto y el audio de una solicitud.
// Los archivos viven en la laptop. Solo un brigadista con sesión puede abrirlos.
const fs = require('fs');
const path = require('path');
const solicitud = require('../modelo/solicitud');

const dir = path.join(__dirname, '..', 'data', 'adjuntos');
fs.mkdirSync(dir, { recursive: true });

const FOTO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const AUDIO = {
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/3gpp': '3gp',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
};
const MIME = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', '3gp': 'audio/3gpp', mp3: 'audio/mpeg', wav: 'audio/wav',
};

function firmaValida(buf, ext) {
  const texto = (a, b) => buf.length >= b && buf.subarray(a, b).toString('latin1');
  if (ext === 'jpg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (ext === 'png') return texto(0, 4) === '\x89PNG';
  if (ext === 'webp') return texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP';
  if (ext === 'webm') return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  if (ext === 'ogg') return texto(0, 4) === 'OggS';
  if (ext === 'wav') return texto(0, 4) === 'RIFF' && texto(8, 12) === 'WAVE';
  if (ext === 'mp3') return texto(0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  if (ext === 'm4a' || ext === '3gp') return texto(4, 8) === 'ftyp';
  return false;
}

function leerDataUrl(valor, permitidos, maxBytes, nombre) {
  const texto = String(valor || '');
  if (!texto) return null;
  const m = /^data:([^;,]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\r\n]+)$/.exec(texto);
  if (!m) return { error: nombre + ' no se pudo leer.' };
  const ext = permitidos[m[1].toLowerCase()];
  if (!ext) return { error: nombre + ' tiene un formato que no se puede guardar.' };
  const buf = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
  if (buf.length < 32) return { error: nombre + ' no tiene contenido. Elige otro archivo.' };
  if (buf.length > maxBytes) return { error: nombre + ' pesa demasiado.' };
  if (!firmaValida(buf, ext)) return { error: nombre + ' no parece un archivo válido.' };
  return { ext, buf };
}

function escribir(codigo, cual, archivo) {
  const nombre = codigo + '-' + cual + '.' + archivo.ext;
  fs.writeFileSync(path.join(dir, nombre), archivo.buf);
  return nombre;
}

function preparar(body) {
  const foto = leerDataUrl(body.foto, FOTO, 1500 * 1024, 'La foto');
  const audio = leerDataUrl(body.audio, AUDIO, 2500 * 1024, 'El audio');
  if (foto && foto.error) return foto;
  if (audio && audio.error) return audio;
  return { foto, audio };
}

function armarMedio(codigo, cual, archivo) {
  if (!archivo) return null;
  const nombre = escribir(codigo, cual, archivo);
  return { nombre, tipo: MIME[archivo.ext] || 'application/octet-stream', datos: archivo.buf };
}

async function guardar(codigo, medios) {
  const foto = armarMedio(codigo, 'foto', medios.foto);
  const audio = armarMedio(codigo, 'audio', medios.audio);
  if (!foto && !audio) return null;
  return solicitud.guardarMedios(codigo, foto, audio);
}

async function enviar(req, res) {
  const codigo = String(req.params.codigo || '').toUpperCase();
  const cual = req.params.cual;
  if (!/^RS-\d{1,8}$/.test(codigo) || (cual !== 'foto' && cual !== 'audio')) {
    return res.status(404).json({ error: 'No encontrado.' });
  }
  const medio = await solicitud.leerMedio(codigo, cual);
  if (medio && medio.datos) {
    res.type(medio.tipo || 'application/octet-stream');
    return res.send(medio.datos);
  }
  const nombre = medio && medio.nombre;
  if (!nombre || path.basename(nombre) !== nombre) {
    return res.status(404).json({ error: 'No encontrado.' });
  }
  const archivo = path.join(dir, nombre);
  if (!fs.existsSync(archivo)) return res.status(404).json({ error: 'No encontrado.' });
  res.type(MIME[path.extname(nombre).slice(1)] || 'application/octet-stream');
  res.sendFile(archivo);
}

module.exports = { preparar, guardar, enviar };
