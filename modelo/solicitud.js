// Modelo: solicitudes de ayuda. Solo habla con MySQL.
const { pool } = require('./conexion');

async function crear(datos) {
  const fila = [
    datos.tipo,
    datos.sector,
    datos.urgencia,
    datos.detalle == null ? '' : datos.detalle,
    datos.latitud == null ? null : datos.latitud,
    datos.longitud == null ? null : datos.longitud,
    datos.precision_metros == null ? null : datos.precision_metros,
    datos.cuadrante == null ? null : datos.cuadrante,
    datos.referencia == null ? null : datos.referencia,
    datos.senial_auxilio_activa ? 1 : 0,
    datos.nombre == null ? null : datos.nombre,
  ];
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const [res] = await conn.execute(
      `INSERT INTO solicitudes (
        tipo, sector, urgencia, detalle, latitud, longitud,
        precision_metros, cuadrante, referencia, senial_auxilio_activa, nombre
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      fila
    );
    const codigo = 'RS-' + String(res.insertId).padStart(4, '0');
    await conn.execute('UPDATE solicitudes SET codigo = ? WHERE id = ?', [codigo, res.insertId]);
    await conn.commit();
    return buscarPorCodigo(codigo);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

const CAMPOS = `id, codigo, tipo, sector, urgencia, detalle, estado, asignado_a, creada_en, sincronizado,
  latitud, longitud, precision_metros, cuadrante, referencia, senial_auxilio_activa, nombre, foto, audio`;

async function buscarPorCodigo(codigo) {
  const [filas] = await pool().execute('SELECT ' + CAMPOS + ' FROM solicitudes WHERE codigo = ?', [codigo]);
  return filas[0] || null;
}

async function actualizar(codigo, estado, asignadoA) {
  await pool().execute(
    'UPDATE solicitudes SET estado = ?, asignado_a = ?, sincronizado = 0 WHERE codigo = ?',
    [estado, asignadoA, codigo]
  );
  return buscarPorCodigo(codigo);
}

async function guardarMedios(codigo, foto, audio) {
  await pool().execute(
    `UPDATE solicitudes SET
      foto = ?, foto_tipo = ?, foto_datos = ?,
      audio = ?, audio_tipo = ?, audio_datos = ?
     WHERE codigo = ?`,
    [
      foto ? foto.nombre : null,
      foto ? foto.tipo : null,
      foto ? foto.datos : null,
      audio ? audio.nombre : null,
      audio ? audio.tipo : null,
      audio ? audio.datos : null,
      codigo,
    ]
  );
  return buscarPorCodigo(codigo);
}

async function leerMedio(codigo, cual) {
  if (cual !== 'foto' && cual !== 'audio') return null;
  const [filas] = await pool().execute(
    'SELECT ' + cual + ' AS nombre, ' + cual + '_tipo AS tipo, ' + cual + '_datos AS datos FROM solicitudes WHERE codigo = ?',
    [codigo]
  );
  return filas[0] || null;
}

async function ponerSenial(codigo, activa) {
  await pool().execute(
    'UPDATE solicitudes SET senial_auxilio_activa = ? WHERE codigo = ?',
    [activa ? 1 : 0, codigo]
  );
  return buscarPorCodigo(codigo);
}

async function listar() {
  const [filas] = await pool().query(`
    SELECT ${CAMPOS} FROM solicitudes
    ORDER BY
      CASE estado WHEN 'resuelta' THEN 1 ELSE 0 END,
      CASE urgencia WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END,
      creada_en ASC, id ASC
  `);
  return filas;
}

async function resumen() {
  const [filas] = await pool().query(`
    SELECT
      COALESCE(SUM(estado = 'pendiente'), 0)   AS pendientes,
      COALESCE(SUM(estado = 'en_atencion'), 0) AS en_atencion,
      COALESCE(SUM(estado = 'resuelta'), 0)    AS resueltas,
      COUNT(*)                                 AS total
    FROM solicitudes
  `);
  const r = filas[0];
  return {
    pendientes: Number(r.pendientes),
    en_atencion: Number(r.en_atencion),
    resueltas: Number(r.resueltas),
    total: Number(r.total),
  };
}

module.exports = { crear, buscarPorCodigo, actualizar, guardarMedios, leerMedio, ponerSenial, listar, resumen };
