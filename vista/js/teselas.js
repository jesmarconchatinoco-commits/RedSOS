// Guarda las baldosas del mapa en el celular para seguir viéndolas sin el nodo.
const TESORERIA = 'redsos-teselas';

function baseTeselas() {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open(TESORERIA, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('tiles');
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
  });
}

function claveTesela(z, x, y) {
  return z + '/' + x + '/' + y;
}

function guardarTesela(clave, blob) {
  return baseTeselas().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction('tiles', 'readwrite');
    tx.objectStore('tiles').put(blob, clave);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

function leerTesela(clave) {
  return baseTeselas().then((db) => new Promise((resolve) => {
    const tx = db.transaction('tiles', 'readonly');
    const pedido = tx.objectStore('tiles').get(clave);
    pedido.onsuccess = () => resolve(pedido.result || null);
    pedido.onerror = () => resolve(null);
  }));
}

function xyz(lat, lng, z) {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n);
  return { x, y, z };
}

async function precargarTeselas(lat, lng) {
  const trabajos = [];
  [16, 17, 18].forEach((z) => {
    const centro = xyz(lat, lng, z);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const x = centro.x + dx;
        const y = centro.y + dy;
        const url = 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png';
        trabajos.push(fetch(url).then((r) => {
          if (!r.ok) return null;
          return r.blob().then((blob) => guardarTesela(claveTesela(z, x, y), blob));
        }).catch(() => null));
      }
    }
  });
  await Promise.all(trabajos);
}

const CapaOffline = L.TileLayer.extend({
  createTile(coords, done) {
    const img = document.createElement('img');
    const clave = claveTesela(coords.z, coords.x, coords.y);
    const url = this.getTileUrl(coords);
    leerTesela(clave).then((blob) => {
      if (blob) {
        img.src = URL.createObjectURL(blob);
        done(null, img);
        return;
      }
      img.onload = () => done(null, img);
      img.onerror = () => done(new Error('sin tesela'), img);
      img.src = url;
    });
    return img;
  },
});

function capaOffline() {
  return new CapaOffline('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap',
  });
}
