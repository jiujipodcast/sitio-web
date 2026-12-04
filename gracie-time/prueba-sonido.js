/* Página temporal para encontrar qué modo de audio suena en el iPhone con Spotify sonando. */
(function () {
  'use strict';
  var VARIANTES = [
    { id: 1, modo: 'ambient', motor: 'webaudio', nombre: 'Variante 1 (la actual)' },
    { id: 2, modo: 'transient', motor: 'webaudio', nombre: 'Variante 2' },
    { id: 3, modo: 'ambient', motor: 'elemento', nombre: 'Variante 3' },
    { id: 4, modo: 'transient', motor: 'elemento', nombre: 'Variante 4' },
    { id: 5, modo: 'playback', motor: 'webaudio', nombre: 'Variante 5 (puede pausar Spotify)' }
  ];
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var v = VARIANTES.filter(function (x) { return String(x.id) === params.get('v'); })[0];

  if (!v) {
    VARIANTES.forEach(function (x) {
      var a = document.createElement('a');
      a.className = 'boton secundario';
      a.href = 'prueba-sonido.html?v=' + x.id;
      a.textContent = x.nombre;
      $('lista').appendChild(a);
    });
    return;
  }

  $('prueba').hidden = false;
  $('titulo-prueba').textContent = v.nombre;
  var lineas = [];
  function log(t) { lineas.push(t); $('registro').textContent = lineas.join('\n'); }

  var soporta = 'audioSession' in navigator;
  try { if (soporta) navigator.audioSession.type = v.modo; } catch (e) { log('No se pudo fijar el modo: ' + e.message); }
  log('Modo de audio: ' + (soporta ? navigator.audioSession.type : 'no disponible en este navegador'));

  var ctx = null, buffer = null, elemento = null;
  if (v.motor === 'webaudio') {
    var AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    fetch('sonidos/campana.wav').then(function (r) { return r.arrayBuffer(); })
      .then(function (b) { return new Promise(function (ok, mal) { ctx.decodeAudioData(b, ok, mal); }); })
      .then(function (b) { buffer = b; log('Sonido cargado'); })
      .catch(function (e) { log('Error al cargar: ' + e); });
  } else {
    elemento = new Audio('sonidos/campana.wav');
    elemento.preload = 'auto';
    log('Sonido cargado (elemento de audio)');
  }

  function sonar(n) {
    if (ctx) {
      var antes = ctx.state;
      var p = ctx.state !== 'running' ? ctx.resume() : Promise.resolve();
      p.catch(function () {}).then(function () {
        if (!buffer) return log(n + ': sonido no cargado');
        var s = ctx.createBufferSource();
        s.buffer = buffer; s.connect(ctx.destination); s.start(0);
        log(n + ': sonó (estado ' + antes + ' → ' + ctx.state + ')');
      });
    } else {
      elemento.currentTime = 0;
      elemento.play().then(function () { log(n + ': sonó'); })
        .catch(function (e) { log(n + ': bloqueado (' + e.name + ')'); });
    }
  }

  $('sonar').addEventListener('click', function () {
    sonar('Toque');
    setTimeout(function () { sonar('3 s'); }, 3000);
    setTimeout(function () { sonar('6 s'); }, 6000);
  });
})();
