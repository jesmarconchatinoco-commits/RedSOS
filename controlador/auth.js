// Controlador: entrada y salida de los brigadistas.
const brigadista = require('../modelo/brigadista');
const sesion = require('../modelo/sesion');

function requiereBrigadista(req, res, next) {
  const cabecera = req.get('authorization') || '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : '';
  const activa = sesion.obtener(token);
  if (!activa) {
    return res.status(401).json({ error: 'Inicia sesión como brigadista.' });
  }
  req.token = token;
  req.brigadista = activa;
  next();
}

async function login(req, res) {
  const usuario = String(req.body.usuario || '').trim().toLowerCase();
  const clave = String(req.body.clave || '');
  const b = await brigadista.buscar(usuario);
  if (!b || !brigadista.verificarClave(clave, b.clave_hash)) {
    await new Promise((r) => setTimeout(r, 500));
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }
  res.json(sesion.crear(b));
}

function logout(req, res) {
  sesion.eliminar(req.token);
  res.json({ ok: true });
}

function cuenta(body) {
  const usuario = String(body.usuario || '').trim().toLowerCase();
  const clave = String(body.clave || '');
  if (!/^[a-z0-9._-]{3,20}$/.test(usuario)) {
    return { error: 'El usuario lleva de 3 a 20 letras o números, sin espacios. Ejemplo: ana.lopez' };
  }
  if (clave.length < 6) return { error: 'La contraseña debe tener al menos 6 caracteres.' };
  if (clave.length > 80) return { error: 'La contraseña es demasiado larga.' };
  return { usuario, clave };
}

async function registrar(req, res) {
  const nombre = String(req.body.nombre || '').trim().slice(0, 80);
  const datos = cuenta(req.body);
  if (datos.error) return res.status(400).json({ error: datos.error });
  if (nombre.length < 2) return res.status(400).json({ error: 'Escribe tu nombre para que el equipo sepa quién atiende.' });
  let creado = null;
  try {
    creado = await brigadista.registrar(datos.usuario, nombre, datos.clave);
  } catch (err) {
    creado = null;
  }
  if (!creado) {
    return res.status(409).json({ error: 'Ese usuario ya existe. Elige otro o entra con el que ya tienes.' });
  }
  res.status(201).json(sesion.crear(creado));
}

async function recuperar(req, res) {
  const datos = cuenta(req.body);
  if (datos.error) return res.status(400).json({ error: datos.error });
  if (!(await brigadista.cambiarClave(datos.usuario, datos.clave))) {
    return res.status(404).json({ error: 'No encontramos ese usuario. Revísalo o crea uno nuevo.' });
  }
  res.json({ ok: true, usuario: datos.usuario });
}

module.exports = { requiereBrigadista, login, logout, registrar, recuperar };
