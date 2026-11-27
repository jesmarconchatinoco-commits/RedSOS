// Crea o actualiza un brigadista:
//   npm run brigadista -- jperez "Juan Pérez" miClave123
const { conectar } = require('../modelo/conexion');
const db = require('../modelo');
const [usuario, nombre, clave] = process.argv.slice(2);
if (!usuario || !nombre || !clave) {
  console.log('Uso: npm run brigadista -- usuario "Nombre completo" clave');
  process.exit(1);
}
conectar()
  .then(() => db.crearBrigadista(usuario, nombre, clave))
  .then(() => console.log(`Brigadista "${usuario}" (${nombre}) guardado.`))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
