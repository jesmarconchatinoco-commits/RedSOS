// Conexión a MySQL de Laragon, la misma de HeidiSQL:
// host 127.0.0.1, puerto 3306, usuario root, sin contraseña.
const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs');

const acceso = {
  host: '127.0.0.1',
  port: 3306,
  user: 'root',
  password: '',
};

let grupo;
let listo;

function pool() {
  if (!grupo) throw new Error('MySQL todavía no está conectado.');
  return grupo;
}

async function conectar() {
  if (!listo) listo = abrir();
  return listo;
}

async function abrir() {
  const raiz = await mysql.createConnection(acceso);
  await raiz.query('CREATE DATABASE IF NOT EXISTS redsos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await raiz.end();

  grupo = mysql.createPool({
    ...acceso,
    database: 'redsos',
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true,
  });

  await grupo.query(`
    CREATE TABLE IF NOT EXISTS solicitudes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      codigo VARCHAR(20) NULL UNIQUE,
      tipo VARCHAR(40) NOT NULL,
      sector VARCHAR(160) NOT NULL,
      urgencia ENUM('alta','media','baja') NOT NULL,
      detalle TEXT,
      estado ENUM('pendiente','en_atencion','resuelta') NOT NULL DEFAULT 'pendiente',
      asignado_a VARCHAR(80) NULL,
      creada_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      sincronizado TINYINT NOT NULL DEFAULT 0,
      latitud DOUBLE NULL,
      longitud DOUBLE NULL,
      foto VARCHAR(160) NULL,
      foto_tipo VARCHAR(80) NULL,
      foto_datos MEDIUMBLOB NULL,
      audio VARCHAR(160) NULL,
      audio_tipo VARCHAR(80) NULL,
      audio_datos MEDIUMBLOB NULL,
      precision_metros DOUBLE NULL,
      cuadrante VARCHAR(20) NULL,
      referencia VARCHAR(160) NULL,
      senial_auxilio_activa TINYINT NOT NULL DEFAULT 0,
      nombre VARCHAR(80) NULL
    )
  `);
  await grupo.query(`
    CREATE TABLE IF NOT EXISTS brigadistas (
      usuario VARCHAR(20) PRIMARY KEY,
      nombre VARCHAR(80) NOT NULL,
      clave_hash VARCHAR(180) NOT NULL
    )
  `);
  await asegurarContenido();
  await traerSqlite();
  await copiarArchivos();
  return grupo;
}

async function asegurarContenido() {
  const [cols] = await grupo.query('SHOW COLUMNS FROM solicitudes');
  const nombres = cols.map((c) => c.Field);
  const faltan = [
    ['foto_tipo', 'VARCHAR(80) NULL'],
    ['foto_datos', 'MEDIUMBLOB NULL'],
    ['audio_tipo', 'VARCHAR(80) NULL'],
    ['audio_datos', 'MEDIUMBLOB NULL'],
  ];
  for (const [nombre, tipo] of faltan) {
    if (!nombres.includes(nombre)) {
      await grupo.query('ALTER TABLE solicitudes ADD COLUMN ' + nombre + ' ' + tipo);
    }
  }
}

async function copiarArchivos() {
  const dir = path.join(__dirname, '..', 'data', 'adjuntos');
  const tipos = {
    jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', '3gp': 'audio/3gpp', mp3: 'audio/mpeg', wav: 'audio/wav',
  };
  const [filas] = await grupo.query(
    `SELECT codigo, foto, audio FROM solicitudes
     WHERE (foto IS NOT NULL AND foto_datos IS NULL) OR (audio IS NOT NULL AND audio_datos IS NULL)`
  );
  for (const s of filas) {
    for (const cual of ['foto', 'audio']) {
      const nombre = s[cual];
      if (!nombre) continue;
      const archivo = path.join(dir, path.basename(nombre));
      if (!fs.existsSync(archivo)) continue;
      const buf = fs.readFileSync(archivo);
      const tipo = tipos[path.extname(nombre).slice(1).toLowerCase()] || 'application/octet-stream';
      await grupo.query(
        'UPDATE solicitudes SET ' + cual + '_datos = ?, ' + cual + '_tipo = ? WHERE codigo = ?',
        [buf, tipo, s.codigo]
      );
    }
  }
}

async function traerSqlite() {
  const archivo = path.join(__dirname, '..', 'data', 'redsos.db');
  if (!fs.existsSync(archivo)) return;
  const [cuenta] = await grupo.query('SELECT COUNT(*) AS n FROM solicitudes');
  if (Number(cuenta[0].n) > 0) return;
  let origen;
  try {
    const { DatabaseSync } = require('node:sqlite');
    origen = new DatabaseSync(archivo);
    const solicitudes = origen.prepare('SELECT * FROM solicitudes').all();
    for (const s of solicitudes) {
      await grupo.query(
        `INSERT INTO solicitudes (
          id, codigo, tipo, sector, urgencia, detalle, estado, asignado_a, creada_en, sincronizado,
          latitud, longitud, foto, audio, precision_metros, cuadrante, referencia, senial_auxilio_activa, nombre
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.id, s.codigo, s.tipo, s.sector, s.urgencia, s.detalle || '', s.estado, s.asignado_a || null,
          s.creada_en, s.sincronizado ? 1 : 0, s.latitud, s.longitud, s.foto || null, s.audio || null,
          s.precision_metros, s.cuadrante || null, s.referencia || null, s.senial_auxilio_activa ? 1 : 0,
          s.nombre || null,
        ]
      );
    }
    if (solicitudes.length) {
      const siguiente = Math.max(...solicitudes.map((s) => Number(s.id) || 0)) + 1;
      await grupo.query('ALTER TABLE solicitudes AUTO_INCREMENT = ' + siguiente);
    }
    const brigadistas = origen.prepare('SELECT * FROM brigadistas').all();
    for (const b of brigadistas) {
      await grupo.query(
        'INSERT IGNORE INTO brigadistas (usuario, nombre, clave_hash) VALUES (?, ?, ?)',
        [b.usuario, b.nombre, b.clave_hash]
      );
    }
    if (solicitudes.length || brigadistas.length) {
      console.log('[RedSOS] Datos de SQLite copiados a MySQL.');
    }
  } catch (err) {
    console.warn('[RedSOS] No se copió la base anterior:', err.message);
  } finally {
    if (origen) origen.close();
  }
}

module.exports = { conectar, pool };
