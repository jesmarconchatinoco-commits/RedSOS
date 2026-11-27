// Modelo: sesiones de brigadistas en memoria.
// Si se reinicia el servidor, hay que volver a entrar.
const crypto = require('crypto');

const sesiones = new Map();
const DURACION_SESION = 12 * 60 * 60 * 1000;

function crear(brigadista) {
  const token = crypto.randomBytes(24).toString('hex');
  sesiones.set(token, {
    usuario: brigadista.usuario,
    nombre: brigadista.nombre,
    exp: Date.now() + DURACION_SESION,
  });
  return { token, nombre: brigadista.nombre };
}

function obtener(token) {
  const sesion = sesiones.get(token);
  if (!sesion || sesion.exp < Date.now()) {
    sesiones.delete(token);
    return null;
  }
  return sesion;
}

function eliminar(token) {
  sesiones.delete(token);
}

module.exports = { crear, obtener, eliminar };
