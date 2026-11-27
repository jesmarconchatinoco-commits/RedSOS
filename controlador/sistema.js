// Controlador: red Wi-Fi, código QR y si hay Internet.
const dns = require('dns');
const os = require('os');
const { execFileSync } = require('child_process');
const QRCode = require('qrcode');

const WIFI_NOMBRE = process.env.REDSOS_WIFI || 'RedSOS';
const WIFI_CLAVE = process.env.REDSOS_WIFI_CLAVE || '';

function puerto() {
  return process.env.PORT || 3000;
}

function direccionesLocales() {
  const ips = [];
  for (const lista of Object.values(os.networkInterfaces())) {
    for (const i of lista || []) {
      const familia = i.family === 4 || i.family === 'IPv4';
      if (familia && !i.internal) ips.push(i.address);
    }
  }
  return ips;
}

// Una sola dirección, la que un celular en el Wi-Fi sí puede abrir.
// El hotspot de Windows (192.168.137) va primero. Las 172.16–172.31
// suelen ser virtuales (WSL o Docker) y el teléfono no llega a ellas.
function puntaje(ip) {
  if (ip.startsWith('192.168.137.')) return 100;
  if (ip.startsWith('192.168.')) return 80;
  if (ip.startsWith('10.')) return 40;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 0;
  return 20;
}

function direccionParaCelulares() {
  const ips = direccionesLocales();
  if (!ips.length) return null;
  return [...ips].sort((a, b) => puntaje(b) - puntaje(a))[0];
}

function escaparWifi(valor) {
  return String(valor).replace(/([\\;,:"])/g, '\\$1');
}

// Nombre de la red a la que esta laptop está unida ahora (sin leer la contraseña).
function redWifiActual() {
  if (process.platform !== 'win32') return '';
  try {
    const texto = execFileSync('netsh', ['wlan', 'show', 'interfaces'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    const linea = texto.match(/^\s*SSID\s*:\s*(.+)$/m);
    return linea ? linea[1].trim() : '';
  } catch {
    return '';
  }
}

function info(req, res) {
  const ips = direccionesLocales();
  const hotspot = ips.some((ip) => ip.startsWith('192.168.137.'));
  const ip = direccionParaCelulares();
  const url = ip ? `http://${ip}:${puerto()}` : '';
  const redActual = redWifiActual();
  // Con la zona Wi-Fi de Windows encendida, el celular entra a RedSOS
  // y ya no depende de la red de la casa (por ejemplo CLARO2026).
  const mismaRed = !redActual || redActual === WIFI_NOMBRE;
  // Si la zona Wi-Fi de esta laptop está encendida y no hay clave en el entorno,
  // se usa la misma contraseña con la que se creó esa zona.
  const clave = WIFI_CLAVE || (hotspot ? 'redsos2026' : '');
  let wifi = '';
  if ((hotspot || mismaRed) && clave) {
    wifi = `WIFI:T:WPA;S:${escaparWifi(WIFI_NOMBRE)};P:${escaparWifi(clave)};;`;
  } else if (mismaRed && !hotspot) {
    wifi = `WIFI:T:nopass;S:${escaparWifi(WIFI_NOMBRE)};;`;
  }
  res.json({
    red: WIFI_NOMBRE,
    redActual: hotspot ? WIFI_NOMBRE : (redActual || WIFI_NOMBRE),
    clave,
    url,
    wifi,
    hotspot,
  });
}

async function qr(req, res) {
  const texto = String(req.query.t || '').slice(0, 200);
  if (!texto) return res.status(400).end();
  const opciones = {
    margin: 4,
    errorCorrectionLevel: 'H',
    color: { dark: '#000000', light: '#ffffff' },
  };
  if (req.path.endsWith('.png')) {
    res.type('png').send(await QRCode.toBuffer(texto, { ...opciones, width: 520, type: 'png' }));
    return;
  }
  res.type('image/svg+xml').send(await QRCode.toString(texto, { ...opciones, type: 'svg' }));
}

function estado(req, res) {
  const t = setTimeout(() => res.json({ internet: false }), 1500);
  dns.resolve('firebase.google.com', (err) => {
    clearTimeout(t);
    if (!res.headersSent) res.json({ internet: !err });
  });
}

function alArrancar() {
  const port = puerto();
  console.log('\n  RedSOS está funcionando.');
  console.log(`  Red Wi-Fi: ${WIFI_NOMBRE}${WIFI_CLAVE ? ' (clave: ' + WIFI_CLAVE + ')' : ' (abierta)'}`);
  const ip = direccionParaCelulares();
  console.log(ip ? `  Celulares: http://${ip}:${port}` : '  Celulares: enciende el hotspot o el Wi-Fi');
  console.log(`  Esta laptop: http://localhost:${port}/conectar.html\n`);
}

module.exports = { info, qr, estado, alArrancar };
