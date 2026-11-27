// RedSOS. Arranca Express y conecta las tres capas:
//   modelo/      datos (SQLite)
//   vista/       páginas HTML, CSS y JavaScript
//   controlador/ peticiones de la API
const express = require('express');
const path = require('path');
const rutas = require('./controlador/rutas');
const { alArrancar } = require('./controlador/sistema');
const { conectar } = require('./modelo/conexion');
const { asegurarDemo } = require('./modelo/brigadista');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '8mb' }));
app.use(express.static(path.join(__dirname, 'vista'), {
  setHeaders(res, archivo) {
    if (/\.(html|js|css)$/.test(archivo)) res.setHeader('Cache-Control', 'no-store');
  },
}));
// Bootstrap se sirve desde la propia laptop (sin CDN, porque no hay Internet).
app.use('/vendor/bootstrap',
  express.static(path.join(__dirname, 'node_modules', 'bootstrap', 'dist')));
app.use(rutas);

conectar()
  .then(() => asegurarDemo())
  .then(() => app.listen(PORT, '0.0.0.0', alArrancar))
  .catch((err) => {
    console.error('[RedSOS] No se pudo conectar a MySQL en 127.0.0.1:3306.', err.message);
    console.error('Abre Laragon, enciende MySQL y vuelve a iniciar RedSOS.');
    process.exit(1);
  });
