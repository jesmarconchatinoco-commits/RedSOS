// Carga solicitudes de ejemplo para la demo: npm run seed
const { conectar } = require('../modelo/conexion');
const db = require('../modelo');

const ejemplos = [
  { tipo: 'atencion_medica', sector: 'Sector Norte', urgencia: 'alta',  detalle: 'Adulto mayor con golpe en la pierna' },
  { tipo: 'rescate',         sector: 'Sector Sur', urgencia: 'alta', detalle: 'Dos personas en el segundo piso, no pueden bajar' },
  { tipo: 'agua',            sector: 'Barrio San Juan', urgencia: 'alta', detalle: 'Sin agua desde ayer, hay niños' },
  { tipo: 'medicamentos',   sector: 'Sector Centro', urgencia: 'media', detalle: 'Necesita insulina' },
  { tipo: 'alimentos',      sector: 'Barrio San Juan', urgencia: 'media', detalle: '' },
  { tipo: 'alimentos',      sector: 'Sector Sur', urgencia: 'baja', detalle: 'Faltan víveres para 3 días' },
  { tipo: 'otro',           sector: 'Sector Norte', urgencia: 'baja', detalle: 'Necesitamos frazadas' },
];
(async () => {
  await conectar();
  for (const e of ejemplos) console.log('Creada', (await db.crear(e)).codigo);
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
