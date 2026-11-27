// Une cada dirección de la API con su controlador.
const express = require('express');
const auth = require('./auth');
const solicitud = require('./solicitud');
const sistema = require('./sistema');
const adjunto = require('./adjunto');
const direccion = require('./direccion');

const router = express.Router();

router.post('/api/solicitudes', solicitud.crear);
router.post('/api/sos', solicitud.crear);
router.get('/api/sos/:codigo', solicitud.consultarSos);
router.patch('/api/sos/:codigo/senial', solicitud.senial);
router.post('/api/sos/:codigo/tomar', auth.requiereBrigadista, solicitud.tomar);
router.get('/api/solicitudes', auth.requiereBrigadista, solicitud.listar);
router.get('/api/solicitudes/:codigo', solicitud.consultar);
router.get('/api/adjuntos/:codigo/:cual', auth.requiereBrigadista, adjunto.enviar);
router.patch('/api/solicitudes/:codigo', auth.requiereBrigadista, solicitud.actualizar);

router.post('/api/login', auth.login);
router.post('/api/brigadistas', auth.registrar);
router.post('/api/clave', auth.recuperar);
router.post('/api/logout', auth.requiereBrigadista, auth.logout);

router.get('/api/resumen', auth.requiereBrigadista, solicitud.resumen);
router.get('/api/info', sistema.info);
router.get('/api/qr.svg', sistema.qr);
router.get('/api/qr.png', sistema.qr);
router.get('/api/estado', sistema.estado);
router.get('/api/direccion', direccion.consultar);
router.get('/api/buscar', direccion.sugerencias);

module.exports = router;
