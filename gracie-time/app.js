/*
 * Gracie Time (versión web). Temporizador por intervalos.
 * Misma lógica que la app: el tiempo sale de la hora real (Date.now()),
 * no de contar tics, así que no se desfasa aunque el teléfono se bloquee.
 */
(function () {
  'use strict';

  // ---------- Datos ----------
  var PREDEFINIDOS = [
    { id: 'pre-3x1', nombre: '3 x 1', trabajo: 180, descanso: 60, predefinido: true },
    { id: 'pre-5x1', nombre: '5 x 1', trabajo: 300, descanso: 60, predefinido: true },
    { id: 'pre-3c', nombre: '3 continuos', trabajo: 180, descanso: 0, predefinido: true }
  ];
  var CLAVE = 'gracie-time/intervalos-v1';
  var CUENTA = 3;

  function cargar() {
    try {
      var lista = JSON.parse(localStorage.getItem(CLAVE) || '[]');
      return Array.isArray(lista) ? lista : [];
    } catch (e) { return []; }
  }
  function guardar(lista) {
    try { localStorage.setItem(CLAVE, JSON.stringify(lista)); } catch (e) { /* modo privado */ }
  }
  var propios = cargar();

  function formato(seg) {
    var s = Math.max(0, Math.ceil(seg - 1e-6));
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function describir(iv) {
    return iv.descanso <= 0 ? formato(iv.trabajo) + ' continuos'
      : formato(iv.trabajo) + ' trabajo · ' + formato(iv.descanso) + ' descanso';
  }

  // ---------- Matemáticas del reloj (igual que src/reloj.ts de la app) ----------
  function estadoEn(t, iv) {
    if (t < CUENTA) {
      var seg = Math.floor(Math.max(0, t));
      return { fase: 'cuenta', restante: CUENTA - t, ronda: 1, clave: 'c' + seg, inicio: seg };
    }
    var x = t - CUENTA, w = Math.max(1, iv.trabajo), d = Math.max(0, iv.descanso);
    if (d === 0) {
      var n = Math.floor(x / w);
      return { fase: 'trabajo', restante: w - (x - n * w), ronda: n + 1, clave: 'f' + n, inicio: CUENTA + n * w };
    }
    var ciclo = w + d, c = Math.floor(x / ciclo), dentro = x - c * ciclo, ini = CUENTA + c * ciclo;
    if (dentro < w) return { fase: 'trabajo', restante: w - dentro, ronda: c + 1, clave: 'f' + 2 * c, inicio: ini };
    return { fase: 'descanso', restante: ciclo - dentro, ronda: c + 1, clave: 'f' + (2 * c + 1), inicio: ini + w };
  }

  // ---------- Sonido (Web Audio: se mezcla con la música) ----------
  var ctx = null, buffers = {}, desbloqueado = false;
  // Los sonidos se cargan apenas abre la página, para que el primer bip no se pierda.
  (function cargarSonidos() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
    ctx = new AC();
    [['campana', 'sonidos/campana.wav'], ['doble', 'sonidos/campana-doble.wav'], ['bip', 'sonidos/bip.wav']]
      .forEach(function (par) {
        fetch(par[1]).then(function (r) { return r.arrayBuffer(); })
          .then(function (b) {
            return new Promise(function (ok, mal) { ctx.decodeAudioData(b, ok, mal); });
          })
          .then(function (buf) { buffers[par[0]] = buf; })
          .catch(function () {});
      });
  })();
  // Se llama dentro de un toque: iOS solo deja sonar audio después de un toque del usuario.
  function prepararAudio() {
    if (!ctx) return;
    if (ctx.state !== 'running') ctx.resume().catch(function () {});
    if (!desbloqueado) {
      desbloqueado = true;
      var s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    }
  }
  document.addEventListener('touchend', prepararAudio, { passive: true });
  document.addEventListener('click', prepararAudio);
  function sonar(nombre) {
    if (!ctx || !buffers[nombre]) return;
    if (ctx.state !== 'running') ctx.resume().catch(function () {});
    var s = ctx.createBufferSource();
    s.buffer = buffers[nombre];
    s.connect(ctx.destination);
    s.start(0);
  }

  // ---------- Pantalla siempre encendida ----------
  var bloqueo = null;
  function mantenerEncendida() {
    if (!('wakeLock' in navigator) || bloqueo) return;
    navigator.wakeLock.request('screen').then(function (b) {
      bloqueo = b;
      b.addEventListener('release', function () { bloqueo = null; });
    }).catch(function () {});
  }
  function soltarPantalla() {
    if (bloqueo) { bloqueo.release().catch(function () {}); bloqueo = null; }
  }

  // ---------- Navegación ----------
  var $ = function (id) { return document.getElementById(id); };
  var vistas = ['inicio', 'editor', 'reloj'];
  function mostrar(v) {
    vistas.forEach(function (n) { $(n).hidden = n !== v; });
    window.scrollTo(0, 0);
  }

  // ---------- Lista ----------
  function tarjeta(iv) {
    var b = document.createElement('div');
    b.className = 'tarjeta';
    b.setAttribute('role', 'button');
    b.tabIndex = 0;
    var info = document.createElement('span'); info.className = 'info';
    var n = document.createElement('span'); n.className = 'nombre'; n.textContent = iv.nombre;
    var d = document.createElement('span'); d.className = 'detalle'; d.textContent = describir(iv);
    info.appendChild(n); info.appendChild(d); b.appendChild(info);
    if (!iv.predefinido) {
      var e = document.createElement('button');
      e.type = 'button'; e.className = 'editar'; e.textContent = 'Editar';
      e.addEventListener('click', function (ev) { ev.stopPropagation(); abrirEditor(iv); });
      b.appendChild(e);
    }
    var f = document.createElement('span'); f.className = 'flecha'; f.textContent = '›'; b.appendChild(f);
    b.addEventListener('click', function () { abrirReloj(iv); });
    b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') abrirReloj(iv); });
    return b;
  }
  function pintarLista() {
    var m = $('lista-modos'), p = $('lista-propios');
    m.textContent = ''; p.textContent = '';
    PREDEFINIDOS.forEach(function (iv) { m.appendChild(tarjeta(iv)); });
    if (!propios.length) {
      var v = document.createElement('p'); v.className = 'vacio';
      v.textContent = 'Todavía no has creado intervalos propios.'; p.appendChild(v);
    }
    propios.forEach(function (iv) { p.appendChild(tarjeta(iv)); });
  }
  $('crear').addEventListener('click', function () { abrirEditor(null); });

  // ---------- Editor ----------
  var editando = null;
  function numero(id) { return parseInt($(id).value.replace(/\D/g, ''), 10) || 0; }
  function abrirEditor(iv) {
    editando = iv;
    $('editor-titulo').textContent = iv ? 'Editar intervalo' : 'Nuevo intervalo';
    $('nombre').value = iv ? iv.nombre : '';
    var w = iv ? iv.trabajo : 180, d = iv ? iv.descanso : 60;
    $('t-min').value = Math.floor(w / 60); $('t-seg').value = w % 60;
    $('d-min').value = Math.floor((d || 60) / 60); $('d-seg').value = (d || 60) % 60;
    $('continuo').checked = !!iv && d === 0;
    $('bloque-descanso').hidden = $('continuo').checked;
    $('borrar').hidden = !iv;
    $('error').textContent = '';
    mostrar('editor');
  }
  $('continuo').addEventListener('change', function () { $('bloque-descanso').hidden = this.checked; });
  $('cancelar').addEventListener('click', function () { mostrar('inicio'); });
  $('formulario').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nombre = $('nombre').value.trim();
    var continuo = $('continuo').checked;
    var w = numero('t-min') * 60 + numero('t-seg');
    var d = continuo ? 0 : numero('d-min') * 60 + numero('d-seg');
    var err = !nombre ? 'Escribe un nombre para el intervalo.'
      : w < 5 ? 'El trabajo debe durar al menos 5 segundos.'
      : (!continuo && d < 1) ? 'Pon un descanso o activa "Sin descanso (continuo)".' : '';
    if (err) { $('error').textContent = err; return; }
    var iv = { id: editando ? editando.id : 'iv-' + Date.now(), nombre: nombre, trabajo: w, descanso: d };
    var existe = propios.some(function (p) { return p.id === iv.id; });
    propios = existe ? propios.map(function (p) { return p.id === iv.id ? iv : p; }) : propios.concat([iv]);
    guardar(propios); pintarLista(); mostrar('inicio');
  });
  $('borrar').addEventListener('click', function () {
    if (!editando || !confirm('¿Seguro que quieres borrar "' + editando.nombre + '"?')) return;
    var id = editando.id;
    propios = propios.filter(function (p) { return p.id !== id; });
    guardar(propios); pintarLista(); mostrar('inicio');
  });

  // ---------- Temporizador ----------
  var actual = null;       // intervalo abierto
  var acumulado = 0;       // segundos antes de la última pausa
  var desde = null;        // Date.now() al reanudar; null = detenido
  var iniciado = false;
  var ultimaClave = null;
  var tic = null;
  var ultimoTexto = '';

  function transcurrido() { return acumulado + (desde !== null ? (Date.now() - desde) / 1000 : 0); }

  function ajustarTamano(texto) {
    // Números lo más grandes posible: casi todo el ancho sin pasarse del alto.
    var el = $('tiempo'), centro = el.parentNode, fase = $('fase'), ronda = $('ronda');
    var digitos = texto.replace(/\D/g, '').length, dosPuntos = texto.length - digitos;
    var ancho = centro.clientWidth * 0.96 / (digitos * 0.6 + dosPuntos * 0.3);
    // En horizontal fase y ronda van en la misma línea: solo se descuenta una.
    var mismaLinea = fase.offsetTop === ronda.offsetTop;
    var textos = mismaLinea ? Math.max(fase.offsetHeight, ronda.offsetHeight) : fase.offsetHeight + ronda.offsetHeight;
    var alto = (centro.clientHeight - textos - 8) / 1.04;
    el.style.fontSize = Math.max(40, Math.min(ancho, alto)) + 'px';
  }

  function pintarReloj() {
    var r = $('reloj'), est = iniciado ? estadoEn(transcurrido(), actual) : null;
    var fase = 'LISTO', tiempo = formato(actual.trabajo), clase = '';
    if (est) {
      if (est.fase === 'cuenta') { fase = 'PREPÁRATE'; tiempo = String(Math.ceil(est.restante)); }
      else {
        clase = est.fase;
        fase = est.fase === 'trabajo' ? 'TRABAJO' : 'DESCANSO';
        tiempo = formato(est.restante);
      }
    }
    r.className = 'vista ' + clase;
    $('fase').textContent = fase + (iniciado && desde === null ? ' · PAUSA' : '');
    $('ronda').textContent = 'Ronda ' + (est ? est.ronda : 1);
    if (tiempo !== $('tiempo').textContent) $('tiempo').textContent = tiempo;
    if (tiempo.length !== ultimoTexto.length) { ultimoTexto = tiempo; ajustarTamano(tiempo); }
    $('iniciar').textContent = !iniciado ? 'INICIAR' : desde !== null ? 'PAUSAR' : 'REANUDAR';
    $('reiniciar').disabled = !iniciado;
    $('saltar').disabled = !iniciado;
  }

  function cada100ms() {
    if (desde !== null) {
      var t = transcurrido(), est = estadoEn(t, actual);
      if (est.clave !== ultimaClave) {
        ultimaClave = est.clave;
        // Solo suena si el cambio acaba de pasar (no al volver de otra app).
        if (!document.hidden && t - est.inicio < 1) {
          sonar(est.fase === 'cuenta' ? 'bip' : est.fase === 'trabajo' ? 'campana' : 'doble');
        }
      }
    }
    pintarReloj();
  }

  function abrirReloj(iv) {
    actual = iv; reiniciar();
    $('reloj-nombre').textContent = iv.nombre;
    $('aviso').hidden = true;
    mostrar('reloj');
    ultimoTexto = '';
    pintarReloj();
    if (!tic) tic = setInterval(cada100ms, 100);
  }

  function iniciar() {
    prepararAudio();
    if (!iniciado) { acumulado = 0; ultimaClave = null; }
    desde = Date.now();
    iniciado = true;
    mantenerEncendida();
    if (!('wakeLock' in navigator)) {
      $('aviso').textContent = 'Este navegador no puede mantener la pantalla encendida: ajusta el bloqueo automático en "Nunca".';
      $('aviso').hidden = false;
    }
    cada100ms();
  }
  function pausar() {
    acumulado = transcurrido(); desde = null;
    soltarPantalla(); pintarReloj();
  }
  function reiniciar() {
    acumulado = 0; desde = null; iniciado = false; ultimaClave = null;
    soltarPantalla();
    if (actual) pintarReloj();
  }
  function saltar() {
    if (!iniciado) return;
    acumulado += estadoEn(transcurrido(), actual).restante + 0.001;
    if (desde === null) ultimaClave = estadoEn(transcurrido(), actual).clave; // en pausa, en silencio
    cada100ms();
  }

  $('iniciar').addEventListener('click', function () { desde !== null ? pausar() : iniciar(); });
  $('reiniciar').addEventListener('click', reiniciar);
  $('saltar').addEventListener('click', saltar);
  $('volver').addEventListener('click', function () {
    reiniciar(); clearInterval(tic); tic = null; mostrar('inicio');
  });

  // Al volver a la página: recuperar pantalla encendida y audio, sin sonar campanas atrasadas.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || desde === null || !actual) return;
    ultimaClave = estadoEn(transcurrido(), actual).clave;
    mantenerEncendida();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(function () {});
  });
  window.addEventListener('resize', function () { ultimoTexto = ''; if (actual && !$('reloj').hidden) pintarReloj(); });

  pintarLista();

  // Funciona sin internet después de la primera visita.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
