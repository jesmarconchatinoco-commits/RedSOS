// Punto de entrada del modelo: solicitudes y brigadistas.
const solicitud = require('./solicitud');
const brigadista = require('./brigadista');

module.exports = {
  crear: solicitud.crear,
  buscarPorCodigo: solicitud.buscarPorCodigo,
  actualizar: solicitud.actualizar,
  listar: solicitud.listar,
  resumen: solicitud.resumen,
  crearBrigadista: brigadista.crearBrigadista,
  buscarBrigadista: brigadista.buscar,
  verificarClave: brigadista.verificarClave,
};
