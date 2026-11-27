// Pitido y destello locales. No usa archivos ni internet.
function crearBaliza() {
  let ctx = null;
  let pulso = null;
  let activo = false;
  let pantalla = null;

  function preparar() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
  }

  function pitido() {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.frequency.value = 2500;
    vol.gain.value = 0.25;
    osc.connect(vol).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  }

  async function iniciar() {
    preparar();
    if (activo) return;
    activo = true;
    document.body.classList.add('baliza-activa');
    pitido();
    pulso = setInterval(pitido, 700);
    if (navigator.wakeLock) {
      try { pantalla = await navigator.wakeLock.request('screen'); } catch (err) { pantalla = null; }
    }
  }

  async function detener() {
    activo = false;
    clearInterval(pulso);
    pulso = null;
    document.body.classList.remove('baliza-activa');
    if (pantalla) {
      try { await pantalla.release(); } catch (err) { /* ya se soltó */ }
      pantalla = null;
    }
  }

  window.addEventListener('pagehide', () => { detener(); });
  return { preparar, iniciar, detener, activa: () => activo };
}
