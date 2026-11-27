// Cálculos puros de ubicación. Sirve en el navegador y en Node.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RedSOSGeo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Esquina suroeste del despliegue. Cada celda mide 100 m.
  const CUADRICULA = { anclaLat: -6.78, anclaLng: -79.86, metros: 100 };

  function etiquetaCol(n) {
    if (n < 0) return 'O' + etiquetaCol(-n - 1);
    let s = '';
    let x = n + 1;
    while (x > 0) {
      x -= 1;
      s = String.fromCharCode(65 + (x % 26)) + s;
      x = Math.floor(x / 26);
    }
    return s;
  }

  function coordsToQuadrant(lat, lng, gridConfig) {
    const g = gridConfig || CUADRICULA;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
    const latM = 111320;
    const lngM = 111320 * Math.cos((g.anclaLat * Math.PI) / 180);
    const col = Math.floor(((lng - g.anclaLng) * lngM) / g.metros);
    const fila = Math.floor(((lat - g.anclaLat) * latM) / g.metros);
    if (!Number.isFinite(col) || !Number.isFinite(fila)) return '';
    return etiquetaCol(col) + String(fila + 1);
  }

  function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLng = (lng2 - lng1) * rad;
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function rumbo(lat1, lng1, lat2, lng2) {
    const rad = Math.PI / 180;
    const y = Math.sin((lng2 - lng1) * rad) * Math.cos(lat2 * rad);
    const x = Math.cos(lat1 * rad) * Math.sin(lat2 * rad)
      - Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos((lng2 - lng1) * rad);
    const deg = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    const nombres = ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste'];
    return nombres[Math.round(deg / 45) % 8];
  }

  function textoDistancia(metros) {
    if (!Number.isFinite(metros)) return '';
    if (metros >= 1000) return (metros / 1000).toFixed(1) + ' km';
    return Math.round(metros) + ' metros';
  }

  function dibujarCuadricula(mapa, gridConfig) {
    if (typeof L === 'undefined') return null;
    const g = gridConfig || CUADRICULA;
    const capa = L.layerGroup().addTo(mapa);
    function redibujar() {
      capa.clearLayers();
      if (mapa.getZoom() < 15) return;
      const b = mapa.getBounds();
      const latM = 111320;
      const lngM = 111320 * Math.cos((g.anclaLat * Math.PI) / 180);
      const pasoLat = g.metros / latM;
      const pasoLng = g.metros / lngM;
      const col0 = Math.floor(((b.getWest() - g.anclaLng) * lngM) / g.metros);
      const col1 = Math.floor(((b.getEast() - g.anclaLng) * lngM) / g.metros);
      const fila0 = Math.floor(((b.getSouth() - g.anclaLat) * latM) / g.metros);
      const fila1 = Math.floor(((b.getNorth() - g.anclaLat) * latM) / g.metros);
      let n = 0;
      for (let c = col0; c <= col1 && n < 140; c++) {
        for (let f = fila0; f <= fila1 && n < 140; f++) {
          const sur = g.anclaLat + f * pasoLat;
          const oeste = g.anclaLng + c * pasoLng;
          L.rectangle([[sur, oeste], [sur + pasoLat, oeste + pasoLng]], {
            color: '#1d4ed8', weight: 1, fill: false, interactive: false,
          }).addTo(capa);
          L.marker([sur + pasoLat / 2, oeste + pasoLng / 2], {
            interactive: false,
            icon: L.divIcon({
              className: 'etiqueta-celda',
              html: etiquetaCol(c) + String(f + 1),
              iconSize: [52, 16],
            }),
          }).addTo(capa);
          n += 1;
        }
      }
    }
    mapa.on('moveend zoomend', redibujar);
    redibujar();
    return capa;
  }

  return { CUADRICULA, coordsToQuadrant, haversine, rumbo, textoDistancia, dibujarCuadricula };
});
