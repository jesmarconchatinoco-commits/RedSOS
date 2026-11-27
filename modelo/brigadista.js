// Modelo: brigadistas y verificación de contraseñas (scrypt, incluido en Node).
const crypto = require('crypto');
const { pool } = require('./conexion');

function hashClave(clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(clave, sal, 32).toString('hex');
  return `${sal}:${hash}`;
}

function verificarClave(clave, guardada) {
  const [sal, hash] = String(guardada || '').split(':');
  if (!sal || !hash) return false;
  const calculado = crypto.scryptSync(clave, sal, 32);
  const esperado = Buffer.from(hash, 'hex');
  return calculado.length === esperado.length && crypto.timingSafeEqual(calculado, esperado);
}

async function buscar(usuario) {
  const [filas] = await pool().execute('SELECT * FROM brigadistas WHERE usuario = ?', [String(usuario || '').toLowerCase()]);
  return filas[0] || null;
}

async function crearBrigadista(usuario, nombre, clave) {
  await pool().execute(
    `INSERT INTO brigadistas (usuario, nombre, clave_hash) VALUES (?, ?, ?) AS nuevo
     ON DUPLICATE KEY UPDATE nombre = nuevo.nombre, clave_hash = nuevo.clave_hash`,
    [String(usuario).toLowerCase(), nombre, hashClave(clave)]
  );
}

async function registrar(usuario, nombre, clave) {
  const u = String(usuario).trim().toLowerCase();
  if (await buscar(u)) return null;
  try {
    await pool().execute(
      'INSERT INTO brigadistas (usuario, nombre, clave_hash) VALUES (?, ?, ?)',
      [u, String(nombre).trim(), hashClave(clave)]
    );
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') return null;
    throw err;
  }
  return buscar(u);
}

async function cambiarClave(usuario, clave) {
  const u = String(usuario).trim().toLowerCase();
  if (!(await buscar(u))) return false;
  await pool().execute('UPDATE brigadistas SET clave_hash = ? WHERE usuario = ?', [hashClave(clave), u]);
  return true;
}

async function asegurarDemo() {
  const [filas] = await pool().query('SELECT COUNT(*) AS n FROM brigadistas');
  if (Number(filas[0].n) > 0) return;
  await crearBrigadista('brigadista', 'Brigadista', 'redsos123');
  console.warn('[RedSOS] Se creó el usuario de demo "brigadista" / "redsos123".');
}

module.exports = { crearBrigadista, registrar, cambiarClave, buscar, verificarClave, asegurarDemo };
